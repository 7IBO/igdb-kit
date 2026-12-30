// Whether npm serves a version. `npm publish` ends before the registry gives the version away: that took
// up to three minutes. A version whose publication failed, or was cut, is in the changelog all the same,
// and npm does not have it until its run is started again.

/** How long to ask again for a version that was just published. */
export const JUST_PUBLISHED_MS = 5 * 60_000;
const EVERY_MS = 15_000;

/**
 * Whether npm serves `name@version`, asked again for this long while it does not. Throws when the last
 * answer says neither yes nor no.
 */
export async function onNpm(spec: string, patienceMs = 0): Promise<boolean> {
  const at = spec.lastIndexOf("@");
  const url = `https://registry.npmjs.org/${spec.slice(0, at)}/${spec.slice(at + 1)}`;
  const start = Date.now();
  for (;;) {
    const answer = await fetch(url, { signal: AbortSignal.timeout(10_000) }).then(
      ({ status }) => status,
      (error: Error) => error.message,
    );
    if (answer === 200) return true;
    const left = start + patienceMs - Date.now();
    if (left <= 0) {
      if (answer === 404) return false;
      throw new Error(`npm did not say whether it has ${spec}: ${answer}`);
    }
    await Bun.sleep(Math.min(EVERY_MS, left));
  }
}
