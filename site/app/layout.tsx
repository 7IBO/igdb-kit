import { IX } from "@/lib/base";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import { TopBar } from "@/components/client/shell";
import { BASE } from "@/components/sidebar";
import { guides } from "@/lib/md";
import { allEndpoints, KIT, rowName } from "@/lib/schema";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "igdb-kit docs", template: "%s · igdb-kit" },
  description: "A fully typed IGDB API client for Node.js and Bun: guides, every endpoint, and a query builder you can run.",
  robots: { index: false },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const g = await guides();
  const items = [
    { title: "Getting started", href: `${BASE}/${IX}`, kind: "Start" },
    ...g.map((x) => ({ title: x.title, href: `${BASE}/guides/${x.slug}/${IX}`, kind: "Guide" })),
    ...allEndpoints.map((e) => ({ title: `${e} · ${rowName(e)}`, href: `${BASE}/reference/${e}/${IX}`, kind: "Endpoint" })),
  ];
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <TopBar base={BASE} version={KIT.version} items={items} />
        {children}
      </body>
    </html>
  );
}
