import { Fragment } from "react";
import { callHtml } from "@/lib/hanging";
import type { InkLang } from "@/lib/ink";

/** Code in a row or a sentence, in the colours of the code panel. */
export const Ink = ({ code, lang = "ts" }: { code: string; lang?: InkLang }) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by callHtml()
  <code className="ink" dangerouslySetInnerHTML={{ __html: callHtml(code, lang) }} />
);

/**
 * The code a bubble gives, at its foot: where it comes from, as an import
 * names it, then the call. One look in every bubble.
 */
export function Snippet({ of }: { of: [from: string, code: string][] }) {
  return (
    <span className="snip">
      {of.map(([from, code]) => (
        <Fragment key={from + code}>
          <span>{from}</span>
          <Ink code={code} lang={from === "Apicalypse" ? "apicalypse" : "ts"} />
        </Fragment>
      ))}
    </span>
  );
}
