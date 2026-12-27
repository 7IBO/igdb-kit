import type { Metadata } from "next";
import { ReadingProvider } from "@/components/client/reading";
import { TopBar } from "@/components/client/shell";
import { holdClicks } from "@/lib/early-clicks";
import { versions } from "@/lib/older";
import { reveal } from "@/lib/part";
import { pages } from "@/lib/search-index";
import { HOME } from "@/lib/seo";
import { showLine } from "@/lib/show-line";
import { NAME, OPEN, SITE } from "@/lib/site";
import { markWays, openWay, WAY } from "@/lib/way";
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
    // The code the reader chose is said on it before React comes.
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own functions, as text
          dangerouslySetInnerHTML={{ __html: `(${openWay})("${WAY}");(${holdClicks})()` }}
        />
        <a className="skip" href="#main">
          Skip to content
        </a>
        <ReadingProvider all={await versions()}>
          <TopBar items={await pages()} />
          {children}
        </ReadingProvider>
        {/* Before the first paint: the menu opens on the line of the page, each example on the code
            chosen, and a function folded in its page when the address names it. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own functions, as text
          dangerouslySetInnerHTML={{
            __html: `(${showLine})(document.querySelector(".side"));(${markWays})();(${reveal})(location.hash.slice(1))`,
          }}
        />
      </body>
    </html>
  );
}
