import { type Xml, clamp, relationships, xml, type Parts } from "./index.js";
export function tint(rgb: string, t: number) {
  const v = rgb.match(/../g)!.map((x) => parseInt(x, 16) / 255);
  const l = (Math.max(...v) + Math.min(...v)) / 2;
  const next = t < 0 ? l * (1 + t) : l + (1 - l) * t;
  const scale = Math.min(next, 1 - next) / (Math.min(l, 1 - l) || 1);
  return (
    "#" +
    v
      .map((x) =>
        Math.round(clamp(next + (x - l) * scale, 0, 1) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function themePalette(theme?: Xml) {
  const scheme = theme?.find("clrScheme");
  const palette =
    "lt1 dk1 lt2 dk2 accent1 accent2 accent3 accent4 accent5 accent6 hlink folHlink"
      .split(" ")
      .map((name, i) => {
        const item = scheme?.one(name)?.children[0]?.a;
        return (
          item?.lastClr ||
          item?.val ||
          "FFFFFF 000000 EEECE1 1F497D 4F81BD C0504D 9BBB59 8064A2 4BACC6 F79646 0000FF 800080".split(
            " ",
          )[i]
        );
      });
  return palette;
}
export function external(value: string) {
  if (!/^(https?:\/\/|mailto:)/i.test(value) || /[\x00-\x1f\x7f]/.test(value))
    return;
  try {
    new URL(value);
    return value;
  } catch {
    return;
  }
}

export const emu = (n: unknown) => Number(n) / 9525;
export const points = (n: number) => (n * 4) / 3;
export function fontStack(name?: string) {
  return (
    (name && !/["\\;\n\r]/.test(name) ? '"' + name + '", ' : "") +
    "Calibri, Arial, sans-serif"
  );
}
export function resources(parts: Parts) {
  const cache = new Map<string, ReturnType<typeof relationships>>();
  function links(file: string) {
    let map = cache.get(file);
    if (!map) {
      map = relationships(parts, file);
      cache.set(file, map);
    }
    return map;
  }
  function related(file: string, kind: string) {
    for (const link of links(file).values())
      if (!link.external && link.kind === kind) return link.target;
  }
  function part(file?: string) {
    if (file && parts.has(file)) return xml(parts.get(file));
  }
  function target(file: string, id: string) {
    const link = links(file).get(id);
    if (!link) return;
    return link.external ? external(link.target) : link.target;
  }
  return { part, links, related, target };
}
export function unsupported(label: string, app: string) {
  return (
    label +
    " is unavailable in this preview. Download the file and open it in " +
    app +
    "."
  );
}
