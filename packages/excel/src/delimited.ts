import { emptySheet } from "./sheet.js";
import type { Book, Cell, ParseOptions } from "./model.js";

// Count separators outside quotes on the first logical record.
function detect(text: string, fallback: "," | "\t") {
  let commas = 0,
    tabs = 0,
    quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === "\n" || ch === "\r") break;
    if (ch === ",") commas++;
    if (ch === "\t") tabs++;
  }
  return commas === tabs ? fallback : commas > tabs ? "," : "\t";
}

export function delimited(data: ArrayBuffer, options: ParseOptions): Book {
  const cfg = options.csv ?? {},
    limit = options.maxRows ?? (options.mode === "full" ? 500000 : 10000);
  if (!Number.isInteger(limit) || limit < 1)
    throw Error("maxRows must be a positive integer");
  const sheet = emptySheet(options.format === "tsv" ? "TSV" : "CSV");
  const decoder = new TextDecoder(cfg.encoding ?? "utf-8", { fatal: true });
  const bytes = new Uint8Array(data);
  const header = cfg.header ?? false;
  let delim = cfg.delimiter,
    r = 1,
    c = 1,
    total = 0,
    field = "",
    quoted = false,
    closed = false,
    skipLF = false,
    started = false;
  let row = new Map<number, Cell>();
  function finish() {
    if (c > 16384 || ++total > 1000000 || r > 500000)
      throw Error("Delimited data exceeds preview limits. Reduce maxRows.");
    if (field) {
      row.set(c, { text: field, style: header && r === 1 ? 1 : 0 });
      if (/[\r\n]/.test(field)) sheet.automatic.add(r);
      if (cfg.autoWidth !== false) {
        let max = 0,
          n = 0;
        for (const ch of field) {
          if (/[\r\n]/.test(ch)) n = 0;
          else n += ch.codePointAt(0)! > 255 ? 2 : 1;
          max = Math.max(n, max);
          if (max >= 60) break;
        }
        sheet.widths.set(
          c,
          Math.max(
            sheet.widths.get(c) ?? 10,
            Math.min(60, max + (header && r === 1 && cfg.filters ? 7 : 3)),
          ),
        );
      }
    }
    c++;
    field = "";
    closed = false;
  }
  function newline() {
    finish();
    sheet.rows.set(r, row);
    sheet.count = sheet.usedRows = r++;
    sheet.cols = sheet.usedCols = Math.max(sheet.cols, c - 1);
    c = 1;
    row = new Map();
    started = false;
  }
  outer: for (let i = 0; i < bytes.length; i += 65536) {
    const text = decoder.decode(bytes.subarray(i, i + 65536), {
      stream: i + 65536 < bytes.length,
    });
    if (!delim || delim === "auto")
      delim = detect(text, options.format === "tsv" ? "\t" : ",");
    for (const ch of text) {
      if (skipLF) {
        skipLF = false;
        if (ch === "\n") continue;
      }
      if (r > limit) {
        sheet.truncated = true;
        break outer;
      }
      if (field.length > 1048576)
        throw Error("Delimited field exceeds 1,048,576 characters");
      if (quoted) {
        if (ch === '"') {
          quoted = false;
          closed = true;
        } else field += ch;
      } else if (ch === delim) finish();
      else if (ch === "\r" || ch === "\n") {
        newline();
        skipLF = ch === "\r";
        continue;
      } else if (ch === '"' && (closed || !field)) {
        if (closed) field += '"';
        closed = false;
        quoted = true;
      } else if (closed || ch === '"')
        throw Error("Invalid quote in record " + r);
      else field += ch;
      started = true;
    }
  }
  if (quoted) throw Error("Unterminated quoted field");
  if (started) newline();
  if (header && cfg.freezeHeader) sheet.freezeY = 1;
  if (header && cfg.filters)
    sheet.filters.push({
      r: 1,
      c: 1,
      endC: sheet.cols,
      endR: sheet.count,
      criteria: new Map(),
      disabled: [],
      unsupported: false,
    });
  return {
    sheets: [sheet],
    active: 0,
    normalFont: {},
    styles: [
      { font: {}, edges: {}, format: 0, wrap: true },
      { font: { bold: true }, bg: "#e6f3ec", edges: {}, format: 0, wrap: true },
    ],
  };
}
