import { type Xml, yes } from "../../ooxml/src/index.js";
import { type Cell, type Sheet, address, range } from "./model.js";
import type { Resolve } from "../../charts/src/model.js";
import type { parseStyles } from "./styles.js";
export interface Spark {
  kind: string;
  values: (number | null)[];
  min: number;
  max: number;
  ink: string;
  negative: string;
  axis?: string;
  gap: string;
  markers: Record<number, string>;
  width: number;
}
function at(sheet: Sheet, ref: string, limit: number) {
  const { r, c } = address(ref);
  if (r > limit) {
    sheet.truncated = true;
    return;
  }
  let row = sheet.rows.get(r);
  if (!row) sheet.rows.set(r, (row = new Map()));
  let cell = row.get(c);
  if (!cell) row.set(c, (cell = { text: "", style: 0 }));
  sheet.count = Math.max(r, sheet.count);
  sheet.cols = Math.max(c, sheet.cols);
  return cell;
}
export function comments(
  sheet: Sheet,
  root: Xml,
  people: Map<string, string>,
  limit: number,
) {
  const legacy = root.one("commentList");
  const authors = root.one("authors")?.children ?? [];
  for (const n of legacy?.children ?? root.all("ThreadedComment")) {
    try {
      const cell = at(sheet, n.a.ref, limit);
      if (!cell) continue;
      const author = legacy
        ? authors[+n.a.authorId]?.text
        : people.get(n.a.personId);
      const t = n.one("text");
      const body = legacy
        ? (t?.one("t")?.text ??
          t
            ?.all("r")
            .map((r) => r.one("t")?.text)
            .join(""))
        : t?.text;
      if (!body || (legacy && cell.thread)) continue;
      if (!legacy && !cell.thread) {
        cell.thread = true;
        cell.notes = [];
      }
      (cell.notes ??= []).push((author ? author + "\n" : "") + body);
    } catch {
      sheet.warnings.add("Some comments could not be displayed.");
    }
  }
}
export function destination(
  value: string,
  sheet: Sheet,
  sheets: Sheet[],
  limits: Map<Sheet, number>,
  names: Map<string, string>,
) {
  const target = names.get(value.toLowerCase()) ?? value;
  const m =
    /^(?:(?:'((?:[^']|'')+)'|([^'!\[\]]+))!)?(\$?[a-z]{1,3}\$?\d+(?::\$?[a-z]{1,3}\$?\d+)?)$/i.exec(
      target,
    );
  if (!m) return;
  const name = m[1]?.replaceAll("''", "'") ?? m[2] ?? sheet.name;
  const dest = sheets.find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (!dest || dest.chartSheet) return;
  try {
    const b = range(m[3]);
    if (b.endR > limits.get(dest)!) return;
    dest.count = Math.max(dest.count, b.endR);
    dest.cols = Math.max(dest.cols, b.endC);
    return { sheet: dest.name, area: b };
  } catch {
    return;
  }
}
export function sparklines(
  sheet: Sheet,
  groups: Xml,
  resolve: Resolve,
  color: ReturnType<typeof parseStyles>["color"],
  limit: number,
  budget: { used: number },
) {
  for (const group of groups.all("sparklineGroup")) {
    const a = group.a,
      kind = a.type ?? "line";
    const list: Spark[] = [];
    let low = Infinity,
      high = -Infinity;
    for (const item of group.one("sparklines")?.children ?? []) {
      try {
        if (!["line", "column", "stacked"].includes(kind) || yes(a.dateAxis))
          throw Error();
        const target = at(sheet, item.one("sqref")!.text, limit);
        if (!target) continue;
        const data = resolve(item.one("f")!.text, true);
        if ((budget.used += data.values.length) > 100000) throw Error();
        const values = data.values
          .filter((_, i) => yes(a.displayHidden) || !data.hidden?.[i])
          .map((v) =>
            typeof v === "number"
              ? v
              : a.displayEmptyCellsAs === "zero"
                ? 0
                : null,
          );
        if (yes(a.rightToLeft)) values.reverse();
        const nums = values.filter((v): v is number => v !== null);
        if (!nums.length) continue;
        const min = Math.min(...nums),
          max = Math.max(...nums);
        low = Math.min(low, min);
        high = Math.max(high, max);
        const ink = color(group.one("colorSeries")) ?? "#4472c4";
        const negative = yes(a.negative)
          ? (color(group.one("colorNegative")) ?? "#c00000")
          : ink;
        const markers: Record<number, string> = {};
        values.forEach((v, i) => {
          if (v === null) return;
          for (const [key, match] of [
            ["Markers", kind === "line"],
            ["Negative", v < 0],
            ["High", v === max],
            ["Low", v === min],
            ["First", i === 0],
            ["Last", i === values.length - 1],
          ] as const)
            if (match && yes(a[key.toLowerCase()]))
              markers[i] = color(group.one("color" + key)) ?? ink;
        });
        const spark: Spark = {
          kind,
          values,
          min,
          max,
          ink,
          negative,
          markers,
          width:
            (Math.max(0.5, Math.min(8, Number(a.lineWeight) || 0.75)) * 4) / 3,
          axis: yes(a.displayXAxis)
            ? (color(group.one("colorAxis")) ?? "#555")
            : undefined,
          gap: a.displayEmptyCellsAs ?? "gap",
        };
        list.push(spark);
        target.spark = spark;
      } catch {
        sheet.warnings.add(
          "Some sparklines use unsupported or unavailable data.",
        );
      }
    }
    for (const s of list) {
      if (a.minAxisType === "group") s.min = low;
      if (a.maxAxisType === "group") s.max = high;
      if (a.minAxisType === "custom" && Number.isFinite(+a.manualMin))
        s.min = +a.manualMin;
      if (a.maxAxisType === "custom" && Number.isFinite(+a.manualMax))
        s.max = +a.manualMax;
    }
  }
}
