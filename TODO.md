# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Excel

- [ ] Investigate chart correctness with date axes, multi-level category labels, custom themes and trendlines. Check series, labels and scales against the source.
- [ ] Check automatic row heights, mixed-font wrapping and rotated text for lost or obscured content. Check pattern fills, table themes and conditional formatting when they convey meaning.
- [ ] Extend saved filters to date groups, custom conditions and top values. Check that clearing a filter preserves manually hidden rows across producers.
- [ ] Evaluate a paged row store and viewport recycling for large workbooks.
- [ ] Improve screen reader navigation.

## Excel formula hyperlinks

Resolve the following four `HYPERLINK` forms without a general formula evaluator. Reuse the existing external link checks and internal navigation. Preserve the saved display text and leave unsupported or unresolved targets non-clickable.

- [ ] Literal URL and label, e.g. `=HYPERLINK("https://example.com","详情")`. Verify with a SheetWeave formula link.
- [ ] Workbook destination, e.g. `=HYPERLINK("#Sheet2!A10","跳转")`. Test a destination on a deferred sheet.
- [ ] Target and label from cell references, e.g. `=HYPERLINK(A2,B2)`.
- [ ] Simple concatenation of text and cell references, e.g. `=HYPERLINK("https://example.com/"&A2,"详情")`.

## CSV and TSV preview

- [ ] Accept CSV and TSV in the React component and demo. Parse in the worker and reuse the grid, keyboard navigation, selection and copy behavior.
- [ ] Support comma and tab delimiters, automatic detection and explicit overrides. Handle quoted delimiters, escaped quotes, embedded newlines and trailing empty fields. Support UTF-8 with or without a BOM and selectable GBK and GB18030 decoding.
- [ ] Preserve fields as text by default, including leading zeros, long identifiers, date-like strings and formula-like text. Never evaluate CSV or TSV content as formulas.
- [ ] Offer optional headers, frozen headers, filters, automatic column widths and a row limit. Clearly indicate when the preview is truncated.

## XLSB preview

Decode binary workbook records in the worker and feed the existing Book, Sheet and Cell models. Share the SVG grid, navigation, selection and copy behavior with XLSX.

- [ ] P0 · Detect XLSB from package relationships, expose it in the component and demo, and load worksheet parts on demand. Read shared strings, cell values, cached formula results, number and date formats, common styles, row and column dimensions, merged cells, frozen panes and hidden content. Respect preview limits, reject encrypted files and never run macros or recalculate formulas.
- [ ] P1 · Support filters, outlines, tables, rich text, hyperlinks, pictures and common charts. Reuse drawing and chart readers where the parts are shared. Preserve labels, series and axes. Show a notice for unsupported charts.
- [ ] P2 · Support conditional formatting, saved PivotTable and PivotChart views, sparklines and more complex formatting. Keep saved results without refreshing data sources.
- [ ] Validate each phase with paired XLSX and XLSB exports from desktop Excel and SheetWeave. Compare values, labels, visibility and layout using the preview goals. Benchmark first load and memory on a large multi-sheet workbook.

## Future scope

- [ ] Add separate Word, PowerPoint, PDF and Markdown plugins.
- [ ] Add Vue and AngularJS adapters for the native viewer lifecycle.
