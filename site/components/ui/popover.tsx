"use client";
import { Popover as P } from "@base-ui/react/popover";
import { cn } from "@/lib/cn";

/**
 * The site's popover, shadcn's shape on Base UI: placed by the library
 * (flips above when there is no room below, shifts inside the window,
 * never taller than the room it has), closed by Escape or a click outside,
 * focus kept. Every menu and bubble of the site is drawn on this surface.
 */
export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverClose = P.Close;
export const PopoverTitle = P.Title;
export const createPopover = P.createHandle;

/** The overlays' surface: one background, edge, shadow and radius. */
export const surface =
  "rounded-xl bg-popover text-foreground shadow-pop outline-none text-sm " +
  "origin-[var(--transform-origin)] transition-[opacity,scale] duration-100 ease-out " +
  "data-starting-style:opacity-0 data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:scale-[0.98]";

type ContentProps = P.Popup.Props &
  Pick<
    P.Positioner.Props,
    "side" | "align" | "sideOffset" | "alignOffset" | "anchor" | "collisionPadding"
  > & {
    /** Keep under the sticky top bar. */
    top?: number;
  };

export function PopoverContent({
  className,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  alignOffset = 0,
  anchor,
  collisionPadding,
  top = 64,
  ...props
}: ContentProps) {
  return (
    <P.Portal>
      <P.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionPadding={collisionPadding ?? { top, right: 8, bottom: 8, left: 8 }}
        className="z-50"
      >
        <P.Popup className={cn(surface, "max-h-[var(--available-height)]", className)} {...props} />
      </P.Positioner>
    </P.Portal>
  );
}
