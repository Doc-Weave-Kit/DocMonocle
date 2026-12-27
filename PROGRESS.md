# Work in progress

## Markdown preview

Resume at the first remaining step. Keep the spreadsheet review below intact. Use the latest main commit and run `npm test` after rebuilding. Move verification evidence into docs/validation.md as steps finish.

1. Extend the Markdown worker with footnotes, safe HTML tokens and offline code highlighting. Test literal code and input limits.
2. Render the outline, backlinks, highlighted code and copy controls, scoped color themes, images and relative paths. Preserve Shadow DOM styling and local-file privacy.
3. Exercise all features in the playground and Chromium, update both READMEs, run the full suite and publish the verified demo.

Math and Mermaid rendering are deferred because neither engine ships with this project. Keep the original content readable.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
