import { yes, clamp, type Xml } from "../../ooxml/src/index.js";
import type { Sheet } from "./model.js";
export interface Group {
  column: boolean;
  level: number;
  start: number;
  end: number;
  summary: number;
  collapsed: boolean;
  parent?: number;
}
export function readOutline() {
  const levels = new Map<number, number>(),
    markers = new Set<number>();
  return {
    record(id: number, a: Xml["a"]) {
      if (+a.outlineLevel > 0)
        levels.set(id, clamp(Math.floor(+a.outlineLevel), 1, 7));
      if (yes(a.collapsed)) markers.add(id);
    },
    finish(sheet: Sheet, column: boolean, after = true) {
      if (!levels.size) return;
      const ids = [...levels.keys()].sort((a, b) => a - b);
      const hidden = column ? sheet.hiddenCols : sheet.hiddenRows;
      const grouped = column ? sheet.groupedCols : sheet.groupedRows;
      let parentStart = sheet.groups.length;
      for (let level = 1; level <= 7; level++) {
        const currentStart = sheet.groups.length;
        let start = 0,
          end = 0;
        function close() {
          if (!start) return;
          const summary = after ? end + 1 : start - 1;
          const collapsed = markers.has(summary);
          if (sheet.groups.length >= 10000) {
            sheet.warnings.add(
              "Additional outline groups exceed the preview limit.",
            );
            return;
          }
          while (
            parentStart < currentStart &&
            sheet.groups[parentStart].end < start
          )
            parentStart++;
          const parent = parentStart < currentStart ? parentStart : undefined;
          sheet.groups.push({
            column,
            level,
            start,
            end,
            summary,
            collapsed,
            parent,
          });
          if (collapsed)
            for (let i = start; i <= end; i++)
              if (hidden.has(i)) grouped.add(i);
        }
        for (const id of ids) {
          if (levels.get(id)! < level) continue;
          if (id !== end + 1 || !start) {
            close();
            start = id;
          }
          end = id;
        }
        close();
        parentStart = currentStart;
      }
      if (column) sheet.cols = Math.max(sheet.cols, ids.at(-1)!);
    },
  };
}
export function visibility(
  sheet: Sheet,
  collapsed: Set<number>,
  hidden: Set<number>,
  mask: Uint8Array,
) {
  if (!collapsed.size) return { hidden, mask };
  const cols = new Set(hidden),
    rows = mask.slice();
  for (const index of collapsed) {
    const g = sheet.groups[index];
    if (g.column) for (let c = g.start; c <= g.end; c++) cols.add(c);
    else rows.fill(1, g.start, g.end + 1);
  }
  return { hidden: cols, mask: rows };
}
