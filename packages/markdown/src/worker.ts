import { marked } from "marked";

self.onmessage = ({ data }) => {
  try {
    const input = new TextDecoder("utf-8", { fatal: true }).decode(data);
    const tokens = marked.lexer(input, { gfm: true });
    let count = 0;
    marked.walkTokens(tokens, () => {
      if (++count > 50000)
        throw Error("Markdown exceeds the preview complexity limit.");
    });
    self.postMessage({ tokens });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Cannot read Markdown",
    });
  }
};
