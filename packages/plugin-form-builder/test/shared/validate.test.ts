import { describe, expect, it } from "vitest";
import type { FormField } from "../../src/shared/types.js";
import { acceptedTypes, defaultValuesFor, formProblems, toCsv, toPublicForm, typeAccepted, validateSubmission } from "../../src/shared/validate.js";

const field = (extra: Partial<FormField> & Pick<FormField, "type">): FormField => ({ name: "q", label: "Question", ...extra });
const check = (f: FormField, value: unknown) => validateSubmission([f], { q: value });

describe("validateSubmission", () => {
  it("trims text, enforces length, and requires what is required", () => {
    expect(check(field({ type: "text" }), "  hi  ").values.q).toBe("hi");
    expect(check(field({ type: "text", maxLength: 3 }), "four").errors.q).toMatch(/3 characters/);
    expect(check(field({ type: "text", required: true }), "   ").errors.q).toMatch(/required/);
    expect(check(field({ type: "text" }), "").errors).toEqual({});
  });

  it("refuses answers that are not text, so an object cannot reach the database", () => {
    expect(check(field({ type: "text" }), { $gt: "" }).errors.q).toBeDefined();
    expect(check(field({ type: "email" }), ["a@b.co"]).errors.q).toBeDefined();
  });

  it("accepts real emails in lowercase and refuses malformed ones", () => {
    expect(check(field({ type: "email" }), " Ada@Example.COM ").values.q).toBe("ada@example.com");
    for (const bad of ["ada", "ada@", "@example.com", "a b@example.com", "ada@example", "a@b@c.com"]) expect(check(field({ type: "email" }), bad).errors.q).toBeDefined();
  });

  it("accepts international phone formats and refuses letters and short numbers", () => {
    for (const ok of ["+234 801 234 5678", "(415) 555-2671", "0801-234-5678"]) expect(check(field({ type: "phone" }), ok).errors).toEqual({});
    for (const bad of ["call me", "12345", "+1234567890123456"]) expect(check(field({ type: "phone" }), bad).errors.q).toBeDefined();
  });

  it("accepts only real calendar dates", () => {
    expect(check(field({ type: "date" }), "2024-02-29").errors).toEqual({});
    for (const bad of ["2025-02-30", "2025-13-01", "30/06/2025", "tomorrow"]) expect(check(field({ type: "date" }), bad).errors.q).toBeDefined();
  });

  it("accepts only one of a dropdown's own values", () => {
    const select = field({ type: "select", options: [{ label: "A", value: "a" }] });
    expect(check(select, "a").values.q).toBe("a");
    expect(check(select, "b").errors.q).toBeDefined();
  });

  it("treats a required checkbox as 'must be ticked' and stores a boolean", () => {
    const box = field({ type: "checkbox", required: true });
    expect(check(box, false).errors.q).toBeDefined();
    expect(check(box, "on").values.q).toBe(true);
    expect(check(field({ type: "checkbox" }), undefined).values.q).toBe(false);
  });

  it("uses a hidden field's fixed value when the page sends none, and caps what it sends", () => {
    const hidden = field({ type: "hidden", defaultValue: "spring-campaign" });
    expect(check(hidden, undefined).values.q).toBe("spring-campaign");
    expect(check(hidden, "from-page").values.q).toBe("from-page");
    expect(check(hidden, "x".repeat(501)).errors.q).toBeDefined();
  });

  it("takes files, one unless several are allowed, and checks size and type", () => {
    const pdf = (extra: object = {}) => ({ name: "cv.pdf", type: "application/pdf", data: Buffer.from("%PDF-1.4 hello").toString("base64"), ...extra });
    expect(check(field({ type: "file" }), [pdf()]).values.q).toEqual([pdf()]);
    expect(check(field({ type: "file" }), pdf()).values.q).toEqual([pdf()]);
    expect(check(field({ type: "file" }), [pdf(), pdf()]).errors.q).toMatch(/one file/);
    expect(check(field({ type: "file", multiple: true }), [pdf(), pdf()]).errors).toEqual({});
    expect(check(field({ type: "file", accept: "image/*" }), [pdf()]).errors.q).toMatch(/not a type/);
    expect(check(field({ type: "file", accept: "application/pdf" }), [pdf()]).errors).toEqual({});
    const big = pdf({ data: Buffer.alloc(2 * 1024 * 1024).toString("base64") });
    expect(check(field({ type: "file", maxFileSizeMb: 1 }), [big]).errors.q).toMatch(/larger than 1 MB/);
    expect(check(field({ type: "file" }), [{ id: "x" }]).errors.q).toMatch(/not attached/);
    expect(check(field({ type: "file" }), [pdf({ data: "not base64!!" })]).errors.q).toMatch(/could not be read/);
  });

  it("drops answers for fields the form does not have", () => {
    expect(validateSubmission([field({ type: "text" })], { q: "a", extra: "b" }).values).toEqual({ q: "a" });
  });

  it("caps the combined size of attached files across all fields", () => {
    const chunk = Buffer.alloc(2 * 1024 * 1024).toString("base64");
    const fields: FormField[] = [
      { name: "first", label: "First", type: "file" },
      { name: "second", label: "Second", type: "file" },
    ];
    const outcome = validateSubmission(fields, {
      first: [{ name: "a.bin", type: "application/octet-stream", data: chunk }],
      second: [{ name: "b.bin", type: "application/octet-stream", data: chunk }],
    });
    expect(outcome.errors.first).toBeUndefined();
    expect(outcome.errors.second).toMatch(/3 MB or smaller/);
  });
});

