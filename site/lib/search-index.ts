// What the search holds, written at build. The pages and their sections go
// with every page; the rest (every method named in the guides, every field of
// every table and the name it had before, every value of an enum with its
// abbreviation, each section with its words) is a file loaded the first time
// the search opens.
import { operators, topicEntries } from "@/lib/functions";
import { guides, guideText, slugOf } from "@/lib/guides";
import { allEndpoints, fields, replaced, title } from "@/lib/schema";
import type { Item } from "@/lib/search";
import { TOPICS } from "@/lib/topics";
import { enums } from "./enums";

/** The pages, and the sections of the guides. */
export async function pages(): Promise<Item[]> {
  const g = await guides();
  return [
    ...g.map((x) => ({
      title: x.title,
      name: x.slug,
      href: x.path,
      kind: x.path === "/" ? "Start" : "Guide",
    })),
    ...g.flatMap((x) =>
      // A guide ends on where to go next: links to the others, which the search has.
      x.heads
        .filter((h) => h.title !== "Next")
        .map((h) => ({
          title: h.title,
          href: `${x.path}#${h.id}`,
          kind: "Section",
          in: x.title,
        })),
    ),
    { title: "All functions", name: "functions helpers methods", href: "/functions", kind: "Start" },
    { title: "All endpoints", name: "api reference", href: "/reference", kind: "Start" },
    { title: "Changelog", name: "versions releases breaking changes", href: "/changelog", kind: "Start" },
    { title: "openapi.json", name: "openapi swagger specification", href: "/openapi.json", kind: "Start" },
    { title: "Legal notice", name: "contact license", href: "/legal", kind: "About" },
    { title: "Privacy", name: "gdpr personal data cookies", href: "/privacy", kind: "About" },
    { title: "Enums", name: "enums constants values ids", href: "/reference/enums", kind: "Endpoint" },
    ...allEndpoints.map((e) => ({
      title: title(e),
      name: e,
      href: `/reference/${e}`,
      kind: "Endpoint",
    })),
  ];
}

/** The words of a guide's Markdown, its code as written: `total_rating`, `a > 80`, `*"zelda"*`. */
const plain = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, " ")
    // The place of a list or a figure.
    .replace(/<!--.*?-->/g, " ")
    // The line of dashes under a table's headers says nothing.
    .replace(/^\|[\s|:-]+\|$/gm, " ")
    .replace(/^(#+|>|-|\d+\.) /gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*/g, "")
    // The lines of a table go, a bar to read is written `\|`.
    .replace(/(?<!\\)\|/g, " ")
    .replace(/\\\|/g, "|")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();

export async function entries(): Promise<Item[]> {
  const out: Item[] = [];
  const methods = new Map<string, Item>();
  // In the order of the menu, so a method's first mention is the one that
  // teaches it (where() in Queries, not in Conventions).
  for (const g of await guides()) {
    const text = await guideText(g.slug);
    const href = g.path;
    // Each section, cut at its second-level heading, with its plain words.
    for (const part of text.split(/^(?=## )/m)) {
      const head = /^## (.+)$/m.exec(part)?.[1]?.replace(/`/g, "").trim();
      if (head === "Next") continue;
      out.push({
        title: head ?? g.title,
        href: head ? `${href}#${slugOf(head)}` : href,
        kind: "Text",
        in: g.title,
        also: plain(part).slice(0, 4000),
      });
      // A method the section names (`.withCount()`, `named(`): its first
      // mention is where the search sends.
      for (const m of part.matchAll(/`\.?(\w+)\(/g)) {
        const name = m[1];
        if (!methods.has(name))
          methods.set(name, {
            title: `${name}()`,
            href: head ? `${href}#${slugOf(head)}` : href,
            kind: "Method",
            in: g.title,
          });
      }
    }
  }
  // A function's own page is where a search for it goes; what the guides
  // name and igdb-kit does not export keeps its first mention.
  for (const t of TOPICS.flatMap((g) => g.topics)) {
    // "releaseDate releaseDateFields": the fields are told under their function.
    for (const f of t.items.flatMap((i) => i.split(" ").slice(1))) {
      methods.delete(f);
      out.push({ title: `${f}()`, href: `/functions/${t.slug}#${f}`, kind: "Function", in: t.title });
    }
    for (const e of await topicEntries(t)) {
      methods.delete(e.title.replace("()", ""));
      out.push({
        title: e.title,
        href: `/functions/${t.slug}#${e.id}`,
        kind: "Function",
        in: t.title,
        also: e.text.replace(/`/g, ""),
      });
    }
  }
  // An operator is in the table of its kind, which a guide need not name.
  for (const [name, o] of await operators()) {
    methods.delete(name);
    out.push({ title: o.title, href: o.href, kind: "Function", in: o.in, also: o.text.replace(/`/g, "") });
  }
  out.push(...methods.values());
  for (const e of allEndpoints)
    for (const f of fields(e))
      out.push({
        title: `${e}.${f.name}`,
        href: `/reference/${e}#field-${f.name}`,
        kind: "Field",
        also: f.description,
      });
  // The names IGDB replaced still fill old answers and old code: each leads to the one it has now.
  for (const [e, old, now] of replaced)
    out.push({
      title: `${e}.${old}`,
      href: now ? `/reference/${e}#field-${now}` : "/guides/raw-api#replaced-fields",
      kind: "Field",
      in: now ? `now ${now}` : "removed by IGDB",
    });
  out.push(...(await values()));
  return out;
}

const letters = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The enums and their values, the ones people meet most first: two of them have a Europe. */
async function values(): Promise<Item[]> {
  const onGames = (used: string[]) => Number(used[0]?.startsWith("games."));
  const all = [...(await enums())].sort(
    (a, b) => onGames(b.used) - onGames(a.used) || b.used.length - a.used.length,
  );
  return all.flatMap((e) => {
    const href = `/reference/${e.table}`;
    const first = e.first.flatMap((id) => e.values.find((v) => v.id === id) ?? []);
    return [
      {
        title: e.name,
        name: `${e.table} ids`,
        href: `${href}#enum`,
        kind: "Enum",
        in: `${e.table} · ${e.values.length} ${e.values.length > 1 ? "values" : "value"}`,
      },
      ...[...first, ...e.values.filter((v) => !first.includes(v))].map((v) => {
        const also = [...new Set([v.label, v.abbreviation, v.by])].filter((x) => x !== undefined);
        // Its other names are shown where igdb-kit's does not say them already: PS5, not Twitch.
        const told = also.filter((x) => !letters(`${e.name}${v.key}`).includes(letters(x)));
        return {
          title: `${e.name}.${v.key}`,
          href: `${href}#${v.key}`,
          kind: "Enum",
          in: [...told, e.table].join(" · "),
          also: also.join(" "),
          id: v.id,
        };
      }),
    ];
  });
}
