// node tests/report-benchmark.mjs transactions.xlsx
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";
import { once } from "node:events";
import { server } from "../playground/serve.mjs";
import assert from "node:assert/strict";
const [, , file, mode] = process.argv;
if (mode) {
  const result = await build({
    entryPoints: ["packages/excel/src/parser.ts"],
    bundle: true,
    write: false,
    format: "esm",
  });
  const { openWorkbook } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].contents).toString("base64")
  );
  const bytes = Uint8Array.from(await readFile(file)).buffer;
  const t = performance.now();
  const book = openWorkbook(bytes, {
    mode: "full",
    lazySheets: mode === "lazy",
  }).read();
  const ms = Math.round(performance.now() - t);
  const rows = book.sheets.reduce((n, s) => n + s.rows.size, 0);
  assert.equal(rows, mode === "lazy" ? 40001 : 120003);
  console.log({
    mode,
    rows,
    ms,
    peakRSSMiB: Math.round(process.resourceUsage().maxRSS / 1024),
  });
} else {
  for (const m of ["lazy", "eager"])
    assert.equal(
      spawnSync(process.execPath, [process.argv[1], file, m], {
        stdio: "inherit",
      }).status,
      0,
    );
  const app = server().listen(0, "127.0.0.1");
  await once(app, "listening");
  let b;
  try {
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: process.env.CHROMIUM_FLAGS?.split(" "),
    });
    const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const grid = page.getByRole("grid");
    await page.goto("http://127.0.0.1:" + app.address().port);
    await grid.waitFor();
    const start = performance.now();
    await page.locator("input[type=file]").setInputFiles(file);
    await page
      .getByRole("tab", { name: "Transactions", exact: true })
      .waitFor();
    const readyMs = Math.round(performance.now() - start);
    await grid.locator('[data-filter="0"][data-column="1"]').click();
    const t = performance.now();
    await page.getByLabel("TX-1", { exact: true }).waitFor();
    const menuMs = Math.round(performance.now() - t);
    const boxes = await page.getByRole("checkbox").count();
    assert.ok(boxes <= 13);
    await page.getByLabel("(Select All)").uncheck();
    await page.getByLabel("TX-1", { exact: true }).check();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await grid.locator('[data-row="3"]').waitFor({ state: "detached" });
    assert.ok((await grid.textContent()).includes("TX-1"));
    const open = async (name) => {
      const t = performance.now();
      await page.getByRole("tab", { name, exact: true }).click();
      await page
        .getByRole("tab", { name, exact: true, selected: true })
        .waitFor();
      return Math.round(performance.now() - t);
    };
    const nextMs = await open("Transactions 2");
    await grid.getByText("TX-40001", { exact: true }).first().waitFor();
    async function scroll() {
      return grid.evaluate(async (el) => {
        const times = [];
        let prev = performance.now(),
          nodes = 0;
        for (let i = 0; i < 61; i++) {
          el.scrollTop = (el.scrollHeight * i) / 62;
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          if (i) times.push(now - prev);
          prev = now;
          nodes = Math.max(nodes, el.querySelectorAll("*").length);
        }
        times.sort((a, b) => a - b);
        return {
          median: Math.round(times[29]),
          p95: Math.round(times[56]),
          nodes,
        };
      });
    }
    const frames = await scroll();
    const backMs = await open("Transactions");
    assert.equal(await grid.locator('[data-row="3"]').count(), 0);
    console.log({ readyMs, menuMs, boxes, nextMs, backMs, frames });
    if (process.env.DRAWINGS) {
      await page
        .locator("input[type=file]")
        .setInputFiles(process.env.DRAWINGS);
      await page.getByRole("tab", { name: "Drawings" }).waitFor();
      await grid.locator("image").first().waitFor();
      await grid.locator("[data-shape]").first().waitFor();
      console.log({ drawings: await scroll() });
    }
  } finally {
    await b?.close();
    app.close();
  }
}
