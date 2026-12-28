import { address, type Cell, type Sheet } from "./model.js";

export { external } from "../../ooxml/src/resources.js";

// Deliberately closed grammar. Never interpret function calls, names or external references.
export function hyperlink(
  formula: string,
  sheet: Sheet,
  raw: WeakMap<Cell, number>,
) {
  const start = /^\s*=?\s*(?:_xlfn\.)?HYPERLINK\s*\(\s*/i.exec(formula);
  if (!start || formula.length > 8192) return;
  let i = start[0].length;
  const token = /("(?:""|[^"])*"|\$?[A-Z]{1,3}\$?\d{1,7})\s*([&,;)])\s*/iy;
  let text = "",
    target: string | undefined;
  while (i < formula.length) {
    token.lastIndex = i;
    const match = token.exec(formula);
    if (!match) return;
    i = token.lastIndex;
    const [, part, end] = match;
    if (part.startsWith('"')) text += part.slice(1, -1).replaceAll('""', '"');
    else {
      try {
        const { r, c } = address(part),
          cell = sheet.rows.get(r)?.get(c);
        if (!cell || cell.formula || cell.center) return;
        text += cell.numeric ? (raw.get(cell) ?? cell.text) : cell.text;
      } catch {
        return;
      }
    }
    if (text.length > 32767) return;
    if (end === ")")
      return i === formula.length
        ? { target: target ?? text, label: text }
        : undefined;
    if (end !== "&") {
      if (target !== undefined) return;
      target = text;
      text = "";
    }
  }
}
