---
"igdb-kit": patch
---

The package ships its guides (`docs/*.md`) and an `llms.txt` that lists them, so that an assistant reading `node_modules/igdb-kit` finds them without GitHub. `docs/client.md` now names `memoryTokenStore()`, `sharedLimiter()`, `LocalLimiter`, `RedisLimiter` and `redisCommand()`.
