import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["packages/markdown/src/parse.ts"],
  bundle: true,
  format: "esm",
  write: false,
});
const { parseMarkdown } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
test("Footnotes preserve inline formatting, escaped markers and code", () => {
  const input =
    "See [^x] and [^x]. \\[^escaped] " +
    String.fromCharCode(96) +
    "[^literal]" +
    String.fromCharCode(96) +
    "\n\n[^x]: A **note**\n    continued\n\n~~~txt\n[^fake]: ignored\n~~~";
  const { tokens, notes } = parseMarkdown(input);
  assert.equal(notes.size, 1);
  assert.equal(notes.get("x")[1].type, "strong");
  assert.match(notes.get("x").at(-1).text, /continued/);
  assert.equal(tokens[0].tokens.filter((t) => t.type === "noteRef").length, 2);
  assert.equal(tokens.at(-1).text, "[^fake]: ignored");
});
test("Bounded highlighting marks source ranges, unknown languages stay literal", () => {
  for (const [lang, source] of [
    ["sql", "SELECT 1, 'test' -- note"],
    ["java", "public int f() { return 1; }"],
    ["python", "def fn(): # test"],
    ["ts", "const name = 3;"],
  ]) {
    const code = parseMarkdown("~~~" + lang + "\n" + source + "\n~~~")
      .tokens[0];
    assert.equal(code.text, source);
    assert.equal(code.ranges[0][2], "keyword");
    assert.ok(
      code.ranges.every(
        ([start, end], i, a) =>
          start >= (a[i - 1]?.[1] ?? 0) && end > start && end <= source.length,
      ),
    );
  }
  for (const [lang, source] of [
    ["mermaid", "graph TD"],
    ["other", "SELECT 1"],
    ["js", "let x=1;".repeat(3000)],
  ]) {
    const code = parseMarkdown("~~~" + lang + "\n" + source + "\n~~~")
      .tokens[0];
    assert.equal(code.ranges, undefined);
    assert.equal(code.text, source);
  }
});
test("HTML tokens retain safe structure and drop active attributes", () => {
  const { tokens } = parseMarkdown(
    '<details open onclick="bad()"><summary style="display:none">Read</summary><script>alert(1)</script></details>',
  );
  const elements = tokens[0].parts.filter((part) => part.name && !part.close);
  assert.deepEqual(elements, [
    { name: "details", close: false, attrs: { open: "" } },
    { name: "summary", close: false, attrs: {} },
  ]);
});
