"use client";
export function Seg<T extends string>({ options, value, onChange, label, disabled }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <div className="seg" role="tablist" aria-label={label} aria-disabled={disabled || undefined}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} disabled={disabled} onClick={() => onChange(v)}>
          <span>{l}</span>
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max, step = 1, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; label: string }) {
  const clamp = (n: number) => Math.max(min, max === undefined ? n : Math.min(max, n));
  return (
    <div className="stepper">
      <button type="button" aria-label={`Less ${label}`} onClick={() => onChange(clamp(value - step))}>−</button>
      <input aria-label={label} inputMode="numeric" value={value} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); if (!Number.isNaN(n)) onChange(clamp(n)); }} />
      <button type="button" aria-label={`More ${label}`} onClick={() => onChange(clamp(value + step))}>+</button>
    </div>
  );
}
