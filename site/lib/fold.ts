/** A text as a search reads it: no accents, no capitals. */
export const fold = (t: string) =>
  t
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();
