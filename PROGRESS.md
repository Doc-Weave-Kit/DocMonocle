# Work in progress

## Markdown preview

Resume at the first remaining step. Keep the spreadsheet review below intact. Use the latest main commit and run `npm test` after rebuilding. Move verification evidence into docs/validation.md as steps finish.

1. Update the demo with theme switching, an example image, a footnote and an expandable HTML section. Test mobile layout and local files with adjacent images.
2. Run the full suite, inspect sample.xlsx and the Markdown demo, then publish and verify Pages and the offline package. See docs/validation.md for regression coverage.

Math and Mermaid rendering are deferred because neither engine ships with this project. Keep the original content readable.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
