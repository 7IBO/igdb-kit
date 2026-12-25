// The apps of the page "Frameworks": which of its codes each one takes, what
// the framework's own starter puts around them, and how it runs. A command
// finds the programs that the app installed.
import { fileOf } from "../../lib/code-block.ts";
import { markOf } from "../compared/packages.ts";
import { dayOf } from "../compared/tables.ts";

export type App = {
  /** Its part of the page. */
  title: string;
  /** Where "The same file everywhere" goes. */
  kit: string;
  /** How that file names its client, where it makes one for each request. */
  client?: string;
  /** What is installed beside igdb-kit. The page says the version of the first. */
  packages: string[];
  /** The files that the page leaves to the starter. */
  starter: Record<string, string>;
  types: string;
  /** With the key in `.env`. */
  dev: string;
  /** The command, and the folder it writes for the host. */
  build?: [command: string, folder: string];
  /** As online, where the host gives the key and there is no `.env`. */
  start: string;
  /** Its pages are made in the browser, at this port in development: the server knows none of them. */
  inBrowser?: { port: number; none: string };
};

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
  nuxt: {
    title: "Nuxt",
    kit: "server/utils/igdb.ts",
    packages: ["nuxt", "vue", "vue-router", "vue-tsc", ...TYPED],
    starter: {
      "nuxt.config.ts": 'export default defineNuxtConfig({ compatibilityDate: "2026-12-01" });',
      "app/app.vue": "<template><NuxtPage /></template>",
      "tsconfig.json": json({
        files: [],
        references: ["app", "server", "shared", "node"].map((of) => ({
          path: `./.nuxt/tsconfig.${of}.json`,
        })),
      }),
    },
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
    },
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
      "tsconfig.json": json({
        include: ["app", "vite.config.ts", ".react-router/types/**/*"],
        compilerOptions: {
          ...IN_BROWSER,
          types: ["node", "vite/client"],
          rootDirs: [".", "./.react-router/types"],
        },
      }),
    },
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
    client: "igdb()",
    packages: ["wrangler", "hono", ...TYPED],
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
      // The server of `wrangler dev`, whose Worker asks for IGDB through this
      // process: to-relay.ts reaches it here.
      "serve.mjs": `import { Response } from "miniflare";
import { unstable_startWorker as startWorker } from "wrangler";
const secret = (value) => ({ type: "secret_text", value });
const { TWITCH_CLIENT_ID: id, TWITCH_CLIENT_SECRET: key } = process.env;
await startWorker({
  config: "wrangler.jsonc",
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
    dev: "node serve.mjs",
    build: ["wrangler deploy --dry-run --outdir dist", "dist"],
    start: "node serve.mjs",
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
      "src/main.tsx": `import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { Game } from "./game";
const slug = new URLSearchParams(location.search).get("slug") ?? "";
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}><Game slug={slug} /></QueryClientProvider>,
);`,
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
    inBrowser: { port: 5173, none: "No game has this name." },
  },
};

/** The files of a part of the page, by their path. */
function partOf(md: string, title: string): Record<string, string> {
  const part = md.split(/^## /m).find((text) => text.startsWith(`${title}\n`)) ?? "";
  const files = [...part.matchAll(/^```\w+\n([\s\S]*?)^```$/gm)].flatMap(
    ([, text = ""]) => fileOf(text) ?? [],
  );
  return Object.fromEntries(files.map(({ file, code }) => [file, code]));
}
/** The file for IGDB, as the page gives it to every framework. */
export const commonOf = (md: string) => partOf(md, "The same file everywhere")["igdb.ts"] ?? "";

/** The files that a reader of the page writes: the file for IGDB takes the first lines that its framework gives. */
export function filesOf(md: string, { title, kit, client = "igdb" }: App): Record<string, string> {
  const own = partOf(md, title);
  const common = commonOf(md);
  const asks = common.indexOf("export async function");
  const top = own[kit] ? `${own[kit]}\n` : common.slice(0, asks);
  return { ...own, [kit]: top + common.slice(asks).replace("await igdb.", `await ${client}.`) };
}

/** What data/frameworks.json keeps of an app: the day it ran, on which versions, and what it was. */
export type Ran = { on: string; version: string; kit: string; mark: string };
/** What an app is made of, but for the versions: once it changes, the app is run again. */
export const markOfApp = (md: string, app: App) => markOf([app, filesOf(md, app)]);

/** The page with the version that each framework ran on, and the day of the oldest run. */
export function written(md: string, ran: Record<string, Ran>) {
  const days = Object.values(ran).map(({ on }) => on);
  let page = md.replace(/ on \d+ \w+ \d{4}\./, ` on ${dayOf({ on: days.toSorted()[0] ?? "" })}.`);
  for (const [name, { version }] of Object.entries(ran)) {
    const line = new RegExp(`^(\\| \\[${APPS[name]?.title}\\]\\(#[\\w-]+\\)) \\d+\\.\\d+ `, "m");
    page = page.replace(line, `$1 ${version.split(".", 2).join(".")} `);
  }
  return page;
}
