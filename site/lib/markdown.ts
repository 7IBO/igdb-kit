// Every page of the docs as Markdown, at its address with .md after it: what an assistant reads and
// what Copy page copies. Written from the same sources as the pages. Its links are whole and lead to
// Markdown too, so they still work once the text is pasted somewhere else.
import { addsOf, guideHref, guidesFrom } from "./adds";
import { counts, told } from "./advice";
import { changelogText } from "./changelog";
import { apicalypse, constsOf, kitCode } from "./code";
import { ENUMS_INTRO, type Enum, enumOf, enums, type Held, heldIn } from "./enums";
import { topicText } from "./function-text";
import { listed, topicEntries } from "./functions";
import { grouped, guideOrder, guidePath, guides, guideText, packageFile, taught } from "./guides";
import { legalText } from "./legal";
import { olders, versions } from "./older";
import { opening } from "./opens";
import { groupsOf } from "./order";
import type { QueryState } from "./query";
import {
  allEndpoints,
  type Field,
  fieldOf,
  mostUsed,
  REFERENCE_INTRO,
  relations,
  searchable,
  sideGroups,
  title,
} from "./schema";
import { leadOf } from "./seo";
import { article, singular } from "./singular";
import { isFile, mdPath, SITE } from "./site";
import { TOPICS } from "./topics";
import { sameIn, type Version } from "./versions";
import { constants } from "./written";

const GITHUB = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/";
const whole = (href: string) => {
  const [address = "", hash] = href.split("#");
  const at = hash ? `#${hash}` : "";
  const onSite = address.startsWith(SITE) ? address.slice(SITE.length) || "/" : address;
  const guide =
    /^(?:\.\/|\.\.\/|docs\/|https:\/\/github\.com\/7IBO\/igdb-kit\/blob\/main\/packages\/igdb-kit\/(?:docs\/)?)?([a-z-]+)\.md$/.exec(
      onSite,
    )?.[1];
  if (guide && guideOrder.includes(guide)) return `${SITE}${mdPath(guidePath(guide))}${at}`;
  if (guide === "igdb") return `${SITE}/igdb.md`;
  if (onSite === "../llms.txt") return `${SITE}/llms.txt`;
  if (guide === "functions") return `${SITE}${mdPath(listed(hash))}`;
  // The README is on GitHub and npm alone: its install and first query are Getting started here.
  if (/^(\.\.\/)?README\.md$/.test(onSite)) return `${GITHUB}README.md`;
  if (/^(\.\.\/)?CHANGELOG\.md$/.test(onSite)) return `${SITE}/changelog.md`;
  if (!onSite.startsWith("/")) return href;
  // A file, or a query ready to run, has no Markdown of its own.
  return `${SITE}${isFile(onSite) || onSite.includes("?") ? onSite : mdPath(onSite)}${at}`;
};

/** A text's links as someone away from the site needs them. Code stays as it is. */
const abroad = (md: string) =>
  md
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(/\]\(([^)\s]+)\)/g, (_, href: string) => `](${whole(href)})`),
    )
    .join("");

