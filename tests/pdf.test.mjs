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
