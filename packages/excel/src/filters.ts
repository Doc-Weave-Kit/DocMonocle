import { parse_date_code } from "ssf";
import { yes, type Xml } from "../../ooxml/src/index.js";
import { range, type Cell, type Sheet } from "./model.js";

type Value = Pick<Cell, "numeric" | "text"> & { raw?: number };
type Test = (cell?: Value) => boolean;
const fields = ["year", "month", "day", "hour", "minute", "second"];
const comparisons: Record<string, (n: number) => boolean> = {
  equal: (n) => n === 0,
  notEqual: (n) => n !== 0,
  lessThan: (n) => n < 0,
  greaterThan: (n) => n > 0,
  lessThanOrEqual: (n) => n <= 0,
  greaterThanOrEqual: (n) => n >= 0,
};
// Excel's ~ escapes the next wildcard. Avoid turning workbook strings into regexps.
function wildcard(pattern: string) {
  const tokens: (number | string)[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "~" && /[?*~]/.test(pattern[i + 1] ?? ""))
      tokens.push(pattern[++i]);
    else tokens.push(ch === "*" ? -1 : ch === "?" ? -2 : ch);
  }
  return (s: string) => {
    let p = 0,
      i = 0,
      star = -1,
      start = 0;
    while (i < s.length) {
      if (tokens[p] === -2 || tokens[p] === s[i]) {
        p++;
        i++;
      } else if (tokens[p] === -1) {
        star = p++;
        start = i;
      } else if (star >= 0) {
        p = star + 1;
        i = ++start;
      } else return false;
    }
    while (tokens[p] === -1) p++;
    return p === tokens.length;
  };
}
function customRule(n: Xml): Test | undefined {
  const op = n.a.operator ?? "equal",
    key = n.a.val?.toLowerCase();
  if (!Object.hasOwn(comparisons, op) || key === undefined || key.length > 255)
    return;
  if ((op === "equal" || op === "notEqual") && /[?*~]/.test(key)) {
    const match = wildcard(key);
    return (cell) =>
      match((cell?.text ?? "").toLowerCase()) === (op === "equal");
  }
  return (cell) => {
    const s = (cell?.text ?? "").toLowerCase();
    if (!s && key) return op === "notEqual";
    if (key !== "" && Number.isFinite(+key) && cell?.numeric)
      return comparisons[op](Number(cell.raw) - Number(key));
    if (
      key !== "" &&
      Number.isFinite(+key) &&
      op !== "equal" &&
      op !== "notEqual"
    )
      return false;
    return comparisons[op](s === key ? 0 : s < key ? -1 : 1);
  };
}
function advanced(
  col: Xml,
  cells: (Value | undefined)[],
  date1904: boolean,
  truncated: boolean,
): Test | undefined {
  const list = col.one("filters"),
    custom = col.one("customFilters"),
    top = col.one("top10");
  if (list) {
    const keys = new Set(list.all("filter").map((n) => n.a.val)),
      groups = new Set<string>();
    if (yes(list.a.blank)) keys.add("");
    for (const n of list.all("dateGroupItem")) {
      const depth = fields.indexOf(n.a.dateTimeGrouping) + 1;
      if (!depth) return;
      groups.add(
        fields
          .slice(0, depth)
          .map((f) => Number(n.a[f]))
          .join("/"),
      );
    }
    return (cell) => {
      if (
        keys.has(cell?.text ?? "") ||
        (cell?.numeric && keys.has(String(cell.raw)))
      )
        return true;
      if (!groups.size) return false;
      if (!cell?.numeric) return false;
      const d = parse_date_code(Number(cell.raw), { date1904 });
      if (!d) return false;
      let key = "";
      for (const v of [d.y, d.m, d.d, d.H, d.M, d.S]) {
        key += (key ? "/" : "") + v;
        if (groups.has(key)) return true;
      }
      return false;
    };
  }
  if (custom) {
    const tests = custom.all("customFilter").map(customRule);
    if (!tests.length || tests.length > 2 || tests.some((t) => !t)) return;
    return (cell) =>
      yes(custom.a.and)
        ? tests.every((t) => t!(cell))
        : tests.some((t) => t!(cell));
  }
  if (top) {
    const descending = yes(top.a.top ?? "1");
    let threshold = Number(top.a.filterVal);
    if (!Number.isFinite(threshold)) {
      if (truncated || !(+top.a.val > 0)) return;
      const nums = cells
        .filter((x) => x?.numeric)
        .map((x) => Number(x!.raw))
        .sort((a, b) => (descending ? b - a : a - b));
      const count = yes(top.a.percent)
        ? Math.max(1, Math.ceil((nums.length * +top.a.val) / 100))
        : +top.a.val;
      threshold = nums[Math.min(count, nums.length) - 1];
    }
    return (cell) =>
      !!cell?.numeric &&
      (descending
        ? Number(cell.raw) >= threshold
        : Number(cell.raw) <= threshold);
  }
}

// Store membership by row. Distinct numbers may share a rounded display string.
export function filter(
  node: Xml,
  sheet: Sheet,
  date1904: boolean,
  raw: WeakMap<Cell, number>,
) {
  if (!node.a.ref) return;
  const area = range(node.a.ref),
    criteria = new Map<number, string[]>(),
    disabled: number[] = [],
    savedRows = new Map<number, Uint8Array>();
  let unsupported = false,
    budget = 2000000;
  for (const col of node.all("filterColumn")) {
    const c = area.c + Number(col.a.colId),
      list = col.one("filters");
    if (yes(col.a.hiddenButton) || col.a.showButton === "0") disabled.push(c);
    if (!col.children.length) continue;
    const count = Math.max(0, Math.min(area.endR, sheet.count) - area.r);
    if ((budget -= count) < 0) {
      unsupported = true;
      break;
    }
    const cells = Array.from({ length: count }, (_, i) => {
      const cell = sheet.rows.get(area.r + 1 + i)?.get(c);
      return cell?.numeric
        ? {
            text: cell.text,
            numeric: true,
            raw: raw.get(cell) ?? Number(cell.text),
          }
        : cell;
    });
    const test = advanced(
      col,
      cells,
      date1904,
      sheet.truncated && area.endR > sheet.count,
    );
    if (!test) {
      unsupported = true;
      continue;
    }
    const values = new Set<string>(),
      mask = new Uint8Array(count);
    cells.forEach((cell, i) => {
      if (test(cell)) {
        values.add(cell?.text ?? "");
        mask[i] = 1;
      }
    });
    if (list && !list.one("dateGroupItem"))
      for (const n of list.all("filter")) values.add(n.a.val);
    criteria.set(c, [...values]);
    savedRows.set(c, mask);
  }
  if (unsupported)
    sheet.warnings.add("Some saved filters cannot be changed in preview.");
  sheet.filters.push({ ...area, criteria, savedRows, unsupported, disabled });
}
