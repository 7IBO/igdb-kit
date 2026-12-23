import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import { TopBar } from "@/components/client/shell";
import { BASE, HOME, IX } from "@/lib/base";
import { functions, guides } from "@/lib/md";
import { allEndpoints, KIT, title } from "@/lib/schema";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "igdb-kit docs", template: "%s · igdb-kit" },
  description:
    "A fully typed IGDB API client for Node.js and Bun: guides, every endpoint, and a query builder you can run.",
  robots: { index: false },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const g = await guides();
  const fns = await functions();
  const gt = new Map(g.map((x) => [x.slug, x.title]));
  const items = [
    { title: "Getting started", href: HOME, kind: "Start" },
    ...g.map((x) => ({ title: x.title, name: x.slug, href: `${BASE}/guides/${x.slug}${IX}`, kind: "Guide" })),
    ...g.flatMap((x) =>
      x.heads.map((h) => ({
        title: h.title,
        href: `${BASE}/guides/${x.slug}${IX}#${h.id}`,
        kind: "Section",
        in: x.title,
      })),
    ),
    ...[...fns].map(([fn, slug]) => ({
      title: `${fn}()`,
      name: fn,
      href: `${BASE}/guides/${slug}${IX}#fn-${fn}`,
      kind: "Function",
      in: gt.get(slug),
    })),
    ...allEndpoints.map((e) => ({
      title: title(e),
      name: e,
      href: `${BASE}/reference/${e}${IX}`,
      kind: "Endpoint",
    })),
  ];
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <TopBar version={KIT.version} items={items} />
        {children}
      </body>
    </html>
  );
}
