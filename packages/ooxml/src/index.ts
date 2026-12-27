import { checkInput } from "./input.js";
import { Unzip, UnzipInflate } from "fflate";
import { SaxesParser } from "saxes";
export type Parts = Map<string, Uint8Array>;
// fflate buffers compressed chunks for entries whose start is deferred.
class Archive extends Map<string, Uint8Array> {
  pending = new Map<string, () => void>();
  sizes = new Map<string, number>();
  override get(name: string) {
    const start = this.pending.get(name);
    if (start) {
      this.pending.delete(name);
      start();
    }
    return super.get(name);
  }
}
export function unpack(input: ArrayBuffer, defer = false) {
  checkInput(input);
  const parts = new Archive();
  let size = 0,
    count = 0;
  const zip = new Unzip((file) => {
    if (++count > 12000) throw Error("Too many package entries");
    if (!/\.(xml|bin|rels|png|jpe?g)$/i.test(file.name)) return;
    if (/\/pivotCache\/pivotCacheRecords[0-9]*\.(xml|bin)$/i.test(file.name))
      return;
    if (
      /\.bin$/i.test(file.name) &&
      /\/(vbaProject|embeddings\/|printerSettings\/|activeX\/)/i.test(file.name)
    )
      return;
    const isChart = /\/charts\/chart[^/]*\.xml$/i.test(file.name);
    const chunks: Uint8Array[] = [];
    let length = 0;
    file.ondata = (error, chunk, last) => {
      if (error) throw error;
      length += chunk.length;
      if (isChart && length > 4 * 1024 * 1024) {
        chunks.length = 0;
        if (last) parts.set(file.name, new Uint8Array(0));
        return;
      }
      if ((size += chunk.length) > 256 * 1024 * 1024)
        throw Error("Expanded workbook exceeds 256 MiB");

      chunks.push(chunk);
      if (last) {
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const x of chunks) {
          bytes.set(x, offset);
          offset += x.length;
        }
        parts.set(file.name, bytes);
      }
    };
    if (
      defer &&
      /\/(worksheets|chartsheets)\/[^/]+\.(xml|bin)$/i.test(file.name)
    ) {
      parts.set(file.name, new Uint8Array(0));
      if (file.originalSize !== undefined)
        parts.sizes.set(file.name, file.originalSize);
      parts.pending.set(file.name, () => file.start());
    } else file.start();
  });
  zip.register(UnzipInflate);
  const data = new Uint8Array(input);
  for (let i = 0; i < data.length; i += 8192)
    zip.push(data.subarray(i, i + 8192), i + 8192 >= data.length);
  return parts;
}
export class Xml {
  children: Xml[] = [];
  text = "";
  constructor(
    public name: string,
    public a: Record<string, string>,
  ) {}
  one(name: string) {
    return this.children.find((n) => n.name === name);
  }
  all(name: string) {
    return this.children.filter((n) => n.name === name);
  }
  find(name: string): Xml | undefined {
    if (this.name === name) return this;
    for (const child of this.children) {
      const match = child.find(name);
      if (match) return match;
    }
  }
}
export function xml(
  bytes: Uint8Array | undefined,
  consume?: (node: Xml) => boolean,
) {
  if (!bytes) throw Error("Missing XML part");
  const root = new Xml("", {}),
    stack = [root],
    parser = new SaxesParser({ xmlns: false });
  let nodes = 0;
  parser.on("doctype", () => {
    throw Error("DOCTYPE is unsupported");
  });
  parser.on("opentag", (tag) => {
    if (stack.length > 96 || ++nodes > 10_000_000)
      throw Error("XML complexity limit exceeded");
    stack.push(new Xml(tag.name.split(":").pop()!, tag.attributes));
  });
  const add = (s: string) => {
    if (stack.length > 1 && (s.trim() || stack.at(-1)?.name === "t"))
      stack.at(-1)!.text += s;
  };
  parser.on("text", add);
  parser.on("cdata", add);
  parser.on("closetag", () => {
    const node = stack.pop()!;
    if (!consume?.(node)) stack.at(-1)!.children.push(node);
  });
  const decoder = new TextDecoder();
  for (let i = 0; i < bytes.length; i += 65536)
    parser.write(
      decoder.decode(bytes.subarray(i, i + 65536), { stream: true }),
    );
  parser.write(decoder.decode()).close();
  return root.children[0];
}
export function relationships(parts: Parts, file: string) {
  const folder = file.slice(0, file.lastIndexOf("/") + 1);
  const bytes = parts.get(
    folder + "_rels/" + file.slice(folder.length) + ".rels",
  );
  const result = new Map<
    string,
    { target: string; kind: string; external: boolean }
  >();
  if (bytes)
    for (const { a } of xml(bytes).all("Relationship")) {
      const external = a.TargetMode === "External";
      const target = external
        ? a.Target
        : decodeURI(
            new URL(a.Target, "https://local/" + folder).pathname.slice(1),
          );
      result.set(a.Id, { target, kind: a.Type.split("/").pop()!, external });
    }
  return result;
}
export function yes(v?: string) {
  return v === "1" || v === "true" || v === "on";
}
export const clamp = (n: number, min: number, max: number) =>
  Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
