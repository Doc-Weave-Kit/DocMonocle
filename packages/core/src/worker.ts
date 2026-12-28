export function spawn(code: string, url?: string) {
  if (url) return new Worker(url);
  const src = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  try {
    return new Worker(src);
  } finally {
    URL.revokeObjectURL(src);
  }
}
