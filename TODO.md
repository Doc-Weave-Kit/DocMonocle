# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## 1. Streaming plain-text preview (first implementation task)

- [ ] Add read-only plain-text preview to existing React/Core entry points and format detection; support TXT and LOG initially, with explicit text-format override for other textual extensions. Never misclassify existing Markdown/CSV/Office formats or arbitrary binary data.
- [ ] Support large local File/Blob and remote HTTP responses, using incremental byte reads (Blob.stream/slice, Fetch ReadableStream) rather than reading the entire source into a string. Preserve compatibility with existing in-memory source types; distinguish those from genuinely streamed inputs.
- [ ] Display the first available text as soon as decoded; progressively append/index subsequent chunks without waiting for EOF. Show nonblocking loading progress (bytes read, total if known, lines discovered), completion, cancellation and partial-read failure state. Unknown Content-Length must not imply completion.
- [ ] Expose typed text appearance options using existing prop conventions; proposed API:
```ts
const textOptions = {
  fontFamily: "monospace",
  fontSize: 14,       // CSS px
  color: "#24292F",  // body text color; default follows viewer theme
  backgroundColor: "#FFFFFF", // body background; default follows viewer theme
  bold: false,
  italic: false,
  lineSpacing: 4,     // extra CSS px between rendered lines
  wrap: true,        // default: automatic wrapping
  padding: 12,       // body only: CSS px or { top, right, bottom, left }
  tabSize: 4,        // number of space advances per tab stop (CSS tab-size)
  lineNumbers: {
    visible: false,      // default: hidden; true/false shorthand also supported
    fontFamily: "monospace",
    fontSize: 12,        // CSS px
    color: "#999999",
    bold: false,
    italic: false,
    textAlign: "right",  // left | center | right
    paddingLeft: 12,
    paddingRight: 10,
    backgroundColor: "transparent",
    minDigits: 3,
    width: "auto",       // auto | fixed CSS px; includes padding and separator
    startFrom: 1,
    sticky: true,        // pinned on horizontal scroll
    selectable: false,
    separator: {
      visible: true,
      color: "#DDDDDD",
      width: 1,
      style: "solid",    // solid | dashed | dotted
      gap: 12           // separator-to-text gap; retained when line is hidden
    }
  }
};
```
- [ ] Support runtime appearance changes without re-fetching or decoding the entire file. Validate values; preserve current logical line/scroll anchor where practical. Use horizontal scrolling when wrap is disabled; preserve whitespace, tabs, blank lines and original text, including trailing whitespace. Display line numbers for logical source lines (1-based), not visual wrapped fragments.
- [ ] Expose independent body color and backgroundColor options, accepting safe CSS color values (including transparent for background). When omitted, inherit existing viewer theme colors; the example values above illustrate a light theme, not hardcoded defaults. Apply the body background across the entire body pane including padding, empty space and loading/virtualized areas, independently of gutter background and separator styling. A transparent gutter may reveal the underlying viewer background; do not automatically override explicit gutter colors. Apply runtime color changes through scoped styles/CSS variables without rereading, re-decoding, rebuilding the line index or invalidating layout measurements. Test light/dark themes, independent gutter/body colors, transparent background, invalid values, empty and large files, and runtime changes. Add demo controls and bilingual documentation.
- [ ] Support independent body padding as a single nonnegative finite CSS pixel value or per-side object (top/right/bottom/left; omitted sides use the documented default). Proposed default: 12 px on all sides. Zero is valid. Padding applies only to the text content, not to the gutter or full-height separator. Top/bottom padding contributes to scrollable content extent once, never per row; gutter numbers stay aligned with the padded body baseline. Left padding is additive with separator.gap when gutter is visible; when gutter is hidden, only body padding remains. Document this explicitly and allow either value to be zero.
- [ ] Support configurable tabSize (positive integer, default 4) using CSS tab-size or equivalent tab-stop layout. Tabs advance to the next stop from the logical text line origin, not a fixed replacement of every tab with N spaces; preserve literal tab characters for selection/copy and streaming offsets. Apply consistent tab measurement to wrapped/unwrapped layout and segmented long lines, including proportional fonts and non-ASCII text. Changing tabSize or body padding must update affected layout/height caches and preserve the logical scroll anchor, without rereading or re-decoding the source.
- [ ] Test scalar/per-side/zero body padding, additive separator gap, gutter-hidden layout, tabs at different columns and chunk boundaries, copy preservation, tab size changes, wrapping and horizontal scrolling, and continuous separator contact with both frame borders for empty/short/large files, rounded corners, loading and resized viewports. Add controls/examples to the demo and bilingual docs.
- [ ] Replace the preliminary showLineNumbers flag with a typed boolean-or-object lineNumbers API (not yet shipped); omitted/false hides the gutter, true uses defaults with visible=true, and an object supports partial configuration with explicit visible override (object implies visible=true unless specified otherwise). Normalize once, validate finite nonnegative CSS dimensions, font sizes, safe colors, alignment, integer minDigits and safe integer startFrom. Keep all text and gutter styles independently configurable.
- [ ] Build an internal reusable Gutter renderer, not a separate public component. Define paddingLeft as gutter leading space, paddingRight as space between number and separator, separator.width as stroke thickness, and separator.gap as trailing space to body text. Hiding only the separator removes its stroke width but preserves the configured gap; hiding the whole gutter removes its width, padding and gap. Draw one continuous separator from the inner edge of the top preview border to the inner edge of the bottom preview border, touching both without gaps, even with body padding, empty content, short files, loading states or virtualized scrolling. If the outer border is hidden, span the full viewport height. Keep separator and gutter outside the padded body; clip correctly at rounded outer corners and avoid double borders. Solid lines must visibly join both borders; dashed/dotted styles retain their pattern within the same full-height span. Outer viewer padding remains independent and must not interrupt the separator inside the preview frame.
- [ ] Display one number per logical source line, including blank lines, starting at startFrom; wrapped continuations have no number. Align numbers with the first text baseline, including differing font sizes/families; gutter must not determine body row height. Define clipping for oversized numbers so neighboring rows are never obscured.
- [ ] Measure numeric glyph widths for the configured font (prefer tabular numerals when supported), reserve minDigits and grow automatic width only at digit-count transitions or relevant font/style changes, including late font load; account for custom startFrom. Fixed width must not grow; clip overflowing numbers without affecting text. Preserve logical scroll anchor when gutter width changes and invalidate wrapped-height caches only when effective text width or text metrics change.
- [ ] Keep gutter pinned during horizontal scrolling by default; sticky=false permits it to scroll with text. Synchronize vertical positioning with the virtualized body, including partial rows, wrapped lines and segmented scrolling for very large files. Line numbers must be computed from logical indices without per-line storage; render only visible rows plus bounded overscan. When hidden, bypass gutter DOM, glyph measurements and rendering work entirely.
- [ ] Exclude line numbers from ordinary text selection/copy by default; selectable=true explicitly enables selecting the number text. Preserve accessibility (decorative numbers hidden from assistive technology by default) and original text copy semantics for wrapped lines. Runtime gutter configuration must not restart source loading or invalidate unrelated decoding/index caches.
- [ ] Extend the text demo and tests to cover boolean shorthand, independent styles, all alignments, zero padding/gap, separator visibility/color/width/styles, automatic digit growth (999 to 1000 and custom offsets), fixed width overflow, wrapping, baseline alignment, oversized number fonts, sticky horizontal scrolling, copy behavior, accessibility, runtime updates and the disabled fast path. Document default values and include simple/full examples in English and Chinese. Defer folding markers, diagnostics and search decorations; keep the internal gutter extensible without speculative public APIs.
- [ ] Decode incrementally with TextDecoder (streaming mode and final flush), default UTF-8, BOM-aware UTF-8/UTF-16 and explicit encoding override; handle split multibyte characters, split CRLF, LF/CR, missing final newline and decoding errors. Never silently discard bytes.
- [ ] Virtualize visible lines plus bounded overscan; support variable-height wrapped lines, measured-height caching and stable scroll anchoring. Limit DOM nodes and per-frame work. Handle extremely long lines by segmenting visible text without silently truncating source content; avoid pathological layout stalls.
- [ ] Bound decoded-text caches, indexing memory and pending work; use sparse byte-offset checkpoints with decoder-safe boundaries for seekable inputs (Blob and verified HTTP byte ranges). Re-read evicted chunks on demand. Do not retain every decoded line or per-line DOM node in memory. For non-seekable streams, use bounded temporary storage when available or clearly disclose a limited history/preview policy; do not promise unlimited backward seeking without storage. Handle storage quota failures and range/encoding limitations.
- [ ] Apply backpressure, batched rendering and cooperative yielding or worker indexing as appropriate; support AbortSignal, source replacement and unmount cleanup (readers, workers, temporary storage and caches). Do not allow stale reads to update a new preview.
- [ ] Render text as text, never HTML; maintain Shadow DOM and existing style customization policy. No external requests or active content originating from text.
- [ ] Add a demo with font, size, bold, italic, line spacing, wrap and line-number controls, large text streaming and progress. Add tests for early visible content, chunk boundaries, encodings, long lines, whitespace, wrap toggling, line numbering, seeking, cancellation, memory and bounded DOM. Benchmark representative 100 MB and 1 GB local fixtures without asserting unlimited file size; record measured results and browser limits.
- [ ] Update English/Chinese docs and AI guidance. Defer syntax highlighting, live tail/follow mode and whole-file search to a later iteration unless separately approved.

