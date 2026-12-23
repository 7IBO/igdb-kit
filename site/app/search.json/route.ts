// The search's full index, loaded the first time the search opens so pages
// stay light: every method named in the guides, every field of every table,
// every constant (with the platform abbreviations: PS5 finds PlayStation5),
// and each section of a guide with its words, for a full-text match.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { TOPICS, topicEntries } from "@/lib/functions";
import { DOCS, guideOrder, guides, slugOf } from "@/lib/md";
import { allEndpoints, fields } from "@/lib/schema";

export const dynamic = "force-static";

export type Entry = {
  title: string;
  href: string;
  kind: "Function" | "Method" | "Field" | "Constant" | "Text";
  in?: string;
  /** Words that find the entry without being its title. */
  also?: string;
};

const plain = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function GET() {
  const out: Entry[] = [];
  const methods = new Map<string, Entry>();
  // The guides in reading order, so a method's first mention is the one
  // that teaches it (where() in Queries, not in Conventions).
  const at = (slug: string) => (guideOrder.includes(slug) ? guideOrder.indexOf(slug) : guideOrder.length);
  for (const g of (await guides()).sort((a, b) => at(a.slug) - at(b.slug))) {
    const text = await readFile(`${DOCS}${g.slug}.md`, "utf8");
    const href = `/guides/${g.slug}`;
    // Each section, cut at its second-level heading, with its plain words.
    for (const part of text.split(/^(?=## )/m)) {
      const head = /^## (.+)$/m.exec(part)?.[1]?.replace(/`/g, "").trim();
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
  out.push(...methods.values());
  for (const e of allEndpoints)
    for (const f of fields(e))
      out.push({
        title: `${e}.${f.name}`,
        href: `/reference/${e}#field-${f.name}`,
        kind: "Field",
        also: f.description,
      });
  const read = async (f: string) => JSON.parse(await readFile(path.join(process.cwd(), "public", f), "utf8"));
  const consts = (await read("consts.json")) as Record<
    string,
    { name: string; keys: Record<string, string> }
  >;
  const ref = (await read("ref.json")) as Record<
    string,
    { id: number; name?: string; abbreviation?: string }[]
  >;
  for (const [table, c] of Object.entries(consts)) {
    out.push({
      title: c.name,
      href: `/reference/enums#${c.name}`,
      kind: "Constant",
      in: "Enums",
      also: table,
    });
    for (const [id, key] of Object.entries(c.keys)) {
      const row = ref[table]?.find((r) => String(r.id) === id);
      out.push({
        title: `${c.name}.${key}`,
        href: `/reference/${table}#const-${key}`,
        kind: "Constant",
        in: `${table}, id ${id}`,
        also: [row?.name, row?.abbreviation].filter(Boolean).join(" "),
      });
    }
  }
  return Response.json(out);
}
