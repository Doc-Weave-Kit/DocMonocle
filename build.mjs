import { build } from "esbuild";
import { writeFile, readFile } from "node:fs/promises";
const base = { bundle: true, target: "es2022", legalComments: "inline" };
const worker = await build({
  ...base,
  entryPoints: ["packages/excel/src/worker.ts"],
  write: false,
  minify: true,
});
const code = worker.outputFiles[0].text;
await writeFile("dist/worker.js", code);
await build({
  ...base,
  entryPoints: {
    index: "packages/react/src/index.tsx",
    core: "packages/core/src/index.ts",
    excel: "packages/excel/src/index.ts",
  },
  outdir: "dist",
  splitting: true,
  format: "esm",
  external: ["react", "react/jsx-runtime"],
  define: { __WORKER_SOURCE__: JSON.stringify(code) },
});
await build({
  ...base,
  entryPoints: ["playground/app.jsx"],
  outfile: "playground/dist/app.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
const licenses = ["saxes\n" + (await readFile("licenses/saxes.txt", "utf8"))];
for (const name of ["fflate", "saxes", "xmlchars", "ssf", "frac"]) {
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
