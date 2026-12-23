/**
 * The pieces of a name written as one word, so that a narrow column breaks it
 * where a reader would: after an underscore, a slash, the bracket of a call or
 * a comma, before a dot, and between the words of a camelCase name. Without these the
 * browser cut release_dates or 121 anywhere (23/12). A letter alone, the g of
 * g.collections, keeps its field: it stayed behind at the end of a line.
 */
export const breaks = (name: string) =>
  name.split(/(?<=[_/,]|\w\()(?=[^_/(,)])|(?<=\w\w)(?=\.\w)|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
