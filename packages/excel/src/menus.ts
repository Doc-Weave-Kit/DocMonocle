import type { Sheet } from "./model.js";
import { type Choices } from "./layout.js";
export function button(text: string, action: () => void) {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = text;
  el.style.cssText =
    "font:inherit;border:0;background:transparent;color:inherit;padding:6px 12px;cursor:pointer;white-space:nowrap";
  el.onclick = action;
  return el;
}
export function showMenu(
  host: HTMLElement,
  x: number,
  y: number,
  lifetime: AbortSignal,
) {
  const menu = document.createElement("div");
  menu.style.cssText =
    "position:absolute;z-index:3;display:flex;flex-direction:column;background:white;padding:6px;box-shadow:0 4px 18px #1424332b;border:1px solid #ccc;border-radius:4px;overflow:auto;max-height:95%;max-width:95%;color:#242729;box-sizing:border-box";
  host.append(menu);
  const events = new AbortController();
  const observer = new ResizeObserver(position);
  observer.observe(menu);
  const close = () => {
    observer.disconnect();
    menu.remove();
    events.abort();
    lifetime.removeEventListener("abort", close);
  };
  lifetime.addEventListener("abort", close);
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!menu.contains(e.target as Node)) close();
    },
    { signal: events.signal, capture: true },
  );
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  function position() {
    if (!menu.isConnected) return;
    menu.style.left =
      Math.max(0, Math.min(x, host.clientWidth - menu.offsetWidth)) + "px";
    menu.style.top =
      Math.max(0, Math.min(y, host.clientHeight - menu.offsetHeight)) + "px";
    if (!menu.contains(document.activeElement))
      menu.querySelector("button")?.focus({ preventScroll: true });
  }
  return { menu, close };
}
export function filterMenu(
  menu: HTMLElement,
  sheet: Sheet,
  index: number,
  c: number,
  choices: Choices,
  sorted: string[],
  apply: (allowed?: Set<string>) => void,
  close: () => void,
) {
  const filter = sheet.filters[index];
  menu.style.width = "236px";
  if (filter.unsupported) {
    menu.textContent = "Saved filter is read-only.";
    menu.append(button("Close", close));
    return;
  }
  menu.append(button("Clear column filter", () => apply()));
  const values = new Set(sorted);
  const list = document.createElement("div");
  list.style.cssText =
    "overflow:auto;height:180px;flex-shrink:0;border-block:1px solid #ddd";
  const choice = choices.get(c);
  const allowed =
    typeof choice === "number" ? new Set(filter.criteria.get(c)) : choice;
  const selected = new Set(
    allowed ? sorted.filter((v) => allowed.has(v)) : values,
  );

  function check(text: string, checked: boolean, update: (v: boolean) => void) {
    const row = document.createElement("label"),
      el = document.createElement("input");
    row.style.cssText =
      "display:block;white-space:pre;overflow:hidden;text-overflow:ellipsis;line-height:24px;height:24px;cursor:pointer";
    el.type = "checkbox";
    el.checked = checked;
    el.style.accentColor = "#107c41";
    el.onchange = () => update(el.checked);
    row.append(el, " " + text);
    row.title = text;
    return row;
  }
  const all = check("(Select All)", false, (on) => {
    selected.clear();
    if (on) for (const value of values) selected.add(value);
    render();
  });
  const input = all.querySelector("input")!;
  const inner = document.createElement("div");
  inner.style.height = sorted.length * 24 + "px";
  list.append(inner);
  function sync() {
    input.checked = selected.size === values.size;
    input.indeterminate = !!selected.size && !input.checked;
  }
  function render() {
    const i = Math.floor(list.scrollTop / 24);
    inner.style.boxSizing = "border-box";
    inner.style.paddingTop = i * 24 + "px";
    inner.replaceChildren(
      ...sorted.slice(i, i + 12).map((v) =>
        check(v || "(Blanks)", selected.has(v), (on) => {
          if (on) selected.add(v);
          else selected.delete(v);
          sync();
        }),
      ),
    );
    sync();
  }
  list.onscroll = render;
  render();
  const footer = document.createElement("div");
  footer.style.cssText =
    "display:flex;justify-content:flex-end;gap:4px;padding-top:6px";
  const ok = button("OK", () => apply(input.checked ? undefined : selected));
  ok.style.cssText += ";background:#107c41;color:white;border-radius:3px";
  footer.append(ok, button("Cancel", close));
  menu.append(all, list, footer);
}
