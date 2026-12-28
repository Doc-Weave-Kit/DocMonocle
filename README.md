# DocMonocle

[**Live demo ↗**](https://doc-weave-kit.github.io/DocMonocle/) · [简体中文](README.zh-CN.md) · [Architecture](docs/architecture.md) · [Roadmap](TODO.md)

Read-only XLSX, XLSB, CSV, TSV, Markdown, TXT, LOG, PDF, PPTX and DOCX preview for the browser. React provides the host and loading state. A TypeScript engine draws the visible worksheet with SVG. The spreadsheet view has no ribbon or formula bar.

**Preview goals.** Excel, PowerPoint and the Word viewer prioritize correct content, readable text and the relationships between labels, lines, data and objects. Small layout differences are acceptable when meaning is preserved. The PDF viewer targets faithful page reproduction, allowing unavoidable changes from unavailable fonts. See [preview goals](docs/architecture.md#preview-goals).

[Download ten Excel review workbooks](https://doc-weave-kit.github.io/DocMonocle/excel-review.zip) · [Manual checklist in Chinese](tests/fixtures/README.md)

![DocMonocle playground showing a workbook with frozen headers, value filters and two visible sheets](docs/preview.png)

Choose XLSX, CSV, XLSB, MD, TXT, PDF, PPTX or DOCX from the Sample menu to open a bundled preview. Use **Open file** to preview a file locally in your browser. To update GitHub Pages, run `npm run build` and publish the contents of `playground/dist/`, including `.nojekyll`, to the root of the `gh-pages` branch.

## Try the example

Use Node.js 22 or 24. From a checkout run

```sh
npm ci
npm run dev
```

Open [the playground](http://127.0.0.1:4173). The file picker belongs to the demo. Select any supported local file to replace the sample. Its bytes stay in your browser. Rebuild after editing source files.

## Use in React

### Offline installation (no external npm registry)

1. Open [Build offline npm package](https://github.com/Doc-Weave-Kit/DocMonocle/actions/workflows/build-artifact.yml), select **Run workflow** on the desired branch and open the successful run.
2. Download the `docmonocle-offline-<commit>` artifact, extract the ZIP, and optionally verify the `SHA256SUMS` file with `sha256sum -c SHA256SUMS`.
3. Copy the downloaded `.tgz` into your application's `libs/` directory. With React 18+ and your application's other dependencies already installed or cached in an approved internal registry/cache, run:

```sh
npm install --offline --no-audit --no-fund --ignore-scripts ./libs/docmonocle-react-0.2.0.tgz
```

Use the actual archive version. Commit the archive together with the updated package.json and lockfile if permitted by your organization's software approval policy. npm records a local file dependency; subsequent installations need the same archive at that path. The package includes precompiled ES modules, TypeScript declarations, worker scripts, PDF.js assets and bundled parser dependencies. React remains a peer dependency. This is not an offline installer for React, Vite or the rest of your application. No separate stylesheet or Vite plugin is needed.

For enhanced PDF preview with Vite, copy the entire directory once (repeat when upgrading):

```sh
mkdir -p public/pdfjs
cp -R node_modules/@docmonocle/react/dist/pdfjs/. public/pdfjs/
```

Set `pdf={{ engine: "pdfjs", assetBase: "./pdfjs/" }}` when the application is served at its base URL; otherwise use the actual same-origin static asset path (for example Vite's `import.meta.env.BASE_URL + "pdfjs/"`). Keep worker, fonts, CMaps, ICC, WASM and licenses together. Native PDF mode requires no extra asset copy. For a CSP that disallows Blob workers, host the relevant packaged worker files on the same origin and configure the worker URLs as documented below.

Push and pull-request runs compile and test but do not create an offline archive. Only manual runs package, verify installation using an empty npm cache after preparing the host application's dependencies, test a Vite production build and upload the artifact. Artifacts expire after 30 days; no automatic Release or npm publication. The GitHub-hosted build itself needs registry access. A normal `npm ci && npm pack` from source is not equivalent to the offline distribution.

```tsx
import { DocMonocle, type Source } from "@docmonocle/react"

export function Preview({ file }: { file?: Source }) {
  return <DocMonocle
    source={file}
    height={600}
    loadingIcon={<img src="/spinner.svg" alt="" width={30} height={30} />}
    loadingText="Opening workbook…"
    onError={error => console.error(error)}
  />
}
```

- `source` accepts a URL string, File, Blob, ArrayBuffer or Uint8Array. Remote URLs must allow browser access. Give the parent a definite height when using the default 100% height.
- An absent, null or empty source keeps the loading state visible. Loading continues through parsing and initial rendering. Failures replace it with an alert. A new source aborts the old request and terminates its worker.
- `loadingIcon` and `loadingText` each accept a React node. Omit either for its default, an animated SVG ring and “Loading…” respectively. Pass null to hide just that element. Changing the presentation does not reopen the document.
- `zoom` ranges from 0.25 to 4. `fonts` maps font names to browser-loadable font URLs. Use fonts you are allowed to distribute. Browser fallback fonts can affect column measurements and line breaks.
- Events include `onProgress(phase)` (loading, parsing, rendering, ready), `onReady(view)`, `onError(error)`, `onSheetChange(name, index)` and `onSelectionChange(a1)`. Indices refer to visible sheets, starting at zero.

### Options and controls

```tsx
import { useRef } from "react"
import { DocMonocle, type DocMonocleRef } from "@docmonocle/react"

export function Report() {
  const viewer = useRef<DocMonocleRef>(null)
  return <>
    <button onClick={() => viewer.current?.excel?.scrollToCell("C77")}>Go to C77</button>
    <DocMonocle ref={viewer} source="/sample.xlsx" height={480}
      excel={{ initialSheet: "Orders", mode: "preview", maxRows: 10000 }} />
  </>
}
```

| Excel option | Default | Behavior |
| --- | --- | --- |
| initialSheet | saved active sheet | name or zero-based visible index |
| mode | auto | preview caps each sheet at 10,000 rows. auto applies that cap above 16 MiB of uncompressed worksheet XML. full skips this cap |
| maxRows | mode dependent | explicit last row number, overriding mode |
| formulaFallback | formula | formula, warning or blank when no cached result exists |
| showSheetTabs, showRowHeaders, showColumnHeaders | true | control worksheet chrome |
| showGridlines | auto | respect the workbook or force true or false |
| enableSelection, enableCopy, enableFilters | true | enable the corresponding interactions |
| allowHideColumns, allowUnhideColumns | true | enable temporary column changes |

The grid exposes the active coordinate, column heading and value to assistive technology. Press Enter on a selected link to follow it. Click or drag to select, move with arrow keys, copy visible values as TSV with Ctrl/Cmd+C, and right-click a column letter for visibility, filter reset and view controls. Click the small filter button on an existing worksheet or table filter to select values. Changes stay local to each sheet. Sheet switching keeps scroll position and selection. Tabs fit their names between 72 and 200 CSS pixels. Hover a clipped label for the full name or scroll the tab strip horizontally.

Use `ref.current.setZoom(1.25)`. After loading, `ref.current.excel` exposes `sheets`, `activeSheet`, `truncated`, `selectSheet(nameOrIndex)`, `scrollToCell(a1)`, `selectRange("A1:C5")`, `hideColumn("B")`, `unhideColumn("B")`, `unhideColumn()`, `clearFilters()` and `resetView()`. Changing Excel options reloads the workbook.

### Framework-independent use

```ts
import { createViewer } from "@docmonocle/react/core"
import { excel } from "@docmonocle/react/excel"

const viewer = createViewer(document.querySelector<HTMLElement>("#preview")!, {
  plugins: [excel({ mode: "auto" })]
})
const sheet = await viewer.open("/sample.xlsx")
await sheet.selectSheet("Summary")
// On component unmount
viewer.destroy()
```

The core needs an empty, sized container. By default the bundle creates a Blob worker. For restrictive CSPs, serve the packaged `dist/worker.js` on your origin and pass `workerUrl="/worker.js"`. Embedded pictures use blob URLs.

## Loading sheets

The first visible or saved active sheet opens first unless you specify `initialSheet`. By default, the worker defers other worksheet XML until requested. Shared strings and styles are read up front. Uncached charts and sparklines can require additional sheet data. Visited sheets stay in the browser cache for the current document.

Use `const ok = await ref.current.excel.selectSheet("Summary")` before calling commands on the destination. A superseded or failed switch resolves to false. An invalid name or index throws. `loadedSheets` lists cached sheets. Set `excel={{ lazySheets: false }}` for eager loading. Limits still apply across the workbook. See [Excel validation](docs/excel-validation.md) for test inputs and results.

## Keyboard shortcuts

Focus the grid first. Use arrows to move, Ctrl+arrows to jump across contiguous data or gaps, and Shift with either to extend or shrink a selection. Home and End go to row boundaries. Ctrl+Home and Ctrl+End go to the first visible cell and the last visible corner of the loaded used range. Page Up/Down move one viewport. Ctrl+Page Up/Down switches sheets. Ctrl+A selects the loaded range, Ctrl+Space selects columns and Shift+Space selects rows. Escape collapses the selection and Ctrl+wheel zooms. Command works as the Ctrl modifier when the browser forwards the event. Read `excel.selection` (one-based bounds) and `excel.zoom` on the view. Reserved system shortcuts may remain unavailable.

## Worksheet details

Open **Formats** to toggle nested outlines, click the B5 corner marker for a note, or follow A14 to the summary. Row 15 demonstrates mixed fonts and line, column and win/loss sparklines. Click the notice beside the tabs for preview limitations.

- Right-click a column heading and choose **Show page breaks**, set `excel={{ showPageBreaks: true }}` or call `ref.current.excel.setPageBreaks(true)`. Off by default. Automatic boundaries use common paper sizes, margins, orientation, scaling and a single rectangular area. Printer metrics and repeating titles can change the result.
- Conditional formats use numeric comparisons, text tests, color scales, classic bars, selected icon sets, priority and stop rules. Formula conditions and newer bar extensions are unsupported.
- Built-in table and saved pivot styles use theme colors, headers, bands and totals. Complex subtotals and manual overrides may differ. Presets adapted from [Apache POI 5.4.1](licenses/poi.txt).
- Internal links support visible A1 ranges and simple global names. Notes and threaded comments are read-only. Mixed-font wrapping, text boxes, shapes and arrows are approximate. Freeform groups and date-axis sparklines are unsupported.
- Run `npm run build` then `node tests/benchmark.mjs` for the synthetic 100,000-row parser and browser benchmark.

## Chart preview

Try **Charts**, **Trends** and **PivotChart** in the live demo. The nine SVG charts include 2D clustered, stacked and 100% stacked columns and bars, line, area, pie, doughnut, XY scatter and a column/line combination with two value axes. The same renderer supports saved PivotChart series, multi-level category labels and single-series ChartEx waterfalls with saved totals. A dedicated chart sheet uses the preview area.

DocMonocle prefers the workbook’s saved chart cache. If absent, it can read simple horizontal or vertical A1 ranges on loaded sheets using raw cell values. It never recomputes a pivot cache, fetches external sources or rewrites charts in response to temporary worksheet filters. Pivot field controls and slicers are not interactive. Excel’s automatic layout, theme variants, typography, multi-level labels and marker shapes can differ.

Simple linear trendlines are drawn for unstacked column, line and scatter series from the saved points. Unsupported types and layouts (including polynomial trends, forecast extensions, equations and logarithmic axes), unavailable data and oversized charts show an English notice at the original location. Download and open the workbook in Excel to inspect these charts. The default limits are 10,000 data points, 64 series and 4 MiB of chart XML per chart, with a shared 100,000-point budget per workbook. No downsampling is used. Encrypted workbooks are rejected before worksheet parsing. Ordinary sheet editing protection does not prevent preview.

## Scope and limits

- Visible worksheets, hidden rows and columns, frozen panes, merged cells, solid fills, common borders, fonts, rich text, alignment, explicit dimensions, wrapping, common numeric and date formats, external HTTP(S)/mailto links and basic embedded PNG/JPEG anchors are supported. Text layout, rotation, tint, conflicting borders and merged content are approximate. No Excel pixel-parity claim.
- Value filters use formatted text. Date groups, custom comparisons and top/bottom filters can be cleared or replaced with value filters. Other advanced conditions remain read-only. Saved hidden flags cannot always distinguish manually hidden rows from filtered ones. A preview label indicates when filtering and copying cover only loaded rows. Hidden content is not an access control.
- Formulas use saved values. No recalculation, including after filtering. No editing, formula evaluation, macros, encrypted files, legacy XLS. Only open trusted files. Treat copied spreadsheet values as untrusted when pasting into other tools.
- Limits include 64 MiB input, 256 MiB expanded selected parts, 500,000 retained row records, 1,000,000 cells across visible sheets and 1,000,000 cells per copy. XML complexity limits also apply. The worker scans XML beyond the preview cap to find metadata. Virtualization limits DOM size, not total memory usage.

## Tests

```sh
npx playwright install chromium
npm test
```

Tests exercise the built React package in Chromium and the parser against a real workbook generated by [XlsxWriter](playground/sample.py). The sample is included, so Python is optional. Set CHROMIUM_PATH to use an installed browser. See [the license](LICENSE) and the notices in the build output.

XLSX HYPERLINK targets support literals, same-sheet references, simple concatenation and internal destinations. Saved labels take precedence.

## CSV / TSV

Headers and filters are off by default, including for local files in the demo. The bundled CSV example enables both. The header defaults to record 1 when enabled. This example selects record 3.

```jsx
<DocMonocle
  source={bytes}
  type="csv"
  excel={{
    maxRows: 10000,
    csv: {
      header: true,
      headerRow: 3,
      filters: true,
      freezeHeader: true,
      className: "orders",
      css: ".orders .csv-header { fill: #e8efff }",
    },
  }}
/>
```

- `headerRow` is one-based. Newlines inside quoted fields stay in the same record. Supplying `headerRow` or `filters: true` enables the header unless `header: false` takes precedence. Filters apply only to loaded records below the header. `freezeHeader` pins all rows through the header, when they fit in the viewport.
- The default `maxRows` of 10,000 includes the preamble and header. An out-of-preview header gives a warning and disables freezing and filters. Use a positive integer for the row number.
- File names and URL extensions select the parser. Detection uses the header if present. To override, set `delimiter` to comma or tab, `encoding` to `gbk` or `gb18030` instead of UTF-8, or `autoWidth: false`. Fields stay text.
- CSV and TSV keep the SVG grid inside a separate shadow root. Target `.csv-body`, `.csv-header`, `.csv-even`, `.csv-odd` or `.csv-values text` and use `fill` for colors. The imperative equivalent is `ref.current.excel.setCsvStyles?.({ className, css })`.

## XLSB

Use a File, URL or `type="xlsb"`. The worker reads BIFF12 records on demand. It shares the grid, styles, filters, drawings, saved chart caches and navigation with XLSX. Supports common formats, cached formulas, rich strings, merges, outlines, links, saved pivot cells, simple numeric conditional rules, color scales, bars, selected icons and range-based sparklines. Binary comments, arbitrary conditional formulas, custom pivot layouts and date-axis sparklines are incomplete. No data refresh or macro execution. See [validation](docs/validation.md).

## Markdown

Choose **MD** in the demo to switch themes, follow footnotes or expand the worksheet image. For a local document, select the Markdown file and its adjacent images together with **Open file**. The demo matches file names. Use the assets map below for nested paths.

```jsx
const images = { "figures/chart.png": imageFile };

<DocMonocle
  source={bytes}
  type="md"
  markdown={{
    theme: "auto",
    outline: true,
    assets: images,
    allowRemoteImages: false,
    className: "report",
    css: ".report h1 { color: #3455a0 } .report th { background: #eef3ff }",
  }}
  onMarkdownReady={view => console.log(view.article)}
/>
```

The GitHub-style theme defaults to `light`. Choose `dark` for a fixed dark palette or `auto` to follow the system. Two or more headings enable a collapsible outline. Set `outline: false` to hide it. The worker parses GFM tables, tasks, strikethrough, heading links, five top-level alerts and footnotes. Use `Text[^a]` with `[^a]: Details` in a separate paragraph. Each reference gets a return link.

- **Images and links** resolve relative to the document URL or an explicit `baseUrl`. Supply a document URL or a directory ending in `/`. Images from that origin, supported embedded raster data and supplied assets are enabled by default. For trusted documents, `allowRemoteImages: true` enables other HTTP(S) image URLs.
- **Local files and bytes** have no network base by default. Map relative paths to File or Blob objects with `assets`. In the example, `imageFile` is a local file matching `![Chart](figures/chart.png)`. Keep the map stable across renders and replace it to update assets. Missing images display alt text. The viewer never reads neighboring files automatically.
- **Code** has a copy button and offline lexical highlighting for SQL, Java, JS/TS, Python, common C-family languages, shell, JSON, HTML, CSS and others. Unsupported languages and blocks beyond the highlighting budget retain their plain text. Math typesetting and Mermaid rendering are deferred.
- **HTML** uses an allowlist of elements and attributes, including `details`, `summary`, `kbd`, `sup`, `sub`, tables and images. Document scripts, styles and handlers stay inactive. Links and images use the same resource policy as Markdown.

The native plugin is `markdown({ className, css, workerUrl })` from `@docmonocle/react/markdown`. Update styles with `ref.current.markdown.setStyles({ className, css })` or reset with `setStyles()`. Input is UTF-8 up to 2 MiB. For a restrictive CSP, serve `markdown-worker.js` and pass its URL as `markdownWorkerUrl`.

### Style isolation

The outer `className` styles the host. Inside each shadow root, `markdown.className` extends `article.markdown-body` and `excel.csv.className` extends `.csv-body`. Supply the corresponding rules in each `css` string. Style changes do not reparse the file. **Use trusted application CSS only.** Rules such as `url()` and `@import` can make network requests. Keep document content out of stylesheets.


## Streaming text

Select TXT in the playground or open a local TXT/LOG. Use type="text" for another extension. Use text(options) with createViewer from the core export. Text readiness means the viewport is attached. Observe text.onProgress for bytes, total (if known), lines, state and error. Cancel with ref.current.text.cancel().

```tsx
<DocMonocle source={file} text={{ lineNumbers: true }} />
<DocMonocle source={file} text={{
  fontFamily: "monospace", fontSize: 14, bold: false, italic: false,
  color: "#24292f", backgroundColor: "#fff", wrap: true, lineSpacing: 4,
  padding: { top: 12, right: 12, bottom: 12, left: 12 }, tabSize: 4,
  lineNumbers: {
    visible: true, fontFamily: "monospace", fontSize: 12, color: "#999",
    backgroundColor: "transparent", textAlign: "right", minDigits: 3,
    paddingLeft: 12, paddingRight: 10, startFrom: 1, width: "auto",
    sticky: true, selectable: false, bold: false, italic: false,
    separator: { visible: true, color: "#ddd", width: 1, style: "solid", gap: 12 }
  }
}} />
```

Line numbers default to off. An object enables them. Body colors default to CanvasText/Canvas or --docmonocle-color/--docmonocle-background. The other values illustrate defaults. Padding accepts a single number. The left padding and separator gap add up, even for a hidden stroke. Hiding the gutter removes the gap. Width is in CSS pixels or auto. Change styles via props or setTextOptions without reloading. Use a trusted css string only.

The worker streams UTF-8 or BOM-tagged UTF-16 by default. Set encoding to override and workerUrl for CSP. Local files and verified strong-ETag byte ranges support sparse seeking. Other streams and legacy encodings have a 16 MiB preview limit. In-memory inputs are already buffered. Extremely long lines continue in separate segments even with wrapping off. Copy covers mounted rows only.

## PDF

`<DocMonocle source={file} pdf={{ padding: 0, showBorder: false, initialPage: 2 }} />` uses the browser by default. Core registers `pdf(options)`. The input limit is 64 MiB. See `onPdfReady` and `view.state` for the actual engine, requested and effective settings, capabilities and warnings. Native mode controls the outer border and padding. Page, zoom and toolbar fragments are hints only. Browser controls, password prompts, search, current page, internal borders, gaps and panels are browser-owned. Open/download links remain available even if the iframe cannot display the PDF. A hidden control never prevents file access.

### Optional enhanced preview

Choose PDF → Full viewer in the demo. The compatibility build of PDF.js 6.5.438 ships with the package. Copy the complete dist/pdfjs/ directory to a same-origin static asset directory. The default assetBase is relative to the page. Serve .mjs as JavaScript over HTTP(S), preserving the worker, fonts, CMaps, ICC, Wasm and notices. CSP needs to allow same-origin modules, workers and resource requests, inline styles and fonts. See [deployment notes](docs/preview-api.md). Native deployments can omit this directory.

```tsx
<DocMonocle source={file} pdf={{
  engine: "pdfjs", assetBase: "./pdfjs/",
  showToolbar: true, showSidebar: true, showBorder: true, showPageBorder: true,
  showThumbnails: true, showBookmarks: true, showAttachments: true,
  previewAttachments: true, initialPanel: "thumbnails", sidebarWidth: 190,
  padding: 16, pageGap: 12, initialPage: 1, initialZoom: "fit-width"
}} />
```

The default engine is native. Select auto to use enhanced rendering when native support is unavailable or specific controls are needed. Explicit pdfjs mode always requests it. Thumbnails, bookmarks, attachments and attachment preview default to off. Use goToPage, zoomTo, rotate, search, openPanel, downloadAttachment and cancel on the enhanced view. setPdfOptions updates presentation in place. Reopen to switch engines. Attachment preview is one level deep, with default limits of 50 entries and 16 MiB per file.

## PowerPoint

Select **PPTX** in the demo. Click the cover link to see a cached chart and a table. The sample also includes a picture and a hidden appendix.

```tsx
<DocMonocle source={file} pptx={{ initialSlide: 1, showThumbnails: true,
  showHiddenSlides: false, onSlideChange: n => console.log(n) }} />
```

Register `pptx(options)` in Core. Use `ref.current.pptx` or `onPptxReady` for slide, slideCount, goToSlide(1) and setPptxOptions. Slide numbers refer to the visible sequence. Arrow keys, Page Up/Down, Home/End and thumbnails navigate. Set workerUrl for an external pptx-worker.js under CSP. Local layout uses slide coordinates, themes, placeholder inheritance, common DrawingML shapes, text runs, groups, PNG/JPEG, tables and saved chart data. No external charts are refreshed. Unsupported charts show a message in place. Font substitution, complex geometry, autofit, numbering, effects and table themes may differ. Static preview skips animation and active media. Maximum 64 MiB input, 2,000 slides, 30,000 objects and 250,000 runs.

## Word preview

Choose **DOCX** in the demo. Pages fit the viewer by default. Use `layout: "continuous"` to read each section without page breaks.

```tsx
<DocMonocle source={file} docx={{ layout: "pages", fitWidth: true, showHeaderFooter: true }}
  onDocxReady={view => console.log(view.pageCount)} />
```

Register `docx(options)` from `@docmonocle/react/core` outside React. See [options and limitations](docs/preview-api.md#word).
