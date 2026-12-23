import type { Metadata } from "next";
import { TopBar } from "@/components/client/shell";
import { guides } from "@/lib/md";
import { allEndpoints, KIT, title } from "@/lib/schema";
import { HOME } from "@/lib/seo";
import { NAME, OPEN, SITE } from "@/lib/site";
import { mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: HOME.title, template: `%s · ${NAME}` },
  description: HOME.description,
  robots: { index: OPEN, follow: OPEN },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const g = await guides();
  const items = [
    { title: "Getting started", href: "/", kind: "Start" },
    ...g.map((x) => ({ title: x.title, name: x.slug, href: `/guides/${x.slug}`, kind: "Guide" })),
    ...g.flatMap((x) =>
      x.heads.map((h) => ({
        title: h.title,
        href: `/guides/${x.slug}#${h.id}`,
        kind: "Section",
        in: x.title,
      })),
    ),
    { title: "All functions", name: "functions helpers methods", href: "/functions", kind: "Start" },
    { title: "Enums", name: "constants", href: "/reference/enums", kind: "Endpoint" },
    ...allEndpoints.map((e) => ({
      title: title(e),
      name: e,
      href: `/reference/${e}`,
      kind: "Endpoint",
    })),
  ];
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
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
