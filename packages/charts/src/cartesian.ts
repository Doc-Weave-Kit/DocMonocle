import { svg, text, label, short, type Surface, type Box } from "./drawing.js";
import { display, fail, type Series } from "./model.js";
import { scale, stack } from "./scale.js";
type Point = [number, number];
function path(points: Point[], smooth = false) {
  let d = "M" + points[0].join(" ");
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1],
      p = points[i],
      a = points[i - 2] ?? prev,
      b = points[i + 1] ?? p;
    if (!smooth) {
      d += "L" + p.join(" ");
      continue;
    }
    const dx = (p[0] - prev[0]) / 3;
    const bounded = (v: number) =>
      Math.max(Math.min(p[1], prev[1]), Math.min(Math.max(prev[1], p[1]), v));
    d +=
      "C" +
      [
        prev[0] + dx,
        bounded(prev[1] + (p[1] - a[1]) / 6),
        p[0] - dx,
        bounded(p[1] - (b[1] - prev[1]) / 6),
        ...p,
      ].join(" ");
  }
  return d;
}
function marker(
  layer: SVGElement,
  s: Series,
  x: number,
  y: number,
  color: string,
) {
  const r = s.size / 2;
  if (s.marker === "square")
    layer.append(
      svg("rect", {
        x: x - r,
        y: y - r,
        width: r * 2,
        height: r * 2,
        fill: color,
      }),
    );
  else if (s.marker === "diamond" || s.marker === "triangle") {
    const pts =
      s.marker === "diamond"
        ? [
            [0, -r],
            [r, 0],
            [0, r],
            [-r, 0],
          ]
        : [
            [0, -r],
            [r, r],
            [-r, r],
          ];
    layer.append(
      svg("polygon", {
        points: pts.map(([a, b]) => [x + a, y + b].join(",")).join(" "),
        fill: color,
      }),
    );
  } else if (s.marker !== "none")
    layer.append(svg("circle", { cx: x, cy: y, r, fill: color }));
}
export function cartesian({ chart, box, measure, root }: Surface) {
  const groups = chart.groups,
    first = groups[0],
    horizontal = first.kind === "bar",
    scatter = first.kind === "scatter";
  const all = groups.flatMap((g) => g.series);
  const longest = all.reduce((a, b) =>
    a.values.length >= b.values.length ? a : b,
  );
  const count = longest.values.length;
  const axis = (id: string) => chart.axes.find((a) => a.id === id);
  const cat = axis(first.xAxis);
  const xValues = all.flatMap(
    (s) => s.x?.filter((x): x is number => x !== null) ?? [],
  );
  const numericX = xValues.length > 0;
  if (numericX && all.some((s) => !s.x)) fail("layout");
  const xScale = numericX ? scale(xValues, cat, false, 6) : undefined;
  const between =
    groups.some(
      (g) => g.kind === "waterfall" || g.kind === "column" || g.kind === "bar",
    ) ||
    (axis(first.yAxis)?.between ?? false);
  const stacks = groups.map((g) => stack(g, chart.blank));
  const ids = Array.from(new Set(groups.map((g) => g.yAxis)));
  const mapped = ids.map((id, i) => {
    const spec = axis(id);
    const selected = groups.filter((g) => g.yAxis === id);
    const percentages = selected.some((g) => g.stack === "percent");
    const values = stacks.flatMap((s, j) =>
      groups[j].yAxis === id
        ? s.flatMap((a) => a.flatMap((p) => (p ? [p.to] : [])))
        : [],
    );
    for (const group of selected)
      for (const s of group.series)
        if (s.trend) values.push(s.trend.start, s.trend.end);
    // Keep a little headroom above positive data on automatic value axes.
    const peak = values.length ? Math.max(...values) : 0;
    const auto =
      !percentages &&
      !scatter &&
      spec?.max === undefined &&
      peak > 0 &&
      peak < Number.MAX_VALUE / 1.05;
    const domain = scale(
      auto ? [...values, peak * 1.05] : values,
      spec,
      true,
      Math.max(2, Math.min(8, Math.floor(box.height / 28))),
    );
    const fmt =
      spec?.format && spec.format !== "General"
        ? spec.format
        : percentages
          ? "0%"
          : selected[0].series[0].format;
    const strings = domain.ticks.map((t) => display(fmt, t, chart.date1904));
    const width = Math.max(
      0,
      ...strings.map((t) => measure(t, "12px Calibri, Arial, sans-serif")),
    );
    const right =
      ids.length > 1
        ? spec?.side === "r" || (i > 0 && axis(ids[0])?.side !== "r")
        : spec?.side === "r";
    return { spec, domain, strings, width, right };
  });
  function axisText(
    s: string,
    x: number,
    y: number,
    anchor = "middle",
    rotate = 0,
  ) {
    text(root, s, x, y, 12, anchor, "#595959", rotate);
  }
  const { x: bx, y: by, width: bw, height: bh } = box;
  const levels = cat?.hidden ? undefined : longest.levels;
  const cats = levels?.[0] ?? longest.categories;
  const depth = (levels?.length ?? 1) - 1;
  const groupWidth = Math.min(90, (bw * 0.35) / Math.max(1, depth));
  const maxCatWidth = Math.max(
    0,
    ...cats
      .slice(0, 100)
      .map((t) => measure(t, "12px Calibri, Arial, sans-serif")),
  );
  const pad = (right: boolean) =>
    mapped
      .filter((m) => m.right === right)
      .reduce(
        (w, m) =>
          w + (m.spec?.hidden ? 0 : m.width + 10 + (m.spec?.title ? 19 : 0)),
        0,
      );
  const endPad =
    between || horizontal
      ? 0
      : Math.min(bw * 0.14, scatter ? 29 : Math.ceil(maxCatWidth / 2) + 4);
  const l =
    bx +
    (horizontal
      ? depth * groupWidth +
        Math.min(maxCatWidth + 10, bw * 0.34) +
        (cat?.title ? 20 : 0)
      : Math.max(endPad, pad(false))) +
    6;
  const r =
    bx +
    bw -
    (horizontal ? mapped[0].width / 2 + 5 : Math.max(pad(true), endPad) + 8);
  const top = by + 9,
    bottom =
      by +
      bh -
      (horizontal ? 0 : depth * 18) -
      ((horizontal ? mapped[0].spec : cat)?.title ? 43 : 25);
  const w = r - l,
    h = bottom - top;
  if (w < 30 || h < 24) fail("layout");
  root.append(
    svg("rect", { x: l, y: top, width: w, height: h, fill: chart.plotFill }),
  );
  const grid = (x1: number, y1: number, x2: number, y2: number) =>
    root.append(
      svg("line", { x1, y1, x2, y2, stroke: "#d9d9d9", "stroke-width": 1 }),
    );
  const extent = horizontal ? h : w;
  let slot = extent / Math.max(1, between ? count : count - 1);
  if (cat?.date && xScale && count > 1) {
    const dates = [...new Set(xValues)].sort((a, b) => a - b);
    for (let i = 1; i < dates.length; i++) {
      const gap = Math.abs(xScale.map(dates[i]) - xScale.map(dates[i - 1]));
      slot = Math.min(slot, extent * gap * (between ? (count - 1) / count : 1));
    }
  }
  const fraction = (i: number, s: Series) => {
    if (xScale) {
      const v = s.x?.[i];
      if (v == null) return 0;
      const f = xScale.map(v);
      return between ? (f * (count - 1) + 0.5) / count : f;
    }
    const f =
      count === 1
        ? 0.5
        : (i + (between ? 0.5 : 0)) / (between ? count : count - 1);
    return cat?.reverse ? 1 - f : f;
  };
  const coordinate = (i: number, s: Series) =>
    horizontal ? bottom - h * fraction(i, s) : l + w * fraction(i, s);
  for (const m of mapped) {
    const { spec, domain, strings, right } = m;
    if (spec?.hidden) continue;
    const every = Math.max(
      1,
      Math.ceil(
        ((domain.ticks.length - 1) * (horizontal ? m.width + 10 : 16)) /
          (horizontal ? w : h),
      ),
    );
    domain.ticks.forEach((v, i) => {
      const f = domain.map(v);
      if (horizontal) {
        const x = l + w * f;
        if (spec?.grid) grid(x, top, x, bottom);
        if (i % every === 0) axisText(strings[i], x, bottom + 17);
      } else {
        const y = bottom - h * f;
        if (spec?.grid) grid(l, y, r, y);
        if (i % every === 0)
          axisText(
            strings[i],
            right ? r + 6 : l - 6,
            y + 4,
            right ? "start" : "end",
          );
      }
    });
    if (spec?.title) {
      if (horizontal) axisText(spec.title, l + w / 2, bottom + 34);
      else
        axisText(
          short(spec.title, h, measure, 12),
          right ? bx + bw - 4 : bx + 11,
          top + h / 2,
          "middle",
          -90,
        );
    }
  }
  if (!cat?.hidden) {
    if (cat?.title) {
      if (horizontal)
        axisText(
          short(cat.title, h, measure, 12),
          bx + 11,
          top + h / 2,
          "middle",
          -90,
        );
      else
        axisText(
          short(cat.title, w, measure, 12),
          l + w / 2,
          bottom + 35 + depth * 18,
        );
    }
    if (xScale && !cat?.date) {
      const each = Math.max(1, Math.ceil((xScale.ticks.length * 56) / w));
      for (const [i, v] of xScale.ticks.entries()) {
        const x = l + w * xScale.map(v);
        if (cat?.grid) grid(x, top, x, bottom);
        if (i % each === 0)
          axisText(display(cat?.format, v, chart.date1904), x, bottom + 17);
      }
    } else {
      const step = Math.max(
        1,
        Math.ceil((horizontal ? 16 : Math.min(120, maxCatWidth + 12)) / slot),
      );
      let previous = -Infinity;
      for (let i = 0; i < count; i += step) {
        const p = coordinate(i, longest);
        const max = horizontal
          ? l - bx - 10 - depth * groupWidth
          : Math.min(slot * step - 3, 2 * Math.min(p - bx, bx + bw - p) + 8);
        const name = short(cats[i], Math.max(10, max), measure, 12);
        if (horizontal) axisText(name, l - 7, p + 4, "end");
        else if (Math.abs(p - previous) > 10) {
          axisText(name, p, bottom + 17);
          previous = p;
        }
      }
    }
  }
  if (levels)
    for (let level = 1; level < levels.length; level++) {
      const row = levels[level];
      const equal = (i: number, j: number) =>
        levels!.slice(level).every((v) => v[i] === v[j]);
      for (let i = 0; i < count; ) {
        let j = i + 1;
        while (j < count && equal(i, j)) j++;
        const start = coordinate(i, longest),
          end = coordinate(j - 1, longest);
        const center = (start + end) / 2;
        if (row[i] && (!horizontal || slot * (j - i) >= 12)) {
          const name = short(
            row[i],
            Math.max(6, horizontal ? groupWidth - 5 : slot * (j - i) - 4),
            measure,
            12,
          );
          const node = text(
            root,
            name,
            horizontal
              ? bx + (cat?.title ? 20 : 0) + (depth - level + 0.5) * groupWidth
              : center,
            horizontal ? center + 4 : bottom + 17 + 18 * level,
            12,
          );
          node.setAttribute("data-category-level", String(level));
        }
        if (i) {
          const edge = (start + coordinate(i - 1, longest)) / 2;
          if (horizontal)
            grid(l, edge, bx + (depth - level) * groupWidth, edge);
          else grid(edge, bottom, edge, bottom + 18 * (level + 1));
        }
        i = j;
      }
    }
  const base = mapped[0].domain;
  const origin = Math.max(0, Math.min(1, base.map(mapped[0].spec?.cross ?? 0)));
  if (horizontal) grid(l + origin * w, top, l + origin * w, bottom);
  else grid(l, bottom - origin * h, r, bottom - origin * h);
  // Nested SVG clips the plotted marks to manual axis bounds without document-global IDs.
  const layer = svg("svg", {
    x: l,
    y: top,
    width: w,
    height: h,
    viewBox: [l, top, w, h].join(" "),
    overflow: "hidden",
  });
  const names = svg("g");
  root.append(layer, names);
  for (const [gi, g] of groups.entries()) {
    const domain = mapped[ids.indexOf(g.yAxis)].domain;
    const pos = (v: number) =>
      horizontal ? l + w * domain.map(v) : bottom - h * domain.map(v);
    const bins = g.stack === "plain" ? g.series.length : 1;
    const space = 1 - g.overlap / 100,
      barSize = slot / (1 + space * (bins - 1) + g.gap / 100);
    const bars =
      g.kind === "waterfall" || g.kind === "bar" || g.kind === "column";
    for (const [si, s] of g.series.entries()) {
      const group = svg("g", {
        "data-kind": g.kind,
        "data-series": s.name,
        "data-axis": g.yAxis,
      });
      layer.append(group);
      const marks = svg("g");
      let points: Point[] = [],
        baseline: Point[] = [];
      function flush() {
        if (points.length) {
          if (g.kind === "area")
            group.append(
              svg("path", {
                d: path(points) + "L" + path(baseline.reverse()).slice(1) + "Z",
                fill: s.color,
              }),
            );
          else if (s.line)
            group.append(
              svg("path", {
                d: path(points, s.smooth),
                fill: "none",
                stroke: s.color,
                "stroke-width": s.lineWidth,
                "stroke-dasharray": s.dash,
                "stroke-linejoin": "round",
              }),
            );
        }
        points = [];
        baseline = [];
      }
      for (const [i, p] of stacks[gi][si].entries()) {
        if (!p) {
          if (chart.blank !== "span") flush();
          continue;
        }
        const fill = s.pointColors[i] ?? s.color;
        const from = pos(p.from),
          end = pos(p.to);
        const center =
          coordinate(i, s) +
          (bars && bins > 1 ? (si - (bins - 1) / 2) * barSize * space : 0);
        if (bars) {
          const a = center - barSize / 2,
            b = Math.min(from, end),
            len = Math.abs(end - from);
          const rect: Box = horizontal
            ? { x: b, y: a, width: len, height: barSize }
            : { x: a, y: b, width: barSize, height: len };
          if (g.kind === "waterfall" && g.connectors && i > 0) {
            const prev = stacks[gi][si][i - 1]!;
            const y = pos(prev.to);
            group.append(
              svg("line", {
                x1: coordinate(i - 1, s) + barSize / 2,
                x2: a,
                y1: y,
                y2: y,
                stroke: "#999",
              }),
            );
          }
          const bar = svg("rect", { ...rect, fill, "data-value": p.value });
          bar.append(
            svg(
              "title",
              {},
              s.name +
                " · " +
                s.categories[i] +
                " · " +
                display(s.format, p.value, chart.date1904),
            ),
          );
          group.append(bar);
        } else {
          points.push([center, end]);
          baseline.push([center, from]);
          if (g.kind !== "area") marker(marks, s, center, end, fill);
        }
        const str = label(
          chart,
          s,
          i,
          g.stack === "percent" ? p.fraction : undefined,
        );
        if (str) {
          const inside =
            s.labels.position === "ctr" ||
            (!s.labels.position && g.stack !== "plain");
          const along = inside ? (from + end) / 2 : end;
          const dir = end >= from ? 1 : -1;
          const x = horizontal ? along + (inside ? 0 : dir * 5) : center;
          const y = horizontal
            ? center + 4
            : along + (inside ? 4 : dir > 0 ? 14 : -6);
          if (x >= bx && x <= bx + bw && y >= by && y <= by + bh)
            text(
              names,
              str,
              x,
              y,
              11,
              horizontal && !inside ? (dir > 0 ? "start" : "end") : "middle",
              inside ? "#fff" : "#404040",
            );
        }
      }
      flush();
      if (s.trend) {
        const t = s.trend;
        group.append(
          svg("line", {
            "data-trend": "linear",
            x1: coordinate(t.from, s),
            x2: coordinate(t.to, s),
            y1: pos(t.start),
            y2: pos(t.end),
            stroke: t.ink,
            "stroke-width": 1.8,
            "stroke-dasharray": "5 3",
          }),
        );
      }
      group.append(marks);
    }
  }
}
