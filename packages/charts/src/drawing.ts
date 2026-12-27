import { svg } from "../../rendering/src/index.js";
import { display, type Chart, type Series, type Group } from "./model.js";
export { svg };
export type Box = { x: number; y: number; width: number; height: number };
export type Measure = (s: string, font: string) => number;
export type Surface = {
  root: SVGSVGElement;
  measure: Measure;
  chart: Chart;
  box: Box;
};
export function short(s: string, max: number, measure: Measure, size: number) {
  const font = size + "px Calibri, Arial, sans-serif";
  if (measure(s, font) <= max) return s;
  let a = 0,
    b = s.length;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (measure(s.slice(0, m) + "…", font) <= max) a = m;
    else b = m;
  }
  return s.slice(0, a) + "…";
}
export function text(
  parent: SVGElement,
  str: string,
  x: number,
  y: number,
  size = 12,
  anchor = "middle",
  color = "#595959",
  rotation = 0,
) {
  const t = svg(
    "text",
    {
      x,
      y,
      fill: color,
      "font-family": "Calibri, Arial, sans-serif",
      "font-size": size,
      "text-anchor": anchor,
      transform: rotation
        ? "rotate(" + rotation + " " + x + " " + y + ")"
        : undefined,
    },
    str,
  );
  parent.append(t);
  return t;
}
export function pointColor(chart: Chart, series: Series, i: number) {
  return series.pointColors[i] ?? chart.palette[i % chart.palette.length];
}
export function label(chart: Chart, s: Series, i: number, fraction?: number) {
  const l = s.labels,
    v = s.values[i];
  if (v === null) return "";
  const out = [];
  if (l.series) out.push(s.name);
  if (l.category) out.push(s.categories[i]);
  if (l.value) out.push(display(l.format ?? s.format, v, chart.date1904));
  if (l.percent && fraction !== undefined)
    out.push(display(l.format ?? "0%", fraction, chart.date1904));
  return out.join(", ");
}
export function legend(surface: Surface) {
  const { chart, box, root, measure } = surface;
  const position = chart.legend;
  if (!position) return;
  const vertical = ["l", "r", "tr"].includes(position);
  const entries = chart.groups.flatMap((g) =>
    g.kind === "waterfall"
      ? ["Increase", "Decrease", "Total"].map((name, i) => ({
          name,
          color: chart.palette[i],
          kind: g.kind,
        }))
      : g.kind === "pie" || g.kind === "doughnut"
        ? g.series[0].categories.map((name, i) => ({
            name,
            color: pointColor(chart, g.series[0], i),
            kind: g.kind,
          }))
        : g.series.map((s) => ({ name: s.name, color: s.color, kind: g.kind })),
  );
  const itemWidths = entries.map(
    (e) => Math.ceil(measure(e.name, "12px Calibri, Arial, sans-serif")) + 30,
  );
  const max = Math.min(
    Math.max(...itemWidths),
    box.width * (vertical ? 0.34 : 1),
  );
  const columns = vertical ? 1 : Math.max(1, Math.floor(box.width / max));
  const rows = Math.ceil(entries.length / columns);
  const width = vertical ? max : box.width,
    height = vertical ? box.height : Math.min(box.height * 0.3, rows * 19 + 4);
  const across = position === "l" ? box.x : box.x + box.width - width;
  const top = position === "b" ? box.y + box.height - height : box.y;
  const visible = Math.min(entries.length, Math.floor(height / 19) * columns);
  for (let i = 0; i < visible; i++) {
    const entry = entries[i],
      r = Math.floor(i / columns),
      c = i % columns;
    const perRow = Math.min(columns, entries.length - r * columns);
    const x = across + (width - perRow * max) / 2 + c * max;
    const y =
      top + (height - Math.ceil(visible / columns) * 19) / 2 + 10 + r * 19;
    const last = i === visible - 1 && visible < entries.length;
    if (!last)
      root.append(
        svg("rect", {
          x: x + 3,
          y: y - (entry.kind === "line" ? 1.5 : 5),
          width: 13,
          height: entry.kind === "line" ? 3 : 10,
          fill: entry.color,
        }),
      );
    text(
      root,
      last ? "…" : short(entry.name, max - 23, measure, 12),
      x + 20,
      y + 4,
      12,
      "start",
    );
  }
  if (vertical) {
    box.width -= width + 6;
    if (position === "l") box.x += width + 6;
  } else {
    box.height -= height + 4;
    if (position !== "b") box.y += height + 4;
  }
}
export function circles({ chart, root, box, measure }: Surface, g: Group) {
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  const radius = Math.min(box.width, box.height) / 2 - 6;
  const hole = g.kind === "pie" ? 0 : (radius * g.hole) / 100;
  const ring = (radius - hole) / g.series.length;
  g.series.forEach((s, k) => {
    const total = s.values.reduce<number>(
      (sum, v) => sum + Math.abs(v ?? 0),
      0,
    );
    if (!total || !Number.isFinite(total)) throw Error("missing");
    const inner = hole + k * ring,
      outer = inner + ring;
    const point = (r: number, a: number) =>
      [cx + r * Math.sin(a), cy - r * Math.cos(a)].join(" ");
    let a = (g.angle * Math.PI) / 180;
    s.values.forEach((value, i) => {
      if (!value) return;
      const f = Math.abs(value) / total,
        end = a + Math.PI * 2 * f,
        mid = (a + end) / 2;
      // Two arcs also cover the single-category, full-circle case.
      const arc = (r: number, dir: number, t: number) =>
        "A" + r + " " + r + " 0 0 " + dir + " " + point(r, t);
      const d =
        "M" +
        point(outer, a) +
        arc(outer, 1, mid) +
        arc(outer, 1, end) +
        "L" +
        point(inner, end) +
        (inner ? arc(inner, 0, mid) + arc(inner, 0, a) : "") +
        "Z";
      const path = svg("path", {
        d,
        fill: pointColor(chart, s, i),
        stroke: "#fff",
        "stroke-width": 1,
        "data-point": i,
      });
      path.append(
        svg(
          "title",
          {},
          s.categories[i] + " · " + display(s.format, value, chart.date1904),
        ),
      );
      root.append(path);
      a = end;
    });
    a = (g.angle * Math.PI) / 180;
    s.values.forEach((value, i) => {
      if (!value) return;
      const f = Math.abs(value) / total,
        mid = a + Math.PI * f;
      a += f * Math.PI * 2;
      const name = label(chart, s, i, f);
      if (!name) return;
      const dist = inner ? inner + ring / 2 : outer * 0.69;
      const width = measure(name, "12px Calibri, Arial, sans-serif");
      if (width <= 2 * Math.PI * dist * f && width < outer * 0.9) {
        const node = text(
          root,
          name,
          cx + dist * Math.sin(mid),
          cy - dist * Math.cos(mid) + 4,
          12,
          "middle",
          "#fff",
        );
        node.setAttribute(
          "style",
          "paint-order:stroke;stroke:#2226;stroke-width:2px",
        );
      }
    });
  });
}
