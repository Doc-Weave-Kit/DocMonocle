import { cartesian } from "./cartesian.js";
import {
  legend,
  circles,
  svg,
  short,
  text,
  type Surface,
  type Box,
  type Measure,
} from "./drawing.js";
import { messages, type Issue, type Preview } from "./model.js";
import { wrapLines } from "../../rendering/src/index.js";

function notice(
  root: SVGSVGElement,
  reason: Issue,
  w: number,
  h: number,
  measure: Measure,
) {
  const message = messages[reason];
  root.replaceChildren(
    svg("title", {}, message),
    svg("rect", { width: w, height: h, fill: "#fafbfc", stroke: "#d6dce0" }),
  );
  root.setAttribute("data-issue", reason);
  root.setAttribute("aria-label", message);
  const size = Math.max(7, Math.min(14, Math.sqrt((w * h) / 100)));
  const lines = wrapLines(message, Math.max(w * 0.9, 10), (s) =>
    measure(s, size + "px Calibri, Arial, sans-serif"),
  );
  const dy = Math.min(size * 1.4, h / (lines.length + 1));
  for (let i = 0; i < lines.length; i++)
    text(
      root,
      lines[i],
      w / 2,
      h / 2 + (i - (lines.length - 1) / 2) * dy + dy * 0.23,
      Math.min(size, dy * 0.9),
    );
}
function build(p: Preview, w: number, h: number, measure: Measure) {
  const root = svg("svg", {
    viewBox: [0, 0, w, h].join(" "),
    overflow: "hidden",
    role: "img",
    "data-chart": "true",
    "data-pivot": String(p.pivot),
    preserveAspectRatio: "none",
  });
  if ("issue" in p) notice(root, p.issue, w, h, measure);
  else
    try {
      const title = p.title || (p.pivot ? "PivotChart" : "Chart");
      root.setAttribute("aria-label", title);
      root.append(
        svg("title", {}, title),
        svg("rect", {
          width: w,
          height: h,
          fill: p.background,
          stroke: "#c6cbd0",
          "stroke-width": 1.5,
        }),
      );
      const box = { x: 10, y: 10, width: w - 20, height: h - 20 };
      const surface: Surface = { chart: p, root, box, measure };
      if (p.title) {
        const size = Math.min(19, Math.max(13, w / 24));
        text(
          root,
          short(p.title, w - 24, measure, size),
          w / 2,
          box.y + size,
          size,
        );
        box.y += size + 10;
        box.height -= size + 10;
      }
      legend(surface);
      if (box.height < 30 || box.width < 40) throw Error("layout");
      const first = p.groups[0];
      if (first.kind === "pie" || first.kind === "doughnut")
        circles(surface, first);
      else cartesian(surface);
    } catch (e) {
      notice(
        root,
        e instanceof Error && e.message === "missing" ? "missing" : "layout",
        w,
        h,
        measure,
      );
    }
  return root;
}
// One reusable SVG for each intersecting pane. Remove stale entries on the next frame.
export function chartLayer(measure: Measure) {
  const cache = new Map<
    Preview,
    Map<number, { node: SVGSVGElement; w: number; h: number; frame: number }>
  >();
  let frame = 0;
  return {
    begin() {
      frame++;
    },
    draw(
      parent: SVGSVGElement,
      p: Preview,
      rect: Box,
      z: number,
      pane: number,
    ) {
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        !Object.values(rect).every(Number.isFinite)
      )
        return;
      const w = rect.width / z,
        h = rect.height / z;
      let entries = cache.get(p);
      if (!entries) {
        entries = new Map();
        cache.set(p, entries);
      }
      let item = entries.get(pane);
      if (!item || item.w !== w || item.h !== h) {
        item = { node: build(p, w, h, measure), w, h, frame };
        entries.set(pane, item);
      }
      item.frame = frame;
      for (const [key, value] of Object.entries(rect))
        item.node.setAttribute(key, String(value));
      parent.append(item.node);
    },
    end() {
      for (const [p, entries] of cache) {
        for (const [key, item] of entries)
          if (item.frame !== frame) entries.delete(key);
        if (!entries.size) cache.delete(p);
      }
    },
  };
}
