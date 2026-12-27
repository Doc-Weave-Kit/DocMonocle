import type { Plugin, DocumentView } from "../../core/src/index.js";
import type { Token, MarkedToken } from "marked";

import { githubLight } from "./theme.js";

declare const __MARKDOWN_SOURCE__: string;
export interface MarkdownView extends DocumentView {
  readonly article: HTMLElement;
  setStyles(options?: MarkdownStyleOptions): void;
}
export interface MarkdownStyleOptions {
  className?: string;
  /** Trusted application CSS. Never use styles supplied by a document. */
  css?: string;
}
export interface MarkdownOptions extends MarkdownStyleOptions {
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
      case "blockquote": {
        const quote = element("blockquote");
        const { alert } = t as typeof t & { alert?: string };
        if (alert) {
          quote.className = "markdown-alert markdown-alert-" + alert;
          const title = element("p", quote);
          title.className = "markdown-alert-title";
          title.textContent = alert[0].toUpperCase() + alert.slice(1);
        }
        nested(quote, t.tokens);
        break;
      }
      case "strong":
      case "em":
      case "del":
        nested(element(t.type), t.tokens);
        break;
      case "paragraph":
        nested(element("p"), t.tokens);
        break;
      case "code": {
        const code = element("code", element("pre"));
        const lang = t.lang?.split(/\s+/, 1)[0];
        if (lang && /^[\w+#.-]+$/.test(lang))
          code.className = "language-" + lang;
        code.textContent = t.text;
        break;
      }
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
        if (t.href.startsWith("#") && t.href.length > 1) {
          const link = element("a") as HTMLAnchorElement;
          link.setAttribute("href", t.href);
          link.onclick = (event) => {
            event.preventDefault();
            const root = link.getRootNode() as ShadowRoot;
            let id = t.href.slice(1);
            try {
              id = decodeURIComponent(id);
            } catch {
              return;
            }
            const heading = root.getElementById(id);
            if (!heading) return;
            const host = root.host;
            host.scrollTop +=
              heading.getBoundingClientRect().top -
              host.getBoundingClientRect().top -
              16;
            heading.focus({ preventScroll: true });
          };
          nested(link, t.tokens);
          break;
        }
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
          li.className = "task-list-item";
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
            if (t.align[j]) el.dataset.align = t.align[j]!;
            nested(el, cell.tokens);
          });
        });
        break;
      }
    }
  }
}
// Keep fragment IDs local to this preview, including duplicate headings.
function headingIds(article: HTMLElement) {
  const used = new Map<string, number>();
  for (const heading of article.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,h6",
  )) {
    const base =
      (heading.textContent ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "")
        .replace(/ /g, "-") || "section";
    let id = base,
      n = used.get(base) ?? 0;
    while (used.has(id)) id = base + "-" + ++n;
    used.set(base, n);
    used.set(id, 0);
    heading.id = id;
    heading.tabIndex = -1;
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
      const shadow = root.attachShadow({ mode: "open" });
      const base = document.createElement("style");
      base.textContent = githubLight;
      const custom = document.createElement("style");
      const article = document.createElement("article");
      function setStyles({ className, css }: MarkdownStyleOptions = {}) {
        article.className = ["markdown-body", className]
          .filter(Boolean)
          .join(" ");
        custom.textContent = css ?? "";
      }
      setStyles(options);
      render(article, tokens);
      headingIds(article);
      article.tabIndex = 0;
      shadow.append(base, custom, article);
      host.append(root);
      const setZoom = (z: number) =>
        (root.style.fontSize =
          (Number.isFinite(z) ? Math.min(4, Math.max(0.25, z)) : 1) * 16 +
          "px");
      setZoom(zoom);
      return {
        article,
        setStyles,
        setZoom,
        destroy() {
          root.remove();
        },
      };
    },
  };
}