## Development order (after streaming text)

The following is the execution order, not a claim that work is complete. Existing acceptance work and deferred extensions remain tracked below.

| Stage | Work | Relative complexity |
| --- | --- | --- |
| 1 | Streaming plain-text preview (section 1 above; first) | Medium |
| 2 | Extract reusable OOXML infrastructure from existing Excel implementation | Medium |
| 3 | Native PDF preview | Low |
| 4 | Basic static PPTX preview | Medium–high |
| 5 | Advanced PPTX shapes, charts and master/layout/theme fidelity | High |
| 6 | Lazy PDF.js enhanced preview | Medium |
| 7 | DOCX rich text and continuous layout | High |
| 8 | DOCX pagination and cross-page tables | Very high |
| 9 | DOCX floating objects and complex layout | Very high |

For each stage, add fixtures, tests and demo coverage, commit completed coherent work, remove completed TODO items, and record tests, blockers and next steps in PROGRESS.md. Share resource, typography, theme and DrawingML primitives, not a single layout engine for Excel, Word and PowerPoint.

## 2. Shared OOXML infrastructure

- [ ] Audit existing ZIP/XML/relationship/content-type/theme/chart/drawing code before extracting reusable primitives. Preserve Excel behavior and avoid speculative abstractions.
- [ ] Add shared resource resolution, unit/coordinate conversions, font fallback, safe external link handling and diagnostics; keep format-specific layout models separate. Validate with existing Excel tests.

