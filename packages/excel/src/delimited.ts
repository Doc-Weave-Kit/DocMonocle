import { emptySheet } from "./sheet.js";
import type { Book, Cell, ParseOptions } from "./model.js";

// All supported encodings preserve the ASCII separator, quote and newline
// bytes. Inspect the selected record without decoding or buffering the preamble.
function detect(bytes: Uint8Array, record: number, fallback: "," | "\t") {
  let commas = 0,
    tabs = 0,
    quoted = false,
    row = 1;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 34) quoted = !quoted;
    if (quoted) continue;
    if (b === 10 || b === 13) {
      if (row++ === record) break;
      if (b === 13 && bytes[i + 1] === 10) i++;
    } else if (row === record) {
      if (b === 44) commas++;
      if (b === 9) tabs++;
    }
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
  const enabled = cfg.header ?? (cfg.headerRow !== undefined || !!cfg.filters);
  const header = enabled ? (cfg.headerRow ?? 1) : 0;
  if (enabled && (!Number.isSafeInteger(header) || header < 1))
    throw Error("csv.headerRow must be a positive integer");
  const delim =
    !cfg.delimiter || cfg.delimiter === "auto"
      ? detect(
          bytes,
          header && header <= limit ? header : 1,
          options.format === "tsv" ? "\t" : ",",
        )
      : cfg.delimiter;
  let r = 1,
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
      row.set(c, { text: field, style: r === header ? 1 : 0 });
      if (r === header || /[\r\n]/.test(field)) sheet.automatic.add(r);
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
            Math.min(60, max + (r === header && cfg.filters ? 8 : 4)),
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
  sheet.csvHeader = header && sheet.rows.has(header) ? header : 0;
  if (header && !sheet.csvHeader)
    sheet.warnings.add(
      "Header row " + header + " is outside the loaded records.",
    );
  if (sheet.csvHeader && cfg.freezeHeader) sheet.freezeY = header;
  if (sheet.csvHeader && cfg.filters)
    sheet.filters.push({
      r: header,
      c: 1,
      endC: sheet.cols,
      endR: sheet.count,
      criteria: new Map(),
      disabled: [],
      unsupported: false,
    });
  sheet.defaultHeight = 24;
  const font = { name: "Segoe UI", size: 10.5, color: "#1f2328" };
  return {
    sheets: [sheet],
    active: 0,
    normalFont: font,
    styles: [
      {
        font,
        vertical: "center",
        indent: 0.6,
        edges: {},
        format: 0,
        wrap: true,
      },
      {
        font: { ...font, bold: true },
        vertical: "center",
        indent: 0.6,
        edges: {},
        format: 0,
        wrap: true,
      },
    ],
  };
}
