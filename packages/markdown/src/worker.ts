import { marked } from "marked";

self.onmessage = ({ data }) => {
  try {
    const input = new TextDecoder("utf-8", { fatal: true }).decode(data);
    const tokens = marked.lexer(input, { gfm: true });
    // Only a standalone marker at the start of a top-level quote is an alert.
    for (const quote of tokens) {
      if (quote.type !== "blockquote" || !quote.tokens) continue;
      const first = quote.tokens[0];
      if (first?.type !== "paragraph" || !first.tokens) continue;
      const marker = first.tokens[0];
      if (!marker || marker.type !== "text") continue;
      const match =
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(
          marker.text,
        );
      if (!match) continue;
      Object.assign(quote, { alert: match[1].toLowerCase() });
      marker.text = marker.text.slice(match[0].length);
      if (!marker.text) first.tokens.shift();
      if (!first.tokens.length) quote.tokens.shift();
    }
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
