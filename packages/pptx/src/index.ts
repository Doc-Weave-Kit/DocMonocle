import type { DocumentView, Plugin } from "../../core/src/index.js";
import { element as el, dim, px } from "../../core/src/style.js";
import { spawn } from "../../core/src/worker.js";
import { svg } from "../../rendering/src/index.js";
import { chartLayer } from "../../charts/src/render.js";
import type { Deck, SlideObject, Paragraph } from "./model.js";
declare const __PPTX_SOURCE__: string;
export interface PptxOptions {
  workerUrl?: string;
  showThumbnails?: boolean;
  showHiddenSlides?: boolean;
  initialSlide?: number;
  onSlideChange?: (slide: number) => void;
  css?: string;
  className?: string;
}
export interface PptxView extends DocumentView {
  readonly slide: number;
  readonly slideCount: number;
  goToSlide(n: number): void;
  setPptxOptions(o?: PptxOptions): void;
}
const polygons: Record<string, string> = {
  triangle: "50% 0,100% 100%,0 100%",
  rtTriangle: "0 0,100% 100%,0 100%",
  diamond: "50% 0,100% 50%,50% 100%,0 50%",
  parallelogram: "20% 0,100% 0,80% 100%,0 100%",
  trapezoid: "0 0,100% 0,80% 100%,20% 100%",
  hexagon: "25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%",
  pentagon: "50% 0,100% 38%,81% 100%,19% 100%,0 38%",
  chevron: "0 0,75% 0,100% 50%,75% 100%,0 100%,25% 50%",
  rightArrow: "0 25%,65% 25%,65% 0,100% 50%,65% 100%,65% 75%,0 75%",
  leftArrow: "100% 25%,35% 25%,35% 0,0 50%,35% 100%,35% 75%,100% 75%",
  upArrow: "25% 100%,25% 35%,0 35%,50% 0,100% 35%,75% 35%,75% 100%",
  downArrow: "25% 0,25% 65%,0 65%,50% 100%,100% 65%,75% 65%,75% 0",
};
function mount(root: ShadowRoot, deck: Deck, o: PptxOptions): PptxView {
  const frame = el(
      "div",
      "position:absolute;inset:0;display:flex;flex-direction:column;background:#edf1f5;color:#203041;font:14px system-ui",
    ),
    toolbar = el(
      "nav",
      "display:flex;gap:12px;padding:8px;align-items:center;justify-content:center",
    ),
    pane = el("div", "display:flex;flex:1;min-height:0"),
    rail = el(
      "div",
      "overflow:auto;width:min(22%,164px);padding:8px;box-sizing:border-box",
    ),
    stage = el(
      "div",
      "flex:1;min-width:0;overflow:auto;display:flex;padding:8px",
    ),
    style = el("style"),
    label = el("span"),
    prev = el("button", "", "Previous"),
    next = el("button", "", "Next");
  prev.type = next.type = "button";
  toolbar.append(prev, label, next);
  pane.append(rail, stage);
  frame.append(toolbar, pane);
  root.append(style, frame);
  stage.tabIndex = 0;
  stage.setAttribute("aria-label", "Slide preview");
  const urls = new Map<string, string>(),
    c = el("canvas").getContext("2d")!;
  let slides = deck.slides.filter((s) => o.showHiddenSlides || !s.hidden),
    current = 0,
    zoom = 1,
    stopped = false;
  const charts = chartLayer((s, font) => {
    c.font = font;
    return c.measureText(s).width;
  });
  function url(file: string) {
    if (!urls.has(file))
      urls.set(
        file,
        URL.createObjectURL(
          new Blob([new Uint8Array(deck.images.get(file)!)], {
            type: /png$/i.test(file) ? "image/png" : "image/jpeg",
          }),
        ),
      );
    return urls.get(file)!;
  }
  function connect(node: HTMLElement, href: string) {
    if (href.startsWith("#")) {
      const i = slides.findIndex((s) => s.file === href.slice(1));
      if (i < 0) return;
      node.onclick = (e) => {
        e.preventDefault();
        go(i + 1);
      };
    } else if (node instanceof HTMLAnchorElement) {
      node.href = href;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    } else
      node.onclick = () => window.open(href, "_blank", "noopener,noreferrer");
    node.style.cursor = "pointer";
    node.tabIndex = 0;
    node.setAttribute("role", "link");
    node.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        node.click();
      }
    };
  }
  function rich(node: HTMLElement, ps: Paragraph[], thumb: boolean) {
    for (const p of ps) {
      const line = el(
        "div",
        "white-space:inherit;overflow-wrap:anywhere;box-sizing:border-box;flex-shrink:0",
      );
      Object.assign(line.style, p.style);
      if (!p.runs.length) line.append(el("br"));
      for (const r of p.runs) {
        const run = el(r.link && !thumb ? "a" : "span", "", r.text);
        Object.assign(run.style, r.style);
        if (r.link && !thumb) connect(run, r.link);
        line.append(run);
      }
      node.append(line);
    }
  }
  function paint(x: SlideObject, thumb: boolean): HTMLElement {
    const box = el(
      "div",
      "position:absolute;box-sizing:border-box;line-height:1.16",
    );
    box.dataset.object = x.name;
    Object.assign(box.style, {
      left: px(x.x),
      top: px(x.y),
      width: px(x.w),
      height: px(x.h),
      transform:
        "rotate(" +
        x.rotation +
        "deg) scale(" +
        (x.flipX ? -1 : 1) +
        "," +
        (x.flipY ? -1 : 1) +
        ")",
    });
    if (x.link && !thumb) connect(box, x.link);
    let notice = x.notice;
    if (x.children && x.group) {
      const g = x.group,
        layer = el("div", "position:absolute;inset:0;transform-origin:0 0");
      layer.style.transform =
        "scale(" +
        g.sx +
        "," +
        g.sy +
        ") translate(" +
        px(-g.x) +
        "," +
        px(-g.y) +
        ")";
      for (const child of x.children) layer.append(paint(child, thumb));
      box.append(layer);
    } else if (x.image) {
      const img = el("img", "position:absolute;display:block");
      img.src = url(x.image);
      img.alt = x.name;
      const [l, t, r, b] = x.crop || [0, 0, 0, 0],
        w = 100 / Math.max(0.01, 1 - l - r),
        h = 100 / Math.max(0.01, 1 - t - b);
      Object.assign(img.style, {
        width: w + "%",
        height: h + "%",
        left: -l * w + "%",
        top: -t * h + "%",
      });
      box.style.overflow = "hidden";
      box.append(img);
    } else if (x.chart && !notice) {
      const chart = svg("svg", { width: x.w, height: x.h });
      charts.draw(
        chart,
        x.chart,
        { x: 0, y: 0, width: x.w, height: x.h },
        1,
        thumb ? 1 : 0,
      );
      box.append(chart);
    } else if (x.table) {
      const table = el(
        "table",
        "table-layout:fixed;width:100%;border-collapse:collapse;white-space:pre-wrap",
      );
      const cols = el("colgroup");
      for (const w of x.table.widths) cols.append(el("col", "width:" + px(w)));
      table.append(cols);
      for (const r of x.table.rows) {
        const tr = table.insertRow();
        tr.style.height = px(r.height);
        for (const cell of r.cells) {
          const td = tr.insertCell();
          td.rowSpan = cell.rows;
          td.colSpan = cell.cols;
          Object.assign(td.style, cell.style);
          td.style.border = "1px solid #8795a3";
          rich(td, cell.paragraphs, thumb);
        }
      }
      box.append(table);
    } else if (
      [
        "line",
        "straightConnector1",
        "bentConnector2",
        "bentConnector3",
      ].includes(x.kind)
    ) {
      const s = svg("svg", { overflow: "visible", width: x.w, height: x.h }),
        d =
          x.kind === "bentConnector2"
            ? "H" + x.w + "V" + x.h
            : x.kind === "bentConnector3"
              ? "H" + x.w / 2 + "V" + x.h + "H" + x.w
              : "L" + x.w + " " + x.h;
      s.append(
        svg("path", {
          d: "M0 0" + d,
          fill: "none",
          stroke: x.stroke,
          "stroke-width": x.strokeWidth,
          "stroke-dasharray": x.dash && x.dash !== "solid" ? "5 4" : undefined,
        }),
      );
      x.arrows?.forEach((on, i) => {
        if (on)
          s.append(
            svg("path", {
              d: "M0 0L-10 -4L-10 4Z",
              fill: x.stroke,
              transform:
                "translate(" +
                (i ? x.w + " " + x.h : "0 0") +
                ") rotate(" +
                ((Math.atan2(x.h, x.w) * 180) / Math.PI + (i ? 0 : 180)) +
                ")",
            }),
          );
      });
      box.append(s);
    } else {
      const surface = el(
        "div",
        "position:absolute;inset:0;box-sizing:border-box",
      );
      Object.assign(surface.style, x.style);
      if (x.stroke)
        surface.style.border =
          px(x.strokeWidth || 0) +
          " " +
          (x.dash && x.dash !== "solid" ? "dashed" : "solid") +
          " " +
          x.stroke;
      if (x.kind === "ellipse") surface.style.borderRadius = "50%";
      else if (x.kind === "roundRect")
        surface.style.borderRadius = px(Math.min(x.w, x.h) / 6);
      else if (Object.hasOwn(polygons, x.kind))
        surface.style.clipPath = "polygon(" + polygons[x.kind] + ")";
      else if (x.kind !== "rect")
        notice = "Unsupported shape. Download and open in PowerPoint.";
      if (x.path) {
        surface.style.clipPath = 'path("' + x.path + '")';
        surface.style.border = "none";
        const outline = svg("svg", {
          width: x.w,
          height: x.h,
          overflow: "visible",
        });
        outline.style.position = "absolute";
        outline.append(
          svg("path", {
            d: x.path,
            fill: "none",
            stroke: x.stroke,
            "stroke-width": x.strokeWidth,
          }),
        );
        box.append(surface, outline);
      } else box.append(surface);
      if (x.paragraphs.length) {
        const body = el(
          "div",
          "position:absolute;inset:0;display:flex;flex-direction:column;box-sizing:border-box",
        );
        Object.assign(body.style, x.body);
        rich(body, x.paragraphs, thumb);
        box.append(body);
      }
    }
    if (notice)
      box.append(
        el(
          "div",
          "position:absolute;bottom:0;left:0;right:0;background:#fff3cd;color:#594202;font:14px system-ui;padding:6px;overflow-wrap:anywhere",
          notice,
        ),
      );
    return box;
  }
  function draw(i: number, w: number, thumb: boolean) {
    const slide = slides[i],
      scale = w / deck.width,
      space = el(
        "div",
        "position:relative;flex:none;overflow:hidden;margin:auto;box-shadow:0 1px 6px #18263525",
      );
    space.style.width = px(w);
    space.style.height = px(deck.height * scale);
    const surface = el(
      "div",
      "position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden;font:18px Arial,sans-serif;color:#222;text-align:left",
    );
    surface.className = "slide";
    Object.assign(surface.style, {
      width: px(deck.width),
      height: px(deck.height),
      transform: "scale(" + scale + ")",
      background: slide.background,
    });
    if (slide.image) {
      surface.style.backgroundImage = "url(" + url(slide.image) + ")";
      surface.style.backgroundSize = "100% 100%";
    }
    for (const x of slide.items) surface.append(paint(x, thumb));
    if (thumb) surface.inert = true;
    space.append(surface);
    return space;
  }
  function show() {
    if (stopped) return;
    if (!slides.length) {
      stage.textContent = "No visible slides";
      label.textContent = "0 / 0";
      prev.disabled = next.disabled = true;
      return;
    }
    const scale = Math.max(
      0.01,
      Math.min(
        (stage.clientWidth - 20) / deck.width,
        (stage.clientHeight - 20) / deck.height,
      ),
    );
    charts.begin();
    stage.replaceChildren(draw(current, deck.width * scale * zoom, false));
    charts.end();
    label.textContent = current + 1 + " / " + slides.length;
    prev.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    for (const b of rail.children)
      b.setAttribute(
        "aria-current",
        String(Number(b.getAttribute("data-index")) === current),
      );
  }
  const thumbs = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const b = e.target as HTMLElement;
        if (!b.isConnected) continue;
        if (e.isIntersecting)
          b.replaceChildren(
            draw(+b.dataset.index!, Math.max(10, b.clientWidth - 8), true),
          );
        else b.replaceChildren();
      }
    },
    { root: rail, rootMargin: "150px" },
  );
  function go(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > slides.length) return;
    current = n - 1;
    show();
    stage.scrollTo(0, 0);
    const active = rail.children[current] as HTMLElement | undefined;
    if (active)
      rail.scrollTop =
        active.offsetTop -
        rail.offsetTop -
        (rail.clientHeight - active.offsetHeight) / 2;
    o.onSlideChange?.(n);
  }
  function update(next: PptxOptions = {}) {
    const selected = slides[current];
    o = next;
    slides = deck.slides.filter((s) => o.showHiddenSlides || !s.hidden);
    current = Math.max(0, slides.indexOf(selected));
    style.textContent =
      "button{font:inherit;background:white;color:inherit;border:1px solid #bac8cf;padding:5px 10px;border-radius:4px;cursor:pointer}button:disabled{opacity:.5}button[aria-current=true]{outline:2px solid #11765b}" +
      (o.css || "");
    frame.className = "pptx-view " + (o.className || "");
    thumbs.disconnect();
    rail.replaceChildren();
    rail.hidden = o.showThumbnails === false;
    if (!rail.hidden)
      slides.forEach((s, i) => {
        const b = el(
          "button",
          "display:block;padding:3px;margin:4px 0 12px;width:100%;overflow:hidden;box-sizing:border-box",
        );
        b.style.aspectRatio = String(deck.width / deck.height);
        b.type = "button";
        b.dataset.index = String(i);
        b.setAttribute("aria-label", s.name + (s.hidden ? " (hidden)" : ""));
        b.onclick = () => go(i + 1);
        rail.append(b);
        thumbs.observe(b);
      });
    show();
  }
  prev.onclick = () => go(current);
  next.onclick = () => go(current + 2);
  frame.onkeydown = (e) => {
    if (
      ["ArrowRight", "PageDown", "ArrowLeft", "PageUp", "Home", "End"].includes(
        e.key,
      )
    ) {
      e.preventDefault();
      go(
        e.key === "Home"
          ? 1
          : e.key === "End"
            ? slides.length
            : ["ArrowRight", "PageDown"].includes(e.key)
              ? current + 2
              : current,
      );
    }
  };
  const observer = new ResizeObserver(show);
  observer.observe(stage);
  update(o);
  go(Math.min(slides.length, Math.floor(dim(o.initialSlide, 1, 1))));
  return {
    get slide() {
      return slides.length ? current + 1 : 0;
    },
    get slideCount() {
      return slides.length;
    },
    goToSlide: go,
    setPptxOptions: update,
    setZoom(z) {
      zoom = dim(z, 1, 0.05);
      show();
    },
    destroy() {
      stopped = true;
      observer.disconnect();
      thumbs.disconnect();
      for (const u of urls.values()) URL.revokeObjectURL(u);
      urls.clear();
      root.replaceChildren();
    },
  };
}
export function pptx(o: PptxOptions = {}): Plugin<PptxView> {
  return {
    types: ["pptx"],
    async load(host, data, ctx) {
      const worker = spawn(__PPTX_SOURCE__, o.workerUrl);
      const deck = await new Promise<Deck>((resolve, reject) => {
        const abort = () => reject(new DOMException("Cancelled", "AbortError"));
        ctx.signal.addEventListener("abort", abort, { once: true });
        worker.onerror = (e) => reject(Error(e.message));
        worker.onmessage = (e) =>
          e.data.error ? reject(Error(e.data.error)) : resolve(e.data.deck);
        worker.postMessage(data, [data]);
      }).finally(() => worker.terminate());
      ctx.signal.throwIfAborted();
      ctx.progress("rendering");
      return mount(host.attachShadow({ mode: "open" }), deck, o);
    },
  };
}
