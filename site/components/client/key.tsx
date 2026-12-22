"use client";
import { useEffect, useRef, useState } from "react";
import { type Creds, RELAY, readCreds, writeCreds } from "@/lib/creds";
import { Lock } from "./icons";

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
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id.trim() || !secret.trim()) return;
    writeCreds({ id: id.trim(), secret: secret.trim() });
    setSecret("");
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
        <Lock />
        <span>{creds ? "Your Twitch key" : "Docs key"}</span>
      </button>
      {open && (
        <div className="pop key-pop" role="dialog" aria-label="The key Try it uses">
          {creds ? (
            <>
              <b>Your Twitch key</b>
              <p>
                Client ID {creds.id.slice(0, 6)}…, kept in this tab only and sent to the docs relay with each
                Try it. Closing the tab forgets it.
              </p>
              <button type="button" className="btn" onClick={() => writeCreds(null)}>
                Forget it and use the docs key
              </button>
            </>
          ) : (
            <form onSubmit={save}>
              <b>{RELAY ? "Docs key" : "No docs key on this server"}</b>
              <p>
                {RELAY
                  ? "Nothing to enter: Try it goes through the docs relay with one key shared by every visitor, so its limits are shared too. Your own key gives you your own limits."
                  : "This server has no Twitch key, so Try it answers from the captured sample. Enter your own key to ask IGDB."}
              </p>
              <label className="fl">
                Client ID
                <input
                  className="ctl"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <label className="fl">
                Client secret
                <input
                  className="ctl"
                  type="password"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <p className="fine">
                Kept in this tab only (sessionStorage) and sent to the relay, which asks Twitch for a token.
                Never stored on the server.
              </p>
              <button type="submit" className="btn primary" disabled={!id.trim() || !secret.trim()}>
                Use my key
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
