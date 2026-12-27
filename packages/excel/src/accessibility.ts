import { label, type Sheet } from "./model.js";
import type { Point } from "./navigation.js";
import { contains } from "./layout.js";
let serial = 0;

// Expose one logical cell even when frozen panes draw the same value twice.
export function activeCell(scroll: HTMLElement) {
  const row = document.createElement("div");
  row.style.cssText =
    "position:absolute;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  row.setAttribute("role", "row");
  scroll.setAttribute("aria-readonly", "true");
  scroll.append(row);
  return (sheet: Sheet, focus?: Point) => {
    scroll.setAttribute("aria-label", sheet.name + " worksheet");
    if (!focus || sheet.chartSheet) {
      scroll.removeAttribute("aria-activedescendant");
      row.replaceChildren();
      return;
    }
    const merged = sheet.merges.find((m) => contains(m, focus.r, focus.c));
    const { r, c } = merged ?? focus,
      cell = sheet.rows.get(r)?.get(c);
    const item = document.createElement("div");
    item.id = "dm-active-" + ++serial;
    item.setAttribute("role", "gridcell");
    item.setAttribute("aria-colindex", String(c));
    row.setAttribute("aria-rowindex", String(r));
    if (merged) {
      item.setAttribute("aria-colspan", String(merged.endC - c + 1));
      item.setAttribute("aria-rowspan", String(merged.endR - r + 1));
    }
    const header = sheet.filters.find(
      (f) => r > f.r && r <= f.endR && c >= f.c && c <= f.endC,
    );
    const name = header ? sheet.rows.get(header.r)?.get(c)?.text : undefined;
    const description = [
      label(c) + r,
      name,
      cell?.text || "Blank",
      cell?.link || cell?.jump ? "Link. Press Enter to open." : "",
      cell?.notes?.join(" "),
    ]
      .filter(Boolean)
      .join(", ");
    item.setAttribute("aria-label", description);
    row.replaceChildren(item);
    scroll.setAttribute("aria-activedescendant", item.id);
  };
}
