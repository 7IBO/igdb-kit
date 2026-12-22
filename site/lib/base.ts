// Where the site is served from. The preview is served as plain files, where
// a folder does not open its index.html by itself; the real site has no
// trailing slash, so a link never costs a redirect.
export const BASE = process.env.NEXT_PUBLIC_BASE ?? "";
export const IX = process.env.NEXT_PUBLIC_INDEX_HTML ? "/index.html" : "";
export const HOME = `${BASE}/${process.env.NEXT_PUBLIC_INDEX_HTML ? "index.html" : ""}`;
