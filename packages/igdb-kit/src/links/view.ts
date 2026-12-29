import { QueryError } from "../core/errors";
import { entities, type Game } from "../generated/schema";
import type { Count, CountedPage, ExecuteOptions, GameLinkedQuery, GamesQuery, Query } from "../query/query";
import { Task } from "../query/task";
import type { Prettify, ScalarKeys } from "../query/types";
import type { Condition, WhereRoot } from "../query/where";
import { gameLink } from "./link-fields";

// biome-ignore lint/suspicious/noExplicitAny: the rows of each linked query are typed by ViewRow.
type AnyQuery = Query<any, any> | GameLinkedQuery<any, any> | GamesQuery<any>;

/** Queries on endpoints that point to games, by the name their rows get in each view result. */
export type ViewLinks = Record<string, AnyQuery>;

/** Keeps `with` keys off game fields, so a linked list never hides a selected field. */
export type NoGameFields = { [K in keyof Game]?: never };

/** One result of a view: the game with each linked query's rows under its key. */
export type ViewRow<R, W extends ViewLinks> = Prettify<
  R & { [K in keyof W]: W[K] extends PromiseLike<readonly (infer L)[]> ? L[] : never }
>;

/**
 * Games with data from other endpoints attached, from `igdb.defineView()`. Like a query, a view sends
 * nothing before it is awaited or executed, and neither do `findById()`, `findByIds()`, `first()` and
 * `withCount()`. `findById()` and `findByIds()` send the games and every linked query together, so
 * batching packs them into as few multiqueries as possible (one for a single game). A list (`where`,
 * `search`, `sort`, `limit`, then await) needs the game ids first, so it takes two rounds: the games,
 * then the linked rows of all of them at once; a `search` is always sent alone, as IGDB requires.
 */
export class View<R, W extends ViewLinks> implements Promise<ViewRow<R, W>[]> {
  /** @internal */
  constructor(
    private readonly base: Query<"games", R>,
    private readonly links: W,
  ) {
    for (const [key, link] of Object.entries(links)) {
      if (key in (entities.Game ?? {})) {
        throw new QueryError(`View key "${key}" is a field of games: pick another name`);
      }
      if (linkOf(link) === undefined) {
        throw new QueryError(
          `View key "${key}": ${link.endpoint} does not point to games: name the field with linkedBy()`,
        );
      }
      const { search, offset } = link.state;
      if (search !== undefined || offset !== undefined) {
        throw new QueryError(`View key "${key}": a linked query cannot use search or offset`);
      }
    }
  }

  get [Symbol.toStringTag](): string {
    return "View";
  }

  /** Filters the games, as `Query.where`, with the filters made for games (`developedBy()`…). */
  where(condition: string | ((fields: WhereRoot<"games">) => Condition)): View<R, W> {
    return new View(this.base.where(condition), this.links);
  }

  /** Sorts the games, as `Query.sort`. */
  sort(field: ScalarKeys<Game>, direction: "asc" | "desc" = "asc"): View<R, W> {
    return new View(this.base.sort(field, direction), this.links);
  }

  /** Searches the games (sent alone, before the linked queries), as `Query.search`. */
  search(term: string): View<R, W> {
    return new View(this.base.search(term), this.links);
  }

  /** Number of games, 0 to 500. IGDB defaults to 10. */
  limit(count: number): View<R, W> {
    return new View(this.base.limit(count), this.links);
  }

  /** Games to skip, for the next pages. */
  offset(count: number): View<R, W> {
    return new View(this.base.offset(count), this.links);
  }

  /** Caches the games query, as `Query.cache`. Linked queries keep their own `cache()`. */
  cache(ttlMs?: number | false): View<R, W> {
    return new View(this.base.cache(ttlMs), this.links);
  }

  /** The game with this id and its linked rows, or null. */
  findById(id: number): Task<ViewRow<R, W> | null> {
    return this.task(async (execute) => (await this.readIds([id], execute))[0] ?? null);
  }

  /**
   * The games with these ids, in the order given, with their linked rows: one per id, where it first
   * appears, and none for an id IGDB does not have.
   */
  findByIds(ids: readonly number[]): Task<ViewRow<R, W>[]> {
    return this.task((execute) => this.readIds(ids, execute));
  }

