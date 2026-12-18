import { describe, expect, it } from "vitest";
import { tokenize } from "../../src/admin/tabs/guide/highlight.js";

const kinds = (code: string, language?: "ts" | "json" | "text") => tokenize(code, language).filter((token) => token.kind).map((token) => [token.kind, token.text]);

describe("tokenize", () => {
  it("gives back exactly the code it was given", () => {
    const code = `import { a } from "b"; // note\nconst x = { name: 'n', n: 4.5, t: \`z\` };\n`;
    expect(tokenize(code).map((token) => token.text).join("")).toBe(code);
  });

  it("marks comments, strings, keywords, numbers and keys", () => {
    expect(kinds(`const url = "https://a.test"; // where\nretries: 3`)).toEqual([
      ["keyword", "const"],
      ["string", '"https://a.test"'],
      ["comment", "// where"],
      ["property", "retries"],
      ["number", "3"],
    ]);
  });

  it("does not color a keyword, number or comment marker inside a string or comment", () => {
    expect(kinds(`"const 5 // x"`)).toEqual([["string", '"const 5 // x"']]);
    expect(kinds(`// const x = 1`)).toEqual([["comment", "// const x = 1"]]);
  });

  it("treats a quoted key in JSON as a key, and leaves plain text alone", () => {
    expect(kinds(`{ "id": "n", "meta": { "a": 1 } }`, "json")).toEqual([
      ["property", '"id"'],
      ["string", '"n"'],
      ["property", '"meta"'],
      ["property", '"a"'],
      ["number", "1"],
    ]);
    expect(kinds("POST /hooks const", "text")).toEqual([]);
  });

  it("copes with an unterminated string without hanging", () => {
    expect(tokenize('const a = "oops\nconst b = 1').map((token) => token.text).join("")).toBe('const a = "oops\nconst b = 1');
  });
});
