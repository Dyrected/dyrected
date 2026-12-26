/** Checks the options an app passed against a plugin's `optionsSchema`. */
import type { PluginOptionField } from "../types/plugins.js";
import { isSecretRef } from "./secrets.js";

export interface OptionIssue {
  severity: "error" | "warning";
  path: string;
  message: string;
}

const RESERVED = new Set(["precedence", "overrides"]);

export function validatePluginOptions(
  schema: PluginOptionField[],
  options: Record<string, unknown>,
  path: string,
  codeOptions: string[] = [],
): OptionIssue[] {
  const issues = validateFields(schema, options, path);
  const known = new Set([...flatten(schema).map((field) => field.name), ...codeOptions]);
  for (const name of Object.keys(options)) {
    if (!known.has(name) && !RESERVED.has(name)) {
      issues.push({ severity: "warning", path: `${path}.${name}`, message: `Unknown option "${name}".` });
    }
  }
  return issues;
}

function flatten(fields: PluginOptionField[]): PluginOptionField[] {
  return fields.flatMap((field: any) => (field.type === "row" ? flatten(field.fields ?? []) : [field]));
}

function validateFields(fields: PluginOptionField[], values: Record<string, unknown>, path: string): OptionIssue[] {
  return flatten(fields).flatMap((field: any): OptionIssue[] => {
    const value = values[field.name];
    const at = `${path}.${field.name}`;
    const error = (message: string): OptionIssue[] => [{ severity: "error", path: at, message }];

    if (value === undefined || value === null || value === "") {
      return field.required && field.defaultValue === undefined ? error(`Option "${field.name}" is required.`) : [];
    }
    if (isSecretRef(value)) {
      return field.secret ? [] : error(`Option "${field.name}" is not a secret, so it needs a value.`);
    }

    // Messages never include the value: it may be a secret.
    const expect = (ok: boolean, what: string) => (ok ? [] : error(`Option "${field.name}" must be ${what}.`));
    const choices = () =>
      Array.isArray(field.options)
        ? new Set(field.options.map((option: any) => (typeof option === "string" ? option : option.value)))
        : undefined;

    switch (field.type) {
      case "text":
      case "textarea":
      case "email":
      case "url":
        return expect(typeof value === "string", "a string");
      case "number":
        return expect(typeof value === "number" && Number.isFinite(value), "a number");
      case "boolean":
        return expect(typeof value === "boolean", "true or false");
      case "select":
      case "radio": {
        const allowed = choices();
        return expect(!allowed || allowed.has(value), "one of the listed options");
      }
      case "multiSelect": {
        const allowed = choices();
        return expect(
          Array.isArray(value) && (!allowed || value.every((item) => allowed.has(item))),
          "a list of the listed options",
        );
      }
      case "array":
        return expect(Array.isArray(value), "a list");
      case "object": {
        if (field.many && Array.isArray(value)) {
          return value.flatMap((entry, index) =>
            typeof entry !== "object" || entry === null || Array.isArray(entry)
              ? [{ severity: "error" as const, path: `${at}[${index}]`, message: `Option "${field.name}" must be a list of objects.` }]
              : validateFields(field.fields ?? [], entry as Record<string, unknown>, `${at}[${index}]`),
          );
        }
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
          return error(`Option "${field.name}" must be an object${field.many ? " or a list of objects" : ""}.`);
        }
        return validateFields(field.fields ?? [], value as Record<string, unknown>, at);
      }
      default:
        return [];
    }
  });
}
