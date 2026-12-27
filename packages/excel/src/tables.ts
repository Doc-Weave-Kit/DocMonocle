import { yes, type Xml } from "../../ooxml/src/index.js";
import {
  range,
  type Sheet,
  type Edge,
  type Font,
  type Range,
} from "./model.js";
import { presets, patches } from "./presets.js";
import { tint } from "./styles.js";
export interface Region extends Range {
  name: string;
  pivot: boolean;
  dataRow: number;
  dataCol: number;
  headers: boolean;
  first: boolean;
  last: boolean;
  rows: boolean;
  cols: boolean;
  specials: Map<number, string>;
  specialCols: Map<number, string>;
  rules: Record<
    string,
    { font: Font; bg?: string; edges: Record<string, Edge> }
  >;
}
export function table(
  sheet: Sheet,
  node: Xml,
  palette: string[],
  limit: number,
) {
  const pivot = node.name === "pivotTableDefinition";
  const location = pivot ? node.one("location")?.a : node.a;
  const a = node.one(pivot ? "pivotTableStyleInfo" : "tableStyleInfo")?.a;
  if (!location?.ref) {
    sheet.warnings.add("A table range is missing.");
    return;
  }
  const b = range(location.ref);
  if (b.r > limit) return;
  if (b.endR > limit) sheet.truncated = true;
  sheet.count = Math.max(sheet.count, Math.min(limit, b.endR));
  sheet.cols = Math.max(sheet.cols, b.endC);
  const name = a?.name;
  if (!name || !a) return;
  if (!Object.hasOwn(presets, name) || sheet.regions.length >= 256) {
    sheet.warnings.add("Some table styles could not be displayed.");
    return;
  }
  const color = (v: [number, number] | null) =>
    v && /^[a-f\d]{6}$/i.test(palette[v[0]])
      ? tint(palette[v[0]], v[1])
      : undefined;
  const rules: Region["rules"] = {};
  for (const [kind, index] of Object.entries(presets[name])) {
    const [bold, fg, bg, borders] = patches[index];
    const edges: Record<string, Edge> = {},
      font: Font = {};
    if (bold) font.bold = true;
    if (fg) font.color = color(fg);
    for (const [k, [type, ink]] of Object.entries(borders))
      edges[k] = { type, color: color(ink) ?? "#000" };
    rules[kind] = { font, bg: color(bg), edges };
  }
  const dataRow =
    b.r + Number((pivot ? location.firstDataRow : node.a.headerRowCount) ?? 1);
  const dataCol = b.c + (pivot ? Number(location.firstDataCol ?? 1) : 0);
  const specials = new Map<number, string>(),
    specialCols = new Map<number, string>();
  if (pivot) {
    for (const col of [false, true]) {
      const items = node.one(col ? "colItems" : "rowItems")?.all("i") ?? [];
      items.forEach(({ a }, i) => {
        if (!a.t || a.t === "data" || a.t === "blank") return;
        const k = (col ? dataCol : dataRow) + i;
        const kind =
          a.t === "grand"
            ? col
              ? "lastColumn"
              : "totalRow"
            : (+a.r > 0 && !col ? "second" : "first") +
              "Subtotal" +
              (col ? "Column" : "Row");
        (col ? specialCols : specials).set(k, kind);
      });
    }
  } else if (+node.a.totalsRowCount > 0) specials.set(b.endR, "totalRow");
  sheet.regions.push({
    ...b,
    name,
    pivot,
    rules,
    dataRow,
    dataCol,
    specials,
    specialCols,
    headers: !pivot || yes(a.showColHeaders),
    first: yes(pivot ? a.showRowHeaders : a.showFirstColumn),
    last: !pivot && yes(a.showLastColumn),
    rows: yes(a.showRowStripes),
    cols: yes(a.showColumnStripes ?? a.showColStripes),
  });
}
