import { defineConfig } from "tsdown";

const entry = {
  index: "src/index.ts",
  browser: "src/browser.ts",
  // Imported by nobody, so that `dist/index.js` stays a list of names. Turbopack drops what a page does
  // not use file by file: with code beside the names, `imageUrl()` alone would weigh 8 KB more.
  exports: "src/exports.ts",
  redis: "src/redis/index.ts",
  webhooks: "src/webhooks/index.ts",
  proxy: "src/proxy/index.ts",
  game: "src/game/index.ts",
  i18n: "src/i18n/index.ts",
  schema: "src/schema/index.ts",
  mcp: "src/mcp/index.ts",
  "i18n/fr": "src/i18n/fr.ts",
  "i18n/de": "src/i18n/de.ts",
  "i18n/es": "src/i18n/es.ts",
  "i18n/pt-BR": "src/i18n/pt-BR.ts",
  "i18n/pl": "src/i18n/pl.ts",
  "i18n/ru": "src/i18n/ru.ts",
  "i18n/ja": "src/i18n/ja.ts",
  "i18n/zh-CN": "src/i18n/zh-CN.ts",
};

export default defineConfig({
  format: {
    // The `igdb-kit` command (`npx igdb-kit mcp`), for Node alone, on the library's own files.
    esm: { entry: { ...entry, cli: "src/mcp/cli.ts" }, deps: { neverBundle: [/^node:/] } },
    cjs: { entry },
  },
  dts: true,
  platform: "neutral",
  target: "es2022",
  clean: true,
});
