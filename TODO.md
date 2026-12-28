# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Streaming text acceptance

- [ ] Verify peak browser memory, strong ETag HTTP range recovery, late fonts, rounded frames and accessibility across engines. Extend coverage of fixed and automatic gutter widths, copy, dynamic styles and oversized numbers.
- [ ] Preserve horizontal continuity, exact tab stops and copy across separately displayed segments of extremely long unwrapped lines. Test pathological line lengths and mixed fonts.
- [ ] Deferred: syntax highlighting, live tail, whole-file search, folding and diagnostics.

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

### Configuration follow-up

- [ ] Finish automatic engine selection and runtime configuration in the enhanced viewer. Verify native fallback on mobile and with damaged and encrypted files.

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
