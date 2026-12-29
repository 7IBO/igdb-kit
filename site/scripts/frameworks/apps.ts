// The apps of the page "Frameworks": which codes each one takes, of that page
// or of a guide of its own, what the framework's own starter puts around them,
// and how it runs. A command finds the programs that the app installed.
import { fileOf } from "../../lib/code-block.ts";
import { guideText } from "../../lib/guides.ts";
import { markOf } from "../compared/packages.ts";
import { dayOf } from "../compared/tables.ts";

export type App = {
  /** Its part of the page, or its line of the table alone. */
  title: string;
  /** The guide that holds all its files, when it has one of its own. */
  guide?: string;
  /** Where "The same file everywhere" goes. */
  kit: string;
  /** What is installed beside igdb-kit. The page says the version of the first, unless it is no framework. */
  packages: string[];
  unversioned?: true;
  /** The files that the page leaves to the starter. */
  starter: Record<string, string>;
  /** What its home shows once IGDB has answered, when the guide gives that page too. */
  home?: string;
  /** Where the starter links to two games, when the browser makes the next page by itself: to `NONE`, and to `LATE`. */
  links?: string;
  types: string;
  /** With the key in the file where the reader keeps it. */
  dev: string;
  /** The command, and the folder it writes for the host. */
  build?: [command: string, folder: string];
  /** As online, where the host gives the key and that file is not. */
  start: string;
  /** Its page is sent before IGDB has answered, with the status of a page that is found: it says itself what went wrong. */
  says?: { none: string; failed: string };
  /** What that page holds for a visitor who waits, when a server sends it. */
  waits?: string;
  /** What the headers of a page hold once it is kept whole, after its first visit. */
  keeps?: Record<string, string>;
  /** Where its pages are in development, when the browser makes them. */
  port?: number;
};

/** A slug that no game has, and one that is asked for once IGDB fails. */
export const NONE = "no-such-game-at-all";
export const LATE = "not-asked-yet";

const json = (what: unknown) => JSON.stringify(what, null, 2);
const TYPED = ["typescript@6", "@types/node@22"];
const REACT = ["react", "react-dom", "@types/react", "@types/react-dom"];
/** For what Node.js runs without a build: it takes the types off, and wants a file's whole name. */
const ON_NODE = {
  target: "esnext",
  module: "nodenext",
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
  erasableSyntaxOnly: true,
  types: ["node"],
};
const IN_BROWSER = {
  target: "es2023",
  lib: ["es2023", "dom", "dom.iterable"],
  module: "esnext",
  moduleResolution: "bundler",
  jsx: "react-jsx",
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  verbatimModuleSyntax: true,
  types: ["vite/client"],
};
/** What runs one file with Node.js. */
const SERVER = {
  kit: "igdb.ts",
  starter: { "tsconfig.json": json({ compilerOptions: ON_NODE }) },
  types: "tsc",
  dev: "node --env-file=.env index.ts",
  start: "node index.ts",
};

