# PDF Preview — Implementation TODO

## Scope and architecture

- [ ] Add read-only PDF preview to the existing DocMonocle public entry points. Native browser preview is included by default; do not create three separate entry points.
- [ ] Add PDF.js as an internally managed, lazy-loaded enhancement. DocMonocle maintainers select, pin and update a compatible, security-reviewed version; consumers do not install, import, register or select PDF.js themselves.
- [ ] Keep PDF.js and its worker/resources out of the initial bundle. Ship matching local assets for offline deployment; no CDN or external network requests by default.
- [ ] Reuse existing React/Core format detection, Shadow DOM, resource lifecycle, build and demo conventions. Preserve existing formats.
- [ ] Do not implement a custom PDF parser or editor in this phase.

## P0 — Configuration and capabilities

- [ ] Add typed PDF options to existing viewer API; names below are proposed and may be aligned with existing conventions.
- [ ] Default engine: native. Explicit pdfjs enables enhanced preview; optional auto mode selects enhanced preview when required capabilities or unsupported native environments justify it. Never silently load PDF.js in explicit native mode.

```ts
const pdfOptions = {
  engine: "native", // native | pdfjs | auto
  showToolbar: true,
  showBorder: true,
  showPageBorder: true,
  showThumbnails: false,
  showBookmarks: false,
  showAttachments: false,
  showSidebar: true,
  padding: 16, // CSS px or { top, right, bottom, left }
  pageGap: 12,
  initialPage: 1,
  initialZoom: "fit-width" // positive scale | fit-width | fit-page | actual-size
};
```

- [ ] Independently configure menu/toolbar, outer border, page border, thumbnails, bookmarks, attachments, sidebar, padding and page gap. Support zero padding and per-side values. Proposed defaults above are not mandated except native engine.
- [ ] Support initial sidebar panel, optional sidebar width, zoom bounds and responsive layout. Hide empty panels and collapse sidebar when all panels are disabled.
- [ ] Allow runtime UI configuration changes without reopening the PDF where feasible. Maintain Shadow DOM isolation and existing style customization mechanisms.
- [ ] Report actual backend, supported capabilities, warnings, and requested versus effective UI state. Hiding panels is not access control and must not modify PDF contents.

## P1 — Native backend (default)

- [ ] Detect PDF by MIME, extension and bounded signature detection; accept existing file input types.
- [ ] Embed via iframe/object with managed Blob URLs. Support remote sources under existing source policy.
- [ ] Apply outer container border and padding reliably. Use URL fragments for initial page, zoom, native toolbar and navigation hints where supported.
- [ ] Explicitly document that browser-owned toolbar, thumbnails, bookmarks, attachment UI, live zoom, current page and search cannot be reliably controlled. Do not claim that hiding DocMonocle controls hides browser controls. Page border and page gap inside native viewer are not reliably controllable.
- [ ] Disable unsupported custom controls and avoid misleading duplicate toolbars. Provide English capability warnings when requested controls cannot be honored.
- [ ] Use navigator.pdfViewerEnabled as a hint only; iframe load does not prove rendering success. Provide open-in-new-tab/download or explicit enhanced preview fallback, especially on mobile.
- [ ] Clean up Blob URLs and resources on replacement/unmount. Handle unavailable, corrupt and encrypted inputs as far as native capabilities allow.

## P2 — Lazy PDF.js backend

- [ ] Select a supported stable PDF.js version during implementation, review security advisories, browser targets, license and worker compatibility; pin exact version and lockfile.
- [ ] Dynamically import only when enhanced backend is selected; bundle compatible worker, CMaps, standard fonts and other required assets locally. Verify package distribution, offline installation and CSP compatibility; include license/NOTICE where required.
- [ ] Deduplicate concurrent module loads, handle load failures with actionable English messages and safe fallback; avoid silently switching if enhanced capabilities are required.
- [ ] Render pages using Canvas with text and annotation layers. Honor rotation, crop boxes, mixed page sizes, embedded fonts, transparency, vector graphics and images.
- [ ] Implement zoom in/out, numeric zoom, fit width/page, actual size, page navigation, continuous scroll, rotation, text selection, search and fullscreen where supported.
- [ ] Preserve page/scroll anchor across zoom and resize. Use device pixel ratio with bounded canvas dimensions and memory budgets.

