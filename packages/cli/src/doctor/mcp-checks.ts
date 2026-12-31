import fs from "fs-extra";
import path from "path";
import { aiProtectedPath, MCP_TOKEN_PREFIX, type Block, type CollectionConfig, type DyrectedConfig, type Field } from "@dyrected/core";
import { isCloudProject } from "./local-checks.js";
import type { DoctorFinding } from "./report.js";

/** Variables with these prefixes are copied into the JavaScript a browser downloads. */
const PUBLIC_PREFIXES = ["NEXT_PUBLIC_", "NUXT_PUBLIC_", "VITE_", "PUBLIC_", "REACT_APP_", "EXPO_PUBLIC_"];

const finding = (level: DoctorFinding["level"], id: string, message: string, fix?: string): DoctorFinding => ({
  id,
  level,
  area: "mcp",
  message,
  fix,
});

/** An MCP token in a public variable is checked even with MCP off: the token is still out. */
function checkPublicTokens(env: NodeJS.ProcessEnv): DoctorFinding[] {
  return Object.entries(env)
    .filter(([name, value]) => PUBLIC_PREFIXES.some((prefix) => name.startsWith(prefix)) && value?.includes(MCP_TOKEN_PREFIX))
    .map(([name]) =>
      finding(
        "error",
        "mcp.public-token",
        `${name} holds an MCP token, and variables with that prefix are sent to every visitor's browser.`,
        `Remove ${name}, then revoke that token under AI tools in the admin and create a new one.`,
      ),
    );
}

/** A field whose name says it holds something about a person that nothing masks on its own. */
const PERSONAL = /^(name|firstname|lastname|fullname|surname|customername|dob|dateofbirth|ssn|passport|nationalid|notes?|message)$|address/;
const plain = (name: string) => name.toLowerCase().replace(/[_\s-]/g, "");

/** A blocks field with its shared blocks filled in, as the running app sees it. */
function withBlocks(fields: Field[], shared: Block[]): Field[] {
  return fields.map((field) => {
    const { fields: children, blocks, blockReferences } = field as { fields?: Field[]; blocks?: Block[]; blockReferences?: string[] };
    const used = blockReferences?.length ? shared.filter((block) => blockReferences.includes(block.slug)) : blocks;
    return {
      ...field,
      ...(children ? { fields: withBlocks(children, shared) } : {}),
      ...(used ? { blocks: used.map((block) => ({ ...block, fields: withBlocks(block.fields, shared) })) } : {}),
    } as Field;
  });
}

function fieldPaths(fields: Field[], prefix = ""): Array<{ path: string; field: Field }> {
  return fields.flatMap((field) => {
    if (field.type === "row") return fieldPaths(field.fields ?? [], prefix);
    const path = `${prefix}${field.name}`;
    const children =
      field.type === "blocks"
        ? (field.blocks ?? []).flatMap((block: Block) => block.fields)
        : ((field as { fields?: Field[] }).fields ?? []);
    return children.length ? fieldPaths(children, `${path}.`) : [{ path, field }];
  });
}

/**
 * Collections that look like records about people (they hold an email, phone number or address) and still show an AI
 * tool some of it in full.
 */
function personalDataInFull(config: DyrectedConfig, collections: CollectionConfig[]) {
  return collections.flatMap((raw) => {
    const collection = { ...raw, fields: withBlocks(raw.fields ?? [], config.blocks ?? []) };
    const fields = fieldPaths(collection.fields);
    const aboutPeople = fields.some(
      ({ field }) => field.type === "email" || /email|phone|address/.test(plain(field.name ?? "")),
    );
    if (!aboutPeople) return [];
    const inFull = fields
      .filter(({ path, field }) => PERSONAL.test(plain(field.name ?? "")) && !aiProtectedPath(path, collection, config.ai))
      .map(({ path }) => path);
    return inFull.length ? [{ slug: collection.slug, fields: inFull }] : [];
  });
}

