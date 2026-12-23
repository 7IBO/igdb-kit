// Every page of the docs as Markdown, at its address with .md after it: what an assistant reads and
// what Copy page copies. Written from the same sources as the pages. Its links are whole and lead to
// Markdown too, so they still work once the text is pasted somewhere else.
import { readFile } from "node:fs/promises";
import { addsOf } from "./adds";
import { counts } from "./advice";
import { changelogText } from "./changelog";
import { type Enum, enums, valuesOf } from "./enums";
import { TOPICS, topicEntries, topicText } from "./functions";
import { DOCS, guideOrder, guides, guideText, startText, taught } from "./md";
import { opening } from "./opens";
import { apicalypse, constsOf, kitCode } from "./query";
import {
  allEndpoints,
  type Field,
  fields,
  leads,
  mostUsed,
  relations,
  searchable,
  sideGroups,
  title,
} from "./schema";
import { leadOf } from "./seo";
import { mdPath, SITE } from "./site";
import { constants, refRows } from "./written";

const whole = (href: string) => {
  const [address = "", hash] = href.split("#");
  const at = hash ? `#${hash}` : "";
  const onSite = address.startsWith(SITE) ? address.slice(SITE.length) || "/" : address;
  const guide =
    /^(?:\.\/|\.\.\/|docs\/|https:\/\/github\.com\/7IBO\/igdb-kit\/blob\/main\/packages\/igdb-kit\/docs\/)?([a-z-]+)\.md$/.exec(
      onSite,
    )?.[1];
  if (guide && guideOrder.includes(guide)) return `${SITE}/guides/${guide}.md${at}`;
  if (guide === "igdb") return `${SITE}/igdb.md`;
  if (/^(\.\.\/)?README\.md$/.test(onSite)) return `${SITE}/index.md`;
  if (/^(\.\.\/)?CHANGELOG\.md$/.test(onSite)) return `${SITE}/changelog.md`;
  if (!onSite.startsWith("/")) return href;
  // A file, or a query ready to run, has no Markdown of its own.
  return `${SITE}${/\.\w+$|\?/.test(onSite) ? onSite : mdPath(onSite)}${at}`;
};

/** A text's links as someone away from the site needs them. Code stays as it is. */
export const abroad = (md: string) =>
  md
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(/\]\(([^)\s]+)\)/g, (_, href: string) => `](${whole(href)})`),
    )
    .join("");

/** Under each title, the way to the other pages: an assistant is often given one address alone. */
const signed = (md: string) =>
  abroad(md).replace(
    /^(# .+)\n/,
    `$1\n\n> From the docs of igdb-kit, a typed client for the IGDB API. All pages: ${SITE}/llms.txt\n`,
  );

const cell = (t: string) => t.replace(/\s*\n\s*/g, " ").replace(/(?<!\\)\|/g, "\\|");

/** The guides in reading order, each with its line of llms.txt. */
async function guideLines() {
  const llms = await llmsFile();
  return (await guides())
    .toSorted((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug))
    .map((g) => ({
      ...g,
      lead: new RegExp(`\\]\\(docs/${g.slug}\\.md\\): (.+)$`, "m").exec(llms)?.[1] ?? "",
    }));
}
const llmsFile = () => readFile(`${DOCS}../llms.txt`, "utf8");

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
  const line = (e: string) => `- [${e}](/reference/${e})${leads[e] ? `: ${leads[e]}` : ""}`;
  const groups = sideGroups.map((g) => `## ${g.label}\n\n${g.endpoints.map(line).join("\n")}`);
  return `# API reference

The ${allEndpoints.length} endpoints of IGDB, each with its fields, its relations and a query to start from. Their fixed values are in [Enums](/reference/enums). All of them in one file: [igdb.md](/igdb.md), or [openapi.json](/openapi.json) in OpenAPI 3.1.

## Most used

${mostUsed.map(line).join("\n")}

${groups.join("\n\n")}
`;
}

const typeOf = (f: Field) =>
  `${f.type === "relation" ? `→ [${f.endpoint}](/reference/${f.endpoint})` : f.type}${f.array ? "[]" : ""}`;

