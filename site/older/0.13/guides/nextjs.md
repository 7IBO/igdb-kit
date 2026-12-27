# Next.js

A page for each game, rendered on the server, that asks IGDB once a day. The code is for the App Router of Next.js 16.

## The key

Put the client id and the secret of [your Twitch application](/guides/raw-api#get-a-key) in `.env.local`:

```sh
# .env.local
TWITCH_CLIENT_ID=…
TWITCH_CLIENT_SECRET=…
```

Never start these names with `NEXT_PUBLIC_`: Next.js would send them to the browser.

## One client for the app

```ts
// lib/igdb.ts
import "server-only"; // the build fails if the browser would get this file
import { createIGDB } from "igdb-kit";

export const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});
```

Import this one everywhere: it holds the token and the rate limit. On [Cloudflare Workers](/guides/frameworks#cloudflare-workers), create it inside each request instead.

## A game, asked once a day

```ts
// lib/games.ts
import { companyFields, releaseDateFields } from "igdb-kit/game";
import { cacheLife } from "next/cache";
import { igdb } from "./igdb";

export async function getGame(slug: string) {
  "use cache";
  cacheLife("days");
  return igdb.games
    .select(
      "name",
      "summary",
      "cover.image_id",
      ...companyFields("name"),
      ...releaseDateFields(),
    )
    .where((g) => g.slug.eq(slug))
    .first();
}
```

The slug is the end of the game's address on igdb.com, such as `the-witcher-3-wild-hunt`.

`"use cache"` works with `cacheComponents: true` in `next.config.ts`, which `create-next-app` writes. An older app leaves these two lines out, and exports two others from the page:

```ts
export const revalidate = 86400; // in seconds, a day
export const generateStaticParams = () => []; // each page is rendered at its first visit
```

## The page

```tsx
// app/games/[slug]/page.tsx
import { imageUrl } from "igdb-kit";
import { companies, formatReleaseDate, releaseDate } from "igdb-kit/game";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getGame } from "@/lib/games";

export default async function Page({ params }: PageProps<"/games/[slug]">) {
  const { slug } = await params;
  const game = await getGame(slug);
  if (!game) notFound();

  const cover = imageUrl(game.cover?.image_id, "cover_big");
  const release = releaseDate(game, { locale: "en-US" });
  return (
    <main>
      {cover && <Image src={cover} alt="" width={264} height={352} unoptimized />}
      <h1>{game.name}</h1>
      <p>{companies(game).developers.map((studio) => studio.name).join(", ")}</p>
      {release && <p>{formatReleaseDate(release, { locale: "en-US" })}</p>}
      <p>{game.summary}</p>
    </main>
  );
}
```

```tsx
// app/games/[slug]/loading.tsx
export default function Loading() {
  return <p>Loading…</p>;
}
```

`unoptimized` keeps IGDB's file, which is already at the right size: Next.js does not resize it again, and `next.config.ts` needs no image domain.

## An answer that must be fresh

Leave out `"use cache"`, and start the component with `await connection()`: it then asks IGDB at every visit. Without this line, an older app asks once, when it is built. Inside `<Suspense>`, the rest of the page does not wait for it:

```tsx
// app/page.tsx
import { PopularityType } from "igdb-kit";
import { connection } from "next/server";
import { Suspense } from "react";
import { igdb } from "@/lib/igdb";

async function PlayedNow() {
  await connection();
  const top = await igdb.games
    .select("name")
    .limit(10)
    .popular(PopularityType.IGDBPlaying);
  return <ol>{top.map(({ game }) => <li key={game.id}>{game.name}</li>)}</ol>;
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <PlayedNow />
    </Suspense>
  );
}
```

## Next

- [A game page](/guides/display): the date for the visitor's country, the stores, the age rating, the best image
- [Finding games](/guides/finding-games): a search box, with `searchAll()` in a route of your app
- [In production, serverless](/guides/production#serverless): on Vercel, one token for every instance
- [Frameworks](/guides/frameworks): the same in Nuxt, SvelteKit, Astro and others
