# Privacy

These docs have no account, no cookie, no audience measurement and no advertising.

Version of 30 December 2026.

## Who is responsible

Thibault Fayard, a private individual in France, who publishes these docs ([Legal notice](/legal)). On this page, "we" means this one person. Write to [hello@7ibo.dev](mailto:hello@7ibo.dev) about anything on this page. There is no data protection officer: the law does not require one here.

## What is processed, and why

| What | What for | Legal basis | How long |
|---|---|---|---|
| Your IP address, your browser and the addresses it asks for, in the host's logs, with the errors of our server. An address or an error can hold the name you look up, or the query shown on the page | Send you the pages, find what fails, stop abuse | Our legitimate interest: docs that work | 30 days at most |
| When a request fails because of these docs: the kind of error, its message reduced to known technical words, the files of code involved, the version of these docs, the kind of request (such as `/api/names`, without the rest of its address, or the name of the example that ran) and the time. No IP address, no address of a page and no key | Repair these docs | Our legitimate interest: docs that work | 30 days, then a summary until a year after the error last happened. What a ticket says of it is kept as long as the ticket |
| A hash of your IP address | Count your runs of Try it, the checks of your key and the names looked up for you, so that nobody uses up the docs key or the server's time | Our legitimate interest: docs that keep answering every visitor | In the server's memory only, until ten minutes after the last of these requests. The next one that reaches this server, from anyone, then erases it, and so does a restart |
| Your own Twitch key, if you enter one | Run your queries with it | Our legitimate interest: answer the queries you run | In your browser, until you close the tab. In the server's memory, a hash of the key, the token Twitch gives for it and the last queries it ran with their answers, until the server restarts at the latest |
| Your e-mail, if you write to us | Answer you | Our legitimate interest: answer whoever writes. For a request about your rights, a legal obligation | While we answer, then one year |

The last queries run on the docs key stay in the server's memory too, with their answers and nothing that says who ran them. IGDB receives your queries from our server, with nothing about you but the key you entered.

## Who else receives it

- Vercel Inc. (United States) hosts the docs and our administration tools, which receive the errors of our server.
- Neon, LLC, part of Databricks, Inc. (United States, with the data in Frankfurt, Germany): the database of our administration tools.
- Linear Orbit, Inc. (United States): our ticket tool. When an error needs work, we describe it there.
- Anthropic Ireland, Limited (Ireland) and Anthropic, PBC (United States): the assistant that helps us run these docs, which can read the host's logs, these errors and our tickets.
- Twitch Interactive, Inc. (United States), for IGDB: your IP address, your browser and the address of these docs when your browser loads an image of an answer, and your own key if you enter one.
- Spaceship, Inc. (United States) forwards the e-mail sent to hello@7ibo.dev.
- Google Ireland Limited (Ireland) and Google LLC (United States) hold the mailbox it arrives in.

A new error also sends an alert to our phone, through a service that gets the kind of error and the kind of request, and nothing about you.

Nothing is sold or used for advertising.

## Outside the European Union

Vercel and Google take part in the EU-US Data Privacy Framework, which the European Commission finds adequate ([list of certified companies](https://www.dataprivacyframework.gov/list)). For Neon, Linear, Spaceship and Anthropic, the transfer rests on the European Commission's standard contractual clauses. Their own texts say so: the data processing agreements of [Databricks](https://www.databricks.com/legal/dpa), Neon's parent company, of [Linear](https://linear.app/dpa) and of [Spaceship](https://www.spaceship.com/legal/data-processing-addendum/), and [Anthropic's privacy policy](https://www.anthropic.com/legal/privacy). With Twitch there is no safeguard but its own terms: it receives what the list above says, when an answer shows an image or when you enter your own key.

## Your rights

You can access your data, correct it, erase it and restrict its use. What our administration tools keep of an error does not say whose request it was: to find it, tell us when it happened.

Right to object: you can object at any time, on grounds relating to your situation, to processing based on our legitimate interest.

You can also leave instructions about your data after your death (French law of 6 January 1978, article 85).

Write to [hello@7ibo.dev](mailto:hello@7ibo.dev): we answer within a month, which the law allows us to extend by two months for a complex request. If you believe your rights are not respected, you can complain to the CNIL ([cnil.fr/en/plaintes](https://www.cnil.fr/en/plaintes)).

## What is required

Nothing, to read these docs or to run a query. Your own Twitch key is optional: without it, your queries run on the docs key. Three endpoints are the exception: they are closed to free keys, and answer only a key that IGDB has opened to them.

## Cookies

These docs set no cookie, so they ask for no consent. Your browser keeps three things, each because you asked for it:

- your own Twitch key (`igdb-kit-docs-key`), and whether Twitch refused it (`igdb-kit-docs-key-refused`), until you close the tab. The page sends the key to our server when you enter it, to check it with Twitch and IGDB, then with each query it runs and each name it looks up
- the language you chose for names (`igdb-kit-docs-names`), until you clear your browser's data. The page asks our server for the names in that language
- the tab you chose for the examples, fetch, Apicalypse or curl (`igdb-kit-docs-code`), until you choose igdb-kit again or clear your browser's data

No decision about you is made on automated processing alone.

## Changes

The date at the top of this page is the date of this version. A version that changes what is kept, or who receives it, carries a new date.
