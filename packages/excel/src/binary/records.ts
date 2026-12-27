import { Xml } from "../../../ooxml/src/index.js";
import { label } from "../model.js";

const utf16 = new TextDecoder("utf-16le", { ignoreBOM: true });
export class RecordData {
  private view: DataView;
  constructor(
    buffer: ArrayBufferLike,
    offset: number,
    readonly byteLength: number,
  ) {
    this.view = new DataView(buffer, offset, byteLength);
  }
  b(i: number) {
    return this.view.getUint8(i);
  }
  w(i: number) {
    return this.view.getUint16(i, true);
  }
  u(i: number) {
    return this.view.getUint32(i, true);
  }
  d(i: number) {
    return this.view.getFloat64(i, true);
  }
  chars(i: number, n: number) {
    if (i + 2 * n > this.byteLength) throw Error("Truncated XLSB string");
    return utf16.decode(
      new Uint8Array(this.view.buffer, this.view.byteOffset + i, n * 2),
    );
  }
  str(i: number) {
    const n = this.u(i);
    return n === 0xffffffff ? "" : this.chars(i + 4, n);
  }
  area(i = 0) {
    const [a, b, c, d] = [
      this.u(i),
      this.u(i + 4),
      this.u(i + 8),
      this.u(i + 12),
    ];
    if (a > b || b >= 1048576 || c > d || d >= 16384)
      throw Error("Invalid XLSB range");
    return label(c + 1) + (a + 1) + ":" + label(d + 1) + (b + 1);
  }
  color(i: number) {
    const kind = this.b(i) >> 1,
      index = this.b(i + 1),
      t = this.view.getInt16(i + 2, true);
    const a: Xml["a"] = { tint: String(t / (t < 0 ? 32768 : 32767)) };
    if (kind === 2)
      a.rgb = [4, 5, 6]
        .map((n) =>
          this.b(i + n)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    if (kind === 1) a.indexed = String(index);
    if (kind === 3) a.theme = String(index);
    return a;
  }
}

// MS-XLSB 2.1.4. Each payload has an independent boundary, even for ignored records.
export function records(
  bytes: Uint8Array,
  visit: (id: number, v: RecordData) => void,
) {
  let p = 0,
    count = 0;
  function variable(max: number) {
    let value = 0;
    for (let s = 0; s < max * 7 && p < bytes.length; s += 7) {
      const b = bytes[p++];
      value |= (b & 127) << s;
      if (!(b & 128)) return value;
    }
    throw Error("Invalid XLSB record header");
  }
  while (p < bytes.length) {
    const id = variable(2),
      n = variable(4);
    if (++count > 10000000 || p + n > bytes.length)
      throw Error("Invalid XLSB record length or count");
    visit(id, new RecordData(bytes.buffer, bytes.byteOffset + p, n));
    p += n;
  }
}
export function add(
  parent: Xml,
  name: string,
  attrs: Record<string, string | number | boolean | undefined> = {},
  text = "",
) {
  const n = new Xml(name, {});
  for (const [key, value] of Object.entries(attrs))
    if (value !== undefined) n.a[key] = String(value);
  n.text = text;
  parent.children.push(n);
  return n;
}
export function group(parent: Xml, name: string) {
  return parent.one(name) ?? add(parent, name);
}
export function binaryBook(bytes: Uint8Array) {
  const root = new Xml("workbook", {}),
    sheets = add(root, "sheets");
  const local: boolean[] = [],
    xti: number[] = [];
  records(bytes, (id, v) => {
    if (id === 153) add(root, "workbookPr", { date1904: v.b(0) & 1 });
    if (id === 158) add(root, "workbookView", { activeTab: v.u(24) });
    if (id === 156) {
      // Some pre-release producers include a second state word.
      const p = v.u(4) === 0 && v.u(8) > 0 ? 12 : 8;
      const rel = v.str(p);
      add(sheets, "sheet", {
        "r:id": rel,
        name: v.str(p + 4 + 2 * rel.length),
        state: v.u(0) ? "hidden" : "visible",
      });
    }
    if (id >= 355 && id <= 358) local.push(id === 357);
    if (id === 362)
      for (let i = 4; i < 4 + 12 * v.u(0); i += 12)
        xti.push(local[v.u(i)] && v.u(i + 4) === v.u(i + 8) ? v.u(i + 4) : -1);
  });
  return { root, xti: xti.map((i) => sheets.children[i]?.a.name) };
}
