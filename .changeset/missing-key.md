---
"igdb-kit": minor
---

A missing key says so as the client is created, and a refused one says where to look.

A client without its `clientId` was created all the same, and each query then failed on Twitch's `invalid client`. It throws an `AuthError` at once, as it did without a secret, and says what is missing and how to get it. So does a key that is no text, such as a promise that is not awaited.

A key that Twitch refuses comes with Twitch's own words, `Twitch refused the key (403, invalid client secret)`, and the page to compare it with. A refused `accessToken` says that it has expired, or belongs to another `clientId`. When a proxy or a firewall answers in Twitch's place, the message says that instead of blaming the key.

Spaces and line breaks around a key are left out. A key read from a file often ends with one, and Twitch refused it.

Breaking changes:

- `createIGDB({ clientId: "", clientSecret })` throws. In a test that never reaches Twitch, give it any text.
