import type { Plugin, DocumentView } from "../../core/src/index.js";
import type { Token, MarkedToken } from "marked";

import type { parseMarkdown } from "./parse.js";
import type { Fragment } from "./html.js";
import type { Highlight } from "./highlight.js";
import { resources, type MarkdownResources } from "./resources.js";
import { codeBlock, outline } from "./blocks.js";
import { githubTheme } from "./theme.js";

declare const __MARKDOWN_SOURCE__: string;
export interface MarkdownView extends DocumentView {
  readonly article: HTMLElement;
  setStyles(options?: MarkdownStyleOptions): void;
}
export interface MarkdownStyleOptions {
  theme?: "light" | "dark" | "auto";
  outline?: boolean;
  className?: string;
  /** Trusted application CSS. Never use styles supplied by a document. */
  css?: string;
}
export interface MarkdownOptions
  extends MarkdownStyleOptions,
    MarkdownResources {
  workerUrl?: string;
}
function lex(data: ArrayBuffer, signal: AbortSignal, workerUrl?: string) {
  return new Promise<ReturnType<typeof parseMarkdown>>((resolve, reject) => {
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
      else resolve(data);
    };
    worker.onerror = worker.onmessageerror = () => {
      close();
      reject(Error("Markdown worker failed"));
    };
    worker.postMessage(data, [data]);
  });
}

type RenderContext = {
  files: ReturnType<typeof resources>;
  notes: Map<string, Token[]>;
  refs: Map<string, { number: number; links: string[] }>;
};
function render(
  parent: HTMLElement,
  tokens: Token[],
  ctx: RenderContext,
  depth = 0,
) {
  const stack: { name: string; host: HTMLElement }[] = [];
  if (depth > 80) throw Error("Markdown nesting limit exceeded.");
  function element(name: string, host = parent) {
    const el = document.createElement(name);
    host.append(el);
    return el;
  }
  const nested = (el: HTMLElement, items: Token[]) =>
    render(el, items, ctx, depth + 1);
  for (const t of tokens as (
    | MarkedToken
    | { type: "noteRef"; key: string; raw: string }
  )[]) {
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
      case "code":
        codeBlock(
          parent,
          t.text,
          t.lang,
          (t as typeof t & { ranges?: Highlight[] }).ranges,
        );
        break;
      case "noteRef": {
        if (!ctx.notes.has(t.key)) {
          parent.append(t.raw);
          break;
        }
        const note = ctx.refs.get(t.key) ?? {
          number: ctx.refs.size + 1,
          links: [] as string[],
        };
        ctx.refs.set(t.key, note);
        const link = ctx.files.anchor("#fn:" + note.number)!;
        link.id = "ref:" + note.number + ":" + note.links.length;
        link.textContent = String(note.number);
        link.setAttribute("aria-label", "Footnote " + note.number);
        note.links.push(link.id);
        element("sup").append(link);
        break;
      }
      case "codespan":
        element("code").textContent = t.text;
        break;
      case "text":
        if (t.tokens) nested(parent, t.tokens);
        else parent.append(t.text);
        break;
      case "escape":
        parent.append(t.text);
        break;
      case "html": {
        for (const part of (t as typeof t & { parts: Fragment[] }).parts) {
          if (typeof part === "string") {
            parent.append(part);
            continue;
          }
          const { name, close, attrs } = part;
          if (close) {
            if (stack.at(-1)?.name === name) parent = stack.pop()!.host;
            continue;
          }
          const el =
            name === "img"
              ? ctx.files.image(attrs.src ?? "", attrs.alt ?? "", attrs.title)
              : name === "a"
                ? (ctx.files.anchor(attrs.href ?? "", attrs.title) ??
                  document.createElement("span"))
                : document.createElement(name);
          if (name === "details" && "open" in attrs)
            el.setAttribute("open", "");
          if (/^(left|center|right)$/.test(attrs.align))
            el.dataset.align = attrs.align;
          for (const key of ["width", "height", "colspan", "rowspan"])
            if (/^[1-9]\d{0,3}$/.test(attrs[key]))
              el.setAttribute(key, attrs[key]);
          parent.append(el);
          if (!["img", "br", "hr", "wbr"].includes(name)) {
            if (stack.length + depth >= 80)
              throw Error("Markdown nesting limit exceeded.");
            stack.push({ host: parent, name });
            parent = el;
          }
        }
        break;
      }
      case "image":
        parent.append(ctx.files.image(t.href, t.text, t.title));
        break;
      case "link": {
        const a = ctx.files.anchor(t.href, t.title);
        if (a) parent.append(a);
        nested(a ?? parent, t.tokens);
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
function footnotes(article: HTMLElement, ctx: RenderContext) {
  if (!ctx.refs.size) return;
  const section = document.createElement("section");
  section.className = "footnotes";
  section.setAttribute("aria-label", "Footnotes");
  const list = document.createElement("ol");
  section.append(list);
  const items = new Map<string, HTMLLIElement>();
  for (const [key, note] of ctx.refs) {
    const li = document.createElement("li");
    li.id = "fn:" + note.number;
    li.tabIndex = -1;
    render(li, ctx.notes.get(key)!, ctx);
    list.append(li);
    items.set(key, li);
  }
  for (const [key, note] of ctx.refs)
    note.links.forEach((id, i) => {
      const a = ctx.files.anchor("#" + id)!;
      a.textContent = i ? "↩" + (i + 1) : "↩";
      a.setAttribute(
        "aria-label",
        "Back to reference " + note.number + "." + (i + 1),
      );
      items.get(key)!.append(" ", a);
    });
  article.append(section);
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
    async load(host, data, { signal, progress, zoom, sourceUrl }) {
      const { tokens, notes } = await lex(data, signal, options.workerUrl);
      signal.throwIfAborted();
      progress("rendering");
      const root = document.createElement("div");
      const shadow = root.attachShadow({ mode: "open" });
      const base = document.createElement("style");
      base.textContent = githubTheme;
      const custom = document.createElement("style");
      const article = document.createElement("article");
      function setStyles({
        className,
        css,
        theme = "light",
        outline = true,
      }: MarkdownStyleOptions = {}) {
        root.dataset.theme = theme;
        article.toggleAttribute("data-hide-outline", !outline);
        article.className = ["markdown-body", className]
          .filter(Boolean)
          .join(" ");
        custom.textContent = css ?? "";
      }
      setStyles(options);
      const files = resources(options, sourceUrl, signal);
      const ctx: RenderContext = { files, notes, refs: new Map() };
      render(article, tokens, ctx);
      footnotes(article, ctx);
      headingIds(article);
      outline(article);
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
          files.release();
          root.remove();
        },
      };
    },
  };
}
