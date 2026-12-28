import { preview } from "./preview.mjs";
import { open, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { test } from "node:test";
import assert from "node:assert/strict";
test("large local text", async (t) => {
  const p = await preview(t),
    dir = await mkdtemp(tmpdir() + "/docmonocle-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const size of [100, 1024]) {
    const path = dir + "/sample.log",
      f = await open(path, "w");
    const chunk = Buffer.from(("x".repeat(127) + "\n").repeat(8192));
    for (let i = 0; i < size; i++) await f.write(chunk);
    await f.close();
    await p.evaluate(() => {
      window.viewer?.destroy();
      window.viewer = lib.createViewer(host, {
        plugins: [lib.text({ lineNumbers: true })],
      });
      const file = document.createElement("input");
      file.type = "file";
      file.id = "bench";
      host.replaceChildren(file);
    });
    await p.locator("#bench").setInputFiles(path);
    await p.evaluate(async () => {
      window.start = performance.now();
      window.doc = await viewer.open(document.querySelector("#bench").files[0]);
    });
    await p.locator(".source-line").first().waitFor();
    const first = await p.evaluate(() => performance.now() - start);
    await p.waitForFunction(() => doc.progress.state !== "loading", null, {
      timeout: 180000,
    });
    const result = await p.evaluate(() => ({
      ...doc.progress,
      ms: performance.now() - start,
    }));
    console.log({
      size,
      first,
      ...result,
      dom: await p.locator(".source-line").count(),
    });
    assert.equal(result.lines, size * 8192);
    await p
      .getByLabel("Text preview")
      .evaluate((e) => (e.scrollTop = e.scrollHeight));
    await p
      .getByText(String(size * 8192), { exact: true })
      .first()
      .waitFor({ timeout: 3000 })
      .catch(async () =>
        assert.ok(
          (await p.locator(".line-number").allTextContents()).includes(
            String(size * 8192),
          ),
        ),
      );
  }
});
