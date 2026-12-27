// Local diagnostic captures. Input files and screenshots stay in the supplied folder.
import { chromium } from "playwright";
import { server } from "../playground/serve.mjs";
import { once } from "node:events";
import { join } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const dir = process.argv[2];
const app = server().listen(0, "127.0.0.1");
await once(app, "listening");
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: process.env.CHROMIUM_FLAGS?.split(" "),
  });
  const metrics = {};
  const page = await browser.newPage({
    viewport: { width: 1200, height: 810 },
    deviceScaleFactor: 1,
  });
  for (const name of ["merge1", "panes", "wrap", "chart_column"]) {
    await page.route("**/sample.xlsx", async (route) =>
      route.fulfill({ body: await readFile(join(dir, name + ".xlsx")) }),
    );
    await page.goto("http://127.0.0.1:" + app.address().port);
    const grid = page.getByRole("grid");
    await grid.waitFor();
    if (name === "panes") {
      await grid.evaluate((el) => {
        el.scrollTop = 440;
        el.scrollLeft = 117;
      });
      await grid.locator('[data-row="24"]').waitFor();
      assert.equal(await grid.locator('[data-row="1"]').count(), 1);
    }
    const target =
      name === "chart_column" ? grid.locator("[data-chart]").first() : grid;
    await target.screenshot({ path: join(dir, name + "-browser.png") });
    const m = (metrics[name] = await target.evaluate((el) => {
      const size = (selector, attr) =>
        [...el.querySelectorAll(selector)].map((n) =>
          Number(n.getAttribute(attr)),
        );
      return {
        columns: size("[data-col] rect", "width").slice(0, 6),
        rows: size("[data-row] rect", "height").slice(0, 8),
        bars: size("rect[data-value]", "height"),
        labels: [...el.querySelectorAll("text")]
          .map((n) => n.textContent)
          .slice(0, 30),
      };
    }));
    if (name === "wrap") {
      assert.ok(m.rows[0] > m.rows[1]);
      assert.equal(m.rows[6], 24);
      assert.equal(await grid.getByText("Keep", { exact: true }).count(), 1);
    }
    if (name === "chart_column") {
      assert.equal(m.bars.length, 12);
      for (let tick = 0; tick <= 80; tick += 10)
        assert.ok(m.labels.includes(String(tick)));
    }
    await page.unrouteAll();
  }
  await writeFile(join(dir, "browser.json"), JSON.stringify(metrics, null, 2));
} finally {
  await browser?.close();
  app.close();
}
