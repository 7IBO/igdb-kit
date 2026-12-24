"use client";
import { useState } from "react";
import { dateBegun, dateText, dayOf, daySeconds, notDate } from "@/lib/ops";
import { saidBy } from "./error-line";

/** What is wrong with a text: while it is typed only what no more typing can make a date, else all of it. */
const fault = (text: string, typing: boolean) =>
  !text || daySeconds(text) !== null || (typing && dateBegun(text)) ? null : notDate(text);

/**
 * One date, or the two of "between", typed as igdb-kit takes them, year
 * first: the same text in the field and in the code, whatever the browser's
 * language. A date half typed is in the field and has no value yet.
 */
export function DateInputs({
  name,
  values,
  two,
  error,
  onChange,
  onError,
}: {
  /** The field of the condition. */
  name: string;
  /** Seconds since 1970, "" for a date not given yet. */
  values: string[];
  two: boolean;
  /** The id of the line that says what is wrong. */
  error?: string;
  onChange: (v: string[]) => void;
  onError: (e: string | null) => void;
}) {
  const [texts, setTexts] = useState(() => (two ? [0, 1] : [0]).map((i) => dayOf(values[i] ?? "")));
  const say = (of: string[], typing?: number) =>
    onError(of.map((t, i) => fault(t, i === typing)).find(Boolean) ?? null);
  const type = (i: number, typed: string) => {
    const next = texts.map((t, at) => (at === i ? dateText(typed.trim()) : t));
    setTexts(next);
    say(next, i);
    onChange(next.map((t) => String(daySeconds(t) ?? "")));
  };
  const date = (i: number, label: string) => (
    <input
      className="date"
      aria-label={`${name} ${label}, year-month-day`}
      placeholder="2024-01-01"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      value={texts[i]}
      onChange={(e) => type(i, e.target.value)}
      onBlur={() => texts[i] && say(texts)}
      // Enter asks for the answer: a date half typed says so, rather than leave the query.
      onKeyDown={(e) => e.key === "Enter" && texts[i] && say(texts)}
      {...saidBy(texts.some((t) => fault(t, false)) && !fault(texts[i] ?? "", false) ? undefined : error)}
    />
  );
  return (
    <div className="val gap-2">
      {date(0, two ? "from" : "date")}
      {two && (
        <>
          <span className="text-muted-foreground">to</span>
          {date(1, "to, excluded")}
        </>
      )}
    </div>
  );
}