/** One endpoint: a query to start from, its fields, what links to it, its values when it is a list. */
async function endpointText(e: string) {
  const list = fields(e);
  const field = (name: string) => list.find((f) => f.name === name);
  const consts = await constants();
  const own = consts[e];
  const state = opening(e);
  const rows = list.map((f) => {
    const said = [
      f.description,
      f.deprecated && "Deprecated.",
      f.advice,
      f.use && !f.empty && `Take \`${f.use}\` instead.`,
      counts(f, e) && `${counts(f, e)}.`,
    ];
    // IGDB leaves the full stop out of most of its lines.
    const text = said.filter(Boolean).map((t) => `${t}`.trim().replace(/([^.!?])$/, "$1."));
    return `| \`${f.name}\` | ${typeOf(f)} | ${cell(text.join(" "))} |`;
  });
  // The values are listed above it: no line sends to them.
  const adds = addsOf(e).map((a) => `- [\`${a.code}\`](${a.href ?? `/guides/${a.guide}`}): ${a.text}`);
  const from = relations(e).from.map((p) => `\`${p.table}.${p.field}\``);
  const values = own ? valuesOf((await refRows())[e] ?? [], own.keys).values : [];
  return [
    `# ${title(e)}`,
    `${leadOf(e)} In igdb-kit, \`igdb.${e}\`. Over HTTP, \`POST https://api.igdb.com/v4/${e}\`.${searchable(e) ? " It can be searched by words." : ""}`,
    `\`\`\`ts\n${kitCode(state, field, constsOf(consts, field))}\n\`\`\``,
    `The same without igdb-kit, as the body of the request:\n\n\`\`\`\n${apicalypse(state, field)}\n\`\`\``,
    ...(values.length
      ? [
          `## Values\n\nigdb-kit exports them as \`${own?.name}\`.\n\n| Constant | Name | Id |\n|---|---|---|\n${values
            .map((v) => `| \`${own?.name}.${v.key}\` | ${cell(v.label)} | ${v.id} |`)
            .join("\n")}`,
        ]
      : []),
    `## Fields\n\n| Field | Type | What it holds |\n|---|---|---|\n${rows.join("\n")}`,
    ...(from.length ? [`## Linked from\n\n${from.join(", ")}`] : []),
    `## What igdb-kit adds\n\n${adds.join("\n")}`,
    "",
  ].join("\n\n");
}

/** The named ids igdb-kit exports, list by list. */
async function enumsText() {
  const all = await enums();
  const one = (e: Enum) =>
    `## [${e.name}](/reference/${e.table})\n\n${e.about} In ${e.used.map((u) => `\`${u}\``).join(", ")}.\n\n${e.values.map((v) => `- \`${e.name}.${v.key}\` = ${v.id}`).join("\n")}`;
  return `# Enums

IGDB keeps its fixed values in tables, by id. igdb-kit exports ${all.length} of them as typed constants: write the name, the id goes out.

\`\`\`ts
import { GameType, Platform } from "igdb-kit";

await igdb.games
  .select("name")
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .where((g) => g.game_type.eq(GameType.MainGame));
\`\`\`

${all.map(one).join("\n\n")}
`;
}

type Page = { path: string; text: () => Promise<string> };

/** Every page that has a Markdown form, by its address on the site. */
export async function markdownPages(): Promise<Page[]> {
  const lines = await guideLines();
  const where = await taught();
  const page = (path: string, text: () => string | Promise<string>): Page => ({
    path,
    text: async () => signed(await text()),
  });
  return [
    page("/", startText),
    page(
      "/guides",
      () => `# Guides\n\n${lines.map((g) => `- [${g.title}](/guides/${g.slug}): ${g.lead}`).join("\n")}\n`,
    ),
    ...lines.map((g) => page(`/guides/${g.slug}`, () => guideText(g.slug))),
    page("/functions", functionsText),
    ...TOPICS.flatMap((g) => g.topics).map((t) =>
      page(`/functions/${t.slug}`, () => topicText(t.slug, false, where)),
    ),
    page("/reference", referenceText),
    page("/reference/enums", enumsText),
    ...allEndpoints.map((e) => page(`/reference/${e}`, () => endpointText(e))),
    page("/changelog", changelogText),
  ];
}

/** llms.txt: the package's own, with whole links, then what only the site has. */
export async function llmsText() {
  const topics = TOPICS.flatMap((g) => g.topics).map(
    (t) => `- [${t.title}](/functions/${t.slug}): ${t.lead.replace(/\.$/, "")}`,
  );
  // On the site, the README's install and tour are the page Getting started.
  const [main = "", files = ""] = (await llmsFile())
    .replace(/^- \[README\]\(README\.md\)/m, "- [Getting started](README.md)")
    .split(/^(?=## Other files$)/m);
  return abroad(`${main}## Functions

- [Every function](/functions), by topic, with a line for each
${topics.join("\n")}

## API reference

- [Endpoints](/reference): the ${allEndpoints.length} of them, by domain. Each has its page, such as ${SITE}/reference/games.md
- [Enums](/reference/enums): the named ids igdb-kit exports, such as \`Platform.PlayStation5\`

${files.trimEnd()}
- [openapi.json](/openapi.json): IGDB's API in OpenAPI 3.1, for Postman or a client generator
- [llms-full.txt](/llms-full.txt): every guide in one file
`);
}

/** igdb.md: the package's own, with whole links. */
export const igdbText = async () => abroad(await readFile(`${DOCS}../igdb.md`, "utf8"));

/** llms-full.txt: every guide, in reading order. */
export async function llmsFullText() {
  const all = await Promise.all(
    [
      { address: "/", text: startText },
      ...(await guideLines()).map((g) => ({ address: `/guides/${g.slug}`, text: () => guideText(g.slug) })),
    ].map(async ({ address, text }) =>
      abroad(await text())
        .trimEnd()
        .replace(/^(# .+)\n/, `$1\n\nSource: ${SITE}${address}\n`),
    ),
  );
  return `${all.join("\n\n")}\n`;
}
