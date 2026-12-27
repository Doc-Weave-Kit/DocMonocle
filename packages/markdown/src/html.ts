// Never parse document HTML in a live DOM. Only these tags can become elements.
// Attributes are copied individually by the renderer after URL policy checks.
const tags = new Set(
  "a abbr b blockquote br cite code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s samp small span strike strong sub summary sup table tbody td tfoot th thead tr u ul var wbr".split(
    " ",
  ),
);
export type Fragment =
  | string
  | { name: string; close: boolean; attrs: Record<string, string> };
export function fragments(text: string): Fragment[] {
  const out: Fragment[] = [];
  const token =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z]\w*)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  let offset = 0;
  for (const m of text.matchAll(token)) {
    if (m.index! > offset) out.push(text.slice(offset, m.index));
    offset = m.index! + m[0].length;
    if (!m[2]) continue;
    const name = m[2].toLowerCase();
    if (!tags.has(name)) {
      out.push(m[0]);
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of m[3].matchAll(
      /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g,
    )) {
      const key = a[1].toLowerCase();
      if (
        /^(href|src|alt|title|width|height|open|align|colspan|rowspan)$/.test(
          key,
        )
      )
        attrs[key] = a[2] ?? a[3] ?? a[4] ?? "";
    }
    out.push({ name, close: !!m[1], attrs });
    if (out.length > 50000)
      throw Error("Markdown HTML exceeds the preview limit.");
  }
  if (offset < text.length) out.push(text.slice(offset));
  return out;
}
