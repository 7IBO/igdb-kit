import { describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../../src/mcp/cli.ts", import.meta.url));

/** The command, with nothing in its environment but `env`, and `input` as what the assistant sends. */
async function run(args: string[], env: Record<string, string> = {}, input = "") {
  const child = Bun.spawn([process.execPath, CLI, ...args], {
    env,
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { out, err, code };
}

describe("igdb-kit mcp", () => {
  test("without its key, it says which variable is missing and where to write it", async () => {
    const said = (missing: string) =>
      `igdb-kit mcp got no ${missing}: write them in the "env" of this server, as in ` +
      "https://igdb-kit.7ibo.dev/guides/mcp#to-read-igdb-the-mcp-server\n";
    const cases: [Record<string, string>, string][] = [
      [{}, "TWITCH_CLIENT_ID and no TWITCH_CLIENT_SECRET"],
      [{ TWITCH_CLIENT_ID: " ", TWITCH_CLIENT_SECRET: "\n" }, "TWITCH_CLIENT_ID and no TWITCH_CLIENT_SECRET"],
      [{ TWITCH_CLIENT_ID: "id" }, "TWITCH_CLIENT_SECRET"],
      [{ TWITCH_CLIENT_SECRET: "secret" }, "TWITCH_CLIENT_ID"],
    ];
    const results = await Promise.all(cases.map(([env]) => run(["mcp"], env)));
    expect(results).toEqual(cases.map(([, missing]) => ({ out: "", err: said(missing), code: 1 })));
  });

  test("a key that no one can have is said in a line, without the code it comes from", async () => {
    const { out, err, code } = await run(["mcp"], {
      TWITCH_CLIENT_ID: "s3\ncret",
      TWITCH_CLIENT_SECRET: "secret",
    });
    expect({ out, err, code }).toEqual({
      out: "",
      err: "igdb-kit mcp: createIGDB(): clientId holds a line break or a letter that no key has\n",
      code: 1,
    });
  });

  test("with it, it answers over stdio and stops with its input", async () => {
    const initialize = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
    };
    const { out, err, code } = await run(
      ["mcp"],
      { TWITCH_CLIENT_ID: "id\n", TWITCH_CLIENT_SECRET: "secret" },
      `${JSON.stringify(initialize)}\n`,
    );
    expect(err).toBe("");
    expect(code).toBe(0);
    expect(JSON.parse(out)).toMatchObject({
      jsonrpc: "2.0",
      id: 1,
      result: { serverInfo: { name: "igdb-kit" } },
    });
  });

  test("any other command shows how to run it", async () => {
    const [none, help, other] = await Promise.all([run([]), run(["--help"]), run(["start"])]);
    expect(none.err).toStartWith("Usage: igdb-kit mcp ");
    expect([none.code, help.code, other.code]).toEqual([0, 0, 1]);
    expect(other.err).toBe(none.err);
  });
});