## 3–9. Document preview work

### PPTX (stages 4–5)

- [ ] Parse presentation, slides, masters, layouts, themes, placeholders and inheritance; respect slide dimensions, ordering and hidden slides.
- [ ] Render saved static slide content at fixed coordinates: rich text, images, shapes, transforms, groups, stacking, clipping and links; support thumbnails and navigation.
- [ ] Improve DrawingML shapes, fills, gradients, shadows, tables and charts using saved caches where available; support master/layout fidelity and provide in-place English diagnostics for unsupported content. Defer animation and active media.

### DOCX (stages 7–9)

- [ ] Parse document, styles, numbering, relationships, sections and themes; render rich text, paragraphs, lists, images and links in continuous layout.
- [ ] Add page layout, sections, margins, headers/footers, breaks, page numbering, tables, merged cells and repeated headers; implement pagination with explicit font/compatibility limitations.
- [ ] Add floating images, text wrapping, text boxes, multi-column layout, footnotes, bookmarks and saved field results; warn on unsupported content rather than silently omitting it. Defer macros and complex active objects.

## PDF preview (stages 3 and 6)

### Scope and architecture

- [ ] Add read-only PDF preview to the existing DocMonocle public entry points. Native browser preview is included by default; do not create three separate entry points.
- [ ] Add PDF.js as an internally managed, lazy-loaded enhancement. DocMonocle maintainers select, pin and update a compatible, security-reviewed version; consumers do not install, import, register or select PDF.js themselves.
- [ ] Keep PDF.js and its worker/resources out of the initial bundle. Ship matching local assets for offline deployment; no CDN or external network requests by default.
- [ ] Reuse existing React/Core format detection, Shadow DOM, resource lifecycle, build and demo conventions. Preserve existing formats.
- [ ] Do not implement a custom PDF parser or editor in this phase.

