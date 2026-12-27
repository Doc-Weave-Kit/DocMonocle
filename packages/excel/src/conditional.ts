import { yes, clamp, type Xml } from "../../ooxml/src/index.js";
import { range, type Cell, type Sheet, type Effect } from "./model.js";
import type { parseStyles } from "./styles.js";
import { contains } from "./layout.js";

type Theme = ReturnType<typeof parseStyles>;
type Matcher = (cell: Cell, value?: number) => Effect | undefined;
const unsupported = "Some conditional formatting rules are unsupported.";
const incomplete =
  "Some conditional formatting needs data outside the preview.";
const marker = new TextEncoder().encode("conditionalFormatting");
export const sparkMarker = new TextEncoder().encode("sparklineGroup");
// Avoid retaining raw numbers for large plain worksheets.
export function hasRules(bytes?: Uint8Array, needle = marker) {
  if (!bytes) return false;
  for (
    let i = bytes.indexOf(needle[0]);
    i >= 0;
    i = bytes.indexOf(needle[0], i + 1)
  ) {
    if (
      bytes[i + 1] === needle[1] &&
      needle.every((n, j) => bytes[i + j] === n)
    )
      return true;
  }
  return false;
}
function simple(rule: Xml, theme: Theme): Matcher | undefined {
  const { type, operator, text, dxfId } = rule.a;
  const effect = dxfId === undefined ? {} : theme.dxfs[+dxfId];
  if (!effect || rule.one("dxf")) return;
  if (type === "cellIs") {
    const args = rule.all("formula").map((f) => f.text.trim());
    const pair = operator === "between" || operator === "notBetween";
    if (
      args.length !== (pair ? 2 : 1) ||
      !args.every((v) => v.length && Number.isFinite(+v))
    )
      return;
    const [a, b] = args.map(Number);
    const predicates: Record<string, (x: number) => boolean> = {
      equal: (x) => x === a,
      notEqual: (x) => x !== a,
      greaterThan: (x) => x > a,
      lessThan: (x) => x < a,
      greaterThanOrEqual: (x) => x >= a,
      lessThanOrEqual: (x) => x <= a,
      between: (x) => x >= Math.min(a, b) && x <= Math.max(a, b),
      notBetween: (x) => x < Math.min(a, b) || x > Math.max(a, b),
    };
    if (!Object.hasOwn(predicates, operator)) return;
    return (_, v) =>
      v !== undefined && predicates[operator](v) ? effect : undefined;
  }
  if (text === undefined) return;
  const key = text.toLowerCase();
  const tests: Record<string, (s: string) => boolean> = {
    containsText: (s) => s.includes(key),
    notContainsText: (s) => !s.includes(key),
    beginsWith: (s) => s.startsWith(key),
    endsWith: (s) => s.endsWith(key),
  };
  if (Object.hasOwn(tests, type))
    return (cell) =>
      tests[type](cell.text.toLowerCase()) ? effect : undefined;
}
function mix(a: string, b: string, t: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const ch = (hex: string) => parseInt(hex.slice(i, i + 2), 16);
        return Math.round(ch(a) + (ch(b) - ch(a)) * clamp(t, 0, 1))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}
