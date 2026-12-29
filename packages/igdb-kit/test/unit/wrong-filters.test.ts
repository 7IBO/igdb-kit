import { describe, expect, test } from "bun:test";
import { and, defineSelection, or, QueryError } from "../../src";
import { duplicateCandidates } from "../../src/game";
import { listFields } from "../../src/generated/lists";
import { endpoints, entities, timestampFields } from "../../src/generated/schema";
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
    // "Is empty" is the same question on one value and on several.
    expect(where((g: Any) => g.genres.eq(null))).toBe("where genres = null;");
    expect(where((g: Any) => g.genres.ne(null))).toBe("where genres != null;");
    expect(where((g: Any) => g.genres.id.ne(null))).toBe("where genres != null;");
    expect(where((g: Any) => g.genres.ne(undefined))).toStartWith("genres holds several values");
    expect(where((g: Any) => g.genres.gt(null))).toMatch(/^genres holds several values/);
    expect(where((c: Any) => c.akas.in("Link", "Zelda"), "characters")).toBe(
      'where akas = ["Link"] | akas = ["Zelda"];',
    );
    expect(where((c: Any) => c.akas.notIn("Link", "Zelda"), "characters")).toBe(
      'where akas != ["Link"] & akas != ["Zelda"];',
    );
    expect(where((g: Any) => g.involved_companies.company.ne(70))).toBe(
      "where involved_companies.company != 70;",
    );
    expect(where((g: Any) => g.genres.slug.eq("shooter"))).toBe('where genres.slug = "shooter";');
  });
});

