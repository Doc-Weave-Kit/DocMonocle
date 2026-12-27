import { openWorkbook } from "./parser.js";
import {
  hiddenMask,
  filterValues,
  hasLargeFilter,
  type FilterRequest,
} from "./layout.js";
import type { Sheet } from "./model.js";
// Keep a compact text-only index only for worksheets with long filter ranges.
const index = new Map<number, Sheet>();
let session: ReturnType<typeof openWorkbook> | undefined;
const visited = new Set<number>();
self.onmessage = ({ data }) => {
  try {
    if (data.query) {
      const q: FilterRequest = data.query,
        sheet = index.get(q.sheet)!;
      const result =
        q.column === undefined
          ? hiddenMask(sheet, q.choices, q.changed)
          : filterValues(sheet, q.filter!, q.column, q.choices[q.filter!]);
      self.postMessage({ id: data.id, result });
      return;
    }
    if (data.bytes) session = openWorkbook(data.bytes, data.options);
    const book = session!.read(data.load);
    if (data.load !== undefined)
      self.postMessage({ id: data.id, sheet: book.sheets[data.load] });
    else self.postMessage({ book });
    book.sheets.forEach((sheet, i) => {
      if (sheet.deferred) return;
      visited.add(i);
      if (!hasLargeFilter(sheet)) return;
      sheet.pictures = [];
      sheet.charts = [];
      sheet.shapes = [];
      sheet.groups = [];
      sheet.regions = [];
      sheet.groupedCols.clear();
      sheet.hiddenCols.clear();
      sheet.paper = undefined;
      sheet.merges = [];
      sheet.automatic.clear();
      sheet.heights.clear();
      sheet.widths.clear();
      for (const [r, row] of sheet.rows) {
        if (!sheet.filters.some((f) => r > f.r && r <= f.endR)) {
          sheet.rows.delete(r);
          continue;
        }
        for (const [c, cell] of row) {
          if (!cell.text || !sheet.filters.some((f) => c >= f.c && c <= f.endC))
            row.delete(c);
          else row.set(c, { text: cell.text, style: 0 });
        }
        if (!row.size) sheet.rows.delete(r);
      }
      index.set(i, sheet);
    });
    if (visited.size === book.sheets.length) session = undefined;
  } catch (error) {
    self.postMessage({
      id: data.id,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
