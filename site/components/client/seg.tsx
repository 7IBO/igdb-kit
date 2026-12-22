"use client";
import { Minus, Plus } from "./icons";
import { useState } from "react";

/** A choice between a few values, shown side by side: a radio group. */
export function Seg<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n][0]);
    (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="seg" role="radiogroup" aria-label={label} aria-disabled={disabled || undefined}>
      {options.map(([v, l], i) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          tabIndex={v === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(v)}
          onKeyDown={(e) => move(e, i)}
        >
          <span>{l}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A number with − and +. The text can be cleared and retyped freely; it is
 * read when it is a number, and put back to the last good value on leaving.
 */
export function Stepper({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  label,
  decimals,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  decimals?: boolean;
  disabled?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.max(min, max === undefined ? n : Math.min(max, n));
  const ok = decimals ? /^-?\d+(\.\d+)?$/ : /^-?\d+$/;
  return (
    <div className="stepper" aria-disabled={disabled || undefined}>
      <button
        type="button"
        disabled={disabled || value <= min}
        aria-label={`Less ${label}`}
        onClick={() => onChange(clamp(value - step))}
      >
        <Minus />
      </button>
      <input
        aria-label={label}
        inputMode={decimals ? "decimal" : "numeric"}
        disabled={disabled}
        value={text ?? String(value)}
        onChange={(e) => {
          setText(e.target.value);
          if (ok.test(e.target.value)) onChange(clamp(Number(e.target.value)));
        }}
        onBlur={() => setText(null)}
      />
      <button
        type="button"
        disabled={disabled || (max !== undefined && value >= max)}
        aria-label={`More ${label}`}
        onClick={() => onChange(clamp(value + step))}
      >
        <Plus />
      </button>
    </div>
  );
}
