---
"igdb-kit": patch
---

Installing igdb-kit takes half the space: 2.6 MB instead of 5.1.

The package no longer holds the source maps of its own code, which only served to debug igdb-kit itself, nor a second copy of that code for `npx igdb-kit mcp`.

A page that takes one function of `igdb-kit/game` gets less code too with Vite 8 or esbuild, which kept 3 KB of tables that it does not read. `releaseDate()` alone takes 2.6 KB, compressed, instead of 5.8.
