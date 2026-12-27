import { Axis } from "../../rendering/src/index.js";
import { type Sheet, type Range, type Font } from "./model.js";
export function fontCSS(f: Font, z: number) {
  const family = (f.name || "Calibri").replace(/["\\\n\r]/g, "");
  return (
    (f.italic ? "italic " : "") +
    (f.bold ? "700 " : "400 ") +
    (((f.size ?? 11) * 4) / 3) * z +
    'px "' +
    family +
    '", Calibri, Arial, sans-serif'
  );
}
export const colWidth = (width: number, digit: number) =>
  Math.trunc(((256 * width + Math.trunc(128 / digit)) / 256) * digit);
export function dimensions(
  sheet: Sheet,
  z: number,
  digit: number,
  hidden: Set<number>,
  excluded: Uint8Array,
) {
  // Round boundaries after scaling to avoid accumulating per-cell zoom error.
  function pixels() {
    let total = 0;
    return (px: number) => {
      const before = Math.round(total);
      total += Math.max(1, px * z);
      return Math.round(total) - before;
    };
  }
  const col = pixels(),
    row = pixels();
  const x = new Axis(
    Math.min(
      16384,
      Math.max(
        sheet.cols + 20,
        64,
        ...sheet.widths.keys(),
        ...sheet.hiddenCols,
      ) + 1,
    ),
    (i) => {
      if (hidden.has(i)) return 0;
      const width = sheet.widths.get(i) ?? sheet.defaultWidth;
      return col(
        width === undefined
          ? Math.round(8.43 * digit) + 5
          : colWidth(width, digit),
      );
    },
  );
  const y = new Axis(Math.min(1048576, Math.max(sheet.count + 60, 200)), (i) =>
    excluded[i]
      ? 0
      : row(((sheet.heights.get(i) ?? sheet.defaultHeight) * 4) / 3),
  );
  return { x, y };
}
export type Choices = Map<number, Set<string> | number>;
export function initial(sheet: Sheet) {
  return sheet.filters.map(
    (f, index): Choices =>
      new Map(
        [...f.criteria].map(([c, values]) => [
          c,
          f.savedRows?.has(c) ? index : new Set(values),
        ]),
      ),
  );
}
export function matches(
  sheet: Sheet,
  r: number,
  choices: Choices,
  except?: number,
) {
  const row = sheet.rows.get(r);
  for (const [c, allowed] of choices)
    if (c !== except) {
      if (typeof allowed === "number") {
        const f = sheet.filters[allowed];
        if (!f.savedRows?.get(c)?.[r - f.r - 1]) return false;
      } else if (!allowed.has(row?.get(c)?.text ?? "")) return false;
    }
  return true;
}
export function hiddenMask(
  sheet: Sheet,
  choices: Choices[],
  changed: Set<number>,
) {
  const mask = new Uint8Array(sheet.count + 1);
  const saved = initial(sheet);
  for (const r of sheet.hiddenRows) {
    if (sheet.fixedHidden?.has(r)) {
      mask[r] = 1;
      continue;
    }
    if (
      sheet.groupedRows.has(r) &&
      !sheet.filters.some(
        (f, i) =>
          r > f.r &&
          r <= f.endR &&
          (f.unsupported || !matches(sheet, r, saved[i])),
      )
    )
      continue;
    // Preserve ambiguous saved hidden rows unless a changed value filter explains them.
    if (
      !sheet.filters.some(
        (f, i) =>
          changed.has(i) &&
          r > f.r &&
          r <= f.endR &&
          !matches(sheet, r, saved[i]),
      )
    )
      mask[r] = 1;
  }
  for (const i of changed) {
    const f = sheet.filters[i];
    for (let r = f.r + 1; r <= Math.min(sheet.count, f.endR); r++)
      if (!matches(sheet, r, choices[i])) mask[r] = 1;
  }
  return mask;
}
export function contains(b: Range, r: number, c: number) {
  return r >= b.r && c >= b.c && r <= b.endR && c <= b.endC;
}
export function normalize(
  a: { c: number; r: number },
  b: { c: number; r: number },
): Range {
  return {
    r: Math.min(a.r, b.r),
    c: Math.min(a.c, b.c),
    endR: Math.max(a.r, b.r),
    endC: Math.max(a.c, b.c),
  };
}
export function filterValues(
  sheet: Sheet,
  index: number,
  c: number,
  choices: Choices,
) {
  const filter = sheet.filters[index],
    values = new Set<string>();
  for (let r = filter.r + 1; r <= Math.min(sheet.count, filter.endR); r++)
    if (matches(sheet, r, choices, c))
      values.add(sheet.rows.get(r)?.get(c)?.text ?? "");
  return [...values].sort();
}
export function hasLargeFilter(sheet: Sheet) {
  return sheet.filters.some((f) => Math.min(f.endR, sheet.count) - f.r > 10000);
}
export interface FilterRequest {
  sheet: number;
  choices: Choices[];
  changed: Set<number>;
  filter?: number;
  column?: number;
}
export type Dispatch = (
  request: FilterRequest,
  callback: (result: Uint8Array | string[]) => void,
) => void;

import type { Style, Edge } from "./model.js";
export function tableStyle(sheet: Sheet, r: number, c: number, style: Style) {
  const t = sheet.regions.find((t) => contains(t, r, c));
  if (!t) return style;
  const font: Font = {},
    edges: Record<string, Edge> = {};
  let bg: string | undefined;
  function apply(key: string | undefined, row = false, col = false) {
    const p = key && t!.rules[key];
    if (!p) return;
    Object.assign(font, p.font);
    bg = p.bg ?? bg;
    const e = p.edges;
    for (const [side, edge] of Object.entries({
      left: col || c === t!.c ? e.left : e.vertical,
      right: col || c === t!.endC ? e.right : e.vertical,
      top: row || r === t!.r ? e.top : e.horizontal,
      bottom: row || r === t!.endR ? e.bottom : e.horizontal,
    }))
      if (edge) edges[side] = edge;
  }
  apply("wholeTable");
  if (r >= t.dataRow && !t.specials.has(r)) {
    if (t.cols && c >= t.dataCol)
      apply(
        (c - t.dataCol) % 2 ? "secondColumnStripe" : "firstColumnStripe",
        false,
        true,
      );
    if (t.rows)
      apply((r - t.dataRow) % 2 ? "secondRowStripe" : "firstRowStripe", true);
  }
  if (t.first && c < (t.pivot ? t.dataCol : t.c + 1))
    apply(t.pivot ? "firstRowSubheading" : "firstColumn", false, true);
  if (t.last && c === t.endC) apply("lastColumn", false, true);
  if (r < t.dataRow && t.headers) {
    apply("headerRow", true);
    if (c === t.c) apply("firstHeaderCell", true, true);
  }
  apply(t.specialCols.get(c), false, true);
  apply(t.specials.get(r), true);
  return {
    ...style,
    font: style.customFont
      ? { ...font, ...style.font }
      : { ...style.font, ...font },
    bg: style.bg ?? bg,
    edges: { ...edges, ...style.edges },
  };
}

// Preserve run boundaries across line breaks. Measure each run in its own font.
export function richLines(
  runs: import("./model.js").Run[],
  font: Font,
  z: number,
  width: number,
  measure: (s: string, font: string) => number,
) {
  type Line = { runs: typeof runs; width: number; height: number };
  const fresh = (): Line => ({
    runs: [],
    width: 0,
    height: (((font.size ?? 11) * 4) / 3) * z * 1.16,
  });
  const lines = [fresh()];
  let line = lines[0];
  function next() {
    lines.push((line = fresh()));
  }
  for (const run of runs) {
    const f = { ...font, ...run.font };
    const css = fontCSS(f, z);
    const add = (text: string, w: number) => {
      if (line.width && line.width + w > width) next();
      const last = line.runs.at(-1);
      if (last && last.font === run.font) last.text += text;
      else line.runs.push({ text, font: run.font });
      line.width += w;
      line.height = Math.max(
        line.height,
        (((f.size ?? 11) * 4) / 3) * z * 1.16,
      );
    };
    for (const token of run.text.match(/\r\n|[\r\n]|[^\S\r\n]+|\S+/gu) ?? []) {
      if (lines.length >= 512) return lines;
      if (/[\r\n]/.test(token)) {
        next();
        continue;
      }
      const w = measure(token, css);
      if (w <= width) add(token, w);
      else
        for (const ch of token) {
          if (lines.length >= 512) return lines;
          add(ch, measure(ch, css));
        }
    }
  }
  return lines;
}
