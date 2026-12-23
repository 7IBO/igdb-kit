import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../../..");

test("GitHub shows the README that npm shows", () => {
  const npm = readFileSync(join(root, "packages/igdb-kit/README.md"), "utf8");
  // After a change of the package's: cp packages/igdb-kit/README.md README.md
  expect(readFileSync(join(root, "README.md"), "utf8") === npm).toBe(true);
});
