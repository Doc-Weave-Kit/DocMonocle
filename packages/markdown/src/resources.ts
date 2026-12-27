export interface MarkdownResources {
  /** Document URL, or a directory URL ending in a slash. */
  baseUrl?: string;
  /** Paths relative to the Markdown file. Keep this object stable across renders. */
  assets?: Readonly<Record<string, Blob>>;
  allowRemoteImages?: boolean;
}

export function resources(
  options: MarkdownResources,
  sourceUrl: string | undefined,
  signal: AbortSignal,
) {
  const base = options.baseUrl ?? sourceUrl;
  const absolute = base ? new URL(base, document.baseURI) : undefined;
  const urls = new Map<Blob, string>();
  const local = new Map<string, Blob>();
  function path(raw: string) {
    // Resolve only keys provided by the caller. Never read local paths from disk.
    try {
      return decodeURIComponent(raw.split(/[?#]/, 1)[0]).replace(
        /^(\.\/)+/,
        "",
      );
    } catch {
      return raw;
    }
  }
  for (const [key, file] of Object.entries(options.assets ?? {}))
    local.set(path(key), file);
  function release() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
  }
  signal.addEventListener("abort", release, { once: true });
  function url(raw: string) {
    if (!raw) return;
    try {
      const resolved = new URL(raw, absolute);
      if (
        /^https?:$/.test(resolved.protocol) &&
        !resolved.username &&
        !resolved.password
      )
        return resolved;
    } catch {
      /* Missing or invalid base. */
    }
  }
  function anchor(href: string, title?: string | null) {
    const a = document.createElement("a");
    if (href.startsWith("#") && href.length > 1) {
      a.setAttribute("href", href);
      a.onclick = (e) => {
        e.preventDefault();
        try {
          jump(a, decodeURIComponent(href.slice(1)));
        } catch {
          return;
        }
      };
    } else {
      const target = /^mailto:/i.test(href) ? href : url(href)?.href;
      if (!target) return;
      a.href = target;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    if (title) a.title = title;
    return a;
  }
  function src(raw: string) {
    const asset = local.get(path(raw));
    if (asset) {
      if (!urls.has(asset)) urls.set(asset, URL.createObjectURL(asset));
      return urls.get(asset);
    }
    if (
      /^data:image\/(png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+=*$/i.test(
        raw,
      )
    )
      return raw;
    const target = url(raw);
    if (
      target &&
      (options.allowRemoteImages ||
        (absolute && absolute.origin === target.origin))
    )
      return target.href;
  }
  function image(raw: string, alt: string, title?: string | null) {
    const fallback = document.createElement("span");
    fallback.setAttribute("role", "img");
    fallback.setAttribute("aria-label", alt || "Image");
    fallback.textContent = "[" + (alt || "Image") + "]";
    const source = src(raw);
    if (!source) return fallback;
    const img = document.createElement("img");
    img.alt = alt;
    if (title) img.title = title;
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(fallback);
    img.src = source;
    return img;
  }
  return { anchor, image, release };
}
export function jump(from: HTMLElement, id: string) {
  const root = from.getRootNode() as ShadowRoot;
  const target = root.getElementById(id);
  if (!target) return;
  for (let p = target.parentElement; p; p = p.parentElement)
    if (p instanceof HTMLDetailsElement) p.open = true;
  const host = root.host;
  host.scrollTop +=
    target.getBoundingClientRect().top - host.getBoundingClientRect().top - 16;
  target.focus({ preventScroll: true });
}
