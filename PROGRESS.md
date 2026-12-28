# Work in progress

## Preview implementation

Scope stops before DOCX. See TODO.md for open acceptance work.

The implementation pass covers text, shared OOXML, native and enhanced PDF, and static PPTX. DOCX remains deferred by request. See [validation](docs/validation.md#preview-verification-on-2026-12-28) for the completed checks. All 48 tests passed, plus 10 focused tests on each of Firefox and WebKit. The 100 MiB and 1 GiB text benchmark and offline installation passed.

Resume at the remaining text, PowerPoint and PDF acceptance items in [TODO.md](TODO.md). The highest-value checks are long unwrapped lines across segment boundaries, real PowerPoint master/layout comparisons and native mobile PDF behavior. Do not infer device acceptance from a desktop engine run. No code step is running after this checkpoint.

## Excel manual review

Browser checks and paired parser results are recorded in [validation](docs/validation.md). Desktop Excel comparison remains open. Include rotated and mixed-font text, pattern fills, date scales and linear trends. Compare a hand-hidden row that also falls outside an active filter. Verify binary pivot views, chart labels and sparkline axes against saved Excel output without refreshing source data.

The maintainer will review the [workbooks and checklist](tests/fixtures/README.md) in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). Compare saved content and the relationships between text, labels, lines and data. Use the [preview goals](docs/architecture.md#preview-goals) to decide which differences need a fix.

For each open defect, record the workbook, sheet, cell or object, action, expected result and observed result. Include zoom and font details if they affect reproduction. Remove the entry after verification. Keep future work in [TODO.md](TODO.md).
