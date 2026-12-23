"use client";
import { useState } from "react";
import { choose } from "@/lib/select";
import { fieldMenu, linkCard } from "../ui/menu";
import { Popover, PopoverContent } from "../ui/popover";
import { FieldMenu } from "./field-menu";
import type { LinkAt } from "./json-value";
import { LinkCard } from "./link-card";
import { useQ } from "./store";

/**
 * An id of the answer opens what it stands for, then the way to have it in
 * the answer: the query runs again with it, and `hold` keeps the reader's
 * place until the new answer is there.
 */
export function useLinkCard(hold: (path: string | null) => void) {
  const { s, set, fields, run } = useQ();
  const [link, setLink] = useState<(LinkAt & { select: string; choosing?: boolean }) | null>(null);
  // Fields were chosen in the menu, or none: only a new choice asks IGDB again.
  const close = () => {
    if (link && link.select !== JSON.stringify(s.select)) {
      hold(link.path);
      run();
    }
    setLink(null);
  };
  const add = (choice: string | readonly string[]) => {
    hold(link?.path ?? null);
    set((q) => ({ ...q, select: choose(q.select, choice) }));
    setLink(null);
    run();
  };
  const open = (l: LinkAt | null) => {
    if (l) setLink({ ...l, select: JSON.stringify(s.select) });
    else if (link) close();
  };
  const card = (
    <Popover open={link !== null} onOpenChange={(o) => !o && close()}>
      <PopoverContent
        key={link?.choosing ? "fields" : "card"}
        anchor={link?.at}
        // On a word of the answer, not on a button of a form: centred, as the bubble of a hover is.
        align="center"
        title={link?.field.split(".").pop() ?? ""}
        done={link?.choosing ? "Done" : undefined}
        tall={link?.choosing}
        className={link?.choosing ? fieldMenu : linkCard}
      >
        {link &&
          (link.choosing ? (
            <FieldMenu
              start={link.field}
              endpoint={s.endpoint}
              fields={fields}
              taken={s.select}
              onClose={close}
              onPick={(p) => set((q) => ({ ...q, select: choose(q.select, p) }))}
            />
          ) : (
            <LinkCard link={link} onAdd={add} onChoose={() => setLink({ ...link, choosing: true })} />
          ))}
      </PopoverContent>
    </Popover>
  );
  return { open, card };
}
