import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
export function server(base = "/") {
  return createServer(async (req, res) => {
    if (!req.url.startsWith(base)) return res.writeHead(404).end();
    const key = req.url.slice(base.length);
    const file = /^pdfjs\/(?:[a-z_]+\/)?[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/i.test(
      key,
    )
      ? key
      : {
          "/": "index.html",
          "/app.js": "app.js",
          "/preview.png": "preview.png",
          "/sample.txt": "sample.txt",
          "/sample.pdf": "sample.pdf",
          "/sample.docx": "sample.docx",
          "/sample.pptx": "sample.pptx",
          "/sample.md": "sample.md",
          "/sample.csv": "sample.csv",
          "/sample.xlsb": "sample.xlsb",
          "/sample.xlsx": "sample.xlsx",
          "/excel-review.zip": "excel-review.zip",
        }["/" + req.url.slice(base.length)];
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(new URL("./dist/" + file, import.meta.url));
      res.setHeader(
        "Content-Type",
        file.endsWith(".png")
          ? "image/png"
          : file.endsWith(".wasm")
            ? "application/wasm"
            : /\.m?js$/.test(file)
              ? "text/javascript"
              : file.endsWith("html")
                ? "text/html"
                : "application/octet-stream",
      );
      res.end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  server().listen(4173, "127.0.0.1", () =>
    console.log("http://127.0.0.1:4173"),
  );
