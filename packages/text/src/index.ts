import type {
  Plugin,
  DocumentView,
  Context,
  Source,
} from "../../core/src/index.js";
import {
  element as el,
  px,
  dim,
  padding,
  type Padding,
} from "../../core/src/style.js";
import { spawn } from "../../core/src/worker.js";
declare const __TEXT_SOURCE__: string;
interface Face {
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  backgroundColor?: string;
}
export interface LineNumbers extends Face {
  visible?: boolean;
  textAlign?: "left" | "center" | "right";
  paddingLeft?: number;
  paddingRight?: number;
  minDigits?: number;
  width?: "auto" | number;
  startFrom?: number;
  sticky?: boolean;
  selectable?: boolean;
  separator?: {
    visible?: boolean;
    color?: string;
    width?: number;
    style?: "solid" | "dashed" | "dotted";
    gap?: number;
  };
}
export interface TextProgress {
  bytes: number;
  total?: number;
  lines: number;
  state: "loading" | "error" | "complete" | "cancelled";
  error?: string;
}
export interface TextOptions extends Face {
  encoding?: string;
  workerUrl?: string;
  wrap?: boolean;
  lineSpacing?: number;
  tabSize?: number;
  padding?: Padding;
  lineNumbers?: boolean | LineNumbers;
  onProgress?: (p: TextProgress) => void;
  css?: string;
  className?: string;
}
export interface TextView extends DocumentView {
  readonly progress: TextProgress;
  setTextOptions(o?: TextOptions): void;
  cancel(): void;
}
const color = (c: string | undefined, d: string) =>
  c && CSS.supports("color", c) ? c : d;
const font = (f: Face, size: number) =>
  (f.italic ? "italic " : "") +
  (f.bold ? "bold " : "") +
  px(size) +
  " " +
  (f.fontFamily || "monospace");
