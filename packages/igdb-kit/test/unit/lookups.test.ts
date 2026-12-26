import { describe, expect, test } from "bun:test";
import { and, NotFoundError, or, QueryError } from "../../src";
import { apicalypseError, type Call, mockFetch, noAnswer, relationalFake, testClient } from "./helpers";

const games = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** Companies as IGDB holds them, with their games: some twice, by their accents alone. */
const COMPANIES = [
  { id: 26, name: "Square Enix", published: games(900) },
  { id: 27, name: "Eidos Montréal", developed: games(59) },
  { id: 70, name: "Nintendo", developed: games(500), published: games(1500) },
  { id: 908, name: "CD Projekt RED", developed: games(40) },
  { id: 1000, name: "Ubisoft Annecy", published: games(12) },
  { id: 1001, name: "Ubisoft Montreal", published: games(393) },
  { id: 1002, name: "Ubisoft Entertainment", published: games(1351) },
  { id: 4116, name: "NINTENDO" },
  { id: 32631, name: "Eidos Montreal", developed: games(1) },
];
const INVOLVED = [
  { id: 1, company: 908, developer: true },
  { id: 2, company: 26, publisher: true },
];
const GAMES = [{ id: 1942, name: "The Witcher 3: Wild Hunt", involved_companies: [1, 2] }];

const api = () => relationalFake({ companies: COMPANIES, involved_companies: INVOLVED, games: GAMES });
const gameCalls = (calls: Call[]) => calls.filter((c) => /\/games(\/count)?$/.test(c.url));

