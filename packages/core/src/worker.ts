// WebKit can resolve an intercepted Blob URL after the Worker constructor returns.
// Release the URL once the worker responds, fails, or is disposed before startup.
export function spawn(code: string, url?: string) {
  if (url) return new Worker(url);
  const src = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  let released = false;
  function release() {
    if (!released) {
      released = true;
      URL.revokeObjectURL(src);
    }
  }
  class InlineWorker extends Worker {
    override terminate() {
      super.terminate();
      release();
    }
  }
  try {
    const worker = new InlineWorker(src);
    worker.addEventListener("message", release, { once: true });
    worker.addEventListener("error", release, { once: true });
    return worker;
  } catch (error) {
    release();
    throw error;
  }
}
