import { describe, expect, test } from "bun:test";
import { and, or, QueryError } from "../../src";
import { mockFetch, testClient } from "./helpers";

// What a wrong call says before anything is sent, in JavaScript too: IGDB answers most of these with
// every row, with none, or with an error that names no field.

// biome-ignore lint/suspicious/noExplicitAny: these are the calls that the types refuse.
type Any = any;
const mock = mockFetch(() => Response.json([]));
const igdb = testClient(mock.fetch) as Any;
/** The query's text, or its error. */
const said = (build: () => { toApicalypse(): string }): string => {
  try {
    return build().toApicalypse();
  } catch (error) {
    expect(error).toBeInstanceOf(QueryError);
    return (error as QueryError).message;
  }
};
const where = (filter: unknown, endpoint = "games") => said(() => igdb[endpoint].where(filter));

describe("the id of a relation", () => {
  test("is the relation itself, which IGDB filters: it ignores genres.id and gives every game", () => {
    expect(where((g: Any) => g.cover.id.eq(95080))).toBe("where cover = 95080;");
    expect(where((g: Any) => g.cover.id.ne(95080))).toBe("where cover != 95080;");
    expect(where((g: Any) => g.cover.id.in(1, 2))).toBe("where cover = (1,2);");
    expect(where((g: Any) => g.parent_game.id.isNull())).toBe("where parent_game = null;");
    expect(where((g: Any) => g.involved_companies.company.id.eq(70))).toBe(
      "where involved_companies.company = 70;",
    );
    expect(where((d: Any) => d.game.id.eq(1942), "release_dates")).toBe("where game = 1942;");
    expect(where((g: Any) => g.id.eq(1942))).toBe("where id = 1942;");
  });

  test("on a relation to several rows, is the one of any of them", () => {
    expect(where((g: Any) => g.genres.id.eq(5))).toBe("where genres = (5);");
    expect(where((g: Any) => g.genres.id.in(5, 31))).toBe("where genres = (5,31);");
    expect(where((g: Any) => g.genres.id.all(5, 31))).toBe("where genres = [5,31];");
    expect(where((g: Any) => g.genres.id.notNull())).toBe("where genres != null;");
    // "Is not" would be "has another genre" for some and "has not this one" for others.
    for (const op of ["ne", "notIn"])
      expect(where((g: Any) => g.genres.id[op](5))).toBe(
        `genres holds several values: use genres.any(), all(), none() or exactly() rather than ${op}()`,
      );
  });
});

describe("a field that holds several values", () => {
  test("has no operator of one value: IGDB reads genres = 5 as this genre and no other", () => {
    for (const op of ["eq", "ne", "gt", "gte", "lt", "lte", "between"])
      expect(where((g: Any) => g.genres[op](5, 9))).toBe(
        `genres holds several values: use genres.any(), all(), none() or exactly() rather than ${op}()`,
      );
    expect(where((g: Any) => g.tags.eq(1))).toMatch(/^tags holds several values/);
    expect(where((c: Any) => c.akas.eq("Link"), "characters")).toMatch(/^akas holds several values/);
    expect(where((d: Any) => d.game.genres.eq(5), "release_dates")).toBe(
      "game.genres holds several values: use game.genres.any(), all(), none() or exactly() rather than eq()",
    );
  });

  test("keeps the others, and so does a relation to one row behind it", () => {
    expect(where((g: Any) => g.genres.in(5))).toBe("where genres = (5);");
    expect(where((g: Any) => g.genres.notIn(5))).toBe("where genres != (5);");
    expect(where((g: Any) => g.genres.isNull())).toBe("where genres = null;");
    expect(where((c: Any) => c.akas.contains("Link"), "characters")).toBe('where akas ~ *"Link"*;');
    expect(where((g: Any) => g.involved_companies.company.ne(70))).toBe(
      "where involved_companies.company != 70;",
    );
    expect(where((g: Any) => g.genres.slug.eq("shooter"))).toBe('where genres.slug = "shooter";');
  });
});

