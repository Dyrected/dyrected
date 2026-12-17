/** A piece of code and what kind of piece it is. Joining every `text` gives the original code back. */
export interface Token {
  text: string;
  kind?: "comment" | "string" | "keyword" | "number" | "property";
}

const KEYWORDS = "import|from|export|const|let|var|await|async|function|return|if|else|new|true|false|null|undefined|type|as|of|in";

// One pass, left to right, so a keyword inside a string or a comment is never colored.
const PATTERN = new RegExp(
  [
    "(\\/\\/[^\\n]*)", // 1 comment
    "(\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|`(?:\\\\.|[^`\\\\])*`)", // 2 string
    `\\b(${KEYWORDS})\\b`, // 3 keyword
    "(\\b\\d+(?:\\.\\d+)?\\b)", // 4 number
    "(\\b[A-Za-z_$][\\w$]*)(?=\\s*:)", // 5 key
  ].join("|"),
  "g",
);

/**
 * Splits TypeScript, JavaScript or JSON into colorable pieces. It is a small lexer, not a parser: enough
 * to make an example easy to read, without shipping a syntax-highlighting library into the admin.
 */
export function tokenize(code: string, language: "ts" | "json" | "text" = "ts"): Token[] {
  if (language === "text") return [{ text: code }];
  const tokens: Token[] = [];
  let last = 0;
  for (const match of code.matchAll(PATTERN)) {
    const at = match.index ?? 0;
    if (at > last) tokens.push({ text: code.slice(last, at) });
    const [text, comment, string, keyword, number, key] = match;
    let kind: Token["kind"];
    if (comment !== undefined) kind = "comment";
    else if (string !== undefined) kind = /^\s*:/.test(code.slice(at + text.length)) ? "property" : "string";
    else if (keyword !== undefined) kind = language === "json" ? undefined : "keyword";
    else if (number !== undefined) kind = "number";
    else if (key !== undefined) kind = "property";
    tokens.push(kind ? { text, kind } : { text });
    last = at + text.length;
  }
  if (last < code.length) tokens.push({ text: code.slice(last) });
  return tokens;
}
