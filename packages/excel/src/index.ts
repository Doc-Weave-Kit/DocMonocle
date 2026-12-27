import type { Plugin } from "../../core/src/index.js";
import { hasLargeFilter, type Dispatch } from "./layout.js";
import { grid, type GridOptions } from "./grid.js";
import type { Book } from "./model.js";
export type { ExcelOptions } from "./model.js";
export type ExcelView = ReturnType<typeof grid>;
export interface ExcelPluginOptions extends GridOptions {
  fonts?: Record<string, string>;
  workerUrl?: string;
}
declare const __WORKER_SOURCE__: string;
function parseAsync(
  bytes: ArrayBuffer,
  options: ExcelPluginOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  return new Promise<{ book: Book; dispatch: Dispatch }>((resolve, reject) => {
    const url =
      options.workerUrl ??
      URL.createObjectURL(
        new Blob([__WORKER_SOURCE__], { type: "text/javascript" }),
      );
    let worker: Worker;
    try {
      worker = new Worker(url);
    } finally {
      if (!options.workerUrl) URL.revokeObjectURL(url);
    }
    let serial = 0;
    const pending = new Map<number, Parameters<Dispatch>[1]>();
    const dispatch: Dispatch = (query, callback) => {
      const id = ++serial;
      pending.set(id, callback);
      worker.postMessage({ query, id });
    };
    function stop() {
      pending.clear();
      worker.terminate();
      signal.removeEventListener("abort", cancel);
    }
    function cancel() {
      stop();
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.id) {
        const callback = pending.get(data.id);
        pending.delete(data.id);
        if (data.result) callback?.(data.result);
        return;
      }
      if (data.book) {
        if (!data.book.sheets.some(hasLargeFilter)) stop();
        resolve({ book: data.book, dispatch });
      } else {
        stop();
        reject(Error(data.message));
      }
    };
    worker.onerror = (e) => {
      stop();
      reject(Error(e.message || "Workbook worker failed to start"));
    };
    worker.onmessageerror = () => {
      stop();
      reject(Error("Could not transfer workbook"));
    };
    const { mode, maxRows, formulaFallback } = options;
    worker.postMessage({ bytes, options: { mode, maxRows, formulaFallback } }, [
      bytes,
    ]);
  });
}
export function excel(options: ExcelPluginOptions = {}): Plugin<ExcelView> {
  return {
    types: ["xlsx"],
    async load(host, data, { signal, progress, zoom }) {
      const fonts: FontFace[] = [];
      signal.addEventListener(
        "abort",
        () => {
          for (const face of fonts) document.fonts.delete(face);
        },
        { once: true },
      );
      const [{ book, dispatch }] = await Promise.all([
        parseAsync(data, options, signal),
        ...Object.entries(options.fonts ?? {}).map(async ([name, url]) => {
          const face = await new FontFace(
            name,
            "url(" + JSON.stringify(url) + ")",
          ).load();
          signal.throwIfAborted();
          fonts.push(face);
          document.fonts.add(face);
        }),
      ]);
      signal.throwIfAborted();
      progress("rendering");
      return grid(host, book, options, zoom, dispatch);
    },
  };
}
