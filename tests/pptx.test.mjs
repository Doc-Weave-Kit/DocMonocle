import { preview } from "./preview.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
test("PowerPoint saved geometry, layout, slide links, cached chart, table and hidden slide", async (t) => {
  const p = await preview(t);
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, { plugins: [lib.pptx()] });
    window.doc = await viewer.open("/sample.pptx");
  });
  const stage = p.locator(".pptx-view [aria-label='Slide preview']");
  await stage.getByText("Quarterly review").waitFor();
  assert.ok(!(await stage.innerText()).includes("•"));
  assert.equal(await p.evaluate(() => doc.slideCount), 3);
  await stage.getByText("Regional summary", { exact: false }).click();
  await stage.getByText("Regional summary", { exact: true }).waitFor();
  assert.equal(await stage.locator("table td").count(), 10);
  assert.equal(
    await stage.locator("[data-chart]").count(),
    1,
    await stage.innerText(),
  );
  assert.equal(
    await p.locator(".pptx-view [aria-current=true] [data-chart]").count(),
    1,
  );
  await stage.press("ArrowRight");
  await stage.getByText("Workbook detail").waitFor();
  await stage.locator("img").evaluate((img) => img.decode());
  await p.evaluate(() => {
    doc.setPptxOptions({ showHiddenSlides: true, showThumbnails: false });
    doc.goToSlide(4);
  });
  await stage.getByText("Hidden appendix").waitFor();
  assert.equal(await p.evaluate(() => doc.slideCount), 4);
});
test("Unsupported chart types display a notice at the chart frame", async (t) => {
  const p = await preview(t),
    { unzipSync, zipSync, strFromU8, strToU8 } = await import("fflate");
  const files = unzipSync(
    await (await import("node:fs/promises")).readFile("playground/sample.pptx"),
  );
  const path = "ppt/charts/chart1.xml";
  files[path] = strToU8(
    strFromU8(files[path]).replaceAll("barChart", "radarChart"),
  );
  await p.route("**/unsupported.pptx", (r) =>
    r.fulfill({ body: Buffer.from(zipSync(files)) }),
  );
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, {
      plugins: [lib.pptx({ initialSlide: 2 })],
    });
    await viewer.open("/unsupported.pptx");
  });
  await p
    .locator(".pptx-view [aria-label='Slide preview']")
    .getByText(/open it in PowerPoint/)
    .waitFor();
});
