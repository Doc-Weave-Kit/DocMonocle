import { preview } from "./preview.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
test("text streaming, literal text, BOM, logical numbering and virtual scroll", async (t) => {
  const p = await preview(t);
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, {
      plugins: [lib.text({ lineNumbers: true })],
    });
    window.doc = await viewer.open(
      new File(
        ["<b>字</b>\t  \r\n\r", "X\n", "abc\n".repeat(120000), "end"],
        "a.log",
      ),
    );
  });
  await p.waitForFunction(() => doc.progress.state === "complete");
  const rows = p.locator(".source-line"),
    nums = p.locator(".line-number");
  await rows.first().waitFor();
  assert.deepEqual((await rows.allTextContents()).slice(0, 3), [
    "<b>字</b>\t  ",
    "",
    "X",
  ]);
  assert.ok((await rows.count()) < 100);
  assert.equal(await nums.nth(2).textContent(), "3");
  await p.evaluate(() =>
    doc.setTextOptions({
      padding: 0,
      wrap: false,
      tabSize: 8,
      lineNumbers: { startFrom: 999, separator: { gap: 0 } },
    }),
  );
  assert.equal(await nums.nth(1).textContent(), "1000");
  await p
    .getByLabel("Text preview")
    .evaluate((e) => (e.scrollTop = e.scrollHeight));
  await p.getByText("end", { exact: true }).waitFor();
  await p.evaluate(() => doc.setTextOptions({ lineNumbers: false }));
  assert.equal(await nums.count(), 0);
  await p.evaluate(async () => {
    window.doc = await viewer.open(
      new Uint8Array([255, 254, 65, 0, 10, 0, 66, 0]),
      "text",
    );
  });
  await rows.nth(1).waitFor();
  assert.deepEqual(await rows.allTextContents(), ["A", "B"]);
  await p.evaluate(async () => {
    window.doc = await viewer.open(new Blob([]), "txt");
  });
  await p.waitForFunction(() => doc.progress.state === "complete");
  assert.equal(await rows.count(), 0);
});
test("stream before EOF, cancellation, chunk boundaries and clean replacement", async (t) => {
  const p = await preview(t);
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Content-Type": "text/plain;charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    });
    res.write(req.url === "/slow.txt" ? "early\n".repeat(1000) : "early\r");
    if (req.url === "/split.txt") {
      const bytes = Buffer.from("\n字\nlast");
      res.write(bytes.subarray(0, 2));
      setTimeout(() => res.end(bytes.subarray(2)), 100);
    }
  }).listen(0, "127.0.0.1");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const root = "http://127.0.0.1:" + server.address().port;
  await p.evaluate(async (root) => {
    window.viewer = lib.createViewer(host, { plugins: [lib.text()] });
    window.doc = await viewer.open(root + "/slow.txt");
  }, root);
  await p.locator(".source-line").first().waitFor();
  assert.equal(
    await p.evaluate(() => {
      doc.cancel();
      return doc.progress.state;
    }),
    "cancelled",
  );
  await p.evaluate(
    async (root) => (window.doc = await viewer.open(root + "/split.txt")),
    root,
  );
  await p.locator(".source-line").nth(2).waitFor();
  assert.deepEqual(await p.locator(".source-line").allTextContents(), [
    "early",
    "字",
    "last",
  ]);
});
test("range verification restores evicted text, styles retain the body and fixed gutter", async (t) => {
  const p = await preview(t);
  const { createServer } = await import("node:http");
  const row = "range\t" + "x".repeat(121) + "\n",
    source = Buffer.from(row.repeat(140000) + "final");
  const requests = [];
  const server = createServer((req, res) => {
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "ETag, Content-Range, Accept-Ranges",
      "Accept-Ranges": "bytes",
      ETag: '"stable"',
      "Access-Control-Allow-Headers": "Range, If-Range",
    };
    if (req.method === "OPTIONS") return res.writeHead(204, headers).end();
    const range = /bytes=(\d+)-(\d+)/.exec(req.headers.range || "");
    if (!range)
      return res
        .writeHead(200, { ...headers, "Content-Length": source.length })
        .end(source);
    const a = +range[1],
      b = +range[2];
    requests.push(a);
    res
      .writeHead(206, {
        ...headers,
        "Content-Range": "bytes " + a + "-" + b + "/" + source.length,
      })
      .end(source.subarray(a, b + 1));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await p.evaluate(
    async (url) => {
      window.viewer = lib.createViewer(host, { plugins: [lib.text()] });
      window.doc = await viewer.open(url);
    },
    "http://127.0.0.1:" + server.address().port + "/sample.log",
  );
  await p.waitForFunction(() => doc.progress.state !== "loading", null, {
    timeout: 40000,
  });
  assert.equal(await p.evaluate(() => doc.progress.state), "complete");
  const pane = p.getByLabel("Text preview");
  await pane.evaluate((e) => (e.scrollTop = e.scrollHeight));
  await p.getByText("final", { exact: true }).waitFor();
  await pane.evaluate((e) => (e.scrollTop = e.scrollHeight / 2));
  await p
    .locator(".source-line")
    .filter({ hasText: "range" })
    .first()
    .waitFor();
  await p.waitForFunction(
    () => !host.firstChild.shadowRoot.textContent.includes("final"),
  );
  assert.ok(requests.some((x) => x > 0));
  const output = await p.evaluate(() => {
    const s = host.firstChild.shadowRoot,
      opts = {
        padding: { top: 0, left: 3 },
        wrap: false,
        fontSize: 22,
        lineNumbers: { startFrom: 999, width: 68, separator: { gap: 7 } },
      };
    doc.setTextOptions(opts);
    const before = s.querySelector(".source-line");
    doc.setTextOptions({
      ...opts,
      color: "red",
      backgroundColor: "transparent",
    });
    return [
      before === s.querySelector(".source-line"),
      getComputedStyle(before).marginLeft,
      getComputedStyle(before).color,
      s.querySelector(".gutter").offsetHeight,
      s.querySelector(".text-view").clientHeight,
    ];
  });
  assert.deepEqual(output.slice(0, 3), [true, "78px", "rgb(255, 0, 0)"]);
  assert.equal(output[3], output[4]);
});
test("large multibyte line, split CRLF, wrapping, gutter suppression and decoding error", async (t) => {
  const p = await preview(t);
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, {
      plugins: [lib.text({ lineNumbers: true, wrap: false })],
    });
    window.doc = await viewer.open(
      new Blob(["a".repeat(65534) + "字\t", "b".repeat(65531), "\r\n", "last"]),
      "txt",
    );
  });
  await p.getByText("last", { exact: true }).waitFor();
  const mounted = await p.locator(".source-line").allTextContents();
  assert.equal(
    mounted.join(""),
    "a".repeat(65534) + "字\t" + "b".repeat(65531) + "last",
  );
  assert.deepEqual(await p.locator(".line-number").allTextContents(), [
    "1",
    "2",
  ]);
  await p.evaluate(async () => {
    window.doc = await viewer.open(new Uint8Array([65, 0xc3]), "txt");
  });
  await p.waitForFunction(() => doc.progress.state === "error");
  assert.ok(await p.evaluate(() => doc.progress.error));
});
