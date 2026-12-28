export type Padding =
  | number
  | Partial<Record<"top" | "right" | "bottom" | "left", number>>;
export function dim(v: unknown, d: number, min = 0) {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= 100000
    ? v
    : d;
}
export function padding(v: Padding | undefined, d: number) {
  const side = (key: "top" | "right" | "bottom" | "left") =>
    dim(typeof v === "number" ? v : v?.[key], d);
  return {
    top: side("top"),
    right: side("right"),
    bottom: side("bottom"),
    left: side("left"),
  };
}
export const px = (v: number) => v + "px";
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  css = "",
  text = "",
) {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = text;
  return e;
}
