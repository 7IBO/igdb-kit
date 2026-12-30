// Whether npm serves a version. `npm publish` ends one to five minutes before the registry serves what it
// was given. A version whose publication failed is in the changelog all the same, and npm has it only
// once a later run publishes it.

/** How long to ask again for a version that was just published: release.yml gives the job ten minutes. */
export const JUST_PUBLISHED_MS = 8 * 60_000;
const EVERY_MS = 15_000;

/**
 * What npm answers about `name@version`: 200 is a yes, 404 a no, and anything else is neither. It is asked
 * again until it says yes, or until `patienceMs` is over.
 */
export async function askNpm(spec: string, patienceMs = 0): Promise<number | string> {
  const at = spec.lastIndexOf("@");
  const url = `https://registry.npmjs.org/${spec.slice(0, at)}/${spec.slice(at + 1)}`;
  const end = performance.now() + patienceMs;
  for (;;) {
    const answer = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).then(
      ({ status }) => status,
      (error: Error) => error.message,
    );
    const left = end - performance.now();
    if (answer === 200 || left <= 0) return answer;
    await Bun.sleep(Math.min(EVERY_MS, left));
  }
}
