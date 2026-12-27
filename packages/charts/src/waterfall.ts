import type { Xml } from "../../ooxml/src/index.js";
import {
  fail,
  limits,
  type Resolve,
  type Chart,
  type Series,
} from "./model.js";
import { numeric } from "./values.js";

// ChartEx stores data separately, addressed by series/dataId.
export function waterfall(
  root: Xml,
  resolve: Resolve,
  palette: string[],
  date1904: boolean,
  budget: { used: number },
): Chart {
  const chart = root.one("chart"),
    series = chart?.find("plotAreaRegion")?.all("series");
  if (!series || series.length !== 1 || series[0].a.layoutId !== "waterfall")
    fail("unsupported");
  const ser = series[0],
    id = ser.one("dataId")?.a.val;
  const data = root
    .one("chartData")
    ?.all("data")
    .find((n) => n.a.id === id);
  if (!data) fail("missing");
  function vector(dim: Xml, numbers: boolean) {
    const level = dim.one("lvl");
    if (dim.all("lvl").length > 1) fail("layout");
    if (!level?.one("pt") && dim.one("f"))
      return resolve(dim.one("f")!.text, numbers).values;
    if (!level) fail("missing");
    const pts = level.all("pt"),
      count = Number(level.a.ptCount ?? pts.length);
    if (count > limits.points || pts.length > limits.points) fail("large");
    if (!Number.isInteger(count) || count < 1) fail("missing");
    const values: (string | number | null)[] = Array(count).fill(null);
    for (const [j, p] of pts.entries()) {
      const i = Number(p.a.idx ?? j);
      if (!Number.isInteger(i) || i < 0 || i >= count || values[i] !== null)
        fail("missing");
      values[i] = p.text || p.one("v")?.text || "";
    }
    return values;
  }
  const num = data.all("numDim").find((n) => n.a.type === "val");
  if (!num) fail("missing");
  const values = vector(num, true).map(numeric);
  if ((budget.used += values.length) > limits.bookPoints) fail("large");
  if (!values.length || values.some((x) => x === null)) fail("missing");
  const cat = data.children.find((n) => n.a.type === "cat");
  const categories = cat
    ? vector(cat, false).map((x) => String(x ?? ""))
    : values.map((_, i) => String(i + 1));
  if (categories.length !== values.length) fail("missing");
  const props = ser.one("layoutPr");
  const totals = new Set(
    (props?.one("subtotals")?.all("idx") ?? []).map((n) => +n.a.val),
  );
  for (const i of totals)
    if (!Number.isInteger(i) || i < 0 || i >= values.length) fail("missing");
  const pointColors: Record<number, string> = {};
  values.forEach(
    (v, i) => (pointColors[i] = palette[totals.has(i) ? 2 : v! < 0 ? 1 : 0]),
  );
  for (const pt of ser.all("dataPt")) {
    const rgb = pt.find("srgbClr")?.a.val;
    if (rgb && /^[a-f0-9]{6}$/i.test(rgb)) pointColors[+pt.a.idx] = "#" + rgb;
  }
  const title = chart?.one("title");
  const s: Series = {
    name: ser.find("txData")?.one("v")?.text || "Change",
    values,
    categories,
    color: palette[0],
    pointColors,
    format: num.one("lvl")?.a.formatCode,
    lineWidth: 1,
    marker: "none",
    size: 0,
    smooth: false,
    line: false,
    labels: {
      value: ser.one("dataLabels")?.one("visibility")?.a.value === "1",
      percent: false,
      category: false,
      series: false,
    },
  };
  return {
    title: title?.find("t")?.text ?? title?.find("v")?.text ?? "",
    pivot: false,
    palette,
    date1904,
    blank: "gap",
    legend: chart?.one("legend") ? "b" : undefined,
    background: "#fff",
    plotFill: "none",
    axes: [],
    groups: [
      {
        kind: "waterfall",
        series: [s],
        stack: "plain",
        totals,
        connectors: !["0", "false"].includes(
          props?.one("visibility")?.a.connectorLines ?? "",
        ),
        xAxis: "x",
        yAxis: "y",
        gap: 50,
        overlap: 0,
        hole: 0,
        angle: 0,
      },
    ],
  };
}
