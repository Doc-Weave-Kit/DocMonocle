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
test("numeric freeform in a scaled group preserves gradient, shadow and transform", async (t) => {
  const p = await preview(t),
    { unzipSync, zipSync, strFromU8, strToU8 } = await import("fflate");
  const files = unzipSync(
    await (await import("node:fs/promises")).readFile("playground/sample.pptx"),
  );
  const path = "ppt/slides/slide1.xml",
    group = `<p:grpSp>
 <p:nvGrpSpPr><p:cNvPr id="65" name="Group"/></p:nvGrpSpPr>
 <p:grpSpPr><a:xfrm rot="600000"><a:off x="952500" y="952500"/><a:ext cx="1905000" cy="952500"/><a:chOff x="0" y="0"/><a:chExt cx="952500" cy="952500"/></a:xfrm></p:grpSpPr>
 <p:sp><p:nvSpPr><p:cNvPr id="66" name="Freeform"/></p:nvSpPr>
 <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="952500"/></a:xfrm>
 <a:custGeom><a:pathLst><a:path w="100" h="100"><a:moveTo><a:pt x="5" y="5"/></a:moveTo><a:lnTo><a:pt x="95" y="5"/></a:lnTo><a:quadBezTo><a:pt x="90" y="90"/><a:pt x="5" y="95"/></a:quadBezTo><a:close/></a:path></a:pathLst></a:custGeom>
 <a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="FF1111"/></a:gs><a:gs pos="100000"><a:srgbClr val="FFCC33"/></a:gs></a:gsLst><a:lin ang="5400000"/></a:gradFill>
 <a:effectLst><a:outerShdw dist="19050" blurRad="30000"><a:srgbClr val="000000"/></a:outerShdw></a:effectLst></p:spPr></p:sp></p:grpSp>`;
  files[path] = strToU8(
    strFromU8(files[path]).replace("</p:spTree>", group + "</p:spTree>"),
  );
  await p.route("**/geometry.pptx", (r) =>
    r.fulfill({ body: Buffer.from(zipSync(files)) }),
  );
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, {
      plugins: [lib.pptx({ showThumbnails: false })],
    });
    await viewer.open("/geometry.pptx");
  });
  const shape = p.locator('[data-object="Freeform"]');
  assert.match(await shape.locator("path").getAttribute("d"), /Q90 90 5 95/);
  const [paint, filter, scale] = await shape.evaluate((e) => [
    e.firstChild.style.backgroundImage,
    e.firstChild.style.filter,
    e.parentElement.style.transform,
  ]);
  assert.match(paint, /gradient/);
  assert.match(filter, /drop-shadow/);
  assert.match(scale, /scale\(2, 1\)/);
});