### P0 — Configuration and capabilities

- [ ] Add typed PDF options to existing viewer API; names below are proposed and may be aligned with existing conventions.
- [ ] Default engine: native. Explicit pdfjs enables enhanced preview; optional auto mode selects enhanced preview when required capabilities or unsupported native environments justify it. Never silently load PDF.js in explicit native mode.

```ts
const pdfOptions = {
  engine: "native", // native | pdfjs | auto
  showToolbar: true,
  showBorder: true,
  showPageBorder: true,
  showThumbnails: false,
  showBookmarks: false,
  showAttachments: false,
  showSidebar: true,
  padding: 16, // CSS px or { top, right, bottom, left }
  pageGap: 12,
  initialPage: 1,
  initialZoom: "fit-width" // positive scale | fit-width | fit-page | actual-size
};
```

- [ ] Independently configure menu/toolbar, outer border, page border, thumbnails, bookmarks, attachments, sidebar, padding and page gap. Support zero padding and per-side values. Proposed defaults above are not mandated except native engine.
- [ ] Support initial sidebar panel, optional sidebar width, zoom bounds and responsive layout. Hide empty panels and collapse sidebar when all panels are disabled.
- [ ] Allow runtime UI configuration changes without reopening the PDF where feasible. Maintain Shadow DOM isolation and existing style customization mechanisms.
- [ ] Report actual backend, supported capabilities, warnings, and requested versus effective UI state. Hiding panels is not access control and must not modify PDF contents.

### P1 — Native backend (default)

- [ ] Detect PDF by MIME, extension and bounded signature detection; accept existing file input types.
- [ ] Embed via iframe/object with managed Blob URLs. Support remote sources under existing source policy.
- [ ] Apply outer container border and padding reliably. Use URL fragments for initial page, zoom, native toolbar and navigation hints where supported.
- [ ] Explicitly document that browser-owned toolbar, thumbnails, bookmarks, attachment UI, live zoom, current page and search cannot be reliably controlled. Do not claim that hiding DocMonocle controls hides browser controls. Page border and page gap inside native viewer are not reliably controllable.
- [ ] Disable unsupported custom controls and avoid misleading duplicate toolbars. Provide English capability warnings when requested controls cannot be honored.
- [ ] Use navigator.pdfViewerEnabled as a hint only; iframe load does not prove rendering success. Provide open-in-new-tab/download or explicit enhanced preview fallback, especially on mobile.
- [ ] Clean up Blob URLs and resources on replacement/unmount. Handle unavailable, corrupt and encrypted inputs as far as native capabilities allow.

### P2 — Lazy PDF.js backend

- [ ] Select a supported stable PDF.js version during implementation, review security advisories, browser targets, license and worker compatibility; pin exact version and lockfile.
- [ ] Dynamically import only when enhanced backend is selected; bundle compatible worker, CMaps, standard fonts and other required assets locally. Verify package distribution, offline installation and CSP compatibility; include license/NOTICE where required.
- [ ] Deduplicate concurrent module loads, handle load failures with actionable English messages and safe fallback; avoid silently switching if enhanced capabilities are required.
- [ ] Render pages using Canvas with text and annotation layers. Honor rotation, crop boxes, mixed page sizes, embedded fonts, transparency, vector graphics and images.
- [ ] Implement zoom in/out, numeric zoom, fit width/page, actual size, page navigation, continuous scroll, rotation, text selection, search and fullscreen where supported.
- [ ] Preserve page/scroll anchor across zoom and resize. Use device pixel ratio with bounded canvas dimensions and memory budgets.

