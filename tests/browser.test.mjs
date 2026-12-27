import { waterfallXml, levels } from "./charts.mjs";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { chromium } from "playwright";
import { test } from "node:test";
import { once } from "node:events";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { server } from "../playground/serve.mjs";

test("React lifecycle, rendering and workbook controls", async (t) => {
  const app = server().listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => app.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: process.env.CHROMIUM_FLAGS?.split(" "),
  });
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1440, height: 720 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  const bundle = await build({
    stdin: {
      contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {DocMonocle} from './dist/index.js'
 const root=createRoot(document.querySelector('main')),ref=React.createRef()
 window.events=[];window.viewer=ref
 window.draw=(source,custom=false,excel,markdown)=>root.render(<DocMonocle markdown={markdown} ref={ref} source={source} height={500} excel={excel}
 loadingIcon={custom?<i data-icon="custom">◇</i>:undefined}
 loadingText={custom?<strong>Opening file</strong>:undefined}
 onProgress={v=>events.push(v)} onReady={()=>events.push('mounted')} onError={()=>events.push('failed')}/>)
 window.dispose=()=>root.unmount()
 window.draw(null)
 `,
      loader: "jsx",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  });
  await p.route("**/app.js", (route) =>
    route.fulfill({
      body: bundle.outputFiles[0].text,
      contentType: "text/javascript",
    }),
  );
  await p.goto("http://127.0.0.1:" + app.address().port);
  const status = p.getByRole("status"),
    grid = p.getByRole("grid");
  await status.locator("svg").waitFor();
  assert.match(await status.innerText(), /Loading/);
  await p.route("**/slow.xlsx", async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.fulfill({ status: 500 }).catch(() => {});
  });
  await p.evaluate(() => draw("/slow.xlsx", true));
  await status.locator("i[data-icon=custom]").waitFor();
  assert.match(await status.innerText(), /Opening file/);
  await p.evaluate(() => draw("/sample.xlsx", true));
  await grid.waitFor();
  await status.waitFor({ state: "detached" });
  await p.waitForTimeout(700);
  assert.deepEqual(await p.evaluate(() => events), [
    "loading",
    "loading",
    "parsing",
    "rendering",
    "ready",
    "mounted",
  ]);
  assert.equal(await p.getByRole("tab").count(), 7);
  assert.deepEqual(await p.evaluate(() => viewer.current.excel.loadedSheets), [
    "Orders",
  ]);
  assert.deepEqual(
    await p.evaluate(async () => {
      const v = viewer.current.excel;
      const a = v.selectSheet("Summary"),
        b = v.selectSheet("Orders");
      return [await a, await b, v.activeSheet];
    }),
    [false, true, "Orders"],
  );

  assert.equal(await p.locator("canvas").count(), 0);
  assert.equal(await p.locator('[data-col="8"]').count(), 0);
  assert.ok((await grid.textContent()).includes("$336.00"));
  assert.equal(
    await grid.locator('[data-filter="0"][data-column="1"]').count(),
    1,
  );
  await grid.evaluate((el) => {
    window.frozen = el.querySelector('[data-filter="0"][data-column="1"]');
    el.scrollTop = 130;
  });
  await p.waitForFunction(() => !document.querySelector('[data-row="4"]'));
  assert.equal(
    await p.evaluate(
      () =>
        frozen === document.querySelector('[data-filter="0"][data-column="1"]'),
    ),
    true,
  );
  await grid.evaluate((el) => (el.scrollTop = 0));
  await p.locator('[data-row="4"]').first().waitFor();
  await p.locator('[data-filter="0"][data-column="3"]').click();
  await p.getByLabel("(Select All)").uncheck();
  await p.getByLabel("East", { exact: true }).check();
  await p.getByRole("button", { name: "OK", exact: true }).click();
  assert.equal(await p.locator('[data-row="5"]').count(), 0);
  await p.evaluate(() => viewer.current.excel.selectRange("A4:B7"));
  const copied = await grid.evaluate((el) => {
    const data = new DataTransfer();
    el.dispatchEvent(
      new ClipboardEvent("copy", { clipboardData: data, cancelable: true }),
    );
    return data.getData("text/plain");
  });
  assert.equal(copied, "NW-8021\tDesk lamp\r\nNW-8024\tTravel case");
  await p.evaluate(() => viewer.current.excel.clearFilters());
  await p.locator('[data-col="2"]').click({ button: "right" });
  await p.getByText("Hide B", { exact: true }).click();
  assert.equal(await p.locator('[data-col="2"]').count(), 0);
  await p.evaluate(() => {
    viewer.current.excel.unhideColumn("B");
    viewer.current.excel.scrollToCell("C77");
  });
  await p.locator('[data-row="77"]').waitFor();
  assert.equal(await p.locator('[data-row="3"]').count(), 1);
  assert.equal(await p.locator('[data-col="1"]').count(), 1);
  await p.getByRole("tab", { name: "Summary" }).click();
  await p
    .getByRole("tab", { name: "Summary", selected: true, exact: true })
    .waitFor();
  assert.match(await grid.textContent(), /Monthly summary/);
  await p.getByRole("tab", { name: "Orders" }).click();
  await p
    .getByRole("tab", { name: "Orders", selected: true, exact: true })
    .waitFor();
  await p.locator('[data-row="77"]').waitFor();
  await p.evaluate(async () => {
    const v = viewer.current.excel;
    await v.selectSheet("Formats");
    v.selectRange("A15");
  });
  await grid.locator("[data-spark]").first().waitFor();
  await grid.locator("[data-jump]").click();
  await p.getByRole("tab", { name: "Summary", selected: true }).waitFor();
  assert.equal(await p.evaluate(() => viewer.current.excel.selection.r), 1);
  await p.evaluate(() => draw("/missing.xlsx"));
  await p.getByRole("alert").waitFor();
  assert.match(await p.getByRole("alert").innerText(), /404/);
  await p.evaluate(async () => {
    window.data = await (await fetch("/sample.xlsx")).arrayBuffer();
    draw(data, false, { maxRows: 6 });
  });
  await p.getByText(/filters apply to loaded/).waitFor();
  assert.ok(
    await p.evaluate(
      () => data.byteLength > 0 && viewer.current.excel.truncated,
    ),
  );
  const select = (cell) =>
    p.evaluate((cell) => viewer.current.excel.selectRange(cell), cell);
  const position = () => p.evaluate(() => viewer.current.excel.selection);
  await select("C4");
  const active = grid.getByRole("gridcell");
  assert.equal(await active.getAttribute("aria-colindex"), "3");
  assert.equal(
    await grid.getAttribute("aria-activedescendant"),
    await active.getAttribute("id"),
  );
  assert.match(await active.getAttribute("aria-label"), /C4, Region, East/);
  await p.keyboard.press("Control+End");
  assert.deepEqual(await position(), { r: 6, c: 9, endR: 6, endC: 9 });
  await p.keyboard.press("Control+Home");
  assert.deepEqual(await position(), { r: 1, c: 1, endR: 1, endC: 9 });
  await select("C4");
  await p.keyboard.press("Control+Shift+ArrowDown");
  assert.deepEqual(await position(), { r: 4, c: 3, endR: 6, endC: 3 });
  await p.keyboard.press("Shift+ArrowUp");
  assert.equal((await position()).endR, 5);
  await p.keyboard.press("Escape");
  assert.equal((await position()).endR, 4);
  await p.keyboard.press("Shift+ArrowLeft");
  assert.equal((await position()).c, 2);
  await p.keyboard.press("Shift+ArrowRight");
  assert.equal((await position()).c, 3);
  await p.keyboard.press("Control+Space");
  assert.deepEqual(await position(), { r: 1, c: 3, endR: 6, endC: 3 });
  await p.keyboard.press("Shift+Space");
  assert.deepEqual(await position(), { r: 4, c: 1, endR: 4, endC: 9 });
  await p.keyboard.press("Meta+a");
  assert.deepEqual(await position(), { r: 1, c: 1, endR: 6, endC: 9 });
  await select("G4");
  await p.keyboard.press("ArrowRight");
  assert.equal((await position()).c, 9);
  await p.keyboard.press("Home");
  assert.equal((await position()).c, 1);
  await p.keyboard.press("PageDown");
  assert.equal((await position()).r, 6);
  await grid.evaluate((el) =>
    el.dispatchEvent(
      new WheelEvent("wheel", {
        ctrlKey: true,
        deltaY: -1,
        clientX: 120,
        clientY: 120,
      }),
    ),
  );
  assert.equal(await p.evaluate(() => viewer.current.excel.zoom), 1.1);
  await grid.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: "PageDown", ctrlKey: true }),
    ),
  );
  await p.getByRole("tab", { name: "Summary", selected: true }).waitFor();
  // Extend the actual package with 20k sparse rows and force a background filter.
  const parts = unzipSync(await readFile("playground/sample.xlsx"));
  const path = "xl/worksheets/sheet1.xml";
  const extra = Array.from(
    { length: 20000 },
    (_, i) =>
      '<row r="' +
      (124 + i) +
      '"><c r="C' +
      (124 + i) +
      '" t="inlineStr"><is><t>' +
      (i % 2 ? "West" : "East") +
      "</t></is></c></row>",
  ).join("");
  parts[path] = strToU8(
    strFromU8(parts[path])
      .replace("</sheetData>", extra + "</sheetData>")
      .replace('ref="A3:I123"', 'ref="A3:I20123"'),
  );
  const large = Buffer.from(zipSync(parts));
  await p.route("**/large.xlsx", (route) => route.fulfill({ body: large }));
  await p.evaluate(() => draw("/large.xlsx"));
  await p.locator('[data-filter="0"][data-column="3"]').click();
  await p.getByLabel("(Select All)").uncheck();
  await p.getByLabel("East", { exact: true }).check();
  await p.getByRole("button", { name: "OK", exact: true }).click();
  await p.locator('[data-row="5"]').waitFor({ state: "detached" });
  await p.evaluate(() => viewer.current.excel.scrollToCell("A18000"));
  await p.locator('[data-row="18000"]').waitFor();
  assert.equal(await p.locator('[data-row="18001"]').count(), 0);
  assert.ok((await grid.locator("text").count()) < 500);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.getByRole("tab", { name: "Formats" }).click();
  await p
    .getByRole("tab", { name: "Formats", selected: true, exact: true })
    .waitFor();
  assert.equal(await grid.locator("[data-icon]").count(), 8);
  assert.equal(await grid.locator("[data-bar]").count(), 8);
  await grid.locator('[data-col="2"]').click({ button: "right" });
  await p.getByRole("button", { name: "Show page breaks" }).click();
  assert.ok(await grid.locator("[data-breaks]").count());
  await p.evaluate(() => viewer.current.excel.setPageBreaks(false));
  assert.equal(await grid.locator("[data-breaks]").count(), 0);
  const group = (name) => grid.locator('[aria-label="' + name + '"]');
  await group("Collapse rows 7-8").click();
  await group("Collapse rows 5-11").click();
  assert.equal(await grid.locator("[data-bar]").count(), 1);
  await group("Expand rows 5-11").click();
  assert.equal(await grid.locator("[data-bar]").count(), 6);
  await group("Expand rows 7-8").click();
  await group("Collapse columns 3-4").click();
  assert.equal(await grid.locator("[data-icon]").count(), 0);
  await group("Expand columns 3-4").click();
  assert.equal(await grid.locator("[data-icon]").count(), 8);
  await p.evaluate(() => viewer.current.excel.scrollToCell("A5"));
  await grid.locator("[data-spark]").first().waitFor();
  assert.equal(await grid.locator("[data-spark]").count(), 3);
  await grid.locator("[data-shape]").first().waitFor();
  await grid.locator("[data-note]").click({ position: { x: 7, y: 2 } });
  await p
    .locator("div")
    .getByText(/Includes online sales/)
    .filter({ visible: true })
    .last()
    .waitFor();
  await grid.locator("[data-jump]").click();
  await p.getByRole("tab", { name: "Summary", selected: true }).waitFor();
  await p.getByRole("tab", { name: "Charts", exact: true }).click();
  await p
    .getByRole("tab", { name: "Charts", selected: true, exact: true })
    .waitFor();
  assert.equal(await grid.locator("[data-chart]").count(), 4);
  assert.equal(await grid.locator("[data-issue]").count(), 0);
  assert.equal(
    await grid.locator('[data-kind="column"] rect[data-value]').count(),
    24,
  );
  await p.getByRole("tab", { name: "PivotChart" }).click();
  await p
    .getByRole("tab", { name: "PivotChart", selected: true, exact: true })
    .waitFor();
  assert.equal(
    await grid.locator('[data-pivot="true"] rect[data-value]').count(),
    7,
  );
  await p.getByRole("tab", { name: "Trends" }).click();
  await p
    .getByRole("tab", { name: "Trends", selected: true, exact: true })
    .waitFor();
  assert.equal(await grid.locator('[data-kind="scatter"] circle').count(), 6);
  const mutated = unzipSync(await readFile("playground/sample.xlsx"));
  const a = "xl/charts/chart1.xml",
    b = "xl/charts/chart2.xml";
  const extended = {
    ...mutated,
    [a]: strToU8(waterfallXml),
    [b]: strToU8(levels(strFromU8(mutated[b]))),
  };
  const rel = "xl/drawings/_rels/drawing1.xml.rels";
  extended[rel] = strToU8(
    strFromU8(mutated[rel]).replace('/chart"', '/chartEx"'),
  );
  await p.route("**/extended.xlsx", (r) =>
    r.fulfill({ body: Buffer.from(zipSync(extended)) }),
  );
  await p.evaluate(() =>
    draw("/extended.xlsx", false, { initialSheet: "Charts" }),
  );
  await grid.locator('[data-kind="waterfall"]').waitFor();
  assert.equal(await grid.locator('[data-kind="waterfall"] rect').count(), 4);
  assert.deepEqual(
    await grid.locator("[data-category-level]").allTextContents(),
    ["Q1", "Q2"],
  );
  mutated[a] = strToU8(
    strFromU8(mutated[a]).replaceAll("barChart", "radarChart"),
  );
  mutated[b] = strToU8(
    strFromU8(mutated[b]).replace('ptCount val="6"', 'ptCount val="10001"'),
  );
  await p.route("**/warnings.xlsx", (r) =>
    r.fulfill({ body: Buffer.from(zipSync(mutated)) }),
  );
  await p.evaluate(() =>
    draw("/warnings.xlsx", false, { initialSheet: "Charts" }),
  );
  await grid.locator('[data-issue="large"]').waitFor();
  assert.match(
    await grid.locator('[data-issue="large"]').getAttribute("aria-label"),
    /too much data/,
  );
  assert.match(
    await grid.locator('[data-issue="unsupported"]').getAttribute("aria-label"),
    /Download the workbook/,
  );
  assert.equal(await grid.locator("[data-issue] [data-kind]").count(), 0);
  await p.evaluate(() =>
    draw(Uint8Array.of(208, 207, 17, 224, 161, 177, 26, 225)),
  );
  await p.getByRole("alert").waitFor();
  assert.match(await p.getByRole("alert").innerText(), /Encrypted/);
  assert.equal(await grid.count(), 0);
  await p.evaluate(() => draw(null, true));
  await status.locator("i").waitFor();
  const styled = unzipSync(await readFile("playground/sample.xlsx"));
  styled["xl/styles.xml"] = strToU8(
    '<styleSheet><fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="lightGrid"><fgColor rgb="FF008844"/><bgColor rgb="FFFFFFFF"/></patternFill></fill></fills><cellXfs><xf fillId="0"/><xf fillId="1"><alignment textRotation="90"/></xf></cellXfs></styleSheet>',
  );
  styled["xl/worksheets/sheet1.xml"] = strToU8(
    '<worksheet><sheetData><row r="1"><c r="A1" t="str" s="1"><v>Vertical label</v></c></row><row r="2"><c r="A2" t="str"><v>Standard</v></c></row></sheetData></worksheet>',
  );
  await p.route("**/rotation.xlsx", (r) =>
    r.fulfill({ body: Buffer.from(zipSync(styled)) }),
  );
  await p.evaluate(() => draw("/rotation.xlsx"));
  await grid.getByText("Vertical label").waitFor();
  assert.equal(await grid.locator("pattern").count(), 1);
  const rotated = await grid.getByText("Vertical label").boundingBox();
  assert.ok(rotated.height > rotated.width * 2);
  assert.ok(
    rotated.y + rotated.height <=
      (await grid.getByText("Standard").boundingBox()).y,
  );
  await p.addStyleTag({ content: "h1, .report h1 {color:red !important}" });
  await p.evaluate(() => draw("/sample.md"));
  const heading = p.locator("article h1");
  await heading.waitFor();
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(31, 35, 40)",
  );
  assert.equal(await p.locator("article code.language-sql").count(), 1);
  await p.evaluate(() => {
    window.original = viewer.current.markdown.article;
    window.phaseCount = events.length;
    draw("/sample.md", false, undefined, {
      className: "report compact",
      css: "main { display:none } .report h1 { color:#123456 }",
    });
  });
  await p.locator("article.markdown-body.report.compact").waitFor();
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(18, 52, 86)",
  );
  await p.getByText("fulfilment report").click();
  assert.equal(await p.evaluate(() => location.hash), "");
  assert.equal(
    await p.evaluate(() => original.getRootNode().activeElement.id),
    "fulfilment-by-status",
  );
  const top = await p.evaluate(() => original.getRootNode().host.scrollTop);
  assert.ok(top > 0);
  await p.evaluate(() => draw("/sample.md"));
  await p.locator("article.report").waitFor({ state: "detached" });
  assert.equal(
    await p.evaluate(() => original.getRootNode().host.scrollTop),
    top,
  );
  assert.equal(
    await p.evaluate(
      () =>
        viewer.current.markdown.article === original &&
        events.length === phaseCount,
    ),
    true,
  );
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(31, 35, 40)",
  );
  await p.evaluate(() =>
    viewer.current.markdown.setStyles({
      className: "native",
      css: "h1 {color:navy}",
    }),
  );
  assert.equal(
    await p
      .locator("article.native h1")
      .evaluate((el) => getComputedStyle(el).color),
    "rgb(0, 0, 128)",
  );
  const png = await readFile("docs/preview.png");
  const src = "SELECT 1 AS value, '<em>hi</em>' AS label;";
  const preview = [
    "# Preview",
    "First[^cost] second[^cost] and missing[^missing].",
    "## Review",
    '<details><summary>Details</summary><kbd onclick="bad()">Ctrl</kbd><sup>2</sup></details>',
    "[guide](../manual.md#intro) ![cell](./fig.png)",
    "![Offsite](https://offsite.invalid/danger.jpg)",
    "~~~sql\n" + src + "\n~~~",
    "[^cost]: **Including** tax.",
  ].join("\n\n");
  const remote = [];
  await p.route("https://offsite.invalid/**", (route) => {
    remote.push(route.request().url());
    return route.fulfill({ body: png, contentType: "image/png" });
  });
  await p.route("**/docs/view.md", (route) => route.fulfill({ body: preview }));
  await p.route("**/docs/fig.png", (route) =>
    route.fulfill({ body: png, contentType: "image/png" }),
  );
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (s) => {
          window.copied = s;
        },
      },
    });
    draw("/docs/view.md", false, undefined, { theme: "dark" });
  });
  await p.locator("article h1#preview").waitFor();
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(240, 246, 252)",
  );
  assert.equal(await p.locator(".outline nav a").count(), 2);
  await p.locator(".outline summary").click();
  await p.locator(".outline a").last().click();
  assert.equal(
    await p.evaluate(
      () => viewer.current.markdown.article.getRootNode().activeElement.id,
    ),
    "review",
  );
  assert.equal(await p.locator("article sup a").count(), 2);
  await p.locator("article sup a").last().click();
  assert.equal(
    await p.evaluate(
      () => viewer.current.markdown.article.getRootNode().activeElement.id,
    ),
    "fn:1",
  );
  assert.equal(await p.locator(".footnotes li").count(), 1);
  assert.equal(await p.locator(".footnotes strong").innerText(), "Including");
  await p.locator(".footnotes a").last().click();
  assert.equal(
    await p.evaluate(
      () => viewer.current.markdown.article.getRootNode().activeElement.id,
    ),
    "ref:1:1",
  );
  assert.match(await p.locator("article").innerText(), /\[\^missing\]/);
  await p.locator("article details:not(.outline) summary").click();
  assert.equal(await p.locator("article kbd").innerText(), "Ctrl");
  assert.equal(await p.locator("article [onclick]").count(), 0);
  assert.equal(
    await p
      .getByText("guide", { exact: true })
      .evaluate((a) => new URL(a.href).pathname),
    "/manual.md",
  );
  const img = p.locator("article img[alt=cell]");
  await img.scrollIntoViewIfNeeded();
  assert.ok(
    await img.evaluate(async (el) => {
      await el.decode();
      return el.naturalWidth > 0;
    }),
  );
  assert.equal(await p.locator("article img").count(), 1);
  assert.deepEqual(remote, []);
  assert.equal(
    await p.locator(".syntax-keyword").first().innerText(),
    "SELECT",
  );
  assert.equal(await p.locator("pre code").textContent(), src);
  await p.getByRole("button", { name: "Copy code" }).click();
  assert.equal(await p.evaluate(() => window.copied), src);
  await p.emulateMedia({ colorScheme: "dark" });
  await p.evaluate(() =>
    draw("/docs/view.md", false, undefined, { theme: "auto", outline: false }),
  );
  await p.locator("article[data-hide-outline]").waitFor();
  assert.equal(await p.locator(".outline").isVisible(), false);
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(240, 246, 252)",
  );
  await p.emulateMedia({ colorScheme: "light" });
  assert.equal(
    await heading.evaluate((el) => getComputedStyle(el).color),
    "rgb(31, 35, 40)",
  );
  await p.evaluate(() =>
    draw("/docs/view.md", false, undefined, { allowRemoteImages: true }),
  );
  await p.locator("article img[alt=Offsite]").scrollIntoViewIfNeeded();
  await p.locator("article img[alt=Offsite]").evaluate((el) => el.decode());
  assert.equal(remote.length, 1);
  await p.evaluate((base64) => {
    const asset = new Blob(
      [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))],
      { type: "image/png" },
    );
    const original = URL.revokeObjectURL;
    window.revoked = [];
    URL.revokeObjectURL = (url) => {
      revoked.push(url);
      original.call(URL, url);
    };
    draw(
      new File(
        ["# Asset\n\n![local](./fig%201.png)\n\n[link](guide.md)"],
        "local.md",
      ),
      false,
      undefined,
      {
        assets: { "fig 1.png": asset },
        baseUrl: "https://docs.example.test/book/",
      },
    );
  }, png.toString("base64"));
  const asset = p.locator("article img[alt=local]");
  await asset.waitFor();
  const blob = await asset.evaluate(async (el) => {
    await el.decode();
    return el.src;
  });
  assert.match(blob, /^blob:/);
  assert.equal(
    await p.getByText("link", { exact: true }).getAttribute("href"),
    "https://docs.example.test/book/guide.md",
  );
  await p.evaluate(() => dispose());
  assert.ok(await p.evaluate((url) => revoked.includes(url), blob));
  assert.equal(await grid.count(), 0);
  assert.deepEqual(errors, []);
});

test("Pages demo loads from a project path and opens local files without uploads", async (t) => {
  const app = server("/DocMonocle/").listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => app.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: process.env.CHROMIUM_FLAGS?.split(" "),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const network = [];
  page.on("request", (req) => {
    if (/^https?:/.test(req.url()))
      network.push(req.method() + " " + new URL(req.url()).pathname);
  });
  await page.goto("http://127.0.0.1:" + app.address().port + "/DocMonocle/");
  await page.getByRole("tab", { name: "Orders" }).waitFor();
  assert.ok(network.includes("GET /DocMonocle/sample.xlsx"));
  await page.getByRole("tab", { name: "Summary" }).click();
  const sample = page.getByRole("combobox", { name: "Sample format" });
  await sample.selectOption({ label: "CSV" });
  await page.getByRole("tab", { name: "CSV" }).waitFor();
  await page.getByRole("grid").getByText("TX-1", { exact: true }).waitFor();
  const custom = page.getByLabel("Custom CSS");
  await custom.check();
  assert.equal(
    await page
      .locator(".report .csv-header")
      .first()
      .evaluate((el) => getComputedStyle(el).fill),
    "rgb(222, 214, 252)",
  );
  await page.locator('[data-filter="0"][data-column="2"]').click();
  await page.getByLabel("(Select All)").uncheck();
  await page.getByLabel("East", { exact: true }).check();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.getByText("TX-1", { exact: true }).waitFor({ state: "detached" });
  await custom.uncheck();
  await page.locator(".csv-body.report").waitFor({ state: "detached" });
  assert.equal(await page.getByText("TX-1", { exact: true }).count(), 0);
  await page.getByText("TX-2", { exact: true }).waitFor();
  await sample.selectOption({ label: "XLSB" });
  await page.getByRole("tab", { name: "Transactions 2" }).click();
  await page.getByRole("grid").getByText("TX-21", { exact: true }).waitFor();
  await sample.selectOption({ label: "MD" });
  await page.getByRole("heading", { name: "December order review" }).waitFor();
  assert.equal(await page.locator("article tbody tr").count(), 4);
  assert.equal(
    await page
      .locator(".markdown-alert-note .markdown-alert-title")
      .innerText(),
    "Note",
  );
  await custom.check();
  await page.locator("article.report").waitFor();
  await custom.uncheck();
  await page.locator("article.report").waitFor({ state: "detached" });
  assert.equal(
    await page
      .locator("article .table")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  assert.equal(await page.getByRole("grid").count(), 0);
  assert.ok(network.includes("GET /DocMonocle/sample.md"));
  const theme = page.getByLabel("Theme", { exact: true });
  await theme.selectOption("dark");
  await page.locator('[data-theme="dark"] article').waitFor();
  assert.equal(
    await page.locator("article").evaluate((el) => getComputedStyle(el).color),
    "rgb(240, 246, 252)",
  );
  await theme.selectOption("light");
  await page.getByText("View the original worksheet").click();
  const screenshot = page.locator("article img");
  await screenshot.scrollIntoViewIfNeeded();
  await screenshot.evaluate((el) => el.decode());
  assert.ok(network.includes("GET /DocMonocle/preview.png"));
  assert.equal(await page.locator(".footnotes li").count(), 1);
  assert.equal(
    network.filter((x) => x === "GET /DocMonocle/sample.md").length,
    1,
  );
  await sample.selectOption({ label: "XLSX" });
  await page.getByRole("tab", { name: "Orders", selected: true }).waitFor();
  assert.ok(network.includes("GET /DocMonocle/sample.xlsb"));
  assert.ok(network.includes("GET /DocMonocle/sample.csv"));
  const before = network.slice();
  await page.locator('input[type="file"]').setInputFiles({
    name: "local.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await readFile("playground/sample.xlsx"),
  });
  await page.getByRole("tab", { name: "Orders", selected: true }).waitFor();
  assert.equal(await page.locator(".name").innerText(), "local.xlsx");
  const long = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW";
  const parts = unzipSync(await readFile("playground/sample.xlsx"));
  const path = "xl/workbook.xml";
  parts[path] = strToU8(
    strFromU8(parts[path])
      .replace('name="Orders"', 'name="A"')
      .replace('name="Summary"', 'name="Monthly sales"')
      .replace('name="Formats"', 'name="' + long + '"'),
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: "tabs.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(zipSync(parts)),
  });
  await page.getByRole("tab", { name: "A", exact: true }).waitFor();
  const widths = await page
    .getByRole("tab")
    .evaluateAll((els) => els.map((el) => el.offsetWidth));
  assert.equal(widths[0], 72);
  assert.ok(widths[1] > 72 && widths[1] < 200);
  assert.equal(widths.at(-1), 200);
  const last = page.getByRole("tab", { name: long });
  await last.click();
  await page.getByRole("tab", { name: long, selected: true }).waitFor();
  assert.equal(await last.getAttribute("title"), long);
  assert.equal(await last.getAttribute("aria-selected"), "true");
  assert.ok(
    await last.evaluate((el) => {
      const b = el.getBoundingClientRect(),
        strip = el.parentElement.getBoundingClientRect(),
        style = getComputedStyle(el);
      return (
        el.scrollWidth > el.clientWidth &&
        style.textOverflow === "ellipsis" &&
        style.overflowX === "hidden" &&
        b.left >= strip.left - 1 &&
        b.right <= strip.right + 1
      );
    }),
  );
  await page.setViewportSize({ width: 1440, height: 800 });
  assert.equal(await last.evaluate((el) => el.offsetWidth), 200);
  const local = page.locator('input[type="file"]');
  await local.setInputFiles({
    name: "notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      '# Summary\n\n- [x] Done\n\n| A | B |\n|---|---|\n|1|2|\n\n[Good](https://example.com) [Unsafe](javascript:alert(1)) ![External](https://example.org/image.png)\n\n<img src="https://example.org/bad" onerror="alert(1)">',
    ),
  });
  await page.getByRole("heading", { name: "Summary" }).waitFor();
  assert.equal(await page.locator("article td").count(), 2);
  assert.equal(await page.locator("article a").count(), 1);
  assert.equal(await page.locator("article img").count(), 0);
  assert.equal(await page.locator("article input").isChecked(), true);
  await local.setInputFiles({
    name: "data.tsv",
    mimeType: "text/plain",
    buffer: Buffer.from("ID\tDescription\n0012\t=1+1"),
  });
  await page.getByRole("grid").getByText("0012", { exact: true }).waitFor();
  assert.equal(await page.locator("article").count(), 0);
  assert.equal(await page.locator("[data-filter]").count(), 0);
  await local.setInputFiles({
    name: "preface.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Report\nDecember\nID,Team\n001,East\n002,West"),
  });
  const csvGrid = page.getByRole("grid");
  await csvGrid.getByText("Report", { exact: true }).waitFor();
  await page.getByLabel("Header", { exact: true }).check();
  await page.getByLabel("Header row").fill("3");
  await csvGrid.locator(".csv-header[data-record='3']").first().waitFor();
  await page.locator('[data-filter="0"][data-column="2"]').click();
  await page.getByLabel("West", { exact: true }).uncheck();
  assert.equal(await page.getByLabel("Team", { exact: true }).count(), 0);
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await csvGrid
    .getByText("West", { exact: true })
    .waitFor({ state: "detached" });
  for (const text of ["Report", "December", "Team", "East"])
    await csvGrid.getByText(text, { exact: true }).waitFor();
  await local.setInputFiles({
    name: "alerts.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "## 测试\n\n## 测试\n\n" +
        ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]
          .map((name) => "> [!" + name + "]\n> **Body**")
          .join("\n\n") +
        "\n\n> Regular quote\n\n<style>article{display:none}</style>",
    ),
  });
  await page.locator("article h2#测试-1").waitFor();
  assert.equal(await page.locator(".markdown-alert strong").count(), 5);
  assert.equal(await page.locator("article style").count(), 0);
  assert.equal(
    await page.locator("blockquote:not(.markdown-alert)").count(),
    1,
  );
  await local.setInputFiles([
    {
      name: "chart.png",
      mimeType: "image/png",
      buffer: await readFile("docs/preview.png"),
    },
    {
      name: "chart.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("![Local chart](./chart.png)"),
    },
  ]);
  const chart = page.locator('article img[alt="Local chart"]');
  await chart.waitFor();
  await chart.evaluate((el) => el.decode());
  assert.match(await chart.getAttribute("src"), /^blob:/);
  assert.deepEqual(network, before);
});