describe("toPublicForm and defaultValuesFor", () => {
  it("strips internal properties and exposes only safe widget config", () => {
    const pub = toPublicForm({
      id: "123",
      slug: "contact",
      name: "Contact",
      fields: [field({ type: "text", name: "name" })],
      captcha: true,
      captchaWidget: { provider: "turnstile", siteKey: "pk_test" },
      secretNote: "hidden",
    });
    expect(pub).toEqual({
      slug: "contact",
      name: "Contact",
      description: undefined,
      fields: [field({ type: "text", name: "name" })],
      submitLabel: "Send",
      successMessage: "Thank you. We received your answers.",
      redirectUrl: undefined,
      captcha: { provider: "turnstile", siteKey: "pk_test" },
    });
    expect(pub).not.toHaveProperty("secretNote");
  });

  it("builds starting values with overrides", () => {
    const fields: FormField[] = [
      { name: "name", label: "Name", type: "text" },
      { name: "plan", label: "Plan", type: "hidden", defaultValue: "pro" },
      { name: "agree", label: "Agree", type: "checkbox" },
      { name: "cv", label: "CV", type: "file" },
    ];
    expect(defaultValuesFor(fields, { name: "Ada" })).toEqual({ name: "Ada", plan: "pro", agree: false, cv: [] });
  });
});

describe("formProblems", () => {
  const ok = [field({ type: "text", name: "fullName" })];
  it("passes a sound form", () => expect(formProblems(ok)).toEqual([]));
  it("asks for at least one field", () => expect(formProblems([])).toHaveLength(1));
  it("catches bad, reserved and repeated names in words an editor can act on", () => {
    expect(formProblems([field({ type: "text", name: "1st" })])[0]).toMatch(/must start with a letter/);
    expect(formProblems([field({ type: "text", name: "status" })])[0]).toMatch(/reserved/);
    expect(formProblems([field({ type: "text", name: "a" }), field({ type: "text", name: "a" })])[0]).toMatch(/already called/);
  });
  it("needs choices on a dropdown, each with its own value", () => {
    expect(formProblems([field({ type: "select" })])[0]).toMatch(/at least one choice/);
    const dup = field({ type: "select", options: [{ label: "A", value: "x" }, { label: "B", value: "x" }] });
    expect(formProblems([dup]).join(" ")).toMatch(/same value/);
  });
});

describe("file types", () => {
  it("reads a comma list and matches groups", () => {
    expect(acceptedTypes({ accept: "application/pdf, IMAGE/*" })).toEqual(["application/pdf", "image/*"]);
    expect(typeAccepted(["image/*"], "image/png")).toBe(true);
    expect(typeAccepted(["image/*"], "application/pdf")).toBe(false);
    expect(typeAccepted([], "anything/at-all")).toBe(true);
    // A visitor's HTML or SVG would run in a browser from your own domain, so a form must name them to take them.
    for (const active of ["text/html", "image/svg+xml", "application/javascript"]) {
      expect(typeAccepted([], active)).toBe(false);
      expect(typeAccepted(["image/*", "text/*"], active)).toBe(false);
      expect(typeAccepted([active], active)).toBe(true);
    }
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", 1]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",1\r\n');
  });
  it("defuses cells a spreadsheet would run as a formula, and leaves phone numbers alone", () => {
    const [, row] = toCsv(["v"], [["=HYPERLINK(\"http://evil\")"], ["@SUM(A1)"], ["+cmd|' /C calc'!A0"], ["-2+3"], ["+234 801 234 5678"]]).trim().split("\r\n");
    expect(row.startsWith("\"'=HYPERLINK") || row.startsWith("'=")).toBe(true);
    const lines = toCsv(["v"], [["@SUM(A1)"], ["+cmd|x"], ["+234 801 234 5678"], ["-5"]]).trim().split("\r\n").slice(1);
    expect(lines).toEqual(["'@SUM(A1)", "'+cmd|x", "+234 801 234 5678", "-5"]);
  });
  it("joins lists with semicolons", () => expect(toCsv(["f"], [[["a", "b"]]])).toBe("f\r\na; b\r\n"));
});
