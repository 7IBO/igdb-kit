"use client";
import { useEffect, useState } from "react";
import { type Creds, isRefused, readCreds, writeCreds } from "@/lib/creds";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Eye, KeyIcon } from "./icons";

/**
 * Which key answers Try it, kept in the top bar: it concerns every request
 * of the reference, so it does not push the code down on each page.
 */
export function KeyButton() {
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<Creds>(null);
  const [refused, setRefused] = useState(false);
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => {
      setCreds(readCreds());
      setRefused(isRefused());
    };
    const show = () => setOpen(true);
    sync();
    window.addEventListener("igdb-kit-docs-key", sync);
    window.addEventListener("igdb-kit-docs-key-open", show);
    return () => {
      window.removeEventListener("igdb-kit-docs-key", sync);
      window.removeEventListener("igdb-kit-docs-key-open", show);
    };
  }, []);
  const [show, setShow] = useState(false);
  // The key is tried once before it is kept: a wrong one is said here, not
  // on the next Try it.
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = { id: id.trim(), secret: secret.trim() };
    if (!c.id || !c.secret || checking) return;
    setChecking(true);
    setProblem(null);
    try {
      const res = await fetch("/api/key", {
        method: "POST",
        headers: { "x-igdb-client-id": c.id, "x-igdb-client-secret": c.secret },
      });
      const a = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!a?.ok) return setProblem(a?.message ?? "The key could not be checked. Try again in a moment.");
      writeCreds(c);
      setId("");
      setSecret("");
      setShow(false);
      setOpen(false);
    } catch {
      setProblem("The key could not be checked. Try again in a moment.");
    } finally {
      setChecking(false);
    }
  };
  const mark = creds ? (refused ? " bad" : " on") : "";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className="key-btn"
        aria-label={
          creds
            ? `Key for Try it: your key${refused ? ", refused by Twitch" : ""}`
            : "Key for Try it: the docs key"
        }
      >
        {/* On a phone the label hides: the key icon stays, with a green mark
            once your own key answers. */}
        <span className="key-ic">
          <KeyIcon />
          {creds && <span className={`dot${mark}`} aria-hidden />}
        </span>
        <span className="key-txt">{creds ? "Your key" : "Docs key"}</span>
      </PopoverTrigger>
      <PopoverContent align="end" title="Key for Try it">
        <div className="key-pop">
          <div className="key-head">
            <b className="max-[760px]:hidden">Key for Try it</b>
            <span className="key-state">
              <span className={`dot${mark}`} aria-hidden />
              {creds ? (
                <>
                  {refused ? "Refused by Twitch: your key" : "Your key"}, Client ID{" "}
                  <span className="mono">{creds.id.slice(0, 6)}…</span>
                </>
              ) : (
                "The docs key, shared by every visitor"
              )}
            </span>
          </div>
          <form onSubmit={save}>
            <p className="key-lead">
              {creds
                ? "Your key, your rate limits. Enter another to replace it."
                : "Your own Twitch application, for your own rate limits."}{" "}
              <a className="ext" href="https://dev.twitch.tv/console/apps" target="_blank" rel="noreferrer">
                Create a Twitch application
              </a>
            </p>
            <label className="fl" htmlFor="key-id">
              Client ID
            </label>
            <input
              id="key-id"
              className="ctl key-in mono"
              placeholder="From your Twitch application"
              value={id}
              onChange={(e) => setId(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <label className="fl" htmlFor="key-secret">
              Client secret
            </label>
            <div className="key-pw">
              <input
                id="key-secret"
                className="ctl key-in mono"
                type={show ? "text" : "password"}
                placeholder="Shown once, when you create it"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="key-eye"
                aria-label={show ? "Hide the secret" : "Show the secret"}
                aria-pressed={show}
                onClick={() => setShow((x) => !x)}
              >
                <Eye off={show} />
              </button>
            </div>
            <p className="key-fine">
              Kept in this tab until you close it. The docs server gets it when you enter it, then with each
              run and each name it looks up. It holds it in memory only, never on disk or in a log.
            </p>
            {problem && (
              <p className="key-bad" role="alert">
                {problem}
              </p>
            )}
            <div className="key-foot">
              {creds && (
                <button type="button" className="btn ghost" onClick={() => writeCreds(null)}>
                  Use the docs key
                </button>
              )}
              <button
                type="submit"
                className="btn primary"
                disabled={!id.trim() || !secret.trim() || checking}
              >
                {checking ? "Checking the key" : creds ? "Replace my key" : "Use my key"}
              </button>
            </div>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  );
}