### P3 — Custom viewer and navigation

- [ ] Implement configurable DocMonocle toolbar and independent thumbnail, bookmark and attachment panels. No hardcoded requirement to display toolbar or sidebar.
- [ ] Thumbnails: lazy render visible items, bounded cache, selected page highlighting and click-to-jump; cancel stale renders.
- [ ] Bookmarks: read outline, preserve nesting, expand/collapse, resolve named/explicit destinations, honor destination page/position/zoom where appropriate, handle external links safely.
- [ ] Attachments: enumerate embedded files and supported file-attachment annotations, display safe names and sizes, explicit download and optional preview using existing DocMonocle format registry. Deduplicate appropriately and avoid extracting hidden panels eagerly.
- [ ] Attachment preview must respect recursion, file count, byte and resource limits; unsupported types offer download rather than unsafe execution.
- [ ] Support keyboard navigation, focus management, accessible labels, loading/error/password states and empty-panel states.
- [ ] Provide typed methods/events for supported page, zoom, outline, attachment, search, cancellation and disposal operations; native capabilities must remain accurately restricted.

### P4 — Performance, security and lifecycle

- [ ] Virtualize page rendering; prioritize visible and nearby pages, reserve page geometry to prevent layout jumps, lazy-load thumbnails and metadata.
- [ ] Use worker parsing and bounded render concurrency; cancel stale jobs on zoom, source change or unmount. Release render tasks, document/loading tasks, workers, canvases, caches and Blob URLs.
- [ ] Guard against oversized documents, decompression/resource exhaustion, extreme page dimensions, excessive attachments and recursive preview; configurable limits with English warnings.
- [ ] Never execute PDF JavaScript, launch actions or embedded executable content. Disable scripting/eval where supported, block unsolicited external requests, sanitize external URLs and attachment names, and require explicit user interaction for external navigation/download.
- [ ] Support password prompts without logging or retaining passwords unnecessarily. Native password handling remains browser-owned.
- [ ] Preserve saved visual content; report unsupported features rather than silently removing them. No editing, signing, OCR, form submission or automatic execution in this phase.

### P5 — Verification and release

- [ ] Add tests for configuration normalization, format detection, capability negotiation, lazy-load boundaries, lifecycle cleanup, fallback, URL sanitization and attachment limits.
- [ ] Add PDF fixtures for mixed page dimensions, rotation, bookmarks, named destinations, embedded attachments, page attachment annotations, password protection, malformed files, embedded fonts, multilingual text, images and vector graphics.
- [ ] Test rendering against reference screenshots and real PDFs, including PdfWeave output. Test large documents for first-page latency, scrolling, memory, cancellation and repeated mount/unmount.
- [ ] Test desktop Chrome/Edge/Firefox/Safari and mobile Safari/Android browsers where available; explicitly record untested environments and native limitations.
- [ ] Add demo controls for all configuration flags, native/pdfjs/auto selection, minimal borderless zero-padding preview, full viewer, and attachment preview.
- [ ] Verify initial JS bundle does not eagerly include/load PDF.js or its worker and enhanced preview works offline.
- [ ] Update English README, Chinese README, API docs, browser capability matrix, deployment instructions, dependency/license notices and AI guidance.
- [ ] During implementation, commit each completed coherent item, remove completed TODO items, and update PROGRESS.md with tests, blockers and next steps.

### Deferred

Custom PDF engine; editing, digital signatures, OCR, advanced multimedia and active PDF scripting.

## Existing open work (preserved)

### XLSB acceptance

- [ ] Compare advanced conditional formats, sparkline layouts and pivot styles in paired desktop Excel exports. See [validation](docs/validation.md) for tested subsets.

### Deferred Markdown extensions

- [ ] Evaluate optional math and Mermaid renderers separately from the offline core.