  /** The first game and its linked rows, or null. */
  first(): Task<ViewRow<R, W> | null> {
    return this.task(async (execute) => (await this.limit(1).execute(execute))[0] ?? null);
  }

  /** Number of games matching the view's `where` (and `search`), as `Query.count`; the linked rows are not read. */
  count(): Count {
    return this.base.count();
  }

  /**
   * The page of games with their linked rows, and the number of games matching, as
   * `Query.withCount`: the games and their count in one request, which is never batched, then the
   * linked rows of all of them at once.
   */
  withCount(): Task<CountedPage<ViewRow<R, W>>> {
    return this.task(async (options) => {
      const batched = { ...options, batch: true };
      const { data, ...page } = await this.base.withCount().execute(batched);
      const ids = data.map((game) => (game as { id: number }).id);
      return { ...page, data: this.attach(data, await this.load(ids, batched)) };
    });
  }

  /**
   * Iterates over every game matching the view's `where` with its linked rows, as `Query.iterate`:
   * in id order, a page of games (`pageSize`, 1 to 500), then the linked rows of the whole page at
   * once.
   */
  async *iterate(
    options: ExecuteOptions & {
      /** Games read at a time, 1 to 500. @defaultValue `500` */
      pageSize?: number;
    } = {},
  ): AsyncGenerator<ViewRow<R, W>, void, undefined> {
    const { pageSize: _, ...execute } = options;
    for await (const games of this.base.iteratePages(options)) {
      const ids = games.map((game) => (game as { id: number }).id);
      yield* this.attach(games, await this.load(ids, { ...execute, batch: true }));
    }
  }

  /** @internal Throws what `execute()` rejects with before it sends anything. */
  check(): void {
    this.base.check();
  }

  /** Runs the view, as `await` does, with an abort signal or a priority. */
  async execute(options?: ExecuteOptions): Promise<ViewRow<R, W>[]> {
    const batched = { ...options, batch: true };
    const games = await this.base.execute(batched);
    const ids = games.map((game) => (game as { id: number }).id);
    return this.attach(games, await this.load(ids, batched));
  }

  // biome-ignore lint/suspicious/noThenProperty: views are awaitable like queries.
  then<A = ViewRow<R, W>[], B = never>(
    onfulfilled?: ((value: ViewRow<R, W>[]) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.execute().then(onfulfilled, onrejected);
  }

  /** Runs the view, like `await`, and handles its error as `Promise.catch` does. */
  catch<B = never>(
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<ViewRow<R, W>[] | B> {
    return this.execute().catch(onrejected);
  }

  /** Runs the view, like `await`, and calls `onfinally` once it settles, as `Promise.finally` does. */
  finally(onfinally?: (() => void) | null): Promise<ViewRow<R, W>[]> {
    return this.execute().finally(onfinally);
  }

  /** A task on the view: what its query was refused comes first, before the linked queries go out. */
  private task<T>(start: (options: ExecuteOptions) => Promise<T>): Task<T> {
    return new Task(start, () => this.base.checked());
  }

  /** The games with these ids and their linked rows, all sent together. */
  private async readIds(ids: readonly number[], options: ExecuteOptions): Promise<ViewRow<R, W>[]> {
    const batched = { ...options, batch: true };
    const [games, linked] = await Promise.all([
      this.base.findByIds(ids).execute(batched),
      this.load(ids, batched),
    ]);
    return this.attach(games, linked);
  }

  private async load(ids: readonly number[], options: ExecuteOptions): Promise<Map<number, unknown[]>[]> {
    return Promise.all(
      Object.values(this.links).map((link) => link.findBy(linkOf(link) as never, ids).execute(options)),
    );
  }

  private attach(games: R[], linked: Map<number, unknown[]>[]): ViewRow<R, W>[] {
    const keys = Object.keys(this.links);
    return games.map((game) => {
      const row: Record<string, unknown> = { ...(game as Record<string, unknown>) };
      const id = (game as { id: number }).id;
      keys.forEach((key, i) => {
        row[key] = linked[i]?.get(id) ?? [];
      });
      return row as ViewRow<R, W>;
    });
  }
}

/** The field that links these rows to games: the one `linkedBy()` set, or the endpoint's own. */
const linkOf = (link: AnyQuery): string | undefined => link.state.link ?? gameLink(link.endpoint);
