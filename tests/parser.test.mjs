import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
const result = await build({
  stdin: {
    contents: `export * from './packages/excel/src/parser';export * from './packages/excel/src/layout';export * from './packages/rendering/src/index'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { parse, Axis, initial, hiddenMask, colWidth } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const file = Uint8Array.from(await readFile("playground/sample.xlsx")).buffer;
const sample = parse(file);
const [sheet, summary] = sample.sheets;
test("XlsxWriter: visible sheets, shared strings, merges, frozen panes and formatting", () => {
  assert.deepEqual(
    sample.sheets.map((s) => s.name),
    ["Orders", "Summary"],
  );
  assert.equal(sheet.rows.get(1).get(1).text, "Wholesale orders");
  assert.equal(sheet.rows.get(4).get(4).text, "01 Dec 2026");
  assert.equal(sheet.rows.get(4).get(6).text, "$336.00");
  assert.equal(sheet.rows.get(4).get(9).text, "14.0%");
  assert.equal(summary.rows.get(2).get(2).text, "120");
  assert.equal(summary.rows.get(6).get(1).runs[1].font.bold, true);
  assert.match(summary.rows.get(4).get(1).link, /github/);
  assert.deepEqual([sheet.freezeY, sheet.freezeX, sheet.grid], [3, 1, false]);
  assert.equal(sheet.merges[0].endC, 9);
  assert.ok(sheet.hiddenCols.has(8));
  assert.equal(colWidth(8.7109375, 7), 61);
});
test("row cap preserves trailing filter and merge metadata", () => {
  const s = parse(file, { maxRows: 5 }).sheets[0];
  assert.equal(s.count, 5);
  assert.equal(s.truncated, true);
  assert.equal(s.filters[0].endR, 123);
  assert.equal(s.merges.length, 2);
});
test("hidden and filtered rows are independent, filters intersect", () => {
  const s = structuredClone(sheet);
  s.hiddenRows.add(4);
  const choices = initial(s);
  choices[0].set(3, new Set(["East"]));
  choices[0].set(7, new Set(["Delivered"]));
  const mask = hiddenMask(s, choices, new Set([0]));
  assert.equal(mask[4], 1);
  assert.equal(mask[5], 1);
  assert.equal(mask[7], 1);
  assert.equal(mask[13], 0);
  choices[0].clear();
  const clear = hiddenMask(s, choices, new Set([0]));
  assert.equal(clear[4], 1);
  assert.equal(clear[5], 0);
});
test("binary lookup skips contiguous hidden columns at exact boundaries", () => {
  const a = new Axis(5, (i) => [20, 0, 0, 30, 15][i - 1]);
  assert.deepEqual(a.visible(0, 50), [1, 4]);
  assert.equal(a.at(20), 4);
  assert.equal(a.at(50), 5);
});
test("no cached value never silently becomes zero", () => {
  const parts = unzipSync(new Uint8Array(file)),
    name = "xl/worksheets/sheet2.xml";
  parts[name] = strToU8(strFromU8(parts[name]).replace("<v>120</v>", ""));
  const data = zipSync(parts).buffer;
  assert.match(parse(data).sheets[1].rows.get(2).get(2).text, /^=COUNTA/);
  assert.equal(
    parse(data, { formulaFallback: "warning" }).sheets[1].rows.get(2).get(2)
      .text,
    "⚠",
  );
});
test("rejects invalid packages", () =>
  assert.throws(() => parse(new ArrayBuffer(4))));
