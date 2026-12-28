import { emu } from "../../ooxml/src/resources.js";
import { shape } from "./shapes.js";
import {
  xml,
  relationships,
  yes,
  type Parts,
  type Xml,
} from "../../ooxml/src/index.js";
import { range, type Sheet, type Cell, type Style } from "./model.js";
import {
  limits,
  fail,
  type Resolve,
  type Vector,
} from "../../charts/src/model.js";
import { readChart } from "../../charts/src/parser.js";
import { is_date, get_table } from "ssf";

export interface Anchor {
  r: number;
  c: number;
  x: number;
  y: number;
  width: number;
  height: number;
  endR?: number;
  endC?: number;
  absolute?: boolean;
}
function placement(node: Xml): Anchor | undefined {
  const from = node.one("from"),
    to = node.one("to"),
    ext = node.one("ext"),
    pos = node.one("pos");
  if ((!from && !pos) || (!to && !ext)) return;
  const val = (n: Xml | undefined, k: string) => Number(n?.one(k)?.text) || 0;
  return {
    r: val(from, "row") + 1,
    c: val(from, "col") + 1,
    absolute: !!pos,
    x: emu(pos ? Number(pos.a.x) : val(from, "colOff")),
    y: emu(pos ? Number(pos.a.y) : val(from, "rowOff")),
    endR: to ? val(to, "row") + 1 : undefined,
    endC: to ? val(to, "col") + 1 : undefined,
    width: emu(to ? val(to, "colOff") : Number(ext?.a.cx)),
    height: emu(to ? val(to, "rowOff") : Number(ext?.a.cy)),
  };
}
export function references(
  sheets: Sheet[],
  owner: Sheet,
  raw: WeakMap<Cell, number>,
  styles: Style[],
  limit: Map<Sheet, number>,
  ensure?: (sheet: Sheet) => void,
): Resolve {
  return (ref, numbers) => {
    const m =
      /^(?:(?:'((?:[^']|'')+)'|([^'!\[\]]+))!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)$/i.exec(
        ref.trim(),
      );
    if (!m) fail("missing");
    const name = (m[1]?.replaceAll("''", "'") ?? m[2])?.toLowerCase();
    const source = name
      ? sheets.find((s) => s.name.toLowerCase() === name)
      : owner;
    if (!source) fail("missing");
    ensure?.(source);
    const b = range(m[3]);
    if (b.endC !== b.c && b.endR !== b.r) fail("layout");
    const count = Math.max(b.endR - b.r, b.endC - b.c) + 1;
    if (count > limits.points || b.endR > limit.get(source)!) fail("large");
    const v: Vector = { values: [], hidden: [] };
    for (let i = 0; i < count; i++) {
      const r = b.r + (b.endR > b.r ? i : 0),
        c = b.c + (b.endC > b.c ? i : 0);
      const cell = source.rows.get(r)?.get(c);
      if (cell?.formula) fail("missing");
      const value = cell ? raw.get(cell) : undefined;
      const fmt = cell ? styles[cell.style]?.format : undefined;
      const isDate =
        fmt !== undefined &&
        is_date(typeof fmt === "string" ? fmt : (get_table()[fmt] ?? ""));
      if (value !== undefined) v.format ??= fmt;
      if (numbers && value === undefined && cell?.text && cell.text !== "#N/A")
        fail("missing");
      v.values.push(numbers || isDate ? (value ?? null) : (cell?.text ?? ""));
      v.hidden!.push(source.hiddenCols.has(c) || source.hiddenRows.has(r));
    }
    return v;
  };
}
export function drawings(
  parts: Parts,
  targets: Map<Sheet, string[]>,
  sheets: Sheet[],
  raw: WeakMap<Cell, number>,
  styles: Style[],
  limitsBySheet: Map<Sheet, number>,
  palette: string[],
  date1904: boolean,
  budget = { used: 0 },
  ensure?: (sheet: Sheet) => void,
) {
  for (const [sheet, paths] of targets) {
    const resolve = references(
      sheets,
      sheet,
      raw,
      styles,
      limitsBySheet,
      ensure,
    );
    for (const path of paths) {
      const links = relationships(parts, path);
      for (const outer of xml(parts.get(path)).children) {
        const anchor =
          outer.name === "AlternateContent"
            ? outer.one("Choice")?.children[0]
            : outer;
        if (!anchor || yes(anchor.find("cNvPr")?.a.hidden)) continue;
        const box = placement(anchor);
        if (!box) {
          sheet.warnings.add("Some drawing positions are unsupported.");
          continue;
        }
        const chart = anchor.find("chart") ?? anchor.find("chartEx");
        const image = anchor.find("blip");
        const link = links.get(chart?.a["r:id"] ?? image?.a["r:embed"] ?? "");
        const drawing = anchor.one("sp") ?? anchor.one("cxnSp");
        if (drawing && !image) {
          const item = shape(drawing, box, palette);
          if (!item || sheet.shapes.length >= 2000) {
            sheet.warnings.add("Some shapes could not be displayed.");
            continue;
          }
          sheet.shapes.push(item);
        } else if (chart) {
          const preview = readChart(
            !link || link.external ? undefined : parts.get(link.target),
            resolve,
            palette,
            date1904,
            budget,
          );
          sheet.charts.push({ ...box, preview });
        } else if (link && !link.external && image) {
          const data = parts.get(link.target);
          if (!data || !/\.(png|jpe?g)$/i.test(link.target)) {
            sheet.warnings.add("Some images could not be displayed.");
            continue;
          }
          sheet.pictures.push({
            ...box,
            data,
            mime: /png$/i.test(link.target) ? "image/png" : "image/jpeg",
          });
        } else {
          sheet.warnings.add("Some drawing objects could not be displayed.");
          continue;
        }
        // Include drawings beyond the used cell range in the native scroll extent.
        sheet.count = Math.min(
          1048576,
          Math.max(
            sheet.count,
            box.endR ??
              box.r +
                Math.ceil(
                  (box.y + box.height) / ((sheet.defaultHeight * 4) / 3),
                ),
          ),
        );
        sheet.cols = Math.min(
          16384,
          Math.max(
            sheet.cols,
            box.endC ?? box.c + Math.ceil((box.x + box.width) / 50),
          ),
        );
      }
    }
  }
}
