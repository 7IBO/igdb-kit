// Writes igdb.md, IGDB's whole API in one file for an assistant: the text of docs/raw-api.md, the language
// of the queries from docs/apicalypse.md, then every endpoint with its fields and the ids of the fixed
// values. Its lists come from the same data as the types.

export interface FieldInfo {
  type?: string;
  endpoint?: string;
  array?: boolean;
  deprecated?: boolean;
}

export interface FixedValues {
  /** The endpoint that holds them: `genres`. */
  endpoint: string;
  values: { id: number; label: string }[];
}

export interface ApiFacts {
  /** The fields of each endpoint, by name. */
  fields: Record<string, Record<string, FieldInfo>>;
  fixed: FixedValues[];
  /** Replaced fields by endpoint, with their new name, or null when IGDB only dropped them. */
  replaced: Record<string, Record<string, string | null>>;
  /** Fields no row holds, by endpoint, with what to read instead (codegen/never-filled.json). */
  never: Record<string, Record<string, string | null>>;
  /** Endpoints most keys do not open. */
  closed: string[];
}

/** Lists nobody filters on, long enough to weigh: read from IGDB rather than here. */
const LEFT_OUT = new Set(["age_rating_content_descriptions_v2"]);
/** On nearly every endpoint, so said once. */
const COMMON = new Set(["id", "created_at", "updated_at", "checksum"]);
const START = "<!-- replaced-fields -->";
const END = "<!-- /replaced-fields -->";

/** The replaced fields, a row for each endpoint. */
export function replacedTable(replaced: ApiFacts["replaced"]): string {
  const rows = Object.entries(replaced)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([endpoint, fields]) => {
      const pairs = Object.entries(fields).map(([old, now]) =>
        now ? `\`${old}\` is now \`${now}\`` : `\`${old}\` is gone`,
      );
      return `| \`${endpoint}\` | ${pairs.join(", ")} |`;
    });
  return ["| Endpoint | Fields |", "|---|---|", ...rows].join("\n");
}

/** docs/raw-api.md with its list of replaced fields brought up to date. */
export function withReplaced(guide: string, replaced: ApiFacts["replaced"]): string {
  const from = guide.indexOf(START);
  const to = guide.indexOf(END);
  if (from < 0 || to < from) throw new Error(`docs/raw-api.md has lost ${START} or ${END}`);
  return `${guide.slice(0, from + START.length)}\n${replacedTable(replaced)}\n${guide.slice(to)}`;
}

const fieldText = (name: string, f: FieldInfo) => {
  const list = f.array ? "[]" : "";
  const type = f.type === "relation" ? `→ ${f.endpoint}${list}` : `${f.type}${list}`;
  return `${name} ${type}${f.deprecated ? " (deprecated)" : ""}`;
};

/**
 * The language as docs/apicalypse.md tells it, for who writes it by hand: without the last column of its
 * tables, igdb-kit's, nor the paragraphs that open on igdb-kit.
 */
function language(page: string): string {
  const [, told] = /\n## A query\n([\s\S]*?)\n## Several queries at once\n/.exec(page) ?? [];
  if (!told) throw new Error("docs/apicalypse.md has lost its sections");
  return (
    told
      .split("\n\n")
      .filter((p) => !/^(In )?igdb-kit/.test(p))
      .join("\n\n")
      .replace(/^(\|.*) \| [^|]*(?:\\\|[^|]*)*\|$/gm, "$1 |")
      .replace(/^\|---\|---\|---\|$/gm, "|---|---|")
      .replace(/^## /gm, "### ")
      // igdb.md tells the request itself a few lines up, and lists the fields and the ids at its end.
      .replaceAll("](raw-api.md#", "](#")
      .replace(/in the \[API reference\]\([^)]+\)/, "in the lists at the end")
      .trim()
  );
}

export function igdbMarkdown(guide: string, queries: string, facts: ApiFacts): string {
  const told = language(queries);
  // The guide's last section leads to this very file, and one of them to the page of the language.
  const text = guide
    .slice(0, guide.indexOf("\n## In one file"))
    .replace(
      /(\n## Write a query\n\n)[\s\S]*?(?=\n\n## )/,
      (_, head: string) => `${head}IGDB calls this language Apicalypse. ${told}`,
    )
    .replace(/^# .+$/m, "# The IGDB API (v4)")
    .replace(/<!-- .*? -->\n/g, "")
    // Its relative links lead to files of docs/.
    .replace(/\]\((?!https?:|#)([\w-]+\.md)/g, "](docs/$1");
  const endpoints = Object.entries(facts.fields).map(([endpoint, fields]) => {
    const never = facts.never[endpoint] ?? {};
    const own = Object.entries(fields).filter(([name]) => !COMMON.has(name) && !(name in never));
    return `- ${endpoint}: ${own.map(([name, f]) => fieldText(name, f)).join(", ")}`;
  });
  const never = Object.entries(facts.never).flatMap(([endpoint, fields]) =>
    Object.entries(fields).map(
      ([name, instead]) => `\`${endpoint}.${name}\`${instead ? ` (read \`${instead}\`)` : ""}`,
    ),
  );
  const undated = Object.keys(facts.fields).filter((e) => !facts.fields[e]?.updated_at);
  const unchecked = Object.keys(facts.never).filter((e) => "checksum" in (facts.never[e] ?? {}));
  const names = (endpoints: string[]) => endpoints.map((e) => `\`${e}\``).join(", ");
  const fixed = facts.fixed
    .filter((t) => !LEFT_OUT.has(t.endpoint))
    .map((t) => `- ${t.endpoint}: ${t.values.map((v) => `${v.id} ${v.label}`).join(", ")}`);
  return `${text.trimEnd()}

## Every endpoint and its fields

\`→ games\` is the id of a row of \`games\`, and \`→ games[]\` a list of them. A type followed by \`[]\` is a list. A timestamp is in Unix seconds. Every row also has an \`id\`, a \`checksum\` and two dates, \`created_at\` and \`updated_at\`. No checksum on: ${names(unchecked)}. No dates on: ${names(undated)}.

${endpoints.join("\n")}

IGDB lists these fields too and fills them on no row: ${never.join(", ")}.

Most keys do not open ${names(facts.closed)}: IGDB answers 403.

## Fixed values

Endpoints whose rows hardly change, with the ids to write in a filter: \`where genres = (31);\` keeps the adventure games.

${fixed.join("\n")}

The other endpoints that hold values, such as ${names([...LEFT_OUT])}, are read like any other: \`fields *; limit 500;\`.
`;
}
