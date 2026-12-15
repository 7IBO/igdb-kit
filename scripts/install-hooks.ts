// Run by `bun install` (the "prepare" script): points git at .githooks/, so
// that each commit message is checked before it is written. Not in CI: the
// release and schema workflows commit "Version packages" and "Update IGDB
// schema", which the hook would refuse; CI checks pull request titles itself.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!process.env.CI && existsSync(".git") && existsSync(".githooks"))
  spawnSync("git", ["config", "core.hooksPath", ".githooks"], {
    stdio: "ignore",
  });
