import { build } from "esbuild";
import { copyFile, rm, writeFile, readFile } from "node:fs/promises";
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
await rm("playground/dist", { recursive: true, force: true });
await build({
  ...base,
  minify: true,
  entryPoints: ["playground/app.jsx"],
  outfile: "playground/dist/app.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
const licenses = ["saxes\n" + (await readFile("licenses/saxes.txt", "utf8"))];
licenses.push(await readFile("licenses/poi.txt", "utf8"));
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

// The Pages artifact is self-contained and can be served under any project path.
for (const file of ["index.html", "sample.xlsx"]) {
  await copyFile("playground/" + file, "playground/dist/" + file);
}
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
