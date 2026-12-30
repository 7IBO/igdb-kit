// What the docs run on their own (lib/console-errors.ts, JOBS). vercel.json gives this function the
// trigger of its schedules, which takes its address away: nobody else can call it online.
import { JOBS } from "@/lib/console-errors";

export async function POST({ headers }: Request) {
  const name = headers.get("ce-vssschedulename") ?? "";
  const due = headers.get("ce-type")?.startsWith("com.vercel.schedule.") && Object.hasOwn(JOBS, name);
  if (!due) return new Response(null, { status: 400 });
  await JOBS[name]?.();
  return new Response(null, { status: 204 });
}
