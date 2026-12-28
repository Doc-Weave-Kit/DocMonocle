import { build } from "esbuild";
import { zipSync } from "fflate";
import { cp, mkdir, copyFile, rm, writeFile, readFile } from "node:fs/promises";
const base = { bundle: true, target: "es2022", legalComments: "inline" };
const textCode = (
  await build({
    ...base,
    entryPoints: ["packages/text/src/worker.ts"],
    write: false,
    minify: true,
  })
).outputFiles[0].text;
await writeFile("dist/text-worker.js", textCode);
const docxCode = (
  await build({
    ...base,
    entryPoints: ["packages/docx/src/worker.ts"],
    write: false,
    minify: true,
  })
).outputFiles[0].text;
await writeFile("dist/docx-worker.js", docxCode);
const pptxCode = (
  await build({
    ...base,
    entryPoints: ["packages/pptx/src/worker.ts"],
    write: false,
    minify: true,
  })
).outputFiles[0].text;
await writeFile("dist/pptx-worker.js", pptxCode);
const worker = await build({
  ...base,
  entryPoints: ["packages/excel/src/worker.ts"],
  write: false,
  minify: true,
});
const md = await build({
  ...base,
  entryPoints: ["packages/markdown/src/worker.ts"],
  write: false,
  minify: true,
});
const markdownCode = md.outputFiles[0].text;
await writeFile("dist/markdown-worker.js", markdownCode);
const code = worker.outputFiles[0].text;
await writeFile("dist/worker.js", code);
await build({
  ...base,
  entryPoints: {
    index: "packages/react/src/index.tsx",
    core: "packages/core/src/index.ts",
    excel: "packages/excel/src/index.ts",
    markdown: "packages/markdown/src/index.ts",
  },
  outdir: "dist",
  splitting: true,
  format: "esm",
  external: ["react", "react/jsx-runtime"],
  define: {
    __TEXT_SOURCE__: JSON.stringify(textCode),
    __DOCX_SOURCE__: JSON.stringify(docxCode),
    __PPTX_SOURCE__: JSON.stringify(pptxCode),
    __MARKDOWN_SOURCE__: JSON.stringify(markdownCode),
    __WORKER_SOURCE__: JSON.stringify(code),
  },
});
await rm("playground/dist", { recursive: true, force: true });
await build({
  ...base,
  minify: true,
  entryPoints: ["playground/app.jsx"],
  outfile: "playground/dist/app.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
const pdfSource = "node_modules/pdfjs-dist/";
await mkdir("dist/pdfjs");
for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  await copyFile(pdfSource + "legacy/build/" + file, "dist/pdfjs/" + file);
for (const dir of ["cmaps", "wasm", "iccs", "standard_fonts", "LICENSE"])
  await cp(pdfSource + dir, "dist/pdfjs/" + dir, { recursive: true });
// The viewer never runs embedded PDF JavaScript. Do not distribute the sandbox engine.
for (const name of ["quickjs-eval.js", "quickjs-eval.wasm"])
  await rm("dist/pdfjs/wasm/" + name, { force: true });
await cp("dist/pdfjs", "playground/dist/pdfjs", { recursive: true });
const licenses = ["saxes\n" + (await readFile("licenses/saxes.txt", "utf8"))];
licenses.push(await readFile("licenses/poi.txt", "utf8"));
for (const name of [
  "pdfjs-dist",
  "marked",
  "fflate",
  "saxes",
  "xmlchars",
  "ssf",
  "frac",
]) {
  const folder = "node_modules/" + name + "/";
  for (const file of [
    "LICENSE",
    "LICENSE.md",
    "LICENSE.txt",
    "LICENSE.txt.md",
  ]) {
    try {
      licenses.push(name + "\n" + (await readFile(folder + file, "utf8")));
      break;
    } catch {}
  }
}
await writeFile("dist/THIRD_PARTY_NOTICES.txt", licenses.join("\n\n"));

// The Pages artifact is self-contained and can be served under any project path.
await copyFile("docs/preview.png", "playground/dist/preview.png");
for (const file of [
  "index.html",
  "sample.xlsx",
  "sample.md",
  "sample.pptx",
  "sample.docx",
]) {
  await copyFile("playground/" + file, "playground/dist/" + file);
}
await copyFile(
  "tests/fixtures/sheetweave-pages.xlsb",
  "playground/dist/sample.xlsb",
);
const rows = Array.from({ length: 60 }, (_, i) =>
  ["TX-" + (i + 1), i % 2 ? "East" : "West", ((i + 1) / 100).toFixed(2)].join(
    ",",
  ),
);
await writeFile(
  "playground/dist/sample.csv",
  ["Key,Region,Amount", ...rows].join("\r\n"),
);
for (const name of ["react", "react-dom", "scheduler"]) {
  licenses.push(
    name + "\n" + (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
  );
}
await writeFile(
  "playground/dist/THIRD_PARTY_NOTICES.txt",
  licenses.join("\n\n"),
);
await copyFile("LICENSE", "playground/dist/LICENSE.txt");
await writeFile("playground/dist/.nojekyll", "");

// Publish only reviewed fixtures. Local workbooks may contain private data.
const review = { "LICENSE.txt": await readFile("LICENSE") };
for (const file of [
  "README.md",
  "LICENSE-XlsxWriter.txt",
  "sample.xlsx",
  "sheetweave-theme.xlsx",
  "sheetweave-pages.xlsx",
  "autofilter02.xlsx",
  "outline02.xlsx",
  "panes.xlsx",
  "merge1.xlsx",
  "wrap.xlsx",
  "chart_column.xlsx",
  "chart_stock01.xlsx",
]) {
  review[file] = await readFile("tests/fixtures/" + file);
}
await writeFile(
  "playground/dist/excel-review.zip",
  zipSync({ "excel-review": review }, { mtime: new Date(2000, 0, 1) }),
);
await writeFile(
  "playground/dist/sample.txt",
  Array.from(
    { length: 20000 },
    (_, i) =>
      i +
      1 +
      "\t" +
      ["INFO", "DEBUG", "TRACE"][i % 3] +
      "\tRead batch " +
      (i + 1) +
      " · 2,000 rows\t广州 → Kraków\n",
  ).join(""),
);
import { samplePdf } from "./tests/pdf-fixture.mjs";
await writeFile("playground/dist/sample.pdf", samplePdf());
