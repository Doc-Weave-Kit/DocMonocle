import { preview } from "./preview.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
test("Word pagination, numbering, embedded pictures, bookmarks and merged cells", async (t) => {
  const p = await preview(t);
  await p.evaluate(async () => {
    window.viewer = lib.createViewer(host, { plugins: [lib.docx()] });
    window.doc = await viewer.open("/sample.docx");
  });
  const view = p.locator(".docx-view");
  assert.equal(await p.evaluate(() => doc.pageCount), 2);
  assert.deepEqual(
    await view.locator("footer [data-field]").allTextContents(),
    ["1", "2"],
  );
  assert.equal(await view.locator('td[rowspan="6"]').count(), 2);
  assert.ok(await view.locator("img").evaluate((e) => e.naturalWidth > 0));
  assert.match(await view.innerText(), /2\s+The station|2\.\s+The station/);
  await view.locator("a").click();
  assert.ok(await view.evaluate((e) => e.scrollTop > 0));
  await p.evaluate(() =>
    doc.setDocxOptions({ layout: "continuous", showHeaderFooter: false }),
  );
  assert.equal(await view.locator("article").count(), 1);
  assert.equal(await view.locator("header p").count(), 0);
  await p.evaluate(() => viewer.destroy());
  assert.equal(await view.count(), 0);
});
test("Word automatic breaks preserve long runs and repeat headers without duplicating data", async (t) => {
  const p = await preview(t);
  const text = "测试 morning 🌤 ".repeat(320);
  const para = (x) => "<p><r><t>" + x + "</t></r></p>";
  const row = (x, head = "") => "<tr>" + head + "<tc>" + para(x) + "</tc></tr>";
  const xml =
    "<document><body>" +
    para(text) +
    "<tbl>" +
    row("Heading", "<trPr><tblHeader/></trPr>") +
    Array.from({ length: 45 }, (_, i) => row("Row " + i)).join("") +
    '</tbl><sectPr><pgSz w="6000" h="5400"/><pgMar top="540" left="540" right="540" bottom="540"/></sectPr></body></document>';
  const bytes = zipSync({ "word/document.xml": strToU8(xml) });
  await p.evaluate(
    async (b) => {
      window.viewer = lib.createViewer(host, { plugins: [lib.docx()] });
      window.doc = await viewer.open(new Uint8Array(b), "docx");
    },
    [...bytes],
  );
  const view = p.locator(".docx-view");
  assert.equal(
    (await view.locator("section > p").allTextContents()).join(""),
    text,
  );
  const rows = await view.locator("td").allTextContents();
  assert.ok(rows.filter((x) => x === "Heading").length > 1);
  assert.deepEqual(
    rows.filter((x) => x !== "Heading"),
    Array.from({ length: 45 }, (_, i) => "Row " + i),
  );
});
test("Word sections, notes, cached fields, unsafe links and unsupported objects", async (t) => {
  const p = await preview(t);
  const bytes = zipSync({
    "word/document.xml":
      strToU8(`<document><body><p><pPr><sectPr><cols num="2"/></sectPr></pPr><r><t>Left</t><br type="column"/><t>Right</t></r></p>
 <p><hyperlink r:id="bad"><r><t>Blocked</t></r></hyperlink><fldSimple instr="DATE"><r><t>Saved date</t></r></fldSimple><r><footnoteReference id="1"/><drawing><anchor><txbxContent><p><r><t>Callout</t></r></p></txbxContent></anchor></drawing><object/></r></p><sectPr/></body></document>`),
    "word/_rels/document.xml.rels": strToU8(
      '<Relationships><Relationship Type="hyperlink" Target="javascript:alert(1)" TargetMode="External" Id="bad"/><Relationship Type="footnotes" Target="footnotes.xml" Id="notes"/></Relationships>',
    ),
    "word/footnotes.xml": strToU8(
      '<footnotes><footnote id="1"><p><r><t>Note text</t></r></p></footnote></footnotes>',
    ),
  });
  await p.evaluate(
    async (b) => {
      window.viewer = lib.createViewer(host, { plugins: [lib.docx()] });
      await viewer.open(
        new Blob([new Uint8Array(b)], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
      );
    },
    [...bytes],
  );
  const view = p.locator(".docx-view");
  assert.deepEqual(
    await view.locator("article:first-child section").allTextContents(),
    ["Left", "Right"],
  );
  assert.equal(await view.locator("a").count(), 1);
  const content = await view.innerText();
  for (const s of [
    "Note text",
    "Callout",
    "Saved date",
    "Blocked",
    "unavailable",
  ])
    assert.ok(content.includes(s), content);
  assert.match(
    await p.evaluate(async () => {
      try {
        await viewer.open(new ArrayBuffer(4), "docx");
      } catch (e) {
        return e.message;
      }
    }),
    /Word/,
  );
});
