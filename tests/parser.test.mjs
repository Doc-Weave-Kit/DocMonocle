import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
const result = await build({
  stdin: {
    contents: `export * from './packages/excel/src/pages';export * from './packages/excel/src/outline';export * from './packages/excel/src/parser';export * from './packages/excel/src/layout';export * from './packages/rendering/src/index'; export * from './packages/charts/src/scale'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const {
  parse,
  openWorkbook,
  tableStyle,
  paginate,
  richLines,
  dimensions,
  visibility,
  Axis,
  initial,
  hiddenMask,
  colWidth,
  stack,
  scale,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const file = Uint8Array.from(await readFile("playground/sample.xlsx")).buffer;
const sample = parse(file);
const [sheet, summary] = sample.sheets;
test("XlsxWriter: visible sheets, shared strings, merges, frozen panes and formatting", () => {
  assert.deepEqual(
    sample.sheets.map((s) => s.name),
    [
      "Orders",
      "Summary",
      "Charts",
      "Trends",
      "PivotChart",
      "Chart data",
      "Formats",
    ],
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

function changeChart(i, replace, options = {}) {
  const parts = unzipSync(new Uint8Array(file)),
    key = "xl/charts/chart" + i + ".xml";
  parts[key] = strToU8(replace(strFromU8(parts[key])));
  return parse(zipSync(parts).buffer, options);
}
test("chart groups, axes, cache values and pivot snapshots", () => {
  const charts = sample.sheets.flatMap((s) => s.charts.map((c) => c.preview));
  assert.equal(charts.length, 9);
  assert.deepEqual(
    charts.map((c) => c.groups.map((g) => g.kind).join("+")),
    [
      "column",
      "column+line",
      "doughnut",
      "area",
      "pie",
      "bar",
      "line",
      "scatter",
      "bar",
    ],
  );
  assert.notEqual(charts[1].groups[0].yAxis, charts[1].groups[1].yAxis);
  assert.equal(charts[1].axes.find((a) => a.side === "r").format, "0%");
  assert.equal(charts[3].groups[0].stack, "stacked");
  assert.equal(charts[5].groups[0].stack, "percent");
  assert.equal(charts[7].groups[0].series[0].x[0], 2354);
  assert.equal(charts[8].pivot, true);
  assert.equal(
    charts[8].groups[0].series[0].values.reduce((a, b) => a + b),
    14112,
  );
});
test("cache-free series use raw values from later sheets or refuse incomplete ranges", () => {
  const remove = (t) => t.replace(/<c:numCache>.*?<\/c:numCache>/gs, "");
  const value = (b) => b.sheets[2].charts[1].preview;
  const original = value(sample).groups[1].series[0].values;
  const actual = value(changeChart(2, remove)).groups[1].series[0].values;
  assert.ok(actual.every((x, i) => Math.abs(x - original[i]) < 1e-10));
  assert.equal(value(changeChart(2, remove, { maxRows: 3 })).issue, "large");
  assert.equal(value(parse(file, { maxRows: 3 })).groups.length, 2);
  assert.equal(
    value(changeChart(2, (t) => remove(t).replaceAll("Chart data", "Missing")))
      .issue,
    "missing",
  );
});
test("unsupported, oversized and malformed charts stay isolated", () => {
  for (const [change, reason] of [
    [(t) => t.replaceAll("barChart", "radarChart"), "unsupported"],
    [(t) => t.replace('ptCount val="6"', 'ptCount val="10001"'), "large"],
    [() => "<bad", "missing"],
  ]) {
    const [a, b] = changeChart(1, change).sheets[2].charts;
    assert.equal(a.preview.issue, reason);
    assert.equal(b.preview.groups.length, 2);
  }
});
test("positive and negative stacks have independent bases and scale", () => {
  const group = {
    stack: "stacked",
    series: [{ values: [5, -3, null] }, { values: [3, -7, 4] }],
  };
  const rows = stack(group, "gap");
  assert.deepEqual(
    rows[1].map((s) => s.to),
    [8, -10, 4],
  );
  assert.equal(rows[0][2], null);
  assert.equal(stack({ ...group, stack: "percent" }, "gap")[1][0].to, 1);
  assert.equal(
    scale([-10, 10], { reverse: true, min: -10, max: 10 }).map(-10),
    1,
  );
});
test("rejects Office encrypted containers and encrypted ZIP entries before parsing", () => {
  assert.throws(
    () => parse(Uint8Array.of(208, 207, 17, 224, 161, 177, 26, 225).buffer),
    /Encrypted/,
  );
  const bytes = new Uint8Array(file.slice(0));
  bytes[6] |= 1;
  assert.throws(() => parse(bytes.buffer), /Encrypted/);
});
function formatsWith(transform, options) {
  const parts = unzipSync(new Uint8Array(file));
  const path = "xl/worksheets/sheet8.xml";
  parts[path] = strToU8(transform(strFromU8(parts[path])));
  return parse(zipSync(parts).buffer, options).sheets.at(-1);
}
test("conditional formats use numeric values, text, interpolated stops and scoped previews", () => {
  const s = sample.sheets.at(-1);
  const row = s.rows.get(5);
  assert.equal(s.warnings.size, 0);
  assert.ok(row.get(2).effect.bar.end < s.rows.get(12).get(2).effect.bar.end);
  assert.match(row.get(3).effect.bg, /^#[0-9a-f]{6}$/);
  assert.equal(row.get(4).effect.icon.level, 0);
  assert.equal(row.get(5).effect.font.bold, true);
  assert.equal(row.get(6).effect.bg, "#fce3e1");
  assert.equal(s.rows.get(12).get(5).effect, undefined);
  const partial = parse(file, { maxRows: 6 }).sheets.at(-1);
  assert.equal(partial.rows.get(5).get(2).effect, undefined);
  assert.ok(partial.rows.get(5).get(5).effect);
  assert.equal(partial.warnings.size, 1);
});
test("conditional priority overrides file order, stopIfTrue applies only to matches", () => {
  const s = formatsWith((xml) =>
    xml
      .replace('priority="1"', 'priority="8"')
      .replace('sqref="E5:E12"', 'sqref="B5:B12"')
      .replace('priority="4"', 'priority="4" stopIfTrue="1"')
      .replace("<formula>0</formula>", "<formula>50</formula>"),
  );
  assert.ok(s.rows.get(5).get(2).effect.bg);
  assert.equal(s.rows.get(5).get(2).effect.bar, undefined);
  assert.ok(s.rows.get(6).get(2).effect.bar);
  const unknown = formatsWith((xml) =>
    xml.replace('type="cellIs"', 'type="expression"'),
  );
  assert.equal(unknown.warnings.size, 1);
});
test("saved groups respect summary position, manual hides and filter choices", () => {
  const s = formatsWith((xml) =>
    xml
      .replace('<row r="7"', '<row r="7" hidden="1"')
      .replace('<row r="8"', '<row r="8" hidden="1"')
      .replace('<row r="9"', '<row r="9" collapsed="1"')
      .replace('<row r="10"', '<row r="10" hidden="1"'),
  );
  const index = s.groups.findIndex((g) => g.collapsed);
  assert.deepEqual([s.groups[index].start, s.groups[index].end], [7, 8]);
  s.filters = [
    {
      r: 4,
      c: 1,
      endR: 12,
      endC: 6,
      criteria: new Map(),
      disabled: [],
      unsupported: false,
    },
  ];
  const choices = initial(s);
  choices[0].set(6, new Set(["Review"]));
  const mask = hiddenMask(s, choices, new Set([0]));
  assert.equal(visibility(s, new Set([index]), new Set(), mask).mask[7], 1);
  assert.equal(mask[7], 0);
  assert.equal(mask[8], 1);
  assert.equal(hiddenMask(s, choices, new Set())[10], 1);
});
test("table and saved pivot styles respect headers, stripes, totals and explicit fills", () => {
  const s = sample.sheets.at(-1),
    p = sample.sheets[4];
  const style = (sh, r, c) => tableStyle(sh, r, c, sample.styles[0]);
  assert.equal(s.regions[0].name, "TableStyleMedium2");
  assert.ok(style(s, 4, 2).font.bold);
  assert.notEqual(style(s, 5, 2).bg, style(s, 6, 2).bg);
  assert.equal(
    tableStyle(s, 5, 2, { ...sample.styles[0], bg: "#abc" }).bg,
    "#abc",
  );
  assert.equal(p.regions[0].specials.get(12), "totalRow");
  assert.ok(style(p, 12, 2).font.bold);
  assert.ok(style(p, 4, 2).bg);
  assert.equal(style(p, 13, 2), sample.styles[0]);
});
test("zoom rounds accumulated dimensions, preserves explicit widths and skips hidden runs", () => {
  const s = {
    ...sheet,
    defaultWidth: undefined,
    defaultHeight: 15.25,
    widths: new Map([[2, 8.7109375]]),
    heights: new Map([[1, 30]]),
  };
  const mask = new Uint8Array(201);
  mask[2] = 1;
  for (const z of [0.75, 1, 1.25, 2]) {
    const { x, y } = dimensions(s, z, 7, new Set([3]), mask);
    assert.equal(x.start(4), Math.round(125 * z));
    assert.equal(y.start(101), Math.round((40 + (98 * 15.25 * 4) / 3) * z));
    assert.equal(y.size(2), 0);
  }
});
test("notes, internal destinations, sparklines and mixed fonts", () => {
  const s = sample.sheets.at(-1);
  assert.match(s.rows.get(5).get(2).notes[0], /Operations\nIncludes/);
  assert.equal(s.rows.get(14).get(1).jump.sheet, "Summary");
  assert.deepEqual(
    [3, 4, 5].map((c) => s.rows.get(15).get(c).spark.kind),
    ["line", "column", "stacked"],
  );
  assert.deepEqual(
    s.rows.get(15).get(3).spark.values,
    [42, 55, 40, 87, 60, 29, 71, 97],
  );
  const lines = richLines(
    [
      { text: "ab", font: { bold: true } },
      { text: "cd\nef", font: { size: 20 } },
    ],
    {},
    1,
    3,
    (t) => t.length,
  );
  assert.equal(lines.length, 3);
  assert.equal(lines[0].runs[0].font.bold, true);
  assert.ok(lines[1].height > lines[0].height);
});
import { waterfallXml, levels } from "./charts.mjs";
test("waterfalls use cumulative deltas and saved totals, never interpolate missing data", () => {
  const read = (xml) => changeChart(1, () => xml).sheets[2].charts[0].preview;
  const chart = read(waterfallXml);
  assert.deepEqual(
    stack(chart.groups[0], "gap")[0].map(({ from, to }) => [from, to]),
    [
      [0, 80],
      [80, 120],
      [120, 100],
      [0, 100],
    ],
  );
  assert.equal(read(waterfallXml.replace(">40<", "><")).issue, "missing");
  assert.equal(
    read(waterfallXml.replace("waterfall", "funnel")).issue,
    "unsupported",
  );
});
test("nested category cache preserves sparse parents, and drawings keep shape geometry", () => {
  const chart = changeChart(1, levels).sheets[2].charts[0].preview;
  assert.deepEqual(chart.groups[0].series[0].levels[1], [
    "Q1",
    "Q1",
    "Q1",
    "Q2",
    "Q2",
    "Q2",
  ]);
  const s = sample.sheets.at(-1).shapes[0];
  assert.equal(s.kind, "rect");
  assert.match(s.text, /saved quarter/);
});
test("pagination uses saved print bounds, orientation, manual breaks and fit settings", () => {
  const s = structuredClone(sample.sheets.at(-1));
  assert.equal(s.paper.width, 1123);
  assert.equal(s.paper.area.endR, 18);
  for (const z of [1, 1.5]) {
    const scene = {
      ...dimensions(s, z, 7, new Set(), new Uint8Array(50)),
      sheet: s,
      z,
    };
    const p = paginate(scene);
    assert.equal(p.rows.length, 2);
    assert.equal(p.rows[0].end, scene.y.start(14));
    assert.ok(p.rows[0].manual);
    s.paper.fit = [1, 1];
    assert.equal(paginate(scene).count, 1);
    s.paper.fit = undefined;
  }
});
test("threaded messages replace legacy fallbacks, and block arrow anchors keep their direction", () => {
  const parts = unzipSync(new Uint8Array(file));
  function replace(key, fn) {
    parts[key] = strToU8(fn(strFromU8(parts[key])));
  }
  replace("xl/worksheets/_rels/sheet8.xml.rels", (xml) =>
    xml.replace(
      "</Relationships>",
      '<Relationship Id="rIdThread" Type="http://schemas.microsoft.com/office/2017/10/relationships/threadedComment" Target="../threadedComments/threadedComment1.xml"/></Relationships>',
    ),
  );
  parts["xl/threadedComments/threadedComment1.xml"] = strToU8(
    '<ThreadedComments><ThreadedComment ref="B5" personId="1"><text>First</text></ThreadedComment><ThreadedComment ref="B5" personId="2"><text>Reply</text></ThreadedComment></ThreadedComments>',
  );
  replace("xl/drawings/drawing4.xml", (xml) =>
    xml.replace('prst="rect"', 'prst="leftArrow"'),
  );
  const s = parse(zipSync(parts).buffer).sheets.at(-1);
  assert.deepEqual(s.rows.get(5).get(2).notes, ["First", "Reply"]);
  assert.equal(s.shapes[0].kind, "leftArrow");
});
test("normal font, table totals and hidden destinations are independent of display text", () => {
  const parts = unzipSync(new Uint8Array(file));
  function replace(key, a, b) {
    parts[key] = strToU8(strFromU8(parts[key]).replace(a, b));
  }
  replace("xl/styles.xml", /(<cellStyleXfs.*?fontId=")0"/, '$11"');
  replace("xl/tables/table1.xml", 'totalsRowShown="0"', 'totalsRowCount="1"');
  replace(
    "xl/worksheets/sheet8.xml",
    'location="Summary!A1"',
    'location="Lookup!A1"',
  );
  const book = parse(zipSync(parts).buffer);
  const s = book.sheets.at(-1);
  assert.notDeepEqual(book.normalFont, book.styles[0].font);
  assert.equal(s.regions[0].specials.get(12), "totalRow");
  assert.equal(s.rows.get(14).get(1).jump, undefined);
  assert.ok([...s.warnings].some((w) => w.includes("internal links")));
});
test("defer inactive worksheet XML and resolve chart dependencies only when requested", () => {
  const parts = unzipSync(new Uint8Array(file));
  parts["xl/worksheets/sheet2.xml"] = strToU8("<broken>");
  const key = "xl/charts/chart2.xml";
  parts[key] = strToU8(
    strFromU8(parts[key]).replace(/<c:numCache>.*?<\/c:numCache>/gs, ""),
  );
  const session = openWorkbook(zipSync(parts).buffer, {
    initialSheet: "Charts",
  });
  const b = session.read();
  assert.equal(b.active, 2);
  assert.deepEqual(
    b.sheets.filter((s) => !s.deferred).map((s) => s.name),
    ["Charts"],
  );
  assert.ok(b.sheets[2].charts[1].preview.groups[1].series[0].values[0]);
  assert.equal(b.sheets[5].rows.size, 0);
  assert.throws(() => session.read(1));
  assert.equal(
    session.read(0).sheets[0].rows.get(1).get(1).text,
    "Wholesale orders",
  );
  assert.equal(
    openWorkbook(file, { lazySheets: false })
      .read()
      .sheets.filter((s) => s.deferred).length,
    0,
  );
});
test("SheetWeave theme and paged streaming reports retain formatting and filters", async () => {
  const bytes = async (name) =>
    Uint8Array.from(
      await readFile("tests/fixtures/sheetweave-" + name + ".xlsx"),
    ).buffer;
  const book = parse(await bytes("theme"));
  const s = book.sheets[0];
  assert.equal(s.freezeY, 2);
  assert.equal(s.hiddenCols.has(3), true);
  assert.equal(s.merges[0].endC, 3);
  assert.equal(s.rows.get(1).get(1).text, "Quarterly sales");
  assert.equal(s.rows.get(3).get(2).text, "12.50");
  assert.equal(book.styles[s.rows.get(2).get(1).style].bg, "#17365d");
  const session = openWorkbook(await bytes("pages"));
  for (const i of [2, 0, 1]) {
    const page = session.read(i).sheets[i];
    assert.equal(page.freezeX, 1);
    assert.equal(page.freezeY, 1);
    assert.equal(page.filters[0].endR, 21);
    assert.equal(page.rows.get(2).get(1).text, "TX-" + (i * 20 + 1));
    assert.equal(page.rows.get(21).get(3).text, ((i + 1) * 0.2).toFixed(2));
  }
});
test("cross-sheet sparklines use raw data even in eager mode", () => {
  const parts = unzipSync(new Uint8Array(file));
  const key = "xl/worksheets/sheet8.xml";
  parts[key] = strToU8(
    strFromU8(parts[key]).replace("Formats!B5:B12", "Orders!F4:F11"),
  );
  for (const lazySheets of [false, true]) {
    const b = openWorkbook(zipSync(parts).buffer, {
      lazySheets,
      initialSheet: "Formats",
    }).read();
    assert.equal(b.sheets.at(-1).rows.get(15).get(3).spark.values[0], 336);
  }
});

test("Formula links resolve after all rows, retain saved text and defer other sheets", () => {
  const parts = unzipSync(new Uint8Array(file));
  const formulas = [
    '"https://example.org","View"',
    '"#Summary!A10","Go"',
    "A2,B2",
    '"https://example.org/"&B2,"Open"',
    '"javascript:alert(1)","Bad"',
    "A3,B2",
    'INDIRECT("B2"),"Bad"',
  ];
  parts["xl/worksheets/sheet1.xml"] = strToU8(
    '<worksheet><sheetData><row r="1">' +
      formulas
        .map(
          (f) =>
            '<c t="str"><f>HYPERLINK(' +
            f.replaceAll("&", "&amp;") +
            ")</f><v>Saved</v></c>",
        )
        .join("") +
      '</row><row r="2"><c t="str"><v>https://example.net</v></c><c t="str"><v>docs</v></c></row></sheetData></worksheet>',
  );
  const session = openWorkbook(zipSync(parts).buffer),
    book = session.read(),
    row = book.sheets[0].rows.get(1);
  assert.equal(row.get(1).link, "https://example.org");
  assert.equal(row.get(2).jump.sheet, "Summary");
  assert.equal(row.get(2).jump.area.r, 10);
  assert.ok(book.sheets[1].deferred);
  assert.equal(session.read(1).sheets[1].name, "Summary");
  assert.equal(row.get(3).link, "https://example.net");
  assert.equal(row.get(4).link, "https://example.org/docs");
  for (const c of row.values()) assert.equal(c.text, "Saved");
  for (let i = 5; i <= 7; i++) assert.equal(row.get(i).link, undefined);
});
test("CSV and TSV preserve exact fields, boundary quotes, encoding and limits", () => {
  const csv = (s, options = {}) =>
    parse(strToU8(s).buffer, { format: "csv", ...options }).sheets[0];
  const s = csv(
    '\ufeffId\tText\tExtra\r\n001\t"a,b""c\nd"\t\r\n=2+2\t12345678901234567890\t2026-01-02',
    { csv: { header: true, freezeHeader: true, filters: true } },
  );
  assert.equal(s.freezeY, 1);
  assert.equal(s.filters[0].endC, 3);
  assert.equal(s.rows.get(2).get(2).text, 'a,b"c\nd');
  assert.equal(s.rows.get(2).get(1).text, "001");
  assert.deepEqual(
    [...s.rows.get(3).values()].map((c) => c.text),
    ["=2+2", "12345678901234567890", "2026-01-02"],
  );
  assert.equal(csv('a,b,\n"x\ny",2,\n3,4', { maxRows: 2 }).truncated, true);
  assert.equal(csv("a,b,\r\n", { maxRows: 1 }).truncated, false);
  assert.equal(csv("a,b,").cols, 3);
  assert.equal(csv("a,b", { format: "tsv", csv: { delimiter: "\t" } }).cols, 1);
  assert.equal(
    csv('"' + "a".repeat(65534) + '""b"')
      .rows.get(1)
      .get(1)
      .text.slice(-2),
    '"b',
  );
  for (const encoding of ["gbk", "gb18030"])
    assert.equal(
      parse(Uint8Array.of(0xd6, 0xd0).buffer, {
        format: "csv",
        csv: { encoding },
      })
        .sheets[0].rows.get(1)
        .get(1).text,
      "中",
    );
  assert.throws(() => csv('"oops'), /Unterminated/);
});

test("SheetWeave XLSB and XLSX agree on cached values, internal and external links", async () => {
  const books = await Promise.all(
    ["xlsx", "xlsb"].map(async (ext) =>
      parse(
        Uint8Array.from(
          await readFile("tests/fixtures/sheetweave-links." + ext),
        ).buffer,
      ),
    ),
  );
  const [a, b] = books.map((book) => book.sheets[0].rows.get(1));
  assert.deepEqual(a, b);
  assert.equal(b.get(3).text, "3");
  assert.equal(b.get(4).link, "https://example.org");
  assert.equal(b.get(6).link, "https://example.org#item");
  assert.equal(b.get(5).jump.sheet, "Test");
});
test("XLSB worksheets load lazily and retain styles, filters, dimensions and limits", async () => {
  const bytes = Uint8Array.from(
    await readFile("tests/fixtures/sheetweave-pages.xlsb"),
  );
  const session = openWorkbook(bytes.buffer);
  const first = session.read();
  assert.equal(first.sheets.length, 3);
  assert.ok(first.sheets[1].deferred);
  const page = session.read(1).sheets[1];
  assert.equal(page.rows.get(2).get(1).text, "TX-21");
  assert.equal(page.rows.get(2).get(3).text, "0.21");
  assert.equal(page.filters[0].endR, 21);
  assert.equal(page.widths.get(1), 20.7109375);
  assert.equal(page.freezeX, 1);
  assert.equal(page.freezeY, 1);
  assert.equal(
    first.styles[page.rows.get(1).get(1).style].bg.toLowerCase(),
    "#17365d",
  );
  const limited = parse(bytes.buffer, { maxRows: 4 }).sheets[0];
  assert.equal(limited.count, 4);
  assert.ok(limited.truncated);
  assert.equal(limited.filters[0].endR, 21);
  const parts = unzipSync(bytes);
  parts["xl/worksheets/sheet2.bin"] = new Uint8Array([129, 129]);
  const broken = openWorkbook(zipSync(parts).buffer);
  assert.ok(broken.read().sheets[1].deferred);
  assert.throws(() => broken.read(1), /XLSB record header/);
});

test("saved filter masks distinguish manual hides, dates, custom tests and tied ranks", () => {
  const parts = unzipSync(new Uint8Array(file));
  for (const [rule, expected] of [
    [
      '<customFilters and="1"><customFilter operator="greaterThanOrEqual" val="2"/><customFilter operator="lessThan" val="4"/></customFilters>',
      [0, 1, 1, 0],
    ],
    [
      '<filters><dateGroupItem year="1900" month="1" day="2" dateTimeGrouping="day"/></filters>',
      [0, 1, 1, 0],
    ],
    ['<top10 val="2"/>', [0, 1, 1, 1]],
    ['<top10 val="1" top="0"/>', [1, 0, 0, 0]],
  ]) {
    parts["xl/worksheets/sheet1.xml"] = strToU8(
      "<worksheet><sheetData>" +
        [1, 2, 2, 4]
          .map(
            (x, i) =>
              '<row r="' +
              (i + 2) +
              '" hidden="1"><c><v>' +
              x +
              "</v></c></row>",
          )
          .join("") +
        '</sheetData><autoFilter ref="A1:A5"><filterColumn colId="0">' +
        rule +
        "</filterColumn></autoFilter></worksheet>",
    );
    const sheet = openWorkbook(zipSync(parts).buffer).read().sheets[0];
    const choices = initial(sheet);
    choices[0].clear();
    assert.deepEqual(
      [...hiddenMask(sheet, choices, new Set([0])).slice(2)],
      expected,
    );
  }
});

test("Binary records reuse the table, pivot chart, data bar and sparkline readers", async () => {
  const parts = unzipSync(
    await readFile("tests/fixtures/sheetweave-pages.xlsb"),
  );
  const varint = (n) => (n < 128 ? [n] : [(n & 127) | 128, n >> 7]);
  const rec = (id, body = []) =>
    Buffer.from([...varint(id), ...varint(body.length), ...body]);
  const words = (...values) => {
    const b = Buffer.alloc(values.length * 4);
    values.forEach((v, i) => b.writeUInt32LE(v, 4 * i));
    return b;
  };
  const inject = (path, ...extra) => {
    const b = parts[path];
    parts[path] = Buffer.concat([b.slice(0, -3), ...extra, b.slice(-3)]);
  };
  inject("xl/workbook.bin", rec(357), rec(362, words(1, 0, 0, 0)));
  const rule = Buffer.alloc(46);
  rule.writeUInt32LE(4);
  rule.writeUInt32LE(0xffffffff, 8);
  const group = Buffer.alloc(98);
  group.writeUInt16LE(0x1802, 4);
  group.writeDoubleLE(1, 86);
  const spark = Buffer.alloc(63);
  words(6, 1, 0, 1, 1, 1, 3, 3, 1, 0, 15, 0).copy(spark);
  spark[48] = 59;
  spark.writeUInt32LE(1, 51);
  spark.writeUInt32LE(3, 55);
  spark.writeUInt16LE(2, 59);
  spark.writeUInt16LE(2, 61);
  inject(
    "xl/worksheets/sheet1.bin",
    rec(461, words(1, 0, 1, 1, 3, 2, 2)),
    rec(463, rule),
    rec(467, [0, 100, 1]),
    rec(471, words(2, 0, 0, 0, 0, 0)),
    rec(471, words(3, 0, 0, 0, 0, 0)),
    rec(564, [5, 0, 0, 0, 20, 60, 80, 255]),
    rec(468),
    rec(464),
    rec(462),
    rec(1041, group),
    rec(1043, spark),
    rec(1042),
    rec(176, words(5, 5, 4, 6)),
  );
  const sampleParts = unzipSync(new Uint8Array(file));
  for (const [path, b] of Object.entries(sampleParts))
    if (path.startsWith("xl/drawings/") || path.startsWith("xl/charts/"))
      parts[path] = b;
  const style = (name) =>
    rec(
      513,
      Buffer.concat([
        Buffer.from([52, 0]),
        words(name.length),
        Buffer.from(name, "utf16le"),
      ]),
    );
  parts["xl/tables/table.bin"] = Buffer.concat([
    rec(343, words(0, 20, 0, 2, 0, 1, 1, 0)),
    style("TableStyleMedium2"),
  ]);
  parts["xl/pivotTables/view.bin"] = Buffer.concat([
    rec(314, words(3, 8, 8, 10, 3, 4, 9, 0, 0)),
    style("PivotStyleLight16"),
  ]);
  parts["xl/worksheets/_rels/sheet1.bin.rels"] = strToU8(
    '<Relationships><Relationship Id="a" Type="table" Target="../tables/table.bin"/><Relationship Id="b" Type="pivotTable" Target="../pivotTables/view.bin"/><Relationship Id="c" Type="drawing" Target="../drawings/drawing3.xml"/></Relationships>',
  );
  const s = openWorkbook(zipSync(parts).buffer).read().sheets[0];
  assert.equal(s.merges[0].endC, 7);
  assert.equal(s.regions[0].rows, true);
  assert.equal(s.regions[1].pivot, true);
  assert.equal(s.regions[1].dataRow, 5);
  assert.equal(s.charts[0].preview.pivot, true);
  assert.equal(s.rows.get(4).get(3).effect.bar.end, 1);
  assert.deepEqual(s.rows.get(2).get(4).spark.values, [0.01, 0.02, 0.03]);
});

test("date categories, theme luminance and linear trend stay attached to the saved series", () => {
  const dates = [45000, 45002, 45004, 45009, 45012, 45013];
  const chart = changeChart(1, (xml) =>
    xml
      .replaceAll("c:catAx", "c:dateAx")
      .replace(
        /<c:cat>.*?<\/c:cat>/gs,
        '<c:cat><c:numLit><c:formatCode>yyyy-mm-dd</c:formatCode><c:ptCount val="6"/>' +
          dates
            .map((v, i) => '<c:pt idx="' + i + '"><c:v>' + v + "</c:v></c:pt>")
            .join("") +
          "</c:numLit></c:cat>",
      )
      .replace(
        '<a:srgbClr val="16765D"/>',
        '<a:schemeClr val="accent1"><a:lumMod val="0"/><a:lumOff val="100000"/></a:schemeClr>',
      )
      .replace(
        "<c:val>",
        '<c:trendline><c:trendlineType val="linear"/></c:trendline><c:val>',
      ),
  ).sheets[2].charts[0].preview;
  const s = chart.groups[0].series[0];
  assert.deepEqual(s.x, dates);
  assert.equal(s.color, "#ffffff");
  assert.equal(s.trend.from, 0);
  assert.equal(s.trend.to, 5);
  assert.ok(Number.isFinite(s.trend.start));
  assert.equal(
    changeChart(1, (s) =>
      s.replace(
        "<c:val>",
        '<c:trendline><c:trendlineType val="poly"/></c:trendline><c:val>',
      ),
    ).sheets[2].charts[0].preview.issue,
    "layout",
  );
});

test("CSV headerRow selects a logical record and excludes the preamble from filtering", () => {
  const input =
    '"Report, Dec\r\n2026"\r\nMetadata\r\nId\tTeam\r\n001\tEast\r\n002\tWest';
  const read = (csv, maxRows) =>
    parse(strToU8(input).buffer, { format: "csv", csv, maxRows }).sheets[0];
  const opts = {
    header: true,
    headerRow: 3,
    freezeHeader: true,
    filters: true,
  };
  const sheet = read(opts);
  assert.equal(sheet.freezeY, 3);
  assert.equal(sheet.rows.get(1).get(1).style, 0);
  assert.equal(sheet.rows.get(3).get(2).style, 1);
  assert.equal(sheet.rows.get(4).get(1).text, "001");
  assert.equal(sheet.filters[0].r, 3);
  assert.equal(sheet.filters[0].endR, 5);
  const choices = initial(sheet);
  choices[0].set(2, new Set(["West"]));
  assert.deepEqual(
    [...hiddenMask(sheet, choices, new Set([0])).slice(1, 6)],
    [0, 0, 0, 1, 0],
  );
  assert.equal(read({ filters: true }).filters[0].r, 1);
  assert.equal(read({ headerRow: 3 }).filters.length, 0);
  assert.equal(read({ headerRow: 3 }).rows.get(3).get(1).style, 1);
  assert.equal(read().csvHeader, 0);
  assert.equal(read({ ...opts, header: false }).filters.length, 0);
  for (const s of [read(opts, 2), read({ ...opts, headerRow: 10 })]) {
    assert.equal(s.freezeY, 0);
    assert.equal(s.filters.length, 0);
    assert.match([...s.warnings].join(), /outside the loaded records/);
  }
  for (const headerRow of [0, -1, 1.5, Infinity, NaN])
    assert.throws(() => read({ ...opts, headerRow }), /headerRow/);
});
