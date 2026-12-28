# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Streaming text acceptance

- [ ] Profile peak memory across browsers and check late fonts, rounded corners, fixed and automatic gutter widths, accessibility and oversized number glyphs.
- [ ] Improve exact horizontal continuity, tab stops and selection across separate segments of very long unwrapped lines. Test mixed fonts.
- [ ] Deferred: syntax highlighting, live tail, whole-file search, folding and diagnostics.

## Document preview acceptance

### PPTX fidelity checks
- [ ] Compare complex masters, placeholder inheritance, nested transforms, numbering, autofit and table themes with saved desktop PowerPoint exports. Extend unsupported custom paths, connectors and effects based on those comparisons. Keep animation and active media deferred.

### DOCX fidelity checks

- [ ] Compare saved Word exports with the preview for font fallback, mixed scripts, table themes, oversized merged rows and headings kept with following paragraphs.
- [ ] Improve exact floating positions, wrapping contours, continuous section breaks, balanced columns, per-page footnotes and custom page numbering. Check large files and late font loads.
- [ ] Extend coverage for alternate image formats, equations and embedded drawings. Active objects and macros stay disabled.

## PDF acceptance

- [ ] Extend reference comparisons for mixed scripts, named destinations, unusual PDF page boxes, malformed structure and attachment annotations. Measure peak memory under sustained large-document scrolling and cancellation.
- [ ] Validate native fallback and enhanced controls on real Edge, desktop Safari, iOS and Android. Record browser-specific differences in docs/validation.md.
- [ ] Exercise strict deployment policies, image decoder fallback and error recovery for missing resources in production hosting.

### Deferred

Custom PDF engine; editing, digital signatures, OCR, advanced multimedia and active PDF scripting.

## Existing open work (preserved)

### XLSB acceptance

- [ ] Compare advanced conditional formats, sparkline layouts and pivot styles in paired desktop Excel exports. See [validation](docs/validation.md) for tested subsets.

### Deferred Markdown extensions

- [ ] Evaluate optional math and Mermaid renderers separately from the offline core.
