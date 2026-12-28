# DocMonocle development

- Apply the preview goals in docs/architecture.md. Review Office content and key visual relationships for correctness. Aim for exact PDF pages except for unavoidable font substitution.
- Track open work in TODO.md and active work in PROGRESS.md. Remove completed entries from both. Keep durable validation evidence in docs/.
- Keep framework code in adapters. Preserve the read-only source and sheet-local view state.
- Follow docs/architecture.md for plugin boundaries. Keep file parsing off the UI thread.
- Run npm ci and npx playwright install chromium on a fresh checkout, then npm test. Use CHROMIUM_PATH for an existing browser.
- For rendering changes inspect the playground with sample.xlsx. Distinguish browser smoke tests from Excel reference comparisons.
- Update both README files for public API changes. Keep generated dist output out of Git.
- For text, preserve streaming and the distinction between an attached viewport and a completed read. Run node --test tests/text-benchmark.mjs separately with at least 1.1 GiB free. Keep byte checkpoints decoder-safe and the mounted row count bounded.
- Keep PDF.js and its matching worker outside the initial JavaScript bundle. Ship the local resource tree with its licenses and test URLs under a subpath. Keep browser-owned PDF controls separate from enhanced features. Recheck the upstream advisories on upgrades.
- PPTX uses an independent worker and fixed slide coordinates. Use saved chart caches only. Compare the thumbnail and active rendering together. Unsupported objects must identify the affected area.
