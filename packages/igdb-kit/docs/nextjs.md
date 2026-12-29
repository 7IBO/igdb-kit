# Next.js

A page for each game, rendered on the server and kept for a day: IGDB is asked once, whatever the number of visits. The code is for the App Router of Next.js 16.3 or later.

## The key

Put the client id and the secret of [your Twitch application](raw-api.md#get-a-key) in `.env.local`:

```sh
# .env.local
TWITCH_CLIENT_ID=…
TWITCH_CLIENT_SECRET=…
```

That file is for your computer: online, give both names to your host, for the build too. Never start them with `NEXT_PUBLIC_`: Next.js would send them to the browser.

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

Import this one everywhere: it holds the token and the rate limit. On [Cloudflare Workers](frameworks.md#cloudflare-workers), create it inside each request instead.

## A game, asked once a day

```ts
// lib/games.ts
import { imageUrl } from "igdb-kit";
import { cacheLife } from "next/cache";
import { igdb } from "./igdb";

export async function getGame(slug: string) {
  "use cache";
  cacheLife("days");
  const game = await igdb.games
    .select("name", "summary", "cover.image_id")
    .where((g) => g.slug.eq(slug))
    .first();
  return game && { ...game, coverUrl: imageUrl(game.cover?.image_id, "cover_big") };
}
```

The slug is the end of the game's address on igdb.com, such as `the-witcher-3-wild-hunt`.

The page is kept with two options, which `create-next-app` writes:

```ts
// next.config.ts
import type { NextConfig } from "next";

export default {
  cacheComponents: true,
  partialPrefetching: true, // without it, the answer is kept, but not the page
} satisfies NextConfig;
```

An older app without them leaves out `"use cache"` and `cacheLife("days")`, and exports one line from the page below:

```ts
export const revalidate = 86400; // in seconds, a day
```

## The page

```tsx
// app/games/[slug]/page.tsx
import Image from "next/image";
import { notFound } from "next/navigation";
import { getGame } from "@/lib/games";

export const generateStaticParams = () => [{ slug: "the-witcher-3-wild-hunt" }];

export default async function Page({ params }: PageProps<"/games/[slug]">) {
  const { slug } = await params;
  const game = await getGame(slug);
  if (!game) notFound();

  return (
    <main>
      {game.coverUrl && (
        <Image
          src={game.coverUrl}
          alt=""
          width={264}
          height={352}
          loading="eager"
          unoptimized
        />
      )}
      <h1>{game.name}</h1>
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

The build asks IGDB for the game that `generateStaticParams` names, and stops if IGDB fails. That line also makes Next.js keep the page of every other game, from its first visit. Without it, `"use cache"` keeps the answer alone, in the memory of one server: on a serverless host such as Vercel, it is soon gone.

With `cacheComponents`, the first visitor sees `loading.tsx` at once, while IGDB is asked. The status is already sent by then: a game that does not exist answers 200 that time, with `noindex`, then 404.

`unoptimized` keeps IGDB's file, which is already at the right size: Next.js does not resize it again, and `next.config.ts` needs no image domain. `loading="eager"` asks for the cover at once, as it is at the top of the page.

To show more, add fields to the `select()` of `lib/games.ts`, and call the functions of [A game page](display.md) in the page. A page that reads the visitor's language from `headers()` is made again at each visit: `"use cache"` still keeps the answer, and an older app adds `.cache()` to the query.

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

- [A game page](display.md): the date for the visitor's country, the stores, the age rating, the best image
- [Finding games](finding-games.md): a search box, with `searchAll()` in a route of your app
- [In production](production.md): how long a visitor waits when IGDB fails, and [on Vercel](production.md#serverless), one token for every instance
- [Frameworks](frameworks.md): the same in Nuxt, SvelteKit, Astro and others