/** Under each title, the way to the other pages: an assistant is often given one address alone. */
const signed = (
  md: string,
  from = `igdb-kit, a typed client for the IGDB API. All pages: ${SITE}/llms.txt`,
) => abroad(md).replace(/^(# .+)\n/, `$1\n\n> From the docs of ${from}\n`);

const cell = (t: string) => t.replace(/\s*\n\s*/g, " ").replace(/(?<!\\)\|/g, "\\|");

/** The guides by what they help to do, each with what it holds. */
async function guidesText() {
  const groups = grouped(await guides()).map(
    (g) => `## ${g.label}\n\n${g.guides.map((x) => `- [${x.title}](${x.path}): ${x.lead}`).join("\n")}`,
  );
  return `# Guides\n\n${groups.join("\n\n")}\n`;
}

async function functionsText() {
  const parts = await Promise.all(
    TOPICS.flatMap((g) => g.topics).map(async (t) => {
      const lines = (await topicEntries(t)).map((e) => `- \`${e.title}\`: ${e.text}`);
      return `## [${t.title}](/functions/${t.slug})\n\n${lines.join("\n")}`;
    }),
  );
  return `# Functions\n\nWhat igdb-kit exports and what its queries can do. Each topic has its page, with the options, what a call returns and an example.\n\n${parts.join("\n\n")}\n`;
}

function referenceText() {
  const line = (e: string) => `- [${e}](/reference/${e}): ${leadOf(e)}`;
  const groups = sideGroups.map((g) => `## ${g.label}\n\n${g.endpoints.map(line).join("\n")}`);
  return `${REFERENCE_INTRO}

## Most used

${mostUsed.map(line).join("\n")}

${groups.join("\n\n")}
`;
}

const typeOf = (f: Field) =>
  `${f.type === "relation" ? `→ [${f.endpoint}](/reference/${f.endpoint})` : f.type}${f.array ? "[]" : ""}`;

/** A query as igdb-kit writes it, then as IGDB takes it. */
async function queryText(state: QueryState) {
  const field = (path: string) => fieldOf(state.endpoint, path);
  const code = kitCode(state, field, constsOf(await constants(), field));
  return `\`\`\`ts\n${code}\n\`\`\`\n\nThe same without igdb-kit, as the body of \`POST https://api.igdb.com/v4/${state.endpoint}\`:\n\n\`\`\`\n${apicalypse(state, field)}\n\`\`\``;
}

/** The values of an enum and a query for the rows that hold one, which its page opens on. */
async function enumText(e: Enum) {
  const values = e.values.map((v) => `| \`${e.name}.${v.key}\` | ${cell(v.label)} | ${v.id} |`);
  return [
    `## ${e.name} enum\n\nWrite \`${e.name}.${e.picked.key}\`, igdb-kit sends ${e.picked.id}.\n\n| Enum | Name | Id |\n|---|---|---|\n${values.join("\n")}`,
    `## A query that uses it\n\n${await queryText((e.uses[0] as Enum["uses"][number]).query)}`,
  ];
}

const listText = (h: Held) =>
  "as" in h
    ? `The same values as \`${h.as}\`.`
    : `${h.name}: ${h.values.map(([key, id]) => `${key} ${id}`).join(", ")}.`;

/** The fields as the page groups them. The ones nearly every table has are told in a line. */
async function fieldsText(e: string) {
  const held = await heldIn(e);
  const { own, shared } = groupsOf(e);
  const row = (f: Field) => {
    const list = held[f.name];
    const text = told(
      f.description,
      f.deprecated && "Deprecated.",
      f.advice,
      f.use && !f.empty && `Take \`${f.use}\` instead.`,
      counts(f, e),
      list && listText(list),
    );
    return `| \`${f.name}\` | ${typeOf(f)} | ${cell(text)} |`;
  };
  const groups = own.map(
    (g) =>
      `${g.label ? `### ${g.label}\n\n` : ""}| Field | Type | What it holds |\n|---|---|---|\n${g.fields.map(row).join("\n")}`,
  );
  const common = shared.map((f) => `\`${f.name}\` ${f.type}${f.empty ? ", never filled" : ""}`);
  return `## Fields\n\n${groups.join("\n\n")}\n\n${own.some((g) => g.label) ? "### Common fields\n\n" : "Common fields: "}${common.join(", ")}. \`id\` is always returned. Timestamps are in Unix seconds, UTC.`;
}

/** The fields of other tables that hold ids of this one, and how to read them from here. */
function linkedText(e: string) {
  const { from, oneWay } = relations(e);
  if (!from.length) return [];
  const way = oneWay.find((p) => p.table === "games") ?? oneWay[0];
  const row = singular(e).replace(/_/g, " ");
  const how = way
    ? `From ${article(row)} ${row} to its ${way.table.replace(/_/g, " ")}: filter \`${way.table}\` on \`${way.field}\`.`
    : "";
  // The sentence names the only one.
  const list = way && from.length === 1 ? "" : from.map((p) => `\`${p.table}.${p.field}\``).join(", ");
  return [["## Linked from", how, list].filter(Boolean).join("\n\n")];
}

/** One endpoint: its values when igdb-kit has an enum of them, a query to start from, its fields, what links to it. */
async function endpointText(e: string) {
  const own = await enumOf(e);
  const adds = addsOf(e).map((a) => `- [\`${a.code}\`](${a.href ?? guideHref(a.guide)}): ${a.text}`);
  const read = (await guidesFrom(e)).map((g) => `[${g.title}](${g.href})`);
  return [
    `# ${title(e)}`,
    `${leadOf(e)} In igdb-kit, \`igdb.${e}\`. Over HTTP, \`POST https://api.igdb.com/v4/${e}\`.${searchable(e) ? " It can be searched by words." : ""}${read.length ? ` Guides: ${read.join(", ")}.` : ""}`,
    ...(own ? await enumText(own) : [await queryText(opening(e))]),
    await fieldsText(e),
    ...linkedText(e),
    ...(adds.length ? [`## What igdb-kit adds\n\n${adds.join("\n")}`] : []),
    "",
  ].join("\n\n");
}

/** Every value of every enum on one page, which the site shows list by list. */
async function enumsText() {
  const one = (e: Enum) =>
    `## [${e.name}](/reference/${e.table})\n\n${e.about} In ${e.used.map((u) => `\`${u}\``).join(", ")}.\n\n${e.values.map((v) => `- \`${e.name}.${v.key}\` = ${v.id}`).join("\n")}`;
  return `${ENUMS_INTRO}\n${(await enums()).map(one).join("\n\n")}\n`;
}

type Page = {
  path: string;
  text: () => Promise<string>;
  /** Of an earlier version. */
  older?: boolean;
};

/** The pages of the versions before this one. Each says where the others are, and where the latest docs tell the same. */
async function olderPages(): Promise<Page[]> {
  const all = await versions();
  const [latest] = all as [Version];
  const at = (page: string) => SITE + mdPath(page);
  return (await olders()).flatMap((v) => {
    const from = `igdb-kit ${v.minor}, an earlier version. All its pages: ${at(`${v.base}/guides`)} and ${at(`${v.base}/functions`)}.`;
    return [...v.pages.values()].map((p) => {
      const same = sameIn(latest, p.path, all);
      const now = same ? `The same page in the latest docs: ${at(same)}` : `The latest docs: ${at("/")}`;
      return { path: p.path, older: true, text: async () => signed(p.text, `${from} ${now}`) };
    });
  });
}

/** Every page that has a Markdown form, by its address on the site. */
export async function markdownPages(): Promise<Page[]> {
  const where = await taught();
  const page = (path: string, text: () => string | Promise<string>): Page => ({
    path,
    text: async () => signed(await text()),
  });
  return [
    ...(await guides()).map((g) => page(g.path, () => guideText(g.slug))),
    page("/guides", guidesText),
    page("/functions", functionsText),
    ...TOPICS.flatMap((g) => g.topics).map((t) =>
      page(`/functions/${t.slug}`, () => topicText(t.slug, false, where)),
    ),
    page("/reference", referenceText),
    page("/reference/enums", enumsText),
    ...allEndpoints.map((e) => page(`/reference/${e}`, () => endpointText(e))),
    page("/changelog", changelogText),
    page("/legal", () => legalText("legal")),
    page("/privacy", () => legalText("privacy")),
    ...(await olderPages()),
  ];
}

/** llms.txt: the package's own, with whole links, then what only the site has. */
export async function llmsText() {
  const topics = TOPICS.flatMap((g) => g.topics).map(
    (t) => `- [${t.title}](/functions/${t.slug}): ${t.lead.replace(/\.$/, "")}`,
  );
  const [main = "", files = ""] = (await packageFile("llms.txt")).split(/^(?=## Other files$)/m);
  const before = (await versions()).filter((v) => v.base && !v.early);
  return abroad(`${main}## Functions

- [Every function](/functions), by topic, with a line for each
${topics.join("\n")}

## API reference

- [Endpoints](/reference): the ${allEndpoints.length} of them, by domain. Each has its page, such as ${SITE}/reference/games.md
- [Enums](/reference/enums): the named ids igdb-kit exports, such as \`Platform.PlayStation5\`

${files.trimEnd()}
- [openapi.json](/openapi.json): IGDB's API in OpenAPI 3.1, for Postman or a client generator
- [llms-full.txt](/llms-full.txt): every guide in one file
${before.map((v) => `- [The docs of igdb-kit ${v.minor}](${v.base}): for a project that stays on it\n`).join("")}`);
}

/** igdb.md: the package's own, with whole links. */
export const igdbText = async () => abroad(await packageFile("igdb.md"));

/** llms-full.txt: every guide, in the order of the menu. */
export async function llmsFullText() {
  const all = await Promise.all(
    (await guides()).map(async (g) =>
      abroad(await guideText(g.slug))
        .trimEnd()
        .replace(/^(# .+)\n/, `$1\n\nSource: ${SITE}${g.path}\n`),
    ),
  );
  return `${all.join("\n\n")}\n`;
}
