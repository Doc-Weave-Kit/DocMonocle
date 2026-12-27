import { svg } from "../../rendering/src/index.js";
import type { Spark } from "./extras.js";
export function sparkline(
  layer: SVGGElement,
  s: Spark,
  b: { x: number; y: number; width: number; height: number },
  z: number,
) {
  const w = b.width - 6 * z,
    h = b.height - 6 * z;
  if (w <= 0 || h <= 0) return;
  const node = svg("svg", { ...b, overflow: "hidden", "data-spark": s.kind });
  layer.append(node);
  const win = s.kind === "stacked",
    line = s.kind === "line",
    step = w / Math.max(1, s.values.length - (line ? 1 : 0));
  const lo = win ? -1 : line ? s.min : Math.min(0, s.min),
    hi = win ? 1 : line ? s.max : Math.max(0, s.max);
  const y = (v: number) =>
    3 * z + (hi === lo ? h / 2 : (h * (hi - v)) / (hi - lo));
  const base = y(0);
  if (s.axis && lo <= 0 && hi >= 0)
    node.append(
      svg("line", { x1: 2, x2: w + 4 * z, y1: base, y2: base, stroke: s.axis }),
    );
  let path = "",
    move = true;
  s.values.forEach((v, i) => {
    if (v === null) {
      if (s.gap !== "span") move = true;
      return;
    }
    const x = 3 * z + i * step,
      top = y(win ? Math.sign(v) : v);
    const fill = s.markers[i] ?? (v < 0 ? s.negative : s.ink);
    if (line) {
      path += (move ? "M" : "L") + x + " " + top;
      move = false;
      if (s.markers[i] || s.values.length === 1)
        node.append(svg("circle", { cx: x, cy: top, r: 2 * z, fill }));
    } else if (v !== 0)
      node.append(
        svg("rect", {
          x: x + step * 0.12,
          y: Math.min(base, top),
          width: step * 0.76,
          height: Math.abs(base - top),
          fill,
        }),
      );
  });
  if (path)
    node.prepend(
      svg("path", {
        d: path,
        fill: "none",
        stroke: s.ink,
        "stroke-width": s.width * z,
      }),
    );
}
