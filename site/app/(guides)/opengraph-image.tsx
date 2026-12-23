import { card } from "@/lib/og";
import { HOME } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = HOME.title;
export default () =>
  card({
    title: "Typed IGDB API client",
    text: "Exact result types, typed filters, batching and rate limit handled, for Node.js and Bun.",
    code: "npm i igdb-kit",
  });
