import type { Plugin } from "../../core/src/index.js";
import { hasLargeFilter, type Dispatch } from "./layout.js";
import { grid, type GridOptions } from "./grid.js";
import type { Book, Sheet } from "./model.js";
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
  return new Promise<{
    book: Book;
    dispatch: Dispatch;
    load: (id: number) => Promise<Sheet>;
  }>((resolve, reject) => {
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
    const requests = new Map<
      number,
      { resolve: (sheet: Sheet) => void; reject: (e: Error) => void }
    >();
    let remain = 0,
      keep = false,
      stopped = false;
    function load(n: number) {
      return new Promise<Sheet>((resolve, reject) => {
        if (stopped) {
          reject(Error("Workbook closed"));
          return;
        }
        const id = ++serial;
        requests.set(id, { resolve, reject });
        worker.postMessage({ id, load: n });
      });
    }
    function stop() {
      stopped = true;
      for (const req of requests.values())
        req.reject(Error("Worksheet loading stopped."));
      requests.clear();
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
        const request = requests.get(data.id);
        if (request) {
          requests.delete(data.id);
          if (!data.sheet) request.reject(Error(data.message));
          else {
            keep ||= hasLargeFilter(data.sheet);
            request.resolve(data.sheet);
            if (!--remain && !keep) stop();
          }
          return;
        }
        const callback = pending.get(data.id);
        pending.delete(data.id);
        if (data.result) callback?.(data.result);
        return;
      }
      if (data.book) {
        remain = data.book.sheets.filter((s: Sheet) => s.deferred).length;
        keep = data.book.sheets.some(hasLargeFilter);
        if (!remain && !keep) stop();
        resolve({ book: data.book, dispatch, load });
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
    const {
      mode,
      maxRows,
      formulaFallback,
      lazySheets,
      initialSheet,
      format,
      csv,
    } = options;
    const { css, className, ...delimited } = csv ?? {};
    worker.postMessage(
      {
        bytes,
        options: {
          mode,
          maxRows,
          formulaFallback,
          lazySheets,
          initialSheet,
          format,
          csv: csv && delimited,
        },
      },
      [bytes],
    );
  });
}
export function excel(options: ExcelPluginOptions = {}): Plugin<ExcelView> {
  return {
    types: ["xlsx", "xlsb", "csv", "tsv"],
    async load(host, data, { signal, progress, zoom, type }) {
      const fonts: FontFace[] = [];
      signal.addEventListener(
        "abort",
        () => {
          for (const face of fonts) document.fonts.delete(face);
        },
        { once: true },
      );
      const [{ book, dispatch, load }] = await Promise.all([
        parseAsync(
          data,
          {
            ...options,
            format: (type as ExcelPluginOptions["format"]) ?? options.format,
          },
          signal,
        ),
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
      return grid(host, book, options, zoom, dispatch, load);
    },
  };
}
