# Companies

Who made a game, and in which role. Imported from `igdb-kit/game`.

In the guides: [Studios and stores](/guides/display#studios-and-stores).

## companies()

```ts
companies(game)
```

The companies of a game by role, each company once per role, in IGDB's order.

```ts
const game = await igdb.games
  .select(
    "involved_companies.company.name",
    "involved_companies.developer",
    "involved_companies.publisher",
    "involved_companies.porting",
    "involved_companies.supporting",
  )
  .findByIdOrThrow(1942);
companies(game).developers.map((c) => c.name); // ["CD Projekt RED"]
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `involved_companies[0].company.name` | WB Games | the first of 7, a publisher |
| `companies(game).developers[0]?.name` | CD Projekt RED | read by role, not by order |

A company can hold several roles (developer and publisher), sometimes split across two `involved_companies` rows. Empty lists mean IGDB lists none, which is the case for about half of all games.

**Select its fields** with `...companyFields(field?, ...more?)`. The fields `companies()` reads, to spread into `select()`: the role flags and the companies as ids, or with the fields you name (`companyFields("name")` selects `involved_companies.company.name`).

**Returns** `GameCompanies`:

| Key | Type | |
|---|---|---|
| `developers` | `array` | Studios that made the game. |
| `publishers` | `array` | Often several: one per region (WB Games, Bandai Namco, Spike Chunsoft... for The Witcher 3). |
| `porting` | `array` | Studios that ported the game to other platforms. |
| `supporting` | `array` | Studios that helped with development. |
