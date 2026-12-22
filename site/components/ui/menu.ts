/**
 * The rows every list of the site shares (select, field menu, names
 * picker, search): one height, one highlight, a check, a label and a
 * muted hint on the right, a description under the list.
 */
export const menu = {
  list: "max-h-[min(280px,var(--available-height))] overflow-y-auto p-1 scroll-py-1 [scrollbar-gutter:stable]",
  row:
    "flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 text-left text-sm text-foreground outline-none select-none " +
    "data-highlighted:bg-accent data-[active]:bg-accent",
  // The chosen row: a check at the end of the row, no empty column before the names.
  mark: "inline-flex w-3.5 flex-none text-link [&_svg]:size-3.5",
  label: "min-w-0 flex-1 truncate",
  hint: "max-w-[45%] flex-none truncate text-xs text-muted-foreground",
  find:
    "flex h-10 flex-none items-center gap-2 border-b border-border px-3 text-muted-foreground " +
    "[&_input]:h-full [&_input]:flex-1 [&_input]:border-0 [&_input]:bg-transparent [&_input]:text-sm [&_input]:text-foreground [&_input]:outline-none",
  desc: "line-clamp-3 min-h-[54px] flex-none border-t border-border px-3 py-2 text-xs leading-normal text-secondary-foreground",
  empty: "p-3 text-sm text-muted-foreground",
};

/** A control of the form: 32 px, the field surface, a ring on hover and focus. */
export const control =
  "h-8 rounded-lg border-0 bg-muted px-3 text-sm text-foreground shadow-[inset_0_0_0_1px_var(--line)] transition-shadow " +
  "hover:shadow-[inset_0_0_0_1px_var(--line2)] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--link),0_0_0_3px_color-mix(in_srgb,var(--link)_25%,transparent)]";
