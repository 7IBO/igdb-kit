"use client";
import { Drawer as D } from "@base-ui/react/drawer";
import { Popover as P } from "@base-ui/react/popover";
import { createContext, useContext } from "react";
import { cn } from "@/lib/cn";
import { followKeyboard, usePhone } from "@/lib/phone";
import { Close } from "../client/icons";

/**
 * What opens over the page: a popover beside its button on a wide screen
 * (flips above when there is no room below, shifts inside the window), a
 * sheet from the bottom on a phone. Hung on a small button, a popover had
 * 0 to 195 px left above the keyboard, and moved with the page (measured
 * on 23/12). Both close on Escape, on a press outside and on Android's Back.
 */
const OnPhone = createContext(false);

type RootProps = { open?: boolean; onOpenChange?: (open: boolean) => void; children: React.ReactNode };
export function Popover({ children, ...props }: RootProps) {
  const phone = usePhone();
  return (
    <OnPhone value={phone}>
      {phone ? <D.Root {...props}>{children}</D.Root> : <P.Root {...props}>{children}</P.Root>}
    </OnPhone>
  );
}

export function PopoverTrigger(props: P.Trigger.Props) {
  return useContext(OnPhone) ? <D.Trigger {...(props as D.Trigger.Props)} /> : <P.Trigger {...props} />;
}

/** The overlays' surface: one background, edge, shadow and radius. */
export const surface =
  "rounded-xl bg-popover text-foreground shadow-pop outline-none text-sm " +
  // No fade: a list that shows the page through it while it appears reads as a glitch.
  "origin-[var(--transform-origin)]";

/** The sheet itself, inside a Drawer.Root: its title, the way out, then the content. */
export function SheetContent({
  title,
  done,
  tall,
  className,
  children,
}: {
  title: React.ReactNode;
  /** Said on the way out when choices were made in the sheet; else a cross. Grey: white is for what a sheet does. */
  done?: string;
  /** Keeps one height while its list is filtered: it moved under the finger. */
  tall?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <D.Portal>
      <D.Backdrop className="sheet-back" />
      <D.Viewport className="sheet-view">
        <D.Popup ref={followKeyboard} className={cn("sheet", tall && "sheet-tall")}>
          <div className="sheet-head">
            <D.Title className="sheet-title">{title}</D.Title>
            {done ? (
              <D.Close className="btn sheet-done">{done}</D.Close>
            ) : (
              <D.Close className="sheet-x" aria-label="Close">
                <Close />
              </D.Close>
            )}
          </div>
          <D.Content className={cn("sheet-body", className)}>{children}</D.Content>
        </D.Popup>
      </D.Viewport>
    </D.Portal>
  );
}

type ContentProps = Omit<P.Popup.Props, "title" | "className" | "children"> &
  Pick<
    P.Positioner.Props,
    "side" | "align" | "sideOffset" | "alignOffset" | "anchor" | "collisionPadding"
  > & {
    /** The sheet's title on a phone, and the popover's name. */
    title: string;
    done?: string;
    tall?: boolean;
    /** The popover's own classes: a sheet has its size from the screen. */
    className?: string;
    /** Keep under the sticky top bar. */
    top?: number;
    children: React.ReactNode;
  };

export function PopoverContent({
  title,
  done,
  tall,
  className,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  alignOffset = 0,
  anchor,
  collisionPadding,
  top = 64,
  children,
  ...props
}: ContentProps) {
  if (useContext(OnPhone))
    return (
      <SheetContent title={title} done={done} tall={tall}>
        {children}
      </SheetContent>
    );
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
        <P.Popup
          aria-label={title}
          className={cn(surface, "max-h-[var(--available-height)]", className)}
          {...props}
        >
          {children}
        </P.Popup>
      </P.Positioner>
    </P.Portal>
  );
}
