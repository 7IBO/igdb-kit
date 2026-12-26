import { NetworkError } from "../core/errors";
import { orAborted, sleep } from "../core/util";

/** @internal How a call waits for the code of its method. */
export interface Wait {
  signal: AbortSignal | undefined;
  timeoutMs: number;
  /** The queries of the same moment then wait a little for `work`, to share its requests. */
  hold<T>(work: Promise<T>): Promise<T>;
}

/** Between two tries: time for the network to come back, yet a file that is gone is soon known. */
const PAUSES_MS = [500, 1_000, 2_000];

/** @internal A file of `Parts` that a page downloads at the first call of one of its methods. */
export class PartFile<T> {
  /** Its code once it came, for all the clients of the page. */
  here: T | undefined;
  private coming: Promise<T> | undefined;

  constructor(private readonly ask: () => Promise<T>) {}

  /** Several calls share one download, which goes on for the others when one of them gives up. */
  async load({ signal, timeoutMs, hold }: Wait): Promise<T> {
    signal?.throwIfAborted();
    this.coming ??= this.download().finally(() => {
      this.coming = undefined;
    });
    const limit = AbortSignal.timeout(timeoutMs);
    try {
      // Held no longer than this call: a file that never comes would slow every later query down.
      return await hold(orAborted(this.coming, signal ? AbortSignal.any([signal, limit]) : limit));
    } catch (cause) {
      signal?.throwIfAborted();
      throw new NetworkError(
        "igdb-kit/browser could not download the code of this method. The network failed, or the site changed " +
          "since the page was opened: reload the page. In a service worker, import createIGDB() from igdb-kit",
        { cause },
      );
    }
  }

  private async download(): Promise<T> {
    for (let tried = 0; ; tried++) {
      try {
        const code = await this.ask();
        // Vite gives `undefined` when the page handles its `vite:preloadError`.
        if (!code) throw new Error("The download gave no code");
        this.here = code;
        return code;
      } catch (error) {
        const pause = PAUSES_MS[tried];
        if (pause === undefined) throw error;
        await sleep(pause);
      }
    }
  }
}
