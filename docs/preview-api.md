# Text, PDF and slide deployment

The same React host and Core viewer support all three formats. Import `createViewer`, `text`, `pdf` and `pptx` from `@docmonocle/react/core`. Register the plugins you need. Supply a type for unnamed byte arrays. Use a file or URL for incremental text. Explicit types override detection. Viewer disposal aborts active reads and rendering.

## PDF capability matrix

| Capability | native (default) | pdfjs |
| --- | --- | --- |
| Outer border and padding | Controlled | Controlled |
| Toolbar and panels | Browser policy | Independently configurable |
| First page and zoom | Fragment hints | Controlled |
| Current page, rotation, continuous scrolling and search | Browser policy | Controlled |
| Password | Browser prompt | Dialog or onPassword(submit, incorrect) |
| Text selection and link destinations | Browser policy | Text layer and allowlisted links |
| Attachments | Browser policy | Catalog and file annotations, explicit download or preview |

Auto selects the backend at open time. Browser PDF detection is a hint. Native iframe loading cannot prove rendering succeeded. For enhanced failures the caller receives an error and can explicitly reopen in native mode. All PDF input is buffered up to 64 MiB. Native password handling and external navigation are browser-owned.

For enhanced viewing copy the package directory `dist/pdfjs/` intact, for example into `public/pdfjs/` in a Vite application. Use a trailing slash with assetBase. Serve the same version as the build, including its worker. No CDN or separate registration is used. Use JavaScript MIME for .mjs and application/wasm for .wasm. Test CSP with script-src, connect-src and worker-src allowing self. Inline component styles and embedded fonts also need permission. Some image decoders require Wasm. For the other formats use workerUrl or permit Blob workers. Native PDF embedding requires frame-src blob:. Use only trusted application options and styles.

The enhanced viewer reserves page slots, corrects unknown dimensions as pages arrive and bounds simultaneous rendering to two jobs. Initial zoom supports fit-width, fit-page, actual-size or a positive scale. Defaults are minZoom 0.1, maxZoom 6, maxPages 5000, maxCanvasPixels 6000000 per page. The page viewport is capped at 16000 CSS pixels per side. Changing the engine, asset location or load limits requires reopening. Use onChange for state, onOutline for nested bookmark actions and onAttachments for id/name/size when available. Panels load on selection, empty panels collapse. search returns the next matching page, not a count of individual matches. cancel stops render jobs and search. Navigate or change zoom to resume.

Attachment preview uses registered supported plugins. A nested PDF disables further attachment access. ZIP and other unsupported formats are download-only. The attachment byte check applies to bytes returned by PDF.js. It does not bound the worker's allocation while decompressing an individual stream. No document scripting engine, form submission or launch action is enabled by the enhanced viewer. Treat files as untrusted and enforce server-side limits separately. Hiding a panel is a visual preference only.

PDF.js is distributed under Apache-2.0. Retain THIRD_PARTY_NOTICES.txt and resource licenses. The compatibility build supplies missing JavaScript APIs on Chromium 140. Review [release notes](https://github.com/mozilla/pdf.js/releases) and [advisories](https://github.com/mozilla/pdf.js/security/advisories) when updating both the pinned dependency and runtime version check.

## Word

Use the `docx` type for raw bytes. Files and URLs with a .docx extension are detected automatically. The React ref exposes `docx` and the ready callback is `onDocxReady`. The Core plugin is `docx(options)`.

| Option | Default | Behavior |
| --- | --- | --- |
| layout | pages | continuous creates one reading surface per section, skipping pagination |
| fitWidth | true | Shrink wide pages before applying user zoom |
| showHeaderFooter | true | Include header and footer content |
| workerUrl | embedded | Supply the matching docx-worker.js for a restricted worker policy |
| className, css | empty | Trusted application styling inside the shadow root |

The view exposes pageCount, one-based goToPage(n), setZoom and setDocxOptions. A new options object replaces settings and lays out the parsed model again. Use the viewer to dispose of the document.

The preview buffers up to 64 MiB, mounts up to 2,000 pages and uses local fonts. Long paragraphs and tables can break across pages. Large indivisible rows may extend a page. Each section starts a fresh surface. Columns flow sequentially in page mode. Floating pictures and text boxes approximate wrapping. Footnotes are collected at the end. PAGE and NUMPAGES use preview numbers in paged mode. Other fields use stored results. Complex styles, field formatting, tracked changes and custom numbering may differ from desktop Word. Unsupported drawings show a notice. External images are never fetched. Macros, active objects, encrypted files and legacy .doc are unsupported.
