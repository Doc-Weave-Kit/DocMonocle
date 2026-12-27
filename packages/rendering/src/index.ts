// One-based sheet coordinates, zero-based pixel offsets. Hidden runs share a boundary.
export class Axis {
  offsets: Float64Array;
  constructor(
    public count: number,
    size: (n: number) => number,
  ) {
    const offsets = (this.offsets = new Float64Array(count + 1));
    for (let i = 1; i <= count; i++) offsets[i] = offsets[i - 1] + size(i);
  }
  start(i: number) {
    return this.offsets[Math.min(this.count, Math.max(0, i - 1))];
  }
  size(i: number) {
    return this.start(i + 1) - this.start(i);
  }
  get total() {
    return this.offsets[this.count];
  }
  at(px: number) {
    let lo = 1,
      hi = this.count + 1;
    while (lo < hi) {
      const m = (lo + hi) >>> 1;
      if (this.offsets[m] <= px) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  visible(start: number, end: number) {
    const ids: number[] = [];
    for (
      let i = this.at(start);
      i <= this.count && this.start(i) < end;
      i = this.at(this.start(i + 1))
    )
      ids.push(i);
    return ids;
  }
}
export function svg<K extends keyof SVGElementTagNameMap>(
  el: K,
  attrs: Record<string, unknown> = {},
  text?: string,
) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", el);
  for (const [name, v] of Object.entries(attrs))
    if (v != null) node.setAttribute(name, String(v));
  if (text !== undefined) node.textContent = text;
  return node;
}
export function measureText(host: HTMLElement) {
  const root = svg("svg", {
    width: 1,
    height: 1,
    style: "position:absolute;visibility:hidden;pointer-events:none",
  });
  const probe = svg("text", { "xml:space": "preserve" });
  probe.style.whiteSpace = "pre";
  root.append(probe);
  host.append(root);
  const cache = new Map<string, number>();
  return (text: string, font: string) => {
    const key = font + "\0" + text;
    let width = cache.get(key);
    if (width === undefined) {
      probe.style.font = font;
      probe.textContent = text;
      width = probe.getComputedTextLength();
      if (cache.size >= 12000) cache.clear();
      cache.set(key, width);
    }
    return width;
  };
}
export function wrapLines(
  text: string,
  width: number,
  measure: (s: string) => number,
) {
  const out: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const token of paragraph.match(/\S+\s*|\s+/gu) ?? []) {
      if (current && measure(current + token) > width) {
        out.push(current.trimEnd());
        current = "";
      }
      if (measure(token) > width) {
        for (const char of token) {
          if (current && measure(current + char) > width) {
            out.push(current);
            current = "";
          }
          current += char;
          if (out.length >= 512) return out;
        }
      } else current += token;
    }
    out.push(current);
    if (out.length >= 512) break;
  }
  return out;
}
