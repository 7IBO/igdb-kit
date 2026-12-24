import { card } from "@/lib/og";
import { PRIVACY } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = PRIVACY.title;
export default () =>
  card({
    title: PRIVACY.title,
    text: "What the docs of igdb-kit do with your data.",
    code: "npm i igdb-kit",
  });
