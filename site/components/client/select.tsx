"use client";
import { Select as S } from "@base-ui/react/select";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { control, menu } from "../ui/menu";
import { surface } from "../ui/popover";
import { Check, Down, Find } from "./icons";
import { useTip } from "./tip";

export type Option = { value: string; label: string; hint?: string; mono?: boolean; desc?: string };

/**
 * The design system's select, on Base UI: placed and kept inside the
 * window by the library, arrows and typing to move, Enter to pick, Escape
 * to close. A list over 10 options gets a find field; fields carry IGDB's
 * description, shown under the list for the row under the pointer.
 */
export function Select({
  value,
  options,
  onChange,
  label,
  mono,
  className,
}: {
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  label: string;
  mono?: boolean;
  className?: string;
}) {
  const [lit, setLit] = useState<string | undefined>();
  const current = options.find((o) => o.value === value);
  const long = options.length > 10;
  const described = options.some((o) => o.desc);
  const desc = options.find((o) => o.value === (lit ?? value))?.desc;
  // The chosen field says what it is when the pointer rests on the button.
  const { show, el, close } = useTip();

  const root = (
    <S.Root
      value={value}
      onValueChange={(v) => v != null && onChange(v as string)}
      onItemHighlighted={(v) => setLit(v as string | undefined)}
      onOpenChange={(o) => {
        if (o) close();
        else setLit(undefined);
      }}
      items={options}
    >
      <S.Trigger
        aria-label={`${label}: ${current?.label ?? "none"}`}
        className={cn(
          control,
          "group flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 text-left in-[.qf]:shadow-none in-[.qf]:hover:bg-secondary",
          className,
        )}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse" && current?.desc)
            show(
              e,
              <>
                {current.hint && <span className="tip-k">{current.hint}</span>}
                {current.desc}
              </>,
            );
        }}
        onPointerLeave={close}
      >
        <span className={cn("truncate", (current?.mono ?? mono) && "font-mono")}>
          {current?.label ?? "None"}
        </span>
        <Down className="flex-none text-muted-foreground transition-transform group-data-popup-open:rotate-180" />
      </S.Trigger>
      <S.Portal>
        <S.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          alignItemWithTrigger={false}
          collisionPadding={{ top: 64, right: 8, bottom: 8, left: 8 }}
          className="z-50"
        >
          <S.Popup
            className={cn(
              surface,
              "flex max-h-[var(--available-height)] w-[max(var(--anchor-width),260px)] max-w-[calc(100vw-16px)] flex-col overflow-hidden",
            )}
          >
            {long && (
              <div className={menu.find}>
                <Find />
                <S.Input
                  placeholder={`Find a ${label.toLowerCase()}`}
                  aria-label={`Find a ${label.toLowerCase()}`}
                />
              </div>
            )}
            <S.List className={cn(menu.list, "min-h-0 flex-1")}>
              {options.map((o) => (
                <S.Item
                  key={o.value}
                  value={o.value}
                  label={`${o.label} ${o.hint ?? ""}`}
                  className={menu.row}
                >
                  <S.ItemIndicator keepMounted className={menu.mark}>
                    {o.value === value && <Check />}
                  </S.ItemIndicator>
                  <S.ItemText className={cn(menu.label, (o.mono ?? mono) && "font-mono")}>
                    {o.label}
                  </S.ItemText>
                  {o.hint && <small className={menu.hint}>{o.hint}</small>}
                </S.Item>
              ))}
            </S.List>
            {long && <S.Empty className={menu.empty}>Nothing matches.</S.Empty>}
            {described && <div className={menu.desc}>{desc || "No description in IGDB's docs."}</div>}
          </S.Popup>
        </S.Positioner>
      </S.Portal>
    </S.Root>
  );
  return (
    <>
      {long ? <S.FilterProvider autoHighlight>{root}</S.FilterProvider> : root}
      {el}
    </>
  );
}
