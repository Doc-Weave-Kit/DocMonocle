import { contains, normalize } from "./layout.js";
import type { Range, Sheet } from "./model.js";
import type { Axis } from "../../rendering/src/index.js";
export type Point = { r: number; c: number };
export type Cursor = { anchor: Point; focus: Point };
function first(a: Axis) {
  return a.at(0);
}
function last(a: Axis, n: number) {
  return a.at(a.start(n + 1) - 0.5);
}
function cell(sheet: Sheet, p: Point) {
  return sheet.merges.find((m) => contains(m, p.r, p.c)) ?? normalize(p, p);
}
export function extend(sheet: Sheet, anchor: Point, focus: Point) {
  const b = normalize(anchor, focus);
  let changed;
  do {
    changed = false;
    for (const m of sheet.merges) {
      if (m.r > b.endR || m.c > b.endC || m.endR < b.r || m.endC < b.c)
        continue;
      if (contains(b, m.r, m.c) && contains(b, m.endR, m.endC)) continue;
      b.r = Math.min(b.r, m.r);
      b.c = Math.min(b.c, m.c);
      b.endR = Math.max(b.endR, m.endR);
      b.endC = Math.max(b.endC, m.endC);
      changed = true;
    }
  } while (changed);
  return b;
}
export function navigate(
  sheet: Sheet,
  x: Axis,
  y: Axis,
  cursor: Cursor | undefined,
  key: string,
  ctrl: boolean,
  shift: boolean,
  page: number,
) {
  const start = { r: first(y), c: first(x) };
  const end = { r: last(y, sheet.usedRows), c: last(x, sheet.usedCols) };
  if (start.r > y.count || start.c > x.count) return;
  const p = cursor?.focus ?? start;
  const anchor = cursor?.anchor ?? start;
  let focus = { ...p };
  const current = cell(sheet, p);
  if (ctrl && key.toLowerCase() === "a")
    return { area: normalize(start, end), anchor: start, focus: end };
  if (key === " " && (ctrl || shift)) {
    const a = normalize(anchor, p);
    if (ctrl) {
      a.r = start.r;
      a.endR = end.r;
    }
    if (shift) {
      a.c = start.c;
      a.endC = end.c;
    }
    return { area: a, anchor, focus: p };
  }
  if (key === "Home") focus = { r: ctrl ? start.r : p.r, c: start.c };
  else if (key === "End") focus = ctrl ? end : { r: p.r, c: end.c };
  else if (key === "PageDown" || key === "PageUp") {
    const offset =
      y.start(p.r) + (key === "PageDown" ? 1 : -1) * Math.max(1, page);
    focus.r = y.at(Math.max(0, Math.min(y.start(end.r + 1) - 0.5, offset)));
  } else if (
    ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(key)
  ) {
    const vertical = key === "ArrowDown" || key === "ArrowUp",
      forward = key === "ArrowDown" || key === "ArrowRight";
    const axis = vertical ? y : x,
      field = vertical ? "r" : "c";
    const step = (v: number) =>
      forward ? axis.at(axis.start(v + 1)) : axis.at(axis.start(v) - 0.5);
    const edge = forward
      ? vertical
        ? current.endR
        : current.endC
      : current[field];
    let i = step(edge);
    const max = ctrl ? end[field] : axis.count;
    if (i < 1 || i > max) return;
    if (ctrl) {
      const filled = (j: number) =>
        !!(vertical ? sheet.rows.get(j)?.get(p.c) : sheet.rows.get(p.r)?.get(j))
          ?.text;
      const run = filled(p[field]) && filled(i);
      while (run || !filled(i)) {
        const n = step(i);
        if (n < 1 || n > max || n === i || (run && !filled(n))) break;
        i = n;
      }
    }
    focus[field] = i;
  } else return;
  if (!x.size(focus.c) || !y.size(focus.r)) return;
  const a = shift ? anchor : focus;
  return { area: extend(sheet, a, focus), anchor: a, focus };
}
