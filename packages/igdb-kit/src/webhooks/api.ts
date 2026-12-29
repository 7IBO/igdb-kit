import { IGDBError } from "../core/errors";
import type { EndpointName } from "../generated/schema";
import type { ExecuteOptions, RawResponse } from "../query/query";

export type WebhookOperation = "create" | "update" | "delete";

const OPERATIONS: Record<number, WebhookOperation> = { 0: "create", 1: "delete", 2: "update" };

/** A webhook registered on IGDB. */
export interface Webhook {
  /** Its id at IGDB. */
  id: number;
  /** Where IGDB sends the deliveries. */
  url: string;
  /** The change it reports. */
  operation: WebhookOperation;
  /** IGDB deactivates a webhook after 5 failed deliveries; registering it again reactivates it. */
  active: boolean;
  /** Failed deliveries in a row. */
  retries: number;
  /** What IGDB sends back in the `X-Secret` header. */
  secret: string;
  /** When it was registered. */
  createdAt: Date;
  /** When it last changed. */
  updatedAt: Date;
}

interface RawWebhook {
  id: number;
  url: string;
  sub_category: number;
  active: boolean;
  number_of_retries: number;
  secret: string;
  created_at: number;
  updated_at: number;
}

function toWebhook(raw: RawWebhook): Webhook {
  return {
    id: raw.id,
    url: raw.url,
    operation: OPERATIONS[raw.sub_category] ?? "update",
    active: raw.active,
    retries: raw.number_of_retries,
    secret: raw.secret,
    createdAt: new Date(raw.created_at * 1000),
    updatedAt: new Date(raw.updated_at * 1000),
  };
}

/** @internal */
export type WebhookRequest = (
  method: "GET" | "POST" | "DELETE",
  path: string,
  body: string | undefined,
  options?: ExecuteOptions,
) => Promise<RawResponse>;

export interface RegisterWebhookOptions {
  /** Where IGDB will POST. Must answer 200 within 15 s. */
  url: string;
  /** Sent back in the `X-Secret` header of every delivery, so you can check it comes from IGDB. */
  secret: string;
  /** The change to report: one webhook per operation. */
  operation: WebhookOperation;
}

export interface EnsureWebhooksOptions<N extends EndpointName> {
  /** Base URL of your handler. `endpoint` and `operation` query parameters are added to it. */
  url: string;
  /** Sent back in the `X-Secret` header of every delivery, so you can check it comes from IGDB. */
  secret: string;
  /** Each of these endpoints with each of `operations`. Give `endpoints` or `routes`, not both. */
  endpoints?: readonly N[] | undefined;
  /** What to register for, with `endpoints` only. @defaultValue `["create", "update", "delete"]` */
  operations?: readonly WebhookOperation[] | undefined;
  /** The endpoint and operation pairs to register, such as a `webhookRouter()`'s `routes`. */
  routes?: readonly { readonly endpoint: N; readonly operation: WebhookOperation }[] | undefined;
}

/** Registers, lists and removes the webhooks of your Twitch application. */
export class Webhooks {
  /** @internal */
  constructor(private readonly request: WebhookRequest) {}

  /**
   * Registers a webhook. Registering the same URL and operation again returns the existing webhook
   * and reactivates it if IGDB had deactivated it.
   *
   * ```ts
   * const url = "https://example.com/igdb";
   * await igdb.webhooks.register("games", { url, secret, operation: "update" });
   * ```
   */
  async register(endpoint: EndpointName, options: RegisterWebhookOptions): Promise<Webhook> {
    const body = new URLSearchParams({ url: options.url, secret: options.secret, method: options.operation });
    const { data } = await this.request("POST", `${endpoint}/webhooks`, body.toString());
    return toWebhook(first(data));
  }

  /**
   * Registers every endpoint and operation on one handler, adding `?endpoint=…&operation=…` to its
   * URL.
   *
   * ```ts
   * const url = "https://example.com/igdb";
   * await igdb.webhooks.ensure({ url, secret, endpoints: ["games", "platforms"] });
   * ```
   *
   * Call it at startup: it is safe to run again, and brings back webhooks IGDB deactivated. With
   * `routes`, only those pairs are registered. It never removes a webhook: pairs registered before
   * and no longer wanted stay until `delete()`.
   *
   * It throws a `TypeError` when given both `endpoints` and `routes`, or neither, or `operations`
   * with `routes`. A pair given twice is registered once.
   */
  async ensure<N extends EndpointName>(options: EnsureWebhooksOptions<N>): Promise<Webhook[]> {
    const { endpoints, routes } = options;
    if ((endpoints === undefined) === (routes === undefined)) {
      throw new TypeError("webhooks.ensure(): give either endpoints or routes");
    }
    if (routes && options.operations) throw new TypeError("webhooks.ensure(): operations go with endpoints");
    const operations = options.operations ?? ["create", "update", "delete"];
    const all =
      routes ??
      (endpoints ?? []).flatMap((endpoint) => operations.map((operation) => ({ endpoint, operation })));
    const pairs = [...new Map(all.map((pair) => [`${pair.endpoint} ${pair.operation}`, pair])).values()];
    const jobs = pairs.map(({ endpoint, operation }) => {
      const url = new URL(options.url);
      url.searchParams.set("endpoint", endpoint);
      url.searchParams.set("operation", operation);
      return this.register(endpoint, { url: url.toString(), secret: options.secret, operation });
    });
    return Promise.all(jobs);
  }

  /**
   * Every webhook of your Twitch application, those IGDB deactivated included.
   *
   * ```ts
   * const off = (await igdb.webhooks.list()).filter((hook) => !hook.active);
   * ```
   */
  async list(): Promise<Webhook[]> {
    const { data } = await this.request("GET", "webhooks", undefined);
    return (data as RawWebhook[]).map(toWebhook);
  }

  /**
   * One webhook by its id, or null.
   *
   * ```ts
   * const hook = await igdb.webhooks.get(1234);
   * ```
   */
  async get(id: number): Promise<Webhook | null> {
    const { data } = await this.request("GET", `webhooks/${id}`, undefined);
    const raw = (data as RawWebhook[])[0];
    return raw && typeof raw === "object" ? toWebhook(raw) : null;
  }

  /**
   * Removes a webhook. Removing one that does not exist is not an error.
   *
   * ```ts
   * const all = await igdb.webhooks.list();
   * const old = all.filter((hook) =>
   *   hook.url.startsWith("https://old.example.com/"),
   * );
   * for (const hook of old) await igdb.webhooks.delete(hook.id);
   * ```
   */
  async delete(id: number): Promise<void> {
    await this.request("DELETE", `webhooks/${id}`, undefined);
  }

  /**
   * Asks IGDB to send the row `entityId` to the webhook now. Returns IGDB's report.
   *
   * ```ts
   * const report = await igdb.webhooks.test("games", hook.id, 1942);
   * ```
   */
  async test(endpoint: EndpointName, id: number, entityId: number): Promise<string> {
    const { data } = await this.request(
      "POST",
      `${endpoint}/webhooks/test/${id}?entityId=${entityId}`,
      undefined,
    );
    return typeof data === "string" ? data : JSON.stringify(data);
  }
}

function first(data: unknown): RawWebhook {
  const raw = Array.isArray(data) ? data[0] : data;
  if (!raw || typeof raw !== "object") throw new IGDBError("IGDB returned no webhook");
  return raw as RawWebhook;
}
