import { type Xml, yes } from "../../ooxml/src/index.js";
import { svg, wrapLines } from "../../rendering/src/index.js";
import type { Anchor } from "./drawings.js";
import type { Scene } from "./draw.js";

export function shape(n: Xml, box: Anchor, palette: string[]) {
  const p = n.one("spPr"),
    line = p?.one("ln"),
    tr = p?.one("xfrm")?.a;
  const kind =
    p?.one("prstGeom")?.a.prst ?? (n.name === "cxnSp" ? "line" : undefined);
  if (
    !kind ||
    ![
      "rect",
      "roundRect",
      "ellipse",
      "line",
      "straightConnector1",
      "rightArrow",
      "leftArrow",
      "upArrow",
      "downArrow",
      "triangle",
      "diamond",
    ].includes(kind)
  )
    return;
  const style = n.one("style");
  function color(n: Xml | undefined, fallback: string) {
    if (n?.one("noFill")) return "none";
    const fill = n?.one("solidFill") ?? n;
    const rgb = fill?.one("srgbClr")?.a.val,
      scheme = fill?.one("schemeClr")?.a.val;
    if (rgb && /^[a-f0-9]{6}$/i.test(rgb)) return "#" + rgb;
    if (scheme?.match(/^accent[1-6]$/)) return palette[+scheme.at(-1)! - 1];
    if (scheme === "lt1" || scheme === "bg1") return "#fff";
    if (scheme === "dk1" || scheme === "tx1") return "#111";
    return fallback;
  }
  const body = n.one("txBody"),
    font = body?.find("rPr") ?? body?.find("defRPr");
  const arrow = (tag: string) => {
    const type = line?.one(tag)?.a.type;
    return !!type && type !== "none";
  };
  return {
    ...box,
    kind,
    flipX: yes(tr?.flipH),
    flipY: yes(tr?.flipV),
    rotation: (Number(tr?.rot) || 0) / 60000,
    fill: color(p, color(style?.one("fillRef"), "none")),
    stroke: color(line, color(style?.one("lnRef"), "#667085")),
    lineWidth: Math.max(0.5, Number(line?.a.w) / 9525 || 1),
    head: arrow("headEnd"),
    tail: arrow("tailEnd"),
    text: body
      ?.all("p")
      .map((p) =>
        p.children
          .map((r) => (r.name === "br" ? "\n" : (r.one("t")?.text ?? "")))
          .join(""),
      )
      .join("\n"),
    size: Math.min(409, Number(font?.a.sz) / 100 || 11),
    ink: color(font, color(style?.one("fontRef"), "#202020")),
    bold: yes(font?.a.b),
    align: body?.find("pPr")?.a.algn,
    vertical: body?.one("bodyPr")?.a.anchor,
  };
}
export type Shape = NonNullable<ReturnType<typeof shape>>;
export function drawShape(root: SVGSVGElement, s: Scene, p: Shape) {
  const { x, y, z } = s,
    l = x.start(p.c) + p.x * z,
    t = y.start(p.r) + p.y * z;
  const w = p.width * z + (p.endC ? x.start(p.endC) - l : 0),
    h = p.height * z + (p.endR ? y.start(p.endR) - t : 0);
  const group = svg("g", {
    "data-shape": p.kind,
    transform:
      "translate(" +
      l +
      " " +
      t +
      ") rotate(" +
      p.rotation +
      " " +
      w / 2 +
      " " +
      h / 2 +
      ")",
  });
  const g = svg("g", {
    fill: p.fill,
    stroke: p.stroke,
    "stroke-width": z * p.lineWidth,
    transform:
      "translate(" +
      (p.flipX ? w : 0) +
      " " +
      (p.flipY ? h : 0) +
      ") scale(" +
      (p.flipX ? -1 : 1) +
      " " +
      (p.flipY ? -1 : 1) +
      ")",
  });
  group.append(g);
  root.append(group);
  if (p.kind === "line" || p.kind === "straightConnector1") {
    g.append(svg("line", { x1: 0, y1: 0, x2: w, y2: h }));
    const angle = (Math.atan2(h, w) * 180) / Math.PI;
    for (const end of [true, false])
      if (end ? p.tail : p.head)
        g.append(
          svg("path", {
            d: "M0 0L-9 4V-4Z",
            fill: p.stroke,
            transform:
              "translate(" +
              (end ? w : 0) +
              " " +
              (end ? h : 0) +
              ") rotate(" +
              (angle + (end ? 0 : 180)) +
              ") scale(" +
              z +
              ")",
          }),
        );
    return;
  }
  if (w <= 0 || h <= 0) return;
  if (p.kind === "ellipse")
    g.append(svg("ellipse", { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 }));
  else if (p.kind === "rect" || p.kind === "roundRect")
    g.append(
      svg("rect", {
        width: w,
        height: h,
        rx: p.kind === "rect" ? 0 : Math.min(w, h) / 6,
      }),
    );
  else {
    const points =
      p.kind === "triangle"
        ? [
            [0.5, 0],
            [1, 1],
            [0, 1],
          ]
        : p.kind === "diamond"
          ? [
              [0.5, 0],
              [1, 0.5],
              [0.5, 1],
              [0, 0.5],
            ]
          : [
              [0, 0.25],
              [0.65, 0.25],
              [0.65, 0],
              [1, 0.5],
              [0.65, 1],
              [0.65, 0.75],
              [0, 0.75],
            ];
    g.append(
      svg("polygon", {
        points: points
          .map(([a, b]) => {
            if (p.kind === "leftArrow") a = 1 - a;
            if (p.kind === "upArrow" || p.kind === "downArrow")
              [a, b] = [b, p.kind === "upArrow" ? 1 - a : a];
            return a * w + "," + b * h;
          })
          .join(" "),
      }),
    );
  }
  if (!p.text) return;
  const inner = svg("svg", { width: w, height: h, overflow: "hidden" }),
    size = ((p.size * 4) / 3) * z,
    font = (p.bold ? "bold " : "") + size + "px Calibri, Arial, sans-serif";
  const lines = wrapLines(p.text, Math.max(1, w - 16 * z), (v) =>
    s.measure(v, font),
  );
  const y0 =
    p.vertical === "ctr"
      ? (h - lines.length * size * 1.2) / 2
      : p.vertical === "b"
        ? h - lines.length * size * 1.2 - 4 * z
        : 4 * z;
  const align =
    p.align === "ctr" ? "middle" : p.align === "r" ? "end" : "start";
  lines.forEach((line, i) => {
    const text = svg(
      "text",
      {
        x: align === "middle" ? w / 2 : align === "end" ? w - 8 * z : 8 * z,
        y: y0 + size * (1 + i * 1.2),
        "text-anchor": align,
        fill: p.ink,
      },
      line,
    );
    text.style.font = font;
    inner.append(text);
  });
  group.append(inner);
}
