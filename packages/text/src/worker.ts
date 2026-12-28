// Sparse index. Each seekable block starts on a decoder boundary. Most blocks also
// start at a logical line. A single very long source line can span many blocks.
export {};
type Block = {
  offset: number;
  size: number;
  row: number;
  line: number;
  continued: boolean;
  count: number;
};
const blocks: Block[] = [],
  cache = new Map<number, string[]>();
let blob: Blob | undefined,
  url = "",
  tag = "",
  encoding = "",
  total: number | undefined,
  bytes = 0,
  lines = 0,
  rows = 0,
  continued = false,
  seek = false;
let pending = new Uint8Array(0),
  decoder: TextDecoder,
  partial = "",
  last = 0;
const blockSize = 65536,
  history = 16 * 1024 * 1024;
function progress(state: string, error?: string) {
  postMessage({
    state,
    error,
    bytes,
    total,
    lines: lines + (continued || partial ? 1 : 0),
    rows: rows + (partial ? 1 : 0),
  });
  last = performance.now();
}
function remember(i: number, list: string[]) {
  cache.set(i, list);
  if (seek && cache.size > 32) cache.delete(cache.keys().next().value!);
}
function split(s: string) {
  const data = s.split(/\r\n|\r|\n/);
  if (!data.at(-1)) data.pop();
  return data;
}
async function range(start: number, end: number) {
  const res = await fetch(url, {
    headers: { Range: "bytes=" + start + "-" + (end - 1), "If-Range": tag },
  });
  if (
    res.status !== 206 ||
    res.headers.get("content-range") !==
      "bytes " + start + "-" + (end - 1) + "/" + total ||
    res.headers.get("etag") !== tag ||
    res.headers.get("content-encoding")
  ) {
    await res.body?.cancel();
    throw Error("Server cannot safely restore this range");
  }
  const chunk = new Uint8Array(end - start),
    reader = res.body?.getReader();
  let used = 0;
  while (reader) {
    const { value, done } = await reader.read();
    if (done) break;
    if (used + value.length > chunk.length) {
      await reader.cancel();
      throw Error("Unexpected range size");
    }
    chunk.set(value, used);
    used += value.length;
  }
  if (used !== chunk.length) throw Error("Incomplete byte range");
  return chunk.buffer;
}
async function read(i: number) {
  const b = blocks[i];
  let list = cache.get(i);
  if (!list) {
    const end = b.offset + b.size;
    const data = blob
      ? await blob.slice(b.offset, end).arrayBuffer()
      : await range(b.offset, end);
    list = split(
      new TextDecoder(encoding, {
        fatal: true,
        ignoreBOM: b.offset > 0,
      }).decode(data),
    );
    remember(i, list);
  }
  return list;
}
let request = 0;
async function windowRows(from: number, n: number, id: number) {
  request = id;
  let lo = 0,
    hi = blocks.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1,
      b = blocks[mid];
    if (b.row + b.count <= from) lo = mid + 1;
    else hi = mid;
  }
  const result = [];
  let chars = 0;
  for (
    let i = lo;
    i < blocks.length && result.length < n && chars < 262144;
    i++
  ) {
    const b = blocks[i],
      list = await read(i);
    if (id !== request) return;
    for (
      let j = Math.max(0, from - b.row);
      j < list.length && result.length < n && chars < 262144;
      j++
    ) {
      const value = list[j];
      chars += value.length;
      result.push({ value, line: b.continued && !j ? null : b.line + j });
    }
  }
  if (partial && from + result.length === rows && result.length < n)
    result.push({ value: partial, line: continued ? null : lines });
  postMessage({ from, result, id });
}
function add(data: Uint8Array, eof = false) {
  const a = new Uint8Array(pending.length + data.length);
  a.set(pending);
  a.set(data, pending.length);
  pending = a;
  if (!decoder) {
    if (
      (!a.length && !eof) ||
      (!eof &&
        ((a[0] === 239 && a.length < 3) ||
          ((a[0] === 255 || a[0] === 254) && a.length < 2)))
    )
      return;
    const bom =
      a[0] === 255 && a[1] === 254
        ? "utf-16le"
        : a[0] === 254 && a[1] === 255
          ? "utf-16be"
          : "utf-8";
    decoder = new TextDecoder(encoding || bom, { fatal: true });
    encoding = decoder.encoding;
    if (!["utf-8", "utf-16le", "utf-16be"].includes(encoding)) seek = false;
  }
  const step = encoding.startsWith("utf-16") ? 2 : 1;
  const unit = (i: number) =>
    step === 1
      ? a[i]
      : encoding === "utf-16le"
        ? a[i] + 256 * a[i + 1]
        : 256 * a[i] + a[i + 1];
  let start = 0;
  while (start < a.length) {
    let end = Math.min(a.length, start + blockSize);
    if (end < a.length || !eof) {
      end -= end % step;
      let k = end - step;
      for (; k >= start; k -= step)
        if (
          unit(k) === 10 ||
          (unit(k) === 13 && k + step < a.length && unit(k + step) !== 10)
        )
          break;
      if (k >= start) end = k + step;
      else if (end - start < blockSize) break;
      else {
        if (step === 1 && encoding === "utf-8") {
          if (end === a.length) end--;
          while ((a[end] & 192) === 128) end--;
        } else if (
          step === 2 &&
          unit(end - 2) >= 0xd800 &&
          unit(end - 2) <= 0xdbff
        )
          end -= 2;
        if (unit(end - step) === 13) end -= step;
      }
    }
    const value = decoder.decode(a.subarray(start, end), { stream: true });
    if (value.includes("\0")) throw Error("Binary content is not supported");
    const list = split(value);
    if (blocks.length >= 262144) throw Error("Text index limit reached");
    if (list.length) {
      remember(blocks.length, list);
      blocks.push({
        offset: bytes - a.length + start,
        size: end - start,
        row: rows,
        line: lines,
        continued,
        count: list.length,
      });
      rows += list.length;
      continued = !/[\r\n]$/.test(value);
      lines += list.length - Number(continued);
    }
    start = end;
    if (a.length === start) break;
  }
  pending = a.slice(start);
  partial = "";
  if (eof) {
    decoder.decode();
    return;
  }
  // A non-terminated first line should be visible before the next network read.
  if (pending.length)
    partial = new TextDecoder(encoding, {
      fatal: true,
      ignoreBOM: blocks.length > 0,
    })
      .decode(pending, { stream: true })
      .replace(/\r$/, "");
}
async function run(source: Blob | string, codec: string) {
  encoding = codec;
  let stream: ReadableStream<Uint8Array> | null;
  if (typeof source === "string") {
    url = source;
    const response = await fetch(url);
    if (!response.ok) throw Error("HTTP " + response.status);
    const h = response.headers;
    tag = h.get("etag") || "";
    total =
      (!h.get("content-encoding") && Number(h.get("content-length"))) ||
      undefined;
    stream = response.body;
    if (
      total &&
      total > history &&
      h.get("accept-ranges") === "bytes" &&
      tag.startsWith('"')
    ) {
      try {
        await range(0, 1);
        seek = true;
      } catch {}
    }
  } else {
    blob = source;
    total = source.size;
    seek = true;
    stream = source.stream();
  }
  const reader = stream?.getReader();
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      for (let i = 0; i < value.length; i += blockSize) {
        const chunk = value.subarray(i, i + blockSize);
        if (!seek && bytes + chunk.length > history)
          throw Error("Preview limited to 16 MiB without safe random access");
        bytes += chunk.length;
        add(chunk);
        if (!last || performance.now() - last > 70) {
          progress("loading");
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    }
    add(new Uint8Array(), true);
    progress("complete");
  } finally {
    await reader?.cancel().catch(() => {});
  }
}
onmessage = ({ data: d }) => {
  if (d.source)
    void run(d.source, d.encoding).catch((e) =>
      progress("error", String(e.message)),
    );
  else
    void windowRows(d.from, d.n, d.id).catch((e) => {
      if (d.id === request) postMessage({ seekError: String(e.message) });
    });
};
