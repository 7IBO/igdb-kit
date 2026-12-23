"use client";
import { Select as S } from "@base-ui/react/select";
import { useRef, useState } from "react";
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
  noun = label.toLowerCase(),
  mono,
  className,
  style,
  placeholder = "None",
  openFirst,
}: {
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  label: string;
  /** What the list holds, for its find box: "Find a field". */
  noun?: string;
  mono?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Opens the list as it appears: a new row asks for its first choice. */
  openFirst?: boolean;
}) {
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(Boolean(openFirst));
  // The highlighted option says what it is in a bubble beside its row.
  const side = useTip("right");
  const current = options.find((o) => o.value === value);
  const long = options.length > 10;
  // What is typed in the find box: an exact name goes first, then names
  // that start with it, so "franchises" picks franchises, not franchise.
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const rank = (o: Option) =>
    !t ? 2 : o.label.toLowerCase() === t ? 0 : o.label.toLowerCase().startsWith(t) ? 1 : 2;
  const shown = t ? [...options].sort((a, b) => rank(a) - rank(b)) : options;
  const described = options.some((o) => o.desc);
  // The chosen field says what it is when the pointer rests on the button.
  const { show, el, close } = useTip();

  const root = (
    <S.Root
      value={value}
      onValueChange={(v) => v != null && onChange(v as string)}
      onItemHighlighted={(v) => {
        const o = options.find((x) => x.value === v);
        const row = pop.current?.querySelector(`[data-v="${CSS.escape(String(v))}"]`);
        // On a phone the bubble would sit over the list it describes.
        if (!o?.desc || !row || matchMedia("(max-width: 760px)").matches) return side.close();
        side.show(
          { currentTarget: row },
          <>
            {o.hint && <span className="tip-k">{o.hint}</span>}
            {o.desc}
          </>,
        );
      }}
      open={open}
      onOpenChange={(o) => {
        close();
        setOpen(o);
        if (!o) setQ("");
        if (!o) side.close();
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
        style={style}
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
        <span
          className={cn(
            "truncate",
            current ? (current.mono ?? mono) && "font-mono" : "text-muted-foreground",
          )}
        >
          {current?.label ?? placeholder}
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
            ref={pop}
            onKeyDown={(e) => {
              // Escape closes the list even while an option's bubble is open.
              if (e.key === "Escape") {
                side.close();
                setOpen(false);
              }
            }}
            className={cn(
              surface,
              "flex max-h-[var(--available-height)] w-max min-w-[var(--anchor-width)] max-w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden",
            )}
          >
            {long && (
              <div className={menu.find}>
                <Find />
                <S.Input
                  onChange={(e) => setQ(e.currentTarget.value)}
                  placeholder={`Find a ${noun}`}
                  aria-label={`Find a ${noun}`}
                />
              </div>
            )}
            <S.List className={cn(menu.list, "min-h-0 flex-1")} data-keep-tip>
              {shown.map((o) => (
                <S.Item
                  key={o.value}
                  data-v={o.value}
                  value={o.value}
                  label={`${o.label} ${o.hint ?? ""}`}
                  className={menu.row}
                >
                  <S.ItemText className={cn(menu.label, (o.mono ?? mono) && "font-mono")}>
                    {o.label}
                  </S.ItemText>
                  {/* A field's type is in its bubble; other hints stay on the row. */}
                  {o.hint && !described && <small className={menu.hint}>{o.hint}</small>}
                  <S.ItemIndicator className={menu.mark}>
                    <Check />
                  </S.ItemIndicator>
                </S.Item>
              ))}
            </S.List>
            {long && <S.Empty className={menu.empty}>Nothing matches.</S.Empty>}
          </S.Popup>
        </S.Positioner>
      </S.Portal>
    </S.Root>
  );
  return (
    <>
      {long ? <S.FilterProvider autoHighlight>{root}</S.FilterProvider> : root}
      {el}
      {side.el}
    </>
  );
}
