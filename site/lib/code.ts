// A query as code: igdb-kit, Apicalypse, curl and fetch, and the colours of
// the code panel.
import { filled, noValue } from "./ops";
import { type Cond, type FieldInfo, type Op, type QueryState, sortOf } from "./query";
import { setsIn } from "./select";
import { singular } from "./singular";

// What mainGames() writes, held to the library's own by a test.
const MAIN_GAMES =
  "game_type = (0,2,4,8,9,10,11) & version_parent = null & themes != (42) & (game_status = null | game_status != (5,6,7))";

const q = (s: string) => JSON.stringify(s);
const camel = (t: string) => t.replace(/_(.)/g, (_, c) => c.toUpperCase());
/** The variable that holds one row of a table: `releaseDate` for `release_dates`. */
const oneOf = (endpoint: string) => camel(singular(endpoint));
const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Number(s));

/** A value as igdb-kit takes it: a quoted name, a number, a date string. */
function kitValue(f: FieldInfo | undefined, v: string, op?: Op) {
  if (op === "named") return q(v);
  if (f?.type === "string") return q(v);
  if (f?.type === "boolean") return v === "true" ? "true" : "false";
  // A date igdb-kit reads as text, one of its gifts over the raw API; a
  // time of day stays in seconds.
  if (f?.type === "timestamp") {
    // Before 1970 the seconds are negative: IGDB has games that old.
    if (!/^-?\d+$/.test(v)) return q(v);
    const n = Number(v);
    return n % 86400 === 0 ? q(new Date(n * 1000).toISOString().slice(0, 10)) : v;
  }
  return num(v) === null ? q(v) : v;
}

/** The enum value igdb-kit generates for an id of a reference table, or null. */
export type ConstOf = (field: string, id: string) => { name: string; key: string } | null;

/** igdb-kit's enums, by reference table: `platforms` is `Platform`, its keys by id. */
export type Consts = Record<string, { name: string; keys: Record<string, string> }>;

/**
 * The enum of a field's values. Enums are kept by table, so a field
 * takes that of the table it points to (`game_type` that of `game_types`).
 */
export function constsOf(consts: Consts, field: (n: string) => FieldInfo | undefined): ConstOf {
  // A field and an id come from an address: "constructor" is a key of every object.
  const own = <T>(of: Record<string, T>, key: string) => (Object.hasOwn(of, key) ? of[key] : undefined);
  return (f, id) => {
    const t = own(consts, field(f)?.endpoint ?? f) ?? own(consts, f);
    const key = t && own(t.keys, id);
    return key ? { name: t.name, key } : null;
  };
}

/** The fields as code: a list igdb-kit ships is written by its name, where its first field stood. */
function spelled(s: QueryState): string[] {
  const sets = setsIn(s);
  const out: string[] = [];
  for (const p of s.select) {
    if (p === "id") continue;
    const set = sets.find((x) => x.paths.includes(p));
    const text = set ? `...${set.call}` : q(p);
    if (!out.includes(text)) out.push(text);
  }
  return out;
}

