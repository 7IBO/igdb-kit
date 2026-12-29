import type { EndpointName } from "../generated/schema";
import { type ExecuteOptions, MAX_LIMIT, type Query, type QueryRunner, toIds, tooHeavy } from "./query";

/** Bytes of pages `sync()` requests or holds at once, at most, about. */
const SYNC_BYTES_IN_FLIGHT = 64_000_000;
/** Requests `sync()` sends together, at most: as many as one multiquery holds. */
const SYNC_WAVE = 10;

/** A row `sync()` read, and its position among the matches in id order. */
interface SyncAnchor {
  id: number;
  position: number;
}

/** A page of `sync()`: `size` matches from position `start`, asked for as the rows after `anchor`. */
interface SyncSegment<R> {
  anchor: SyncAnchor;
  start: number;
  size: number;
  /** A half of a page IGDB found too heavy. */
  split?: boolean | undefined;
  /** The rows, once read. */
  rows?: R[] | undefined;
  /** The read in progress. */
  reading?: Promise<void> | undefined;
  failed?: { error: unknown } | undefined;
}

/** @internal `sync()`: every match of `query`, which reads in id order, page by page. */
export async function* pagesOfMatches<R>(
  query: Query<EndpointName, R>,
  runner: QueryRunner,
  concurrency: number,
  cursorThreshold: number,
  execute: ExecuteOptions,
): AsyncGenerator<R[], void, undefined> {
  // Pages are segments of the matches in id order. Each starts on the last row of the previous one
  // and asks for the rows after its anchor, the furthest row read when it is planned, skipping
  // those up to its start: offsets stay within the pages in flight.
  const segments: SyncSegment<R>[] = [];
  /** The last row of each page read. */
  const ends: SyncAnchor[] = [];
  let anchor: SyncAnchor = { id: -1, position: -1 };
  /** Matches to read: the count, or less once a page comes back short. */
  let total = Number.POSITIVE_INFINITY;
  /** Position the next segment starts at: the last row of the last one planned. */
  let next = 0;
  /** Up to `cursorThreshold` matches, the rows after the first page are read with an id cursor. */
  let planning = true;
  let cap = MAX_LIMIT;
  let used = 0;
  let window = 1;
  let wave = 1;
  let stopped = false;

  const plan = (start: number, size: number): SyncSegment<R> => {
    const segment = { anchor, start: Math.max(start, anchor.position + 1), size };
    segments.push(segment);
    // Pages of one row cannot share one.
    next = segment.start + size - (size > 1 ? 1 : 0);
    return segment;
  };
  /** Reads `segment`, in two halves when IGDB finds it too heavy. */
  const read = (segment: SyncSegment<R>) => {
    used++;
    // A half skips from the closest row read since, in case the skip made IGDB time out, and goes
    // alone, so that it fails alone.
    if (segment.split) {
      segment.anchor = ends.reduce(
        (best, end) => (end.position < segment.start && end.position > best.position ? end : best),
        segment.anchor,
      );
    }
    // Starts on the next microtask, once `segment.reading` is set; still in the same batch.
    const reading = Promise.resolve().then(async () => {
      try {
        const skip = segment.start - segment.anchor.position - 1;
        const page = query
          .narrow(`id > ${segment.anchor.id}`)
          .limit(segment.size)
          .with({ halvable: segment.size, proven: ends.length > 0 });
        const rows = await (skip > 0 ? page.offset(skip) : page).execute(
          segment.split ? { ...execute, batch: false } : execute,
        );
        segment.rows = rows;
        if (rows.length === 0) used--;
        if (rows.length > 0) {
          const end = {
            id: (rows[rows.length - 1] as { id: number }).id,
            position: segment.start + rows.length - 1,
          };
          ends.push(end);
          if (end.position > anchor.position) anchor = end;
        }
        // A short page holds the last matches.
        if (rows.length < segment.size) total = Math.min(total, segment.start + rows.length);
      } catch (error) {
        used--;
        if (segment.size > 1 && tooHeavy(error)) {
          // Halves of the same size, the second starting on the last row of the first as segments
          // do (two rows make two pages of one), unless it starts past the matches: the first one
          // then shows whether rows were added.
          const half = segment.size > 2 ? Math.ceil((segment.size + 1) / 2) : 1;
          cap = Math.min(cap, half);
          const start = segment.start + Math.max(1, half - 1);
          const size = segment.start + segment.size - start;
          if (start < total) {
            segments.splice(segments.indexOf(segment) + 1, 0, {
              anchor: segment.anchor,
              start,
              size,
              split: true,
            });
          }
          segment.size = half;
          segment.split = true;
        } else segment.failed = { error };
      } finally {
        segment.reading = undefined;
      }
      pump();
    });
    reading.catch(() => {}); // awaited when the segment comes first
    segment.reading = reading;
  };
  /**
   * Reads the halves of split segments, in order, then plans new segments, up to the window. Waits
   * until a wave of requests fits, so that they leave together, unless the reader waits on the
   * first segment (`now`): it then leaves with the next ones, a wave past the window at most.
   */
  const pump = (now = false) => {
    if (stopped || segments.some((segment) => segment.failed)) return;
    if (!now && window - used < wave) return;
    for (const segment of segments) {
      if (used >= (now ? window + wave : window)) break;
      if (!segment.rows && !segment.reading && segment.start < total) read(segment);
    }
    // Up to the position after the last match, so that a full last page means rows were added.
    while (planning && next < total && used < window) read(plan(next, query.pageRows(cap)));
  };

  try {
    // The count goes out with the first page, in one multiquery. That page also tells what a row
    // of this selection weighs, before the next pages are sized and packed.
    const first = plan(0, query.pageRows());
    read(first);
    const [count] = await Promise.all([query.count().execute(execute), first.reading]);
    total = Math.min(total, count);
    planning = count > cursorThreshold;
    const pageBytes = runner.pageSize?.(query.endpoint, query.state.fields).bytes ?? 0;
    // Pages being read, or read and not yet yielded. A wave more is read on while the reader waits
    // (see pump), so the window takes 80% of the bytes allowed.
    window = Math.max(
      1,
      Math.min(concurrency, Math.floor((SYNC_BYTES_IN_FLIGHT * 0.8) / Math.max(pageBytes, 1))),
    );
    // Requests leave in groups, which automatic batching packs into multiqueries.
    wave = Math.min(SYNC_WAVE, Math.ceil(window / 4));

    let last = -1;
    let more = false;
    while (segments.length > 0) {
      const head = segments[0] as SyncSegment<R>;
      const rows = head.rows;
      if (rows) {
        segments.shift();
        if (rows.length > 0) used--;
        pump();
        const skipped = head.start > head.anchor.position + 1;
        // A full page may have more rows after it; so may an empty one that skipped rows, if
        // matches were deleted since its offset was planned.
        more = rows.length === head.size || (rows.length === 0 && skipped);
        const start = (rows[0] as { id: number } | undefined)?.id;
        // A page that skipped rows and starts past the last one yielded: matches changed since its
        // offset was planned, so the rows in between are read again.
        if (start !== undefined && start > last && skipped) {
          const gap = query.narrow(`id < ${start}`).cursorPages({ ...execute, pageSize: cap, after: last });
          for await (const page of gap) {
            last = (page[page.length - 1] as { id: number }).id;
            yield page;
          }
        }
        const from = rows.findIndex((row) => (row as { id: number }).id > last);
        if (from >= 0) {
          last = (rows[rows.length - 1] as { id: number }).id;
          yield from === 0 ? rows : rows.slice(from);
        }
      } else if (head.failed) {
        throw head.failed.error;
      } else if (head.reading) {
        await head.reading;
      } else if (head.start >= total) {
        segments.shift(); // a half planned past the matches, before a short page showed where they end
      } else {
        pump(true);
        if (!head.reading) read(head); // the next segment in order is read even past the window
      }
    }
    // The last page was full, or empty while rows matched: read on after the last row yielded.
    if (more) yield* query.cursorPages({ ...execute, pageSize: cap, after: last });
  } finally {
    stopped = true;
  }
}

