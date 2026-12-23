import { card } from "@/lib/og";
import { GUIDES } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = GUIDES.title;
export default () =>
  card({
    title: GUIDES.title,
    text: "Search games, link stores, show release dates, rank by popularity, keep a local copy.",
    code: "npm i igdb-kit",
  });
