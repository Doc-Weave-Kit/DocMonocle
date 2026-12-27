import { type Xml, yes, clamp } from "../../ooxml/src/index.js";
import { type Sheet, range, type Range } from "./model.js";
import { type Axis, svg } from "../../rendering/src/index.js";
import type { Scene } from "./draw.js";

export interface Paper {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  rows: number[];
  cols: number[];
  area?: Range;
  zoom: number;
  fit?: [number, number];
}
export function paper(
  root: Xml,
  area: string | undefined,
  sheet: Sheet,
  limit: number,
): Paper {
  const setup = root.one("pageSetup")?.a ?? {},
    m = root.one("pageMargins")?.a ?? {};
  const sizes: Record<string, number[]> = {
    "1": [816, 1056],
    "3": [1056, 1632],
    "5": [816, 1344],
    "8": [1123, 1587],
    "9": [794, 1123],
    "11": [559, 794],
    "12": [1361, 1924],
    "13": [688, 972],
  };
  const key = setup.paperSize ?? "1";
  if (!Object.hasOwn(sizes, key))
    sheet.warnings.add("Page breaks use Letter for an unknown paper size.");
  let [width, height] = Object.hasOwn(sizes, key) ? sizes[key] : sizes["1"];
  if (setup.orientation === "landscape") [width, height] = [height, width];
  const breaks = (tag: string) =>
    (root.one(tag)?.all("brk") ?? [])
      .filter((n) => n.a.man === undefined || yes(n.a.man))
      .map((n) => Number(n.a.id));

  const p: Paper = {
    width,
    height,
    left: clamp(+(m.left ?? 0.7), 0, 10) * 96,
    right: clamp(+(m.right ?? 0.7), 0, 10) * 96,
    top: clamp(+(m.top ?? 0.75), 0, 10) * 96,
    bottom: clamp(+(m.bottom ?? 0.75), 0, 10) * 96,
    rows: breaks("rowBreaks"),
    cols: breaks("colBreaks"),
    zoom: clamp(Number(setup.scale ?? 100), 10, 400) / 100,
  };
  if (yes(root.one("sheetPr")?.one("pageSetUpPr")?.a.fitToPage))
    p.fit = [
      clamp(Number(setup.fitToWidth ?? 1), 0, 32767),
      clamp(Number(setup.fitToHeight ?? 1), 0, 32767),
    ];
  if (area) {
    try {
      const ref =
        /^(?:'(?:[^']|'')+'|[^!,]+)!(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)$/i.exec(
          area,
        );
      if (!ref) throw Error();
      const b = range(ref[1]);
      if (b.endR > limit) sheet.truncated = true;
      p.area = { ...b, endR: Math.min(limit, b.endR) };
      sheet.count = Math.max(sheet.count, p.area.endR);
      sheet.cols = Math.max(sheet.cols, b.endC);
    } catch {
      sheet.warnings.add(
        "Multiple or non-rectangular print areas use the loaded sheet bounds.",
      );
    }
  }
  return p;
}
type Span = { start: number; end: number; manual: boolean };
export function paginate(scene: Scene) {
  const { sheet, x, y, z } = scene;
  const p = sheet.paper!;
  const area = p.area ?? { r: 1, c: 1, endR: sheet.count, endC: sheet.cols };
  const width = p.width - p.left - p.right,
    height = p.height - p.top - p.bottom;
  if (width < 1 || height < 1 || area.r > area.endR) return;
  function split(
    axis: Axis,
    start: number,
    end: number,
    breaks: number[],
    size: number,
    ratio: number,
  ) {
    const spans: Span[] = [],
      manual = new Set(breaks);
    let origin = axis.start(start);
    for (let i = start; i <= end; i++) {
      const edge = axis.start(i),
        next = axis.start(i + 1);
      if (
        edge > origin &&
        (manual.has(i - 1) || (next - origin) * ratio > size + 0.001)
      ) {
        spans.push({ start: origin, end: edge, manual: manual.has(i - 1) });
        origin = edge;
      }
    }
    if (axis.start(end + 1) > origin)
      spans.push({ start: origin, end: axis.start(end + 1), manual: true });
    return spans;
  }
  function fit(
    axis: Axis,
    start: number,
    end: number,
    size: number,
    count: number,
  ) {
    if (!count || !p.fit) return 1;
    if ((axis.start(end + 1) - axis.start(start)) / z <= size) return 1;
    let a = 0,
      b = 1;
    for (let k = 0; k < 16; k++) {
      const scale = (a + b) / 2;
      let origin = axis.start(start),
        pages = 1;
      for (let i = start; i <= end && pages <= count; i++) {
        if (
          axis.start(i) > origin &&
          ((axis.start(i + 1) - origin) * scale) / z > size + 0.001
        ) {
          origin = axis.start(i);
          pages++;
        }
      }
      if (pages <= count) a = scale;
      else b = scale;
    }
    return a;
  }
  const ratio =
    (p.fit
      ? Math.max(
          0.1,
          Math.min(
            fit(x, area.c, area.endC, width, p.fit[0]),
            fit(y, area.r, area.endR, height, p.fit[1]),
          ),
        )
      : p.zoom) / z;
  const cols = split(x, area.c, area.endC, p.fit ? [] : p.cols, width, ratio);
  const rows = split(y, area.r, area.endR, p.fit ? [] : p.rows, height, ratio);
  if (!cols.length || !rows.length) return;
  return { rows, cols, ratio, count: cols.length * rows.length, width, height };
}
export type Pages = ReturnType<typeof paginate>;
export function breaks(
  root: SVGSVGElement,
  pages: Pages,
  box: { x: number; y: number; width: number; height: number },
  left: number,
  top: number,
) {
  if (!pages || box.width < 1 || box.height < 1) return;
  const layer = svg("svg", {
    ...box,
    overflow: "hidden",
    "pointer-events": "none",
    "data-breaks": true,
  });
  root.append(layer);
  const { rows, cols } = pages;
  const x = cols[0].start - left,
    y = rows[0].start - top,
    w = cols.at(-1)!.end - cols[0].start,
    h = rows.at(-1)!.end - rows[0].start;
  layer.append(
    svg("path", {
      d:
        "M0 0h" +
        box.width +
        "v" +
        box.height +
        "H0Z M" +
        x +
        " " +
        y +
        "h" +
        w +
        "v" +
        h +
        "h" +
        -w +
        "Z",
      "fill-rule": "evenodd",
      fill: "#69747d",
      "fill-opacity": 0.34,
    }),
    svg("rect", {
      x,
      y,
      width: w,
      height: h,
      fill: "none",
      stroke: "#2654ca",
      "stroke-width": 3,
    }),
  );
  for (const horizontal of [true, false]) {
    const spans = horizontal ? cols : rows,
      origin = horizontal ? left : top,
      extent = horizontal ? box.width : box.height;
    for (const s of spans) {
      if (s.end <= origin) continue;
      if (s.end > origin + extent || s === spans.at(-1)) break;
      const edge = s.end - origin;
      layer.append(
        svg("path", {
          d: horizontal
            ? "M" + edge + " " + y + "v" + h
            : "M" + x + " " + edge + "h" + w,
          stroke: "#2654ca",
          "stroke-width": 2,
          "stroke-dasharray": s.manual ? undefined : "5 3",
          "data-break": s.manual ? "manual" : "auto",
        }),
      );
    }
  }
}