export const APPS: Record<string, App> = {
  nextjs: {
    title: "Next.js",
    guide: "nextjs",
    kit: "lib/igdb.ts",
    packages: ["next", ...REACT, ...TYPED],
    starter: {
      "app/layout.tsx": `export default ({ children }: { children: React.ReactNode }) => (
  <html lang="en"><body>{children}</body></html>
);`,
      // The home is the guide's own, and asks IGDB. No prefetch: it would have the late page made while IGDB answers.
      "app/links/page.tsx": `import Link from "next/link";
const To = ({ slug }: { slug: string }) => <Link href={"/games/" + slug} prefetch={false}>{slug}</Link>;
export default () => <p><To slug="${NONE}" /> <To slug="${LATE}" /></p>;`,
      "tsconfig.json": json({
        include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
        exclude: ["node_modules"],
        compilerOptions: { ...IN_BROWSER, types: ["node"], paths: { "@/*": ["./*"] } },
      }),
    },
    home: "li",
    links: "/links",
    types: "next typegen && tsc",
    dev: "next dev",
    // What it wrote in development stays on the reader's computer.
    build: ["rm -rf .next && next build", ".next"],
    start: "next start",
    says: { none: "This page could not be found.", failed: "This page couldn’t load" },
    waits: "Loading…",
    keeps: { "x-nextjs-cache": "HIT", "cache-control": "s-maxage=86400" },
  },
  nuxt: {
    title: "Nuxt",
    kit: "server/utils/igdb.ts",
    packages: ["nuxt", "vue", "vue-router", "vue-tsc", ...TYPED],
    starter: {
      "nuxt.config.ts": 'export default defineNuxtConfig({ compatibilityDate: "2026-12-01" });',
      "app/app.vue": "<template><NuxtPage /></template>",
      "app/pages/index.vue": `<template>
  <p><NuxtLink to="/games/${NONE}">none</NuxtLink> <NuxtLink to="/games/${LATE}">late</NuxtLink></p>
</template>`,
      "tsconfig.json": json({
        files: [],
        references: ["app", "server", "shared", "node"].map((of) => ({
          path: `./.nuxt/tsconfig.${of}.json`,
        })),
      }),
    },
    links: "/",
    types: "nuxt typecheck",
    dev: "nuxt dev",
    build: ["nuxt build", ".output"],
    start: "node .output/server/index.mjs",
  },
  sveltekit: {
    title: "SvelteKit",
    kit: "src/lib/server/igdb.ts",
    packages: [
      "@sveltejs/kit",
      "@sveltejs/adapter-node",
      "@sveltejs/vite-plugin-svelte",
      "svelte",
      "svelte-check",
      "vite",
      ...TYPED,
    ],
    starter: {
      "package.json": json({
        private: true,
        type: "module",
        imports: { "#lib": "./src/lib/index.js", "#lib/*": "./src/lib/*" },
      }),
      "vite.config.ts": `import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [sveltekit({ adapter: adapter() })] });`,
      "tsconfig.json": json({ extends: "$app/tsconfig", include: ["src", "vite.config.ts"] }),
      "src/app.html":
        '<!doctype html><html lang="en"><head>%sveltekit.head%</head><body>%sveltekit.body%</body></html>',
      "src/routes/+page.svelte": `<a href="/games/${NONE}">none</a> <a href="/games/${LATE}">late</a>`,
    },
    links: "/",
    types: "svelte-kit sync && svelte-check",
    dev: "vite dev --port 3000",
    build: ["vite build", "build"],
    start: "node build",
  },
  astro: {
    title: "Astro",
    kit: "src/lib/igdb.ts",
    packages: ["astro", "@astrojs/node", "@astrojs/check", ...TYPED],
    starter: {
      "tsconfig.json": json({
        extends: "astro/tsconfigs/strict",
        include: [".astro/types.d.ts", "**/*"],
        exclude: ["dist"],
      }),
    },
    types: "astro check",
    dev: "astro dev --port 3000",
    build: ["astro build", "dist"],
    start: "node dist/server/entry.mjs",
  },
  "react-router": {
    title: "React Router",
    kit: "app/igdb.server.ts",
    packages: [
      "react-router",
      "@react-router/dev",
      "@react-router/node",
      "@react-router/serve",
      "isbot",
      "vite",
      ...REACT,
      ...TYPED,
    ],
    starter: {
      "vite.config.ts": `import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [reactRouter()] });`,
      "app/root.tsx": `import { Links, Meta, Outlet, Scripts } from "react-router";
export const Layout = ({ children }: { children: React.ReactNode }) => (
  <html lang="en"><head><Meta /><Links /></head><body>{children}<Scripts /></body></html>
);
export default Outlet;`,
      "app/routes/home.tsx": `import { Link } from "react-router";
export default () => <p><Link to="/games/${NONE}">none</Link> <Link to="/games/${LATE}">late</Link></p>;`,
      "tsconfig.json": json({
        include: ["app", "vite.config.ts", ".react-router/types/**/*"],
        compilerOptions: {
          ...IN_BROWSER,
          types: ["node", "vite/client"],
          rootDirs: [".", "./.react-router/types"],
        },
      }),
    },
    links: "/",
    types: "react-router typegen && tsc",
    dev: "react-router dev --port 3000",
    build: ["react-router build", "build"],
    start: "react-router-serve build/server/index.js",
  },
  hono: { title: "Hono", packages: ["hono", "@hono/node-server", ...TYPED], ...SERVER },
  express: { title: "Express", packages: ["express", "@types/express", ...TYPED], ...SERVER },
  workers: {
    title: "Cloudflare Workers",
    kit: "src/igdb.ts",
    packages: ["wrangler", "hono", ...TYPED],
    unversioned: true,
    starter: {
      "wrangler.jsonc": json({
        name: "games",
        main: "src/index.ts",
        compatibility_date: "2026-12-01",
        secrets: { required: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"] },
      }),
      "tsconfig.json": json({
        include: ["src", "worker-configuration.d.ts"],
        compilerOptions: { ...IN_BROWSER, lib: ["es2023"], types: ["./worker-configuration.d.ts"] },
      }),
      // The server of `wrangler dev`, for the code or for what is built of it.
      // The Worker asks for IGDB through this process: to-relay.ts reaches it here.
      "serve.mjs": `import { Response } from "miniflare";
import { unstable_startWorker as startWorker } from "wrangler";
const secret = (value) => ({ type: "secret_text", value });
const { TWITCH_CLIENT_ID: id, TWITCH_CLIENT_SECRET: key } = process.env;
const [, , entrypoint] = process.argv;
await startWorker({
  config: "wrangler.jsonc",
  entrypoint,
  build: { bundle: entrypoint.endsWith(".ts") },
  bindings: id && { TWITCH_CLIENT_ID: secret(id), TWITCH_CLIENT_SECRET: secret(key) },
  dev: {
    server: { port: 3000 },
    watch: false,
    async outboundService({ url, method, headers, body }) {
      const kept = [...headers].filter(([name]) => /^(client-id|authorization|content-type)$/.test(name));
      const res = await fetch(url, { method, headers: kept, body, duplex: "half" });
      return new Response(res.body, { status: res.status });
    },
  },
});`,
    },
    types: "wrangler types && tsc",
    dev: "node serve.mjs src/index.ts",
    build: ["wrangler deploy --dry-run --outdir dist", "dist"],
    start: "node serve.mjs dist/index.js",
  },
  react: {
    title: "React with Vite",
    kit: "igdb.ts",
    packages: [
      "vite",
      "@vitejs/plugin-react",
      "@tanstack/react-query",
      "hono",
      "@hono/node-server",
      ...REACT,
      ...TYPED,
    ],
    starter: {
      "index.html":
        '<!doctype html><html lang="en"><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
      "tsconfig.json": json({ compilerOptions: IN_BROWSER, include: ["src"] }),
      "tsconfig.node.json": json({
        compilerOptions: ON_NODE,
        include: ["server.ts", "igdb.ts", "vite.config.ts"],
      }),
    },
    types: "tsc && tsc -p tsconfig.node.json",
    dev: "node --env-file=.env server.ts & vite",
    build: ["vite build", "dist"],
    start: "node server.ts",
    says: { none: "No game has this name.", failed: "The game could not be loaded." },
    port: 5173,
  },
};

/** The files of a text, by their path. */
function filesIn(text: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [, block = ""] of text.matchAll(/^```\w+\n([\s\S]*?)^```$/gm)) {
    const found = fileOf(block);
    if (!found) continue;
    if (found.file in files) throw new Error(`Two codes for ${found.file}`);
    files[found.file] = found.code;
  }
  return files;
}
/** The files of a part of the page. */
const partOf = (md: string, title: string) =>
  filesIn(md.split(/^## /m).find((text) => text.startsWith(`${title}\n`)) ?? "");
/** What the page gives to every framework: the names of the key in `.env`, and the file for IGDB. */
export function commonOf(md: string) {
  const { ".env": env = "", "igdb.ts": kit = "" } = partOf(md, "The same file everywhere");
  return { env, kit };
}

/** The guide that a reader of an app has open. */
export const textOf = ({ guide = "frameworks" }: App) => guideText(guide);
/** The files that this reader writes. A framework gives that for IGDB whole, or its first lines alone. */
export function filesOf(md: string, { title, kit, guide }: App): Record<string, string> {
  if (guide) return filesIn(md);
  const own = partOf(md, title);
  const common = commonOf(md);
  const asks = common.kit.indexOf("export async function");
  const start = own[kit] ? `${own[kit]}\n` : common.kit.slice(0, asks);
  const whole = start.includes("getGame(");
  return { ".env": common.env, ...own, [kit]: whole ? start : start + common.kit.slice(asks) };
}
/** A guide's `.env`, with a key in the place of its `…`. */
export const keyed = (env: string, id: string, secret: string) => env.replace("…", id).replace("…", secret);

/** What data/frameworks.json keeps of an app: the day it ran, on which versions, and what it was. */
export type Ran = { on: string; version: string; kit: string; mark: string };
/** What an app is made of, but for the versions: once it changes, the app is run again. */
export const markOfApp = (md: string, app: App) => markOf([app, filesOf(md, app)]);

/** The page with the version that each framework ran on, and the day of the oldest run. */
export function written(md: string, ran: Record<string, Ran>) {
  let page = md;
  const write = (what: RegExp, by: string) => {
    if (!what.test(page)) throw new Error(`The page has no ${what}`);
    page = page.replace(what, by);
  };
  const days = Object.values(ran).map(({ on }) => on);
  write(/ on \d+ \w+ \d{4}\./, ` on ${dayOf({ on: days.toSorted()[0] ?? "" })}.`);
  for (const [name, { version }] of Object.entries(ran)) {
    const { title, unversioned } = APPS[name] as App;
    if (unversioned) continue;
    const row = new RegExp(`^(\\| \\[${title}\\]\\([#\\w.-]+\\)) \\d+\\.\\d+ `, "m");
    write(row, `$1 ${version.split(".", 2).join(".")} `);
  }
  return page;
}