function gutter(o: TextOptions, count: number, z: number) {
  const v = o.lineNumbers;
  if (!v || (typeof v === "object" && v.visible === false)) return;
  const g = v === true ? {} : v,
    s = g.separator,
    start = Number.isSafeInteger(g.startFrom) ? g.startFrom! : 1;
  const face = font(g, dim(g.fontSize, 12, 1) * z);
  const left = dim(g.paddingLeft, 12),
    right = dim(g.paddingRight, 10),
    stroke = s?.visible === false ? 0 : dim(s?.width, 1);
  const digits = Math.max(
    Number.isInteger(g.minDigits) ? dim(g.minDigits, 3) : 3,
    String(start).length,
    String(start + Math.max(0, count - 1)).length,
  );
  const canvas = el("canvas").getContext("2d")!;
  canvas.font = face;
  const digit = Math.max(
    ...Array.from("-0123456789", (c) => canvas.measureText(c).width),
  );
  const width = dim(g.width, Math.ceil(digit * digits) + left + right + stroke);
  const bar = el(
    "div",
    "position:absolute;top:0;bottom:0;left:0;pointer-events:none;box-sizing:border-box",
  );
  bar.className = "gutter";
  Object.assign(bar.style, {
    width: px(width),
    backgroundColor: color(g.backgroundColor, "transparent"),
    borderRight:
      px(stroke) + " " + (s?.style || "solid") + " " + color(s?.color, "#ddd"),
  });
  function number(i: number, h: number, bodyAscent: number) {
    const a = el(
      "span",
      "position:absolute;top:0;display:block;white-space:pre;overflow:hidden;box-sizing:border-box;font-variant-numeric:tabular-nums",
      String(start + i),
    );
    a.className = "line-number";
    const metric = canvas.measureText("Mg");
    const delta =
      bodyAscent -
      (metric.fontBoundingBoxAscent - metric.fontBoundingBoxDescent) / 2;
    Object.assign(a.style, {
      left: "var(--gutter-x, 0px)",
      width: px(Math.max(0, width - stroke)),
      font: face,
      lineHeight: px(h),
      height: px(h),
      paddingLeft: px(left),
      paddingRight: px(right),
      color: color(g.color, "#999"),
      textAlign: g.textAlign || "right",
      userSelect: g.selectable ? "text" : "none",
      transform: "translateY(" + px(delta) + ")",
    });
    if (!g.selectable) a.setAttribute("aria-hidden", "true");
    return a;
  }
  return {
    width,
    bar,
    number,
    gap: dim(s?.gap, 12),
    sticky: g.sticky !== false,
  };
}
type Row = { value: string; line: number | null };
export function text(initial: TextOptions = {}): Plugin<TextView> {
  async function stream(host: HTMLElement, source: Source, ctx: Context) {
    const shadow = host.attachShadow({ mode: "open" }),
      style = el("style"),
      frame = el(
        "div",
        "position:absolute;inset:0;overflow:hidden;color:inherit",
      ),
      bg = el("div", "position:absolute;inset:0"),
      scroller = el(
        "div",
        "position:absolute;inset:0;overflow:auto;overflow-anchor:none",
      ),
      space = el("div", "position:relative;overflow:hidden"),
      body = el("div", "position:absolute;left:0;right:0"),
      status = el(
        "output",
        "position:absolute;bottom:0;right:0;background:Canvas;color:CanvasText;font:12px system-ui;max-width:95%;pointer-events:none",
      );
    scroller.tabIndex = 0;
    scroller.setAttribute("aria-label", "Text preview");
    space.append(body);
    scroller.append(space);
    frame.append(bg, scroller, status);
    shadow.append(style, frame);
    const worker = spawn(__TEXT_SOURCE__, initial.workerUrl),
      heights = new Map<number, number>(),
      cap = 8000000;
    let o = initial,
      z = ctx.zoom,
      info: TextProgress = { bytes: 0, lines: 0, state: "loading" },
      count = 0,
      offset = 0,
      h = 20,
      pad = padding(o.padding, 12),
      g: ReturnType<typeof gutter>,
      left = 0,
      ascent = 0;
    let from = 0,
      items: Row[] = [],
      seq = 0,
      raf = 0,
      closed = false,
      dirty = true,
      width = 0,
      extent = 0,
      physical = 0,
      signature = "",
      digits = -1,
      maxWidth = 0;
    const extra = (i: number) => {
      let v = 0;
      for (const [k, n] of heights) if (k < i) v += n;
      return v;
    };
    const top = (i: number) => pad.top + i * h + extra(i);
    function find(y: number) {
      let a = 0,
        b = Math.max(0, count - 1);
      while (a < b) {
        const m = Math.ceil((a + b) / 2);
        if (top(m) <= y) a = m;
        else b = m - 1;
      }
      return a;
    }
    function resize() {
      extent = Math.max(0, top(count) + pad.bottom - scroller.clientHeight);
      physical = Math.min(extent, cap - scroller.clientHeight);
      space.style.height = px(physical + scroller.clientHeight);
    }
    function seek(y: number) {
      offset = Math.min(extent, Math.max(0, y));
      scroller.scrollTop = extent
        ? Math.round((offset * physical) / extent)
        : 0;
    }
    function appearance(force = false) {
      const anchor = find(offset),
        within = offset - top(anchor);
      pad = padding(o.padding, 12);
      g?.bar.remove();
      g = gutter(o, info.lines, z);
      if (g) frame.insertBefore(g.bar, scroller);
      width = scroller.clientWidth;
      left = (g?.width || 0) + (g?.gap || 0) + pad.left;
      const size = dim(o.fontSize, 14, 1) * z;
      h = Math.ceil(size * 1.2 + dim(o.lineSpacing, 4));
      const face = font(o, size),
        tab = Number.isInteger(o.tabSize) ? dim(o.tabSize, 4, 1) : 4;
      const c = el("canvas").getContext("2d")!;
      c.font = face;
      const m = c.measureText("Mg");
      ascent = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      frame.className = "text-view " + (o.className || "");
      style.textContent = o.css || "";
      bg.style.left = px(g?.width || 0);
      bg.style.backgroundColor = color(
        o.backgroundColor,
        "var(--docmonocle-background, Canvas)",
      );
      Object.assign(body.style, {
        font: face,
        lineHeight: px(h),
        color: color(o.color, "var(--docmonocle-color, CanvasText)"),
        tabSize: String(tab),
      });
      const key = JSON.stringify([
        face,
        h,
        tab,
        width - left - pad.right,
        o.wrap,
        pad,
      ]);
      if (force || signature !== key) {
        signature = key;
        heights.clear();
        maxWidth = 0;
        resize();
        seek(anchor ? top(anchor) + Math.max(0, within) : 0);
      }
      render();
      schedule();
    }
    function horizontal() {
      const x = g?.sticky ? scroller.scrollLeft : 0;
      if (g) {
        g.bar.style.left = px(x - scroller.scrollLeft);
        bg.style.left = px(g.width + x - scroller.scrollLeft);
      }
      if (!g) return;
      body.style.setProperty("--gutter-x", px(x));
      body.style.setProperty(
        "--clip-x",
        px(g.sticky ? Math.max(0, x - left + g.width) : 0),
      );
    }
    function render() {
      if (closed) return;
      const nodes = items.map(({ value, line }) => {
        const row = el("div", "position:relative;overflow:hidden"),
          content = el("div", "overflow-wrap:anywhere", value);
        content.className = "source-line";
        Object.assign(content.style, {
          clipPath:
            g?.sticky && o.wrap === false
              ? "inset(0 0 0 var(--clip-x, 0px))"
              : "none",
          marginLeft: px(left),
          width:
            o.wrap === false
              ? "max-content"
              : px(Math.max(1, width - left - pad.right)),
          minHeight: px(h),
          whiteSpace: o.wrap === false ? "pre" : "pre-wrap",
        });
        if (g && line !== null) row.append(g.number(line, h, ascent));
        row.append(content);
        return row;
      });
      body.replaceChildren(...nodes);
      const anchor = find(offset),
        before = top(anchor);
      nodes.forEach((node, i) => {
        const d = node.offsetHeight - h;
        if (d) heights.set(i + from, d);
        else heights.delete(i + from);
        if (o.wrap === false)
          maxWidth = Math.max(
            maxWidth,
            (node.lastChild as HTMLElement).offsetWidth + left + pad.right,
          );
      });
      while (heights.size > 2048) heights.delete(heights.keys().next().value!);
      space.style.width = px(Math.max(width, maxWidth));
      resize();
      seek(offset + top(anchor) - before);
      body.style.top = px(scroller.scrollTop + top(from) - offset);
      horizontal();
    }
    function schedule() {
      if (closed || raf || info.state === "cancelled") return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const start = find(offset),
          next = Math.max(0, start - 2);
        body.style.top = px(scroller.scrollTop + top(from) - offset);
        horizontal();
        if (!dirty && from === next) return;
        dirty = false;
        worker.postMessage({
          from: next,
          n: Math.min(512, Math.ceil(scroller.clientHeight / h) + 10),
          id: ++seq,
        });
      });
    }
    scroller.onscroll = () => {
      const y = scroller.scrollTop;
      if (Math.round(extent ? (offset * physical) / extent : 0) !== y)
        offset = physical ? (y * extent) / physical : 0;
      schedule();
    };
    scroller.onwheel = (e) => {
      if (extent > physical && e.deltaY && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        seek(offset + e.deltaY * (e.deltaMode === 1 ? h : 1));
        schedule();
      }
    };
    function report(data: TextProgress) {
      info = data;
      status.textContent =
        data.error ||
        (data.state === "complete"
          ? ""
          : data.state === "cancelled"
            ? "Cancelled"
            : data.bytes.toLocaleString() +
              (data.total ? " / " + data.total.toLocaleString() : "") +
              " bytes · " +
              data.lines.toLocaleString() +
              " lines");
      o.onProgress?.(info);
    }
    worker.onmessage = ({ data }) => {
      if (closed || info.state === "cancelled") return;
      if (data.result) {
        if (data.id === seq) {
          from = data.from;
          items = data.result;
          render();
        }
        return;
      }
      if (data.seekError) {
        report({ ...info, state: "error", error: data.seekError });
        return;
      }
      count = data.rows;
      report(data);
      const n = String(
        data.lines +
          (typeof o.lineNumbers === "object"
            ? (o.lineNumbers.startFrom ?? 1)
            : 1) -
          1,
      ).length;
      if (n !== digits) {
        digits = n;
        appearance();
      } else {
        resize();
        seek(offset);
      }
      if (
        data.state !== "loading" ||
        from + items.length >= count - 1 ||
        !items.length
      ) {
        dirty = true;
        schedule();
      }
    };
    worker.onerror = (e) =>
      report({
        ...info,
        state: "error",
        error: e.message || "Text worker failed",
      });
    const observer = new ResizeObserver(() => {
      dirty = true;
      appearance();
    });
    observer.observe(scroller);
    const fonts = () => appearance(true);
    document.fonts.addEventListener("loadingdone", fonts);
    function cancel() {
      if (info.state === "loading") {
        worker.terminate();
        report({ ...info, state: "cancelled" });
      }
    }
    function destroy() {
      if (closed) return;
      closed = true;
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fonts);
      worker.terminate();
      cancelAnimationFrame(raf);
      shadow.replaceChildren();
    }
    ctx.signal.addEventListener("abort", destroy, { once: true });
    appearance();
    worker.postMessage({
      source:
        typeof source === "string"
          ? new URL(source, document.baseURI).href
          : source instanceof Blob
            ? source
            : new Blob([
                source instanceof Uint8Array ? new Uint8Array(source) : source,
              ]),
      encoding: o.encoding,
    });
    return {
      get progress() {
        return info;
      },
      cancel,
      destroy,
      setTextOptions(next: TextOptions = {}) {
        const {
          color: ink,
          backgroundColor: paper,
          onProgress,
          ...layout
        } = next;
        const {
          color: oldInk,
          backgroundColor: oldPaper,
          onProgress: oldProgress,
          ...oldLayout
        } = o;
        o = next;
        if (JSON.stringify(layout) === JSON.stringify(oldLayout)) {
          body.style.color = color(ink, "var(--docmonocle-color, CanvasText)");
          bg.style.backgroundColor = color(
            paper,
            "var(--docmonocle-background, Canvas)",
          );
          return;
        }
        appearance();
      },
      setZoom(v: number) {
        if (z !== v) {
          z = dim(v, 1, 0.01);
          appearance();
        }
      },
    };
  }
  return { types: ["text", "txt", "log"], stream, load: stream };
}
