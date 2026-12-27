# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Excel

- [ ] Investigate chart correctness with date axes, multi-level category labels, custom themes and trendlines. Check series, labels and scales against the source.
- [ ] Check automatic row heights, mixed-font wrapping and rotated text for lost or obscured content. Check pattern fills, table themes and conditional formatting when they convey meaning.
- [ ] Extend saved filters to date groups, custom conditions and top values. Check that clearing a filter preserves manually hidden rows across producers.
- [ ] Evaluate a paged row store and viewport recycling for large workbooks.
- [ ] Improve screen reader navigation.

## XLSB preview

Decode binary workbook records in the worker and feed the existing Book, Sheet and Cell models. Share the SVG grid, navigation, selection and copy behavior with XLSX.

- [ ] P0 · Detect XLSB from package relationships, expose it in the component and demo, and load worksheet parts on demand. Read shared strings, cell values, cached formula results, number and date formats, common styles, row and column dimensions, merged cells, frozen panes and hidden content. Respect preview limits, reject encrypted files and never run macros or recalculate formulas.
- [ ] P1 · Support filters, outlines, tables, rich text, hyperlinks, pictures and common charts. Reuse drawing and chart readers where the parts are shared. Preserve labels, series and axes. Show a notice for unsupported charts.
- [ ] P2 · Support conditional formatting, saved PivotTable and PivotChart views, sparklines and more complex formatting. Keep saved results without refreshing data sources.
- [ ] Validate each phase with paired XLSX and XLSB exports from desktop Excel and SheetWeave. Compare values, labels, visibility and layout using the preview goals. Benchmark first load and memory on a large multi-sheet workbook.

## Future scope

- [ ] Add separate Word, PowerPoint, PDF and Markdown plugins.
- [ ] Add Vue and AngularJS adapters for the native viewer lifecycle.
