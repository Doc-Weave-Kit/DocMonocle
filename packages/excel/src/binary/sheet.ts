import { Xml } from "../../../ooxml/src/index.js";
import { label } from "../model.js";
import { records, add, group, type RecordData } from "./records.js";
import { rich } from "./styles.js";
import { decorations } from "./visual.js";

function rk(v: RecordData, p: number) {
  const n = v.u(p);
  if (n & 2) return (n >> 2) / (n & 1 ? 100 : 1);
  const t = new DataView(new ArrayBuffer(8));
  t.setUint32(0, n & ~3);
  return t.getFloat64(0) / (n & 1 ? 100 : 1);
}

// Read only literal strings, cell refs and concatenation leading to a HYPERLINK call.
function link(v: RecordData, p: number) {
  if (p + 6 > v.byteLength) return;
  const size = v.u(p + 2);
  p += 6;
  const end = p + size;
  if (size < 5 || size > 16384 || end > v.byteLength || v.w(end - 2) !== 359)
    return;
  const stack: string[] = [];
  while (p < end) {
    const op = v.b(p++);
    if (op === 0x17) {
      const n = v.w(p);
      p += 2;
      stack.push('"' + v.chars(p, n).replaceAll('"', '""') + '"');
      p += n * 2;
    } else if (op === 0x44 || op === 0x24) {
      stack.push(label(1 + (v.w(p + 4) & 16383)) + (v.u(p) + 1));
      p += 6;
    } else if (op === 8 && stack.length >= 2) {
      const b = stack.pop();
      stack.push(stack.pop() + "&" + b);
    } else if (
      (op === 0x42 || op === 0x22) &&
      end === p + 3 &&
      stack.length === v.b(p) &&
      stack.length <= 2
    )
      return "HYPERLINK(" + stack.join(",") + ")";
    else return;
  }
}
const errors: Record<number, string> = {
  0: "#NULL!",
  7: "#DIV/0!",
  15: "#VALUE!",
  23: "#REF!",
  29: "#NAME?",
  36: "#NUM!",
  42: "#N/A",
  43: "#GETTING_DATA",
};
function cell(row: Xml, id: number, v: RecordData, styles?: Xml) {
  const c = v.u(0) + 1;
  if (c > 16384) throw Error("Invalid XLSB column");
  const node = add(row, "c", { r: label(c) + row.a.r, s: v.u(4) & 0xffffff });
  const txt = (type: string, value: string) => {
    node.a.t = type;
    add(node, "v", {}, value);
  };
  switch (id) {
    case 1:
      break;
    case 2:
      txt("n", String(rk(v, 8)));
      break;
    case 3:
    case 11:
      txt("e", errors[v.b(8)] ?? "#ERROR!");
      break;
    case 4:
    case 10:
      txt("b", String(v.b(8)));
      break;
    case 5:
    case 9:
      txt("n", String(v.d(8)));
      break;
    case 6:
    case 8: {
      const value = v.str(8);
      txt("str", value);
      const f = id === 8 && link(v, 12 + 2 * value.length);
      if (f) add(node, "f", {}, f);
      break;
    }
    case 7:
      txt("s", String(v.u(8)));
      break;
    case 62:
      node.a.t = "inlineStr";
      rich(add(node, "is"), v, 8, styles);
      break;
  }
}

