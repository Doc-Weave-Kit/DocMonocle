import { enhanced } from "./enhanced.js";
import type { Context, Plugin, DocumentView } from "../../core/src/index.js";
import {
  dim,
  element as el,
  padding,
  px,
  type Padding,
} from "../../core/src/style.js";
export type PdfZoom = number | "fit-width" | "fit-page" | "actual-size";
export type Panel = "thumbnails" | "bookmarks" | "attachments";
export interface PdfOptions {
  engine?: "native" | "pdfjs" | "auto";
  assetBase?: string;
  maxPages?: number;
  maxCanvasPixels?: number;
  maxAttachments?: number;
  maxAttachmentBytes?: number;
  previewAttachments?: boolean;
  onPassword?: (submit: (password: string) => void, incorrect: boolean) => void;
  onAttachments?: (items: PdfAttachment[]) => void;
  onOutline?: (items: PdfBookmark[]) => void;
  showToolbar?: boolean;
  showBorder?: boolean;
  showPageBorder?: boolean;
  showSidebar?: boolean;
  showThumbnails?: boolean;
  showBookmarks?: boolean;
  showAttachments?: boolean;
  initialPanel?: Panel;
  sidebarWidth?: number;
  padding?: Padding;
  pageGap?: number;
  initialPage?: number;
  initialZoom?: PdfZoom;
  minZoom?: number;
  maxZoom?: number;
  css?: string;
  className?: string;
  onChange?: (state: PdfState) => void;
}
export interface PdfState {
  engine: "native" | "pdfjs";
  warnings: string[];
  capabilities: string[];
  requested: PdfOptions;
  effective: Partial<PdfOptions>;
  page?: number;
  pages?: number;
  zoom?: number;
}
export interface PdfAttachment {
  name: string;
  size?: number;
  id: string;
}
export interface PdfBookmark {
  title: string;
  items: PdfBookmark[];
  activate: () => void;
}
export interface PdfView extends DocumentView {
  readonly state: PdfState;
  goToPage?(n: number): void;
  zoomTo?(zoom: PdfZoom): void;
  rotate?(): void;
  search?(query: string): Promise<number | undefined>;
  openPanel?(which: Panel): void;
  downloadAttachment?(id: string): Promise<void>;
  cancel?(): void;
  setPdfOptions(options?: PdfOptions): void;
}
export function frame(node: HTMLElement, o: PdfOptions) {
  const p = padding(o.padding, 16);
  node.className = "pdf-view " + (o.className || "");
  node.style.padding = [p.top, p.right, p.bottom, p.left].map(px).join(" ");
  node.style.border = o.showBorder === false ? "none" : "1px solid #cbd5df";
}
function native(
  root: ShadowRoot,
  data: ArrayBuffer,
  o: PdfOptions,
  ctx: Context,
): PdfView {
  const shell = el(
      "div",
      "position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden",
    ),
    style = el("style"),
    embed = el("iframe", "flex:1;width:100%;min-height:0;border:none"),
    fallback = el(
      "div",
      "font:12px system-ui;display:flex;gap:12px;align-items:center;flex-wrap:wrap",
    ),
    open = el("a", "", "Open in new tab"),
    download = el("a", "", "Download PDF"),
    warning = el("span");
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/pdf" }),
  );
  open.href = download.href = url;
  open.target = "_blank";
  open.rel = "noopener noreferrer";
  download.download = "document.pdf";
  embed.title = "PDF preview";
  embed.referrerPolicy = "no-referrer";
  const params = new URLSearchParams({
    page: String(Math.floor(dim(o.initialPage, 1, 1))),
    zoom:
      typeof o.initialZoom === "number"
        ? String(dim(o.initialZoom, 1, 0.01) * 100)
        : o.initialZoom === "fit-page"
          ? "Fit"
          : o.initialZoom === "actual-size"
            ? "100"
            : "FitH",
  });
  if (o.showToolbar === false) params.set("toolbar", "0");
  if (o.showSidebar === false) params.set("navpanes", "0");
  const enabled = navigator.pdfViewerEnabled !== false;
  if (enabled) embed.src = url + "#" + params;
  fallback.append(open, download, warning);
  shell.append(embed, fallback);
  root.append(style, shell);
  let state: PdfState;
  function update(next: PdfOptions = {}) {
    frame(shell, next);
    style.textContent = next.css || "";
    const warnings: string[] = [];
    if (!enabled)
      warnings.push(
        "The browser reports no PDF viewer. Open or download this file.",
      );
    if (needsControls(next))
      warnings.push(
        "Browser controls and page layout cannot be guaranteed in native mode.",
      );
    warning.textContent = warnings.join(" ");
    state = {
      engine: "native",
      requested: next,
      effective: {
        showBorder: next.showBorder !== false,
        padding: padding(next.padding, 16),
      },
      capabilities: ["open", "download", "padding", "border"],
      warnings,
    };
    next.onChange?.(state);
  }
  const destroy = () => {
    embed.removeAttribute("src");
    URL.revokeObjectURL(url);
    root.replaceChildren();
  };
  ctx.signal.addEventListener("abort", destroy, { once: true });
  update(o);
  return {
    get state() {
      return state;
    },
    setPdfOptions: update,
    setZoom() {},
    destroy,
  };
}
function needsControls(o: PdfOptions) {
  return !!(
    o.showBookmarks ||
    o.showAttachments ||
    o.showThumbnails ||
    o.showToolbar === false ||
    o.showPageBorder === false ||
    o.showSidebar === false ||
    o.pageGap !== undefined
  );
}
export function pdf(o: PdfOptions = {}): Plugin<PdfView> {
  return {
    types: ["pdf"],
    async load(host, data, ctx) {
      if (
        !/%PDF-\d\.\d/.test(
          String.fromCharCode(
            ...new Uint8Array(data, 0, Math.min(1024, data.byteLength)),
          ),
        )
      )
        throw Error("Invalid PDF header");
      const root = host.attachShadow({ mode: "open" });
      if (
        o.engine === "pdfjs" ||
        (o.engine === "auto" &&
          (needsControls(o) || navigator.pdfViewerEnabled === false))
      ) {
        return enhanced(root, data, o, ctx);
      }
      return native(root, data, o, ctx);
    },
  };
}
