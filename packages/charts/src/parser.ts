import { waterfall } from "./waterfall.js";
import { type Xml, xml, yes, clamp } from "../../ooxml/src/index.js";
import {
  type Preview,
  type Series,
  type Group,
  type ChartKind,
  type Resolve,
  type AxisSpec,
  display,
  fail,
  limits,
  messages,
  type Issue,
} from "./model.js";
import { vector, numeric } from "./values.js";

const defaults = ["4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"];
export function themeColors(theme?: Xml) {
  const scheme = theme?.find("clrScheme");
  return defaults.map((fallback, i) => {
    const a = scheme?.one("accent" + (i + 1))?.children[0]?.a;
    const raw = a?.lastClr ?? a?.val;
    return "#" + (raw && /^[\da-f]{6}$/i.test(raw) ? raw : fallback);
  });
}
function color(node: Xml | undefined, palette: string[]) {
  const fill = node?.one("solidFill");
  const rgb = fill?.one("srgbClr")?.a.val;
  if (rgb && /^[\da-f]{6}$/i.test(rgb)) return "#" + rgb;
  const name = fill?.one("schemeClr")?.a.val;
  if (name?.match(/^accent[1-6]$/)) {
    const base = palette[+name.at(-1)! - 1];
    const channels = [1, 3, 5].map(
      (i) => parseInt(base.slice(i, i + 2), 16) / 255,
    );
    const l = (Math.min(...channels) + Math.max(...channels)) / 2;
    let next = l;
    for (const t of fill!.one("schemeClr")!.children) {
      if (t.name === "lumMod") next *= +t.a.val / 100000;
      if (t.name === "lumOff") next += +t.a.val / 100000;
    }
    if (l === next) return base;
    next = clamp(next, 0, 1);
    const ratio = Math.min(next, 1 - next) / (Math.min(l, 1 - l) || 1);
    return (
      "#" +
      channels
        .map((c) =>
          Math.round(255 * clamp(next + (c - l) * ratio, 0, 1))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  if (name === "lt1" || name === "bg1") return "#ffffff";
  if (name === "dk1" || name === "tx1") return "#000000";
}
function val(n: Xml | undefined, key: string) {
  return n?.one(key)?.a.val;
}
function num(n: Xml | undefined, key: string) {
  const s = val(n, key);
  if (s !== undefined) {
    if (!Number.isFinite(+s)) fail("layout");
    return +s;
  }
}
function enabled(n: Xml | undefined, k: string, def = false) {
  return n?.one(k) ? yes(val(n, k) ?? "1") : def;
}
function text(n: Xml | undefined, resolve: Resolve): string {
  const tx = n?.one("tx");
  if (!tx) return "";
  if (tx.one("rich"))
    return tx
      .one("rich")!
      .all("p")
      .map((p) => p.children.map((r) => r.one("t")?.text ?? "").join(""))
      .join(" ");
  if (tx.one("strRef")) return String(vector(tx, resolve).values[0] ?? "");
  return tx.one("v")?.text ?? "";
}
function axis(n: Xml, resolve: Resolve): AxisSpec {
  const scale = n.one("scaling");
  if (scale?.one("logBase") || n.one("dispUnits")) fail("layout");
  const hidden = enabled(n, "delete");
  return {
    id: val(n, "axId") ?? "",
    side: val(n, "axPos") ?? "l",
    reverse: val(scale, "orientation") === "maxMin",
    min: num(scale, "min"),
    max: num(scale, "max"),
    step: num(n, "majorUnit"),
    format: n.one("numFmt")?.a.formatCode,
    title: text(n.one("title"), resolve),
    grid: !!n.one("majorGridlines"),
    hidden: hidden || val(n, "tickLblPos") === "none",
    date: n.name === "dateAx",
    between: n.one("crossBetween")
      ? val(n, "crossBetween") === "between"
      : undefined,
    cross: num(n, "crossesAt"),
  };
}
const kinds = new Map<string, ChartKind>([
  ["barChart", "column"],
  ["lineChart", "line"],
  ["areaChart", "area"],
  ["pieChart", "pie"],
  ["doughnutChart", "doughnut"],
  ["scatterChart", "scatter"],
]);
export function readChart(
  bytes: Uint8Array | undefined,
  resolve: Resolve,
  palette: string[],
  date1904: boolean,
  budget: { used: number },
): Preview {
  let pivot = false;
  try {
    if (!bytes) fail("missing");
    if (bytes.length > limits.xml || !bytes.length) fail("large");
    const root = xml(bytes);
    if (root.name !== "chartSpace") fail("unsupported");
    if (root.one("chartData"))
      return waterfall(root, resolve, palette, date1904, budget);
    const chart = root.one("chart"),
      plot = chart?.one("plotArea");
    pivot = !!root.one("pivotSource") || !!chart?.one("pivotFmts");
    if (!plot || !chart) fail("unsupported");
    const nodes = plot.children.filter((n) => n.name.endsWith("Chart"));
    if (!nodes.length || nodes.some((n) => !kinds.has(n.name)))
      fail("unsupported");
    const axes = plot.children
      .filter((n) => ["catAx", "valAx", "dateAx"].includes(n.name))
      .map((n) => axis(n, resolve));
    let points = 0,
      seriesCount = 0;
    const groups: Group[] = nodes.map((node) => {
      let kind = kinds.get(node.name)!;
      if (kind === "column" && val(node, "barDir") === "bar") kind = "bar";
      const stack = val(node, "grouping");
      const [xAxis = "", yAxis = ""] = node.all("axId").map((n) => n.a.val);
      const gap = clamp(num(node, "gapWidth") ?? 150, 0, 500);
      const scatterStyle = val(node, "scatterStyle") ?? "marker";
      const series: Series[] = node.all("ser").map((ser) => {
        if (++seriesCount > limits.series) fail("large");
        const trend = ser.one("trendline");
        if (ser.one("errBars") || ser.all("trendline").length > 1)
          fail("layout");
        if (
          trend &&
          (val(trend, "trendlineType") !== "linear" ||
            !["line", "scatter", "column"].includes(kind) ||
            stack?.toLowerCase().includes("stacked") ||
            trend.one("intercept") ||
            num(trend, "forward") ||
            num(trend, "backward") ||
            enabled(trend, "dispEq") ||
            enabled(trend, "dispRSqr") ||
            trend.one("trendlineLbl") ||
            trend.one("name") ||
            trend.one("spPr")?.one("ln")?.one("noFill"))
        )
          fail("layout");
        const dataNode = ser.one(kind === "scatter" ? "yVal" : "val");
        if (!dataNode) fail("missing");
        const data = vector(dataNode, resolve, true);
        if (
          (points += data.values.length) > limits.points ||
          (budget.used += data.values.length) > limits.bookPoints
        )
          fail("large");
        const cat = ser.one(kind === "scatter" ? "xVal" : "cat");
        const categories = cat
          ? vector(cat, resolve, kind === "scatter")
          : undefined;
        if (categories && categories.values.length !== data.values.length)
          fail("missing");
        const hidden = enabled(chart, "plotVisOnly", true);
        const indices = data.values
          .map((_, i) => i)
          .filter(
            (i) => !hidden || !(data.hidden?.[i] || categories?.hidden?.[i]),
          );
        const values = indices.map((i) => numeric(data.values[i]));
        const x =
          kind === "scatter"
            ? indices.map((i) =>
                categories ? numeric(categories.values[i]) : i + 1,
              )
            : axes.find((a) => a.id === xAxis)?.date && categories
              ? indices.map((i) => numeric(categories.values[i]))
              : undefined;
        if (x?.some((v, i) => v === null && values[i] !== null))
          fail("missing");
        const date = axes.find((a) => a.id === xAxis)?.date;
        if (date && (!x || x.includes(null))) fail("missing");
        const cats = indices.map((i) => {
          const v = categories?.values[i];
          return typeof v === "number"
            ? display(
                axes.find((a) => a.id === xAxis)?.format ??
                  categories?.format ??
                  (date ? "m/d/yy" : undefined),
                v,
                date1904,
              )
            : (v ?? (categories ? "" : String(i + 1)));
        });
        const sp = ser.one("spPr"),
          line = sp?.one("ln"),
          marker = ser.one("marker");
        const pointColors: Record<number, string> = {};
        const overrides = new Map(
          ser
            .all("dPt")
            .map((n) => [num(n, "idx"), color(n.one("spPr"), palette)]),
        );
        indices.forEach((original, i) => {
          const fill = overrides.get(original);
          if (fill) pointColors[i] = fill;
        });
        const labels = ser.one("dLbls") ?? node.one("dLbls");
        const id = num(ser, "idx") ?? seriesCount - 1;
        const lineType = kind === "line" || kind === "scatter";
        // Classic monochrome column style uses progressively lighter accent shades.
        const base = palette[0];
        const tone =
          val(root, "style") === "11" &&
          (kind === "column" || kind === "bar") &&
          id >= 0 &&
          id < 5 &&
          /^#[0-9a-f]{6}$/i.test(base)
            ? "#" +
              [1, 3, 5]
                .map((j) => {
                  const v = parseInt(base.slice(j, j + 2), 16);
                  return Math.round(
                    v + (255 - v) * [0, 0.5, 0.25, 0.7, 0.85][id],
                  )
                    .toString(16)
                    .padStart(2, "0");
                })
                .join("")
            : undefined;
        const stroke =
          color(lineType ? line : sp, palette) ??
          color(marker?.one("spPr"), palette) ??
          tone ??
          palette[id % palette.length] ??
          palette[0];
        const style = val(line, "prstDash");
        const hasMarker =
          kind === "scatter"
            ? !["line", "smooth", "none"].includes(scatterStyle)
            : kind === "line" && enabled(node, "marker");
        return {
          name: text(ser, resolve) || "Series " + seriesCount,
          values,
          categories: cats,
          trend: trend
            ? linearTrend(
                values,
                x,
                color(trend.one("spPr")?.one("ln"), palette) ?? stroke,
              )
            : undefined,
          levels: categories?.levels?.map((level) =>
            indices.map((i) => level[i]),
          ),
          x,
          format: data.format,
          color: stroke,
          pointColors,
          lineWidth: clamp(Number(line?.a.w) / 9525 || 2.5, 0.25, 20),
          dash:
            style && style !== "solid"
              ? style.includes("dot")
                ? "2 3"
                : "6 3"
              : undefined,
          marker: val(marker, "symbol") ?? (hasMarker ? "circle" : "none"),
          size: clamp(((num(marker, "size") ?? 5) * 4) / 3, 2, 60),
          line:
            !line?.one("noFill") &&
            (kind !== "scatter" ||
              !!line ||
              !["marker", "none"].includes(scatterStyle)),
          smooth: enabled(
            ser,
            "smooth",
            enabled(node, "smooth", scatterStyle.startsWith("smooth")),
          ),
          labels: {
            value: enabled(labels, "showVal"),
            percent: enabled(labels, "showPercent"),
            category: enabled(labels, "showCatName"),
            series: enabled(labels, "showSerName"),
            format: labels?.one("numFmt")?.a.formatCode,
            position: val(labels, "dLblPos"),
          },
        };
      });
      if (!series.length) fail("missing");
      if (
        kind === "scatter" &&
        series.some((s) => !s.line && s.marker === "none")
      )
        fail("layout");
      return {
        kind,
        xAxis,
        yAxis,
        series,
        stack:
          stack === "percentStacked"
            ? "percent"
            : stack === "stacked"
              ? "stacked"
              : "plain",
        gap,
        overlap: clamp(
          num(node, "overlap") ??
            (stack?.toLowerCase().includes("stacked") ? 100 : 0),
          -100,
          100,
        ),
        angle: num(node, "firstSliceAng") ?? 0,
        hole: clamp(num(node, "holeSize") ?? 50, 10, 90),
      };
    });
    if (
      !groups.some((g) =>
        g.series.some((s) => s.values.some((v) => v !== null)),
      )
    )
      fail("missing");
    const first = groups[0].kind;
    if (
      groups.length > 1 &&
      groups.some((g) => ["pie", "doughnut", "bar", "scatter"].includes(g.kind))
    )
      fail("layout");
    if (first === "pie" && groups[0].series.length !== 1) fail("layout");
    if (new Set(groups.map((g) => g.yAxis)).size > 2) fail("layout");
    if (
      !["pie", "doughnut", "scatter"].includes(first) &&
      groups.some((g) =>
        g.series.some(
          (s) =>
            s.categories.length !== groups[0].series[0].categories.length ||
            s.x?.some((x, i) => x !== groups[0].series[0].x?.[i]) ||
            s.levels?.some((level, j) =>
              level.some(
                (text, i) => text !== groups[0].series[0].levels?.[j]?.[i],
              ),
            ) ||
            s.categories.some(
              (c, i) => c !== groups[0].series[0].categories[i],
            ),
        ),
      )
    )
      fail("layout");
    if (
      groups.some(
        (g) =>
          g.stack !== "plain" &&
          g.series.some((s) => s.values.length !== g.series[0].values.length),
      )
    )
      fail("missing");
    return {
      groups,
      axes,
      pivot,
      palette,
      date1904,
      title: text(chart.one("title"), resolve),
      legend: chart.one("legend")
        ? (val(chart.one("legend"), "legendPos") ?? "r")
        : undefined,
      blank: val(chart, "dispBlanksAs") ?? "gap",
      background: color(root.one("spPr"), palette) ?? "#ffffff",
      plotFill: color(plot.one("spPr"), palette) ?? "none",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      issue: Object.hasOwn(messages, message) ? (message as Issue) : "missing",
      pivot,
    };
  }
}

// Fit only the displayed, saved series. Keep original indices for irregular date or XY spacing.
function linearTrend(values: Series["values"], x: Series["x"], ink: string) {
  const points = values.flatMap((y, i) =>
    y == null ? [] : [{ x: x?.[i] ?? i + 1, y, i }],
  );
  if (points.length < 2) fail("layout");
  const mx = points.reduce((a, p) => a + p.x, 0) / points.length;
  const my = points.reduce((a, p) => a + p.y, 0) / points.length;
  let variance = 0,
    covariance = 0;
  let first = points[0],
    last = first;
  for (const p of points) {
    variance += (p.x - mx) ** 2;
    covariance += (p.x - mx) * (p.y - my);
    if (p.x < first.x) first = p;
    if (p.x > last.x) last = p;
  }
  const slope = covariance / variance;
  const start = my + (first.x - mx) * slope,
    end = my + (last.x - mx) * slope;
  if (!Number.isFinite(start) || !Number.isFinite(end)) fail("layout");
  return { from: first.i, to: last.i, start, end, ink };
}
