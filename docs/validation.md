# Preview validation

## Saved results

- SheetWeave 3e86e79 generated paired workbooks. All 189 nonempty values matched across three 20-record sheets. The link pair also matched cached formula values, target URLs including fragments and an internal jump. The automated tests check limits, deferred errors, dimensions, formatting and panes.
- [Apache POI spreadsheet test data](https://github.com/apache/poi/tree/trunk/test-data/spreadsheet) provided additional inputs. The 29 nonempty display strings across all three sheets of sample.xlsx and sample.xlsb matched by coordinate. Parsed 51519, 62815, Simple, WithTextBox, bug66682, comments, date, hyperlink, sample and testVarious in XLSB format. The encrypted protected_passtika file was rejected. These are parser checks. Binary comments are omitted with a warning.
- Synthetic BIFF12 records exercise a merged area, a table, a pivot region, a saved PivotChart drawing, a data bar and a local range sparkline. They do not establish desktop Excel fidelity. Reference for record layouts is [MS-XLSB](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-xlsb/acc8aa92-1f02-4167-99f5-84f9f676b95a).
- The filter checks cover date groups, comparisons, rank ties and hidden rows. A saved hidden flag alone cannot tell whether a manually hidden row also failed the original filter. Rows matching the saved filter stay hidden on clear if they were hidden on open.

## Large workbook probe

One local Node 24 run per format, using tests/SheetWeaveFixture.java with 50,000 records on each of three sheets. The timer covered openWorkbook in full mode and the first read. Only the active sheet was materialized. Process peak RSS includes Node. These are exploratory measurements excluding browser transfer and painting.

| Format | Bytes | First sheet | Peak RSS |
| --- | ---: | ---: | ---: |
| XLSB | 942,963 | 3.38 s | 158 MiB |
| XLSX | 2,603,913 | 3.32 s | 204 MiB |

## Storage and viewport

Run `node --expose-gc tests/storage-benchmark.mjs` to compare the outer index of 100,000 populated rows, excluding rows and cell payloads. On Node 24 two runs used 3.67–3.68 MB for a sparse Map and 1.02 MB for arrays in 1,024-row pages. Two million sequential lookups took 208–228 ms and 71–99 ms respectively. This measures a dense synthetic index only. It does not test page eviction or account for sparse allocation, transfer and reconstruction, arbitrary selections or the filter index. Keep the existing transferable Map until a whole-workbook benchmark justifies switching.

The browser reuses stationary panes on chart-free sheets. A Chromium test checks node identity during vertical scroll. Moving panes still repaint. Chart sheets retain the existing chart cache. The active cell mirror reports coordinates, header and contents, tested through DOM accessibility attributes. No dedicated screen reader was available.

## Browser checks

Playwright covers switching XLSX → CSV → XLSB → MD → XLSX under a project subpath, loading local Markdown and TSV without uploads, and the original workbook interactions. The Markdown example summarizes the 120 orders in sample.xlsx. The browser checks also cover a patterned cell with a 90-degree label, sheet-local state and suppressed HTML and image requests. The capture script ran on merge1, panes, wrap and chart_column. No desktop Excel instance was available for a side-by-side visual comparison.


## Delimited records and Markdown

- Parser tests cover the default and third-record headers, quoted multiline preambles, CRLF, delimiter detection, positive integer validation, truncation and filters that leave the preamble untouched.
- Chromium checks exercise the CSV filter menu inside Shadow DOM and retain selections across CSS changes. Local CSV/TSV starts with headers off. The local file test switches the header to row 3 and verifies the resulting data and preamble.
- Markdown tests check external CSS isolation, class and style replacement, a stable article and scroll position, heading navigation without changing the page hash, duplicate Unicode headings, five alert types, code language classes, and inert document HTML and images.

## Markdown extensions

Run `node --test tests/markdown.test.mjs` for worker-side footnote references, escaped and literal markers, bounded lexical highlighting, unsupported language fallback and safe HTML tokenization.

Chromium exercises outline navigation, duplicate footnote backlinks, HTML disclosure controls, code copying without highlighting markup, manual and system color schemes, same-origin images, cross-origin opt-in with an intercepted URL, local asset resolution and object URL revocation. Unknown image URLs in local files stay inert by default.

The 390 px Pages test switches the Markdown theme without fetching the document again, expands and decodes the bundled worksheet image, checks the footnote list and opens a local Markdown/image pair without an HTTP request. A manual Chromium pass covered the desktop XLSX and light Markdown previews and mobile dark Markdown. The code toolbar sits above the horizontal scroller so the copy control leaves long lines readable.

## Streaming text

Run `node --test tests/text-benchmark.mjs` with Playwright. A Linux headless Chromium 140 run on generated local files (127 ASCII characters plus LF per row) observed the first rendered row by 709 ms / 548 ms and indexing by 746 ms / 4502 ms for 100 MiB / 1 GiB respectively. Both mounted 44 source rows and could seek to the last line (819,200 / 8,388,608). Times include automation polling and vary with load. This is a DOM bound observation, not a peak browser memory measurement or a capacity guarantee.

## PowerPoint

The sample generated by playground/slides.py with python-pptx 1.0.2 includes four slides, one hidden. Chromium checks use the saved file, including the layout placeholder on page three. The unsupported chart check changes the chart type in memory. Visual inspection caught inherited bullets on independent text boxes and a chart DOM node moving out of the thumbnail. Both now have regression checks. Desktop PowerPoint comparison is pending.

## Enhanced PDF

The generated two-page sample has different page dimensions, a page destination, outline, embedded note, text and vector art. The Chromium and Firefox tests cover lazy loading, canvas and selectable layer creation, internal navigation, search, rotation, thumbnail and note preview. Native tests check embedding policy and disposal, not browser-internal pixels. The standard PDF.js build failed on Chromium 140 due to missing Map.getOrInsertComputed. The matching compatibility module and worker passed.

Local smoke checks loaded annual-report.pdf (6 pages), attachments.pdf (1), navigation.pdf (4) and layout.pdf (3) from PdfWeave examples/output in Chromium. The catalog and page annotations in attachments.pdf exposed duplicate entries. Compare payloads for colliding names and preserve distinct files. These checks do not certify pixel parity.

## Preview verification on 2026-12-28

- npm test passed 48/48 on Linux with Chromium 140. The ten focused browser tests in text.test.mjs, pptx.test.mjs and pdf.test.mjs also passed in Playwright Firefox 141 and WebKit 26. Use PREVIEW_BROWSER=firefox or PREVIEW_BROWSER=webkit with node --test and those files. Playwright WebKit is not a real iOS or Safari device. Real Edge, desktop Safari, iOS and Android remain untested.
- WebKit exposed a race when a Blob worker URL was revoked at construction. The shared launcher now retains it through the first message, failure or disposal. Tests also check a remote strong-ETag 206 range after eviction, a segmented UTF-8 line and a scaled freeform group with gradient and shadow.
- The 1 GiB local run repeated at 350 ms to first observation and 4584 ms to indexing, 44 rows mounted and the final line reachable. Test latency includes browser automation. A bounded row count does not establish a peak memory measurement.
- A local 250-page synthetic PDF with alternating dimensions rendered its first page by 265 ms after warming PDF.js. Six jumps across the file left two or three page canvases mounted. At 640 × 720, 0.20% of first-page pixels differed from a MuPDF reference by more than 15 in any RGB channel. This single synthetic reference is not a universal tolerance. A password-protected file opened via the prompt. Four annual-report opens followed by disposal succeeded. The PdfWeave attachments fixture produced three distinct entries and the embedded PDF opened in an isolated one-level preview.
- Built a self-contained tarball following the offline workflow, installed with npm install --offline after preparing React and Vite, and built a Vite 6.3.6 consumer at /DocMonocle/. The PDF sample rendered under a same-origin script/worker/connect CSP with inline styles allowed. Only page, app, document, PDF module and worker URLs were requested. No CDN. Production Vite warned about the size of the combined React and viewer chunk. The compatibility worker and module remained separate. npm audit reported zero findings after the fflate patch update.

## Word preview checks

The three cases in tests/docx.test.mjs passed in Chromium, Firefox and WebKit. The two-page sample checks list labels, embedded image decoding, bookmark navigation, vertical merges, page fields, continuous mode and teardown. Generated fixtures check exact text preservation across automatic breaks, repeated headers, column breaks, sections, notes, text boxes, saved fields, blocked unsafe links, unsupported objects and invalid input. The React playground was inspected with sample.xlsx and sample.docx and switched to continuous mode. These checks do not establish desktop Word parity.
