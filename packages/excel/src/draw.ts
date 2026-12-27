import { drawShape } from "./shapes.js";
import { sparkline } from "./spark.js";
import type { chartLayer } from "../../charts/src/render.js";
import {
  svg,
  wrapLines,
  type measureText,
  type Axis,
} from "../../rendering/src/index.js";
import {
  richLines,
  tableStyle,
  contains,
  fontCSS,
  type Choices,
} from "./layout.js";
import {
  label,
  type Sheet,
  type Style,
  type Range,
  type Cell,
  type Edge,
} from "./model.js";
export interface Scene {
  charts: ReturnType<typeof chartLayer>;
  sheet: Sheet;
  styles: Style[];
  x: Axis;
  y: Axis;
  z: number;
  grid: boolean;
  selection?: Range;
  filters?: Choices[];
  measure: ReturnType<typeof measureText>;
  image: (bytes: Uint8Array, mime: string) => string;
}
type Rect = { x: number; y: number; width: number; height: number };
function box(s: Scene, b: Range) {
  return {
    x: s.x.start(b.c),
    y: s.y.start(b.r),
    width: s.x.start(b.endC + 1) - s.x.start(b.c),
    height: s.y.start(b.endR + 1) - s.y.start(b.r),
  };
}
function intersects(a: Rect, b: Rect) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}
function decorationIcon(
  layer: SVGGElement,
  b: Rect,
  icon: NonNullable<NonNullable<Cell["effect"]>["icon"]>,
  z: number,
) {
  const { set, level } = icon,
    count = +set[0],
    ratio = level / (count - 1);
  const size = Math.min(16 * z, b.width, b.height);
  const fill = set.endsWith("Gray")
    ? "#737373"
    : ratio < 0.3
      ? "#d34338"
      : ratio > 0.7
        ? "#28a35c"
        : "#edb928";
  const g = svg("svg", {
    x: b.x,
    y: b.y + (b.height - size) / 2,
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    "data-icon": set,
  });
  if (set.includes("Arrows"))
    g.append(
      svg("path", {
        d: "M8 1L15 8H11V15H5V8H1Z",
        fill,
        stroke: "#555",
        "stroke-width": 0.5,
        transform: "rotate(" + 180 * (1 - ratio) + " 8 8)",
      }),
    );
  else if (set.includes("Symbols")) {
    if (set === "3Symbols")
      g.append(svg("circle", { cx: 8, cy: 8, r: 7, fill }));
    g.append(
      svg("path", {
        d: ["M5 5L11 11M5 11L11 5", "M8 4V9M8 10V12", "M3 8L7 11L12 5"][level],
        fill: "none",
        stroke: set === "3Symbols" ? "white" : fill,
        "stroke-width": 2,
      }),
    );
  } else
    g.append(
      svg("circle", {
        cx: 8,
        cy: 8,
        r: 6,
        fill,
        stroke: set.endsWith("2") ? "#222" : "#777",
        "stroke-width": set.endsWith("2") ? 2 : 0.5,
      }),
    );
  layer.append(g);
  return size;
}
function drawText(
  s: Scene,
  layer: SVGGElement,
  cell: Cell,
  style: Style,
  b: Rect,
  clip: Rect,
) {
  const { z } = s,
    f = style.font,
    font = fontCSS(f, z),
    measure = (v: string) => s.measure(v, font);
  const pad = (2 + Math.min(250, style.indent ?? 0) * 10) * z,
    available = Math.max(0, b.width - pad - 2 * z);
  const angle = style.rotation ?? 0;
  const align =
    style.align && style.align !== "general"
      ? style.align
      : cell.numeric
        ? "right"
        : cell.center
          ? "center"
          : "left";
  const mid = align === "center" || align === "centerContinuous",
    right = align === "right";
  const x = mid ? b.x + b.width / 2 : right ? b.x + b.width - pad : b.x + pad;
  const size = (((f.size ?? 11) * 4) / 3) * z,
    lineHeight = size * 1.16;
  let text = cell.text;
  if (cell.numeric && !style.shrink && !angle && measure(text) > available)
    text = "#".repeat(Math.max(1, Math.floor(available / (measure("#") || 8))));
  const rich =
    cell.runs && angle !== 255
      ? richLines(cell.runs, f, z, style.wrap ? available : Infinity, s.measure)
      : undefined;
  const height = rich?.reduce((total, line) => total + line.height, 0);
  const lines = rich
    ? rich.map((line) => line.runs.map((run) => run.text).join(""))
    : angle === 255
      ? Array.from(text)
      : style.wrap
        ? wrapLines(text, available, measure)
        : text.split(/\r?\n/);
  const blockHeight = height ?? lines.length * lineHeight;
  const top =
    b.y +
    (style.vertical === "top"
      ? z
      : style.vertical === "center"
        ? (b.height - blockHeight) / 2
        : b.height - blockHeight - z);
  const degrees = angle === 255 ? 0 : angle > 90 ? angle - 90 : -angle;
  let container: SVGElement = layer;
  let cursor = top;
  if (
    rich ||
    degrees ||
    style.wrap ||
    lines.length > 1 ||
    measure(text) > available ||
    size > b.height ||
    pad > b.width / 2 ||
    style.shrink
  ) {
    container = svg("svg", {
      ...clip,
      viewBox: [clip.x, clip.y, clip.width, clip.height].join(" "),
      overflow: "hidden",
    });
    layer.append(container);
  }
  let group = container;
  if (degrees) {
    const span = rich
      ? rich.reduce((n, l) => Math.max(n, l.width), 0)
      : lines.reduce((n, l) => Math.max(n, measure(l)), 0);
    const center = x + (mid ? 0 : right ? -span / 2 : span / 2);
    const radians = (degrees * Math.PI) / 180;
    const rotatedWidth =
      Math.abs(span * Math.cos(radians)) +
      Math.abs(blockHeight * Math.sin(radians));
    const rotatedHeight =
      Math.abs(span * Math.sin(radians)) +
      Math.abs(blockHeight * Math.cos(radians));
    const fit = Math.min(
      1,
      b.width / Math.max(1, rotatedWidth),
      b.height / Math.max(1, rotatedHeight),
    );
    const dx =
      b.x +
      (mid
        ? b.width / 2
        : right
          ? b.width - (rotatedWidth * fit) / 2
          : (rotatedWidth * fit) / 2);
    const dy =
      b.y +
      (style.vertical === "top"
        ? (rotatedHeight * fit) / 2
        : style.vertical === "center"
          ? b.height / 2
          : b.height - (rotatedHeight * fit) / 2);
    group = svg("g", {
      transform: `translate(${dx} ${dy}) scale(${fit}) rotate(${degrees}) translate(${-center} ${-top - blockHeight / 2})`,
    });
  }
  if (group !== container) container.append(group);
  const decoration = (u?: boolean, t?: boolean) =>
    [u ? "underline" : "", t ? "line-through" : ""].join(" ").trim() ||
    undefined;
  for (const [i, line] of lines.entries()) {
    const dy = rich?.[i].height ?? lineHeight;
    const base = cursor + (dy * 0.91) / 1.16;
    cursor += dy;
    if (!degrees && (base < b.y - size || base > b.y + b.height + size))
      continue;
    const shrink =
      style.shrink && (rich?.[i].width ?? measure(line)) > available;
    const node = svg("text", {
      x,
      y: base,
      "text-anchor": mid ? "middle" : right ? "end" : "start",
      fill:
        cell.effect?.font?.color ||
        cell.color ||
        f.color ||
        (cell.link ? "#0563c1" : "#161616"),
      "text-decoration": decoration(f.underline || !!cell.link, f.strike),
      textLength: shrink ? available : undefined,
      lengthAdjust: shrink ? "spacingAndGlyphs" : undefined,
    });
    node.style.font = font;
    node.style.whiteSpace = "pre";
    if (rich)
      for (const run of rich[i].runs) {
        const span = svg(
          "tspan",
          {
            fill: cell.effect?.font?.color ?? run.font.color,
            "text-decoration": decoration(run.font.underline, run.font.strike),
          },
          run.text,
        );
        span.style.font = fontCSS({ ...f, ...run.font }, z);
        node.append(span);
      }
    else node.textContent = line;
    if (cell.formula)
      node.append(svg("title", {}, "No cached value: " + cell.formula));
    if (cell.jump) {
      node.setAttribute("data-jump", JSON.stringify(cell.jump));
      node.setAttribute("role", "link");
      node.style.cursor = "pointer";
      node.setAttribute("text-decoration", "underline");
      group.append(node);
    } else if (cell.link) {
      const link = svg("a", {
        href: cell.link,
        target: "_blank",
        rel: "noopener noreferrer",
      });
      link.append(node);
      group.append(link);
    } else group.append(node);
  }
}
function border(layer: SVGGElement, line: number[], edge: Edge, z: number) {
  const { type, color } = edge,
    wide =
      type === "thick"
        ? 3
        : type.startsWith("medium")
          ? 2
          : type === "hair"
            ? 0.5
            : 1;
  const dash = /dot/i.test(type)
    ? /dash/i.test(type)
      ? "5 2 1 2"
      : "1 2"
    : /dash/i.test(type)
      ? "5 3"
      : undefined;
  const [x1, y1, x2, y2] = line;
  for (const d of type === "double" ? [-1, 1] : [0]) {
    const dx = x1 === x2 ? d : 0,
      dy = y1 === y2 ? d : 0;
    layer.append(
      svg("line", {
        x1: x1 + dx,
        x2: x2 + dx,
        y1: y1 + dy,
        y2: y2 + dy,
        stroke: color,
        "stroke-width": Math.max(0.5, wide * z),
        "stroke-dasharray": dash,
      }),
    );
  }
}
let patternId = 0;
function patternFill(
  host: SVGElement,
  pattern: NonNullable<Style["pattern"]>,
  bg: string,
  z: number,
) {
  const { type, ink } = pattern;
  const id = "dm-fill-" + ++patternId;
  const tile = svg("pattern", {
    id,
    patternUnits: "userSpaceOnUse",
    width: 8 * z,
    height: 8 * z,
    viewBox: "0 0 8 8",
  });
  tile.append(svg("rect", { width: 8, height: 8, fill: bg }));
  const dots: Record<string, number> = {
    gray0625: 4,
    gray125: 8,
    lightGray: 16,
    mediumGray: 32,
    darkGray: 48,
  };
  const density = dots[type];
  if (density) {
    const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let i = 0; i < 16; i++)
      if (order[i] < density / 4)
        tile.append(
          svg("rect", { x: i % 4, y: i >> 2, width: 1, height: 1, fill: ink }),
        );
    tile.setAttribute("viewBox", "0 0 4 4");
    tile.setAttribute("width", String(4 * z));
    tile.setAttribute("height", String(4 * z));
  } else {
    const paths = [
      /Horizontal|Grid/.test(type) ? "M0 4H8" : "",
      /Vertical|Grid/.test(type) ? "M4 0V8" : "",
      /Down|Trellis/.test(type) ? "M-1 -1L9 9M-1 7L1 9M7 -1L9 1" : "",
      /Up|Trellis/.test(type) ? "M-1 9L9 -1M-1 1L1 -1M7 9L9 7" : "",
    ];
    tile.append(
      svg("path", {
        d: paths.join(" "),
        stroke: ink,
        "stroke-width": type.startsWith("dark") ? 2 : 1,
      }),
    );
  }
  host.append(tile);
  return "url(#" + id + ")";
}
export function pane(
  s: Scene,
  host: SVGSVGElement,
  rect: Rect,
  left: number,
  top: number,
) {
  if (rect.width < 1 || rect.height < 1) return;
  const { x, y, sheet, styles, z } = s;
  const root = svg("svg", {
    ...rect,
    viewBox: [left, top, rect.width, rect.height].join(" "),
    overflow: "hidden",
  });
  host.append(root);
  const bounds = { ...rect, x: left, y: top };
  const cols = x.visible(left, left + rect.width),
    rows = y.visible(top, top + rect.height);
  const bg = svg("g", { "shape-rendering": "crispEdges" }),
    words = svg("g"),
    edges = svg("g", { "shape-rendering": "crispEdges" }),
    controls = svg("g");
  root.append(bg, words, edges, controls);
  // One band per visible record covers empty fields without allocating cells.
  if (sheet.csvHeader !== undefined) {
    words.setAttribute("class", "csv-values");
    const width = x.start(sheet.cols + 1);
    for (const r of rows) {
      if (r > sheet.count) break;
      const header = r === sheet.csvHeader;
      const alternate = r > sheet.csvHeader && (r - sheet.csvHeader) % 2 === 0;
      bg.append(
        svg("rect", {
          "data-record": r,
          class: header ? "csv-header" : alternate ? "csv-even" : "csv-odd",
          x: 0,
          y: y.start(r),
          width,
          height: y.size(r),
          fill: header || alternate ? "#f6f8fa" : "#fff",
        }),
      );
    }
  }
  if (s.grid) {
    const d =
      cols
        .map((c) => "M" + x.start(c) + " " + top + "v" + rect.height)
        .join("") +
      rows
        .map((r) => "M" + left + " " + y.start(r) + "h" + rect.width)
        .join("");
    bg.append(
      svg("path", {
        d,
        stroke: sheet.csvHeader === undefined ? "#d9dce0" : "#d1d9e0",
        fill: "none",
      }),
    );
  }
  function* visibleText(): Generator<[string, string]> {
    for (const r of rows) {
      const row = sheet.rows.get(r);
      if (!row) continue;
      for (const c of cols) {
        const cell = row.get(c);
        if (cell?.text && !cell.runs && !cell.effect)
          yield [cell.text, fontCSS((styles[cell.style] ?? styles[0]).font, z)];
      }
    }
  }
  s.measure.batch(visibleText());
  const merged = sheet.merges.filter((m) => intersects(bounds, box(s, m)));
  const pending = new Map<string, { line: number[]; edge: Edge }>();
  const tiles = new Map<NonNullable<Style["pattern"]>, string>();
  function paint(r: number, c: number, m?: Range) {
    const cell = sheet.rows.get(r)?.get(c);
    let style = styles[cell?.style ?? 0] ?? styles[0];
    const original = style;
    if (sheet.regions.length) style = tableStyle(sheet, r, c, style);
    const effect = cell?.effect;
    if (effect)
      style = {
        ...style,
        bg: effect.bg ?? style.bg,
        font: { ...style.font, ...effect.font },
        edges: { ...style.edges, ...effect.edges },
      };
    const b = m
      ? box(s, m)
      : { x: x.start(c), y: y.start(r), width: x.size(c), height: y.size(r) };
    if (!b.width || !b.height) return;
    const l = b.x,
      t = b.y,
      h = t + b.height,
      w = l + b.width;
    const fi =
      s.filters && w > left
        ? sheet.filters.findIndex(
            (f) =>
              r === f.r && c >= f.c && c <= f.endC && !f.disabled.includes(c),
          )
        : -1;
    if (!cell && !m && fi < 0 && style === original) return;
    let fill = style.bg ?? "#fff";
    if (style.pattern && !effect?.bg) {
      const p = style.pattern;
      if (!tiles.has(p)) tiles.set(p, patternFill(bg, p, fill, z));
      fill = tiles.get(p)!;
    }
    if (m || style.bg)
      bg.append(
        svg("rect", {
          ...b,
          fill,
          stroke: style.bg || (s.grid ? "#d9dce0" : "none"),
        }),
      );
    if (effect?.bar) {
      const { start, end, color } = effect.bar;
      const width = Math.max(0, b.width - 4 * z);
      bg.append(
        svg("rect", {
          x: l + 2 * z + start * width,
          y: t + 2 * z,
          width: width * (end - start),
          height: Math.max(0, b.height - 4 * z),
          fill: color,
          "fill-opacity": 0.72,
          "data-bar": "1",
        }),
      );
    }
    const inset = effect?.icon ? decorationIcon(bg, b, effect.icon, z) : 0;
    if (cell?.spark) sparkline(bg, cell.spark, b, z);
    if (cell?.notes) {
      const size = Math.min(9 * z, b.width, b.height);
      const pin = svg("path", {
        d: "M" + (w - size) + " " + t + "h" + size + "v" + size + "Z",
        fill: cell.thread ? "#8043b0" : "#d02024",
        "data-note": r + "," + c,
        style: "cursor:pointer",
      });
      pin.append(svg("title", {}, cell.notes.join("\n\n")));
      controls.append(pin);
    }
    const sides: Record<string, number[]> = {
      left: [l, t, l, h],
      top: [l, t, w, t],
      bottom: [l, h, w, h],
      right: [w, t, w, h],
    };
    for (const [side, line] of Object.entries(sides)) {
      const other = m
        ? sheet.rows
            .get(side === "bottom" ? m.endR : r)
            ?.get(side === "right" ? m.endC : c)
        : undefined;
      const edge =
        style.edges[side] ?? (other && styles[other.style]?.edges[side]);
      if (!edge) continue;
      const key = line.join(",");
      const weight = (e: Edge) =>
        /double|thick/.test(e.type) ? 3 : /medium/.test(e.type) ? 2 : 1;
      if (!pending.has(key) || weight(pending.get(key)!.edge) < weight(edge))
        pending.set(key, { line, edge });
    }
    const button = fi >= 0 ? Math.min(17 * z, b.width, b.height) : 0;
    if (cell?.text && !effect?.hideValue) {
      const clip = { ...b, x: b.x + inset, width: b.width - button - inset };
      if (
        !m &&
        !button &&
        !cell.numeric &&
        !style.wrap &&
        !style.shrink &&
        !style.rotation &&
        (!style.align || ["left", "general"].includes(style.align))
      ) {
        const needed =
          (cell.runs
            ? cell.runs.reduce(
                (w, run) =>
                  w +
                  s.measure(
                    run.text,
                    fontCSS({ ...style.font, ...run.font }, z),
                  ),
                0,
              )
            : s.measure(cell.text, fontCSS(style.font, z))) +
          5 * z;
        for (let next = c + 1; clip.width < needed && next <= x.count; next++) {
          if (
            sheet.rows.get(r)?.get(next)?.text ||
            merged.some((v) => contains(v, r, next))
          )
            break;
          clip.width += x.size(next);
        }
      }
      if (clip.width > 0)
        drawText(
          s,
          words,
          cell,
          style,
          { ...b, x: b.x + inset, width: b.width - button - inset },
          clip,
        );
    }
    if (button) {
      const active = s.filters![fi].has(c) || sheet.filters[fi].unsupported;
      const g = svg("svg", {
        x: w - button,
        y:
          sheet.csvHeader === undefined
            ? h - button
            : t + (b.height - button) / 2,
        width: button,
        height: button,
        viewBox: "0 0 18 18",
        "data-filter": fi,
        "data-column": c,
        style: "cursor:pointer",
        "aria-label": "Filter " + label(c),
      });
      g.append(
        svg("rect", {
          x: 0.5,
          y: 0.5,
          width: 17,
          height: 17,
          rx: 2,
          fill: "#fafafa",
          stroke: "#aaa",
        }),
        svg("path", {
          d: active ? "M3 4H15L10 10V14L8 15V10Z" : "M5 7H13L9 11Z",
          fill: active ? "#107c41" : "#333",
        }),
      );
      controls.append(g);
    }
  }
  for (const r of rows) {
    // Include the nearest occupied cell to the left for text spilling into the viewport.
    const values = sheet.rows.get(r);
    let previous = 0;
    if (values && cols[0] > sheet.freezeX + 1)
      for (const [c, cell] of values)
        if (
          c > sheet.freezeX &&
          c < cols[0] &&
          c > previous &&
          cell.text &&
          x.size(c)
        )
          previous = c;
    for (const c of previous ? [previous, ...cols] : cols)
      if (!merged.some((m) => contains(m, r, c))) paint(r, c);
  }
  for (const m of merged) paint(m.r, m.c, m);
  for (const { line, edge } of pending.values()) border(edges, line, edge, z);
  for (const p of sheet.pictures) {
    const px = x.start(p.c) + p.x * z,
      py = y.start(p.r) + p.y * z;
    const imageBox = {
      x: px,
      y: py,
      width: p.width * z + (p.endC ? x.start(p.endC) - px : 0),
      height: p.height * z + (p.endR ? y.start(p.endR) - py : 0),
    };
    if (intersects(bounds, imageBox))
      root.append(
        svg("image", {
          ...imageBox,
          href: s.image(p.data, p.mime),
          preserveAspectRatio: "none",
        }),
      );
  }
  for (const shape of sheet.shapes) {
    const px = x.start(shape.c) + shape.x * z,
      py = y.start(shape.r) + shape.y * z;
    const width = (shape.endC ? x.start(shape.endC) - px : 0) + shape.width * z;
    const height =
      (shape.endR ? y.start(shape.endR) - py : 0) + shape.height * z;
    const radius = Math.hypot(width, height) / 2 + 10 * z;
    if (
      intersects(bounds, {
        x: px + width / 2 - radius,
        y: py + height / 2 - radius,
        width: radius * 2,
        height: radius * 2,
      })
    )
      drawShape(root, s, shape);
  }
  if (s.selection) {
    const b = box(s, s.selection);
    if (intersects(bounds, b) && b.width && b.height)
      root.append(
        svg("rect", {
          ...b,
          fill: "#107c41",
          "fill-opacity": 0.055,
          stroke: "#107c41",
          "stroke-width": 2,
          "pointer-events": "none",
        }),
      );
  }

  for (const p of sheet.charts) {
    const px = x.start(p.c) + p.x * z,
      py = y.start(p.r) + p.y * z;
    const box = {
      x: px,
      y: py,
      width: p.width * z + (p.endC ? x.start(p.endC) - px : 0),
      height: p.height * z + (p.endR ? y.start(p.endR) - py : 0),
    };
    if (intersects(bounds, box))
      s.charts.draw(
        root,
        p.preview,
        box,
        z,
        (left >= x.start(sheet.freezeX + 1) ? 1 : 0) +
          (top >= y.start(sheet.freezeY + 1) ? 2 : 0),
      );
  }
}
export function headers(
  host: SVGSVGElement,
  axis: Axis,
  horizontal: boolean,
  start: number,
  offset: number,
  length: number,
  thickness: number,
  selection?: Range,
  gutter = 0,
) {
  if (!thickness || length <= 0) return;
  const root = svg("svg", {
    x: horizontal ? start : gutter,
    y: horizontal ? gutter : start,
    width: horizontal ? length : thickness,
    height: horizontal ? thickness : length,
    overflow: "hidden",
  });
  host.append(root);
  for (const id of axis.visible(offset, offset + length)) {
    const p = axis.start(id) - offset,
      size = axis.size(id);
    const active =
      selection &&
      (horizontal
        ? id >= selection.c && id <= selection.endC
        : id >= selection.r && id <= selection.endR);
    const [x, y, width, height] = horizontal
      ? [p, 0, size, thickness]
      : [0, p, thickness, size];
    const group = svg("g", { [horizontal ? "data-col" : "data-row"]: id });
    group.append(
      svg("rect", {
        x,
        y,
        width,
        height,
        fill: active ? "#d5ebe0" : "#f4f5f6",
        stroke: "#c9cdd1",
        "shape-rendering": "crispEdges",
      }),
    );
    if (size > 8)
      group.append(
        svg(
          "text",
          {
            x: x + width / 2,
            y: y + height / 2 + 4,
            "text-anchor": "middle",
            fill: active ? "#107c41" : "#474b50",
            "font-size": 12,
            "font-weight": active ? 600 : 400,
          },
          horizontal ? label(id) : String(id),
        ),
      );
    if (id > 1 && axis.size(id - 1) === 0)
      group.append(
        svg("path", {
          d: horizontal
            ? "M" + (p + 2) + " 0v" + height
            : "M0 " + (p + 2) + "h" + width,
          stroke: "#81858b",
        }),
      );
    root.append(group);
  }
}
