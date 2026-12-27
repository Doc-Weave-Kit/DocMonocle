# Roadmap

Keep only open work here. Use [PROGRESS.md](PROGRESS.md) for work in progress and [preview goals](docs/architecture.md#preview-goals) to judge defects.

## Excel

- [ ] Investigate chart correctness with date axes, multi-level category labels, custom themes and trendlines. Check series, labels and scales against the source.
- [ ] Check automatic row heights, mixed-font wrapping and rotated text for lost or obscured content. Check pattern fills, table themes and conditional formatting when they convey meaning.
- [ ] Extend saved filters to date groups, custom conditions and top values. Check that clearing a filter preserves manually hidden rows across producers.
- [ ] Evaluate a paged row store and viewport recycling for large workbooks.
- [ ] Improve screen reader navigation.

## Future scope

- [ ] Add separate Word, PowerPoint, PDF and Markdown plugins.
- [ ] Add Vue and AngularJS adapters for the native viewer lifecycle.
