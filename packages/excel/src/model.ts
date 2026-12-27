import type { Preview } from "../../charts/src/model.js";
import type { Anchor } from "./drawings.js";
export interface Font {
  name?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
}
export type Edge = { type: string; color: string };
export interface Style {
  pattern?: { type: string; ink: string };
  customFont?: boolean;
  font: Font;
  bg?: string;
  edges: Record<string, Edge>;
  format: number | string;
  align?: string;
  vertical?: string;
  wrap?: boolean;
  shrink?: boolean;
  indent?: number;
  rotation?: number;
}
export type Run = { text: string; font: Font };
export interface Effect {
  font?: Font;
  bg?: string;
  edges?: Record<string, Edge>;
  bar?: { start: number; end: number; color: string };
  icon?: { set: string; level: number };
  hideValue?: boolean;
}
export interface Cell {
  effect?: Effect;
  spark?: import("./extras.js").Spark;
  notes?: string[];
  thread?: boolean;
  jump?: { sheet: string; area: Range };
  text: string;
  style: number;
  numeric?: boolean;
  center?: boolean;
  runs?: Run[];
  color?: string;
  link?: string;
  formula?: string;
}
export interface Range {
  r: number;
  c: number;
  endR: number;
  endC: number;
}
export type Filter = Range & {
  savedRows?: Map<number, Uint8Array>;
  criteria: Map<number, string[]>;
  unsupported: boolean;
  disabled: number[];
};
export interface Sheet {
  /** Delimited text only. Zero means no header. */
  csvHeader?: number;
  name: string;
  deferred?: boolean;
  paper?: import("./pages.js").Paper;
  warnings: Set<string>;
  regions: import("./tables.js").Region[];
  groups: import("./outline.js").Group[];
  groupedRows: Set<number>;
  groupedCols: Set<number>;
  showOutline: boolean;
  rows: Map<number, Map<number, Cell>>;
  usedRows: number;
  usedCols: number;
  cols: number;
  count: number;
  heights: Map<number, number>;
  automatic: Set<number>;
  widths: Map<number, number>;
  defaultHeight: number;
  defaultWidth?: number;
  fixedHidden?: Set<number>;
  hiddenRows: Set<number>;
  hiddenCols: Set<number>;
  merges: Range[];
  filters: Filter[];
  freezeX: number;
  freezeY: number;
  grid: boolean;
  truncated: boolean;
  charts: (Anchor & { preview: Preview })[];
  chartSheet: boolean;
  shapes: import("./shapes.js").Shape[];
  pictures: (Anchor & { data: Uint8Array; mime: string })[];
}
export interface Book {
  normalFont: Font;
  styles: Style[];
  sheets: Sheet[];
  active: number;
}
export interface DelimitedOptions {
  delimiter?: "," | "\t" | "auto";
  encoding?: "utf-8" | "gbk" | "gb18030";
  header?: boolean;
  /** One-based logical record. Implies header unless explicitly disabled. */
  headerRow?: number;
  className?: string;
  /** Trusted application CSS scoped to this CSV/TSV preview. */
  css?: string;
  freezeHeader?: boolean;
  filters?: boolean;
  autoWidth?: boolean;
}
export interface ParseOptions {
  format?: "xlsx" | "xlsb" | "csv" | "tsv";
  csv?: DelimitedOptions;
  mode?: "preview" | "full" | "auto";
  maxRows?: number;
  formulaFallback?: "formula" | "blank" | "warning";
}
export interface ExcelOptions extends ParseOptions {
  showPageBreaks?: boolean;
  lazySheets?: boolean;
  initialSheet?: string | number;
  showSheetTabs?: boolean;
  showRowHeaders?: boolean;
  showColumnHeaders?: boolean;
  showGridlines?: boolean | "auto";
  enableFilters?: boolean;
  enableSelection?: boolean;
  enableCopy?: boolean;
  allowHideColumns?: boolean;
  allowUnhideColumns?: boolean;
}
export function label(n: number) {
  let s = "";
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
export function address(s: string) {
  const m = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(s);
  if (!m) throw Error("Invalid cell reference");
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + ch.charCodeAt(0) - 64;
  const r = Number(m[2]);
  if (c > 16384 || r > 1048576) throw Error("Cell outside worksheet");
  return { r, c };
}
export function range(s: string): Range {
  const [a, b = a] = s.split(":"),
    p = address(a),
    q = address(b);
  return {
    r: Math.min(p.r, q.r),
    c: Math.min(p.c, q.c),
    endR: Math.max(p.r, q.r),
    endC: Math.max(p.c, q.c),
  };
}
