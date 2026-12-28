import { unpack, clamp, yes, type Xml } from "../../ooxml/src/index.js";
import {
  resources,
  external,
  emu,
  fontStack,
  themePalette,
  unsupported,
} from "../../ooxml/src/resources.js";

type CSS = Record<string, string>;
export interface Item {
  tag: string;
  style?: CSS;
  text?: string;
  children?: Item[];
  src?: string;
  href?: string;
  mark?: string;
  field?: string;
  span?: number;
  rows?: number;
  repeat?: boolean;
  before?: boolean;
}
export interface Section {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  header: number;
  footer: number;
  columns: number;
  gap: number;
  first: boolean;
  start?: number;
  bands: Record<string, Item[]>;
  body: Item[];
}
export interface Book {
  sections: Section[];
  images: Map<string, Uint8Array>;
}
const a = (n: Xml | undefined, k = "val") => n?.a["w:" + k] ?? n?.a[k];
const v = (n: Xml | undefined, k: string) => a(n?.one(k));
const enabled = (n?: Xml) => !!n && yes(a(n) ?? "1");
const num = (x: unknown, d = 0) =>
  Number.isFinite(Number(x)) ? clamp(Number(x), -100000, 100000) : d;
const tw = (x: unknown, d = 0) => num(x, d * 15) / 15;
const px = (x: number) => x + "px";
const color = (s?: string) =>
  s && /^[0-9a-f]{6}$/i.test(s) ? "#" + s : undefined;