describe("a wrong value", () => {
  test("too large for a list of numbers is refused: IGDB answers it as it does when it is down", () => {
    const wide = (path: string, value: string) => `${path} holds numbers up to 2147483647, got ${value}`;
    for (const op of ["any", "all", "none", "exactly"]) {
      expect(where((g: Any) => g.tags[op](2_147_483_648))).toBe(wide("tags", "2147483648"));
      expect(where((g: Any) => g.tags[op](1, -9_999_999_999))).toBe(wide("tags", "-9999999999"));
      expect(where((g: Any) => g.tags[op](10_000_000_000n))).toBe(wide("tags", "10000000000"));
      expect(where((r: Any) => r.countries[op](1e15), "external_games")).toBe(
        wide("countries", "1000000000000000"),
      );
      expect(where((r: Any) => r.game.tags[op](1e15), "release_dates")).toBe(
        wide("game.tags", "1000000000000000"),
      );
    }
    expect(where((g: Any) => g.tags.any(2_147_483_647, 1))).toBe("where tags = (2147483647,1);");
    // Elsewhere IGDB says so itself, or finds no row.
    expect(where((g: Any) => g.genres.any(9_999_999_999))).toBe("where genres = (9999999999);");
    expect(where((g: Any) => g.id.in(9_999_999_999))).toBe("where id = (9999999999);");
    expect(where((g: Any) => g.hypes.gt(9_999_999_999))).toBe("where hypes > 9999999999;");
  });

  test("is named with its field", () => {
    const cases: [(g: Any) => unknown, string][] = [
      [(g) => g.rating.gte(undefined), "rating.gte() takes a number, got undefined"],
      [(g) => g.name.eq(undefined), "name.eq() takes a text, got undefined"],
      [(g) => g.cover.eq(undefined), "cover.eq() takes an id of covers, got undefined"],
      [(g) => g.checksum.eq(undefined), "checksum.eq() takes a text, got undefined"],
      [(g) => g.rating.gte(Number.NaN), "rating.gte() takes a number, got NaN"],
      [(g) => g.rating.lt(Number.POSITIVE_INFINITY), "rating.lt() takes a number, got Infinity"],
      [(g) => g.rating.gte("90"), 'rating.gte() takes a number, got the text "90"'],
      [(g) => g.rating.between(80, "90"), 'rating.between() takes a number, got the text "90"'],
      [(g) => g.rating.gte(null), "rating.gte() takes a number, got null: use isNull()"],
      [(g) => g.rating.gte(() => 90), "rating.gte() takes a number, got a function"],
      [(g) => g.id.eq("1942"), 'id.eq() takes a number, got the text "1942"'],
      [(g) => g.rating_count.in(80, "90"), 'rating_count.in() takes numbers, got the text "90"'],
      [(g) => g.rating_count.ne([80]), "rating_count.ne() takes a number, got a list: use notIn()"],
      [(g) => g.rating_count.gt([80]), "rating_count.gt() takes a number, got a list"],
      [(g) => g.tags.any("5"), 'tags.any() takes numbers, got the text "5"'],
      [
        (g) => g.first_release_date.lt(null),
        'Invalid first_release_date: null. Pass a Date, a "YYYY-MM-DD" string or Unix seconds',
      ],
      [
        (g) => g.first_release_date.gte(() => 1),
        'Invalid first_release_date: a function. Pass a Date, a "YYYY-MM-DD" string or Unix seconds',
      ],
      [(g) => g.name.eq(true), "name.eq() takes a text, got true"],
      [(g) => g.name.eq(Number.NaN), "name.eq() takes a text, got NaN"],
      [(g) => g.name.eq(["Halo"]), "name.eq() takes a text, got a list: use in()"],
      [(g) => g.name.eq({ text: 1 }), "name.eq() takes a text, got an object"],
      [(g) => g.name.in("Halo", undefined), "name.in() takes texts, got undefined"],
      [(g) => g.name.contains(null), "name.contains() takes a text, got null: use isNull()"],
      [(g) => g.name.startsWith(undefined), "name.startsWith() takes a text, got undefined"],
      [
        (g) => g.involved_companies.developer.eq("true"),
        'involved_companies.developer.eq() takes true or false, got the text "true"',
      ],
      [
        (g) => g.involved_companies.developer.eq(1),
        "involved_companies.developer.eq() takes true or false, got 1",
      ],
      [
        (g) => g.platforms.any("PS5"),
        'platforms.any() takes ids of platforms, got the text "PS5": use platforms.named("PS5")',
      ],
      [
        (g) => g.platforms.any(6, "167"),
        'platforms.any() takes ids of platforms, got the text "167": pass a number',
      ],
      [
        (g) => g.platforms.any("3DO"),
        'platforms.any() takes ids of platforms, got the text "3DO": use platforms.named("3DO")',
      ],
      // IGDB refuses an empty value where a game must have every one.
      [(g) => g.platforms.all(6, null), "platforms.all() takes ids of platforms, got null: use isNull()"],
      [
        (g) => g.platforms.exactly(null),
        "platforms.exactly() takes ids of platforms, got null: use isNull()",
      ],
      [(g) => g.platforms.any(true), "platforms.any() takes ids of platforms, got true"],
      [
        (g) => g.platforms.any({ id: 167 }),
        "platforms.any() takes ids of platforms, got an object: pass its id",
      ],
      [(g) => g.platforms.any({ slug: "ps5" }), "platforms.any() takes ids of platforms, got an object"],
      [
        (g) => g.genres.id.eq("Shooter"),
        'genres.any() takes ids of genres, got the text "Shooter": use genres.named("Shooter")',
      ],
      [
        (g) => g.parent_game.eq("Doom"),
        'parent_game.eq() takes an id of games, got the text "Doom": use parent_game.named("Doom")',
      ],
      // The id of Nintendo is not the one of its row for a game.
      [
        (g) => g.involved_companies.any("Nintendo"),
        'involved_companies.any() takes ids of involved_companies, got the text "Nintendo": use involved_companies.company.named("Nintendo")',
      ],
      [
        (g) => g.language_supports.any("French"),
        'language_supports.any() takes ids of language_supports, got the text "French": use language_supports.language.named("French")',
      ],
      // Neither a release date nor what it is about is called "Q4".
      [(g) => g.release_dates.any("Q4"), 'release_dates.any() takes ids of release_dates, got the text "Q4"'],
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
      [(g) => g.supportsLanguage(null), "supportsLanguage(): pass at least one language"],
      [(g) => g.supportsLanguage(["fr"]), 'Invalid language id: the text "fr"'],
      [(g) => g.supportsLanguage({}), "supportsLanguage(): pass at least one language"],
      [(g) => g.supportsLanguage(true), "Invalid language id: true"],
      [(g) => g.supportsLanguage(() => 12), "Invalid language id: a function"],
      [(g) => g.checksum.in(1), "checksum.in() takes texts, got 1"],
      [(g) => g.playableTogether({ platforms: [] }), "Pass at least one value for the platform"],
    ];
    for (const [filter, message] of cases) expect(where(filter)).toBe(message);
    // The networks of an event are not called as the event is.
    expect(where((e: Any) => e.event_networks.any("Twitch"), "events")).toBe(
      'event_networks.any() takes ids of event_networks, got the text "Twitch"',
    );
    // IGDB finds no character for an empty name among others, and has 16,000 without one.
    expect(where((c: Any) => c.akas.any("Link", null), "characters")).toBe(
      "akas.any() takes texts, got null: use isNull()",
    );
    expect(where((c: Any) => c.akas.none(null), "characters")).toBe(
      "akas.none() takes texts, got null: use notNull()",
    );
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

  test("of another kind is stopped on every field of IGDB, and the field's own passes", async () => {
    const source = await Bun.file(new URL("../../src/generated/schema.ts", import.meta.url)).text();
    let fields = 0;
    for (const [endpoint, { entity }] of Object.entries(endpoints)) {
      const own = new RegExp(`export interface ${entity} \\{\\n(.*?)\\n\\}\\n`, "s").exec(source)?.[1] ?? "";
      for (const [, field = "", type = ""] of own.matchAll(/^ {2}(\w+): (\w+)(?:\[\])?;/gm)) {
        // A relation, and the one field that igdb-kit filters in no form.
        if (entities[entity]?.[field] !== 0 || `${entity}.${field}` === "PopularityPrimitive.value") continue;
        fields++;
        const date = timestampFields[entity]?.includes(field);
        const right = type === "string" ? "text" : type === "boolean" ? true : 1;
        const op = listFields[entity]?.includes(field) ? "any" : "eq";
        const ask = (value: unknown) => where((e: Any) => e[field][op](value), endpoint);
        expect([entity, field, ask(right)]).toEqual([entity, field, expect.stringMatching(/^where /)]);
        for (const wrong of ["text", true, 1].filter((value) => value !== right))
          expect([entity, field, wrong, ask(wrong)]).toEqual([
            entity,
            field,
            wrong,
            expect.stringMatching(
              // A number is a text too, "1", and no other kind is another.
              right === "text" && wrong === 1 && field !== "checksum"
                ? /^where \w+ = \W*"1"\W*;$/
                : date
                  ? /^Invalid /
                  : / takes (a number|numbers|a text|texts|true or false), got /,
            ),
          ]);
      }
    }
    expect(fields).toBeGreaterThan(500);
  });

  test("null is an empty field, and a list is its values", () => {
    for (const field of [
      "version_parent",
      "rating",
      "rating_count",
      "name",
      "checksum",
      "first_release_date",
    ]) {
      expect(where((g: Any) => g[field].eq(null))).toBe(`where ${field} = null;`);
      expect(where((g: Any) => g[field].ne(null))).toBe(`where ${field} != null;`);
    }
    // 80 ratings, or none.
    expect(where((g: Any) => g.rating_count.in(80, null))).toBe("where rating_count = (80,null);");
    expect(where((g: Any) => g.rating.in(80, null))).toBe("where rating = 80 | rating = null;");
    expect(where((g: Any) => g.version_title.in("Gold Edition", null))).toBe(
      'where version_title = ("Gold Edition",null);',
    );
    expect(where((g: Any) => g.version_title.notIn(null, "Gold Edition"))).toBe(
      'where version_title != (null,"Gold Edition");',
    );
    expect(where((g: Any) => g.first_release_date.in("2021-01-01", null))).toBe(
      "where first_release_date = (1609459200,null);",
    );
    expect(where((g: Any) => g.platforms.any(6, null))).toBe("where platforms = (6,null);");
    expect(where((g: Any) => g.cover.notIn(1, null))).toBe("where cover != (1,null);");
    expect(where((g: Any) => g.id.eq(1942n))).toBe("where id = 1942;");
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
    expect(where((g: Any) => g.supportsLanguage(new Set([12, 7])))).toBe(
      "where language_supports.language = (12,7);",
    );
    expect(where((g: Any) => g.supportsLanguage(new Set()))).toBe(
      "supportsLanguage(): pass at least one language",
    );
  });

  test("a number is a text where the field holds one: the id of a store", () => {
    const uid = (filter: (uid: Any) => unknown) => where((e: Any) => filter(e.uid), "external_games");
    expect(uid((u) => u.eq(730))).toBe('where uid = "730";');
    expect(uid((u) => u.ne(730n))).toBe('where uid != "730";');
    expect(uid((u) => u.in(730, "570"))).toBe('where uid = ("730","570");');
    expect(uid((u) => u.notIn([730]))).toBe('where uid != ("730");');
    expect(where((g: Any) => g.name.startsWith(2048))).toBe('where name ~ "2048"*;');
    expect(where((c: Any) => c.akas.any(47), "characters")).toBe('where akas = ["47"];');
    // JavaScript has no such number, and reads …960 instead: another id.
    const long = "JavaScript rounds a number this long, pass it as a text";
    expect(uid((u) => u.eq(Number("10072474669462961")))).toBe(
      `uid.eq() takes a text, got 10072474669462960: ${long}`,
    );
    expect(uid((u) => u.in(730, 1e21))).toBe(`uid.in() takes texts, got 1e+21: ${long}`);
    expect(uid((u) => u.eq(10072474669462961n))).toBe('where uid = "10072474669462961";');
    expect(uid((u) => u.eq(1.5))).toBe("uid.eq() takes a text, got 1.5");
  });

  test("an option that the operator does not have changes nothing", () => {
    // `!=` has no form that ignores capitals.
    expect(where((g: Any) => g.name.ne("Doom", { caseSensitive: false }))).toBe('where name != "Doom";');
    expect(where((g: Any) => g.name.eq("Doom", { caseSensitive: false }))).toBe('where name ~ "Doom";');
  });
});

describe("an operator that the field does not have", () => {
  test("says what the field holds, and what to write", () => {
    const cases: [(g: Any) => unknown, string, endpoint?: string][] = [
      [(g) => g.name.gte("Halo"), "name holds a text: gte() is for numbers and dates"],
      [(g) => g.checksum.lt("a"), "checksum holds a text: lt() is for numbers and dates"],
      [
        (g) => g.checksum.contains("a"),
        "IGDB compares checksum in full only: use eq(), ne(), in() or notIn()",
      ],
      [
        (g) => g.involved_companies.developer.between(false, true),
        "involved_companies.developer holds true or false: between() is for numbers and dates",
      ],
      [(g) => g.rating_count.contains("8"), "rating_count holds a number: contains() is for texts"],
      [
        (g) => g.first_release_date.startsWith("2020"),
        "first_release_date holds a date: startsWith() is for texts",
      ],
      [(g) => g.cover.contains("co"), "cover holds an id: contains() is for texts"],
      [(g) => g.parent_game.endsWith("II"), "parent_game holds an id: use parent_game.name.endsWith()"],
      [(g) => g.platforms.contains("PS"), "platforms holds ids: use platforms.name.contains()"],
      [(g) => g.release_dates.contains("2024"), "release_dates holds ids: contains() is for texts"],
      [(g) => g.rating_count.all(80, 90), "rating_count holds one value: use in() rather than all()"],
      [(g) => g.name.exactly("Halo"), "name holds one value: use in() rather than exactly()"],
      [(g) => g.cover.all(1), "cover holds one value: use in() rather than all()"],
      [
        (c) => c.akas.contains("Link"),
        "akas holds several values: use akas.any(), all(), none() or exactly() rather than contains()",
        "characters",
      ],
    ];
    for (const [filter, message, endpoint] of cases) expect(where(filter, endpoint)).toBe(message);
  });

  test("any() and none() on a field of one value are in() and notIn(), in the form the field takes", () => {
    expect(where((g: Any) => g.rating_count.any(80, 90))).toBe("where rating_count = (80,90);");
    expect(where((g: Any) => g.rating_count.none(80, 90))).toBe("where rating_count != (80,90);");
    // IGDB answers a list of ratings with an SQL error.
    expect(where((g: Any) => g.rating.any(80, 90))).toBe("where rating = 80 | rating = 90;");
    expect(where((g: Any) => g.rating.none(80, 90))).toBe("where rating != 80 & rating != 90;");
    expect(where((g: Any) => and(g.rating.any(80, 90), g.cover.notNull()))).toBe(
      "where (rating = 80 | rating = 90) & cover != null;",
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
    expect(where((g: Any) => [g.rating.gt(80), g.cover.notNull()])).toBe(
      "The function given to where() returned a list, not a condition: join its conditions with and() or or()",
    );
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

  test("a text that holds several fields says how to give them apart", () => {
    const several = (text: string, fields: string) =>
      `${JSON.stringify(text)} holds several fields: write each in its own quotes, ${fields}`;
    for (const text of [
      "name, cover.image_id",
      "name,cover.image_id;",
      "name;cover.image_id",
      "fields name, cover.image_id;",
      "name cover.image_id",
    ])
      expect(said(() => igdb.games.select(text))).toBe(several(text, '"name", "cover.image_id"'));
    expect(said(() => igdb.games.select("*, cover.*"))).toBe(several("*, cover.*", '"*", "cover.*"'));
    // A field whose name starts as a clause does, `s` for sort.
    expect(said(() => igdb.games.select("name;summary"))).toBe(several("name;summary", '"name", "summary"'));
    for (const text of ["id rating slug url", "id,rating,slug,url"])
      expect(said(() => igdb.games.select("name", text))).toBe(several(text, '"id", "rating", "slug", …'));
    expect(said(() => igdb.games.select("*").exclude("tags,slug,url"))).toBe(
      several("tags,slug,url", '"tags", "slug", "url"'),
    );
    // Wherever fields are named.
    expect(said(() => defineSelection("games", "name, rating" as never) as never)).toBe(
      several("name, rating", '"name", "rating"'),
    );
    expect(said(() => igdb.defineView("games", { select: ["name, rating"], with: {} }))).toBe(
      several("name, rating", '"name", "rating"'),
    );
    // A long text is read once, and not repeated whole.
    expect(said(() => igdb.games.select("f ".repeat(100_000)))).toBe(
      `Unknown field "${"f ".repeat(50)}…" on Game`,
    );
    const long = `name, ${"x".repeat(5_000)}`;
    expect(said(() => igdb.games.select(long))).toBe(
      several(`${long.slice(0, 100)}…`, `"name", "${"x".repeat(100)}…"`),
    );
    // Nor is a path through many relations.
    const far = "parent_game.".repeat(5_000);
    const start = `"${far.slice(0, 100)}…"`;
    for (const [path, message] of [
      [`${far}nam`, `Unknown field ${start}: Game has no field "nam". Did you mean "name"?`],
      [
        `${far}category`,
        `${start} was replaced by IGDB and is empty or no longer updated: use "game_type" instead`,
      ],
      [`${far}follows`, `${start} was dropped by IGDB and is always empty`],
      [`${far}name.x`, `${start} is not a relation`],
    ] as const)
      expect(said(() => igdb.games.select(path))).toBe(message);
    expect(said(() => igdb.games.sort(`${far}name`))).toBe(
      `IGDB ignores sort on ${start}: sort on a field of Game itself, such as "name"`,
    );
    for (const [path, message] of [
      [`${far}name`, `Cannot exclude ${start}: it is not selected`],
      [`${far}id`, `IGDB always returns ${start}: it cannot be excluded`],
      [`${far}*`, `IGDB does not allow "*" in exclude (${start})`],
    ] as const)
      expect(said(() => igdb.games.select("name").exclude(path))).toBe(message);
    expect(said(() => igdb.games.select(`${far}cover.url`).exclude(`${far}cover`))).toBe(
      `${start} is expanded: remove its fields from select() instead of excluding it`,
    );
    const letters = "x".repeat(5_000);
    const cut = `"${"x".repeat(100)}…"`;
    expect(where((g: Any) => g.platforms.any(letters))).toBe(
      `platforms.any() takes ids of platforms, got the text ${cut}: use platforms.named(${cut})`,
    );
    expect(where((g: Any) => g.first_release_date.gte(letters))).toBe(
      `Invalid first_release_date: ${cut}. Pass a Date, a "YYYY-MM-DD" string or Unix seconds`,
    );
  });

  test("a query of Apicalypse where a field goes says what goes where", () => {
    for (const text of ["fields name; limit 5;", "name; sort rating desc", "FIELDS name; WHERE id = 5;"])
      expect(said(() => igdb.games.select(text))).toBe(
        `"${text}" is Apicalypse, not a field: write "name", and the rest with where(), sort() or limit()`,
      );
    expect(said(() => igdb.games.select("fields name,rating; where id = 5;"))).toBe(
      '"fields name,rating; where id = 5;" holds several fields: write each in its own quotes, "name", "rating", ' +
        "and the rest with where(), sort() or limit()",
    );
    for (const text of ["fields *", "fields *;", "*;", "f *; "])
      expect(said(() => igdb.games.select(text))).toBe(
        `${JSON.stringify(text)} is Apicalypse, not a field: write "*"`,
      );
  });

  test("the name of one field written with spaces is still one field, and gets the right name", () => {
    const names: [string, string][] = [
      ["first release date", "first_release_date"],
      ["first release date;", "first_release_date"],
      ["fields first release date;", "first_release_date"],
      ["game type", "game_type"],
      ["involved companies", "involved_companies"],
      ["cover.image id", "cover.image_id"],
      ["name ", "name"],
      [" name", "name"],
      ["name,", "name"],
      ["fields naem;", "name"],
    ];
    for (const [text, name] of names) {
      expect(said(() => igdb.games.select(text))).toEndWith(`. Did you mean "${name}"?`);
      expect(said(() => igdb.games.select("*").exclude(text))).toEndWith(`. Did you mean "${name}"?`);
    }
    // Among others, it stays in one piece.
    expect(said(() => igdb.games.select("first release date, name"))).toEndWith(
      ': write each in its own quotes, "first release date", "name"',
    );
    for (const text of ["", " ", ";", ","])
      expect(said(() => igdb.games.select(text))).toBe(`Unknown field "${text}" on Game`);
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
    const direction = (way: string) => `sort() takes one field, then its direction: sort("rating", "${way}")`;
    for (const text of [
      "rating desc",
      "rating DESC;",
      "rating:desc",
      "rating, desc",
      "-rating",
      "sort rating desc;",
    ])
      expect(said(() => igdb.games.sort(text))).toBe(direction("desc"));
    expect(said(() => igdb.games.sort("rating descending"))).toBe(direction("desc"));
    expect(said(() => igdb.games.sort("rating asc, name desc"))).toBe(direction("asc"));
    expect(said(() => igdb.games.sort("name, rating"))).toBe(
      'IGDB sorts on a single field: write "name" instead of "name, rating"',
    );
    expect(said(() => igdb.games.sort("sort name;"))).toBe('sort() takes a field alone: sort("name")');
    // Never a call that is refused in its turn.
    expect(said(() => igdb.games.sort("cover.width desc"))).toBe(
      'IGDB ignores sort on "cover.width": sort on a field of Game itself, such as "name"',
    );
    for (const text of ["-ratin", "ratin, name", "ratin;"])
      expect(said(() => igdb.games.sort(text))).toBe('Unknown field "ratin" on Game. Did you mean "rating"?');
    for (const [text, refused] of [
      ["cover.width, name", "cover.width"],
      ["cover.width;", "cover.width"],
      ["cover, name", "cover"],
      ["cover; limit 5", "cover"],
      ["category, name", "category"],
    ] as const)
      expect(said(() => igdb.games.sort(text))).toBe(said(() => igdb.games.sort(refused)));
    expect(said(() => igdb.games.sort("first release date"))).toBe(
      'Unknown field "first release date" on Game. Did you mean "first_release_date"?',
    );
  });

  test("the others say what they were given, a text as a text", async () => {
    expect(said(() => igdb.games.limit("10"))).toBe(
      'limit must be an integer between 0 and 500, got the text "10"',
    );
    expect(said(() => igdb.games.offset(-1))).toBe("offset must be a positive integer, got -1");
    // Without its text, the query would be ten games of any name.
    expect(said(() => igdb.games.search(undefined))).toBe("search() takes a text, got undefined");
    expect(said(() => igdb.games.cache("60"))).toBe(
      'cache() takes a positive duration in milliseconds or false, got the text "60"',
    );
    expect(said(() => igdb.games.findById("1942"))).toBe('Invalid id: the text "1942"');
    await expect(igdb.games.iterate({ pageSize: "10" }).next()).rejects.toThrow(
      'pageSize must be an integer between 1 and 500, got the text "10"',
    );
  });

  test("a function of igdb-kit names its option and what it was given", async () => {
    const window = { from: "2026-01-01", to: "2026-02-01" };
    const kinds = "kinds must be a list of game, character, collection, platform, theme, got";
    const precision = "precision must be a list of day, month, quarter, year, tbd, got";
    const cases: [() => PromiseLike<unknown>, string][] = [
      [() => igdb.searchAll(undefined), "searchAll() takes a text, got undefined"],
      [() => igdb.searchAll("doom", { kinds: "game" }), `${kinds} the text "game"`],
      [() => igdb.searchAll("doom", { kinds: ["game", {}] }), `${kinds} an object`],
      [() => igdb.searchAll("doom", { kinds: [undefined] }), `${kinds} undefined`],
      [() => igdb.searchAll("doom", { kinds: [] }), `${kinds} an empty list`],
      [
        () => igdb.searchAll("doom", { limit: "5" }),
        'limit must be an integer between 1 and 500, got the text "5"',
      ],
      [
        () => igdb.searchAll("doom", { alternativeTitles: {} }),
        'alternativeTitles must be true, false or "auto", got an object',
      ],
      [
        () => igdb.searchAll("doom", { gameTypes: "dlc" }),
        'gameTypes must be "all", a game type id or a non-empty list of them',
      ],
      [() => igdb.games.releases({ ...window, precision: "day" }), `${precision} the text "day"`],
      [
        () => igdb.games.releases({ ...window, precision: ["constructor"] }),
        `${precision} the text "constructor"`,
      ],
      [() => igdb.games.releases({ ...window, precision: [] }), `${precision} an empty list`],
      [() => igdb.games.releases({ ...window, platforms: ["6"] }), 'Invalid id in platforms: the text "6"'],
      ...[undefined, 5, "", " ", { title: "Doom" }, ["Doom"]].map(
        (input): [() => PromiseLike<unknown>, string] => [
          () => igdb.games.match(input),
          'match() takes a title, alone or with more: match("Doom"), match({ name: "Doom", year: 1993 })',
        ],
      ),
      [() => igdb.games.findByIds(5), "findByIds() takes a list of ids, got 5"],
      [() => igdb.games.removed("5"), 'removed() takes a list of ids, got the text "5"'],
      [() => igdb.games.sync({ ids: "5" }).next(), 'sync({ ids }) takes a list of ids, got the text "5"'],
      [() => igdb.games.findBy("version_parent", 1942), "findBy() takes a list of ids, got 1942"],
      [() => igdb.release_dates.findByGames(1942), "findByGames() takes a list of ids, got 1942"],
      [
        () => igdb.expand({ platforms: [6] }, "platforms", igdb.platforms),
        "expand() takes a list of rows, got an object",
      ],
      [
        () => igdb.searchAll("doom", { select: { game: ["name, rating"] } }),
        '"name, rating" holds several fields: write each in its own quotes, "name", "rating"',
      ],
      [
        () => igdb.searchAll("doom", { select: { game: "name, rating" } }),
        'searchAll() takes a list of fields as select.game, got the text "name, rating"',
      ],
      [
        () => igdb.games.findByExternalIds(1, "730"),
        'findByExternalIds() takes a list of ids, got the text "730"',
      ],
      [
        () => igdb.games.match({ name: "Doom", year: "1993" }),
        'match(): year must be an integer, got the text "1993"',
      ],
      [
        () => igdb.games.match({ name: "Doom", minScore: "1" }),
        'match(): minScore must be between 0 and 1, got the text "1"',
      ],
      [
        () => igdb.games.popular(1, { incomplete: {} }),
        'incomplete must be "partial" or "throw", got an object',
      ],
      [() => igdb.popularitySnapshot({ types: ["1"] }).next(), 'Invalid popularity type: the text "1"'],
      [
        () => igdb.popularitySnapshot({ types: [1], limit: "5" }).next(),
        'limit must be a positive integer, got the text "5"',
      ],
      [
        () => igdb.games.findBy({}, [1942]),
        "findBy() needs a relation or an ..._id field of games, got an object",
      ],
      [
        () => igdb.games.linkedBy("naem"),
        'linkedBy() needs a field of games that points to games, got the text "naem"',
      ],
      [
        async () => duplicateCandidates([], { minScore: {} } as Any),
        "duplicateCandidates(): minScore must be between 0 and 1, got an object",
      ],
      [
        async () => duplicateCandidates([], { maxGroup: "50" } as Any),
        'duplicateCandidates(): maxGroup must be an integer of 2 or more, got the text "50"',
      ],
    ];
    for (const [call, message] of cases) await expect((async () => await call())()).rejects.toThrow(message);
    expect(where((g: Any) => g.playableTogether({ players: "4" }))).toBe(
      'playableTogether(): players must be a positive integer, got the text "4"',
    );
    expect(where((g: Any) => g.playableTogether({ mode: {} }))).toBe(
      "playableTogether(): mode must be local or online, got an object",
    );
    for (const kind of ["voice", "constructor"])
      expect(where((g: Any) => g.supportsLanguage("fr", kind))).toBe(
        `supportsLanguage(): kind must be audio, subtitles or interface, got the text "${kind}"`,
      );
  });

  test("nothing was sent", () => expect(mock.calls).toEqual([]));
});
