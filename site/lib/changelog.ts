import { readFile } from "node:fs/promises";
import { folded, sentence } from "./details";
import { render } from "./md";
import { versions } from "./older";
import { BROUGHT, CHANGELOG_FILE, releaseDates } from "./releases";

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** What a changeset writes over the changes that break code: under 1.0 they come in a minor version. */
export const BREAKS = /\bBreaking(?: changes?)?(?:, [a-z ]+)?:/;

/** The package's changelog, its versions dated and the ones that break code known. */
async function read() {
  const raw = await readFile(CHANGELOG_FILE, "utf8");
  const dates = await releaseDates();
  const released = raw
    .split(/^## (?=\d)/m)
    .slice(1)
    .map((text) => ({ version: text.slice(0, text.search(/\s/)), breaks: BREAKS.test(text) }));
  const minors = new Map<string, typeof released>();
  for (const x of released) {
    const minor = x.version.split(".").slice(0, 2).join(".");
    minors.set(minor, [...(minors.get(minor) ?? []), x]);
  }
  const broke = [...minors].flatMap(([minor, all]) => {
    const at = all.find((x) => x.breaks);
    return at ? [`[${minor}](#v${at.version})`] : [];
  });
  // Under the last fix of each: who runs no script has no menu in the header.
  const docs = new Map(
    (await versions())
      .filter((v) => v.base && !v.early)
      .map((v) => [
        minors.get(v.minor)?.[0]?.version,
        `[The docs of ${v.minor}](${v.base}), for a project that stays on it.`,
      ]),
  );
  const intro = `Breaking changes came in ${new Intl.ListFormat("en-GB").format(broke)}. Before 1.0, they come in a minor version, never in a patch.`;
  return {
    // No ids of commits: they say nothing to a reader.
    text: raw
      .replace(/^# .+$/m, broke.length ? `# Changelog\n\n${intro}` : "# Changelog")
      .replace(/^- [0-9a-f]{7}: /gm, "- ")
      .replace(/^## (\d+\.\d+\.\d+)$/gm, (title, v) => [title, docs.get(v)].filter(Boolean).join("\n\n")),
    dateOf: (version: string) => dates[version] && day.format(new Date(dates[version])),
    breaks: new Set(released.filter((x) => x.breaks).map((x) => x.version)),
    minors,
  };
}

const KINDS = { Major: "Breaking", Minor: "New", Patch: "Fixes and small changes" };
type Kind = keyof typeof KINDS;

/**
 * The changes of a list, each on the sentence its changeset opens on (a test
 * of igdb-kit asks for it) and the rest a click away: whole, they are 8,600
 * words, 62 screens of a phone.
 */
function lines(list: string) {
  const items = list
    .split(/^- /m)
    .slice(1)
    .map((change) => {
      const [say = "", ...rest] = change.trim().split("\n");
      const more = rest.map((l) => l.replace(/^ {2}/, "")).join("\n");
      const mark = BREAKS.test(change) ? ' <b class="breaks">Breaking</b>' : "";
      return `<li>${more.trim() ? folded(say, more.trim(), { mark }) : sentence(say)}</li>`;
    });
  return `<ul class="log">\n${items.join("\n")}\n</ul>\n\n`;
}

/**
 * The changelog as a reader wants it: dated versions, what was added and what
 * was fixed. Its menu has a line for each minor version, its patches with it,
 * and what it brought. The versions that break code are named once, above:
 * marked in the menu, they hide the numbers.
 */
export async function changelog() {
  const { text, dateOf, breaks, minors } = await read();
  const page = text
    .split(/^(?=## \d)/m)
    .map((version) => {
      // A version of one kind says it by its number: 0.12.4 is fixes, 0.12.0 is new.
      const both = (version.match(/^### /gm) ?? []).length > 1;
      return version.replace(
        /^### (Major|Minor|Patch) Changes\n([\s\S]*?)(?=^#|(?![\s\S]))/gm,
        (_, kind: Kind, list) => `${both ? `<p class="kind">${KINDS[kind]}</p>\n\n` : ""}${lines(list)}`,
      );
    })
    .join("")
    .replace(/^## (\d+\.\d+\.\d+)$/gm, (_, v) => {
      const said = [dateOf(v), breaks.has(v) && '<b class="breaks">Breaking changes</b>'].filter(Boolean);
      return `## ${v}${said.length ? ` <span class="date">${said.join("")}</span>` : ""}`;
    });
  const toc = [...minors].map(([minor, all]) => ({
    id: `v${all[0]?.version ?? minor}`,
    lead: minor,
    title: BROUGHT[minor] ?? "",
    covers: all.map((x) => `v${x.version}`),
  }));
  return { html: await render(page), toc };
}

/** The same in Markdown alone. */
export async function changelogText() {
  const { text, dateOf, breaks } = await read();
  return text
    .replace(/\[(\d+\.\d+)\]\(#v[\d.]+\)/g, "$1")
    .replace(/^## (\d+\.\d+\.\d+)$/gm, (_, v) => {
      const said = [dateOf(v), breaks.has(v) && "breaking changes"].filter(Boolean);
      return `## ${v}${said.length ? ` (${said.join(", ")})` : ""}`;
    })
    .replace(/^### (Major|Minor|Patch) Changes$/gm, (_, kind: Kind) => `### ${KINDS[kind]}`);
}
