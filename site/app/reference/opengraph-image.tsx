import { card } from "@/lib/og";
import { INDEX } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = INDEX.title;
export default () =>
  card({
    title: INDEX.title,
    text: "The 91 endpoints by domain, each with its typed fields, its links and a query to run.",
    code: "npm i igdb-kit",
  });
