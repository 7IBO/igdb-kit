"use client";
import { useEffect, useRef, useState } from "react";
import { type Creds, RELAY, readCreds, writeCreds } from "@/lib/creds";
import { Eye } from "./icons";

/**
 * Which key answers Try it, kept in the top bar: it concerns every request
 * of the reference, so it does not push the code down on each page.
 */
export function KeyButton() {
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<Creds>(null);
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => setCreds(readCreds());
    sync();
    window.addEventListener("igdb-kit-docs-key", sync);
    return () => window.removeEventListener("igdb-kit-docs-key", sync);
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const [show, setShow] = useState(false);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id.trim() || !secret.trim()) return;
    writeCreds({ id: id.trim(), secret: secret.trim() });
    setId("");
    setSecret("");
    setShow(false);
    setOpen(false);
  };
  return (
    <div className="keyw" ref={root}>
      <button
        type="button"
        className="key-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <span className={`dot${creds ? " on" : ""}`} aria-hidden />
        <span className="key-txt">{creds ? "Your key" : "Docs key"}</span>
      </button>
      {open && (
        <div className="pop key-pop" role="dialog" aria-labelledby="key-h">
          <div className="key-head">
            <b id="key-h">Key for Try it</b>
            <span className="key-state">
              <span className={`dot${creds ? " on" : ""}`} aria-hidden />
              {creds ? (
                <>
                  Your key, Client ID <span className="mono">{creds.id.slice(0, 6)}…</span>
                </>
              ) : RELAY ? (
                "The docs key, shared by every visitor"
              ) : (
                "No key: Try it answers from the sample"
              )}
            </span>
          </div>
          <form onSubmit={save}>
            <p className="key-lead">
              {creds
                ? "Requests use your key and your own rate limits. Enter another one to replace it."
                : "Use your own Twitch app to get your own rate limits."}{" "}
              <a className="ext" href="https://dev.twitch.tv/console/apps" target="_blank" rel="noreferrer">
                Create a Twitch app
              </a>
            </p>
            <label className="fl" htmlFor="key-id">
              Client ID
            </label>
            <input
              id="key-id"
              className="ctl key-in mono"
              placeholder="From your Twitch app"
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
            <p className="key-fine">Kept in this tab only and forgotten when you close it. Never stored on the server.</p>
            <div className="key-foot">
              {creds && (
                <button type="button" className="btn ghost" onClick={() => writeCreds(null)}>
                  Use the docs key
                </button>
              )}
              <button type="submit" className="btn primary" disabled={!id.trim() || !secret.trim()}>
                {creds ? "Replace my key" : "Use my key"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