function scale(node: Xml, theme: Theme, values: number[]): Matcher | undefined {
  let min = Infinity,
    max = -Infinity;
  for (const v of values) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const stops = node.all("cfvo");
  if (stops.some((s) => s.a.type === "percentile"))
    values.sort((a, b) => a - b);
  const limits = stops.map(({ a }) => {
    const p = +a.val / 100;
    switch (a.type) {
      case "min":
        return min;
      case "max":
        return max;
      case "num":
        return +a.val;
      case "percent":
        return min + (max - min) * p;
      case "percentile": {
        const pos = (values.length - 1) * p,
          i = Math.floor(pos);
        return values[i] + (values[Math.ceil(pos)] - values[i]) * (pos - i);
      }
      default:
        return NaN;
    }
  });
  if (limits.some((v, i) => !Number.isFinite(v) || v < limits[i - 1])) return;
  const hideValue = ["0", "false"].includes(node.a.showValue);
  if (node.name === "colorScale") {
    const colors = node.all("color").map((n) => theme.color(n));
    if (
      ![2, 3].includes(limits.length) ||
      colors.length !== limits.length ||
      colors.some((c) => !c)
    )
      return;
    return (_, v) => {
      if (v === undefined) return;
      const i = limits.length === 3 && v > limits[1] ? 1 : 0;
      const span = limits[i + 1] - limits[i];
      return {
        bg: mix(colors[i]!, colors[i + 1]!, span ? (v - limits[i]) / span : 0),
      };
    };
  }
  if (node.name === "dataBar") {
    const color = theme.color(node.one("color"));
    if (!color || limits.length !== 2) return;
    const low = +(node.a.minLength ?? 10) / 100,
      high = +(node.a.maxLength ?? 90) / 100;
    if (!(0 <= low && low <= high && high <= 1)) return;
    const [a, b] = limits;
    return (_, v) => {
      if (v === undefined) return;
      const ratio = b === a ? 1 : clamp((v - a) / (b - a), 0, 1);
      return {
        hideValue,
        bar: { start: 0, end: low + (high - low) * ratio, color },
      };
    };
  }
  const set = node.a.iconSet ?? "3TrafficLights1";
  if (
    !/^(3TrafficLights[12]|[345]Arrows(Gray)?|3Symbols2?)$/.test(set) ||
    +set[0] !== limits.length
  )
    return;
  return (_, v) => {
    if (v === undefined) return;
    let level = 0;
    for (let i = 1; i < limits.length; i++)
      if (
        v > limits[i] ||
        (v === limits[i] && !["0", "false"].includes(stops[i].a.gte))
      )
        level = i;
    return {
      icon: {
        set,
        level: yes(node.a.reverse) ? limits.length - 1 - level : level,
      },
      hideValue,
    };
  };
}
export function conditional(
  root: Xml,
  sheet: Sheet,
  theme: Theme,
  raw: WeakMap<Cell, number>,
  limit: number,
) {
  const blocks = root.all("conditionalFormatting");
  if (root.one("extLst")?.find("conditionalFormatting"))
    sheet.warnings.add(unsupported);
  if (!blocks.length) return;
  const rules = blocks.flatMap((block) =>
    block.all("cfRule").map((rule) => ({ rule, block })),
  );
  rules.sort((a, b) => +a.rule.a.priority - +b.rule.a.priority);
  const stopped = new WeakSet<Cell>();
  let budget = 5_000_000;
  for (const { rule, block } of rules) {
    const refs = block.a.sqref?.trim().split(/\s+/) ?? [];
    if (!refs.length || refs.length > 256) {
      sheet.warnings.add(unsupported);
      continue;
    }
    let ranges;
    try {
      ranges = refs.map(range);
    } catch {
      sheet.warnings.add(unsupported);
      continue;
    }
    const visual = ["dataBar", "iconSet", "colorScale"].includes(rule.a.type)
      ? rule.one(rule.a.type)
      : undefined;
    if (visual && sheet.truncated && ranges.some((b) => b.endR > limit)) {
      sheet.warnings.add(incomplete);
      continue;
    }
    let match = visual ? undefined : simple(rule, theme);
    if (!visual && !match) {
      sheet.warnings.add(unsupported);
      continue;
    }
    const cells: Cell[] = [],
      values: number[] = [];
    let missing = false;
    for (const [r, row] of sheet.rows) {
      if ((budget -= (1 + row.size) * ranges.length) < 0) {
        sheet.warnings.add("Conditional formatting exceeds the preview limit.");
        return;
      }
      for (const [c, cell] of row)
        if (ranges.some((b) => contains(b, r, c))) {
          if (cell.formula) {
            missing = true;
            continue;
          }
          cells.push(cell);
          const value = raw.get(cell);
          if (visual && value !== undefined) values.push(value);
        }
    }
    if (missing) {
      sheet.warnings.add(incomplete);
      if (visual) continue;
    }
    if (visual) {
      if (!values.length) continue;
      match = scale(visual, theme, values);
      if (!match) {
        sheet.warnings.add(unsupported);
        continue;
      }
    }
    for (const cell of cells) {
      if (stopped.has(cell)) continue;
      const effect = match!(cell, raw.get(cell));
      if (!effect) continue;
      const old = cell.effect;
      cell.effect = old
        ? {
            ...effect,
            ...old,
            bg: old.bg ?? effect.bg,
            font: { ...effect.font, ...old.font },
            edges: { ...effect.edges, ...old.edges },
            hideValue: old.hideValue || effect.hideValue,
          }
        : effect;
      if (yes(rule.a.stopIfTrue)) stopped.add(cell);
    }
  }
}