export function kitCode(s: QueryState, field: (n: string) => FieldInfo | undefined, constOf: ConstOf) {
  const used = new Set<string>();
  const value = (c: Cond, v: string) => {
    const k = constOf(c.field, v);
    if (!k || c.op === "named") return kitValue(field(c.field), v, c.op);
    used.add(k.name);
    return `${k.name}.${k.key}`;
  };
  const name =
    s.returns === "count" ? "count" : s.returns === "first" ? oneOf(s.endpoint) : camel(s.endpoint);
  const head = `const ${name} = await igdb.${s.endpoint}`;
  const lines: string[] = [];
  if (s.returns !== "count") {
    const sel = spelled(s);
    // One line while it reads in one glance, then names packed into lines
    // of at most 52 characters, so that a phone reads it without scrolling.
    if (sel.join(", ").length <= 48) {
      if (sel.length) lines.push(`  .select(${sel.join(", ")})`);
    } else {
      lines.push("  .select(");
      let row: string[] = [];
      for (const n of sel) {
        if (row.length && `    ${[...row, n].join(", ")},`.length > 52) {
          lines.push(`    ${row.join(", ")},`);
          row = [];
        }
        row.push(n);
      }
      if (row.length) lines.push(`    ${row.join(", ")},`);
      lines.push("  )");
    }
  }
  if (s.search) lines.push(`  .search(${q(s.search)})`);
  // Named after the table, as in the guides: g for games, r for release_dates.
  const row = s.endpoint[0];
  const conds = s.where.filter(filled).map((c) => {
    const vals = c.values.map((v) => value(c, v));
    const own = field(c.field)?.type === "kit";
    const head = `    ${row}.${c.field}${own ? "" : `.${c.op}`}(`;
    // Past 56 characters the call goes one value a line, so that a phone
    // reads it without scrolling sideways.
    if (head.length + vals.join(", ").length > 56 && vals.length > 1) {
      return [head, ...vals.map((v) => `      ${v},`), "    ),"].join("\n");
    }
    return `${head}${noValue(c.op) ? "" : vals.join(", ")}),`;
  });
  // One condition is passed as is; several go in and(), as igdb-kit takes them.
  if (conds.length === 1) lines.push(`  .where((${row}) => ${conds[0]?.trim().replace(/,$/, "")})`);
  else if (conds.length) {
    used.add("and");
    lines.push(
      `  .where((${row}) =>`,
      "    and(",
      ...conds.map((c) => c.replace(/^ {4}/gm, "      ")),
      "    ),",
      "  )",
    );
  }
  const sort = sortOf(s);
  if (sort) lines.push(`  .sort(${q(sort.field)}, ${q(sort.dir)})`);
  if (s.returns === "list" || s.returns === "total") lines.push(`  .limit(${s.limit})`);
  if (s.offset && s.returns !== "count") lines.push(`  .offset(${s.offset})`);
  if (s.returns === "first") lines.push("  .first()");
  if (s.returns === "count") lines.push("  .count()");
  if (s.returns === "total") lines.push("  .withCount()");
  lines[lines.length - 1] += ";";
  const from = (names: Iterable<string>, path: string) => {
    const list = [...names].sort();
    return list.length ? [`import { ${list.join(", ")} } from "${path}";`] : [];
  };
  const imports = [
    ...from(used, "igdb-kit"),
    ...from(s.returns === "count" ? [] : setsIn(s).map((x) => x.call.replace(/\(.*/, "")), "igdb-kit/game"),
  ];
  return [...imports, ...(imports.length ? [""] : []), head, ...lines].join("\n");
}

/** A request's body as it is read: a clause a line, and a space after each field. */
export const readable = (body: string) =>
  body
    .replace(/; (?=(?:fields|exclude|search|where|sort|limit|offset) )/g, ";\n")
    .replace(/^fields [^;]*/, (list) => list.replace(/,(?=\S)/g, ", "));

/** The Apicalypse body sent to IGDB, as readable() writes it: values of linked fields are already ids. */
export function apicalypse(s: QueryState, field: (n: string) => FieldInfo | undefined) {
  const parts: string[] = [];
  // As igdb-kit writes it: IGDB always sends the id, so it is not asked for,
  // and with no field at all, the rows hold their id alone.
  const asked = s.select.filter((f) => f !== "id");
  if (s.returns !== "count" && asked.length) parts.push(`fields ${asked.join(", ")};`);
  const conds = s.where.filter(filled);
  // One of igdb-kit's filters writes several conditions, held together.
  const held = (text: string) => (conds.length > 1 ? `(${text})` : text);
  const w = conds.map((c) => {
    const f = field(c.field);
    if (f?.type === "kit") {
      if (c.field === "mainGames") return held(MAIN_GAMES);
      const each = c.values.map((v) => `involved_companies.company.name ~ ${q(v)}`);
      const names = each.length > 1 ? `(${each.join(" | ")})` : each[0];
      return held(
        `${names} & involved_companies.${c.field === "developedBy" ? "developer" : "publisher"} = true`,
      );
    }
    const vals = c.values.map((v) => (f?.type === "string" ? q(v) : v));
    const list = vals.join(",");
    // The fields IGDB takes in another form, one comparison per value.
    const each = (join: "|" | "&", write: (v: string) => string) => {
      const all = vals.map((v) => `${c.field} ${write(v)}`).join(` ${join} `);
      return vals.length > 1 ? held(all) : all;
    };
    const texts = f?.type === "string" && f.array;
    const decimal = f?.type === "number";
    switch (c.op) {
      case "isNull":
        return `${c.field} = null`;
      case "notNull":
        return `${c.field} != null`;
      case "contains":
        return `${c.field} ~ *${q(c.values[0] ?? "")}*`;
      case "startsWith":
        return `${c.field} ~ ${q(c.values[0] ?? "")}*`;
      case "endsWith":
        return `${c.field} ~ *${q(c.values[0] ?? "")}`;
      case "named": {
        // What toRequest() writes: the names, matched on the linked table.
        // igdb-kit sends ids instead, once it has looked them up.
        const each = c.values.map((v) => `${c.field}.name ~ ${q(v)}`);
        return each.length > 1 ? `(${each.join(" | ")})` : (each[0] ?? "");
      }
      case "any":
      case "in":
        if (texts) return each("|", (v) => `= [${v}]`);
        if (decimal) return each("|", (v) => `= ${v}`);
        return `${c.field} = (${list})`;
      case "all":
        return `${c.field} = [${list}]`;
      case "none":
      case "notIn":
        if (texts) return each("&", (v) => `!= [${v}]`);
        if (decimal) return each("&", (v) => `!= ${v}`);
        return `${c.field} != (${list})`;
      case "exactly":
        return `${c.field} = {${list}}`;
      case "between":
        return `${c.field} >= ${vals[0]} & ${c.field} < ${vals[1] ?? vals[0]}`;
      case "eq":
        return `${c.field} = ${f?.name === "checksum" ? `(${vals[0]})` : vals[0]}`;
      case "ne":
        return `${c.field} != ${f?.name === "checksum" ? `(${vals[0]})` : vals[0]}`;
      case "gt":
        return `${c.field} > ${vals[0]}`;
      case "gte":
        return `${c.field} >= ${vals[0]}`;
      case "lt":
        return `${c.field} < ${vals[0]}`;
      case "lte":
        return `${c.field} <= ${vals[0]}`;
      default:
        return c.op satisfies never;
    }
  });
  if (s.search) parts.push(`search ${q(s.search)};`);
  if (w.length) parts.push(`where ${w.join(" & ")};`);
  const sort = sortOf(s);
  if (sort) parts.push(`sort ${sort.field} ${sort.dir};`);
  if (s.returns !== "count") {
    parts.push(`limit ${s.returns === "first" ? 1 : s.limit};`);
    if (s.offset) parts.push(`offset ${s.offset};`);
  }
  return parts.join("\n");
}

type Path = Pick<QueryState, "endpoint" | "returns">;
export const pathOf = (s: Path) => (s.returns === "count" ? `${s.endpoint}/count` : s.endpoint);
const oneLine = (body: string) => body.replace(/\n/g, " ");

export function curlCode(s: Path, body: string) {
  return [
    `curl https://api.igdb.com/v4/${pathOf(s)} \\`,
    `  -H "Client-ID: $TWITCH_CLIENT_ID" \\`,
    `  -H "Authorization: Bearer $IGDB_TOKEN" \\`,
    `  -d '${oneLine(body).replace(/'/g, "'\\''")}'`,
  ].join("\n");
}

/** A body as the code writes it: between backquotes when it holds a quote, which would need a backslash. */
const quoted = (body: string) => (body.includes('"') ? `\`${inTemplate(body)}\`` : JSON.stringify(body));

/** Reads what igdb-kit gives from the answer: its rows, the first one, or a count. */
function readAnswer(s: Path) {
  if (s.returns === "count") return ["const { count } = await res.json();"];
  if (s.returns === "first") return [`const [${oneOf(s.endpoint)}] = await res.json();`];
  const rows = "const data = await res.json();";
  return s.returns === "total" ? [rows, 'const total = Number(res.headers.get("x-count"));'] : [rows];
}

/** `n` is the number of a request among several, `text` its body when it is more than a plain string. */
export function fetchCode(s: Path, body: string, n = "", text = quoted(oneLine(body))) {
  return [
    `const res${n} = await fetch("https://api.igdb.com/v4/${pathOf(s)}", {`,
    `  method: "POST",`,
    `  headers: {`,
    `    "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",`,
    `    Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,`,
    `  },`,
    `  body: ${text},`,
    `});`,
    // IGDB answers an error with a list too, which would pass for rows.
    `if (!res${n}.ok) throw new Error(\`IGDB answered \${res${n}.status}\`);`,
    ...(n ? [`const data${n} = await res${n}.json();`] : readAnswer(s)),
  ].join("\n");
}

/** A text inside a template literal. */
const inTemplate = (text: string) => text.replace(/[\\`]|\$(?=\{)/g, "\\$&");

/**
 * The body of a request as a template literal, when it holds a list of ids
 * that an earlier answer gave: read from that answer, the code still works
 * for another name than the one tried.
 */
function fedBody(body: string, before: { data?: unknown }[]): string | undefined {
  const idsOf = (d: unknown) =>
    Array.isArray(d) ? d.map((r) => (r as { id?: number }).id).filter((n) => typeof n === "number") : [];
  let fed = false;
  // Every second piece is a list of ids.
  const parts = oneLine(body).split(/\(([\d,]+)\)/);
  const text = parts.map((part, i) => {
    if (i % 2 === 0) return inTemplate(part);
    const want = part.split(",").map(Number).sort().join(",");
    const at = before.findIndex((e) => idsOf(e.data).sort().join(",") === want);
    if (at < 0) return `(${part})`;
    fed = true;
    return `(\${data${at + 1}.map((r) => r.id).join(",")})`;
  });
  return fed ? `\`${text.join("")}\`` : undefined;
}

/**
 * The requests a run really sent, written for a code tab: one block each, in
 * order, so a call that took two requests shows both, not a one-request
 * stand-in with another meaning.
 */
export function sentCode(
  tab: "apicalypse" | "curl" | "fetch",
  sent: { path: string; body: string; data?: unknown }[],
) {
  return sent
    .map((r, i) => {
      const head = `${tab === "curl" ? "#" : "//"} ${i + 1}. POST /${r.path}`;
      const s: Path = {
        endpoint: r.path.replace(/\/count$/, ""),
        returns: r.path.endsWith("/count") ? "count" : "list",
      };
      const body = readable(r.body);
      if (tab === "apicalypse") return `${head}\n${body || EMPTY_BODY}`;
      if (tab === "curl") return `${head}\n${curlCode(s, body)}`;
      return `${head}\n${fetchCode(s, body, String(i + 1), fedBody(body, sent.slice(0, i)))}`;
    })
    .join("\n\n");
}

/** What the Apicalypse tab says for a request sent with no body. */
export const EMPTY_BODY = "// No body: IGDB counts every row.";

/** A small highlighter for TypeScript, shell and Apicalypse, enough for the code panel. */
export function highlight(code: string) {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const re =
    /((?<!:)\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(?<![.\w])(const|await|new|import|from|return|if|throw|async|function|fields|where|sort|limit|offset|curl|search(?= ")|exclude(?= \w)|query(?= [\w/]+ "))(?![\w(])|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)(?=\()|([{}()[\];,.=>&|!~*:<-])/g;
  let out = "";
  let last = 0;
  for (const m of code.matchAll(re)) {
    out += esc(code.slice(last, m.index));
    const [t, note, str, kw, n, fn] = m;
    const cls = note ? "t-c" : str ? "t-s" : kw ? "t-k" : n ? "t-n" : fn ? "t-f" : "t-p";
    out += `<span class="${cls}">${esc(t)}</span>`;
    last = (m.index ?? 0) + t.length;
  }
  return out + esc(code.slice(last));
}
