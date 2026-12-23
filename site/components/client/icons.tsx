// biome-ignore-all lint/a11y/noSvgWithoutTitle: every icon is aria-hidden, the button around it has the name
const P = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
export const Copy = () => (
  <svg {...P}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h8" />
  </svg>
);
export const Check = () => (
  <svg {...P}>
    <path d="m5 12 5 5 9-10" />
  </svg>
);
export const Find = () => (
  <svg {...P}>
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.5-4.5" />
  </svg>
);
export const Play = () => (
  <svg {...P} width={12} height={12} fill="currentColor" stroke="none">
    <path d="M7 4v16l13-8z" />
  </svg>
);
export const Menu = () => (
  <svg {...P} width={18} height={18}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);
export const Lines = () => (
  <svg {...P} width={14} height={14}>
    <path d="M4 6h16M4 12h10M4 18h13" />
  </svg>
);
export const Hub = () => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.34-1.28-1.7-1.28-1.7-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.26 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
);
export const Close = () => (
  <svg {...P} width={14} height={14}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const Chevron = ({ open = false, back = false }: { open?: boolean; back?: boolean }) => (
  <svg
    {...P}
    width={12}
    height={12}
    strokeWidth={2}
    style={{
      transform: open ? "rotate(90deg)" : back ? "rotate(180deg)" : undefined,
      transition: "transform .15s",
    }}
  >
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const Down = ({ className = "chev" }: { className?: string }) => (
  <svg {...P} width={14} height={14} strokeWidth={2} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
/** Beside the title of a column a click sorts: an arrow on the one in order, both ways on the others. */
export const SortedBy = ({ way }: { way?: "up" | "down" }) => (
  <svg {...P} width={12} height={12} strokeWidth={2} data-way={way}>
    <path
      d={
        way === "up"
          ? "M12 19V5m-6 6 6-6 6 6"
          : way === "down"
            ? "M12 5v14m6-6-6 6-6-6"
            : "m8 9 4-4 4 4M8 15l4 4 4-4"
      }
    />
  </svg>
);
export const Eye = ({ off = false }: { off?: boolean }) => (
  <svg {...P}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="m4 4 16 16" />}
  </svg>
);
export const Plus = () => (
  <svg {...P} width={14} height={14} strokeWidth={2}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const Minus = () => (
  <svg {...P} width={14} height={14} strokeWidth={2}>
    <path d="M5 12h14" />
  </svg>
);
export const KeyIcon = () => (
  <svg {...P}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="m10.7 12.3 9.3-9.3M17 6l3 3M14.5 8.5l2 2" />
  </svg>
);
export const Fold = ({ open = false }: { open?: boolean }) => (
  <svg {...P}>{open ? <path d="m7 15 5 5 5-5M7 9l5-5 5 5" /> : <path d="m7 20 5-5 5 5M7 4l5 5 5-5" />}</svg>
);
export const Braces = () => (
  <svg {...P} width={14} height={14}>
    <path d="M8 4c-2 0-2 1.5-2 3s0 3-2 5c2 2 2 3.5 2 5s0 3 2 3M16 4c2 0 2 1.5 2 3s0 3 2 5c-2 2-2 3.5-2 5s0 3-2 3" />
  </svg>
);
