// Run after npm run build. The parent creates the fixture outside measured processes.
import { build } from "esbuild";
import { chromium } from "playwright";
import { server } from "../playground/serve.mjs";
import { zipSync, strToU8 } from "fflate";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const [, , mode, file, parser] = process.argv;
if (file) {
  const { parse } = await import(pathToFileURL(parser));
  const bytes = Uint8Array.from(await readFile(file)).buffer;
  const before = process.memoryUsage().heapUsed;
  const start = performance.now();
  const s = parse(bytes, { mode }).sheets[0];
  console.log({
    mode,
    rows: s.rows.size,
    ms: Math.round(performance.now() - start),
    peakRSSMiB: Math.round(process.resourceUsage().maxRSS / 1024),
    heapDeltaMiB: Math.round(
      (process.memoryUsage().heapUsed - before) / 1048576,
    ),
  });
  assert.equal(s.rows.size, mode === "preview" ? 10000 : 100000);
} else {
  const dir = await mkdtemp(join(tmpdir(), "docmonocle-"));
  const fixture = join(dir, "large.xlsx"),
    entry = join(dir, "parser.mjs");
  const app = server().listen(0, "127.0.0.1");
  await once(app, "listening");
  let browser;
  try {
    const rows = Array.from(
      { length: 100000 },
      (_, i) =>
        '<row r="' +
        (i + 1) +
        '"><c><v>' +
        i +
        "</v></c><c><v>" +
        (i % 37) +
        "</v></c><c><v>" +
        i * 3 +
        "</v></c></row>",
    ).join("");
    const payload = zipSync(
      {
        "xl/workbook.xml": strToU8(
          '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Bench" r:id="r1"/></sheets></workbook>',
        ),
        "xl/_rels/workbook.xml.rels": strToU8(
          '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml" Type="worksheet"/></Relationships>',
        ),
        "xl/worksheets/sheet1.xml": strToU8(
          "<worksheet><sheetData>" + rows + "</sheetData></worksheet>",
        ),
      },
      { level: 1 },
    );
    await writeFile(fixture, payload);
    await build({
      entryPoints: ["packages/excel/src/parser.ts"],
      bundle: true,
      format: "esm",
      outfile: entry,
    });
    for (const name of ["preview", "full"])
      assert.equal(
        spawnSync(process.execPath, [process.argv[1], name, fixture, entry], {
          stdio: "inherit",
        }).status,
        0,
      );
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: process.env.CHROMIUM_FLAGS?.split(" "),
    });
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    await page.route("**/sample.xlsx", (route) =>
      route.fulfill({ body: Buffer.from(payload) }),
    );
    const t = performance.now();
    await page.goto("http://127.0.0.1:" + app.address().port);
    const grid = page.getByRole("grid");
    await grid.waitFor({ timeout: 90000 });
    const readyMs = Math.round(performance.now() - t);
    const startNodes = await grid.locator("*").count();
    await grid.evaluate((el) => (el.scrollTop = el.scrollHeight - 1450));
    await grid.locator('[data-row="100000"]').waitFor();
    const endNodes = await grid.locator("*").count();
    console.log({ readyMs, startNodes, endNodes });
    assert.ok(Math.max(startNodes, endNodes) < 2000);
  } finally {
    await browser?.close();
    app.close();
    await rm(dir, { recursive: true, force: true });
  }
}
