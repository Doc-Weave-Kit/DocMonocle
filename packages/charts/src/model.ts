import { format } from "ssf";
export type ChartKind =
  | "waterfall"
  | "column"
  | "bar"
  | "line"
  | "area"
  | "scatter"
  | "pie"
  | "doughnut";
export type Stack = "plain" | "stacked" | "percent";
export type Datum = number | null;
export type Vector = {
  levels?: string[][];
  values: (string | Datum)[];
  format?: string | number;
  hidden?: boolean[];
};
export type Resolve = (reference: string, numeric: boolean) => Vector;
export type AxisSpec = {
  id: string;
  side: string;
  reverse: boolean;
  min?: number;
  max?: number;
  step?: number;
  format?: string | number;
  title: string;
  grid: boolean;
  hidden: boolean;
  date: boolean;
  between?: boolean;
  cross?: number;
};
export interface Series {
  name: string;
  values: Datum[];
  categories: string[];
  levels?: string[][];
  x?: Datum[];
  format?: string | number;
  color: string;
  trend?: { from: number; to: number; start: number; end: number; ink: string };
  pointColors: Record<number, string>;
  lineWidth: number;
  dash?: string;
  marker: string;
  size: number;
  smooth: boolean;
  line: boolean;
  labels: {
    value: boolean;
    percent: boolean;
    category: boolean;
    series: boolean;
    format?: string;
    position?: string;
  };
}
export interface Group {
  totals?: Set<number>;
  connectors?: boolean;
  kind: ChartKind;
  stack: Stack;
  series: Series[];
  xAxis: string;
  yAxis: string;
  gap: number;
  overlap: number;
  hole: number;
  angle: number;
}
export interface Chart {
  title: string;
  pivot: boolean;
  groups: Group[];
  axes: AxisSpec[];
  palette: string[];
  legend?: string;
  blank: string;
  date1904: boolean;
  background: string;
  plotFill: string;
}
export const messages = {
  unsupported:
    "This chart type isn't supported in preview yet. Download the workbook to view it in Excel.",
  large:
    "This chart contains too much data to preview. Download the workbook to view it in Excel.",
  missing:
    "The chart data is incomplete or unavailable. Download the workbook to view it in Excel.",
  layout:
    "This chart's layout isn't supported in preview yet. Download the workbook to view it in Excel.",
};
export type Issue = keyof typeof messages;
export type Preview = Chart | { issue: Issue; pivot: boolean };
export function fail(issue: Issue): never {
  throw new Error(issue);
}
export const limits = {
  points: 10000,
  series: 64,
  xml: 4 * 1024 * 1024,
  bookPoints: 100000,
};
export function display(
  code: string | number | undefined,
  value: number,
  date1904: boolean,
) {
  try {
    return format(code ?? "General", value, { date1904 });
  } catch {
    return String(value);
  }
}
