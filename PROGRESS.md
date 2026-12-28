# Work in progress

## Preview implementation

Scope stops before DOCX. See TODO.md for open acceptance work.

PPTX worker, fixed-coordinate preview and demo are implemented. Chromium tests pass for saved chart values, unsupported chart notices, table, picture, hidden slide and navigation. Next: optional PDF.js, offline assets, configuration, tests and final regressions. Keep the open fidelity checks in TODO.md.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
