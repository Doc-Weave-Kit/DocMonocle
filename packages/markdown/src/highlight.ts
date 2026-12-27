// A bounded lexical pass. Ranges refer to the untouched source, including whitespace.
export type Highlight = [
  number,
  number,
  "keyword" | "string" | "number" | "comment" | "function" | "type",
];
const languages = new Map<string, Set<string>>();
function register(names: string, words: string) {
  const vocabulary = new Set(words.split(" "));
  for (const name of names.split(" ")) languages.set(name, vocabulary);
}
const common =
  "true false null new class extends if else for break continue return while do try catch finally throw switch case default this static import export void typeof const ";
register(
  "js jsx javascript ts tsx typescript mjs cjs",
  common +
    "as interface type implements private public readonly abstract async await from function let var of in yield undefined enum declare get set instanceof",
);
register(
  "java c cpp c++ cs csharp c# kotlin kt go golang rust rs swift scala",
  common +
    "boolean int char float long double byte bool string auto final public private protected package throws interface implements instanceof super synchronized native override abstract enum struct namespace using include template unsigned virtual var val fun func defer range go let mut pub fn impl match use async await trait mod",
);
register(
  "py python",
  "def async await from import not and or in as while for if elif else except finally raise with return print lambda try class break continue pass yield global assert is None True False nonlocal del",
);
register(
  "sql tsql mysql postgresql pgsql plsql",
  "select insert into create table distinct update delete set drop alter values declare top count sum avg min max cast over partition by row_number where join inner left right full outer cross from null and or as order group having when case then end else if not exists in between like is on union all asc desc limit offset with primary key default unique int varchar date datetime bigint bit decimal nvarchar begin exec procedure go truncate index",
);
register(
  "bash sh shell zsh powershell ps1",
  "if then else elif fi case esac do done echo export local set for while in break continue return function exit source true false sudo",
);
register("json jsonc yaml yml toml ini", "true false null");
register(
  "html xml svg css scss",
  "color display border background margin padding width height position font size",
);
export function highlight(
  text: string,
  language: string,
  limit: number,
): Highlight[] {
  const lang = language.toLowerCase(),
    words = languages.get(lang);
  if (!words || text.length > 131072 || limit < 1) return [];
  const sql = lang.includes("sql"),
    markup = /^(html|xml|svg)$/.test(lang);
  const hash =
    /^(py|python|bash|sh|shell|zsh|powershell|ps1|yaml|yml|toml|ini)$/.test(
      lang,
    );
  const out: Highlight[] = [];
  const word = /[a-zA-Z_$][\w$]*/y,
    number = /(?:0[xX][a-fA-F0-9]+|\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)/y;
  for (let i = 0; i < text.length; ) {
    const start = i,
      ch = text[i],
      pair = text.slice(i, i + 2);
    let kind: Highlight[2] | undefined;
    if (
      (hash && ch === "#") ||
      (sql && pair === "--") ||
      (!hash && !sql && !markup && pair === "//")
    ) {
      i = text.indexOf("\n", i);
      if (i < 0) i = text.length;
      kind = "comment";
    } else if (
      (!hash && pair === "/*") ||
      (markup && text.startsWith("<!--", i))
    ) {
      const end = pair === "/*" ? "*/" : "-->";
      i = text.indexOf(end, i + (pair === "/*" ? 2 : 4));
      i = i < 0 ? text.length : i + end.length;
      kind = "comment";
    } else if (ch === "'" || ch === '"' || ch.charCodeAt(0) === 96) {
      i++;
      while (i < text.length) {
        const c = text[i++];
        if (c === "\\" && i < text.length) i++;
        else if (c === ch) {
          if (sql && text[i] === ch) i++;
          else break;
        }
      }
      kind = "string";
    } else if (/[0-9]/.test(ch)) {
      number.lastIndex = i;
      number.exec(text);
      i = number.lastIndex;
      kind = "number";
    } else if (/[a-zA-Z_$]/.test(ch)) {
      word.lastIndex = i;
      const token = word.exec(text)![0];
      i = word.lastIndex;
      if (words.has(sql ? token.toLowerCase() : token)) kind = "keyword";
      else if (
        markup &&
        (text[start - 1] === "<" || text.slice(start - 2, start) === "</")
      )
        kind = "type";
      else if (text[i] === "(") kind = "function";
      else if (/^[A-Z]/.test(token)) kind = "type";
    } else i++;
    if (kind) out.push([start, i, kind]);
    if (out.length > limit) return [];
  }
  return out;
}