function filters(root: Xml) {
  let auto: Xml | undefined, col: Xml | undefined, list: Xml | undefined;
  return (id: number, v: RecordData) => {
    if (id === 161) auto = add(root, "autoFilter", { ref: v.area() });
    if (id === 162) auto = undefined;
    if (!auto) return;
    if (id === 163)
      col = add(auto, "filterColumn", {
        colId: v.u(0),
        hiddenButton: !!(v.w(4) & 3),
      });
    if (id === 164) {
      col = undefined;
      list = undefined;
    }
    if (!col) return;
    if (id === 165) list = add(col, "filters", { blank: !!v.u(0) });
    if (id === 167 && list) add(list, "filter", { val: v.str(0) });
    if (id === 175 && list)
      add(list, "dateGroupItem", {
        year: v.w(0),
        month: v.w(2),
        day: v.u(4),
        hour: v.w(8),
        minute: v.w(10),
        second: v.w(12),
        dateTimeGrouping: ["year", "month", "day", "hour", "minute", "second"][
          v.u(20)
        ],
      });
    if (id === 170)
      add(col, "top10", {
        top: !!(v.b(0) & 1),
        percent: !!(v.b(0) & 2),
        val: v.d(1),
        filterVal: v.b(0) & 4 ? v.d(9) : undefined,
      });
    if (id === 172) list = add(col, "customFilters", { and: !v.u(0) });
    if (id === 174 && list) {
      const t = v.b(0),
        op = [
          "",
          "lessThan",
          "equal",
          "lessThanOrEqual",
          "greaterThan",
          "notEqual",
          "greaterThanOrEqual",
        ][v.b(1)];
      add(list, "customFilter", {
        operator: t === 14 ? "notEqual" : t === 12 ? "equal" : op,
        val:
          t === 4
            ? v.d(2)
            : t === 6
              ? v.str(10)
              : t === 8
                ? v.b(2)
                  ? "TRUE"
                  : "FALSE"
                : "",
      });
    }
    if ([168, 169, 171].includes(id)) add(col, "unsupported");
  };
}
export function binaryTable(bytes: Uint8Array, pivot: boolean) {
  const node = new Xml(pivot ? "pivotTableDefinition" : "table", {}),
    filter = filters(node);
  records(bytes, (id, v) => {
    if (id === 343)
      Object.assign(node.a, {
        ref: v.area(),
        headerRowCount: String(v.u(24)),
        totalsRowCount: String(v.u(28)),
      });
    if (id === 314)
      add(node, "location", {
        ref: v.area(),
        firstDataRow: v.u(20) - v.u(0),
        firstDataCol: v.u(24) - v.u(8),
      });
    if (id === 513) {
      const f = v.w(0);
      add(node, pivot ? "pivotTableStyleInfo" : "tableStyleInfo", {
        name: v.str(2),
        showFirstColumn: !!(f & 1),
        showLastColumn: !!(f & 2),
        showRowStripes: !!(f & 4),
        showColumnStripes: !!(f & 8),
        showRowHeaders: !!(f & 16),
        showColHeaders: !!(f & 32),
      });
    }
    filter(id, v);
  });
  return node;
}
export function binarySheet(
  bytes: Uint8Array,
  consume: (node: Xml) => boolean,
  styles: Xml | undefined,
  limit: number,
  xti: string[],
  warnings: Set<string>,
) {
  const root = new Xml("worksheet", {}),
    filter = filters(root),
    visual = decorations(root, xti, warnings);
  let row: Xml | undefined,
    ended = false,
    inData = false;
  function flush() {
    if (row) consume(row);
    row = undefined;
  }
  records(bytes, (id, v) => {
    if (id === 145) inData = true;
    if (id === 146) inData = false;
    if (id === 0 && inData) {
      flush();
      const r = v.u(0) + 1,
        flags = v.b(11);
      if (r > 1048576) throw Error("Invalid XLSB row");
      row = new Xml("row", {
        r: String(r),
        hidden: String(!!(flags & 16)),
        outlineLevel: String(flags & 7),
        collapsed: String(!!(flags & 8)),
      });
      if (flags & 32) row.a.ht = String(v.w(8) / 20);
      if (flags & 64) row.a.s = String(v.u(4));
      return;
    }
    if (inData && ((id >= 1 && id <= 11) || id === 62)) {
      if (!row) throw Error("XLSB cell without row");
      if (+row.a.r <= limit) {
        if (row.children.length >= 16384)
          throw Error("Too many cells in XLSB row");
        cell(row, id, v, styles);
      }
      return;
    }
    if (id === 146 || id === 130) flush();
    if (id === 130) ended = true;
    if (id === 60) {
      const f = v.w(16);
      consume(
        new Xml("col", {
          min: String(v.u(0) + 1),
          max: String(v.u(4) + 1),
          width: String(v.u(8) / 256),
          style: String(v.u(12)),
          hidden: String(!!(f & 1)),
          outlineLevel: String((f >> 8) & 7),
          collapsed: String(!!(f & 4096)),
        }),
      );
    }
    if (id === 137) add(root, "sheetView", { showGridLines: !!(v.w(0) & 4) });
    if (id === 147)
      add(group(root, "sheetPr"), "outlinePr", {
        summaryBelow: !!(v.b(0) & 64),
        summaryRight: !!(v.b(0) & 128),
        showOutlineSymbols: !!(v.b(1) & 4),
      });
    if (id === 151 && v.b(28) & 3)
      add(group(root, "sheetView"), "pane", {
        state: "frozen",
        xSplit: v.d(0),
        ySplit: v.d(8),
      });
    if (id === 485)
      add(root, "sheetFormatPr", {
        defaultRowHeight: v.w(6) / 20,
        defaultColWidth: v.u(0) === 0xffffffff ? undefined : v.u(0) / 256,
      });
    if (id === 176)
      add(group(root, "mergeCells"), "mergeCell", { ref: v.area() });
    if (id === 494) {
      const rel = v.str(16);
      add(group(root, "hyperlinks"), "hyperlink", {
        ref: v.area(),
        "r:id": rel,
        location: v.str(20 + 2 * rel.length),
      });
    }
    filter(id, v);
    visual(id, v);
  });
  if (!ended) throw Error("Incomplete XLSB worksheet");
  return root;
}
