import type { DocumentView, Plugin } from "../../core/src/index.js";
import { element as el, px, dim } from "../../core/src/style.js";
import { spawn } from "../../core/src/worker.js";
import type { Book, Item } from "./worker.js";
declare const __DOCX_SOURCE__: string;
export interface DocxOptions {
  workerUrl?: string;
  layout?: "pages" | "continuous";
  fitWidth?: boolean;
  showHeaderFooter?: boolean;
  css?: string;
  className?: string;
}
export interface DocxView extends DocumentView {
  readonly pageCount: number;
  goToPage(n: number): void;
  setDocxOptions(options?: DocxOptions): void;
}
const css = `
.docx-view{position:absolute;inset:0;overflow:auto;background:#e8edf2;color:#191d22;font:11pt/1.2 "Times New Roman",serif;tab-size:4}
article{box-sizing:border-box;background:white;margin:14px auto;box-shadow:0 1px 6px #26384b33;display:flex;flex-direction:column;overflow-wrap:anywhere}
main{display:grid;flex:1;align-items:flex-start}section{display:flow-root;flex:1;min-width:0}
p{white-space:pre-wrap;margin:0;min-height:1em}
table{border-collapse:collapse;width:100%;table-layout:fixed;clear:both}
td{border:1px solid #adbac6;padding:4px 7px;box-sizing:border-box}
td p{margin:0}
a{color:#0758aa}img{object-fit:contain}footer,header{display:flow-root;flex-shrink:0}
`;
// Extract the overflow in document order, retaining span and link formatting.
function split(p: HTMLElement, limit: number) {
  const walker = document.createTreeWalker(
    p,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType !== 3 && !["IMG", "BR"].includes(n.nodeName)) continue;
    range.selectNode(n);
    if (range.getBoundingClientRect().bottom <= limit) continue;
    if (n.nodeType === 3) {
      const text = n.textContent || "";
      let lo = 0,
        hi = text.length;
      range.setStart(n, 0);
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        range.setEnd(n, mid);
        if (range.getBoundingClientRect().bottom <= limit) lo = mid;
        else hi = mid - 1;
      }
      if (lo && /[\uD800-\uDBFF]/.test(text[lo - 1])) lo--;
      range.setStart(n, lo);
    } else range.setStartBefore(n);
    range.setEnd(p, p.childNodes.length);
    const tail = p.cloneNode(false) as HTMLElement;
    tail.append(range.extractContents());
    tail.style.textIndent = "0";
    tail.style.marginTop = "0";
    p.style.marginBottom = "0";
    return tail;
  }
}
function mount(root: ShadowRoot, book: Book, o: DocxOptions): DocxView {
  const pane = el("div"),
    stack = el("div"),
    style = el("style"),
    urls = new Map<string, string>();
  pane.tabIndex = 0;
  pane.onclick = (e) => {
    const hash = (e.target as Element).closest("a")?.getAttribute("href");
    if (!hash?.startsWith("#")) return;
    e.preventDefault();
    Array.from(stack.querySelectorAll<HTMLElement>("[data-bookmark]"))
      .find((b) => b.dataset.bookmark === hash.slice(1))
      ?.scrollIntoView();
  };
  pane.setAttribute("aria-label", "Word preview");
  pane.append(stack);
  root.append(style, pane);
  let zoom = 1,
    pages: HTMLElement[] = [],
    number = 0;
  function render(x: Item): HTMLElement {
    const node = document.createElement(
      x.tag === "page" || x.tag === "column" ? "br" : x.tag,
    );
    Object.assign(node.style, x.style);
    if (x.text) node.textContent = x.text;
    if (x.field) node.dataset.field = x.field;
    if (x.mark) node.dataset.bookmark = x.mark;
    if (x.href) {
      node.setAttribute("href", x.href);
      if (!x.href.startsWith("#")) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    }
    if (x.src) {
      if (!urls.has(x.src))
        urls.set(
          x.src,
          URL.createObjectURL(
            new Blob([new Uint8Array(book.images.get(x.src)!)], {
              type: /png$/i.test(x.src) ? "image/png" : "image/jpeg",
            }),
          ),
        );
      const img = node as HTMLImageElement;
      img.alt = x.text || "Word image";
      img.src = urls.get(x.src)!;
      img.onerror = () =>
        img.replaceWith(el("span", "", "Image unavailable. Open in Word."));
    }
    if (x.span) node.setAttribute("colspan", String(x.span));
    if (x.rows) node.setAttribute("rowspan", String(x.rows));
    for (const child of x.children || []) node.append(render(child));
    return node;
  }
  const widest = book.sections.reduce((w, s) => Math.max(w, s.width), 1);
  function resize() {
    stack.style.zoom = String(
      zoom *
        (o.fitWidth !== false
          ? Math.min(1, Math.max(1, pane.clientWidth - 16) / widest)
          : 1),
    );
  }
  function layout(options: DocxOptions = {}) {
    o = options;
    pages = [];
    number = 0;
    stack.style.zoom = "1";
    stack.replaceChildren();
    pane.className = "docx-view " + (o.className || "");
    style.textContent = css + (o.css || "");
    const continuous = o.layout === "continuous";
    for (const s of book.sections) {
      let col: HTMLElement,
        main: HTMLElement,
        capacity = 0,
        first = true;
      function advance(force = false) {
        if (!force && main && main.children.length < s.columns) {
          col = el("section");
          main.append(col);
          return;
        }
        if (pages.length >= 2000)
          throw Error(
            "Word preview exceeds 2,000 pages. Open the file in Word.",
          );
        const page = el("article");
        pages.push(page);
        stack.append(page);
        number = first && s.start !== undefined ? s.start : number + 1;
        page.dataset.page = String(number);
        page.style.width = px(s.width);
        const left = clampMargin(s.left, s.width),
          right = clampMargin(s.right, s.width),
          top = clampMargin(s.top, s.height),
          bottom = clampMargin(s.bottom, s.height);
        page.style.padding = "0 " + px(right) + " 0 " + px(left);
        const head = el("header"),
          foot = el("footer");
        main = el("main");
        main.style.gap = px(Math.max(0, s.gap));
        main.style.gridTemplateColumns =
          "repeat(" + (continuous ? 1 : s.columns) + ",minmax(0,1fr))";
        col = el("section");
        main.append(col);
        page.append(head, main, foot);
        if (!continuous) page.style.minHeight = px(s.height);
        if (o.showHeaderFooter !== false) {
          for (const [key, band] of [
            ["header", head],
            ["footer", foot],
          ] as const) {
            const type =
              first && s.first
                ? "first"
                : number % 2 === 0 && s.bands[key + "even"]
                  ? "even"
                  : "default";
            for (const x of s.bands[key + type] || []) band.append(render(x));
          }
        }
        head.style.paddingTop = px(
          head.childNodes.length ? Math.max(0, s.header) : 0,
        );
        foot.style.paddingBottom = px(
          foot.childNodes.length ? Math.max(0, s.footer) : 0,
        );
        head.style.minHeight = px(top);
        foot.style.minHeight = px(bottom);
        head.style.boxSizing = foot.style.boxSizing = "border-box";
        foot.style.display = "flex";
        foot.style.flexDirection = "column";
        foot.style.justifyContent = "end";
        capacity = Math.max(
          40,
          s.height - head.offsetHeight - foot.offsetHeight,
        );
        first = false;
      }
      advance(true);
      function place(node: HTMLElement) {
        for (;;) {
          const occupied = !!col.firstChild;
          col.append(node);
          if (continuous || col.offsetHeight <= capacity + 1) return;
          if (node.tagName === "P") {
            const original = node.cloneNode(true) as HTMLElement;
            const tail = split(
              node,
              col.getBoundingClientRect().top + capacity,
            );
            if (tail && (node.textContent || node.querySelector("img,br"))) {
              advance();
              node = tail;
              continue;
            }
            if (tail) {
              node.replaceWith(original);
              node = original;
            }
          }
          if (!occupied) return;
          node.remove();
          advance();
        }
      }
      function table(item: Item) {
        const rows = item.children || [],
          headers: Item[] = [];
        let table = render({ ...item, children: [] }),
          count = 0;
        col.append(table);
        for (let i = 0; i < rows.length; ) {
          let end = i + 1;
          const group: HTMLElement[] = [];
          while (i < Math.min(rows.length, end)) {
            const row = rows[i];
            for (const cell of row.children || [])
              end = Math.max(end, i + (cell.rows || 1));
            group.push(render(row));
            i++;
          }
          table.append(...group);
          if (
            !continuous &&
            col.offsetHeight > capacity &&
            (count > headers.length || table.previousSibling)
          ) {
            for (const row of group) row.remove();
            if (count === headers.length) table.remove();
            advance();
            table = render({ ...item, children: headers });
            col.append(table);
            table.append(...group);
            count = headers.length;
          }
          if (rows[i - 1].repeat && count === headers.length)
            headers.push(...rows.slice(i - group.length, i));
          count += group.length;
        }
      }
      for (const b of s.body) {
        if (b.before && !continuous && col!.childNodes.length) advance(true);
        if (b.tag === "table") {
          table(b);
          continue;
        }
        if (b.tag !== "p" || continuous) {
          place(render(b));
          continue;
        }
        let children: Item[] = [],
          broken = false;
        for (const child of b.children || []) {
          if (child.tag === "page" || child.tag === "column") {
            if (children.length) place(render({ ...b, children }));
            advance(child.tag === "page");
            children = [];
            broken = true;
          } else children.push(child);
        }
        if (children.length || !broken) place(render({ ...b, children }));
      }
    }
    for (const page of pages)
      for (const f of page.querySelectorAll<HTMLElement>("[data-field]"))
        if (!continuous)
          f.textContent =
            f.dataset.field === "PAGE"
              ? page.dataset.page!
              : String(pages.length);
    resize();
  }
  const observer = new ResizeObserver(resize);
  function destroy() {
    observer.disconnect();
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
    root.replaceChildren();
  }
  try {
    layout(o);
    observer.observe(pane);
  } catch (e) {
    destroy();
    throw e;
  }
  return {
    get pageCount() {
      return pages.length;
    },
    goToPage(n) {
      pages[n - 1]?.scrollIntoView({ block: "start" });
    },
    setZoom(z) {
      zoom = dim(z, 1, 0.05);
      resize();
    },
    setDocxOptions: layout,
    destroy,
  };
}
function clampMargin(n: number, total: number) {
  return Math.max(0, Math.min(n, total * 0.44));
}
export function docx(o: DocxOptions = {}): Plugin<DocxView> {
  return {
    types: ["docx"],
    async load(host, data, ctx) {
      const worker = spawn(__DOCX_SOURCE__, o.workerUrl);
      const book = await new Promise<Book>((resolve, reject) => {
        const abort = () => reject(new DOMException("Cancelled", "AbortError"));
        ctx.signal.addEventListener("abort", abort, { once: true });
        worker.onerror = (e) => reject(Error(e.message));
        worker.onmessage = (e) =>
          e.data.error ? reject(Error(e.data.error)) : resolve(e.data.book);
        worker.postMessage(data, [data]);
      }).finally(() => worker.terminate());
      ctx.signal.throwIfAborted();
      ctx.progress("rendering");
      return mount(host.attachShadow({ mode: "open" }), book, o);
    },
  };
}
