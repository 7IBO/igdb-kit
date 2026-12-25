// Loaded before a program that is given no key: whatever it calls, and whatever
// it calls it with, goes to the relay on this machine (relay.ts).
import http from "node:http";
import https from "node:https";

const relay = new URL(process.env.RELAY ?? "");
const { fetch: send } = globalThis;

globalThis.fetch = ((asked: string | URL | Request, init?: RequestInit) => {
  const { pathname, search } = new URL(asked instanceof Request ? asked.url : asked);
  const to = new URL(pathname + search, relay);
  return asked instanceof Request ? send(new Request(to, asked), init) : send(to, init);
}) as typeof fetch;

// What axios sends with.
https.request = ((options: http.RequestOptions, answered: (res: http.IncomingMessage) => void) =>
  http.request(
    {
      ...options,
      protocol: "http:",
      host: relay.hostname,
      hostname: relay.hostname,
      port: relay.port,
      agent: undefined,
    },
    answered,
  )) as typeof https.request;
