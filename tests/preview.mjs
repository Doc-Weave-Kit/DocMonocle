import { chromium, firefox, webkit } from "playwright";
import { server } from "../playground/serve.mjs";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
export async function preview(t) {
  const app = server().listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => app.close());
  const browser = await (
    { chromium, firefox, webkit }[process.env.PREVIEW_BROWSER] || chromium
  ).launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: process.env.CHROMIUM_FLAGS?.split(" "),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => console.error(e));
  await page.route("**/lib/*.js", async (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: await readFile("dist/" + r.request().url().split("/").pop()),
    }),
  );
  await page.route("**/preview-test", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body></body></html>",
    }),
  );
  await page.goto("http://127.0.0.1:" + app.address().port + "/preview-test");
  await page.evaluate(async () => {
    window.lib = await import("/lib/core.js");
    window.host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:10px;background:white";
    document.body.append(host);
  });
  return page;
}
