// Says, in a few lines a user can read, what the weekly schema update changes in igdb-kit: endpoints
// and fields added, changed (before and after), removed or replaced, and new rows of the reference
// tables. It compares the files codegen wrote with the ones committed (HEAD), so it runs after
// codegen and the blog feed, and opens the pull request's body.
//
//   bun run schema-changes            the summary, in Markdown
//   bun run schema-changes --title    the pull request's title
//
// The audit, the unit tests and the docs may add problems: the workflow passes their outcome in
// AUDIT, UNIT and DOCS (success or failure; AUDIT is crashed when the audit printed nothing) so that the first line names them too.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

export interface Field {
  type: string;
  array?: boolean;
  endpoint?: string;
  values?: Record<string, number>;
  description?: string;
  deprecated?: boolean;
}
export type Fields = Record<string, Record<string, Field>>;
/** endpoint -> replaced field -> its replacement (null: dropped with none). */
export type Removed = Record<string, Record<string, string | null>>;
export type Tables = Record<string, ({ id: number } & Record<string, string | number>)[]>;

/** `fieldSchemas` of src/generated/fields.ts: the object after its `=` is JSON. */
export function parseFields(source: string): Fields {
  const start = source.indexOf("= {");
  if (start < 0) return {};
  return JSON.parse(source.slice(start + 2).replace(/;\s*$/, ""));
}

