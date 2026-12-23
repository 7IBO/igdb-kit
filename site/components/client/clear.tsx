"use client";
import { Close } from "./icons";

/** The cross of a search box that holds words: it empties the box and leaves the cursor in it. */
export function Clear({ of, onClear }: { of: string; onClear: () => void }) {
  if (!of) return null;
  return (
    <button
      type="button"
      className="clear"
      aria-label="Clear"
      // The box keeps the focus, and a phone its keyboard.
      onPointerDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.currentTarget.parentElement?.querySelector("input")?.focus();
        onClear();
      }}
    >
      <Close />
    </button>
  );
}
