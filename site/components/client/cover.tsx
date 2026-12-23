"use client";
import { useState } from "react";

// IGDB's CDN serves every image by its id, with no key. Each table gets the
// size made for it, and the image keeps its own proportions: a 3:1 logo in
// a cover's 3:4 box came out stretched.
const SIZE: Record<string, string> = {
  covers: "t_cover_big",
  artworks: "t_screenshot_med",
  screenshots: "t_screenshot_med",
  company_logos: "t_logo_med",
  platform_logos: "t_logo_med",
  game_engine_logos: "t_logo_med",
  character_mug_shots: "t_thumb",
};
export const imageSize = (ep: string | undefined) => SIZE[ep ?? ""] ?? "t_cover_big";

/** An image of IGDB's CDN at the size of its table, with the code that writes its address. */
export function Cover({ id, size }: { id: string; size: string }) {
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const logo = size === "t_logo_med";
  return (
    <>
      {state === "load" && <div className="sk sk-cover" role="status" aria-label="Loading the image" />}
      {state === "bad" && <div className="tip-sub">IGDB has no image with this id.</div>}
      <img
        src={`https://images.igdb.com/igdb/image/upload/${size}/${id}.jpg`}
        alt=""
        className={`mt-2 block h-auto max-h-[180px] w-auto max-w-[240px] rounded-md object-contain ${logo ? "bg-white p-2" : ""}`}
        style={state === "ok" ? undefined : { display: "none" }}
        onLoad={() => setState("ok")}
        onError={() => setState("bad")}
      />
      {state === "ok" && (
        <div className="tip-sub mt-1.5 font-mono">
          imageUrl("{id}", "{size.replace(/^t_/, "")}")
        </div>
      )}
    </>
  );
}
