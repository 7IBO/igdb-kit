// Where the site is served from. The preview is served as plain files, where
// a folder does not open its index.html by itself.
export const BASE = process.env.NEXT_PUBLIC_BASE ?? "";
export const IX = process.env.NEXT_PUBLIC_INDEX_HTML ? "index.html" : "";
