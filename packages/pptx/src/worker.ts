import { unpack, yes, clamp, type Xml } from "../../ooxml/src/index.js";
import {
  emu,
  points,
  resources,
  unsupported,
  themePalette,
  fontStack,
  tint,
} from "../../ooxml/src/resources.js";
import { readChart, themeColors } from "../../charts/src/parser.js";
import { fail } from "../../charts/src/model.js";
import type { Deck, SlideObject, Style, Paragraph } from "./model.js";

const val = (x: unknown, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
const px = (x: unknown, d = 0) =>
  clamp(val(x, d * 9525) / 9525, -100000, 100000) + "px";
const hidden = (s?: string) => s === "0" || s === "false";
const ph = (n?: Xml) =>
  n?.children.find((c) => c.name.startsWith("nv"))?.find("ph")?.a;
const tree = (n?: Xml) => n?.one("cSld")?.one("spTree")?.children ?? [];
// Numeric freeform paths use their own view box. Reject guides or arc formulas
// instead of silently treating symbolic coordinates as zeros.
function freeform(geom: Xml, w: number, h: number) {
  const paths = geom.one("pathLst")?.all("path");
  if (paths?.length !== 1) return;
  const path = paths[0],
    x = val(path.a.w, w * 9525),
    y = val(path.a.h, h * 9525);
  if (x <= 0 || y <= 0 || path.children.length > 8192) return;
  const commands: string[] = [];
  for (const c of path.children) {
    if (c.name === "close") {
      commands.push("Z");
      continue;
    }
    const op = new Map([
      ["moveTo", "M"],
      ["lnTo", "L"],
      ["cubicBezTo", "C"],
      ["quadBezTo", "Q"],
    ]).get(c.name);
    if (!op) return;
    const pts = c.all("pt");
    if (pts.length !== (op === "C" ? 3 : op === "Q" ? 2 : 1)) return;
    const coords = pts.flatMap((pt) => [
      (Number(pt.a.x) * w) / x,
      (Number(pt.a.y) * h) / y,
    ]);
    if (!coords.every((n) => Number.isFinite(n) && Math.abs(n) < 100000))
      return;
    commands.push(op + coords.join(" "));
  }
  return commands.join(" ");
}
function parse(data: ArrayBuffer): Deck {
  const parts = unpack(data),
    { part, related, target, links } = resources(parts);
  const file = related("", "officeDocument") || "ppt/presentation.xml",
    presentation = part(file);
  if (presentation?.name !== "presentation")
    throw Error("Expected a PowerPoint presentation");
  const size = presentation.one("sldSz")?.a,
    width = emu(size?.cx),
    height = emu(size?.cy);
  if (!(width > 0 && height > 0 && width <= 20000 && height <= 20000))
    throw Error("Invalid slide size");
  const deck: Deck = { width, height, slides: [], images: new Map() },
    budget = { used: 0 };
  const slides = presentation.one("sldIdLst")?.all("sldId") || [];
  if (!slides.length || slides.length > 2000)
    throw Error("Expected 1–2,000 slides");
  let objects = 0,
    runs = 0;
  const shared = new Map<string, Xml>();
  function reuse(path: string) {
    if (!shared.has(path)) {
      const node = part(path);
      if (node) shared.set(path, node);
    }
    return shared.get(path);
  }
  for (const id of slides) {
    const path = target(file, id.a["r:id"]);
    if (!path) throw Error("Missing slide relationship");
    const slide = part(path);
    if (!slide) throw Error("Missing slide");
    const layoutPath = related(path, "slideLayout") || "",
      layout = reuse(layoutPath),
      masterPath = related(layoutPath, "slideMaster") || "",
      master = reuse(masterPath);
    const theme = reuse(related(masterPath, "theme") || ""),
      palette = themePalette(theme);
    const scheme: Record<string, string> = {
      bg1: "lt1",
      tx1: "dk1",
      bg2: "lt2",
      tx2: "dk2",
      ...master?.one("clrMap")?.a,
      ...layout?.find("overrideClrMapping")?.a,
      ...slide.find("overrideClrMapping")?.a,
    };
    function color(node?: Xml, fallback = "") {
      if (!node) return fallback;
      if (node.one("noFill")) return "transparent";
      const fill = node.one("solidFill") || node,
        c = fill.one("srgbClr") || fill.one("schemeClr") || fill.one("sysClr");
      if (!c) return fallback;
      const raw = c.a.val,
        key = Object.hasOwn(scheme, raw) ? scheme[raw] : raw;
      const rgb =
        c.name === "schemeClr"
          ? palette[
              "lt1 dk1 lt2 dk2 accent1 accent2 accent3 accent4 accent5 accent6 hlink folHlink"
                .split(" ")
                .indexOf(key)
            ]
          : c.a.lastClr || raw;
      if (!/^[0-9a-f]{6}$/i.test(rgb || "")) return fallback;
      let hex = "#" + rgb;
      for (const t of c.children) {
        const n = clamp(+t.a.val / 100000, 0, 1);
        if (t.name === "tint" || t.name === "lumOff")
          hex = tint(hex.slice(1), t.name === "tint" ? 1 - n : n);
        if (t.name === "shade" || t.name === "lumMod")
          hex = tint(hex.slice(1), n - 1);
      }
      const alpha = c.one("alpha");
      return (
        hex +
        (alpha
          ? Math.round(clamp(+alpha.a.val / 100000, 0, 1) * 255)
              .toString(16)
              .padStart(2, "0")
          : "")
      );
    }
    function fill(n?: Xml, fallback = "transparent") {
      const g = n?.one("gradFill"),
        stops = g?.one("gsLst")?.all("gs") || [];
      if (stops.length >= 2)
        return (
          "linear-gradient(" +
          (90 + val(g?.one("lin")?.a.ang) / 60000) +
          "deg," +
          stops
            .map(
              (s) =>
                color(s, "transparent") +
                " " +
                clamp(+s.a.pos / 1000, 0, 100) +
                "%",
            )
            .join(",") +
          ")"
        );
      return color(n, fallback);
    }
    function media(owner: string, n?: Xml) {
      const src = target(owner, n?.find("blip")?.a["r:embed"] || "");
      if (!src || !/[.](png|jpe?g)$/i.test(src)) return;
      const b = parts.get(src);
      if (!b) return;
      deck.images.set(src, b);
      return src;
    }
    function link(owner: string, node?: Xml) {
      const id = node?.one("hlinkClick")?.a["r:id"];
      if (!id) return;
      const rel = links(owner).get(id);
      if (!rel) return;
      if (rel.external) return target(owner, id);
      if (rel.kind === "slide") return "#" + rel.target;
    }
    function paragraphs(
      owner: string,
      body?: Xml,
      bases: Xml[] = [],
      type = "body",
      defaultColor = "#171a20",
    ): Paragraph[] {
      const title = type === "title" || type === "ctrTitle";
      const masterText = master
        ?.one("txStyles")
        ?.one(
          title
            ? "titleStyle"
            : type === "body" || type === "obj"
              ? "bodyStyle"
              : "otherStyle",
        );
      const numbering = new Map<string, number>();
      return (body?.all("p") || []).map((p) => {
        const props = p.one("pPr"),
          level = "lvl" + (val(props?.a.lvl) + 1) + "pPr";
        const styles = [
          presentation?.one("defaultTextStyle")?.one(level),
          masterText?.one(level),
          ...bases.map((b) => b.one("txBody")?.one("lstStyle")?.one(level)),
          body?.one("lstStyle")?.one(level),
          props,
        ];
        const a = Object.assign({}, ...styles.map((n) => n?.a)),
          style: Style = {
            textAlign:
              ({ ctr: "center", r: "right", just: "justify" } as Style)[
                a.algn
              ] || "left",
            paddingLeft: px(a.marL),
            textIndent: px(a.indent),
          };
        const spacing = props?.one("lnSpc")?.one("spcPct");
        if (spacing)
          style.lineHeight = String(clamp(+spacing.a.val / 100000, 0.5, 5));
        const bullet = styles
          .slice()
          .reverse()
          .find(
            (n) => n?.one("buChar") || n?.one("buNone") || n?.one("buAutoNum"),
          );
        const auto = bullet?.one("buAutoNum")?.a;
        let marker = bullet?.one("buChar")?.a.char;
        if (auto) {
          const index = numbering.get(level) ?? val(auto.startAt, 1);
          numbering.set(level, index + 1);
          const format = auto.type || "arabicPeriod";
          const letter = String.fromCharCode(
            (format.startsWith("alphaUc") ? 65 : 97) + ((index - 1) % 26),
          );
          const number =
            format.startsWith("alpha") && index <= 26 ? letter : String(index);
          marker =
            (format.endsWith("ParenBoth") ? "(" : "") +
            number +
            (format.includes("Paren")
              ? ")"
              : format.endsWith("Plain")
                ? ""
                : ".");
        } else numbering.delete(level);
        const result: Paragraph = { style, runs: [] };
        for (const r of p.children) {
          if (!["r", "fld", "br"].includes(r.name)) continue;
          if (++runs > 250000) throw Error("Slide text limit exceeded");
          const rp = r.one("rPr"),
            list = [...styles.map((s) => s?.one("defRPr")), rp];
          const props = Object.assign({}, ...list.map((x) => x?.a));
          let family = list
            .slice()
            .reverse()
            .find((n) => n?.one("latin"))
            ?.one("latin")?.a.typeface;
          if (!family || family.startsWith("+"))
            family = theme
              ?.find(title ? "majorFont" : "minorFont")
              ?.one("latin")?.a.typeface;
          const f: Style = {
            fontSize:
              points(clamp(val(props.sz, title ? 3200 : 1800) / 100, 1, 500)) +
              "px",
            fontFamily: fontStack(family),
            fontWeight: yes(props.b) ? "700" : "400",
            fontStyle: yes(props.i) ? "italic" : "normal",
            color: list.reduce((v, n) => color(n, v), defaultColor),
            textDecoration:
              props.u && props.u !== "none"
                ? "underline"
                : props.strike && props.strike !== "noStrike"
                  ? "line-through"
                  : "none",
          };
          if (props.baseline)
            f.verticalAlign = clamp(+props.baseline / 1000, -100, 100) + "%";
          if (!result.runs.length && marker)
            result.runs.push({
              text: marker + " ",
              style: f,
            });
          result.runs.push({
            text: r.name === "br" ? "\n" : r.one("t")?.text || "",
            style: f,
            link: link(owner, rp),
          });
        }
        return result;
      });
    }
    function shape(owner: string, n: Xml): SlideObject {
      if (++objects > 30000) throw Error("Too many slide objects");
      const p = ph(n),
        match =
          p && owner === path
            ? tree(layout).find(
                (x) => ph(x) && (ph(x)?.idx || "0") === (p.idx || "0"),
              )
            : undefined;
      const type = p?.type || ph(match)?.type || (p ? "obj" : "other"),
        base = p
          ? tree(master).find(
              (x) =>
                ph(x)?.type ===
                (type === "ctrTitle"
                  ? "title"
                  : type === "obj"
                    ? "body"
                    : type),
            )
          : undefined;
      const bases = [base, match].filter((x): x is Xml => !!x),
        chain = [...bases, n];
      const prop = (x: Xml) => x.one("spPr") || x.one("grpSpPr");
      const transform = (x: Xml) => x.one("xfrm") || prop(x)?.one("xfrm");
      const last = (fn: (x: Xml) => Xml | undefined) =>
        chain.map(fn).reverse().find(Boolean);
      const tr = last(transform),
        off = last((x) => transform(x)?.one("off"))?.a,
        ext = last((x) => transform(x)?.one("ext"))?.a;
      const props = prop(n),
        style = n.one("style"),
        line = props?.one("ln"),
        nv = n.find("cNvPr");
      const kind =
        props?.one("prstGeom")?.a.prst ||
        (n.name === "cxnSp" ? "line" : "rect");
      const obj: SlideObject = {
        x: emu(val(off?.x)),
        y: emu(val(off?.y)),
        w: Math.max(1, emu(val(ext?.cx, 9525 * 250))),
        h: Math.max(1, emu(val(ext?.cy, 9525 * 55))),
        rotation: val(tr?.a.rot) / 60000,
        flipX: yes(tr?.a.flipH),
        flipY: yes(tr?.a.flipV),
        name: nv?.a.name || n.name,
        kind,
        style: {},
        body: {},
        paragraphs: [],
        link: link(owner, nv),
      };
      if (![obj.x, obj.y, obj.w, obj.h].every((x) => Math.abs(x) < 100000))
        throw Error("Invalid slide object geometry");
      if (n.name === "grpSp") {
        const origin = tr?.one("chOff")?.a,
          extent = tr?.one("chExt")?.a;
        obj.children = objectsFor(owner, n.children);
        const sx = obj.w / (emu(val(extent?.cx)) || obj.w),
          sy = obj.h / (emu(val(extent?.cy)) || obj.h);
        obj.group = { sx, sy, x: emu(val(origin?.x)), y: emu(val(origin?.y)) };
      } else if (n.name === "pic") {
        obj.image = media(owner, n);
        const crop = n.find("srcRect")?.a;
        if (crop)
          obj.crop = ["l", "t", "r", "b"].map((k) =>
            clamp(val(crop[k]) / 100000, -1, 1),
          );
        if (!obj.image || n.find("videoFile") || n.find("audioFile"))
          obj.notice = unsupported("This media object", "PowerPoint");
      } else if (n.name === "graphicFrame") {
        const chart = n.find("chart"),
          table = n.find("tbl");
        if (chart) {
          const ref = target(owner, chart.a["r:id"]);
          obj.chart = readChart(
            ref ? parts.get(ref) : undefined,
            () => fail("missing"),
            themeColors(theme),
            false,
            budget,
          );
          if ("issue" in obj.chart)
            obj.notice = unsupported(
              {
                large: "This oversized chart",
                layout: "This chart layout",
                missing: "The saved chart data",
                unsupported: "This chart type",
              }[obj.chart.issue],
              "PowerPoint",
            );
        } else if (table) {
          obj.table = {
            widths:
              table
                .one("tblGrid")
                ?.all("gridCol")
                .map((c) => emu(c.a.w)) || [],
            rows: table.all("tr").map((r) => ({
              height: emu(r.a.h),
              cells: r
                .all("tc")
                .filter((c) => !yes(c.a.hMerge) && !yes(c.a.vMerge))
                .map((c) => {
                  const tc = c.one("tcPr");
                  return {
                    rows: clamp(val(c.a.rowSpan, 1), 1, 1000),
                    cols: clamp(val(c.a.gridSpan, 1), 1, 1000),
                    style: {
                      background: fill(tc),
                      padding: [
                        px(tc?.a.marT, 4),
                        px(tc?.a.marR, 8),
                        px(tc?.a.marB, 4),
                        px(tc?.a.marL, 8),
                      ].join(" "),
                      verticalAlign:
                        tc?.a.anchor === "b"
                          ? "bottom"
                          : tc?.a.anchor === "ctr"
                            ? "middle"
                            : "top",
                    },
                    paragraphs: paragraphs(owner, c.one("txBody"), [], "table"),
                  };
                }),
            })),
          };
        } else obj.notice = unsupported("This embedded object", "PowerPoint");
      } else if (n.name === "sp" || n.name === "cxnSp") {
        const b = Object.assign(
          {},
          ...chain.map((x) => x.one("txBody")?.one("bodyPr")?.a),
        );
        const ref = style?.one("fillRef");
        obj.style.background = chain.reduce(
          (bg, x) => fill(prop(x), bg),
          ref && +ref.a.idx ? color(ref, "transparent") : "transparent",
        );
        obj.stroke = color(
          line,
          color(
            style?.one("lnRef"),
            n.name === "cxnSp" ? "#333" : "transparent",
          ),
        );
        obj.strokeWidth = clamp(emu(val(line?.a.w, 9525)), 0, 100);
        obj.dash = line?.one("prstDash")?.a.val;
        obj.arrows = ["headEnd", "tailEnd"].map(
          (k) => !!line?.one(k) && line.one(k)?.a.type !== "none",
        );
        const shadow = props?.find("outerShdw");
        if (shadow) {
          const a = (val(shadow.a.dir) * Math.PI) / 10800000,
            d = emu(val(shadow.a.dist));
          obj.style.filter =
            "drop-shadow(" +
            [
              d * Math.cos(a) + "px",
              d * Math.sin(a) + "px",
              px(shadow.a.blurRad),
              color(shadow, "#0004"),
            ].join(" ") +
            ")";
        }
        obj.body = {
          padding: [
            px(b.tIns, 4.8),
            px(b.rIns, 9.6),
            px(b.bIns, 4.8),
            px(b.lIns, 9.6),
          ].join(" "),
          justifyContent:
            b.anchor === "ctr"
              ? "center"
              : b.anchor === "b"
                ? "flex-end"
                : "flex-start",
          whiteSpace: b.wrap === "none" ? "pre" : "pre-wrap",
        };
        if (b.vertOverflow === "clip" || b.horzOverflow === "clip")
          obj.body.overflow = "hidden";
        if (b.vert === "vert" || b.vert === "eaVert")
          obj.body.writingMode = "vertical-rl";
        obj.paragraphs = paragraphs(
          owner,
          n.one("txBody"),
          bases,
          type,
          color(
            style?.one("fontRef"),
            color(master?.find("defRPr"), "#171a20"),
          ),
        );
        const scale =
          val(n.one("txBody")?.find("normAutofit")?.a.fontScale, 100000) /
          100000;
        if (scale > 0 && scale < 1)
          for (const paragraph of obj.paragraphs)
            for (const run of paragraph.runs)
              run.style.fontSize =
                parseFloat(run.style.fontSize) * scale + "px";
        const custom = props?.one("custGeom");
        if (custom) {
          obj.path = freeform(custom, obj.w, obj.h);
          if (!obj.path)
            obj.notice = unsupported("This custom geometry", "PowerPoint");
          else if (custom.find("path")?.a.fill === "none")
            obj.style.background = "transparent";
        }
      } else obj.notice = unsupported("This object", "PowerPoint");
      return obj;
    }
    function objectsFor(owner: string, nodes: Xml[]) {
      return nodes
        .filter(
          (n) =>
            !["nvGrpSpPr", "grpSpPr", "extLst"].includes(n.name) &&
            !yes(n.find("cNvPr")?.a.hidden) &&
            !(owner !== path && ph(n)),
        )
        .map((n) => shape(owner, n));
    }
    const items: SlideObject[] = [];
    if (!hidden(slide.a.showMasterSp) && !hidden(layout?.a.showMasterSp))
      items.push(...objectsFor(masterPath, tree(master)));
    items.push(
      ...objectsFor(layoutPath, tree(layout)),
      ...objectsFor(path, tree(slide)),
    );
    let background = "#fff",
      image: string | undefined;
    for (const [owner, node] of [
      [masterPath, master],
      [layoutPath, layout],
      [path, slide],
    ] as const) {
      const bg = node?.one("cSld")?.one("bg");
      if (!bg) continue;
      const ref = bg.one("bgRef"),
        bgProp = bg.one("bgPr");
      background = fill(bgProp, color(ref, background));
      image = media(owner, bgProp);
    }
    deck.slides.push({
      name: slide.one("cSld")?.a.name || "Slide " + (deck.slides.length + 1),
      file: path,
      hidden: hidden(slide.a.show),
      items,
      background,
      image,
    });
  }
  return deck;
}
onmessage = ({ data }) => {
  try {
    const deck = parse(data);
    postMessage({ deck });
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