function runsDeploy(cwd: string): boolean {
  const scripts = fs.readJsonSync(path.join(cwd, "package.json"), { throws: false })?.scripts ?? {};
  if (Object.values(scripts).some((script) => String(script).includes("dyrected deploy"))) return true;
  const workflows = path.join(cwd, ".github", "workflows");
  if (!fs.existsSync(workflows)) return false;
  return fs.readdirSync(workflows).some((file) => fs.readFileSync(path.join(workflows, file), "utf8").includes("dyrected deploy"));
}

export function checkMcp(config: DyrectedConfig, cwd: string, env: NodeJS.ProcessEnv = process.env): DoctorFinding[] {
  const findings = checkPublicTokens(env);
  const mcp = config.mcp;
  if (mcp?.enabled !== true) return findings;

  // The same content an agent can see: never sign-in or internal collections.
  const collections = (config.collections ?? []).filter(
    (collection) => !collection.auth && !collection.slug.startsWith("_") && !mcp.excludeCollections?.includes(collection.slug),
  );
  const globals = (config.globals ?? []).filter((global) => !mcp.excludeGlobals?.includes(global.slug));

  // Cloud adds this to the config it serves, so one written in the project's own file is a mistake.
  if (mcp.signIn) {
    findings.push(
      finding(
        "warning",
        "mcp.sign-in-set",
        `\`mcp.signIn\` makes AI tools in the admin tell people to sign in at ${mcp.signIn.url}, which can't reach a self-hosted app. Cloud sets it for you.`,
        "Remove `mcp.signIn` from dyrected.config.ts.",
      ),
    );
  }

  if (!mcp.allowedScopes || mcp.allowedScopes.includes("content:publish")) {
    const unaudited = [
      ...collections.filter((collection) => !collection.audit).map((collection) => collection.slug),
      ...globals.filter((global) => !global.audit).map((global) => global.slug),
    ];
    if (unaudited.length) {
      findings.push(
        finding(
          "warning",
          "mcp.audit-missing",
          `MCP tokens can't change these live, because nothing would record the earlier version: ${unaudited.join(", ")}.`,
          "Add `audit: true` to each, or remove \"content:publish\" from `mcp.allowedScopes`.",
        ),
      );
    }
  }

  const personal = personalDataInFull(config, collections);
  if (personal.length) {
    findings.push(
      finding(
        "warning",
        "mcp.personal-data",
        `AI tools can read what looks like personal data in full: ${personal.map(({ slug, fields }) => `${slug} (${fields.join(", ")})`).join("; ")}.`,
        `Hide whole collections with \`mcp.excludeCollections: [${personal.map(({ slug }) => `"${slug}"`).join(", ")}]\`, or mark each field \`ai: { redact: true }\` or \`ai: { exclude: true }\`. Public details, such as your business address, can stay.`,
      ),
    );
  }

  const noTrash = collections
    .filter((collection) => config.trash?.enabled === false || collection.trash === false || (collection.trash as { enabled?: boolean })?.enabled === false)
    .map((collection) => collection.slug);
  if (noTrash.length) {
    findings.push(
      finding(
        "warning",
        "mcp.trash-disabled",
        `AI tools can't delete from these, because trash is off and a delete would be permanent: ${noTrash.join(", ")}.`,
        "Turn trash on for them (remove `trash: false`), or delete those entries in the admin.",
      ),
    );
  }

  if (isCloudProject(config, env) && !runsDeploy(cwd)) {
    findings.push(
      finding(
        "info",
        "mcp.deploy-missing",
        "AI tools read the schema you last deployed, and no package script or GitHub workflow deploys it.",
        "Run `npx dyrected deploy` after changing dyrected.config.ts, or add it to your CI.",
      ),
    );
  }

  return findings.length ? findings : [finding("pass", "mcp.ready", "MCP is on and configured.")];
}
