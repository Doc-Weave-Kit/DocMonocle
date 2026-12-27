import type { Plugin, DocumentView } from "../../core/src/index.js";
import type { Token, MarkedToken } from "marked";

declare const __MARKDOWN_SOURCE__: string;
export interface MarkdownView extends DocumentView {
  readonly article: HTMLElement;
}
export interface MarkdownOptions {
  workerUrl?: string;
}
function lex(data: ArrayBuffer, signal: AbortSignal, workerUrl?: string) {
  return new Promise<Token[]>((resolve, reject) => {
    signal.throwIfAborted();
    if (data.byteLength > 2 * 1024 * 1024)
      throw Error("Markdown preview is limited to 2 MiB.");
    const url =
      workerUrl ??
      URL.createObjectURL(
        new Blob([__MARKDOWN_SOURCE__], { type: "text/javascript" }),
      );
    let worker: Worker;
    try {
      worker = new Worker(url);
    } finally {
      if (!workerUrl) URL.revokeObjectURL(url);
    }
    const cancel = () => {
      close();
      reject(signal.reason);
    };
    const close = () => {
      worker.terminate();
      signal.removeEventListener("abort", cancel);
    };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }) => {
      close();
      if (data.error) reject(Error(data.error));
      else resolve(data.tokens);
    };
    worker.onerror = worker.onmessageerror = () => {
      close();
      reject(Error("Markdown worker failed"));
    };
    worker.postMessage(data, [data]);
  });
}

// Build only known elements. Raw HTML is text and images never request a URL.
function render(parent: HTMLElement, tokens: Token[], depth = 0) {
  if (depth > 80) throw Error("Markdown nesting limit exceeded.");
  function element(name: string, host = parent) {
    const el = document.createElement(name);
    host.append(el);
    return el;
  }
  const nested = (el: HTMLElement, items: Token[]) =>
    render(el, items, depth + 1);
  for (const t of tokens as MarkedToken[]) {
    switch (t.type) {
      case "space":
      case "def":
        break;
      case "br":
      case "hr":
        element(t.type);
        break;
      case "heading":
        nested(element("h" + t.depth), t.tokens);
        break;
      case "blockquote":
      case "strong":
      case "em":
      case "del":
        nested(element(t.type), t.tokens);
        break;
      case "paragraph":
        nested(element("p"), t.tokens);
        break;
      case "code":
        element("code", element("pre")).textContent = t.text;
        break;
      case "codespan":
        element("code").textContent = t.text;
        break;
      case "text":
        if (t.tokens) nested(parent, t.tokens);
        else parent.append(t.text);
        break;
      case "html":
      case "escape":
        parent.append(t.text);
        break;
      case "image": {
        const span = element("span");
        span.setAttribute("role", "img");
        span.textContent = "[" + (t.text || "Image") + "]";
        span.setAttribute("aria-label", t.text || "Image");
        break;
      }
      case "link": {
        if (!/^(?:https?:\/\/|mailto:)/i.test(t.href)) {
          nested(parent, t.tokens);
          break;
        }
        const a = element("a") as HTMLAnchorElement;
        a.href = t.href;
        a.rel = "noopener noreferrer";
        a.target = "_blank";
        a.title = t.title ?? "";
        nested(a, t.tokens);
        break;
      }
      case "list": {
        const list = element(t.ordered ? "ol" : "ul");
        if (t.ordered && typeof t.start === "number")
          list.setAttribute("start", String(t.start));
        nested(list, t.items);
        break;
      }
      case "list_item": {
        const li = element("li");
        if (t.task) {
          li.style.listStyle = "none";
          const box = element("input", li) as HTMLInputElement;
          box.type = "checkbox";
          box.disabled = true;
          box.checked = !!t.checked;
        }
        nested(li, t.tokens);
        break;
      }
      case "table": {
        const wrap = element("div");
        wrap.className = "table";
        const table = element("table", wrap),
          head = element("thead", table),
          body = element("tbody", table);
        [t.header, ...t.rows].forEach((row, i) => {
          const tr = element("tr", i ? body : head);
          row.forEach((cell, j) => {
            const el = element(i ? "td" : "th", tr);
            el.style.textAlign = t.align[j] ?? "left";
            nested(el, cell.tokens);
          });
        });
        break;
      }
    }
  }
}
export function markdown(options: MarkdownOptions = {}): Plugin<MarkdownView> {
  return {
    types: ["md", "markdown"],
    async load(host, data, { signal, progress, zoom }) {
      const tokens = await lex(data, signal, options.workerUrl);
      signal.throwIfAborted();
      progress("rendering");
      const root = document.createElement("div");
      root.style.cssText =
        "container-type:inline-size;height:100%;overflow:auto;background:white;color:#1b2e28";
      const shadow = root.attachShadow({ mode: "open" }),
        style = document.createElement("style"),
        article = document.createElement("article");
      style.textContent = `
   article{max-width:54em;margin:auto;padding:1.2em 2em 3em;line-height:1.65;font-family:system-ui,sans-serif;overflow-wrap:anywhere}
   h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.25em 0 .5em}h1,h2{padding-bottom:.3em;border-bottom:1px solid #dce5e2}
   article>:first-child{margin-top:0}pre,code{font-family:ui-monospace,monospace;background:#f4f6f5;border-radius:4px}pre{padding:1em;overflow:auto}
   blockquote{color:#526a60;margin-left:0;padding-left:1em;border-left:4px solid #bad1c6}
   a{color:#076c50}table{border-collapse:collapse}th,td{padding:.4em .8em;border:1px solid #d6e1dd}th{background:#eff6f2}
   .table{overflow-x:auto;overflow-wrap:normal}th,td{white-space:nowrap}
   @container(max-width:520px){article{padding:1em}table{font-size:.85em}th,td{padding:.36em .46em}h1{font-size:1.6em}}`;
      render(article, tokens);
      article.tabIndex = 0;
      shadow.append(style, article);
      host.append(root);
      const setZoom = (z: number) =>
        (article.style.fontSize =
          (Number.isFinite(z) ? Math.min(4, Math.max(0.25, z)) : 1) * 16 +
          "px");
      setZoom(zoom);
      return {
        article,
        setZoom,
        destroy() {
          root.remove();
        },
      };
    },
  };
}
