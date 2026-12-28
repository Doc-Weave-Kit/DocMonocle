import { test } from "node:test";
import assert from "node:assert/strict";
import { preview } from "./preview.mjs";
import { samplePdf } from "./pdf-fixture.mjs";
test("native PDF signature dispatch, capability limits and URL disposal", async (t) => {
  const p = await preview(t),
    requests = [];
  p.on("request", (r) => requests.push(r.url()));
  const result = await p.evaluate(async (text) => {
    const viewer = lib.createViewer(host, {
      plugins: [
        {
          types: ["other"],
          load() {
            throw Error("wrong plugin");
          },
        },
        lib.pdf({ showToolbar: false, initialPage: 2 }),
      ],
    });
    const view = await viewer.open(new Blob([text]));
    const root = host.firstChild.shadowRoot,
      link = root.querySelector("a").href;
    view.setPdfOptions({ padding: 0, showBorder: false, showBookmarks: true });
    const { engine, warnings, effective } = view.state;
    viewer.destroy();
    return {
      engine,
      warnings,
      effective,
      revoked: await fetch(link).then(
        () => false,
        () => true,
      ),
    };
  }, samplePdf());
  assert.equal(result.engine, "native");
  assert.equal(result.revoked, true);
  assert.equal(result.effective.padding.left, 0);
  assert.ok(result.warnings.length);
  assert.ok(!requests.some((r) => r.includes("pdfjs")));
});
test("PDF.js local modules, canvas, layers, bookmarks, rotation, search and attachments", async (t) => {
  const p = await preview(t),
    requests = [];
  p.on("request", (r) => requests.push(r.url()));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  const engine = await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, {
      plugins: [
        lib.pdf({
          engine: "auto",
          showThumbnails: true,
          showBookmarks: true,
          showAttachments: true,
          previewAttachments: true,
        }),
        lib.text(),
      ],
    });
    window.doc = await viewer.open("/sample.pdf");
    return doc.state.engine;
  });
  assert.equal(engine, "pdfjs");
  const pages = p.locator(".pdf-page"),
    first = pages.first();
  await first.locator(".textLayer span").first().waitFor();
  assert.ok((await first.innerText()).includes("Quarterly review"));
  assert.equal(await pages.count(), 2);
  await p.getByLabel("Thumbnail 1").locator("canvas").waitFor();
  await first.locator(".annotations a").click();
  await p.waitForFunction(() => doc.state.page === 2);
  await p.getByRole("button", { name: "Bookmarks" }).click();
  await p.getByRole("button", { name: "Regional summary" }).click();
  assert.equal(await p.evaluate(() => doc.search("Quarterly")), 1);
  await p.getByRole("button", { name: "Rotate" }).click();
  await first.locator("canvas").waitFor();
  assert.ok(await first.evaluate((n) => n.clientWidth > n.clientHeight));
  await p.getByRole("button", { name: "Attachments" }).click();
  await p.getByRole("button", { name: "Preview", exact: true }).click();
  await p.locator("dialog .source-line").first().waitFor();
  assert.match(
    await p.locator("dialog .source-line").first().textContent(),
    /Illustrative/,
  );
  await p.getByRole("button", { name: "Close", exact: true }).click();
  assert.equal(requests.filter((x) => x.endsWith("/pdf.min.mjs")).length, 1);
  assert.ok(requests.some((x) => x.endsWith("/pdf.worker.min.mjs")));
  assert.ok(
    !requests.some(
      (x) => /^https?:/.test(x) && !x.startsWith("http://127.0.0.1"),
    ),
  );
  await p.evaluate(() => viewer.destroy());
  assert.equal(await pages.count(), 0);
});
test("PDF rejects invalid input, limits attachment bytes and page count, updates in place", async (t) => {
  const p = await preview(t);
  const result = await p.evaluate(async (text) => {
    const bad = lib.createViewer(host, {
      plugins: [lib.pdf({ engine: "pdfjs", maxPages: 1 })],
    });
    const invalid = await bad
      .open(new Blob(["bad"]), "pdf")
      .catch((e) => e.message);
    const limit = await bad
      .open(new Blob([text]), "pdf")
      .catch((e) => e.message);
    bad.destroy();
    window.viewer = lib.createViewer(host, {
      plugins: [
        lib.pdf({
          engine: "pdfjs",
          showAttachments: true,
          initialPanel: "attachments",
          maxAttachmentBytes: 2,
        }),
      ],
    });
    window.doc = await viewer.open("/sample.pdf");
    return [invalid, limit];
  }, samplePdf());
  assert.match(result[0], /Invalid PDF/);
  assert.match(result[1], /page limit/);
  await p.locator("aside").getByText("Download", { exact: true }).click();
  await p.getByText(/byte limit/).waitFor();
  const effective = await p.evaluate(() => {
    doc.setPdfOptions({
      padding: 0,
      showBorder: false,
      showPageBorder: false,
      showToolbar: false,
      showSidebar: false,
    });
    return doc.state.effective;
  });
  assert.equal(effective.padding, 0);
  assert.equal(effective.showToolbar, false);
  assert.equal(await p.locator("aside").isVisible(), false);
  await p.evaluate(() => {
    doc.cancel();
    doc.goToPage(1);
  });
  await p.locator(".pdf-page canvas").first().waitFor();
});
