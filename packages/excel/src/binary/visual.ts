import { Xml } from "../../../ooxml/src/index.js";
import { label } from "../model.js";
import { add, group, type RecordData } from "./records.js";

function numericRule(rule: Xml, v: RecordData) {
  const op = [
    "",
    "between",
    "notBetween",
    "equal",
    "notEqual",
    "greaterThan",
    "lessThan",
    "greaterThanOrEqual",
    "lessThanOrEqual",
  ];
  let p = 46 + (v.u(42) === 0xffffffff ? 0 : v.u(42) * 2);
  if (v.u(0) === 1) rule.a.operator = op[v.u(16)];
  else if (v.u(0) !== 2) return;
  for (const offset of [30, 34]) {
    if (!v.u(offset)) break;
    const size = v.u(p);
    p += 4;
    const end = p + size;
    // Only accept a relative reference to the current cell and a constant.
    if (v.u(0) === 2) {
      if (v.b(p) !== 0x4c || v.u(p + 1) !== 0 || v.w(p + 5) !== 0xc000) return;
      p += 7;
      rule.a.operator = [
        "lessThan",
        "lessThanOrEqual",
        "equal",
        "greaterThanOrEqual",
        "greaterThan",
        "notEqual",
      ][v.b(end - 1) - 9];
    }
    const token = v.b(p++);
    if (token !== 0x1e && token !== 0x1f) return;
    let value = token === 0x1e ? v.w(p) : v.d(p);
    p += token === 0x1e ? 2 : 8;
    if (p < end && v.b(p) === 0x13) {
      p++;
      value = -value;
    }
    if (p + (v.u(0) === 2 ? 1 : 0) !== end) return;
    add(rule, "formula", {}, String(value));
    p = end + 4 + v.u(end);
  }
  if (rule.a.operator) rule.a.type = "cellIs";
}

function sparkGroup(root: Xml, v: RecordData) {
  if (v.u(0) !== 0 || v.byteLength !== 98) throw Error();
  const flags = v.w(4),
    type = ["line", "column", "stacked"][v.u(94)];
  if (!type || flags & 1) throw Error();
  const g = add(
    group(group(root, "extLst"), "sparklineGroups"),
    "sparklineGroup",
    {
      type,
      lineWeight: v.d(86),
      manualMax: v.d(70),
      manualMin: v.d(78),
      maxAxisType:
        flags & 8192 ? "group" : flags & 2048 ? "individual" : "custom",
      minAxisType:
        flags & 16384 ? "group" : flags & 4096 ? "individual" : "custom",
      displayEmptyCellsAs: ["zero", "gap", "span"][(flags >> 1) & 3],
    },
  );
  [
    "markers",
    "high",
    "low",
    "first",
    "last",
    "negative",
    "displayXAxis",
    "displayHidden",
  ].forEach((name, i) => (g.a[name] = String(!!(flags & (8 << i)))));
  g.a.rightToLeft = String(!!(flags & 32768));
  [
    "Series",
    "Negative",
    "Axis",
    "Markers",
    "First",
    "Last",
    "High",
    "Low",
  ].forEach((s, i) => add(g, "color" + s, v.color(6 + 8 * i)));
  return g;
}
function spark(g: Xml, v: RecordData, xti: string[]) {
  if (
    v.u(0) !== 6 ||
    v.u(4) !== 1 ||
    v.u(12) !== 1 ||
    v.u(32) !== 1 ||
    v.u(40) !== 15 ||
    (v.b(48) & 63) !== 59
  )
    throw Error();
  const name = xti[v.w(49)];
  if (!name) throw Error();
  const a1 = (p: number, q: number) =>
    label((v.w(q) & 16383) + 1) + (v.u(p) + 1);
  const item = add(group(g, "sparklines"), "sparkline");
  add(item, "sqref", {}, v.area(16).split(":")[0]);
  add(
    item,
    "f",
    {},
    "'" + name.replaceAll("'", "''") + "'!" + a1(51, 59) + ":" + a1(55, 61),
  );
}
export function decorations(root: Xml, xti: string[], warnings: Set<string>) {
  let block: Xml | undefined,
    rule: Xml | undefined,
    visual: Xml | undefined,
    g: Xml | undefined;
  return (id: number, v: RecordData) => {
    if (id === 1041 || id === 1043) {
      try {
        if (id === 1041) {
          g = undefined;
          g = sparkGroup(root, v);
        } else if (g) spark(g, v, xti);
      } catch {
        warnings.add("Some XLSB sparklines cannot be displayed.");
      }
    }
    if (id === 1046)
      warnings.add("Some extended conditional formatting may differ.");
    if (id === 461) {
      const refs: string[] = [];
      if (v.u(8) <= 256)
        for (let i = 0; i < v.u(8); i++) refs.push(v.area(12 + 16 * i));
      block = add(root, "conditionalFormatting", { sqref: refs.join(" ") });
    }
    if (id === 463 && block) {
      rule = add(block, "cfRule", {
        priority: v.u(12),
        type: "unsupported",
        dxfId: v.u(8) === 0xffffffff ? undefined : v.u(8),
        stopIfTrue: !!(v.w(28) & 2),
      });
      try {
        numericRule(rule, v);
      } catch {
        rule.a.type = "unsupported";
      }
    }
    if (id === 464) {
      rule = undefined;
      visual = undefined;
    }
    if (!rule) return;
    if (id === 469) visual = add(rule, (rule.a.type = "colorScale"));
    if (id === 467)
      visual = add(rule, (rule.a.type = "dataBar"), {
        minLength: v.b(0),
        maxLength: v.b(1),
        showValue: !!v.b(2),
      });
    if (id === 465)
      visual = add(rule, (rule.a.type = "iconSet"), {
        iconSet:
          "3Arrows 3ArrowsGray 3Flags 3TrafficLights1 3TrafficLights2 3Signs 3Symbols 3Symbols2 4Arrows 4ArrowsGray 4RedToBlack 4Rating 4TrafficLights 5Arrows 5ArrowsGray 5Rating 5Quarters".split(
            " ",
          )[v.u(0)] ?? "unknown",
        reverse: !!(v.b(4) & 4),
        showValue: !(v.b(4) & 2),
      });
    if (!visual) return;
    if (id === 471)
      add(visual, "cfvo", {
        type: ["", "num", "min", "max", "percent", "percentile"][v.u(0)],
        val: v.d(4),
        gte: !v.u(12) || !!v.u(16),
      });
    if (id === 564) add(visual, "color", v.color(0));
  };
}
