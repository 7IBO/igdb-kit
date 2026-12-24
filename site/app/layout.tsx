import type { Metadata } from "next";
import { TopBar } from "@/components/client/shell";
import { holdClicks } from "@/lib/early-clicks";
import { KIT } from "@/lib/schema";
import { pages } from "@/lib/search-index";
import { HOME } from "@/lib/seo";
import { showLine } from "@/lib/show-line";
import { NAME, OPEN, SITE } from "@/lib/site";
import { mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: HOME.title, template: `%s · ${NAME}` },
  description: HOME.description,
  // Open, there is nothing to say, and Next.js itself refuses the page of a wrong address.
  ...(OPEN ? {} : { robots: { index: false, follow: false } }),
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own function, as text
          dangerouslySetInnerHTML={{ __html: `(${holdClicks})()` }}
        />
        <a className="skip" href="#main">
          Skip to content
        </a>
        <TopBar version={KIT.version} items={await pages()} />
        {children}
        {/* Before the first paint: the menu opens on the line of the page, with no jump once React runs. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own function, as text
          dangerouslySetInnerHTML={{ __html: `(${showLine})(document.querySelector(".side"))` }}
        />
      </body>
    </html>
  );
}
