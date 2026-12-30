import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Job = { uses?: string; "timeout-minutes"?: number; strategy?: { matrix: { ts?: string[] } } };

const root = join(import.meta.dir, "..");
const folder = ".github/workflows";
const read = (path: string) => readFileSync(join(root, path), "utf8");
const jobs = (file: string) =>
  Object.entries((Bun.YAML.parse(read(`${folder}/${file}`)) as { jobs: Record<string, Job> }).jobs);

// GitHub stops a job that hangs after six hours only.
test("every job of a workflow has a time limit", () => {
  const unlimited = readdirSync(join(root, folder)).flatMap((file) =>
    jobs(file)
      .filter(([, job]) => !job.uses && !job["timeout-minutes"])
      .map(([name]) => `${file}: ${name}`),
  );
  expect(unlimited).toEqual([]);
});

test("CI, the docs and the benchmark name the TypeScript that package.json installs", () => {
  const installed: string = JSON.parse(read("package.json")).devDependencies.typescript;
  const version = installed.split(".").slice(0, 2).join(".");
  const tested = jobs("ci.yml").flatMap(([, job]) => job.strategy?.matrix.ts ?? []);
  expect(tested.at(-1)).toBe(version);
  const named = `TypeScript ${tested.slice(0, -1).join(", ")} and ${version}`;
  const others = ["README.md", "packages/igdb-kit/docs/typescript.md"].filter(
    (f) => !read(f).includes(named),
  );
  expect(others).toEqual([]);
  expect(read("packages/igdb-kit/scripts/bench-types.ts").match(/"[\d.]+"(?=: join)/g)).toEqual(
    tested.map((v) => `"${v}"`),
  );
});
