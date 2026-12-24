import { card } from "@/lib/og";
import { FUNCTIONS } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = FUNCTIONS.title;
export default () =>
  card({
    title: FUNCTIONS.title,
    text: "Options, results and an example for each, from the comments of its code.",
    code: "releaseDate(game, { locale })",
  });
