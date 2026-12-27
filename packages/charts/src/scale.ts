import { fail, type Group, type AxisSpec } from "./model.js";
export interface Segment {
  from: number;
  to: number;
  value: number;
  fraction: number;
}
export function stack(group: Group, blank: string) {
  if (group.kind === "waterfall") {
    let running = 0;
    return [
      group.series[0].values.map((v, i) => {
        if (v === null) fail("missing");
        const from = group.totals?.has(i) ? 0 : running;
        running = from + v;
        if (!Number.isFinite(running)) fail("layout");
        return { from, to: running, value: v, fraction: 0 };
      }),
    ];
  }
  const up: number[] = [],
    down: number[] = [],
    total: number[] = [];
  if (group.stack === "percent")
    for (const s of group.series)
      s.values.forEach(
        (v, i) => (total[i] = (total[i] ?? 0) + Math.abs(v ?? 0)),
      );
  return group.series.map((s) =>
    s.values.map((value, i): Segment | null => {
      if (value === null && blank !== "zero") return null;
      const raw = value ?? 0,
        fraction = total[i] ? raw / total[i] : 0;
      const v = group.stack === "percent" ? fraction : raw;
      const base = v < 0 ? down : up;
      const from = group.stack === "plain" ? 0 : (base[i] ?? 0);
      const to = (base[i] = from + v);
      if (!Number.isFinite(to)) fail("layout");
      return { from, to, value: raw, fraction };
    }),
  );
}
function nice(n: number) {
  const unit = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].find((k) => k * unit >= n) ?? 10) * unit;
}
export function scale(
  values: number[],
  axis?: AxisSpec,
  includeZero = true,
  divisions = 5,
) {
  if (!values.length) values = [0];
  let low = Math.min(...values),
    high = Math.max(...values);
  if (includeZero) {
    low = Math.min(0, low);
    high = Math.max(0, high);
  }
  if (low === high) {
    const d = low ? Math.abs(low) * 0.1 : 1;
    if (low) low -= d;
    high += d;
  }
  low = axis?.min ?? low;
  high = axis?.max ?? high;
  if (low >= high) fail("layout");
  const step = axis?.step ?? nice((high - low) / divisions);
  if (step <= 0 || !Number.isFinite(step)) fail("layout");
  if (axis?.min == null) low = Math.floor(low / step + 1e-10) * step;
  if (axis?.max == null) high = Math.ceil(high / step - 1e-10) * step;
  const n = Math.floor((high - low) / step + 1e-8);
  if (n > 500 || !Number.isFinite(n) || high <= low) fail("layout");
  const ticks = Array.from({ length: n + 1 }, (_, i) => {
    const value = low + i * step;
    return Math.abs(value) < step * 1e-10 ? 0 : Number(value.toPrecision(12));
  });
  return {
    low,
    high,
    ticks,
    map: (v: number) => {
      const ratio = (v - low) / (high - low);
      if (!Number.isFinite(ratio) || Math.abs(ratio) > 1e8) fail("layout");
      return axis?.reverse ? 1 - ratio : ratio;
    },
  };
}
