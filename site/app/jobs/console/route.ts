// What the docs run on their own (lib/console-errors.ts, JOBS). vercel.json gives this function the
// trigger of its schedules, which takes its address away: nobody else can call it online.
import { JOBS } from "@/lib/console-errors";

export async function POST({ headers }: Request) {
  const [type, name] = ["ce-type", "ce-vssschedulename"].map((h) => headers.get(h) ?? "") as [string, string];
  if (!type.startsWith("com.vercel.schedule.") || !Object.hasOwn(JOBS, name)) {
    // Online, the call can only be the scheduler's: the words of its headers have changed.
    console.error(`/jobs/console: no job for ${JSON.stringify([type, name])}`);
    return new Response(null, { status: 400 });
  }
  // The host shows as failed a run that answers 502: the console did not take what it was sent.
  return new Response(null, { status: (await JOBS[name]?.()) ? 204 : 502 });
}
