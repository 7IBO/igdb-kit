import { card } from "@/lib/og";
import { ENUMS } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = ENUMS.title;
export default () =>
  card({
    title: "Enums and their ids",
    text: "The 34 lists of fixed values of the IGDB API, and the typed enum igdb-kit has for each.",
    code: "Platform.PlayStation5 // 167",
  });
