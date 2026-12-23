import { TOPICS, topicOf } from "@/lib/functions";
import { card } from "@/lib/og";
import { TOPIC } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = "Functions of igdb-kit, the typed IGDB API client";
export const dynamicParams = false;
export function generateStaticParams() {
  return TOPICS.flatMap((g) => g.topics.map((t) => ({ topic: t.slug })));
}
export default async function Image({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const { title, description } = TOPIC[topic] as (typeof TOPIC)[string];
  // "IGDB filters: any(), gte()" leaves the names alone: the title already says what they are.
  return card({
    title: topicOf(topic)?.title ?? title,
    text: description,
    code: title.replace(/^[^:(]+: /, ""),
  });
}
