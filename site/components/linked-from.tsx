import { enumOf } from "@/lib/enums";
import { type Pointing, rowsHref } from "@/lib/links";
import { relations } from "@/lib/schema";
import { Breaks } from "./breaks";
import { PageLink } from "./client/page-link";
import { PointsHere } from "./client/points-here";
import type { Pointed } from "./client/store";

/** Lines shown before the ones the table's own fields lead to already fold. */
const SHOWN = 8;

/**
 * The fields of other tables that hold an id of this one, the ones no field
 * of its own leads to first. For an enum, each opens on the rows of a value:
 * one line, one link, which is why the page of a genre, whose form asks games
 * for it already, has no such card.
 */
export async function LinkedFrom({ endpoint, pointing }: { endpoint: string; pointing: Pointed[] }) {
  const { from, oneWay } = relations(endpoint);
  const sample = (await enumOf(endpoint))?.picked;
  if (!from.length || (sample && from.length === 1)) return null;
  const name = (p: Pointing) => `${p.table}.${p.field}`;
  const list = (of: Pointing[]) => (
    <div
      className="rels"
      style={{ "--w": `${Math.max(...of.map((p) => name(p).length))}ch` } as React.CSSProperties}
    >
      {of.map((p) => (
        <div className="rel" key={name(p)}>
          <PageLink href={sample ? rowsHref(p, sample.id) : `/reference/${p.table}#field-${p.field}`}>
            <Breaks>{name(p)}</Breaks>
          </PageLink>
        </div>
      ))}
    </div>
  );
  const own = from.filter((p) => !oneWay.includes(p));
  const fold = oneWay.length > 0 && from.length > SHOWN;
  return (
    <section className="card" aria-labelledby="r-h">
      <h2 id="r-h">Linked from</h2>
      {sample ? (
        <p className="sub">Each opens on its rows for {sample.label}.</p>
      ) : (
        <PointsHere endpoint={endpoint} pointing={pointing.slice(0, 1)} className="sub" />
      )}
      {/* The sentence above names the only one. */}
      {(sample || from.length > 1 || own.length > 0) && list(fold ? oneWay : [...oneWay, ...own])}
      {fold && (
        <details className="fgroup">
          <summary>{own.length} more, also in the fields above</summary>
          {list(own)}
        </details>
      )}
    </section>
  );
}
