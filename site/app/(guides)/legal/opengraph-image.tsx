import { card } from "@/lib/og";
import { LEGAL } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = LEGAL.title;
export default () =>
  card({
    title: LEGAL.title,
    text: "Who publishes the docs of igdb-kit, and what may be reused.",
    code: "npm i igdb-kit",
  });