describe("company names in developedBy() and publishedBy()", () => {
  test("too many ids for one request are refused before they leave", async () => {
    // Twelve names of 499 companies each: 42 KB once they are ids.
    const names = Array.from({ length: 12 }, (_, i) => `studio ${i}`);
    const mock = mockFetch((call) => {
      const at = Number(/name ~ "studio (\d+)"/.exec(call.body)?.[1]);
      const rows = Array.from({ length: 499 }, (_, i) => ({ id: 100_000 + at * 500 + i }));
      return Response.json(rows.map((row) => ({ ...row, name: `Studio ${at}` })));
    });
    const query = testClient(mock.fetch).games.where((g) => g.developedBy(...names));
    const error = await query.execute().catch((error) => error);
    expect(error).toBeInstanceOf(QueryError);
    expect(String(error)).toMatch(/Query body is 4\d+ bytes once names are replaced by ids/);
    expect(gameCalls(mock.calls)).toHaveLength(0);
  });

  test("a name that more rows have than an answer holds is refused: some would be missing", async () => {
    const mock = mockFetch(() =>
      Response.json(Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: "Trailer" }))),
    );
    const query = testClient(mock.fetch).games.where((g) => g.videos.named("Trailer"));
    const error = await query.execute().catch((error) => error);
    expect(error).toBeInstanceOf(QueryError);
    expect(error).not.toBeInstanceOf(NotFoundError);
    expect(error.message).toBe(
      'Too many rows of game_videos are named "Trailer" to filter on their ids: write .name.eq("Trailer", { caseSensitive: false }) in place of .named("Trailer")',
    );
    expect(error.endpoint).toBe("game_videos");
    // Without the pattern the second time: it may be what brought them.
    expect(mock.calls.map((c) => c.body)).toEqual([
      'fields name; where name ~ "Trailer" | name ~ "tr____r"; limit 500;',
      'fields name; where name ~ "Trailer"; limit 500;',
    ]);
  });

  test("a pattern that too many other names fit is left out", async () => {
    const mock = mockFetch((call) =>
      Response.json(
        call.body.includes("_")
          ? Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Loop${i}` }))
          : [{ id: 900, name: "Leap" }],
      ),
    );
    await testClient(mock.fetch).games.where((g) => g.videos.named("Leap"));
    expect(mock.calls.map((c) => c.body)).toEqual([
      'fields name; where name ~ "Leap" | name ~ "___p"; limit 500;',
      'fields name; where name ~ "Leap"; limit 500;',
      "where videos = (900);",
    ]);
  });

  test("a name whose signs fit too many others is asked for as it is written", async () => {
    // "~" reads "S%" as any name that starts with an S, "S_" as any of two letters, and "=" as this one.
    for (const name of ["S%", "S_"]) {
      const mock = mockFetch((call) => {
        if (call.body.includes(`name ~ "${name}"`))
          return Response.json(Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Studio ${i}` })));
        return Response.json(call.body.includes(`name = "${name}"`) ? [{ id: 900, name, slug: "s" }] : []);
      });
      await testClient(mock.fetch).games.where((g) => g.publishedBy(name));
      expect(mock.calls.map((c) => c.body)).toEqual([
        `fields name; where name ~ "${name}" | slug = ("s","s--1","s--2"); limit 500;`,
        `fields name; where name = "${name}" | slug = ("s","s--1","s--2"); limit 500;`,
        "where involved_companies.company = (900) & involved_companies.publisher = true;",
      ]);
    }
  });

  test("are looked up first, then the query filters on their ids", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const query = igdb.games.where((g) => g.developedBy("CD Projekt RED"));
    expect(await query.count()).toBe(1);
    expect(mock.calls.map((c) => c.url.split("/").pop())).toEqual(["companies", "count"]);
    // Whatever the accents of the name, which IGDB's "~" tells apart and its slugs leave out.
    const slugs = 'slug = ("cd-projekt-red","cd-projekt-red--1","cd-projekt-red--2")';
    expect(mock.calls[0]?.body).toBe(
      `fields name; where name ~ "CD Projekt RED" | ${slugs} | name ~ "_d pr_j_kt r_d"; limit 500;`,
    );
    expect(mock.calls[1]?.body).toBe(
      "where involved_companies.company = (908) & involved_companies.developer = true;",
    );
    // No letter of this one can have an accent.
    await igdb.games
      .where((g) => g.developedBy("THQ 3D"))
      .count()
      .execute()
      .catch(() => {});
    expect(mock.calls[2]?.body).toBe(
      'fields name; where name ~ "THQ 3D" | slug = ("thq-3d","thq-3d--1","thq-3d--2"); limit 500;',
    );
    // The name form, which IGDB also accepts, is what the query shows.
    expect(query.toApicalypse()).toBe(
      'where involved_companies.company.name ~ "CD Projekt RED" & involved_companies.developer = true;',
    );
  });

  test("several names become one id list, so the role stays on one company entry", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    await igdb.games.where((g) => g.publishedBy("Square Enix", "nintendo")).limit(5);
    expect(mock.calls.map((c) => c.url.split("/").pop())).toEqual(["multiquery", "games"]);
    expect(mock.calls[1]?.body).toBe(
      "where involved_companies.company = (26,70,4116) & involved_companies.publisher = true; limit 5;",
    );
  });

  test("each filter gets its own ids, even when one name is in both", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    await igdb.games
      .where((g) => or(g.developedBy("Nintendo"), g.publishedBy("Nintendo", "Square Enix")))
      .where((g) => g.rating.gt(80));
    expect(gameCalls(mock.calls).map((c) => c.body)).toEqual([
      "where ((involved_companies.company = (70,4116) & involved_companies.developer = true) | " +
        "(involved_companies.company = (26,70,4116) & involved_companies.publisher = true)) & (rating > 80);",
    ]);
  });

  test("lookups are cached for a day and shared by first(), findById() and views", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const cdpr = igdb.games.where((g) => g.developedBy("CD Projekt RED"));
    await cdpr.first();
    await cdpr.findById(1942);
    await igdb.defineView("games", { select: ["name"] }).where((g) => g.developedBy("cd projekt red"));
    const lookups = mock.calls.filter((c) => c.url.endsWith("/companies"));
    // "cd projekt red" is another query body, so it has its own cache entry.
    const rest =
      'slug = ("cd-projekt-red","cd-projekt-red--1","cd-projekt-red--2") | name ~ "_d pr_j_kt r_d"';
    expect(lookups.map((c) => c.body)).toEqual([
      `fields name; where name ~ "CD Projekt RED" | ${rest}; limit 500;`,
      `fields name; where name ~ "cd projekt red" | ${rest}; limit 500;`,
    ]);
    expect(gameCalls(mock.calls).every((c) => c.body.includes("involved_companies.company = (908)"))).toBe(
      true,
    );
  });

  test("an unknown name throws NotFoundError with the companies that contain it", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const error = await igdb.games
      .where((g) => g.developedBy("Ubisoft", "CD Projekt RED"))
      .execute()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as NotFoundError).message).toBe(
      'No company named "Ubisoft". Did you mean "Ubisoft Entertainment", "Ubisoft Montreal" or "Ubisoft Annecy"?',
    );
    // Those with the most games first.
    expect((error as NotFoundError).suggestions).toEqual([
      "Ubisoft Entertainment",
      "Ubisoft Montreal",
      "Ubisoft Annecy",
    ]);
    expect(gameCalls(mock.calls)).toHaveLength(0); // the games query is never sent

    const none = await igdb.games
      .where((g) => g.publishedBy("Nobody Games"))
      .execute()
      .catch((e: unknown) => e);
    expect((none as NotFoundError).message).toBe('No company named "Nobody Games"');
    expect((none as NotFoundError).suggestions).toEqual([]);
  });

  /** The error of a name that no company has. */
  const refused = async (name: string, mock = api()): Promise<NotFoundError> => {
    const error = await testClient(mock.fetch)
      .games.where((g) => g.developedBy(name))
      .execute()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    return error as NotFoundError;
  };

  test("a name is found whatever its accents, in every row that has it", async () => {
    // Two rows, one with 59 games and one with a single one: either spelling gives both.
    for (const name of ["Eidos Montreal", "eidos montréal"]) {
      const mock = api();
      await testClient(mock.fetch).games.where((g) => g.developedBy(name));
      expect(mock.calls.map((c) => c.url.split("/").pop())).toEqual(["companies", "games"]);
      expect(mock.calls[1]?.body).toContain("involved_companies.company = (27,32631)");
    }
  });

  test("an accent that no pattern opens is found by the row's slug", async () => {
    const companies = [
      { id: 1, name: "Ţară", slug: "tara" },
      { id: 2, name: "ŢARA", slug: "tara--1" },
      { id: 3, name: "Tarka", slug: "tarka" },
    ];
    const mock = relationalFake({ companies, games: GAMES });
    await testClient(mock.fetch).games.where((g) => g.involved_companies.company.named("tara"));
    expect(mock.calls[1]?.body).toBe("where involved_companies.company = (1,2);");
  });

  test("a letter of its own counts as the one it looks like", async () => {
    // None of these is a letter and an accent: "ł" stays "ł" once its accents are taken off.
    const companies = [
      { id: 1, name: "Łódź", slug: "lodz" },
      { id: 2, name: "Ørsted", slug: "orsted" },
      { id: 3, name: "Kırmızı", slug: "kirmizi" },
      { id: 4, name: "Đông Hồ", slug: "dong-ho" },
    ];
    const mock = relationalFake({ companies, games: GAMES });
    const names = ["lodz", "orsted", "kirmizi", "dong ho"];
    await testClient(mock.fetch).games.where((g) => g.involved_companies.company.named(...names));
    expect(mock.calls.at(-1)?.body).toBe("where involved_companies.company = (1,2,3,4);");
  });

  test("spaces around a name are not part of it", async () => {
    const mock = api();
    await testClient(mock.fetch).games.where((g) => g.developedBy(" CD Projekt RED\n"));
    expect(mock.calls[0]?.body).toContain('name ~ "CD Projekt RED" |');
    expect(mock.calls[1]?.body).toContain("involved_companies.company = (908)");
    const other = api();
    await testClient(other.fetch).games.where((g) => g.involved_companies.company.named("\tCD Projekt RED "));
    expect(other.calls[0]?.body).toContain('name ~ "CD Projekt RED" |');
    expect(other.calls[1]?.body).toContain("involved_companies.company = (908)");
  });

  test("a slug is asked for as IGDB writes it", async () => {
    const slug = async (name: string) => {
      const mock = api();
      await refused(name, mock);
      return /slug = \("([^"]*)"/.exec(mock.calls[0]?.body ?? "")?.[1];
    };
    expect(await slug("Dungeons & Dragons")).toBe("dungeons-and-dragons");
    expect(await slug("Assassin's Creed")).toBe("assassins-creed");
    expect(await slug("Assassin’s Creed")).toBe("assassins-creed");
    expect(await slug("¡Olé, Señor!")).toBe("ole-senor");
  });

  test("a name of signs alone has no slug to ask for", async () => {
    const mock = api();
    await refused("???", mock);
    expect(mock.calls[0]?.body).toBe('fields name; where name ~ "???"; limit 500;');
  });

  test("a letter alone has no second half: an empty one would bring any row", async () => {
    const mock = api();
    await refused("Q", mock);
    expect(mock.calls.at(-1)?.body).toContain('name ~ "Q"*;');
    expect(mock.calls.at(-1)?.body).not.toContain('""');
  });

  test("the halves of a name are cut between letters, without the space there", async () => {
    const halves = async (name: string) => {
      const mock = api();
      await refused(name, mock);
      return /where (name ~ "[^"]*"\* \| name ~ \*"[^"]*");/.exec(mock.calls.at(-1)?.body ?? "")?.[1];
    };
    expect(await halves("Sega Toys")).toBe('name ~ "Sega"* | name ~ *"Toys"');
    // Each of these signs takes two places in a JavaScript text: the middle one would be cut in two.
    expect(await halves("🎮🎲🎯")).toBe('name ~ "🎮🎲"* | name ~ *"🎯"');
  });

  test("a mistake is looked for from four letters, in the first ones of a long name", async () => {
    const patterns = async (name: string) => {
      const mock = api();
      await refused(name, mock);
      return mock.calls.at(-1)?.body.match(/name ~ "[^"]*%/g)?.length;
    };
    // One for each two letters in a row of the first 24. Of three letters, a single one would be left.
    expect(await patterns("Sga")).toBeUndefined();
    expect(await patterns("Sgea")).toBe(3);
    expect(await patterns("The Studio Of The Seven Seas And Of The Seven Winds")).toBe(23);
    expect(await patterns("🎮🎲🎯🎰")).toBe(3);
  });

  test("the signs of a pattern are letters in a name", async () => {
    // "~" reads "%" as any letters and "_" as any one: both rows would come back.
    for (const name of ["Nint%", "N_nt_nd_", "%"]) expect((await refused(name)).suggestions).toEqual([]);
  });

  test("a misspelled name throws with the ones it is close to, the best known first", async () => {
    // "NINTENDO" and "Nintendo" are one name to type.
    expect((await refused("Nintedo")).message).toBe('No company named "Nintedo". Did you mean "Nintendo"?');
    expect((await refused("Eidos Montreel")).suggestions).toEqual(["Eidos Montréal"]);
    expect((await refused("CD Project Red")).suggestions).toEqual(["CD Projekt RED"]);
    expect((await refused("SquareEnix")).suggestions).toEqual(["Square Enix"]);
    expect((await refused("Ubisfot Montreal")).suggestions).toEqual(["Ubisoft Montreal"]);
  });

  test("a name that matches nothing costs one more request, with every pattern together", async () => {
    const mock = api();
    await refused("Nintedo", mock);
    expect(mock.calls.map((c) => c.url.split("/").pop())).toEqual(["companies", "multiquery"]);
    const asked = "fields name,developed,published; where";
    expect(mock.calls[1]?.body).toContain(`${asked} name ~ *"Nintedo"*; sort id asc; limit 500;`);
    expect(mock.calls[1]?.body).toContain(`${asked} name ~ "Nint"* | name ~ *"edo"; sort id asc; limit 500;`);
    expect(mock.calls[1]?.body).toContain(
      `${asked} name ~ "%ntedo"* | name ~ "N%tedo"* | name ~ "Ni%edo"* | name ~ "Nin%do"* | name ~ "Nint%o"* | name ~ "Ninte%"*; sort id asc; limit 500;`,
    );
  });

  test("a mistake in the first word of a longer name is one too", async () => {
    const companies = [
      "Bethesda Softworks",
      "Devolver Digital",
      "Telltale Games",
      "Blizzard Entertainment",
    ].map((name, i) => ({ id: i + 1, name }));
    const suggested = async (name: string) =>
      (await refused(name, relationalFake({ companies, games: GAMES }))).suggestions;
    expect(await suggested("Betesda")).toEqual(["Bethesda Softworks"]);
    expect(await suggested("Devlver")).toEqual(["Devolver Digital"]);
    expect(await suggested("Teltale")).toEqual(["Telltale Games"]);
    expect(await suggested("Bliizzard")).toEqual(["Blizzard Entertainment"]);
    // Behind a small studio that has the word as it was typed.
    companies.push({ id: 5, name: "Blizard Boys" });
    expect(await suggested("Blizard")).toEqual(["Blizard Boys", "Blizzard Entertainment"]);
  });

  test("each wrong name has its own suggestions, five at most", async () => {
    const companies = [1, 2, 3, 4, 5, 6, 7].map((i) => ({
      id: i,
      name: `Ubisoft ${i}`,
      developed: games(i),
    }));
    companies.push({ id: 8, name: "Nintendo", developed: [] }, { id: 9, name: "Capcom", developed: [] });
    const names = ["Ubisoft", "Nobody", "Nintedo", "Capcom", "Nowhere"];
    const error = await testClient(relationalFake({ companies, games: GAMES }).fetch)
      .games.where((g) => g.developedBy(...names))
      .execute()
      .catch((e: unknown) => e);
    const five = ["Ubisoft 7", "Ubisoft 6", "Ubisoft 5", "Ubisoft 4", "Ubisoft 3"];
    expect((error as NotFoundError).message).toBe(
      'No company named "Nobody", "Nowhere". No company named "Ubisoft". Did you mean ' +
        '"Ubisoft 7", "Ubisoft 6", "Ubisoft 5", "Ubisoft 4" or "Ubisoft 3"? ' +
        'No company named "Nintedo". Did you mean "Nintendo"?',
    );
    expect((error as NotFoundError).suggestions).toEqual([...five, "Nintendo"]);
  });

  test("suggestions are looked for ten wrong names at most, and all are told", async () => {
    const mock = api();
    const names = Array.from({ length: 40 }, (_, i) => `Nintedo${i}`);
    const error = await testClient(mock.fetch)
      .games.where((g) => g.developedBy(...names))
      .execute()
      .catch((e: unknown) => e);
    const { message, suggestions } = error as NotFoundError;
    expect(suggestions).toEqual(["Nintendo"]);
    expect(message.match(/Did you mean "Nintendo"\?/g)).toHaveLength(10);
    for (const name of names) expect(message).toContain(`"${name}"`);
    // Forty look-ups, then three for ten of them: ten queries in each request.
    expect(mock.calls).toHaveLength(4 + 3);
  });

  test("a failure of the suggestions leaves the name wrong, and no more", async () => {
    const companies = api();
    let failed = 0;
    const mock = mockFetch(async (call) => {
      if (!call.body.includes("developed,published")) return companies.fetch(call.url, { body: call.body });
      failed++;
      return apicalypseError(400, "Syntax Error");
    });
    const error = await refused("Nintedo", mock);
    expect(failed).toBeGreaterThan(0);
    expect(error.message).toBe('No company named "Nintedo"');
    expect(error.suggestions).toEqual([]);
  });

  test("a query stopped while suggestions are looked for is stopped, not wrong", async () => {
    const companies = api();
    const controller = new AbortController();
    const mock = mockFetch((call) => {
      if (!call.body.includes("developed,published")) return companies.fetch(call.url, { body: call.body });
      controller.abort(new Error("Left the page"));
      return noAnswer(call);
    });
    const query = testClient(mock.fetch).games.where((g) => g.developedBy("Nintedo"));
    await expect(query.execute({ signal: controller.signal })).rejects.toThrow("Left the page");
  });

  test("the names found are kept a day, the rows of the suggestions an hour", async () => {
    const kept: [string, number][] = [];
    const cache = {
      get: async () => undefined,
      set: async (key: string, _: string, ttlMs: number) => void kept.push([key, ttlMs / 3600_000]),
    };
    await testClient(api().fetch, { cache })
      .games.where((g) => g.developedBy("Nintedo"))
      .execute()
      .catch(() => {});
    expect(kept.map(([, hours]) => hours)).toEqual([24, 1, 1, 1]);
  });

  test("a row without a name is never suggested", async () => {
    const companies = [{ id: 1 }, { id: 2, name: "Nintendo" }];
    const mock = mockFetch((call) =>
      Response.json(call.body.includes("developed,published") ? companies : [{ id: 1 }]),
    );
    expect((await refused("Nintedo", mock)).suggestions).toEqual(["Nintendo"]);
  });

  test("a text longer than any name is not sent, nor compared with anything", async () => {
    // U+FDFA is one character that stands for eighteen.
    for (const name of ["é".repeat(1000), "nintedo ".repeat(2000), "\u{FDFA}".repeat(10_000)]) {
      const mock = api();
      const started = performance.now();
      expect((await refused(name, mock)).suggestions).toEqual([]);
      expect(performance.now() - started).toBeLessThan(500);
      expect(mock.calls).toHaveLength(0);
    }
    // The longest one that is.
    const longest = api();
    expect((await refused("é".repeat(300), longest)).suggestions).toEqual([]);
    expect(longest.calls).toHaveLength(1);
    // Between a name's length and the longest compared, no suggestion either.
    const mock = api();
    expect((await refused("nintedo ".repeat(13).trim(), mock)).suggestions).toEqual([]);
    expect(mock.calls).toHaveLength(1);
  });

  test("ids are sent as given, without a lookup", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    await igdb.games.where((g) => g.developedBy(908)).count();
    expect(mock.calls.map((c) => c.body)).toEqual([
      "where involved_companies.company = (908) & involved_companies.developer = true;",
    ]);
  });
});

