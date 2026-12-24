import { card } from "@/lib/og";
import { TOPIC } from "@/lib/seo";
import { TOPICS, topicOf } from "@/lib/topics";

export { contentType, size } from "@/lib/og";
export const alt = "Functions of igdb-kit, the typed IGDB API client";
export const dynamicParams = false;
export function generateStaticParams() {
  return TOPICS.flatMap((g) => g.topics.map((t) => ({ topic: t.slug })));
}
export default async function Image({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const { title, description } = TOPIC[topic] as (typeof TOPIC)[string];
  // "Conditions: filter with any(), gte()" leaves the names alone: the card has its own title.
  return card({
    title: topicOf(topic)?.title ?? title,
    text: description,
    code: title.replace(/^[^:]+: /, "").replace(/^[^(]* (?=\w+\()/, ""),
  });
}
