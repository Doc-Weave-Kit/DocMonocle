import { activeCell } from "./accessibility.js";
import { navigate, extend, type Cursor } from "./navigation.js";
import { paginate, breaks, type Pages } from "./pages.js";
import { visibility } from "./outline.js";
import { chartLayer } from "../../charts/src/render.js";
import { svg, measureText, wrapLines } from "../../rendering/src/index.js";
import {
  address,
  label,
  range,
  type Book,
  type DelimitedOptions,
  type ExcelOptions,
  type Range,
} from "./model.js";
import {
  richLines,
  hasLargeFilter,
  filterValues,
  type Dispatch,
  dimensions,
  fontCSS,
  hiddenMask,
  initial,
  normalize,
  contains,
} from "./layout.js";
import { headers, pane, type Scene } from "./draw.js";
import { button, filterMenu, showMenu } from "./menus.js";
export interface GridOptions extends ExcelOptions {
  onSheetChange?: (name: string, index: number) => void;
  onSelectionChange?: (a1: string) => void;
}
export function grid(
  host: HTMLElement,
  book: Book,
  opt: GridOptions,
  zoom: number,
  dispatch: Dispatch,
  load: (id: number) => Promise<Book["sheets"][number]>,
) {
  const life = new AbortController(),
    { signal } = life;
  const frame = document.createElement("div"),
    scroll = document.createElement("div"),
    space = document.createElement("div"),
    tabs = document.createElement("div");
  frame.style.cssText =
    'position:absolute;inset:0;display:flex;flex-direction:column;background:#fff;font:13px "Segoe UI",Arial,sans-serif;overflow:hidden;user-select:none;color:#24282b';
  let mount = frame;
  let setCsvStyles:
    | ((options?: Pick<DelimitedOptions, "className" | "css">) => void)
    | undefined;
  if (book.sheets[0]?.csvHeader !== undefined) {
    mount = document.createElement("div");
    const shadow = mount.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    setCsvStyles = ({ className, css } = {}) => {
      style.textContent = css ?? "";
      frame.className = ["csv-body", className].filter(Boolean).join(" ");
    };
    setCsvStyles(opt.csv);
    shadow.append(style, frame);
  }
  host.append(mount);
  scroll.style.cssText =
    "flex:1;min-height:0;overflow:auto;position:relative;outline:none;overscroll-behavior:contain;overflow-anchor:none";
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "grid");
  scroll.setAttribute("aria-label", "Excel worksheet");
  const root = svg("svg", {
    style:
      "position:sticky;top:0;left:0;display:block;background:white;overflow:hidden;touch-action:pan-x pan-y",
  });
  space.append(root);
  scroll.append(space);
  frame.append(scroll);
  const announce = activeCell(scroll);
  tabs.style.cssText =
    "display:flex;height:34px;background:#f3f4f5;align-items:stretch;flex:none;border-top:1px solid #ddd";
  const strip = document.createElement("div");
  strip.style.cssText =
    "position:relative;display:flex;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;min-width:0";
  strip.setAttribute("role", "tablist");
  if (opt.showSheetTabs !== false) {
    const prev = button("‹", () => strip.scrollBy(-140, 0)),
      next = button("›", () => strip.scrollBy(140, 0));
    prev.setAttribute("aria-label", "Scroll tabs left");
    next.setAttribute("aria-label", "Scroll tabs right");
    tabs.append(prev, next, strip);
    frame.append(tabs);
  }
  const notice = button("", () => {
    closeMenu?.();
    const popup = showMenu(
      frame,
      frame.clientWidth - 320,
      frame.clientHeight - 48,
      signal,
    );
    closeMenu = popup.close;
    popup.menu.style.width = "310px";
    popup.menu.style.padding = "14px";
    popup.menu.style.lineHeight = "1.5";
    for (const line of [
      ...messages(),
      ...(sheet.csvHeader !== undefined
        ? []
        : ["Download the workbook and open it in Excel for the full view."]),
    ]) {
      const p = document.createElement("div");
      p.textContent = line;
      popup.menu.append(p);
    }
  });
  function messages() {
    return [
      ...(sheet.truncated
        ? ["Preview · filters apply to loaded rows only"]
        : []),
      ...sheet.warnings,
    ];
  }
  notice.type = "button";
  notice.style.cssText =
    "margin-left:auto;align-self:center;padding:6px 10px;color:#835507;white-space:nowrap;font-size:12px;max-width:45%;text-overflow:ellipsis;overflow:hidden;cursor:pointer;border:0;background:#fff4d2";
  tabs.append(notice);
  const measure = measureText(frame);
  const charts = chartLayer(measure);
  const digit =
    // Excel uses a 7px maximum digit width for Calibri 11 at 96 dpi.
    book.normalFont.name === "Calibri" &&
    book.normalFont.size === 11 &&
    !book.normalFont.bold
      ? 7
      : Math.max(
          0,
          ...Array.from("0123456789", (v) =>
            Math.round(measure(v, fontCSS(book.normalFont, 1))),
          ),
        ) || 7;
  const images = new Map<Uint8Array, string>();
  function image(bytes: Uint8Array, mime: string) {
    let url = images.get(bytes);
    if (!url) {
      url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: mime }),
      );
      images.set(bytes, url);
    }
    return url;
  }
  function fresh(sheet: Book["sheets"][number]) {
    return {
      revision: 0,
      showBreaks: opt.showPageBreaks ?? false,
      mask: hiddenMask(sheet, [], new Set()),
      hidden: new Set(
        [...sheet.hiddenCols].filter((c) => !sheet.groupedCols.has(c)),
      ),
      collapsed: new Set(
        sheet.groups.flatMap((g, i) => (g.collapsed ? [i] : [])),
      ),
      choices: initial(sheet),
      changed: new Set<number>(),
      selection: undefined as Range | undefined,
      cursor: undefined as Cursor | undefined,
      left: 0,
      top: 0,
    };
  }
  const states = book.sheets.map(fresh);
  let index = book.active,
    sheet = book.sheets[index],
    state = states[index];
  let z = 1,
    rowGutter = 0,
    colGutter = 0,
    L = 0,
    T = 0,
    fx = 0,
    fy = 0,
    sx = 1,
    sy = 1,
    raf = 0,
    scene: Scene;
  let pages: Pages;
  // On one-axis scroll keep stationary panes. Chart nodes have their own lifecycle.
  const panes = new Map<
    number,
    { key: string; selection?: Range; node: SVGSVGElement }
  >();
  function setPageBreaks(show: boolean) {
    if (sheet.chartSheet) return;
    state.showBreaks = show;
    layout();
  }
  let closeMenu: (() => void) | undefined;
  function render() {
    if (signal.aborted || !scene) return;
    const W = scroll.clientWidth,
      H = scroll.clientHeight;
    root.setAttribute("width", String(W));
    root.setAttribute("height", String(H));
    sx = Math.max(
      1,
      (scene.x.total + L - W) / Math.max(1, scroll.scrollWidth - W),
    );
    sy = Math.max(
      1,
      (scene.y.total + T - H) / Math.max(1, scroll.scrollHeight - H),
    );
    const left = Math.round(scroll.scrollLeft * sx),
      top = Math.round(scroll.scrollTop * sy);
    scene.selection =
      opt.enableSelection === false ? undefined : state.selection;
    if (sheet.automatic.size) {
      const ids = [
        ...scene.y.visible(0, fy),
        ...scene.y.visible(top + fy, top + H),
      ];
      let grew = false;
      for (const r of ids) {
        if (!sheet.automatic.delete(r)) continue;
        let height = sheet.defaultHeight;
        for (const [c, cell] of sheet.rows.get(r) ?? []) {
          const style = book.styles[cell.style];
          if (
            !style ||
            !scene.x.size(c) ||
            !cell.text ||
            sheet.merges.some((m) => contains(m, r, c))
          )
            continue;
          const width = Math.max(
            1,
            scene.x.size(c) / z - 4 - (style.indent ?? 0) * 10,
          );
          const font = fontCSS(style.font, 1);
          const available = Math.max(
            1,
            width -
              (sheet.filters.some((f) => f.r === r && c >= f.c && c <= f.endC)
                ? 17
                : 0),
          );
          const angle = style.rotation ?? 0;
          const rich =
            cell.runs && angle !== 255
              ? richLines(
                  cell.runs,
                  style.font,
                  1,
                  style.wrap ? available : Infinity,
                  measure,
                )
              : undefined;
          const lines = rich
            ? []
            : angle === 255
              ? Array.from(cell.text)
              : style.wrap
                ? wrapLines(cell.text, available, (t) => measure(t, font))
                : cell.text.split(/\r?\n/);
          let pixels = rich
            ? rich.reduce((n, l) => n + l.height, 0)
            : ((lines.length * (style.font.size ?? 11) * 4) / 3) * 1.16;
          if (angle && angle !== 255) {
            const radians = ((angle > 90 ? angle - 90 : angle) * Math.PI) / 180;
            const span = rich
              ? rich.reduce((n, l) => Math.max(n, l.width), 0)
              : lines.reduce((n, l) => Math.max(n, measure(l, font)), 0);
            pixels =
              Math.abs(pixels * Math.cos(radians)) +
              Math.abs(span * Math.sin(radians));
          }
          height = Math.max(
            height,
            Math.min(409, Math.ceil((pixels + 2) * 0.75)),
          );
        }
        if (height > sheet.defaultHeight) {
          sheet.heights.set(r, height);
          grew = true;
        }
      }
      if (grew) {
        layout();
        return;
      }
    }
    const target = svg("svg", { width: W, height: H });
    charts.begin();
    if (sheet.chartSheet) {
      const p = sheet.charts[0]?.preview ?? {
        issue: "missing" as const,
        pivot: false,
      };
      charts.draw(target, p, { x: 0, y: 0, width: W, height: H }, 1, 0);
      charts.end();
      root.replaceChildren(target);
      return;
    }
    const columns = [
        [L, 0, fx],
        [L + fx, left + fx, W - L - fx],
      ],
      rows = [
        [T, 0, fy],
        [T + fy, top + fy, H - T - fy],
      ];
    for (const [x, ox, width] of columns) {
      for (const [y, oy, height] of rows) {
        if (width < 1 || height < 1) continue;
        const index = Number(x !== L) + 2 * Number(y !== T);
        const key = [x, y, width, height, ox, oy].join(",");
        const old = panes.get(index);
        if (old && old.key === key && old.selection === scene.selection)
          target.append(old.node);
        else {
          pane(scene, target, { x, y, width, height }, ox, oy);
          if (!sheet.charts.length && ((x === L && fx) || (y === T && fy)))
            panes.set(index, {
              key,
              selection: scene.selection,
              node: target.lastElementChild as SVGSVGElement,
            });
        }
        if (pages) breaks(target, pages, { x, y, width, height }, ox, oy);
      }
      headers(
        target,
        scene.x,
        true,
        x,
        ox,
        width,
        T - colGutter,
        scene.selection,
        colGutter,
      );
    }
    for (const [y, oy, height] of rows)
      headers(
        target,
        scene.y,
        false,
        y,
        oy,
        height,
        L - rowGutter,
        scene.selection,
        rowGutter,
      );
    target.append(
      svg("rect", {
        x: 0,
        y: 0,
        width: L,
        height: T,
        fill: "#f2f3f4",
        stroke: "#c9cdd1",
        "data-corner": "1",
      }),
    );
    if (L && T)
      target.append(
        svg("path", {
          d: "M" + (L - 14) + " " + (T - 4) + "h10v-10Z",
          fill: "#b6bac0",
          "pointer-events": "none",
        }),
      );
    if (sheet.showOutline)
      sheet.groups.forEach((g, i) => {
        const axis = g.column ? scene.x : scene.y,
          offset = g.column ? L : T,
          frozen = g.column ? fx : fy;
        if (!(g.column ? colGutter : rowGutter)) return;
        const pos = axis.start(g.summary),
          size = axis.size(g.summary);
        const boundary = pos + (size ? size / 2 : 0);
        const screen =
          boundary - (boundary < frozen ? 0 : g.column ? left : top);
        if (
          screen < 0 ||
          screen + offset > (g.column ? W : H) ||
          (boundary >= frozen && screen < frozen)
        )
          return;
        for (let j = g.parent; j !== undefined; j = sheet.groups[j].parent)
          if (state.collapsed.has(j)) return;
        const p = offset + Math.max(8, screen),
          lane = g.level * 17 - 8;
        const closed = state.collapsed.has(i);
        const control = svg("g", {
          "data-outline": i,
          "aria-label":
            (closed ? "Expand " : "Collapse ") +
            (g.column ? "columns " : "rows ") +
            g.start +
            "-" +
            g.end,
          "aria-expanded": !closed,
          style: "cursor:pointer",
          transform:
            "translate(" +
            (g.column ? p : lane) +
            " " +
            (g.column ? lane : p) +
            ")",
        });
        control.append(
          svg("rect", {
            x: -6.5,
            y: -6.5,
            width: 13,
            height: 13,
            rx: 1,
            fill: "#f6f7f8",
            stroke: "#868d91",
          }),
          svg("path", {
            d: closed ? "M-4 0H4M0 -4V4" : "M-4 0H4",
            stroke: "#343c42",
            "stroke-width": 1.4,
          }),
        );
        target.append(control);
      });
    if (fx)
      target.append(
        svg("path", { d: "M" + (L + fx) + " 0V" + H, stroke: "#85898d" }),
      );
    if (fy)
      target.append(
        svg("path", { d: "M0 " + (T + fy) + "H" + W, stroke: "#85898d" }),
      );
    charts.end();
    root.replaceChildren(target);
  }
  function schedule() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        render();
      });
  }
  function layout() {
    panes.clear();
    const { hidden, mask } = visibility(
      sheet,
      state.collapsed,
      state.hidden,
      state.mask,
    );
    const { x, y } = dimensions(sheet, z, digit, hidden, mask);
    scroll.setAttribute("aria-rowcount", String(y.count));
    scroll.setAttribute("aria-colcount", String(x.count));
    rowGutter = colGutter = 0;
    if (sheet.showOutline)
      for (const g of sheet.groups) {
        if (g.column && opt.showColumnHeaders !== false)
          colGutter = Math.max(colGutter, 17 * g.level);
        if (!g.column && opt.showRowHeaders !== false)
          rowGutter = Math.max(rowGutter, 17 * g.level);
      }
    L =
      opt.showRowHeaders === false
        ? 0
        : rowGutter + Math.max(44, String(sheet.count).length * 8 + 12);
    T = opt.showColumnHeaders === false ? 0 : 24 + colGutter;
    fx = Math.min(
      x.start(sheet.freezeX + 1),
      Math.max(0, scroll.clientWidth - L - 32),
    );
    fy = Math.min(
      y.start(sheet.freezeY + 1),
      Math.max(0, scroll.clientHeight - T - 24),
    );
    // A long CSV preamble must not trap records behind a clipped frozen pane.
    if (sheet.csvHeader && fy < y.start(sheet.freezeY + 1)) fy = 0;
    scene = {
      charts,
      sheet,
      x,
      y,
      z,
      measure,
      image,
      styles: book.styles,
      filters: opt.enableFilters === false ? undefined : state.choices,
      grid:
        typeof opt.showGridlines === "boolean" ? opt.showGridlines : sheet.grid,
    };
    pages = state.showBreaks && !sheet.chartSheet ? paginate(scene) : undefined;
    space.style.width = sheet.chartSheet
      ? "100%"
      : "max(100%, " + Math.min(8000000, x.total + L) + "px)";
    space.style.height = sheet.chartSheet
      ? "100%"
      : "max(100%, " + Math.min(8000000, y.total + T) + "px)";
    render();
  }
  const loading = document.createElement("div");
  loading.setAttribute("role", "status");
  loading.style.cssText =
    "position:absolute;top:8px;right:12px;max-width:80%;background:#fff;padding:8px 14px;border:1px solid #ddd;box-shadow:0 2px 6px #0001;z-index:1";
  loading.hidden = true;
  frame.append(loading);
  const inFlight = new Map<number, Promise<void>>();
  let revision = 0;
  function selectSheet(id: string | number, notify = true) {
    const n =
      typeof id === "string" ? book.sheets.findIndex((s) => s.name === id) : id;
    if (!Number.isInteger(n) || !book.sheets[n])
      throw Error("Unknown worksheet: " + id);
    closeMenu?.();
    const token = ++revision;
    loading.hidden = true;
    scroll.removeAttribute("aria-busy");
    if (book.sheets[n].deferred) {
      scroll.setAttribute("aria-busy", "true");
      loading.textContent = "Loading " + book.sheets[n].name + "…";
      loading.hidden = false;
      let task = inFlight.get(n);
      if (!task) {
        task = load(n)
          .then((s) => {
            if (signal.aborted) return;
            book.sheets[n] = s;
            states[n] = fresh(s);
          })
          .finally(() => inFlight.delete(n));
        inFlight.set(n, task);
      }
      return task.then(
        () => {
          if (token !== revision || signal.aborted) return false;
          loading.hidden = true;
          scroll.removeAttribute("aria-busy");
          activate(n, notify);
          return true;
        },
        () => {
          if (token === revision && !signal.aborted) {
            scroll.removeAttribute("aria-busy");
            loading.textContent =
              "This worksheet could not be previewed. Download the workbook to view it in Excel.";
          }
          return false;
        },
      );
    }
    activate(n, notify);
    return Promise.resolve(true);
  }
  function activate(n: number, notify: boolean) {
    state.left = scroll.scrollLeft;
    state.top = scroll.scrollTop;
    index = n;
    sheet = book.sheets[n];
    state = states[n];
    strip.replaceChildren(
      ...book.sheets.map((s, i) => {
        const el = button(s.name, () => {
          selectSheet(i);
          scroll.focus({ preventScroll: true });
        });
        el.title = s.name;
        el.setAttribute("role", "tab");
        el.setAttribute("aria-selected", String(i === n));
        el.style.cssText +=
          ";box-sizing:border-box;flex:0 0 auto;width:max-content;min-width:72px;max-width:200px;overflow:hidden;text-overflow:ellipsis;border-right:1px solid #ddd;" +
          (i === n
            ? "font-weight:600;color:#107c41;background:white;box-shadow:inset 0 -3px #107c41"
            : "");
        return el;
      }),
    );
    notice.hidden = !messages().length;
    notice.textContent = sheet.truncated
      ? messages()[0]
      : sheet.warnings.size
        ? "Preview details (" + sheet.warnings.size + ")"
        : "";
    notice.title = messages().join("\n");
    if (opt.showSheetTabs === false) {
      notice.style.cssText +=
        ";position:absolute;bottom:0;right:0;background:#fff4d2";
      frame.append(notice);
    }
    revealTab();
    layout();
    scroll.scrollTo(state.left, state.top);
    render();
    announce(
      sheet,
      state.cursor?.focus ?? { r: scene.y.at(0), c: scene.x.at(0) },
    );
    if (notify) opt.onSheetChange?.(sheet.name, index);
  }
  function choose(b: Range, cursor?: Cursor) {
    if (opt.enableSelection === false) return;
    state.selection = b;
    state.cursor = cursor ?? {
      anchor: { r: b.r, c: b.c },
      focus: { r: b.endR, c: b.endC },
    };
    const focus = state.cursor.focus;
    announce(sheet, focus);
    schedule();
    const start = label(b.c) + b.r,
      end = label(b.endC) + b.endR;
    opt.onSelectionChange?.(start === end ? start : start + ":" + end);
  }
  function reveal(r: number, c: number, force = false) {
    const { x, y } = scene;
    function move(
      a: typeof x,
      id: number,
      scrollPos: number,
      frozen: number,
      extent: number,
      scale: number,
    ) {
      const p = a.start(id),
        end = a.start(id + 1);
      if (p < frozen) return scrollPos;
      if (force || p < scrollPos * scale + frozen) return (p - frozen) / scale;
      if (end > scrollPos * scale + extent) return (end - extent) / scale;
      return scrollPos;
    }
    scroll.scrollTo(
      move(x, c, scroll.scrollLeft, fx, scroll.clientWidth - L, sx),
      move(y, r, scroll.scrollTop, fy, scroll.clientHeight - T, sy),
    );
    schedule();
  }
  function hit(e: PointerEvent | MouseEvent) {
    const box = root.getBoundingClientRect(),
      x = e.clientX - box.left - L,
      y = e.clientY - box.top - T;
    return {
      r: Math.min(
        scene.y.count,
        scene.y.at(Math.max(0, y + (y < fy ? 0 : scroll.scrollTop * sy))),
      ),
      c: Math.min(
        scene.x.count,
        scene.x.at(Math.max(0, x + (x < fx ? 0 : scroll.scrollLeft * sx))),
      ),
    };
  }
  function menu(e: MouseEvent) {
    const rect = frame.getBoundingClientRect();
    closeMenu?.();
    const popup = showMenu(
      frame,
      e.clientX - rect.left,
      e.clientY - rect.top,
      signal,
    );
    closeMenu = popup.close;
    return popup;
  }
  function follow(name: string, area: Range) {
    selectSheet(name, name !== sheet.name).then((ok) => {
      if (!ok || sheet.name !== name || signal.aborted) return;
      if (area.endR > sheet.count && sheet.truncated) {
        loading.textContent = "This link is outside the loaded rows.";
        loading.hidden = false;
        return;
      }
      choose(area);
      reveal(area.r, area.c, true);
      scroll.focus({ preventScroll: true });
    });
  }
  let drag: { r: number; c: number } | undefined;
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const target = e.target as Element;
      if (sheet.chartSheet || target.closest("[data-chart]")) return;
      const note = target.closest<SVGElement>("[data-note]");
      if (note) {
        const [r, c] = note.dataset.note!.split(",").map(Number);
        const popup = menu(e);
        popup.menu.style.cssText +=
          ";width:280px;white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;line-height:1.5;user-select:text";
        popup.menu.textContent =
          sheet.rows.get(r)?.get(c)?.notes?.join("\n\n") ?? "";
        return;
      }
      const jump = target.closest<SVGElement>("[data-jump]");
      if (jump) {
        const { sheet: name, area } = JSON.parse(jump.dataset.jump!);
        follow(name, area);
        return;
      }
      const group = target.closest<SVGElement>("[data-outline]");
      if (group) {
        const id = Number(group.dataset.outline);
        if (!state.collapsed.delete(id)) state.collapsed.add(id);
        layout();
        return;
      }
      const filter = target.closest<SVGElement>("[data-filter]"),
        col = target.closest<SVGElement>("[data-col]"),
        row = target.closest<SVGElement>("[data-row]");
      if (filter) {
        const i = Number(filter.dataset.filter),
          c = Number(filter.dataset.column);
        const popup = menu(e);
        function populate(sorted: string[]) {
          if (!popup.menu.isConnected) return;
          popup.menu.replaceChildren();
          filterMenu(
            popup.menu,
            sheet,
            i,
            c,
            state.choices[i],
            sorted,
            (values) => {
              if (values) state.choices[i].set(c, values);
              else state.choices[i].delete(c);
              state.changed.add(i);
              popup.close();
              updateFilters();
              scroll.focus({ preventScroll: true });
            },
            popup.close,
          );
        }
        if (hasLargeFilter(sheet)) {
          popup.menu.textContent = "Loading…";
          dispatch(
            {
              sheet: index,
              choices: state.choices,
              changed: state.changed,
              filter: i,
              column: c,
            },
            (result) => {
              if (Array.isArray(result)) populate(result);
            },
          );
        } else populate(filterValues(sheet, i, c, state.choices[i]));
        return;
      }
      if (target.closest("a") || opt.enableSelection === false) return;
      scroll.focus({ preventScroll: true });
      const p = hit(e);
      if (col || row || target.closest("[data-corner]")) {
        choose({
          r: row ? p.r : 1,
          c: col ? p.c : 1,
          endR: row ? p.r : sheet.count,
          endC: col ? p.c : sheet.cols,
        });
        return;
      }
      const m = sheet.merges.find((m) => contains(m, p.r, p.c));
      choose(m ?? normalize(p, p));
      if (e.pointerType !== "touch") {
        drag = p;
        root.setPointerCapture(e.pointerId);
      }
    },
    { signal },
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (drag && e.buttons) {
        const p = hit(e);
        if (p.r !== drag.r || p.c !== drag.c)
          choose(extend(sheet, drag, p), { anchor: drag, focus: p });
      }
    },
    { signal },
  );
  root.addEventListener(
    "lostpointercapture",
    () => {
      drag = undefined;
    },
    { signal },
  );
  function hide(c: number) {
    if (opt.allowHideColumns !== false) {
      state.hidden.add(c);
      layout();
    }
  }
  function unhide(c?: number) {
    if (opt.allowUnhideColumns !== false) {
      if (c === undefined) state.hidden.clear();
      else state.hidden.delete(c);
      layout();
    }
  }
  function updateFilters() {
    const target = state,
      revision = ++target.revision;
    if (hasLargeFilter(sheet)) {
      dispatch(
        { sheet: index, choices: state.choices, changed: state.changed },
        (result) => {
          if (
            target.revision !== revision ||
            !(result instanceof Uint8Array) ||
            signal.aborted
          )
            return;
          target.mask = result;
          if (state === target) layout();
        },
      );
    } else {
      state.mask = hiddenMask(sheet, state.choices, state.changed);
      layout();
    }
  }
  function clearFilters() {
    state.choices.forEach((values, i) => {
      if (!sheet.filters[i].unsupported) {
        values.clear();
        state.changed.add(i);
      }
    });
    updateFilters();
  }
  function resetView() {
    states[index] = state = fresh(sheet);
    scroll.scrollTo(0, 0);
    layout();
  }
  root.addEventListener(
    "contextmenu",
    (e) => {
      const header = (e.target as Element).closest<SVGElement>("[data-col]");
      if (!header) return;
      e.preventDefault();
      const c = Number(header.dataset.col),
        popup = menu(e);
      function item(text: string, fn: () => void) {
        popup.menu.append(
          button(text, () => {
            popup.close();
            fn();
          }),
        );
      }
      if (opt.allowHideColumns !== false)
        item("Hide " + label(c), () => hide(c));
      if (opt.allowUnhideColumns !== false && state.hidden.size)
        item("Unhide all columns", () => unhide());
      if (opt.enableFilters !== false && sheet.filters.length)
        item("Clear filters", clearFilters);
      item(state.showBreaks ? "Hide page breaks" : "Show page breaks", () =>
        setPageBreaks(!state.showBreaks),
      );
      item("Reset view", resetView);
    },
    { signal },
  );
  scroll.addEventListener(
    "keydown",
    (e) => {
      if (opt.enableSelection === false) return;
      if (e.altKey || e.isComposing || e.defaultPrevented) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && (e.key === "PageUp" || e.key === "PageDown")) {
        e.preventDefault();
        const n = index + (e.key === "PageDown" ? 1 : -1);
        if (book.sheets[n]) selectSheet(n);
        return;
      }
      if (sheet.chartSheet) return;
      if (e.key === "Enter" && state.cursor) {
        const p = state.cursor.focus;
        const { r, c } = sheet.merges.find((m) => contains(m, p.r, p.c)) ?? p;
        const cell = sheet.rows.get(r)?.get(c);
        if (cell?.jump || cell?.link) {
          e.preventDefault();
          if (cell.jump) follow(cell.jump.sheet, cell.jump.area);
          else window.open(cell.link, "_blank", "noopener,noreferrer");
          return;
        }
      }
      if (e.key === "Escape") {
        closeMenu?.();
        const p = state.cursor?.anchor;
        if (p) choose(extend(sheet, p, p));
        return;
      }
      if (
        ![
          "ArrowDown",
          "ArrowRight",
          "ArrowLeft",
          "ArrowUp",
          "Home",
          "End",
          "PageUp",
          "PageDown",
        ].includes(e.key) &&
        !(ctrl && e.key.toLowerCase() === "a") &&
        !(e.key === " " && (ctrl || e.shiftKey))
      )
        return;
      e.preventDefault();
      const nav = navigate(
        sheet,
        scene.x,
        scene.y,
        state.cursor,
        e.key,
        ctrl,
        e.shiftKey,
        scroll.clientHeight - T - fy,
      );
      if (!nav) return;
      choose(nav.area, nav);
      if (e.key === "Home" && ctrl) scroll.scrollTo(0, 0);
      else if (e.key === "Home") scroll.scrollLeft = 0;
      else if (e.key !== " " && e.key.toLowerCase() !== "a")
        reveal(nav.focus.r, nav.focus.c);
    },
    { signal },
  );
  scroll.addEventListener(
    "wheel",
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || !e.deltaY || sheet.chartSheet) return;
      e.preventDefault();
      const pos = hit(e),
        oldX = scene.x.start(pos.c),
        oldY = scene.y.start(pos.r);
      const beforeX = scroll.scrollLeft * sx,
        beforeY = scroll.scrollTop * sy;
      setZoom(Math.round((z - Math.sign(e.deltaY) * 0.1) * 100) / 100);
      scroll.scrollTo(
        (beforeX + (pos.c > sheet.freezeX ? scene.x.start(pos.c) - oldX : 0)) /
          sx,
        (beforeY + (pos.r > sheet.freezeY ? scene.y.start(pos.r) - oldY : 0)) /
          sy,
      );
    },
    { signal, passive: false },
  );
  scroll.addEventListener(
    "copy",
    (e) => {
      const b = state.selection;
      if (!b || !e.clipboardData || opt.enableCopy === false) return;
      if ((b.endR - b.r + 1) * (b.endC - b.c + 1) > 1000000) {
        sheet.warnings.add("Copy limit: 1,000,000 cells");
        notice.hidden = false;
        notice.textContent = "Copy limit: 1,000,000 cells";
        return;
      }
      const rows: string[] = [];
      for (let r = b.r; r <= b.endR; r++)
        if (scene.y.size(r)) {
          const line: string[] = [];
          for (let c = b.c; c <= b.endC; c++)
            if (scene.x.size(c)) {
              const v = sheet.rows.get(r)?.get(c)?.text ?? "";
              line.push(
                /[\t\n\r"]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v,
              );
            }
          rows.push(line.join("\t"));
        }
      e.preventDefault();
      e.clipboardData.setData("text/plain", rows.join("\r\n"));
    },
    { signal },
  );
  scroll.addEventListener(
    "scroll",
    () => {
      closeMenu?.();
      schedule();
    },
    { signal },
  );
  function revealTab() {
    const tab = strip.children[index] as HTMLElement | undefined;
    if (!tab || !strip.clientWidth) return;
    const start = tab.offsetLeft,
      end = start + tab.offsetWidth;
    if (start < strip.scrollLeft || tab.offsetWidth > strip.clientWidth)
      strip.scrollLeft = start;
    else if (end > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = end - strip.clientWidth;
  }
  const observer = new ResizeObserver(() => {
    layout();
    revealTab();
  });
  function destroy() {
    life.abort();
    observer.disconnect();
    cancelAnimationFrame(raf);
    for (const url of images.values()) URL.revokeObjectURL(url);
    mount.remove();
  }
  function setZoom(value: number) {
    const next = Number.isFinite(value)
      ? Math.max(0.25, Math.min(4, value))
      : 1;
    if (next !== z) {
      z = next;
      layout();
    }
  }
  z = Number.isFinite(zoom) ? Math.max(0.25, Math.min(4, zoom)) : 1;
  try {
    selectSheet(opt.initialSheet ?? index, false);
    observer.observe(scroll);
  } catch (error) {
    destroy();
    throw error;
  }
  return {
    destroy,
    setZoom,
    setPageBreaks,
    setCsvStyles,
    selectSheet,
    clearFilters,
    resetView,
    get selection() {
      return state.selection ? { ...state.selection } : undefined;
    },
    get zoom() {
      return z;
    },
    get activeSheet() {
      return sheet.name;
    },
    get loadedSheets() {
      return book.sheets.filter((s) => !s.deferred).map((s) => s.name);
    },
    get sheets() {
      return book.sheets.map((s) => s.name);
    },
    get truncated() {
      return sheet.truncated;
    },
    scrollToCell(s: string) {
      const { r, c } = address(s);
      reveal(r, c, true);
    },
    selectRange(s: string) {
      const b = range(s);
      choose(b);
      reveal(b.r, b.c);
      scroll.focus({ preventScroll: true });
    },
    hideColumn(s: string) {
      hide(address(s + "1").c);
    },
    unhideColumn(s?: string) {
      unhide(s ? address(s + "1").c : undefined);
    },
  };
}
