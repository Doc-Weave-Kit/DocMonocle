import type {
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
  TextLayer,
} from "pdfjs-dist";
import { createViewer, type Context } from "../../core/src/index.js";
import { dim, element as el, px } from "../../core/src/style.js";
import { external } from "../../ooxml/src/resources.js";
import {
  pdf,
  frame,
  type PdfView,
  type PdfOptions,
  type PdfState,
  type PdfZoom,
  type Panel,
  type PdfBookmark,
  type PdfAttachment,
} from "./index.js";

type Library = typeof import("pdfjs-dist");
type Outline = NonNullable<Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>>;
type Job = {
  page?: PDFPageProxy;
  task?: RenderTask;
  text?: TextLayer;
  cancelled?: boolean;
};
type FileEntry = PdfAttachment & { read: () => Promise<Uint8Array | null> };
function budget(value: number | undefined, def: number) {
  return Number.isSafeInteger(value) && value! >= 0 ? value! : def;
}
const css = `
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit;background:white;border:1px solid #bac9ca;padding:5px 8px;border-radius:4px;min-width:0}
button{cursor:pointer}button:disabled{opacity:.5}button[aria-current=true],button:hover{background:#e4f4ef;border-color:#19725e}button:focus-visible{outline:2px solid #19725e}
nav{max-height:35%;overflow:auto}nav,.panels{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:7px;background:#f4f7f8}
aside button{overflow-wrap:anywhere;max-width:100%;margin-bottom:5px}
.pdf-page{margin-inline:auto;position:relative;overflow:hidden;background:white;flex:none}
canvas{display:block;width:100%;height:100%}
.textLayer{position:absolute;inset:0;overflow:clip;line-height:1;text-align:initial;transform-origin:0 0;--scale-round-x:1px;--scale-round-y:1px;--min-font-size:1;--text-scale-factor:calc(var(--total-scale-factor) * var(--min-font-size));--min-font-size-inv:calc(1 / var(--min-font-size));forced-color-adjust:none;text-size-adjust:none}
.textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0 0;user-select:text}
.textLayer span:not(.markedContent){font-size:calc(var(--text-scale-factor) * var(--font-height));transform:rotate(var(--rotate,0deg)) scaleX(var(--scale-x,1)) scale(var(--min-font-size-inv))}
.textLayer .markedContent{display:contents}.textLayer ::selection{background:#2485eb55}
.textLayer[data-main-rotation="90"]{transform:rotate(90deg) translateY(-100%)}.textLayer[data-main-rotation="180"]{transform:rotate(180deg) translate(-100%,-100%)}.textLayer[data-main-rotation="270"]{transform:rotate(270deg) translateX(-100%)}
.annotations{position:absolute;inset:0;pointer-events:none}.annotations a{pointer-events:auto;position:absolute;cursor:pointer}.annotations a:hover,.annotations a:focus{background:#ffd52945}
`;
function button(label: string, click: () => void) {
  const b = el("button", "", label);
  b.type = "button";
  b.onclick = click;
  return b;
}
function safeName(s: string) {
  return (s.split(/[\\/]/).pop() || "attachment")
    .replace(/[\x00-\x1F\x7f\u202a-\u202e\u2066-\u2069:*?"<>|]/g, "_")
    .slice(0, 200);
}
async function library(base: string) {
  // Native module loading deduplicates concurrent imports at the same URL.
  try {
    const lib: Library = await import(/* @vite-ignore */ base + "pdf.min.mjs");
    if (lib.version !== "6.5.438") throw Error("version mismatch");
    lib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    return lib;
  } catch {
    throw Error(
      "Could not load PDF.js 6.5.438. Check the local pdfjs/ assets, module MIME type and CSP, or select native preview.",
    );
  }
}
export async function enhanced(
  root: ShadowRoot,
  data: ArrayBuffer,
  initial: PdfOptions,
  ctx: Context,
): Promise<PdfView> {
  const base = new URL(
    (initial.assetBase || "./pdfjs/").replace(/\/?$/, "/"),
    document.baseURI,
  );
  if (base.origin !== location.origin || !/^https?:$/.test(base.protocol))
    throw Error("PDF assets require a same-origin HTTP(S) directory");
  const lib = await library(base.href);
  ctx.signal.throwIfAborted();
  const task = lib.getDocument({
    data: new Uint8Array(data),
    cMapUrl: base + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: base + "standard_fonts/",
    wasmUrl: base + "wasm/",
    iccUrl: base + "iccs/",
    useWorkerFetch: true,
    maxImageSize: 32000000,
    canvasMaxAreaInBytes: 64000000,
    enableXfa: false,
  });
  let ended = false,
    prompt: HTMLDialogElement | undefined;
  function close() {
    if (ended) return;
    ended = true;
    prompt?.remove();
    void task.destroy().catch(() => {});
  }
  ctx.signal.addEventListener("abort", close, { once: true });
  task.onPassword = (submit: (s: string) => void, reason: number) => {
    const wrong = reason === lib.PasswordResponses.INCORRECT_PASSWORD;
    if (initial.onPassword) {
      initial.onPassword(submit, wrong);
      return;
    }
    prompt?.remove();
    prompt = el(
      "dialog",
      "border:1px solid #bac9ca;padding:22px;border-radius:8px",
    );
    const form = el("form"),
      label = el(
        "label",
        "",
        wrong ? "Incorrect password. Try again. " : "PDF password ",
      ),
      input = el("input");
    input.type = "password";
    input.autocomplete = "off";
    label.append(input);
    form.append(label, el("button", "", "Open"), button("Cancel", close));
    prompt.append(form);
    form.onsubmit = (e) => {
      e.preventDefault();
      const s = input.value;
      input.value = "";
      prompt?.remove();
      submit(s);
    };
    prompt.oncancel = close;
    root.append(prompt);
    prompt.showModal();
    input.focus();
  };
  try {
    const doc = await task.promise;
    ctx.signal.throwIfAborted();
    if (doc.numPages > dim(initial.maxPages, 5000, 1))
      throw Error("PDF page limit exceeded");
    const first = await doc.getPage(1);
    ctx.signal.throwIfAborted();
    return viewer(lib, doc, first, root, initial, ctx, close);
  } catch (e) {
    close();
    throw e;
  }
}
function viewer(
  lib: Library,
  doc: PDFDocumentProxy,
  first: PDFPageProxy,
  root: ShadowRoot,
  o: PdfOptions,
  ctx: Context,
  close: () => void,
): PdfView {
  const shell = el(
      "div",
      "position:absolute;inset:0;display:flex;flex-direction:column;background:#e6ebef;font:13px system-ui;color:#243842",
    ),
    style = el("style"),
    nav = el("nav"),
    flex = el("div", "min-height:0;display:flex;flex:1"),
    rail = el(
      "aside",
      "flex:none;max-width:45%;background:#f4f7f8;overflow:auto",
    ),
    tabs = el("div", "position:sticky;top:0;z-index:1"),
    panel = el("div", "padding:6px"),
    scroller = el(
      "div",
      "flex:1;overflow:auto;min-width:0;overflow-anchor:none;position:relative",
    ),
    message = el("output", "display:block;color:#743e16;background:#fff6e3");
  tabs.className = "panels";
  rail.append(tabs, panel);
  scroller.tabIndex = 0;
  scroller.setAttribute("aria-label", "PDF pages");
  flex.append(rail, scroller);
  shell.append(nav, flex, message);
  root.append(style, shell);
  const count = doc.numPages,
    initialPage = Math.min(count, Math.floor(dim(o.initialPage, 1, 1)));
  let current = initialPage,
    mode: PdfZoom = o.initialZoom ?? "fit-width",
    angle = 0,
    dead = false,
    paused = false,
    searchId = 0,
    lastQuery = "",
    at = 0,
    active = 0,
    layoutId = 0,
    raf = 0;
  let state: PdfState = {
    engine: "pdfjs",
    warnings: [],
    capabilities: [
      "pages",
      "zoom",
      "rotate",
      "search",
      "text",
      "links",
      "thumbnails",
      "bookmarks",
      "attachments",
    ],
    requested: o,
    effective: {},
    pages: count,
  };
  const number = el("input", "width:64px"),
    percent = el("input", "width:74px"),
    query = el("input", "width:100px");
  number.type = percent.type = "number";
  number.min = "1";
  number.max = String(count);
  number.setAttribute("aria-label", "Page number");
  percent.setAttribute("aria-label", "Zoom percent");
  query.setAttribute("aria-label", "Search PDF");
  query.placeholder = "Find text";
  const prev = button("Previous", () => go(current - 1)),
    next = button("Next", () => go(current + 1));
  const geometry = first.getViewport({ scale: 1 });
  const pages = Array.from({ length: count }, (_, i) => {
    const node = el("div");
    node.dataset.page = String(i + 1);
    node.className = "pdf-page";
    node.setAttribute("aria-label", "Page " + (i + 1));
    scroller.append(node);
    return { node, w: geometry.width, h: geometry.height, scale: 1 };
  });
  function warn(s: string) {
    if (dead) return;
    message.textContent = s;
    if (!state.warnings.includes(s) && state.warnings.length < 15)
      state.warnings.push(s);
    notify();
  }
  function notify() {
    if (dead) return;
    number.value = String(current);
    prev.disabled = current <= 1;
    next.disabled = current >= count;
    percent.value = String(Math.round(pages[current - 1].scale * 100));
    state = { ...state, page: current, zoom: pages[current - 1].scale };
    o.onChange?.(state);
  }
  function bounds(z: number) {
    const low = dim(o.minZoom, 0.1, 0.01),
      high = Math.max(low, dim(o.maxZoom, 6, 0.01));
    return Math.max(low, Math.min(high, z));
  }
  function size(i: number) {
    const item = pages[i],
      swap = angle % 180 !== 0,
      w = swap ? item.h : item.w,
      h = swap ? item.w : item.h;
    if (!(w > 0 && w < 50000 && h > 0 && h < 50000))
      throw Error("Unsupported PDF page dimensions");
    const fit = (scroller.clientWidth - 4) / w;
    const scale = (item.scale = Math.min(
      16000 / Math.max(w, h),
      bounds(
        typeof mode === "number"
          ? mode
          : mode === "actual-size"
            ? 1
            : mode === "fit-page"
              ? Math.min(fit, (scroller.clientHeight - 4) / h)
              : fit,
      ),
    ));
    Object.assign(item.node.style, {
      width: px(w * scale),
      height: px(h * scale),
      marginBottom: px(i === count - 1 ? 0 : dim(o.pageGap, 12)),
      outline: o.showPageBorder === false ? "none" : "1px solid #c9d0d6",
    });
  }
  function go(n: number) {
    if (dead || !Number.isInteger(n) || n < 1 || n > count) return;
    paused = false;
    current = n;
    scroller.scrollTop = pages[n - 1].node.offsetTop;
    syncThumb();
    notify();
    schedule();
  }
  async function destination(dest: unknown) {
    try {
      const d =
        typeof dest === "string" ? await doc.getDestination(dest) : dest;
      if (!Array.isArray(d) || !d.length) throw Error();
      const i = typeof d[0] === "number" ? d[0] : await doc.getPageIndex(d[0]);
      if (!pages[i] || dead) return;
      const page = await doc.getPage(i + 1);
      if (dead) return;
      const v = page.getViewport({ scale: 1 });
      pages[i].w = v.width;
      pages[i].h = v.height;
      const kind = d[1]?.name;
      if (kind === "Fit" || kind === "FitB") zoomTo("fit-page");
      else if (kind === "FitH" || kind === "FitBH") zoomTo("fit-width");
      else if (kind === "XYZ" && d[4] > 0) zoomTo(d[4]);
      go(i + 1);
      const y =
        kind === "XYZ"
          ? d[3]
          : kind === "FitH" || kind === "FitBH"
            ? d[2]
            : null;
      if (typeof y === "number") {
        const vp = page.getViewport({
          scale: pages[i].scale,
          rotation: (page.rotate + angle) % 360,
        });
        const [x, top] = vp.convertToViewportPoint(
          kind === "XYZ" ? d[2] || 0 : 0,
          y,
        );
        scroller.scrollTop += top;
        scroller.scrollLeft = x;
      }
    } catch {
      warn("This PDF destination is unavailable.");
    }
  }
  function annotations(
    node: HTMLElement,
    items: Awaited<ReturnType<PDFPageProxy["getAnnotations"]>>,
    vp: ReturnType<PDFPageProxy["getViewport"]>,
  ) {
    const layer = el("div");
    layer.className = "annotations";
    for (const a of items) {
      if (a.subtype !== "Link" || !a.rect) continue;
      const href = external(a.url || "");
      if (!href && !a.dest) continue;
      const [x, y] = vp.convertToViewportPoint(a.rect[0], a.rect[1]),
        [r, b] = vp.convertToViewportPoint(a.rect[2], a.rect[3]);
      const link = el("a");
      Object.assign(link.style, {
        left: px(Math.min(x, r)),
        top: px(Math.min(y, b)),
        width: px(Math.abs(r - x)),
        height: px(Math.abs(b - y)),
      });
      link.setAttribute("aria-label", href || "Go to PDF destination");
      if (href) {
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else {
        link.href = "#";
        link.onclick = (e) => {
          e.preventDefault();
          void destination(a.dest);
        };
      }
      layer.append(link);
    }
    node.append(layer);
  }
  const jobs = new Map<HTMLElement, Job>(),
    queue = new Map<HTMLElement, { i: number; thumb: boolean }>();
  function release(node: HTMLElement) {
    queue.delete(node);
    const job = jobs.get(node);
    if (!job) return;
    job.cancelled = true;
    job.task?.cancel();
    job.text?.cancel();
    jobs.delete(node);
    for (const c of node.querySelectorAll("canvas")) c.width = c.height = 0;
    node.replaceChildren();
    job.page?.cleanup();
  }
  async function render(
    node: HTMLElement,
    i: number,
    thumb: boolean,
    job: Job,
  ) {
    const page = (job.page = await doc.getPage(i + 1));
    if (job.cancelled || dead) return;
    const natural = page.getViewport({ scale: 1 }),
      slot = pages[i];
    if (!thumb && (natural.width !== slot.w || natural.height !== slot.h)) {
      const delta = pages[current - 1].node.offsetTop - scroller.scrollTop;
      slot.w = natural.width;
      slot.h = natural.height;
      size(i);
      scroller.scrollTop = pages[current - 1].node.offsetTop - delta;
    }
    const rotation = (page.rotate + angle) % 360,
      scale = thumb
        ? Math.min(140 / natural.width, 160 / natural.height)
        : slot.scale;
    const vp = page.getViewport({ scale, rotation }),
      canvas = el("canvas");
    const pixels = thumb
      ? 80000
      : Math.min(16777216, budget(o.maxCanvasPixels, 6000000) || 1);
    const ratio = Math.min(
      devicePixelRatio || 1,
      Math.sqrt(pixels / (vp.width * vp.height)),
      8192 / vp.width,
      8192 / vp.height,
    );
    canvas.width = Math.max(1, Math.floor(vp.width * ratio));
    canvas.height = Math.max(1, Math.floor(vp.height * ratio));
    if (thumb) {
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.objectFit = "contain";
    }
    const task = (job.task = page.render({
      canvas,
      viewport: vp,
      transform: [ratio, 0, 0, ratio, 0, 0],
    }));
    await task.promise;
    if (job.cancelled || dead) return;
    node.replaceChildren(canvas);
    if (thumb) return;
    const layer = el("div");
    layer.className = "textLayer";
    layer.style.setProperty(
      "--total-scale-factor",
      String(scale * vp.userUnit),
    );
    node.append(layer);
    const text = (job.text = new lib.TextLayer({
      container: layer,
      textContentSource: page.streamTextContent(),
      viewport: vp,
    }));
    await Promise.all([
      text.render(),
      page.getAnnotations({ intent: "display" }).then((a) => {
        if (!job.cancelled && !dead) annotations(node, a, vp);
      }),
    ]);
    if (lastQuery) highlight(node, lastQuery);
  }
  function pump() {
    if (dead || paused) return;
    while (active < 2 && queue.size) {
      const pair = Array.from(queue).sort(
        (a, b) =>
          Number(a[1].thumb) - Number(b[1].thumb) ||
          Math.abs(a[1].i - current + 1) - Math.abs(b[1].i - current + 1),
      )[0];
      const [node, { i, thumb }] = pair;
      queue.delete(node);
      if (jobs.has(node)) continue;
      const job: Job = {};
      jobs.set(node, job);
      active++;
      render(node, i, thumb, job)
        .catch(() => {
          if (job.cancelled || dead) return;
          if (!node.querySelector("canvas"))
            node.textContent = "Page could not be rendered.";
          warn("Page " + (i + 1) + " could not be fully displayed.");
        })
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  function updateWindow() {
    if (dead || paused) return;
    const y = scroller.scrollTop,
      mid = y + scroller.clientHeight * 0.38;
    let lo = 0,
      hi = count - 1;
    while (lo < hi) {
      const k = Math.ceil((lo + hi) / 2);
      if (pages[k].node.offsetTop <= mid) lo = k;
      else hi = k - 1;
    }
    if (current !== lo + 1) {
      current = lo + 1;
      syncThumb();
      notify();
    }
    const visible = new Set<HTMLElement>();
    let start = lo;
    while (start > 0 && pages[start].node.offsetTop > y) start--;
    for (let i = Math.max(0, start - 1); i < count && i <= start + 24; i++) {
      const node = pages[i].node;
      if (node.offsetTop > y + scroller.clientHeight * 1.8) break;
      if (node.offsetTop + node.offsetHeight < y - scroller.clientHeight * 0.7)
        continue;
      visible.add(node);
      if (!jobs.has(node)) queue.set(node, { i, thumb: false });
    }
    for (const node of [...jobs.keys(), ...queue.keys()])
      if (node.classList.contains("pdf-page") && !visible.has(node))
        release(node);
    pump();
  }
  function schedule() {
    if (!dead && !raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        updateWindow();
      });
  }
  function layout() {
    if (dead) return;
    const page = pages[current - 1].node,
      relative =
        (scroller.scrollTop - page.offsetTop) / Math.max(page.offsetHeight, 1);
    const x = scroller.scrollLeft / Math.max(1, scroller.scrollWidth);
    for (const node of [...jobs.keys(), ...queue.keys()])
      if (node.classList.contains("pdf-page")) release(node);
    pages.forEach((_, i) => size(i));
    scroller.scrollTop = page.offsetTop + relative * page.offsetHeight;
    scroller.scrollLeft = x * scroller.scrollWidth;
    notify();
    schedule();
  }
  function zoomTo(v: PdfZoom) {
    if (typeof v === "number" && !(Number.isFinite(v) && v > 0)) return;
    mode = v;
    paused = false;
    layout();
  }
  function rotate() {
    angle = (angle + 90) % 360;
    layout();
    void sidebar();
  }
  function highlight(node: HTMLElement, q: string) {
    for (const span of node.querySelectorAll<HTMLElement>(".textLayer span"))
      span.style.backgroundColor =
        q && span.textContent?.toLowerCase().includes(q) ? "#f6bf3677" : "";
  }
  async function search(query: string) {
    const q = query.trim().toLowerCase(),
      id = ++searchId;
    const start = q === lastQuery ? at : current - 1;
    lastQuery = q;
    for (const node of jobs.keys()) highlight(node, q);
    if (!q) {
      message.textContent = "";
      return;
    }
    for (let j = 0; j < count; j++) {
      const i = (start + j) % count;
      const page = await doc.getPage(i + 1);
      if (dead || id !== searchId) return;
      const content = await page.getTextContent();
      if (dead || id !== searchId) return;
      if (
        content.items
          .map((x) => ("str" in x ? x.str : ""))
          .join("")
          .toLowerCase()
          .includes(q)
      ) {
        at = (i + 1) % count;
        go(i + 1);
        message.textContent = "Match on page " + (i + 1);
        return i + 1;
      }
      if (!jobs.has(pages[i].node)) page.cleanup();
    }
    message.textContent = "No match found";
  }
  let selected = o.initialPanel,
    outline: PdfBookmark[] | undefined,
    files: FileEntry[] | undefined,
    preview: ReturnType<typeof createViewer> | undefined,
    dialog: HTMLDialogElement | undefined;
  const thumbButtons: HTMLButtonElement[] = [];
  const thumbs = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const node = e.target as HTMLElement;
        if (!node.isConnected) continue;
        if (e.isIntersecting) {
          if (!jobs.has(node))
            queue.set(node, { i: Number(node.dataset.index), thumb: true });
        } else release(node);
      }
      pump();
    },
    { root: rail, rootMargin: "120px" },
  );
  function syncThumb() {
    const item = thumbButtons[current - 1];
    if (!item) return;
    panel.querySelector("[aria-current]")?.removeAttribute("aria-current");
    item.setAttribute("aria-current", "true");
    const rect = item.getBoundingClientRect(),
      bounds = rail.getBoundingClientRect();
    if (
      rect.top < bounds.top + tabs.offsetHeight ||
      rect.bottom > bounds.bottom
    )
      rail.scrollTop += rect.top - bounds.top - tabs.offsetHeight;
  }
  function clearPanel() {
    thumbs.disconnect();
    for (const b of thumbButtons) release(b);
    thumbButtons.length = 0;
    panel.replaceChildren();
    tabs.replaceChildren();
  }
  function bookmarks(items: Outline, depth = 0): PdfBookmark[] {
    if (depth > 24) return [];
    return items.slice(0, 3000).map((item) => ({
      title: item.title,
      items: bookmarks(item.items || [], depth + 1),
      activate() {
        const url = external(item.url || "");
        if (url) window.open(url, "_blank", "noopener,noreferrer");
        else if (item.dest) void destination(item.dest);
      },
    }));
  }
  function tree(node: HTMLElement, list: PdfBookmark[]) {
    for (const b of list) {
      const a = button(b.title, b.activate);
      a.style.display = "block";
      if (!b.items.length) {
        node.append(a);
        continue;
      }
      const details = el("details", "padding-left:8px"),
        summary = el("summary");
      summary.append(a);
      a.style.display = "inline-block";
      details.append(summary);
      tree(details, b.items);
      node.append(details);
    }
  }
  async function attachments() {
    const entries: FileEntry[] = [],
      limit = Math.floor(dim(o.maxAttachments, 50)),
      max = budget(o.maxAttachmentBytes, 16 * 1024 * 1024);
    let total = 0;
    function add(id: string, filename: string, content?: Uint8Array | null) {
      if (!filename || dead) return;
      if (entries.some((f) => f.id === id)) return;
      if (entries.length >= limit || total + (content?.byteLength || 0) > max) {
        warn("Some attachments exceed the configured limits.");
        return;
      }
      total += content?.byteLength || 0;
      entries.push({
        id,
        name: safeName(filename),
        size: content?.length,
        read: async () => content || doc.getAttachmentContent(id),
      });
    }
    const catalog = await doc.getAttachments();
    for (const [id, a] of catalog || []) add(id, a.filename, a.content);
    if (!dead && entries.length < limit) {
      const notes = await doc.getAnnotationsByType(
        new Set([lib.AnnotationType.FILEATTACHMENT]),
        new Set(),
      );
      for (const note of notes) {
        const { id, file, fileId } = note as {
          fileId?: string;
          id: string;
          file?: { filename: string; content?: Uint8Array; id?: string };
        };
        if (!file) continue;
        const key = fileId || file.id || id;
        const candidate = entries.find(
          (entry) => entry.name === safeName(file.filename),
        );
        if (candidate) {
          // The catalog and a page icon can reference the same bytes with different IDs.
          // Compare only colliding names so unrelated items remain lazy.
          const a = await candidate.read(),
            b = file.content || (await doc.getAttachmentContent(key));
          if (
            a &&
            b &&
            a.length <= max &&
            a.length === b.length &&
            a.every((v, k) => v === b[k])
          ) {
            candidate.size = a.length;
            continue;
          }
        }
        add(key, file.filename, file.content);
      }
    }
    return entries;
  }
  function closePreview() {
    preview?.destroy();
    preview = undefined;
    dialog?.remove();
    dialog = undefined;
  }
  function pluginFor(name: string) {
    const ext = name.split(".").pop()!.toLowerCase();
    if (ext === "pdf")
      return pdf({
        engine: "pdfjs",
        assetBase: o.assetBase,
        maxPages: o.maxPages,
        maxCanvasPixels: o.maxCanvasPixels,
        showAttachments: false,
        previewAttachments: false,
      });
    return ctx.attachmentPlugins?.find(
      (p) =>
        p.types.includes(ext) &&
        [
          "txt",
          "log",
          "csv",
          "tsv",
          "md",
          "markdown",
          "xlsx",
          "xlsb",
          "pptx",
          "docx",
        ].includes(ext),
    );
  }
  async function openAttachment(id: string, inline = false) {
    const file = files?.find((f) => f.id === id);
    if (!file || !o.showAttachments || dead) return;
    try {
      const bytes = await file.read();
      if (dead || !o.showAttachments || !files?.includes(file)) return;
      if (
        !bytes ||
        bytes.length > budget(o.maxAttachmentBytes, 16 * 1024 * 1024)
      )
        throw Error("Attachment unavailable or over the byte limit.");
      file.size = bytes.length;
      const blob = new File([new Uint8Array(bytes)], file.name, {
        type: "application/octet-stream",
      });
      if (!inline) {
        const href = URL.createObjectURL(blob),
          a = el("a");
        a.download = file.name;
        a.href = href;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
        return;
      }
      const plugin = pluginFor(file.name);
      if (!plugin || !o.previewAttachments) return;
      closePreview();
      dialog = el("dialog", "width:80vw;height:75vh;padding:12px;border:none");
      const body = el("div", "position:relative;height:calc(100% - 40px)");
      dialog.append(
        button("Close", closePreview),
        document.createTextNode(" " + file.name),
        body,
      );
      dialog.oncancel = closePreview;
      root.append(dialog);
      dialog.showModal();
      preview = createViewer(body, { plugins: [plugin] });
      await preview.open(blob);
    } catch (e) {
      if (!dead) {
        closePreview();
        warn(e instanceof Error ? e.message : "Cannot open attachment.");
      }
    }
  }
  function drawFiles() {
    for (const f of files || []) {
      const group = el(
        "div",
        "padding:6px;overflow-wrap:anywhere",
        f.name + (f.size === undefined ? "" : " · " + f.size + " bytes"),
      );
      const a = button("Download", async () => {
        await openAttachment(f.id);
        if (f.size !== undefined)
          a.textContent = "Download (" + f.size + " bytes)";
      });
      group.append(el("br"), a);
      if (o.previewAttachments && pluginFor(f.name))
        group.append(button("Preview", () => void openAttachment(f.id, true)));
      panel.append(group);
    }
  }
  function openPanel(which: Panel) {
    selected = which;
    void sidebar();
  }
  async function sidebar() {
    const id = ++layoutId;
    clearPanel();
    const enabled: Panel[] = [];
    if (o.showSidebar !== false) {
      if (o.showThumbnails) enabled.push("thumbnails");
      if (o.showBookmarks && outline?.length !== 0) enabled.push("bookmarks");
      if (o.showAttachments && files?.length !== 0) enabled.push("attachments");
    }
    rail.hidden = !enabled.length;
    rail.style.width = px(dim(o.sidebarWidth, 190, 1));
    state.effective = {
      ...state.effective,
      showSidebar: !rail.hidden,
      showThumbnails: enabled.includes("thumbnails"),
      showBookmarks: enabled.includes("bookmarks"),
      showAttachments: enabled.includes("attachments"),
    };
    if (rail.hidden) {
      notify();
      return;
    }
    if (!selected || !enabled.includes(selected)) selected = enabled[0];
    for (const item of enabled) {
      const b = button(
        {
          thumbnails: "Pages",
          bookmarks: "Bookmarks",
          attachments: "Attachments",
        }[item],
        () => openPanel(item),
      );
      b.setAttribute("aria-pressed", String(selected === item));
      tabs.append(b);
    }
    rail.scrollTop = 0;
    try {
      if (selected === "thumbnails") {
        for (let i = 0; i < count; i++) {
          const b = button(String(i + 1), () => go(i + 1));
          b.style.cssText = "display:block;width:100%;height:152px;padding:5px";
          b.dataset.index = String(i);
          b.setAttribute("aria-label", "Thumbnail " + (i + 1));
          panel.append(b);
          thumbButtons.push(b);
          thumbs.observe(b);
        }
        syncThumb();
      } else if (selected === "bookmarks") {
        if (!outline) {
          const list = await doc.getOutline();
          if (dead || id !== layoutId) return;
          outline = bookmarks(list || []);
          o.onOutline?.(outline);
        }
        if (!outline.length) {
          void sidebar();
          return;
        }
        tree(panel, outline);
      } else {
        if (!files) {
          const result = await attachments();
          if (dead || id !== layoutId) return;
          files = result;
          o.onAttachments?.(
            files.map(({ id, name, size }) => ({ id, name, size })),
          );
        }
        if (!files.length) {
          void sidebar();
          return;
        }
        drawFiles();
      }
      notify();
    } catch {
      if (!dead && id === layoutId) warn("Unable to load this PDF panel.");
    }
  }
  number.onchange = () => go(+number.value);
  percent.onchange = () => zoomTo(+percent.value / 100);
  const find = () => {
    void search(query.value).catch(() => warn("Cannot search this document."));
  };
  query.onkeydown = (e) => {
    if (e.key === "Enter") find();
  };
  nav.append(
    prev,
    number,
    el("span", "", "/ " + count),
    next,
    button("−", () => zoomTo(pages[current - 1].scale / 1.2)),
    percent,
    el("span", "", "%"),
    button("+", () => zoomTo(pages[current - 1].scale * 1.2)),
    button("Fit width", () => zoomTo("fit-width")),
    button("Fit page", () => zoomTo("fit-page")),
    button("Actual size", () => zoomTo(1)),
    button("Rotate", rotate),
    query,
    button("Find", find),
  );
  if (document.fullscreenEnabled)
    nav.append(
      button(
        "Fullscreen",
        () =>
          void (
            root.fullscreenElement
              ? document.exitFullscreen()
              : shell.requestFullscreen()
          ).catch(() => warn("Fullscreen unavailable.")),
      ),
    );
  scroller.onscroll = schedule;
  scroller.onkeydown = (e) => {
    if (["PageDown", "PageUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      go(
        e.key === "Home"
          ? 1
          : e.key === "End"
            ? count
            : current + (e.key === "PageDown" ? 1 : -1),
      );
    }
  };
  function update(next: PdfOptions = {}) {
    if (dead) return;
    if (JSON.stringify(next) === JSON.stringify(o) && state.effective.engine) {
      o = next;
      state.requested = next;
      return;
    }
    if (next.initialPanel !== o.initialPanel) selected = next.initialPanel;
    if (
      next.maxAttachments !== o.maxAttachments ||
      next.maxAttachmentBytes !== o.maxAttachmentBytes ||
      !next.showAttachments
    )
      files = undefined;
    if (!next.showAttachments || !next.previewAttachments) closePreview();
    o = next;
    paused = false;
    style.textContent = css + (o.css || "");
    frame(shell, o);
    state.requested = o;
    state.effective = {
      ...o,
      engine: "pdfjs",
      showToolbar: o.showToolbar !== false,
      showPageBorder: o.showPageBorder !== false,
      showBorder: o.showBorder !== false,
      pageGap: dim(o.pageGap, 12),
      padding: o.padding ?? 16,
    };
    nav.style.display = o.showToolbar === false ? "none" : "flex";
    void sidebar();
    layout();
  }
  const observer = new ResizeObserver(() => {
    if (!paused) layout();
  });
  function cancel() {
    paused = true;
    searchId++;
    layoutId++;
    queue.clear();
    for (const n of [...jobs.keys()]) release(n);
  }
  function destroy() {
    if (dead) return;
    dead = true;
    cancel();
    closePreview();
    clearPanel();
    observer.disconnect();
    cancelAnimationFrame(raf);
    close();
    root.replaceChildren();
  }
  ctx.signal.addEventListener("abort", destroy, { once: true });
  update(o);
  go(initialPage);
  observer.observe(scroller);
  let firstZoom = true;
  return {
    get state() {
      return state;
    },
    goToPage: go,
    rotate,
    zoomTo,
    search,
    openPanel,
    downloadAttachment: openAttachment,
    cancel,
    setZoom(v) {
      if (!firstZoom || v !== 1) zoomTo(v);
      firstZoom = false;
    },
    setPdfOptions: update,
    destroy,
  };
}
