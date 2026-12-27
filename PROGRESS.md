# DocMonocle · Excel preview progress

Baseline is main at 9f9b3f8. The [roadmap](TODO.md) defines P0 and P1. Finish P0 before P1. Preserve read-only snapshots and reject encrypted files. Mark a task complete only with test evidence and record remaining fidelity limits.

## Resume

1. Read this file, TODO.md and AGENTS.md. Check the latest main commit and working tree before editing.
2. Run npm ci on a fresh checkout and npx playwright install chromium, or set CHROMIUM_PATH. Run npm test.
3. Continue the first open roadmap item within the approved scope. Update this file in the same commit as each checkpoint. Do not overwrite unrelated changes.
4. Rebuild and smoke-test the demo, then deploy playground/dist to gh-pages and check the live assets.

## Next

Run the matched Windows Excel comparison in docs/excel-validation.md. The current Linux environment cannot run desktop Excel. Review measured differences, especially clipping, line breaks and chart layout. Keep other document formats and adapters outside this round.

## Verification log

- Baseline v0.2.0 had 13 passing tests. No desktop Excel screenshot comparison has been performed.
- P0.1 · npm test passed 15 tests. Inspected the Formats tab in Chromium. Numeric literals, common text tests, two/three-color scales, classic data bars, arrows, lights and symbols use priority and stopIfTrue. Cached values only. Unsupported formulas and incomplete scales issue a notice. Icons and solid bar fills approximate Excel, including no x14 gradient or negative axis support.
- P0.2 · 16 tests passed. Inspected nested controls in Chromium. Parent toggles retain child state and respect filters. Manually hidden details inside a saved collapsed group can be ambiguous.
- P0.3–7 · 18 tests passed, Formats and PivotChart inspected in Chromium. Theme-aware built-in table and saved pivot styles, Normal font measurement, cumulative zoom rounding and sheet notices. Custom styles and complex pivot hierarchy formatting remain approximate. Run npm run build then node tests/benchmark.mjs. In this environment a synthetic 100,000 × 3 numeric fixture parsed in 1,584 ms / 154 MiB peak process RSS in preview and 1,574 ms / 229 MiB in full. Chromium at 1280 × 800 reached the grid in 4,171 ms, 250 grid descendants initially and 193 near row 100,000. Single runs, no desktop parity or performance guarantee. Preview still scans all worksheet XML.
- P1.1–7 · npm test passed 21 tests. The Formats demo covers three sparkline styles, notes, internal navigation, wrapped runs and a textbox. Browser fixtures exercise a single-series ChartEx waterfall and a two-level category axis. Support targets saved snapshots, visible A1 ranges and basic presets. Date-axis sparklines, grouped/freeform drawings, full threaded discussion UI and advanced typography remain limited. No desktop Excel comparison.
- P1.8 · Print preview was removed at the user's request. Only optional page break lines remain, off by default. 24 tests passed, including manual breaks, scaled page bounds, threaded comments, arrow geometry, Normal style, table totals and unavailable destinations. Inspected the Formats worksheet and page breaks in Chromium. One rectangular area is supported and automatic boundaries are estimates.
- Sheet tabs · npm test passed all 24 tests. Checked 390px and 1440px widths. Short, medium and long names measured 72, 108 and 200 CSS pixels on the mobile fixture. Labels stay within the tab, use ellipsis and preserve full text in title. Inspected the active tab after horizontal scrolling.
- Excel keyboard · 24 tests passed, including directional selection reversal, Ctrl+End on truncated data, merged Home, hidden columns, tab switching and zoom. Browser-reserved shortcuts depend on the host.
- Excel validation · npm test passed all 27 tests. Deferred worksheet inflation, first-visit parsing, races, per-tab caching, eager mode and cross-sheet sources were checked. SheetWeave fixtures and benchmark scripts are under tests. The 120,000-row first parse measured 2,188 ms / 200 MiB lazy versus 4,045 ms / 323 MiB eager. Four browser captures were compared with published examples. Windows capture is prepared but has not run. See [validation](docs/excel-validation.md).
