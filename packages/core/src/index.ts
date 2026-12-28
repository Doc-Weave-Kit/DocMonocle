export type Source = string | Blob | ArrayBuffer | Uint8Array;
export type Phase = "loading" | "parsing" | "rendering" | "ready";
export interface Context {
  sourceUrl?: string;
  attachmentPlugins?: Plugin[];
  signal: AbortSignal;
  progress: (phase: Phase) => void;
  zoom: number;
  type?: string;
}
export interface DocumentView {
  setZoom(value: number): void;
  destroy(): void;
}
export interface Plugin<T extends DocumentView = DocumentView> {
  types: string[];
  stream?(host: HTMLElement, source: Source, context: Context): Promise<T>;
  load(host: HTMLElement, data: ArrayBuffer, context: Context): Promise<T>;
}
export interface Options<T extends DocumentView> {
  plugins: Plugin<T>[];
  zoom?: number;
  onProgress?: (phase: Phase) => void;
}
export const maxBytes = 64 * 1024 * 1024;
async function read(source: Source, signal: AbortSignal) {
  let mime = source instanceof Blob ? source.type : "";
  let data: ArrayBuffer;
  if (typeof source === "string") {
    const response = await fetch(source, { signal });
    mime = response.headers.get("content-type") || "";
    if (!response.ok) throw Error("HTTP " + response.status);
    if (Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      throw Error("File exceeds 64 MiB");
    }
    if (response.body) {
      const reader = response.body.getReader(),
        chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.length) > maxBytes) {
          await reader.cancel();
          throw Error("File exceeds 64 MiB");
        }
        chunks.push(value);
      }
      const buffer = new Uint8Array(size);
      let offset = 0;
      for (const part of chunks) {
        buffer.set(part, offset);
        offset += part.length;
      }
      data = buffer.buffer;
    } else data = await response.arrayBuffer();
  } else {
    if ((source instanceof Blob ? source.size : source.byteLength) > maxBytes)
      throw Error("File exceeds 64 MiB");
    data =
      source instanceof Blob
        ? await source.arrayBuffer()
        : source instanceof Uint8Array
          ? new Uint8Array(source).buffer
          : source.slice(0);
  }
  signal.throwIfAborted();
  if (!data.byteLength || data.byteLength > maxBytes)
    throw Error("Empty or oversized document");
  return { data, mime: mime.split(";")[0].trim().toLowerCase() };
}
export function createViewer<T extends DocumentView>(
  container: HTMLElement,
  options: Options<T>,
) {
  let controller: AbortController | undefined,
    view: T | undefined,
    zoom = options.zoom ?? 1;
  function close() {
    controller?.abort();
    controller = undefined;
    view?.destroy();
    view = undefined;
    container.replaceChildren();
  }
  return {
    async open(source: Source, type?: string) {
      close();
      const { signal } = (controller = new AbortController());
      const progress = (phase: Phase) => {
        if (!signal.aborted) options.onProgress?.(phase);
      };
      const name =
        typeof source === "string"
          ? source.split(/[?#]/)[0]
          : typeof File !== "undefined" && source instanceof File
            ? source.name
            : "";
      const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
      type =
        type?.toLowerCase() ??
        (ext && options.plugins.some((p) => p.types.includes(ext))
          ? ext
          : undefined);
      if (
        !type &&
        source instanceof Blob &&
        source.type === "application/pdf" &&
        options.plugins.some((p) => p.types.includes("pdf"))
      )
        type = "pdf";
      let plugin = type
        ? options.plugins.find((p) => p.types.includes(type.toLowerCase()))
        : options.plugins[0];
      if (!plugin) throw Error("Unsupported document type");
      const host = document.createElement("div");
      host.style.cssText = "position:relative;width:100%;height:100%";
      container.append(host);
      try {
        progress("loading");
        const context: Context = {
          attachmentPlugins: options.plugins.filter(
            (p) => !p.types.includes("pdf"),
          ),
          sourceUrl: typeof source === "string" ? source : undefined,
          signal,
          type,
          progress,
          zoom,
        };
        let loaded: T;
        if (plugin.stream && (type || options.plugins.length === 1))
          loaded = await plugin.stream(host, source, context);
        else {
          const { data, mime } = await read(source, signal);
          if (!type) {
            const signature = String.fromCharCode(
              ...new Uint8Array(data, 0, Math.min(1024, data.byteLength)),
            );
            const match =
              mime === "application/pdf" || signature.startsWith("%PDF-")
                ? "pdf"
                : mime ===
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  ? "pptx"
                  : mime ===
                      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    ? "docx"
                    : undefined;
            const detected =
              match && options.plugins.find((p) => p.types.includes(match));
            if (detected) {
              plugin = detected;
              context.type = match;
            }
          }
          progress("parsing");
          loaded = await plugin.load(host, data, context);
        }
        if (signal.aborted) {
          loaded.destroy();
          signal.throwIfAborted();
        }
        view = loaded;
        view.setZoom(zoom);
        progress("ready");
        return loaded;
      } catch (error) {
        if (!signal.aborted) close();
        throw error;
      }
    },
    setZoom(value: number) {
      zoom = value;
      view?.setZoom(value);
    },
    get document() {
      return view;
    },
    destroy: close,
  };
}

export { text, type TextView, type TextOptions } from "../../text/src/index.js";

export { pdf, type PdfView, type PdfOptions } from "../../pdf/src/index.js";

export { pptx, type PptxView, type PptxOptions } from "../../pptx/src/index.js";

export { docx, type DocxOptions, type DocxView } from "../../docx/src/index.js";
