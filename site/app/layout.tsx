import type { Metadata } from "next";
import { TopBar } from "@/components/client/shell";
import { KIT } from "@/lib/schema";
import { pages } from "@/lib/search-index";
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
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <TopBar version={KIT.version} items={await pages()} />
        {children}
      </body>
    </html>
  );
}
