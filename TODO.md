# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Streaming text acceptance

- [ ] Verify peak browser memory, strong ETag HTTP range recovery, late fonts, rounded frames and accessibility across engines. Extend coverage of fixed and automatic gutter widths, copy, dynamic styles and oversized numbers.
- [ ] Preserve horizontal continuity, exact tab stops and copy across separately displayed segments of extremely long unwrapped lines. Test pathological line lengths and mixed fonts.
- [ ] Deferred: syntax highlighting, live tail, whole-file search, folding and diagnostics.

## Document preview acceptance

### PPTX fidelity checks
- [ ] Compare complex masters, placeholder inheritance, nested transforms, numbering, autofit and table themes with saved desktop PowerPoint exports. Extend unsupported custom paths, connectors and effects based on those comparisons. Keep animation and active media deferred.

### DOCX (stages 7–9)

- [ ] Parse document, styles, numbering, relationships, sections and themes; render rich text, paragraphs, lists, images and links in continuous layout.
- [ ] Add page layout, sections, margins, headers/footers, breaks, page numbering, tables, merged cells and repeated headers; implement pagination with explicit font/compatibility limitations.
- [ ] Add floating images, text wrapping, text boxes, multi-column layout, footnotes, bookmarks and saved field results; warn on unsupported content rather than silently omitting it. Defer macros and complex active objects.

## PDF acceptance

- [ ] Validate encrypted, malformed and large PDFs, mixed-script text, named destinations, annotation attachments and repeated mounting. Compare reference screenshots and measure first-page latency, cancellation and memory.
- [ ] Verify native fallbacks and enhanced controls on real Edge, Safari, iOS and Android. Record browser-specific differences in docs/validation.md.
- [ ] Check offline tarball installation and deployment under a project subpath, including CSP and optional assets. Verify attachment limits, runtime controls and error recovery.

### Deferred

Custom PDF engine; editing, digital signatures, OCR, advanced multimedia and active PDF scripting.

## Existing open work (preserved)

### XLSB acceptance

- [ ] Compare advanced conditional formats, sparkline layouts and pivot styles in paired desktop Excel exports. See [validation](docs/validation.md) for tested subsets.

### Deferred Markdown extensions

- [ ] Evaluate optional math and Mermaid renderers separately from the offline core.
