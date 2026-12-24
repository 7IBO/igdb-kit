// The two pages the law asks of a public site: who publishes it, and what it does with a visitor's
// data. Written in texts/, in Markdown. A change to what leaves for another company, or to how long
// something is kept, changes its sentence there and the date of the version.
import { readFile } from "node:fs/promises";
import path from "node:path";

export type LegalPage = "legal" | "privacy";
export const legalText = (page: LegalPage) =>
  readFile(path.join(process.cwd(), "texts", `${page}.md`), "utf8");