## P3 — Custom viewer and navigation

- [ ] Implement configurable DocMonocle toolbar and independent thumbnail, bookmark and attachment panels. No hardcoded requirement to display toolbar or sidebar.
- [ ] Thumbnails: lazy render visible items, bounded cache, selected page highlighting and click-to-jump; cancel stale renders.
- [ ] Bookmarks: read outline, preserve nesting, expand/collapse, resolve named/explicit destinations, honor destination page/position/zoom where appropriate, handle external links safely.
- [ ] Attachments: enumerate embedded files and supported file-attachment annotations, display safe names and sizes, explicit download and optional preview using existing DocMonocle format registry. Deduplicate appropriately and avoid extracting hidden panels eagerly.
- [ ] Attachment preview must respect recursion, file count, byte and resource limits; unsupported types offer download rather than unsafe execution.
- [ ] Support keyboard navigation, focus management, accessible labels, loading/error/password states and empty-panel states.
- [ ] Provide typed methods/events for supported page, zoom, outline, attachment, search, cancellation and disposal operations; native capabilities must remain accurately restricted.

## P4 — Performance, security and lifecycle

- [ ] Virtualize page rendering; prioritize visible and nearby pages, reserve page geometry to prevent layout jumps, lazy-load thumbnails and metadata.
- [ ] Use worker parsing and bounded render concurrency; cancel stale jobs on zoom, source change or unmount. Release render tasks, document/loading tasks, workers, canvases, caches and Blob URLs.
- [ ] Guard against oversized documents, decompression/resource exhaustion, extreme page dimensions, excessive attachments and recursive preview; configurable limits with English warnings.
- [ ] Never execute PDF JavaScript, launch actions or embedded executable content. Disable scripting/eval where supported, block unsolicited external requests, sanitize external URLs and attachment names, and require explicit user interaction for external navigation/download.
- [ ] Support password prompts without logging or retaining passwords unnecessarily. Native password handling remains browser-owned.
- [ ] Preserve saved visual content; report unsupported features rather than silently removing them. No editing, signing, OCR, form submission or automatic execution in this phase.

## P5 — Verification and release

- [ ] Add tests for configuration normalization, format detection, capability negotiation, lazy-load boundaries, lifecycle cleanup, fallback, URL sanitization and attachment limits.
- [ ] Add PDF fixtures for mixed page dimensions, rotation, bookmarks, named destinations, embedded attachments, page attachment annotations, password protection, malformed files, embedded fonts, multilingual text, images and vector graphics.
- [ ] Test rendering against reference screenshots and real PDFs, including PdfWeave output. Test large documents for first-page latency, scrolling, memory, cancellation and repeated mount/unmount.
- [ ] Test desktop Chrome/Edge/Firefox/Safari and mobile Safari/Android browsers where available; explicitly record untested environments and native limitations.
- [ ] Add demo controls for all configuration flags, native/pdfjs/auto selection, minimal borderless zero-padding preview, full viewer, and attachment preview.
- [ ] Verify initial JS bundle does not eagerly include/load PDF.js or its worker and enhanced preview works offline.
- [ ] Update English README, Chinese README, API docs, browser capability matrix, deployment instructions, dependency/license notices and AI guidance.
- [ ] During implementation, commit each completed coherent item, remove completed TODO items, and update progress.md with tests, blockers and next steps.

## Deferred

Custom PDF engine; editing, digital signatures, OCR, advanced multimedia and active PDF scripting. No implementation is performed by adding this plan.
