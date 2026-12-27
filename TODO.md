# Roadmap

See [PROGRESS.md](PROGRESS.md) for checkpoints, test evidence, known limits and resumption steps. Preserve the saved state. Warn when preview fidelity cannot be guaranteed.

## P0 · Excel preview

- [x] P0.1 Conditional formatting. Comparisons, text rules, color scales, data bars, icon sets, priority and stopIfTrue.
- [x] P0.2 Row and column outlines. Saved state, nested groups, expand and collapse without breaking filters.
- [x] P0.3 Excel Tables. Built-in styles, headers, banding, totals, emphasized columns.
- [x] P0.4 PivotTables. Saved report ranges, header and total styles, row and column bands. No refresh.
- [x] P0.5 Font and dimension calibration. Normal style, point and pixel rounding, explicit and default geometry, zoom checks.
- [x] P0.6 Large-file performance and memory. Reproducible fixtures, timing, memory and DOM measurements.
- [x] P0.7 Consistent English fallback notices for unsupported content, incomplete ranges and resource limits.

## P1 · After P0

- [x] P1.1 Sparklines, including line, column and win/loss.
- [x] P1.2 Waterfall charts.
- [x] P1.3 Comments and notes.
- [x] P1.4 Shapes, text boxes and arrows.
- [x] P1.5 Multi-level category axis layout.
- [x] P1.6 Internal workbook hyperlink navigation.
- [x] P1.7 Rich text layout, including wrapped mixed-font runs.
- [x] P1.8 Optional worksheet page break lines only. Print preview excluded.

## Excel completion

- [x] Keyboard navigation, directional range selection and zoom.
- [ ] Lazy worksheets with safe cross-sheet chart and sparkline references.
- [ ] Real SheetWeave reports, drawing and high-cardinality filter benchmarks.
- [ ] Excel visual reference comparisons and reproducible desktop capture.

## Excel fidelity

- [ ] Compare chart geometry and labels against desktop Excel reference images. Extend date axes, multi-level category labels, custom themes and trendlines.

- [ ] Capture reference Excel screenshots on matched fonts, scaling and OS. Compare dimensions, text clipping, wrapping, merged borders and frozen panes.
- [ ] Improve automatic heights, rich text wrapping, rotated text, pattern fills, table themes and conditional formats.
- [ ] Extend saved filters to date groups, custom conditions and top values. Validate mixed hidden and filtered rows across Excel producers.
- [ ] Test SheetWeave reports, embedded drawings and high-cardinality filters with measured memory and frame times.
- [ ] Explore lazy sheet loading, a paged row store and viewport recycling. Improve screen reader navigation.

## Other formats and adapters

- [ ] Word, PowerPoint, PDF and Markdown plugins with separate layout models.
- [ ] Vue and AngularJS adapters for the existing native lifecycle.
