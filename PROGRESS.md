# DocMonocle · Excel preview progress

Baseline is main at 9f9b3f8. The [roadmap](TODO.md) defines P0 and P1. Finish P0 before P1. Preserve read-only snapshots and reject encrypted files. Mark a task complete only with test evidence and record remaining fidelity limits.

## Resume

1. Read this file, TODO.md and AGENTS.md. Check the latest main commit and working tree before editing.
2. Run npm ci on a fresh checkout and npx playwright install chromium, or set CHROMIUM_PATH. Run npm test.
3. Continue the first open P0 item. Update this file in the same commit as each checkpoint. Do not overwrite unrelated changes.
4. Rebuild and smoke-test the demo, then deploy playground/dist to gh-pages and check the live assets.

## Next

Continue P0.3 and P0.4, then finish all remaining P0 and P1 items.

## Verification log

- Baseline v0.2.0 had 13 passing tests. No desktop Excel screenshot comparison has been performed.
- P0.1 · npm test passed 15 tests. Inspected the Formats tab in Chromium. Numeric literals, common text tests, two/three-color scales, classic data bars, arrows, lights and symbols use priority and stopIfTrue. Cached values only. Unsupported formulas and incomplete scales issue a notice. Icons and solid bar fills approximate Excel, including no x14 gradient or negative axis support.
- P0.2 · 16 tests passed. Inspected nested controls in Chromium. Parent toggles retain child state and respect filters. Manually hidden details inside a saved collapsed group can be ambiguous.
