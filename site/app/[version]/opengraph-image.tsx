import { card } from "@/lib/og";
import { olderOf, olders } from "@/lib/older";

export { contentType, size } from "@/lib/og";
export const alt = "The docs of an earlier version of igdb-kit";
export const dynamicParams = false;
export const generateStaticParams = async () => (await olders()).map((v) => ({ version: v.base.slice(1) }));

/** One card for every page of the version: shared, a link to it says first which version it is for. */
export default async function Image({ params }: { params: Promise<{ version: string }> }) {
  const older = await olderOf((await params).version);
  return card({
    title: `igdb-kit ${older?.minor}`,
    text: "The docs of an earlier version, for a project that stays on it.",
    code: `npm install igdb-kit@${older?.minor}`,
  });
}