describe("a wrong value", () => {
  test("is named with its field", () => {
    const cases: [(g: Any) => unknown, string][] = [
      [(g) => g.rating.gte(undefined), "rating is compared with undefined: pass a value"],
      [(g) => g.name.eq(undefined), "name is compared with undefined: pass a value"],
      [(g) => g.cover.eq(undefined), "cover is compared with undefined: pass a value"],
      [(g) => g.checksum.eq(undefined), "checksum is compared with undefined: pass a value"],
      [(g) => g.rating.gte(Number.NaN), "Invalid number for rating: NaN"],
      [(g) => g.rating.gte("90"), 'rating.gte() takes a number, got the text "90"'],
      [(g) => g.rating.between(80, "90"), 'rating.between() takes a number, got the text "90"'],
      [(g) => g.rating.gte(null), "rating.gte() takes a number, got null"],
      [
        (g) => g.first_release_date.lt(null),
        'Invalid first_release_date: null. Pass a Date, a "YYYY-MM-DD" string or Unix seconds',
      ],
      [(g) => g.name.contains(5), "name.contains() takes a text, got 5"],
      [(g) => g.name.startsWith(undefined), "name.startsWith() takes a text, got undefined"],
      [(g) => g.name.eq({ text: 1 }), "name takes a plain value, got an object"],
      [(g) => g.rating.gte(() => 90), "rating takes a plain value, got a function"],
      [
        (g) => g.first_release_date.gte(() => 1),
        'Invalid first_release_date: a function. Pass a Date, a "YYYY-MM-DD" string or Unix seconds',
      ],
      [(g) => g.platforms.any("PS5"), 'platforms takes ids, got the text "PS5": use platforms.named("PS5")'],
      [(g) => g.platforms.any(6, "167"), 'platforms takes ids, got the text "167": pass a number'],
      // A release date has no name to look up.
      [(g) => g.release_dates.any("2024"), 'release_dates takes ids, got the text "2024": pass a number'],
      [(g) => g.release_dates.any("Q4"), 'release_dates takes ids, got the text "Q4": pass a number'],
      [(g) => g.platforms.any({ id: 167 }), "platforms takes ids, got an object: pass its id"],
      [(g) => g.platforms.any({ slug: "ps5" }), "platforms takes ids, got an object"],
      [(g) => g.platforms.any(), "platforms.any(): pass at least one value"],
      [(g) => g.rating_count.notIn([]), "rating_count.notIn(): pass at least one value"],
      [(g) => g.genres.named(), "genres.named(): pass at least one name"],
      [(g) => g.genres.named(" "), 'genres.named() takes names, got the text " "'],
      [(g) => g.genres.named(5), "genres.named() takes names, got 5"],
      [(g) => g.developedBy(), "developedBy(): pass at least one company"],
      [(g) => g.developedBy(undefined), "developedBy() takes company ids or names, got undefined"],
      [(g) => g.publishedBy("Sega", ""), 'publishedBy() takes company ids or names, got the text ""'],
      [(g) => g.publishedBy({ id: 70 }), "publishedBy() takes company ids or names, got an object"],
      [(g) => g.publishedBy(70, "Sega"), "publishedBy(): pass company ids or company names, not both"],
      [(g) => g.supportsLanguage(undefined), "supportsLanguage(): pass at least one language"],
      [(g) => g.playableTogether({ platforms: [] }), "Pass at least one value for the platform"],
    ];
    for (const [filter, message] of cases) expect(where(filter)).toBe(message);
  });

  test("is stopped by every operator, whatever the field", () => {
    const ordered = ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "notIn"];
    const several = ["any", "all", "none", "exactly"];
    const cases: [field: string, ops: string[], endpoint?: string][] = [
      ["rating", ordered],
      ["rating_count", ordered],
      ["first_release_date", ordered],
      ["name", ["eq", "ne", "in", "notIn", "startsWith", "endsWith", "contains"]],
      ["checksum", ["eq", "ne", "in", "notIn"]],
      ["cover", ["eq", "ne", "in", "notIn"]],
      ["genres", several],
      ["akas", several, "characters"],
    ];
    for (const [field, ops, endpoint] of cases)
      for (const op of ops)
        expect(`${op}: ${where((e: Any) => e[field][op](undefined), endpoint)}`).toMatch(
          /^\w+: (?!where).*\bundefined\b/,
        );
  });

  test("null is an empty field, and a list is its values", () => {
    expect(where((g: Any) => g.version_parent.eq(null))).toBe("where version_parent = null;");
    expect(where((g: Any) => g.platforms.any([167, 6]))).toBe("where platforms = (167,6);");
    expect(where((g: Any) => g.rating_count.in([1, 2]))).toBe("where rating_count = (1,2);");
    expect(where((g: Any) => g.developedBy([70, 908]))).toBe(
      "where involved_companies.company = (70,908) & involved_companies.developer = true;",
    );
    expect(where((g: Any) => g.publishedBy(" Sega "))).toContain('company.name ~ "Sega" &');
    expect(where((g: Any) => g.genres.named(["RPG", " Shooter "]))).toBe(
      'where (genres.name ~ "RPG" | genres.name ~ "Shooter");',
    );
    expect(where((g: Any) => or([g.rating.gt(80), g.rating.isNull()] as Any))).toBe(
      "where rating > 80 | rating = null;",
    );
  });
});