const warning = (s: string): Item => ({
  tag: "span",
  text: unsupported(s, "Word"),
  style: { color: "#864600", backgroundColor: "#fff0cb", fontSize: "13px" },
});
function ordinal(n: number, fmt?: string) {
  if (fmt === "lowerLetter" || fmt === "upperLetter") {
    let s = "";
    while (n > 0) {
      n--;
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26);
    }
    return fmt === "lowerLetter" ? s.toLowerCase() : s;
  }
  if ((fmt === "lowerRoman" || fmt === "upperRoman") && n > 0 && n < 4000) {
    let s = "";
    for (const [i, x] of [
      1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1,
    ].entries())
      while (n >= x) {
        s += [
          "M",
          "CM",
          "D",
          "CD",
          "C",
          "XC",
          "L",
          "XL",
          "X",
          "IX",
          "V",
          "IV",
          "I",
        ][i];
        n -= x;
      }
    return fmt === "lowerRoman" ? s.toLowerCase() : s;
  }
  return String(n);
}
function parse(data: ArrayBuffer): Book {
  const parts = unpack(data),
    { part, links, related } = resources(parts),
    file = related("", "officeDocument") || "word/document.xml",
    body = part(file)?.one("body");
  if (!body) throw Error("Expected a Word document");
  const get = (k: string) => part(related(file, k)),
    styles = get("styles"),
    numbering = get("numbering"),
    theme = get("theme"),
    palette = themePalette(theme),
    defaults = styles?.one("docDefaults"),
    images = new Map<string, Uint8Array>();
  const index = (n: Xml | undefined, name: string, id: string) =>
    new Map(n?.all(name).map((x) => [a(x, id), x]));
  const named = index(styles, "style", "styleId"),
    nums = index(numbering, "num", "numId"),
    abstract = index(numbering, "abstractNum", "abstractNumId");
  const normal = styles
    ?.all("style")
    .find((n) => a(n, "type") === "paragraph" && yes(a(n, "default")));
  function chain(id?: string) {
    const list: Xml[] = [];
    let n = id ? named.get(id) : normal;
    while (n && list.length < 24 && !list.includes(n)) {
      list.unshift(n);
      n = named.get(v(n, "basedOn"));
    }
    return list;
  }
  function format(css: CSS, r?: Xml) {
    if (!r) return;
    const f = r.one("rFonts"),
      family =
        a(f, "ascii") ||
        a(f, "eastAsia") ||
        theme
          ?.find(
            a(f, "asciiTheme")?.startsWith("major") ? "majorFont" : "minorFont",
          )
          ?.one("latin")?.a.typeface;
    if (f && family) css.fontFamily = fontStack(family);
    if (v(r, "sz")) css.fontSize = px(clamp(num(v(r, "sz")) / 1.5, 1, 1000));
    if (r.one("b")) css.fontWeight = enabled(r.one("b")) ? "bold" : "normal";
    if (r.one("i")) css.fontStyle = enabled(r.one("i")) ? "italic" : "normal";
    if (r.one("u") || r.one("strike"))
      css.textDecoration =
        [
          v(r, "u") && v(r, "u") !== "none" ? "underline" : "",
          enabled(r.one("strike")) ? "line-through" : "",
        ]
          .join(" ")
          .trim() || "none";
    const c =
      color(v(r, "color")) ||
      color(
        palette[
          "background1 text1 background2 text2 accent1 accent2 accent3 accent4 accent5 accent6 hyperlink followedHyperlink"
            .split(" ")
            .indexOf(a(r.one("color"), "themeColor") || "")
        ],
      );
    if (c) css.color = c;
    const bg = v(r, "highlight") || color(a(r.one("shd"), "fill"));
    if (bg) css.backgroundColor = bg;
    if (enabled(r.one("caps"))) css.textTransform = "uppercase";
    if (enabled(r.one("vanish"))) css.display = "none";
    if (v(r, "vertAlign")?.endsWith("script")) {
      css.verticalAlign = v(r, "vertAlign") === "superscript" ? "super" : "sub";
      css.fontSize = "smaller";
    }
  }
  const counters = new Map<string, number[]>();
  function label(id: string, l: number, props: (Xml | undefined)[]) {
    const n = nums.get(id),
      base = abstract.get(v(n, "abstractNumId"));
    const override = (i: number) =>
      n?.all("lvlOverride").find((x) => Number(a(x, "ilvl")) === i);
    const level = (i: number) =>
      override(i)?.one("lvl") ||
      base?.all("lvl").find((x) => Number(a(x, "ilvl")) === i);
    const start = (i: number) =>
      num(v(override(i), "startOverride") ?? v(level(i), "start"), 1);
    const def = level(l),
      fmt = v(def, "numFmt");
    if (!def || fmt === "none") return "";
    props.splice(-1, 0, def.one("pPr"));
    const seq = counters.get(id) || [];
    counters.set(id, seq);
    seq.length = l + 1;
    seq[l] = (seq[l] ?? start(l) - 1) + 1;
    return (
      (fmt === "bullet"
        ? "•"
        : (v(def, "lvlText") || "%1.").replace(/%([1-9])/g, (_, x) =>
            ordinal(seq[x - 1] ?? start(x - 1), v(level(x - 1), "numFmt")),
          )) + "  "
    );
  }
  const noteFile = related(file, "footnotes"),
    notes = index(part(noteFile), "footnote", "id"),
    used = new Set<string>();
  function drawing(n: Xml, path: string): Item {
    const anchor = n.find("anchor"),
      ext = n.find("extent")?.a,
      box = n.find("txbxContent"),
      style: CSS = { maxWidth: "100%", verticalAlign: "middle" };
    if (ext?.cx) style.width = px(clamp(emu(ext.cx), 1, 5000));
    if (anchor) {
      const pos = anchor.one("positionH"),
        off = emu(pos?.one("posOffset")?.text);
      style.float =
        pos?.one("align")?.text === "right" || off > 300 ? "right" : "left";
      if (off > 0 && off <= 300) style.marginLeft = px(off);
      if (anchor.one("wrapTopAndBottom")) {
        style.float = "none";
        style.display = "block";
        style.clear = "both";
      }
    }
    if (box)
      return {
        tag: "span",
        style: { ...style, display: "inline-block" },
        children: blocks(box, path),
      };
    const rel = links(path).get(
      n.find("blip")?.a["r:embed"] || n.find("imagedata")?.a["r:id"] || "",
    );
    if (
      !rel ||
      rel.external ||
      !parts.has(rel.target) ||
      !/[.](png|jpe?g)$/i.test(rel.target)
    )
      return warning("This drawing");
    images.set(rel.target, parts.get(rel.target)!);
    if (ext?.cy) style.height = px(clamp(emu(ext.cy), 1, 5000));
    return {
      tag: "img",
      style,
      src: rel.target,
      text: n.find("docPr")?.a.descr,
    };
  }
  function paragraph(n: Xml, path: string): Item {
    const pp = n.one("pPr"),
      parents = chain(v(pp, "pStyle")),
      props = [defaults?.find("pPr"), ...parents.map((x) => x.one("pPr")), pp],
      css: CSS = {},
      runs: CSS = {};
    format(runs, defaults?.find("rPr"));
    for (const p of parents) format(runs, p.one("rPr"));
    const items: Item[] = [],
      p: Item = { tag: "p", style: css, children: items };
    const numbering = props
        .map((x) => x?.one("numPr"))
        .filter(Boolean)
        .pop(),
      id = v(numbering, "numId");
    if (id && id !== "0")
      items.push({
        tag: "span",
        text: label(
          id,
          Math.floor(clamp(num(v(numbering, "ilvl")), 0, 8)),
          props,
        ),
      });
    for (const x of props) {
      if (!x) continue;
      const ind = x.one("ind"),
        sp = x.one("spacing"),
        align = v(x, "jc");
      if (enabled(x.one("pageBreakBefore"))) p.before = true;
      if (align) css.textAlign = align === "both" ? "justify" : align;
      if (ind) {
        css.marginLeft = px(tw(a(ind, "left") ?? a(ind, "start")));
        css.marginRight = px(tw(a(ind, "right")));
        css.textIndent = px(tw(a(ind, "firstLine")) - tw(a(ind, "hanging")));
      }
      if (a(sp, "before")) css.marginTop = px(tw(a(sp, "before")));
      if (a(sp, "after")) css.marginBottom = px(tw(a(sp, "after")));
      if (a(sp, "line"))
        css.lineHeight = ["exact", "atLeast"].includes(a(sp, "lineRule") || "")
          ? px(tw(a(sp, "line")))
          : String(num(a(sp, "line")) / 240);
    }
    const fields: string[] = [];
    function walk(node: Xml, out: Item[], style: CSS) {
      for (const x of node.children) {
        switch (x.name) {
          case "r": {
            const r = x.one("rPr"),
              s = { ...style };
            const runStyle = v(r, "rStyle");
            if (runStyle)
              for (const z of chain(runStyle)) format(s, z.one("rPr"));
            format(s, r);
            walk(x, out, s);
            break;
          }
          case "fldChar": {
            const k = a(x, "fldCharType");
            if (k === "begin") fields.push("");
            if (k === "end") fields.pop();
            break;
          }
          case "instrText":
            if (fields.length) fields[fields.length - 1] += x.text;
            break;
          case "fldSimple":
            fields.push(a(x, "instr") || "");
            walk(x, out, style);
            fields.pop();
            break;
          case "t":
          case "tab":
          case "noBreakHyphen":
            out.push({
              tag: "span",
              style,
              text: x.name === "tab" ? "\t" : x.name === "t" ? x.text : "‑",
              field: fields
                .at(-1)
                ?.trim()
                .match(/^(PAGE|NUMPAGES)\b/i)?.[1]
                .toUpperCase(),
            });
            break;
          case "br":
          case "cr":
            out.push({
              tag:
                a(x, "type") === "page"
                  ? "page"
                  : a(x, "type") === "column"
                    ? "column"
                    : "br",
            });
            break;
          case "bookmarkStart":
            out.push({ tag: "span", mark: a(x, "name") });
            break;
          case "hyperlink": {
            const rel = links(path).get(x.a["r:id"]),
              href = rel?.external
                ? external(rel.target)
                : a(x, "anchor")
                  ? "#" + a(x, "anchor")
                  : undefined;
            const children: Item[] = [];
            out.push({ tag: href ? "a" : "span", href, children });
            walk(x, children, style);
            break;
          }
          case "footnoteReference": {
            const id = a(x, "id") || "";
            used.add(id);
            out.push({
              tag: "a",
              href: "#note" + id,
              text: id,
              style: { verticalAlign: "super", fontSize: "smaller" },
            });
            break;
          }
          case "AlternateContent":
            if (x.children.length) walk(x.children[0], out, style);
            break;
          case "drawing":
          case "pict":
            out.push(drawing(x, path));
            break;
          case "object":
          case "sym":
          case "oMath":
          case "oMathPara":
          case "endnoteReference":
            out.push(warning("This " + x.name));
            break;
          case "sdt":
          case "sdtContent":
          case "ins":
          case "moveTo":
          case "smartTag":
          case "customXml":
            walk(x, out, style);
        }
      }
    }
    walk(n, items, runs);
    return p;
  }
  function table(n: Xml, path: string): Item {
    const grid =
        n
          .one("tblGrid")
          ?.all("gridCol")
          .map((x) => tw(a(x, "w"))) || [],
      total = grid.reduce((s, w) => s + w, 0),
      active = new Map<number, Item>(),
      rows: Item[] = [];
    for (const row of n.all("tr")) {
      const cells: Item[] = [];
      let col = 0;
      for (const cell of row.all("tc")) {
        const pr = cell.one("tcPr"),
          merge = pr?.one("vMerge"),
          span = Math.floor(clamp(num(v(pr, "gridSpan"), 1), 1, 1000)),
          prior = active.get(col);
        if (merge && a(merge) !== "restart" && prior) {
          prior.rows = (prior.rows || 1) + 1;
          col += span;
          continue;
        }
        const style: CSS = {
          backgroundColor: color(a(pr?.one("shd"), "fill")) || "",
          verticalAlign:
            v(pr, "vAlign") === "center" ? "middle" : v(pr, "vAlign") || "top",
        };
        for (const edge of ["top", "bottom", "left", "right"]) {
          const border =
            pr?.one("tcBorders")?.one(edge) ||
            n.one("tblPr")?.one("tblBorders")?.one(edge);
          if (!border) continue;
          const kind = a(border);
          style["border" + edge[0].toUpperCase() + edge.slice(1)] =
            kind === "nil" || kind === "none"
              ? "none"
              : px(Math.max(0.5, num(a(border, "sz"), 6) / 6)) +
                " " +
                (kind === "double" || kind === "dashed" || kind === "dotted"
                  ? kind
                  : "solid") +
                " " +
                (color(a(border, "color")) || "#333");
        }
        if (total)
          style.width =
            (100 * grid.slice(col, col + span).reduce((s, w) => s + w, 0)) /
              total +
            "%";
        const item = { tag: "td", span, style, children: blocks(cell, path) };
        for (let i = 0; i < span; i++) active.delete(col + i);
        if (merge) active.set(col, item);
        cells.push(item);
        col += span;
      }
      rows.push({
        tag: "tr",
        children: cells,
        repeat: enabled(row.one("trPr")?.one("tblHeader")),
      });
    }
    return { tag: "table", children: rows };
  }
  function blocks(n: Xml, path: string): Item[] {
    const result: Item[] = [];
    for (const x of n.children) {
      if (x.name === "p") result.push(paragraph(x, path));
      else if (x.name === "tbl") result.push(table(x, path));
      else if (["sdt", "sdtContent", "ins", "customXml"].includes(x.name))
        result.push(...blocks(x, path));
      else if (["altChunk", "oMathPara", "object"].includes(x.name))
        result.push(warning("This " + x.name));
    }
    return result;
  }
  const sections: Section[] = [],
    bands: Record<string, Item[]> = {},
    pending: Item[] = [];
  function end(s?: Xml) {
    const size = s?.one("pgSz"),
      m = s?.one("pgMar"),
      cols = s?.one("cols");
    for (const kind of ["header", "footer"])
      for (const ref of s?.all(kind + "Reference") || []) {
        const rel = links(file).get(ref.a["r:id"]),
          doc = rel && !rel.external ? part(rel.target) : undefined;
        bands[kind + (a(ref, "type") || "default")] =
          doc && rel ? blocks(doc, rel.target) : [warning(kind)];
      }
    sections.push({
      body: pending.splice(0),
      bands: { ...bands },
      first: enabled(s?.one("titlePg")),
      width: clamp(tw(a(size, "w"), 816), 150, 4000),
      height: clamp(tw(a(size, "h"), 1056), 150, 5000),
      top: tw(a(m, "top"), 96),
      bottom: tw(a(m, "bottom"), 96),
      left: tw(a(m, "left"), 96),
      right: tw(a(m, "right"), 96),
      header: tw(a(m, "header"), 48),
      footer: tw(a(m, "footer"), 48),
      start: a(s?.one("pgNumType"), "start")
        ? num(a(s?.one("pgNumType"), "start"))
        : undefined,
      columns: Math.floor(clamp(num(a(cols, "num"), 1), 1, 12)),
      gap: tw(a(cols, "space"), 48),
    });
  }
  for (const x of body.children) {
    if (x.name === "sectPr") {
      end(x);
      continue;
    }
    if (x.name === "p") pending.push(paragraph(x, file));
    else if (x.name === "tbl") pending.push(table(x, file));
    else if (["altChunk", "oMathPara", "object", "oMath"].includes(x.name))
      pending.push(warning("Embedded content"));
    else if (x.name === "sdt" || x.name === "customXml" || x.name === "ins")
      pending.push(...blocks(x, file));
    const s = x.one("pPr")?.one("sectPr");
    if (s) end(s);
  }
  if (pending.length || !sections.length) end();
  const last = sections.at(-1)!.body;
  if (used.size) last.push({ tag: "hr" });
  for (const id of used) {
    const note = notes.get(id);
    last.push({
      tag: "div",
      mark: "note" + id,
      text: id + " ",
      children:
        note && noteFile ? blocks(note, noteFile) : [warning("Footnote")],
    });
  }
  return { sections, images };
}
self.onmessage = ({ data }) => {
  try {
    const book = parse(data);
    postMessage({ book });
  } catch (e) {
    postMessage({
      error: String(e).replace(
        /XLSX workbook or XLSB workbook|workbooks?|Excel/gi,
        "Word document",
      ),
    });
  }
};