describe("named() on relations", () => {
  const PLATFORMS = [
    { id: 6, name: "PC (Microsoft Windows)", abbreviation: "PC", alternative_name: "mswin" },
    { id: 7, name: "PlayStation", abbreviation: "PS1", alternative_name: "PSX, PSOne, PS" },
    { id: 130, name: "Nintendo Switch", abbreviation: "Switch", alternative_name: "NX" },
    { id: 167, name: "PlayStation 5", abbreviation: "PS5", alternative_name: "PS5" },
  ];
  const GENRES = [
    { id: 12, name: "Role-playing (RPG)" },
    { id: 11, name: "Real Time Strategy (RTS)" },
  ];
  const FRANCHISES = [
    { id: 1, name: "Witcher Fan Games", games: games(1) },
    { id: 60, name: "Pokémon", games: games(112) },
    { id: 452, name: "The Witcher", games: games(3) },
  ];
  const namesApi = () =>
    relationalFake({
      platforms: PLATFORMS,
      genres: GENRES,
      franchises: FRANCHISES,
      companies: COMPANIES,
      involved_companies: INVOLVED,
      games: GAMES,
    });

  test("a reference table is read once and matched by name, abbreviation, alternative name and parts", async () => {
    const mock = namesApi();
    const igdb = testClient(mock.fetch);
    await igdb.games.where((g) => g.platforms.named("ps5", "Nintendo Switch", "PSOne")).limit(1);
    await igdb.games.where((g) => and(g.platforms.named("pc"), g.genres.named("RPG", "real time strategy")));
    const tables = mock.calls.filter((c) => !/\/games$/.test(c.url));
    expect(tables.map((c) => [c.url.split("/").pop(), c.body])).toEqual([
      ["platforms", "fields id,name,abbreviation,alternative_name; sort id asc; limit 500;"],
      ["genres", "fields id,name; sort id asc; limit 500;"],
    ]);
    expect(gameCalls(mock.calls).map((c) => c.body)).toEqual([
      "where platforms = (7,130,167); limit 1;",
      "where platforms = (6) & genres = (11,12);",
    ]);
  });

  test("any other endpoint is a cached query per name; companies too, through any relation", async () => {
    const mock = namesApi();
    const igdb = testClient(mock.fetch);
    await igdb.games.where((g) => or(g.franchise.named("The Witcher"), g.franchises.named("the witcher")));
    await igdb.games.where((g) => g.involved_companies.company.named("Square Enix"));
    // The two franchise names go out together, in one multiquery.
    expect(mock.calls.map((c) => c.url.split("/").pop())).toEqual([
      "multiquery",
      "games",
      "companies",
      "games",
    ]);
    expect(mock.calls[0]?.body).toContain(
      'query franchises "q0" { fields name; where name ~ "The Witcher" | slug = ("the-witcher","the-witcher--1","the-witcher--2") | name ~ "th_ w_t_h_r"; limit 500; };',
    );
    expect(mock.calls[0]?.body).toContain(
      'fields name; where name ~ "the witcher" | slug = ("the-witcher","the-witcher--1","the-witcher--2") | name ~ "th_ w_t_h_r";',
    );
    expect(mock.calls[2]?.body).toBe(
      'fields name; where name ~ "Square Enix" | slug = ("square-enix","square-enix--1","square-enix--2") | name ~ "_q__r_ ___x"; limit 500;',
    );
    expect(gameCalls(mock.calls).map((c) => c.body)).toEqual([
      "where franchise = (452) | franchises = (452);",
      "where involved_companies.company = (26);",
    ]);
  });

  test("a name that matches nothing throws with close names, before the games query", async () => {
    const mock = namesApi();
    const igdb = testClient(mock.fetch);
    const error = await igdb.games
      .where((g) => and(g.platforms.named("PlayStation 6", "Switch"), g.genres.named("Strategy")))
      .execute()
      .catch((e: unknown) => e);
    expect((error as NotFoundError).message).toBe(
      'No platform named "PlayStation 6". Did you mean "PlayStation 5" or "PlayStation"? ' +
        'No genre named "Strategy". Did you mean "Real Time Strategy (RTS)"?',
    );
    expect((error as NotFoundError).suggestions).toEqual([
      "PlayStation 5",
      "PlayStation",
      "Real Time Strategy (RTS)",
    ]);
    const franchise = await igdb.games
      .where((g) => g.franchises.named("Witcher"))
      .execute()
      .catch((e: unknown) => e);
    // The franchises with the most games first.
    expect((franchise as NotFoundError).suggestions).toEqual(["The Witcher", "Witcher Fan Games"]);
    expect(gameCalls(mock.calls)).toHaveLength(0);
  });

  test("a misspelled name throws with the one it is close to, in every kind of table", async () => {
    const igdb = testClient(namesApi().fetch);
    const suggestions = async (query: PromiseLike<unknown>) => {
      const error = await Promise.resolve(query).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(NotFoundError);
      return (error as NotFoundError).suggestions;
    };
    const { games } = igdb;
    expect(await suggestions(games.where((g) => g.platforms.named("Swicth")))).toEqual(["Nintendo Switch"]);
    expect(await suggestions(games.where((g) => g.platforms.named("PS4")))).toEqual([
      "PlayStation",
      "PlayStation 5",
    ]);
    expect(await suggestions(games.where((g) => g.genres.named("Role playing")))).toEqual([
      "Role-playing (RPG)",
    ]);
    expect(await suggestions(games.where((g) => g.franchises.named("The Witchr")))).toEqual(["The Witcher"]);
    expect(await suggestions(games.where((g) => g.franchises.named("Pokemn")))).toEqual(["Pokémon"]);
  });

  test("a table read whole suggests names for ten wrong ones at most too", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `Nintendo Swtch${i}`);
    const error = await testClient(namesApi().fetch)
      .games.where((g) => g.platforms.named(...names))
      .execute()
      .catch((e: unknown) => e);
    const { message } = error as NotFoundError;
    expect(message.match(/Did you mean "Nintendo Switch"\?/g)).toHaveLength(10);
    for (const name of names) expect(message).toContain(`"${name}"`);
  });

  test("close games are the best rated ones first", async () => {
    const mock = relationalFake({
      games: [
        { id: 1, name: "Doom Fan Game", total_rating_count: 2 },
        { id: 2, name: "Doom Eternal", total_rating_count: 900 },
        { id: 3, name: "Doom II", total_rating_count: 700 },
        { id: 4, name: "Doom Unrated" },
      ],
    });
    const error = await testClient(mock.fetch)
      .games.where((g) => g.parent_game.named("Doom"))
      .execute()
      .catch((e: unknown) => e);
    expect((error as NotFoundError).message).toBe(
      'No game named "Doom". Did you mean "Doom Eternal", "Doom II", "Doom Fan Game" or "Doom Unrated"?',
    );
    expect(mock.calls[1]?.body).toContain("sort total_rating_count desc; limit 500;");
  });

  test("the closest is first however known the others are, without the far ones, five at most", async () => {
    const suggested = async (typed: string, ...names: string[]) => {
      // The last ones are the best known.
      const games = names.map((name, i) => ({ id: i + 1, name, total_rating_count: i * 100 }));
      const error = await testClient(relationalFake({ games }).fetch)
        .games.where((g) => g.parent_game.named(typed))
        .execute()
        .catch((e: unknown) => e);
      return (error as NotFoundError).suggestions;
    };
    expect(await suggested("Zelds", "Zelda", "Zeldas Quest")).toEqual(["Zelda", "Zeldas Quest"]);
    // One letter away, and four.
    expect(await suggested("The Legend of Zelds", "The Legend of Zelda", "The Legend of Zorro")).toEqual([
      "The Legend of Zelda",
    ]);
    const doom = [1, 2, 3, 4, 5, 6].map((n) => `Doom ${n}`);
    expect(await suggested("Doom", ...doom)).toEqual(doom.slice(1).reverse());
  });

  test("names that match nothing are told in the order of the query, whichever table is read first", async () => {
    const igdb = testClient(namesApi().fetch);
    // The genres are in the cache from here on: they answer before the platforms.
    await igdb.games.where((g) => g.genres.named("RPG"));
    const error = await igdb.games
      .where((g) => and(g.platforms.named("Atari 2600"), g.genres.named("Baking")))
      .execute()
      .catch((e: unknown) => e);
    expect((error as NotFoundError).message).toBe('No platform named "Atari 2600". No genre named "Baking"');
    expect((error as NotFoundError).endpoint).toBe("platforms");
  });
});
