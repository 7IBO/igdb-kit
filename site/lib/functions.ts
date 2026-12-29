// What igdb-kit exports, as the package reads it from its source, and where
// each function is described on the site.
import {
  topicEntries as entriesOf,
  idOf,
  topicModules as modulesOf,
} from "../../packages/igdb-kit/scripts/functions/entry";
import { flat } from "../../packages/igdb-kit/scripts/functions/tsdoc";
import { slugOf } from "./guides";
import { allTopics, type Topic } from "./topics";
import { exported } from "./written";

export {
  callable,
  type Entry,
  keyOf,
  type Member,
  summary,
} from "../../packages/igdb-kit/scripts/functions/entry";

/** functions.md holds every page of functions, one under each title, then the enums: where a link to a part of it leads here. */
export function listed(part = "") {
  const topic = allTopics.find((t) => slugOf(t.title) === part);
  return topic ? `/functions/${topic.slug}` : part === "enums" ? "/reference/enums" : "/functions";
}

/**
 * Where each function and method is described: `releaseDate` → /functions/releases#releaseDate.
 * g.supportsLanguage() filters the games and supportsLanguage() reads one: the name alone is the function's.
 */
export async function functionPages() {
  const all = await exported();
  const alone = new Set(allTopics.flatMap((t) => t.items.flatMap((i) => i.split(" "))));
  const out = new Map<string, string>();
  const put = (name: string, href: string) => {
    if (!out.has(name)) out.set(name, href);
  };
  for (const t of allTopics)
    for (const item of t.items)
      for (const one of item.split(" ")) {
        const href = `/functions/${t.slug}#${idOf(one)}`;
        if (one.endsWith(".*")) for (const e of all.filter((x) => `${x.of}.*` === one)) put(e.name, href);
        else {
          // get(), list() and delete() say nothing alone: igdb.webhooks.get().
          const name = one.replace(/^Webhooks\./, "webhooks.").replace(/^[A-Z]\w*\./, "");
          if (one.startsWith("GameFilters.")) put(`g.${name}`, href);
          if (one === name || !alone.has(name)) put(name, href);
        }
      }
  return out;
}

/** The operators of a condition, each told in the table of its kind: gte() under Numbers. */
export async function operators() {
  const all = await exported();
  const pages = await functionPages();
  const names = new Map<string, { title: string; href: string; in: string; text: string }>();
  for (const t of allTopics)
    for (const item of t.items.filter((i) => i.endsWith(".*")))
      for (const e of all.filter((x) => `${x.of}.*` === item))
        if (!names.has(e.name))
          names.set(e.name, {
            title: `${e.name}()`,
            href: pages.get(e.name) ?? `/functions/${t.slug}`,
            in: t.title,
            text: flat(e.doc),
          });
  return names;
}

/** The module most of a topic comes from, and what comes from another. */
export const topicModules = async (topic: Topic) => modulesOf(topic, await exported());
/** The page's sections, for its menu and the list of every function. */
export const topicEntries = async (topic: Topic) => entriesOf(topic, await exported());
