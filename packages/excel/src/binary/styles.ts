import { Xml } from "../../../ooxml/src/index.js";
import { records, add, group, type RecordData } from "./records.js";

const patterns =
  "none solid mediumGray darkGray lightGray darkHorizontal darkVertical darkDown darkUp darkGrid darkTrellis lightHorizontal lightVertical lightDown lightUp lightGrid lightTrellis gray125 gray0625".split(
    " ",
  );
const lines =
  "none thin medium dashed dotted thick double hair mediumDashed dashDot mediumDashDot dashDotDot mediumDashDotDot slantDashDot".split(
    " ",
  );
export function binaryStyles(bytes: Uint8Array) {
  const root = new Xml("styleSheet", {});
  let xf = "cellStyleXfs";
  records(bytes, (id, v) => {
    switch (id) {
      case 0x2b: {
        const n = add(group(root, "fonts"), "font");
        add(n, "name", { val: v.str(21) });
        add(n, "sz", { val: v.w(0) / 20 });
        add(n, "color", v.color(12));
        if (v.w(4) >= 600) add(n, "b");
        if (v.b(2) & 2) add(n, "i");
        if (v.b(2) & 8) add(n, "strike");
        if (v.b(8)) add(n, "u");
        break;
      }
      case 0x2c:
        add(group(root, "numFmts"), "numFmt", {
          numFmtId: v.w(0),
          formatCode: v.str(2),
        });
        break;
      case 0x2d: {
        const n = add(add(group(root, "fills"), "fill"), "patternFill", {
          patternType: patterns[v.u(0)] ?? "none",
        });
        add(n, "fgColor", v.color(4));
        add(n, "bgColor", v.color(12));
        break;
      }
      case 0x2e: {
        const n = add(group(root, "borders"), "border");
        ["top", "bottom", "left", "right"].forEach((side, i) => {
          const p = 1 + i * 10;
          if (v.b(p))
            add(
              add(n, side, { style: lines[v.b(p)] }),
              "color",
              v.color(p + 2),
            );
        });
        break;
      }
      case 0x272:
        xf = "cellStyleXfs";
        break;
      case 0x269:
        xf = "cellXfs";
        break;
      case 0x2f: {
        const n = add(group(root, xf), "xf", {
          xfId: v.w(0),
          numFmtId: v.w(2),
          fontId: v.w(4),
          fillId: v.w(6),
          borderId: v.w(8),
        });
        const a = v.b(12);
        add(n, "alignment", {
          textRotation: v.b(10),
          indent: v.b(11),
          horizontal: [
            "general",
            "left",
            "center",
            "right",
            "fill",
            "justify",
            "centerContinuous",
            "distributed",
          ][a & 7],
          vertical: ["top", "center", "bottom", "justify", "distributed"][
            (a >> 3) & 7
          ],
          wrapText: !!(a & 64),
          shrinkToFit: !!(v.b(13) & 1),
        });
        break;
      }
      case 0x1fb: {
        const n = add(group(root, "dxfs"), "dxf");
        for (let i = 0, p = 6; i < v.w(4); i++) {
          const kind = v.w(p),
            size = v.w(p + 2);
          if (size < 4 || p + size > v.byteLength)
            throw Error("Invalid XLSB differential style");
          if (kind === 1 || kind === 2)
            add(
              group(group(n, "fill"), "patternFill"),
              kind === 1 ? "fgColor" : "bgColor",
              v.color(p + 4),
            );
          if (kind === 5) add(group(n, "font"), "color", v.color(p + 4));
          p += size;
        }
        break;
      }
    }
  });
  return root;
}
export function rich(n: Xml, v: RecordData, p: number, styles?: Xml) {
  const flags = v.b(p++),
    text = v.str(p);
  p += 4 + 2 * text.length;
  const count = flags & 1 ? v.u(p) : 0;
  p += 4;
  if (!count) {
    add(n, "t", {}, text);
    return;
  }
  if (count > 32768 || p + 4 * count > v.byteLength)
    throw Error("Invalid rich string");
  const fonts = styles?.one("fonts")?.children;
  let start = 0,
    font: Xml | undefined;
  for (let i = 0; i <= count; i++, p += 4) {
    const end = i === count ? text.length : v.w(p);
    if (end < start || end > text.length)
      throw Error("Invalid rich string run");
    if (end > start) {
      const run = add(n, "r");
      if (font) add(run, "rPr").children = font.children;
      add(run, "t", {}, text.slice(start, end));
    }
    start = end;
    if (i < count) font = fonts?.[v.w(p + 2)];
  }
}
export function binaryStrings(
  bytes: Uint8Array,
  consume: (node: Xml) => boolean,
  styles?: Xml,
) {
  records(bytes, (id, v) => {
    if (id === 19) {
      const n = new Xml("si", {});
      rich(n, v, 0, styles);
      consume(n);
    }
  });
}
