import { Fragment } from "react";
import { callHtml } from "@/lib/hanging";

/** Code in a row or a sentence, in the colours of the code panel. */
export const Ink = ({ code }: { code: string }) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by callHtml()
  <code className="ink" dangerouslySetInnerHTML={{ __html: callHtml(code) }} />
);

/**
 * The code a bubble gives, at its foot: where it comes from, as an import
 * names it, then the call. One look in every bubble: it was grey under an
 * image, white beside a date and set as prose in the form's help (23/12).
 */
export function Snippet({ of }: { of: [from: string, code: string][] }) {
  return (
    <span className="snip">
      {of.map(([from, code]) => (
        <Fragment key={from + code}>
          <span>{from}</span>
          <Ink code={code} />
        </Fragment>
      ))}
    </span>
  );
}
