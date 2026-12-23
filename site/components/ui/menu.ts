/**
 * The rows every list of the site shares (select, field menu, names
 * picker, search): one height, one highlight, a check, a label and a
 * muted hint on the right, a description under the list.
 */
export const menu = {
  // Never sideways: a button's touch area, wider than its row, made the list slide under the finger.
  list: "max-h-[min(280px,var(--available-height))] overflow-x-hidden overflow-y-auto overscroll-contain p-1 scroll-py-1",
  row:
    "flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 text-left text-sm text-foreground outline-none select-none " +
    "data-highlighted:bg-accent data-[active]:bg-accent",
  // The chosen row: a check at the end of the row, no empty column before the names.
  head: "px-2 pt-3 pb-1 text-xs text-muted-foreground first:pt-1",
  mark: "inline-flex w-3.5 flex-none text-link [&_svg]:size-3.5",
  label: "min-w-0 flex-1 truncate",
  hint: "max-w-[45%] flex-none truncate text-xs text-muted-foreground",
  find:
    "flex h-10 flex-none items-center gap-2 border-b border-border px-3 text-muted-foreground " +
    "[&_input]:h-full [&_input]:flex-1 [&_input]:border-0 [&_input]:bg-transparent [&_input]:text-sm [&_input]:text-foreground [&_input]:outline-none",
  desc: "line-clamp-3 min-h-[54px] flex-none border-t border-border px-3 py-2 text-xs leading-normal text-secondary-foreground",
  empty: "p-3 text-sm text-muted-foreground",
  foot: "flex-none border-t border-border px-3 py-2 text-xs leading-normal text-muted-foreground",
};

/** A control of the form: 32 px, the field surface, a ring on hover and focus. */
export const control =
  "h-8 rounded-lg border-0 bg-muted px-3 text-sm text-foreground shadow-[inset_0_0_0_1px_var(--line)] transition-shadow " +
  "hover:shadow-[inset_0_0_0_1px_var(--line2)] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--link),0_0_0_3px_color-mix(in_srgb,var(--link)_25%,transparent)]";

/**
 * The same rows in a phone's sheet: a finger's height, and the description
 * under the name, which a wide screen shows in a bubble on hover.
 */
export const sheet = {
  // Every line of a sheet starts 16 px from the edge: its title, the find box, the rows.
  find:
    "flex h-12 flex-none items-center gap-2 border-b border-border px-4 text-muted-foreground " +
    "[&_input]:h-full [&_input]:flex-1 [&_input]:border-0 [&_input]:bg-transparent [&_input]:p-0 [&_input]:text-foreground [&_input]:outline-none",
  list: "min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-1",
  row:
    "flex min-h-13 w-full min-w-0 items-center gap-3 rounded-lg border-0 bg-transparent px-2 py-2 text-left text-base leading-5 text-foreground outline-none select-none " +
    "active:bg-accent",
  text: "flex min-w-0 flex-1 flex-col gap-0.5",
  desc: "line-clamp-2 font-sans text-[13px] leading-[18px] text-muted-foreground",
  mark: "inline-flex w-4 flex-none text-link [&_svg]:size-4",
  empty: "px-2 py-3 text-sm text-muted-foreground",
  foot: "flex-none border-t border-border px-4 py-3 text-[13px] leading-[18px] text-muted-foreground",
};

/** The size of the popover a field menu is in. */
export const fieldMenu =
  "flex max-h-[min(440px,var(--available-height))] w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden";

/** The size of the card of an id. */
export const linkCard =
  "flex max-h-[min(440px,var(--available-height))] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden";
