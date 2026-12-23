import { card } from "@/lib/og";
import { CHANGELOG } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = CHANGELOG.title;
export default () =>
  card({
    title: CHANGELOG.title,
    text: "What each version of igdb-kit adds, fixes or renames.",
    code: "npm i igdb-kit",
  });
