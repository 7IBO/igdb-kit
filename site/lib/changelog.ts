import { readFile } from "node:fs/promises";
import { render } from "./md";
import { BROUGHT, CHANGELOG_FILE, releaseDates } from "./releases";

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** What a changeset writes over the changes that break code: under 1.0 they come in a minor version. */
const BREAKS = /\bBreaking(?: changes?)?(?:, in types only)?:/;

/** The package's changelog, its versions dated and the ones that break code known. */
async function read() {
  const raw = await readFile(CHANGELOG_FILE, "utf8");
  const dates = await releaseDates();
  const versions = raw
    .split(/^## (?=\d)/m)
    .slice(1)
    .map((text) => ({ version: text.slice(0, text.search(/\s/)), breaks: BREAKS.test(text) }));
  const minors = Map.groupBy(versions, (x) => x.version.split(".").slice(0, 2).join("."));
  const broke = [...minors].flatMap(([minor, all]) => {
    const at = all.find((x) => x.breaks);
    return at ? [`[${minor}](#v${at.version})`] : [];
  });
  const intro = `Breaking changes came in ${new Intl.ListFormat("en-GB").format(broke)}. Before 1.0, they come in a minor version, never in a patch.`;
  return {
    // No ids of commits: they say nothing to a reader.
    text: raw
      .replace(/^# .+$/m, broke.length ? `# Changelog\n\n${intro}` : "# Changelog")
      .replace(/^- [0-9a-f]{7}: /gm, "- "),
    dateOf: (version: string) => dates[version] && day.format(new Date(dates[version])),
    breaks: new Set(versions.filter((x) => x.breaks).map((x) => x.version)),
    minors,
  };
}

const KINDS = { Major: "Breaking", Minor: "New", Patch: "Fixes and small changes" };

/**
 * The changelog as a reader wants it: dated versions, what was added and what
 * was fixed. Its menu has a line for each minor version, its patches with it,
 * and what it brought. The versions that break code are named once, above:
 * four yellow words in the menu hid the numbers (23/12).
 */
export async function changelog() {
  const { text, dateOf, breaks, minors } = await read();
  const page = text
    .replace(/^## (\d+\.\d+\.\d+)$/gm, (_, v) => {
      const said = [dateOf(v), breaks.has(v) && '<b class="breaks">Breaking changes</b>'].filter(Boolean);
      return `## ${v}${said.length ? ` <span class="date">${said.join("")}</span>` : ""}`;
    })
    .replace(
      /^### (Major|Minor|Patch) Changes$/gm,
      (_, kind: keyof typeof KINDS) => `<p class="kind">${KINDS[kind]}</p>`,
    );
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
    .replace(/^### (Major|Minor|Patch) Changes$/gm, (_, kind: keyof typeof KINDS) => `### ${KINDS[kind]}`);
}
