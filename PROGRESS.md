# Work in progress

## Preview implementation

Scope stops before DOCX. See TODO.md for open acceptance work.

Enhanced PDF is wired through the existing React/Core entry points with same-origin assets. Chromium and Firefox exercised all three new preview formats and the dependency audit reported no findings. Next: cross-engine checks, large-file and resource lifecycle tests, offline packaging, full regression and demo verification. See docs/validation.md for evidence.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
