import { parseMarkdown } from "./parse.js";
self.onmessage = ({ data }) => {
  try {
    const input = new TextDecoder("utf-8", { fatal: true }).decode(data);
    self.postMessage(parseMarkdown(input));
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Cannot read Markdown",
    });
  }
};
