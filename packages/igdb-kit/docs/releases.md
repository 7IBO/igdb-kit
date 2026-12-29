# Release calendar

`releases()` gives the games that come out between two dates, one entry for each, in the order of their dates:

```ts
const january = await igdb.games
  .select("name", "slug", "cover.image_id")
  .where((g) => g.hypes.gte(5)) // at least 5 people follow it on IGDB
  .releases({ from: "2027-01-01", to: "2027-02-01" }); // up to 31 January

january[0]?.game.name; // "Armatus"
january[0]?.release; // { precision: "day", year: 2027, month: 1, day: 7, platform: 508, … }
```

`release` is the date to show, the most precise that IGDB has. `releases` lists them all, one for each platform and region.

A month of autumn 2026 has about 3,000 games, most of them unknown: the filter on `hypes` keeps about 100.

## A page for each month

This is Next.js, with [the client of the app](nextjs.md#one-client-for-the-app). The month is in the address, such as `/releases/2027-01`, and IGDB is asked once a day:

```ts
// lib/releases.ts
import { cacheLife } from "next/cache";
import { igdb } from "./igdb";

export async function releasesOf(month: string) {
  "use cache";
  cacheLife("days");
  const next = new Date(`${month}-01`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return igdb.games
    .select("name", "slug", "cover.image_id")
    .where((g) => g.hypes.gte(5))
    .releases({ from: `${month}-01`, to: next });
}
```

```tsx
// app/releases/[month]/page.tsx
import { notFound } from "next/navigation";
import { releasesOf } from "@/lib/releases";

export const generateStaticParams = () => [{ month: "2027-01" }];

export default async function Page({ params }: PageProps<"/releases/[month]">) {
  const { month } = await params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound();

  const entries = await releasesOf(month);
  const days = [...new Set(entries.map(({ release }) => release.day))]
    .sort((a, b) => (a ?? 32) - (b ?? 32)); // null, when the day is not known, goes last
  return days.map((day) => (
    <section key={day}>
      <h2>{day ?? "Day not known yet"}</h2>
      <ul>
        {entries
          .filter(({ release }) => release.day === day)
          .map(({ game }) => <li key={game.id}>{game.name}</li>)}
      </ul>
    </section>
  ));
}
```

Sometimes IGDB knows the month and not the day: `release.day` is then `null`, and the page needs a place for these games. The options of `next.config.ts`, `generateStaticParams`, and the `loading.tsx` to put beside this page are explained with [the page of a game](nextjs.md#a-game-asked-once-a-day).

For one line per game instead, [`formatReleaseDate()`](display.md#the-date) writes the date as far as IGDB knows it: “Jan 7, 2027”, “Jan 2027” or “Q1 2027”.

## Which dates count

| Option | What it changes |
|---|---|
| `platforms`, `regions` | Keep the dates of these platforms or regions. A worldwide date counts in every region |
| `match: "overlap"` | Takes the periods that only touch the window: “Q1 2027” and “2027” in January. Without it, a period counts when all of it is in the window |
| `precision: ["day"]` | Leaves out the dates that are not known to the day |
| `statuses` | Says which kinds of release to keep |

Offline and cancelled dates are left out unless `statuses` names them. Half of the dates have no status, and count: to leave out the early access and the betas, write `[ReleaseDateStatus.FullRelease, null]`, where `null` keeps them.

A release date is a day, not an hour. Pass a text such as `"2027-01-01"`, which is the same day everywhere, rather than midnight on your computer.

## What it costs

One request up to 500 dates, as for a month on PlayStation 5 or a year of one publisher. Two or three for a month on every platform. With heavy fields such as `*`, the first call takes more: igdb-kit then knows what a game weighs. Above 10,000 dates, `releases()` throws rather than give a part of them: read a year one month at a time.

A name in the filter, as in `.where((g) => g.publishedBy("Nintendo"))`, takes one more request the first time: igdb-kit then keeps the id of the company for a day.

## Next

- [A game page, the date](display.md#the-date): the date of one game, for the visitor's country and in their language
- [Popularity](popularity.md): which of these games people want to play
- [Local copy](local-copy.md): every date in your own database, to page through years
