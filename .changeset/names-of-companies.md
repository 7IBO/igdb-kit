---
"igdb-kit": minor
---

`companyFields()` and `franchiseFields()` bring the names of the companies and of the franchises, where they brought their ids.

igdb-kit names a genre or a language from its id, and has no list of companies to do so. `companies(game).developers` now gives `[{ id: 908, name: "CD Projekt RED" }]`, where it gave `[908]`. The fields you name come instead of the name, as before: `companyFields("name", "logo.image_id")`.

`searchAll()` with `companyFields()` now sends two requests, one for the hits, then one for their companies.

Breaking changes:

- After `companyFields()` or `franchiseFields()` without a field, `companies()` and `franchisesOf()` give objects: read their `id`. TypeScript does not underline one in a text, such as `/company/${developer}`. For the ids alone, select the fields themselves: `"involved_companies.company"` and its roles, or `"franchise"` and `"franchises"`.
