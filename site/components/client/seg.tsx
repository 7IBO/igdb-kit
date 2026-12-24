"use client";
import { NumberField } from "@base-ui/react/number-field";
import { saidBy } from "./error-line";
import { Minus, Plus } from "./icons";

/** A choice between a few values, shown side by side: a radio group. */
export function Seg<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: [T, string][];
  /** None before the first choice. */
  value: T | undefined;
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
    // Alt and an arrow is the browser's way back.
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n][0]);
    (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="seg" role="radiogroup" aria-label={label} aria-disabled={disabled || undefined}>
      {options.map(([v, l], i) => (
        // biome-ignore lint/a11y/useSemanticElements: a native radio cannot hold the sliding label's style nor keep one Tab stop here
        <button
          key={v}
          type="button"
          // The code chosen is marked before React comes (lib/way.ts).
          data-tab={v}
          suppressHydrationWarning
          role="radio"
          aria-checked={v === value}
          tabIndex={v === (value ?? options[0]?.[0]) ? 0 : -1}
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
 * A number with − and +, on Base UI's number field: typing, the arrows
 * (Shift for ten), clamping to min and max, and the last good value put
 * back on leaving, all handled by the library.
 */
export function Stepper({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  label,
  disabled,
  error,
}: {
  value: number | null;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  disabled?: boolean;
  /** The id of the line that says what is wrong with it. */
  error?: string;
}) {
  return (
    <NumberField.Root
      value={value}
      onValueChange={(n) => n != null && onChange(n)}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      format={{ maximumFractionDigits: 0, useGrouping: false }}
    >
      <NumberField.Group className="stepper" aria-disabled={disabled || undefined}>
        <NumberField.Decrement aria-label={`Less ${label}`}>
          <Minus />
        </NumberField.Decrement>
        <NumberField.Input aria-label={label} {...saidBy(error)} />
        <NumberField.Increment aria-label={`More ${label}`}>
          <Plus />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}