describe("what is not a condition", () => {
  const nothing =
    'The function given to where() returned nothing: write "return" before the condition, or leave the braces out';
  const compared = "compare with a filter, g.rating.gt(80) for g.rating > 80";
  const ends = "not a condition: end with a filter, such as g.rating.gte(80)";

  test("a function of where() that gives none", () => {
    expect(
      where((g: Any) => {
        g.rating.gt(80);
      }),
    ).toBe(nothing);
    expect(where(() => true)).toBe(`The function given to where() returned true: ${compared}`);
    expect(where((g: Any) => g.rating)).toBe(`The function given to where() returned an object, ${ends}`);
    expect(where((g: Any) => g.genres)).toBe(`The function given to where() returned an object, ${ends}`);
    expect(where(() => null)).toBe(`The function given to where() returned null, ${ends}`);
    expect(where(() => "rating > 80")).toBe(
      `The function given to where() returned the text "rating > 80", ${ends}`,
    );
  });

  test("an argument of and() or or()", () => {
    const wrong = "not a condition such as g.rating.gte(80)";
    expect(where((g: Any) => and(g.rating.gt(80), undefined as Any))).toBe(
      `and(): argument 2 is undefined, ${wrong}`,
    );
    expect(where((g: Any) => or(false as Any, g.rating.gt(80)))).toBe(`or(): argument 1 is false, ${wrong}`);
    expect(where((g: Any) => and(g.rating, g.rating.gt(80)))).toBe(
      `and(): argument 1 is an object, ${wrong}`,
    );
    expect(where(() => or())).toBe("and()/or() need at least one condition");
  });

  test("where() itself: a blank text adds nothing", () => {
    expect(where(undefined)).toBe("where() takes a function or a text, got undefined");
    expect(where({ rating: 80 })).toBe("where() takes a function or a text, got an object");
    expect(where("  ")).toBe("");
    expect(said(() => igdb.games.where("rating > 80").where("").where("name != null"))).toBe(
      "where (rating > 80) & (name != null);",
    );
  });
});

describe("the other methods", () => {
  test("a field that does not exist is said with the one to write", () => {
    const naem = 'Unknown field "naem" on Game. Did you mean "name"?';
    expect(said(() => igdb.games.select("id", "naem"))).toBe(naem);
    expect(said(() => igdb.games.select("*").exclude("naem"))).toBe(naem);
    expect(said(() => igdb.games.sort("naem"))).toBe(naem);
    expect(where((g: Any) => g.naem.eq("x"))).toBe(naem);
    const imageid =
      'Unknown field "cover.imageid": Cover has no field "imageid". Did you mean "cover.image_id"?';
    expect(said(() => igdb.games.select("cover.imageid"))).toBe(imageid);
    expect(where((g: Any) => g.cover.imageid.notNull())).toBe(imageid);
    expect(said(() => igdb.games.select("covr.image_id"))).toBe(
      'Unknown field "covr" on Game. Did you mean "cover"?',
    );
    // Names that every JavaScript object answers to.
    for (const field of ["constructor", "toString", "__proto__"]) {
      expect(said(() => igdb.games.select(field))).toBe(`Unknown field "${field}" on Game`);
      expect(where((g: Any) => g[field].eq(1))).toBe(`Unknown field "${field}" on Game`);
    }
  });

  test("select() and exclude() take a list too, and nothing but names", () => {
    expect(said(() => igdb.games.select(["name", "cover.image_id"]))).toBe("fields name,cover.image_id;");
    expect(said(() => igdb.games.select("*").exclude(["tags", "slug"]))).toBe("fields *; exclude tags,slug;");
    expect(said(() => igdb.games.select(undefined))).toBe("Expected a field of Game, got undefined");
  });

  test("sort() takes a field of the table itself, and a direction", () => {
    expect(said(() => igdb.games.sort("cover"))).toBe(
      'Cannot sort on the relation "cover": sort on a field of Game itself, such as "name"',
    );
    expect(said(() => igdb.covers.sort("game"))).toBe(
      'Cannot sort on the relation "game": sort on a field of Cover itself, such as "id"',
    );
    expect(said(() => igdb.games.sort("cover.width"))).toBe(
      'IGDB ignores sort on "cover.width": sort on a field of Game itself, such as "name"',
    );
    expect(said(() => igdb.games.sort("rating", "DESC"))).toBe(
      'sort() takes "asc" or "desc", got the text "DESC"',
    );
  });

  test("limit(), offset() and search() say what they were given", () => {
    expect(said(() => igdb.games.limit("10"))).toBe(
      'limit must be an integer between 0 and 500, got the text "10"',
    );
    expect(said(() => igdb.games.offset(-1))).toBe("offset must be a positive integer, got -1");
    // Without its text, the query would be ten games of any name.
    expect(said(() => igdb.games.search(undefined))).toBe("search() takes a text, got undefined");
  });

  test("nothing was sent", () => expect(mock.calls).toEqual([]));
});