/** `removedFields` of src/generated/schema.ts, keyed by endpoint rather than entity. */
export function parseRemoved(source: string): Removed {
  const block = (name: string) =>
    source.match(new RegExp(`export const ${name}\\b[^=]*= \\{\\n([\\s\\S]*?)\\n\\};`))?.[1] ?? "";
  const pathsOf = new Map<string, string[]>();
  for (const [, path = "", entity = ""] of block("endpoints").matchAll(/^\s*(\w+): \{ entity: "(\w+)"/gm))
    pathsOf.set(entity, [...(pathsOf.get(entity) ?? []), path]);
  const out: Removed = {};
  for (const [, entity = "", body = ""] of block("removedFields").matchAll(/^\s*(\w+): \{(.*)\},$/gm)) {
    const fields: Record<string, string | null> = {};
    for (const [, field = "", value = ""] of body.matchAll(/(\w+):(null|"\w+")/g))
      fields[field] = value === "null" ? null : value.slice(1, -1);
    for (const path of pathsOf.get(entity) ?? []) out[path] = fields;
  }
  return out;
}

/** A field's type in words: `integer`, `string[]`, `relation to platforms[]`. */
export function kind(f: Field): string {
  const base = f.endpoint ? `relation to ${f.endpoint}` : f.type;
  return `${base}${f.array ? "[]" : ""}`;
}

export interface FieldChange {
  path: string;
  what: "added" | "changed" | "removed" | "replaced" | "deprecated";
  before?: string;
  after?: string;
  /** A type or a list of values that changed: it may narrow a public type. */
  retyped?: boolean;
}

const NONE = "(no description)";
const sameValues = (a?: Record<string, number>, b?: Record<string, number>) =>
  JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

/** What changed between two versions of the generated fields, endpoint by endpoint. */
export function fieldChanges(before: Fields, after: Fields, removed: Removed): FieldChange[] {
  const out: FieldChange[] = [];
  for (const [endpoint, fields] of Object.entries(after)) {
    const prev = before[endpoint];
    if (!prev) {
      out.push({
        path: endpoint,
        what: "added",
        after: `new endpoint, ${Object.keys(fields).length} fields`,
      });
      continue;
    }
    for (const [name, f] of Object.entries(fields)) {
      const path = `${endpoint}.${name}`;
      const p = prev[name];
      if (!p) {
        out.push({ path, what: "added", after: `${kind(f)}: ${f.description ?? NONE}` });
        continue;
      }
      if (kind(p) !== kind(f))
        out.push({ path, what: "changed", before: kind(p), after: kind(f), retyped: true });
      if (!sameValues(p.values, f.values))
        out.push({ path, what: "changed", ...valueChange(p, f), retyped: true });
      if ((p.description ?? "") !== (f.description ?? ""))
        out.push({ path, what: "changed", before: p.description ?? NONE, after: f.description ?? NONE });
      if (!p.deprecated && f.deprecated)
        out.push({ path, what: "deprecated", after: "still accepted, tagged `@deprecated`" });
    }
    for (const name of Object.keys(prev)) {
      if (name in fields) continue;
      const path = `${endpoint}.${name}`;
      const replacement = removed[endpoint]?.[name];
      if (replacement) out.push({ path, what: "replaced", after: `\`${replacement}\`` });
      else out.push({ path, what: "removed" });
    }
  }
  for (const endpoint of Object.keys(before))
    if (!(endpoint in after)) out.push({ path: endpoint, what: "removed", before: "endpoint" });
  return out;
}

/** Only the values that left and the ones that came: a list can hold 80 of them. */
function valueChange(p: Field, f: Field): { before: string; after: string } {
  const list = (a: Field, b: Field) =>
    Object.entries(a.values ?? {})
      .filter(([k, v]) => b.values?.[k] !== v)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
  return {
    before: `values: ${list(p, f) || "none removed"}`,
    after: `values: ${list(f, p) || "none added"}`,
  };
}

/** A row's label: its texts, then its numbers by name (`PEGI 18, organization 2`). */
const label = (row: Record<string, string | number>) =>
  Object.entries(row)
    .filter(([k]) => k !== "id")
    .sort(([, a], [, b]) => Number(typeof a === "number") - Number(typeof b === "number"))
    .map(([k, v]) => (typeof v === "number" ? `${k} ${v}` : v))
    .join(", ");
/** A row's content whatever the order of its keys, which IGDB does not promise. */
const same = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Rows added, removed or renamed in the reference tables (the constants such as `Platform`). */
export function tableChanges(before: Tables, after: Tables): string[] {
  const out: string[] = [];
  for (const [table, rows] of Object.entries(after)) {
    const old = new Map((before[table] ?? []).map((r) => [r.id, r]));
    for (const row of rows) {
      const p = old.get(row.id);
      if (!p) out.push(`\`${table}\`: added ${row.id}, ${label(row)}`);
      else if (!same(p, row)) out.push(`\`${table}\`: ${row.id} was ${label(p)}, now ${label(row)}`);
      old.delete(row.id);
    }
    for (const row of old.values()) out.push(`\`${table}\`: removed ${row.id}, ${label(row)}`);
  }
  return out;
}

export interface Outcomes {
  audit?: string | undefined;
  unit?: string | undefined;
  docs?: string | undefined;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** The verdict in one sentence, and the matching title. */
export function verdict(fields: FieldChange[], tables: string[], articles: number, outcomes: Outcomes) {
  const isEndpoint = (c: FieldChange) => !c.path.includes(".");
  const count = (what: FieldChange["what"], endpoint = false) =>
    new Set(fields.filter((c) => c.what === what && isEndpoint(c) === endpoint).map((c) => c.path)).size;
  const n = (k: number, one: string, many: string, verb = "") =>
    k ? `${k} ${k > 1 ? many : one}${verb}` : "";
  const parts = [
    n(count("added", true), "new endpoint", "new endpoints"),
    n(count("added"), "new field", "new fields"),
    n(count("changed"), "field", "fields", " changed"),
    n(count("deprecated"), "field", "fields", " deprecated"),
    n(count("replaced"), "field", "fields", " replaced"),
    n(count("removed"), "field", "fields", " removed"),
    n(count("removed", true), "endpoint", "endpoints", " removed"),
  ].filter(Boolean);
  const api = parts.join(", ");
  const rows = n(tables.length, "change", "changes", " in the reference tables");
  const blog = articles ? plural(articles, "new blog article") : "";
  const changed = [api, rows].filter(Boolean).join("; ");
  const problems = [
    outcomes.audit === "failure" && "the audit found problems",
    outcomes.audit === "crashed" && "the audit did not run to its end",
    outcomes.unit === "failure" && "the unit tests fail",
    outcomes.docs === "failure" && "IGDB's API docs could not be read",
  ].filter(Boolean);
  const breaking = count("replaced") + count("removed") + count("removed", true) > 0;

  let sentence = changed ? `**This week: ${changed}.**` : "**No change to the API this week.**";
  if (blog) sentence += changed ? ` Also ${blog}, below.` : ` Only ${blog}, to read below.`;
  if (breaking) sentence += " A removed or replaced field narrows a public type: a breaking change.";
  else if (fields.some((c) => c.retyped))
    sentence += " A field's type or values changed: check whether it narrows a public type.";
  if (problems.length) sentence += ` **To fix before merging: ${problems.join(", ")}.**`;

  // A long list stays in the body: the title gives its size.
  const total = new Set(fields.map((c) => c.path)).size + tables.length;
  const brief = changed.length > 70 ? `${plural(total, "change")} to the types` : changed;
  const short = brief || (blog ? `no API change, ${blog}` : "no API change");
  const title = `Update IGDB schema: ${short}${problems.length ? " (to fix)" : ""}`;
  return { sentence, title };
}

const cell = (s = "") => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
/** Lines a section shows: GitHub cuts a body past 65,536 characters, and the problems come after. */
export const MAX_LINES = 40;
const capped = (lines: string[]) =>
  lines.length > MAX_LINES
    ? [...lines.slice(0, MAX_LINES), `\n...and ${lines.length - MAX_LINES} more: see the diff.`]
    : lines;

/** The summary's Markdown. */
export function render(fields: FieldChange[], tables: string[], sentence: string): string {
  const out = [sentence];
  const section = (title: string, what: FieldChange["what"], line: (c: FieldChange) => string) => {
    const items = fields.filter((c) => c.what === what);
    if (items.length) out.push(`\n### ${title}\n\n${capped(items.map(line)).join("\n")}`);
  };
  if (fields.length || tables.length) out.push("\n## What changed in igdb-kit's types");
  section("Added", "added", (c) => `- \`${c.path}\`, ${c.after}`);
  const changed = fields.filter((c) => c.what === "changed");
  if (changed.length) {
    const rows = changed.map((c) => `| \`${c.path}\` | ${cell(c.before)} | ${cell(c.after)} |`);
    out.push(`\n### Changed\n\n| Field | Before | After |\n| --- | --- | --- |\n${capped(rows).join("\n")}`);
  }
  section("Newly deprecated", "deprecated", (c) => `- \`${c.path}\`: ${c.after}`);
  section(
    "Replaced (igdb-kit now rejects them: use the replacement)",
    "replaced",
    (c) => `- \`${c.path}\`, replaced by ${c.after}`,
  );
  section(
    "Removed (gone from IGDB's schema, or dropped by IGDB with no replacement: igdb-kit rejects them)",
    "removed",
    (c) => `- \`${c.path}\`${c.before === "endpoint" ? " (the whole endpoint)" : ""}`,
  );
  if (tables.length)
    out.push(
      `\n### Reference tables (the constants such as \`Platform\`)\n\n${capped(tables.map((t) => `- ${t}`)).join("\n")}`,
    );
  return out.join("\n");
}

/** A file as HEAD has it, or as `fallback` when HEAD lacks it. */
function committed(path: string, fallback: string): string {
  try {
    return execFileSync("git", ["show", `HEAD:./${path}`], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 << 20,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return fallback;
  }
}

if (import.meta.main) {
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const pair = (path: string) => [committed(path, read(path)), read(path)] as const;
  const [fieldsBefore, fieldsAfter] = pair("src/generated/fields.ts");
  const [, schemaAfter] = pair("src/generated/schema.ts");
  const [tablesBefore, tablesAfter] = pair("codegen/reference-tables.json");
  const [blogBefore, blogAfter] = pair("codegen/blog-feed.json");

  const fields = fieldChanges(parseFields(fieldsBefore), parseFields(fieldsAfter), parseRemoved(schemaAfter));
  const tables = tableChanges(JSON.parse(tablesBefore), JSON.parse(tablesAfter));
  const seen = new Set<string>(JSON.parse(blogBefore));
  const articles = (JSON.parse(blogAfter) as string[]).filter((id) => !seen.has(id)).length;
  const { AUDIT: audit, UNIT: unit, DOCS: docs } = process.env;
  const { sentence, title } = verdict(fields, tables, articles, { audit, unit, docs });
  console.log(process.argv.includes("--title") ? title : render(fields, tables, sentence));
}
