import type { Highlight } from "./highlight.js";
import { jump } from "./resources.js";

export function codeBlock(
  parent: HTMLElement,
  text: string,
  lang?: string,
  ranges: Highlight[] = [],
) {
  const block = document.createElement("div");
  block.className = "code-block";
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  const language = lang?.split(/\s+/, 1)[0];
  if (language && /^[\w+#.-]+$/.test(language))
    code.className = "language-" + language;
  let offset = 0;
  for (const [start, end, kind] of ranges) {
    const span = document.createElement("span");
    span.className = "syntax-" + kind;
    span.textContent = text.slice(start, end);
    if (start > offset) code.append(text.slice(offset, start));
    code.append(span);
    offset = end;
  }
  code.append(text.slice(offset));
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Copy code");
  button.setAttribute("aria-live", "polite");
  button.textContent = "Copy";
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      button.textContent = "Copy selection";
    }
    setTimeout(() => (button.textContent = "Copy"), 2000);
  };
  pre.append(code);
  const bar = document.createElement("div");
  bar.className = "code-toolbar";
  bar.textContent = code.className ? language!.slice(0, 30) : "Code";
  bar.append(button);
  block.append(bar, pre);
  parent.append(block);
}

export function outline(article: HTMLElement) {
  const box = document.createElement("details");
  box.className = "outline";
  const summary = document.createElement("summary");
  summary.textContent = "Outline";
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Document outline");
  const headings = article.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6");
  if (headings.length < 2) return;
  const level = Math.min(...Array.from(headings, (h) => +h.tagName[1]));
  for (const h of headings) {
    const a = document.createElement("a");
    a.setAttribute("href", "#" + h.id);
    a.textContent = h.textContent || h.id;
    a.style.paddingInlineStart = +h.tagName[1] - level + "em";
    a.onclick = (e) => {
      e.preventDefault();
      box.open = false;
      jump(a, h.id);
    };
    nav.append(a);
  }
  box.append(summary, nav);
  article.prepend(box);
}