/**
 * @internal `sync({ ids })`: the rows with these ids, in id order, a page of ids at a time. The first
 * page goes alone and tells what a row of this selection weighs; up to `concurrency` pages, about
 * 64 MB, are then requested or waiting at once.
 */
export async function* pagesByIds<R>(
  query: Query<EndpointName, R>,
  runner: QueryRunner,
  ids: number | readonly number[],
  concurrency: number,
  /** Reads the rows with these ids. `proven`: a page of this query has been read. */
  read: (ids: readonly number[], proven: boolean) => Promise<R[]>,
): AsyncGenerator<R[], void, undefined> {
  const sorted = toIds(typeof ids === "number" ? [ids] : ids, "sync({ ids })").sort((a, b) => a - b);
  const pages: Promise<R[]>[] = [];
  let next = 0;
  let window: number | undefined;
  const readNext = () => {
    const some = sorted.slice(next, next + query.pageRows());
    next += some.length;
    const page = read(some, window !== undefined);
    page.catch(() => {}); // awaited in order below
    pages.push(page);
  };
  if (sorted.length > 0) readNext();
  while (pages.length > 0) {
    const rows = await (pages.shift() as Promise<R[]>);
    if (window === undefined) {
      const pageBytes = runner.pageSize?.(query.endpoint, query.state.fields).bytes ?? 0;
      window = Math.max(1, Math.min(concurrency, Math.floor(SYNC_BYTES_IN_FLIGHT / Math.max(pageBytes, 1))));
    }
    while (next < sorted.length && pages.length < window) readNext();
    if (rows.length > 0) yield rows;
  }
}
