import { themePalette, tint } from "../../ooxml/src/resources.js";
export { tint };
import { type Xml, yes, clamp } from "../../ooxml/src/index.js";
import type { Font, Style, Edge } from "./model.js";
const indexed = (
  "000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF ".repeat(2) +
  "800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333"
).split(" ");
export function parseStyles(root?: Xml, theme?: Xml) {
  const palette = themePalette(theme);
  const custom = root?.find("indexedColors")?.children;
  function color(node?: Xml) {
    if (!node) return;
    const a = node.a;
    const rgb = (
      a.rgb ??
      palette[Number(a.theme)] ??
      custom?.[+a.indexed]?.a.rgb ??
      indexed[+a.indexed]
    )?.slice(-6);
    if (rgb && /^[a-f0-9]{6}$/i.test(rgb))
      return tint(rgb, Number(a.tint) || 0);
  }
  function font(n?: Xml) {
    const f: Font = {};
    if (!n) return f;
    f.name = (n.one("name") || n.one("rFont"))?.a.val;
    if (n.one("sz")) f.size = clamp(+n.one("sz")!.a.val, 1, 409);
    f.color = color(n.one("color"));
    for (const [name, key] of [
      ["b", "bold"],
      ["i", "italic"],
      ["u", "underline"],
      ["strike", "strike"],
    ] as const) {
      const item = n.one(name);
      if (item) f[key] = !["0", "false", "none"].includes(item.a.val);
    }
    return Object.fromEntries(
      Object.entries(f).filter(([, v]) => v !== undefined),
    ) as Font;
  }
  const fonts = root?.one("fonts")?.children.map(font) ?? [];
  const fills =
    root?.one("fills")?.children.map((n) => {
      const pattern = n.one("patternFill");
      const type = pattern?.a.patternType;
      if (!pattern || type === "none") return;
      const fg = color(pattern.one("fgColor")),
        bg = color(pattern.one("bgColor"));
      if (!type || type === "solid") return { bg: fg ?? bg };
      return { bg: bg ?? "#fff", pattern: { type, ink: fg ?? "#000" } };
    }) ?? [];
  const borders =
    root?.one("borders")?.children.map((n) => {
      const edges: Record<string, Edge> = {};
      for (const child of n.children)
        if (child.a.style && child.a.style !== "none")
          edges[child.name] = {
            type: child.a.style,
            color: color(child.one("color")) || "#000",
          };
      return edges;
    }) ?? [];
  const formats = new Map(
    root?.one("numFmts")?.children.map((n) => [n.a.numFmtId, n.a.formatCode]),
  );
  const styles: Style[] = (root?.one("cellXfs")?.children ?? []).map((n) => {
    const a = { ...root?.one("cellStyleXfs")?.children[+n.a.xfId]?.a, ...n.a };
    const align = n.one("alignment")?.a ?? {};
    return {
      customFont: +a.fontId > 0,
      font: fonts[+a.fontId] ?? fonts[0] ?? {},
      ...fills[+a.fillId],
      edges: borders[+a.borderId] ?? {},
      format: formats.get(a.numFmtId) ?? (+a.numFmtId || 0),
      align: align.horizontal,
      vertical: align.vertical,
      indent: +align.indent || 0,
      rotation: +align.textRotation || 0,
      wrap: yes(align.wrapText),
      shrink: yes(align.shrinkToFit),
    };
  });
  if (!styles.length) styles.push({ font: {}, edges: {}, format: 0 });
  function string(node: Xml) {
    const runs = node
      .all("r")
      .map((n) => ({ text: n.one("t")?.text ?? "", font: font(n.one("rPr")) }));
    return runs.length
      ? { text: runs.map((r) => r.text).join(""), runs }
      : { text: node.one("t")?.text ?? "" };
  }
  const dxfs =
    root?.one("dxfs")?.children.map((n) => {
      const pattern = n.find("patternFill");
      const edges: Record<string, Edge> = {};
      for (const side of n.one("border")?.children ?? [])
        if (side.a.style && side.a.style !== "none")
          edges[side.name] = {
            type: side.a.style,
            color: color(side.one("color")) ?? "#000",
          };
      return {
        font: font(n.one("font")),
        bg: color(pattern?.one("bgColor")) ?? color(pattern?.one("fgColor")),
        edges,
      };
    }) ?? [];
  const normal = root
    ?.one("cellStyles")
    ?.children.find((n) => n.a.builtinId === "0" || n.a.name === "Normal");
  const xf = root?.one("cellStyleXfs")?.children[Number(normal?.a.xfId ?? 0)];
  const normalFont = fonts[Number(xf?.a.fontId ?? 0)] ?? fonts[0] ?? {};
  return { styles, string, color, palette, dxfs, normalFont };
}
