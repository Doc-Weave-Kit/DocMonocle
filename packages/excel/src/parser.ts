import { binaryBook } from "./binary/records.js";
import { binarySheet, binaryTable } from "./binary/sheet.js";
import { binaryStyles, binaryStrings } from "./binary/styles.js";
import { hyperlink, external } from "./links.js";
import { delimited } from "./delimited.js";
import { emptySheet } from "./sheet.js";
import { paper } from "./pages.js";
import { table } from "./tables.js";
import { readOutline } from "./outline.js";
import { conditional, hasRules } from "./conditional.js";
import { comments, destination, sparklines } from "./extras.js";
import { sparkMarker } from "./conditional.js";
import { drawings, references } from "./drawings.js";
import { themeColors } from "../../charts/src/parser.js";
import { format } from "ssf";
import {
  xml,
  relationships,
  unpack,
  yes,
  clamp,
  type Xml,
} from "../../ooxml/src/index.js";
import { parseStyles } from "./styles.js";
import {
  range,
  address,
  type Sheet,
  type Cell,
  type Book,
  type ParseOptions,
} from "./model.js";

import { filter } from "./filters.js";
export function parse(data: ArrayBuffer, options: ParseOptions = {}): Book {
  return openWorkbook(data, { ...options, lazySheets: false }).read();
}
export function openWorkbook(
  data: ArrayBuffer,
  options: ParseOptions & {
    lazySheets?: boolean;
    initialSheet?: string | number;
  } = {},
) {
  if (options.format === "csv" || options.format === "tsv")
    return { lazy: false, read: () => delimited(data, options) };
  const parts = unpack(data, options.lazySheets !== false);
  const path =
    [...relationships(parts, "").values()].find(
      (l) => l.kind === "officeDocument",
    )?.target ?? "xl/workbook.xml";
  if (!parts.has(path)) throw Error("Expected an unencrypted .xlsx workbook");
  const bin = /\.bin$/i.test(path) ? binaryBook(parts.get(path)!) : undefined;
  const workbook = bin?.root ?? xml(parts.get(path)),
    rels = relationships(parts, path);
  const date1904 = yes(workbook.one("workbookPr")?.a.date1904);
  function part(type: string) {
    return parts.get(
      [...rels.values()].find((l) => l.kind === type)?.target ?? "",
    );
  }
  const stylesXml = part("styles"),
    theme = part("theme");
  const themeXml = theme ? xml(theme) : undefined;
  const styleRoot = stylesXml
    ? bin
      ? binaryStyles(stylesXml)
      : xml(stylesXml)
    : undefined;
  const themeStyles = parseStyles(styleRoot, themeXml);
  const { styles, string } = themeStyles;
  const strings: ReturnType<typeof string>[] = [];
  const sst = part("sharedStrings");
  const takeString = (n: Xml) => {
    if (n.name !== "si") return false;
    if (strings.length >= 1_000_000) throw Error("Too many shared strings");
    strings.push(string(n));
    return true;
  };
  if (sst) {
    if (bin) binaryStrings(sst, takeString, styleRoot);
    else xml(sst, takeString);
  }
  const people = new Map<string, string>(),
    names = new Map<string, string>();
  const persons = part("person") ?? part("persons");
  if (persons)
    for (const person of xml(persons).children)
      people.set(person.a.id, person.a.displayName);
  for (const n of workbook.one("definedNames")?.children ?? [])
    if (n.a.localSheetId === undefined)
      names.set(n.a.name.toLowerCase(), n.text);
  const needsNumbers =
    (options.lazySheets === false &&
      [...parts].some(
        ([path, v]) =>
          path.includes("/worksheets/") && hasRules(v, sparkMarker),
      )) ||
    [...parts.keys()].some((k) => /\/charts\/[^/]+\.xml$/i.test(k));
  const seen = new Set<number>(),
    budget = { used: 0 },
    sparkBudget = { used: 0 };
  let cells = 0,
    rows = 0;
  const descriptors: {
    item: Xml;
    index: number;
    target: string;
    chartSheet: boolean;
  }[] = [];
  let active = 0;
  const cfg = workbook.find("workbookView")?.a;
  for (const [index, item] of (
    workbook.one("sheets")?.all("sheet") ?? []
  ).entries()) {
    if (["hidden", "veryHidden"].includes(item.a.state)) continue;
    const link = rels.get(item.a["r:id"]);
    if (
      !link ||
      !["worksheet", "chartsheet"].includes(link.kind) ||
      link.external
    )
      continue;
    if (index === Number(cfg?.activeTab)) active = descriptors.length;
    descriptors.push({
      item,
      index,
      target: link.target,
      chartSheet: link.kind === "chartsheet",
    });
  }
  if (!descriptors.length) throw Error("No visible worksheet found");
  const initial =
    typeof options.initialSheet === "string"
      ? descriptors.findIndex((d) => d.item.a.name === options.initialSheet)
      : (options.initialSheet ?? active);
  if (!descriptors[initial])
    throw Error("Unknown worksheet: " + options.initialSheet);
  const lazy = descriptors.length > 1 && options.lazySheets !== false;
  function read(requested = initial): Book {
    if (!descriptors[requested]) throw Error("Unknown worksheet");
    const sheets: Sheet[] = [];
    const targets = new Map<Sheet, string[]>(),
      limitsBySheet = new Map<Sheet, number>();
    const raw = new WeakMap<Cell, number>();
    const jumps: { sheet: Sheet; cell: Cell; value: string }[] = [],
      sparks = new Map<Sheet, Xml>();
    const loaders = new Map<Sheet, () => void>();
    const failed = new Set<Sheet>();
    function ensure(sheet: Sheet) {
      if (failed.has(sheet)) throw Error("Worksheet unavailable");
      const load = loaders.get(sheet);
      if (load) {
        loaders.delete(sheet);
        try {
          load();
        } catch (e) {
          failed.add(sheet);
          throw e;
        }
      }
    }
    for (const [
      id,
      { item, index, target, chartSheet },
    ] of descriptors.entries()) {
      const loadNow = !lazy || id === requested;
      const size =
        parts.sizes.get(target) ??
        (loadNow ? parts.get(target)?.length : undefined);
      const limit =
        options.maxRows ??
        (options.mode === "preview" ||
        (options.mode !== "full" && (size ?? 0) > 16 * 1024 * 1024)
          ? 10000
          : 1048576);
      if (!Number.isInteger(limit) || limit < 1)
        throw Error("maxRows must be a positive integer");
      const sheet = emptySheet(item.a.name, chartSheet, !loadNow);
      sheets.push(sheet);
      limitsBySheet.set(sheet, limit);
      loaders.set(sheet, () => {
        const bytes = parts.get(target),
          links = relationships(parts, target);
        const actualLimit =
          options.maxRows === undefined &&
          options.mode !== "full" &&
          (bytes?.length ?? 0) > 16 * 1024 * 1024
            ? 10000
            : limit;
        limitsBySheet.set(sheet, actualLimit);
        const check = !seen.has(id);
        let localRows = 0,
          localCells = 0;
        const rowGroups = readOutline(),
          colGroups = readOutline();
        const recordNumbers =
          !!bin ||
          needsNumbers ||
          !loadNow ||
          hasRules(bytes, sparkMarker) ||
          hasRules(bytes);
        const formulas = new Map<Cell, string>();
        const colStyles = new Map<number, number>();
        let rowNumber = 0,
          columnsVisited = 0;
        const consume = (n: Xml) => {
          const a = n.a;
          if (n.name === "col") {
            const start = clamp(+a.min, 1, 16384),
              end = clamp(+a.max, start, 16384);
            if ((columnsVisited += end - start + 1) > 100000)
              throw Error("Too many column definitions");
            for (let c = start; c <= end; c++) {
              colGroups.record(c, a);
              if (a.width !== undefined)
                sheet.widths.set(c, clamp(+a.width, 0, 255));
              if (yes(a.hidden) || a.width === "0") sheet.hiddenCols.add(c);
              if (a.style) colStyles.set(c, +a.style);
            }
            return true;
          }
          if (n.name !== "row") return false;
          const r = (rowNumber = Number(a.r) || rowNumber + 1);
          if (r > actualLimit) {
            sheet.truncated = true;
            return true;
          }
          if (
            ++localRows + (check ? rows : 0) > 500000 ||
            !Number.isInteger(r) ||
            r < 1
          )
            throw Error("Invalid or excessive row count");
          sheet.count = Math.max(sheet.count, r);
          rowGroups.record(r, a);
          if (a.ht !== undefined) sheet.heights.set(r, clamp(+a.ht, 0, 409));
          if (yes(a.hidden) || a.ht === "0") sheet.hiddenRows.add(r);
          if (a.ht === "0") (sheet.fixedHidden ??= new Set()).add(r);
          const values = new Map<number, Cell>();
          let c = 0;
          for (const cell of n.all("c")) {
            if (++localCells + (check ? cells : 0) > 1_000_000)
              throw Error(
                "Cell limit exceeded. Use preview mode with fewer rows.",
              );
            c = cell.a.r ? address(cell.a.r).c : c + 1;
            sheet.cols = Math.max(c, sheet.cols);
            const style = Number(cell.a.s ?? a.s ?? colStyles.get(c) ?? 0);
            const v = cell.one("v")?.text ?? "",
              f = cell.one("f"),
              type = cell.a.t;
            const result: Cell = { style, text: v };
            if (loadNow && f && /HYPERLINK\s*\(/i.test(f.text))
              formulas.set(result, f.text);
            if (f && v === "") {
              sheet.warnings.add("Some formulas have no saved result.");
              result.formula = "=" + (f.text || "[shared formula]");
              result.text =
                options.formulaFallback === "blank"
                  ? ""
                  : options.formulaFallback === "warning"
                    ? "⚠"
                    : result.formula;
            } else if (type === "s" && v !== "")
              Object.assign(result, strings[+v]);
            else if (type === "inlineStr" && cell.one("is"))
              Object.assign(result, string(cell.one("is")!));
            else if (type === "b") {
              result.text = yes(v) ? "TRUE" : "FALSE";
              result.center = true;
            } else if (type === "e") result.center = true;
            else if (
              (!type || type === "n") &&
              v !== "" &&
              Number.isFinite(+v)
            ) {
              result.numeric = true;
              if (recordNumbers) raw.set(result, +v);
              const code = styles[style]?.format ?? 0;
              try {
                result.text = format(code, +v, { date1904 });
              } catch {
                sheet.warnings.add(
                  "Some number formats could not be displayed.",
                );
                result.text = v;
              }
              if (!recordNumbers && +result.text !== +v) raw.set(result, +v);
              if (typeof code === "string") {
                const sections = code.split(";");
                const section =
                  sections[+v < 0 ? 1 : +v === 0 ? 2 : 0] ?? sections[0];
                result.color =
                  /^\[(red|green|blue|white|black|magenta|yellow|cyan)\]/i.exec(
                    section,
                  )?.[1];
              }
            }
            if (result.text || result.formula || result.style) {
              sheet.usedRows = Math.max(sheet.usedRows, r);
              sheet.usedCols = Math.max(sheet.usedCols, c);
            }
            if (
              (styles[style]?.wrap ||
                styles[style]?.rotation ||
                result.runs ||
                result.text.includes("\n") ||
                (styles[style]?.font.size ?? 0) > 12) &&
              result.text &&
              !sheet.heights.has(r)
            )
              sheet.automatic.add(r);
            values.set(c, result);
          }
          if (values.size) sheet.rows.set(r, values);
          return true;
        };
        const root = bin
          ? binarySheet(
              bytes!,
              consume,
              styleRoot,
              actualLimit,
              bin.xti,
              sheet.warnings,
            )
          : xml(bytes, consume);
        if (check) {
          rows += localRows;
          cells += localCells;
          seen.add(id);
        }
        if (!loadNow) return;
        for (const [cell, expr] of formulas) {
          const link = hyperlink(expr, sheet, raw);
          if (!link) continue;
          if (cell.formula) {
            cell.text = link.label;
            delete cell.formula;
          }
          if (link.target.startsWith("#"))
            jumps.push({ sheet, cell, value: link.target.slice(1) });
          else cell.link = external(link.target);
        }
        const printArea = workbook
          .one("definedNames")
          ?.children.find(
            (n) =>
              n.a.name === "_xlnm.Print_Area" &&
              Number(n.a.localSheetId) === index,
          );
        sheet.paper = paper(root, printArea?.text, sheet, actualLimit);
        const groups = root.one("extLst")?.find("sparklineGroups");
        if (groups) sparks.set(sheet, groups);
        conditional(root, sheet, themeStyles, raw, actualLimit);
        const view = root.find("sheetView"),
          pane = view?.one("pane")?.a;
        const outline = root.one("sheetPr")?.one("outlinePr")?.a;
        const enabled = (flag?: string) => flag === undefined || yes(flag);
        sheet.showOutline = enabled(
          view?.a.showOutlineSymbols ?? outline?.showOutlineSymbols,
        );
        rowGroups.finish(sheet, false, enabled(outline?.summaryBelow));
        colGroups.finish(sheet, true, enabled(outline?.summaryRight));
        sheet.grid = !["0", "false"].includes(view?.a.showGridLines ?? "");
        if (pane?.state?.startsWith("frozen")) {
          sheet.freezeX = clamp(Math.floor(+pane.xSplit), 0, 16383);
          sheet.freezeY = clamp(Math.floor(+pane.ySplit), 0, 1048575);
        }
        const defaults = root.one("sheetFormatPr")?.a;
        sheet.defaultHeight = clamp(
          Number(defaults?.defaultRowHeight) || 15,
          1,
          409,
        );
        sheet.defaultWidth = +String(defaults?.defaultColWidth) || undefined;
        for (const merge of root.one("mergeCells")?.children ?? []) {
          const bounds = range(merge.a.ref);
          if (bounds.r > actualLimit) continue;
          bounds.endR = Math.min(bounds.endR, actualLimit);
          sheet.merges.push(bounds);
          sheet.usedRows = Math.max(sheet.usedRows, bounds.endR);
          sheet.usedCols = Math.max(sheet.usedCols, bounds.endC);
          sheet.cols = Math.max(sheet.cols, bounds.endC);
          sheet.count = Math.max(sheet.count, bounds.endR);
        }
        const auto = root.one("autoFilter");
        if (auto) filter(auto, sheet, date1904, raw);
        for (const node of root.one("hyperlinks")?.children ?? []) {
          const { r, c } = range(node.a.ref),
            url = links.get(node.a["r:id"])?.target;
          const value = sheet.rows.get(r)?.get(c);
          if (value && node.a.location && !node.a["r:id"])
            jumps.push({ sheet, cell: value, value: node.a.location });
          if (value && url)
            value.link = external(
              url + (node.a.location ? "#" + node.a.location : ""),
            );
        }
        for (const rel of links.values()) {
          if (rel.external || !parts.has(rel.target)) continue;
          if (rel.kind === "table" || rel.kind === "pivotTable") {
            try {
              const node = bin
                ? binaryTable(parts.get(rel.target)!, rel.kind === "pivotTable")
                : xml(parts.get(rel.target));
              table(sheet, node, themeStyles.palette, actualLimit);
              const auto = node.one("autoFilter");
              if (auto) filter(auto, sheet, date1904, raw);
            } catch {
              sheet.warnings.add("A table style could not be displayed.");
            }
          }
          if (
            ["comments", "threadedComment", "threadedComments"].includes(
              rel.kind,
            )
          ) {
            if (/\.bin$/i.test(rel.target))
              sheet.warnings.add("Binary comments are unavailable.");
            else
              comments(sheet, xml(parts.get(rel.target)), people, actualLimit);
          }
          if (rel.kind === "drawing") {
            if (!targets.has(sheet)) targets.set(sheet, []);
            targets.get(sheet)!.push(rel.target);
          }
        }
      });
    }
    for (const s of sheets) if (!s.deferred) ensure(s);
    for (const [sheet, groups] of sparks)
      sparklines(
        sheet,
        groups,
        references(sheets, sheet, raw, styles, limitsBySheet, ensure),
        themeStyles.color,
        limitsBySheet.get(sheet)!,
        sparkBudget,
      );
    for (const { sheet, cell, value } of jumps) {
      cell.jump = destination(value, sheet, sheets, limitsBySheet, names);
      if (!cell.jump)
        sheet.warnings.add(
          "Some internal links point outside the available preview.",
        );
    }
    drawings(
      parts,
      targets,
      sheets,
      raw,
      styles,
      limitsBySheet,
      themeColors(themeXml),
      date1904,
      budget,
      ensure,
    );
    for (const sheet of sheets)
      if (sheet.deferred) {
        sheet.rows.clear();
        sheet.widths.clear();
        sheet.heights.clear();
        sheet.hiddenRows.clear();
        sheet.hiddenCols.clear();
      }
    return {
      sheets,
      styles,
      active: requested,
      normalFont: themeStyles.normalFont,
    };
  }
  return { read, lazy };
}
