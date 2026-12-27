import { type Xml } from "../../ooxml/src/index.js";
import { fail, limits, type Vector, type Resolve } from "./model.js";
export function numeric(value: string | number | null) {
  if (value === null || String(value).trim() === "" || value === "#N/A")
    return null;
  if (!Number.isFinite(+value)) fail("missing");
  return Number(value);
}
function count(n: Xml) {
  const declared = n.one("ptCount")?.a.val;
  const pts = n.all("pt");
  let size = declared === undefined ? 0 : Number(declared);
  for (const p of pts)
    if (declared === undefined) size = Math.max(size, Number(p.a.idx) + 1);
  if (size > limits.points || pts.length > limits.points) fail("large");
  if (!Number.isInteger(size) || size < 0) fail("missing");
  return size;
}
function points(source: Xml, size: number, numbers: boolean) {
  const result: Vector["values"] = Array(size).fill(null);
  const seen = new Set<number>();
  for (const p of source.all("pt")) {
    const i = Number(p.a.idx);
    if (!Number.isInteger(i) || i < 0 || i >= size || seen.has(i))
      fail("missing");
    seen.add(i);
    const raw = p.one("v")?.text ?? "";
    result[i] = numbers ? numeric(raw) : raw;
  }
  return result;
}
// Honor sparse point indices, including gaps. Never splice a saved cache and live cells.
export function vector(
  node: Xml,
  resolve: Resolve,
  forceNumeric = false,
): Vector {
  const ref =
    node.one("numRef") ?? node.one("strRef") ?? node.one("multiLvlStrRef");
  const cache =
    ref?.one("numCache") ??
    ref?.one("strCache") ??
    ref?.one("multiLvlStrCache") ??
    node.one("numLit") ??
    node.one("strLit");
  const numbers = forceNumeric || !!node.one("numRef") || !!node.one("numLit");
  if (cache) {
    const size = count(cache);
    if (cache.name === "multiLvlStrCache" && size) {
      const levels = cache.all("lvl");
      if (levels.length > 16) fail("large");
      if (!levels.length) fail("missing");
      const columns = levels.map((l) => points(l, size, false)).reverse();
      const previous: string[] = [];
      const expanded = columns.map(() => [] as string[]);
      const values = Array.from({ length: size }, (_, i) => {
        for (let j = 0; j < columns.length; j++) {
          const v = columns[j][i];
          if (v !== null) {
            previous.length = j;
            previous[j] = String(v);
          } else if (j === columns.length - 1) previous[j] = "";
        }
        expanded.forEach((level, j) => level.push(previous[j] ?? ""));
        return previous.filter(Boolean).join(" / ");
      });
      return { values, levels: expanded.reverse() };
    }
    if (size && cache.one("pt")) {
      const values = points(cache, size, numbers);
      return { values, format: cache.one("formatCode")?.text || undefined };
    }
  }
  const f = ref?.one("f")?.text;
  if (f) return resolve(f, numbers);
  fail("missing");
}
