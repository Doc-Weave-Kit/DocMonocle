# Work in progress

## Preview implementation

Active scope: streaming text, shared OOXML, native PDF, static and advanced PPTX, then optional PDF.js. Stop before DOCX. Resume at the first remaining item here and check TODO.md.

- Next: add a streaming transport path to Core, text worker and virtual viewport. Preserve existing plugin loading and the buffered input limit.
- Baseline: main cae0bb8, npm ci completed. Use CHROMIUM_PATH=/usr/bin/chromium npm test. No new rendering checks yet.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
