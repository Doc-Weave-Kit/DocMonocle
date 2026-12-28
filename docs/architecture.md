# Viewer architecture

DocMonocle ships one ESM package with four entry points. The implementation modules are isolated under packages/. The core and Excel entry points can be imported without mounting React. Keep framework-specific code outside the format engines.

## Preview goals

Preserve the saved content and its meaning. A missing number, a reversed sign, a cropped label, a line pointing at the wrong object or a chart bound to the wrong series is a correctness defect. If a feature cannot be represented reliably, show a clear notice in context. Never substitute plausible but incorrect data.

- **Excel, Word and PowerPoint** share a content and layout standard. Keep text, values, units, labels, borders, connectors and figures readable and associated with the right objects. Preserve table structure, reading order, grouping and the relative positions of key elements. Small differences in glyph metrics, line breaks, spacing, stroke widths or colors are acceptable when meaning and legibility survive. Pixel matching is unnecessary.
- **PDF** targets the closest possible reproduction of every page at the same scale. Preserve page boxes, text and glyph positions, vector paths, images, colors, layering and clipping. Use embedded fonts when available. Accept unavoidable differences from a missing font only where substitution affects the result. A missing font does not excuse unrelated geometry errors or lost content.

Spreadsheet, Markdown, text, PDF, Word and presentation previews are available. Use the [Excel review set](../tests/fixtures/README.md) to compare the same saved files in the preview and Excel. Screenshot measurements can help diagnose an issue. They do not determine acceptance.

## Lifecycle

The React adapter owns an empty host and the loading overlay. A source or parser configuration change creates a fresh viewer. Its AbortController owns the fetch, parser worker, registered fonts and current document. Each open gets a separate DOM node. Cleanup invalidates pending callbacks, closes menus, disconnects observers, cancels frames, releases image URLs and removes the node.

The core owns transport, progress phases and plugin selection. It accepts a type hint or selects the first registered plugin. Each plugin implements load and returns a DocumentView with setZoom and destroy. Format-specific commands live on the returned object. The React adapter registers spreadsheet, text, PDF, Word, slide and Markdown plugins. An explicit hint takes precedence over an inferred File or URL extension.

## Excel

1. The worker uses fflate to read package parts and saxes to consume XML. The workbook relationship graph identifies sheets and shared resources. Row and shared string subtrees are consumed when their closing tag arrives. The worker scans trailing worksheet metadata even for row-limited previews.
2. The sparse model uses one-based coordinates, shared style indices and formatted display strings. Each sheet has independent temporary view state. For filter ranges over 10,000 rows the worker keeps a text index for filtering. A revision counter prevents stale mask responses from replacing newer choices.
3. Axis offsets map row and column indices to pixels. Zero-width entries collapse hidden runs. Binary search maps scroll offsets back to sheet coordinates. Native scroll extents are capped at eight million CSS pixels per axis and mapped to logical positions.
4. The SVG renderer clips the four frozen and scrolling regions independently. It batches default grid lines, measures fonts with an offscreen SVG text node and draws occupied cells and overlays in the visible region. The HTML layer provides filter menus, virtualized value lists, native scroll and tabs. Animation frames reuse stationary frozen panes on chart-free sheets. Selection changes, geometry and layout revisions invalidate the cache. A separate active grid cell exposes the current coordinate, value, heading and notes to assistive technology.

## Chart snapshots

The worker resolves drawing anchors for the requested worksheet. Deferred XML and binary sheet entries retain compressed chunks until first access. Referenced numeric ranges can hydrate source cells without mounting their sheets. The browser caches visited sheets, discards stale activation requests and keeps view state per sheet. The worker releases its archive when all visible sheets have been visited. Large filter indexes stay available until the viewer closes. A worker-local weak map retains original numbers during parsing for workbooks with charts. It is not transferred to the browser. Charts with missing caches may use loaded A1 ranges, including references to later sheets. Saved PivotCharts use their series and category caches, without inflating pivotCacheRecords or executing queries.

The charts module separates series extraction, stack and scale calculations, and SVG layout. It renders visible drawings only, reusing SVG nodes per frozen pane until the chart leaves the viewport. A rendering failure replaces the entire affected chart with a notice. Encrypted container detection runs before ZIP inflation.

## Binary and delimited spreadsheets

The XLSB reader consumes bounded BIFF12 records in the worker, producing the same logical row events as the XML reader. The worker resolves binary styles and string runs before it visits sheets. Tables and saved pivot regions use the existing style model. The CSV/TSV reader incrementally decodes text, keeps quoted field state across buffers and emits cells directly. It never interprets formulas. Separator detection skips quoted newlines up to the selected logical header. The header starts the filter range. Preamble records remain visible. Freezing includes the preamble and falls back to scrolling if the frozen block would fill the viewport.

## Markdown

A separate worker runs the Marked lexer for GFM input. Only known tokens become DOM elements inside an isolated shadow root. The worker recognizes top-level alerts and footnotes. HTML is tokenized into allowlisted tags and attributes without constructing a live HTML parser. The highlighter returns source ranges with a 131,072 UTF-16 code unit cap per block, 5,000 ranges per block and 20,000 per document. Unknown languages and large blocks remain plain text. The worker terminates on success, cancellation or failure. Heading links navigate inside the preview. Each instance owns its IDs. The renderer resolves links against the source URL or an explicit base. Local files have no implicit base. Images may use user-provided blobs, supported raster data or HTTP(S) URLs on the base origin. Additional network origins require explicit opt-in. Abort and disposal release object URLs. The outline and theme can change without another worker pass.

## Scoped styles

Markdown and delimited grids each attach an open shadow root. Application classes extend the internal article or grid frame and trusted CSS is set as style text in that root. The Markdown defaults are in a CSS layer so application selectors can override them. React updates presentation independently of parsing, preserving the current view. External CSS can still affect inherited properties. Shadow DOM does not restrict network requests made by application CSS.

## Extension points

| Format | Layout model | Reuse |
| --- | --- | --- |
| Word | paginated paragraphs and tables | package relationships, font metrics |
| PowerPoint | fixed slide coordinates | package relationships, geometry, SVG |
| PDF | page display lists | viewport, resource lifecycle |

Add an independent model and renderer per format. Register a plugin with its own type identifiers. Keep sheet commands out of DocumentView. See [preview API](preview-api.md) for the implemented engines.

## Text

Core dispatches to a streaming plugin before buffering. An instance worker owns decoding and a sparse index with bounded decoded blocks. Local slices and validated HTTP ranges recover evicted data. Without reliable random access the worker retains only a limited preview. A virtual viewport maps measured rows onto capped scroll extents, with a separate full-height gutter and a bounded set of measured heights. Text is assigned via textContent.

## Shared Office resources

The existing OOXML layer already handles limited ZIP inflation, SAX XML parsing, relationship resolution and encrypted input checks. Spreadsheet content dispatch and binary sheet records remain format-specific. resources.ts shares theme palettes, tint, unit conversions, font fallback, validated external links and cached per-part relationship maps. DrawingML and chart caches feed independent fixed-slide and grid layout code. Do not dereference external Office relationships when loading a part.

## Word

The worker resolves WordprocessingML styles, numbering, sections and relationships. Only typed content and local PNG/JPEG bytes pass to the viewer. A Shadow DOM renderer measures section columns at the original scale, splits overflowing runs with DOM ranges, and moves connected table row groups together. Zoom follows layout. The viewer releases image URLs on destruction. All pages are mounted.
