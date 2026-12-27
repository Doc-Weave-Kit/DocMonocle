import { Marked, type Token } from "marked";
import { highlight } from "./highlight.js";
import { fragments } from "./html.js";

const lexer = new Marked({
  gfm: true,
  extensions: [
    {
      name: "noteDefinition",
      level: "block",
      start(src) {
        return src.indexOf("\n[^");
      },
      tokenizer(src) {
        const match =
          /^ {0,3}\[\^([^\s\]]+)\]:[ \t]*([^\n]*(?:\n(?: {2,}|\t)[^\n]*)*)/.exec(
            src,
          );
        if (!match || !this.lexer.state.top) return;
        const body = match[2].replace(/\n(?: {2,4}|\t)/g, "\n");
        return {
          type: "noteDefinition",
          raw: match[0],
          key: match[1],
          tokens: this.lexer.inline(body),
        };
      },
    },
    {
      name: "noteRef",
      level: "inline",
      tokenizer(src) {
        const match = /^\[\^([^\s\]]+)\]/.exec(src);
        if (match) return { type: "noteRef", raw: match[0], key: match[1] };
      },
    },
  ],
});
export function parseMarkdown(input: string) {
  const tokens = lexer.lexer(input);
  const notes = new Map<string, Token[]>();
  for (const token of tokens) {
    if (token.type === "noteDefinition" && !notes.has(token.key))
      notes.set(token.key, token.tokens ?? []);
    if (token.type !== "blockquote" || !token.tokens) continue;
    const first = token.tokens[0];
    if (first?.type !== "paragraph" || !first.tokens) continue;
    const marker = first.tokens[0];
    if (marker?.type !== "text") continue;
    const match =
      /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(
        marker.text,
      );
    if (!match) continue;
    Object.assign(token, { alert: match[1].toLowerCase() });
    marker.text = marker.text.slice(match[0].length);
    if (!marker.text) first.tokens.shift();
    if (!first.tokens.length) token.tokens.shift();
  }
  let count = 0,
    budget = 20000;
  lexer.walkTokens(tokens, (token) => {
    if (token.type === "code") {
      const ranges = highlight(
        token.text,
        token.lang?.split(/\s+/, 1)[0] ?? "",
        Math.min(5000, budget),
      );
      budget -= ranges.length;
      if (ranges.length) Object.assign(token, { ranges });
    }
    if (token.type === "html") {
      const parts = fragments(token.text);
      count += parts.length;
      Object.assign(token, { parts });
    }
    if (++count > 50000)
      throw Error("Markdown exceeds the preview complexity limit.");
  });
  return { tokens: tokens.filter((t) => t.type !== "noteDefinition"), notes };
}
