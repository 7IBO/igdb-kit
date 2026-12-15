import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// llms.txt is how an assistant reading node_modules/igdb-kit finds the guides: each one must be there,
// and each link must lead to a file the package ships.
const root = join(import.meta.dir, "../..");

describe("llms.txt", () => {
  const text = readFileSync(join(root, "llms.txt"), "utf8");
  const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, href = ""]) => href);

  test("lists every guide of docs/", () => {
    const guides = readdirSync(join(root, "docs")).filter((f) => f.endsWith(".md"));
    expect(guides.length).toBeGreaterThan(0);
    for (const guide of guides) expect(links).toContain(`docs/${guide}`);
  });

  test("links only to files the package ships", () => {
    const files: string[] = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).files;
    for (const href of links) {
      expect(readFileSync(join(root, href), "utf8").length).toBeGreaterThan(0);
      const shipped = ["README.md", ...files].some((f) => href === f || href.startsWith(`${f}/`));
      expect(shipped).toBe(true);
    }
  });
});
