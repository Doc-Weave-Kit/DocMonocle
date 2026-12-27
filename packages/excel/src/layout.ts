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
      return Math.max(
        1,
        Math.round(
          (width === undefined
            ? Math.round(8.43 * digit) + 5
            : colWidth(width, digit)) * z,
        ),
      );
    },
  );
  const y = new Axis(Math.min(1048576, Math.max(sheet.count + 60, 200)), (i) =>
    excluded[i]
      ? 0
      : Math.max(
          1,
          Math.round(
            (((sheet.heights.get(i) ?? sheet.defaultHeight) * 4) / 3) * z,
          ),
        ),
  );
  return { x, y };
}
export type Choices = Map<number, Set<string>>;
export function initial(sheet: Sheet) {
  return sheet.filters.map(
    (f) => new Map([...f.criteria].map(([c, values]) => [c, new Set(values)])),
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
    if (c !== except && !allowed.has(row?.get(c)?.text ?? "")) return false;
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
