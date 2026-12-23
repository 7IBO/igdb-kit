"use client";
import { useState } from "react";
import { IMAGES } from "@/lib/images";

// IGDB's CDN serves every image by its id, with no key. Each table gets the
// size made for it, and a frame in the usual proportions of its images
// (measured on 500 of each, 23/12): a logo goes from 0.8 to 7 times as wide
// as it is high, and a bubble as large as the image jumped as it came.
const FRAMES: Record<string, string> = {
  cover_big: "h-[180px] w-[135px]",
  thumb: "size-[90px]",
};
const WIDE = "h-[135px] w-[240px]";

/** An image of IGDB's CDN in the frame of its table, with the code that writes its address. */
export function Cover({
  id,
  table,
}: {
  /** null while it is being read: the frame is there first. */
  id: string | null;
  table: string | undefined;
}) {
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const { size } = IMAGES[table ?? ""] ?? { size: "cover_big" };
  const frame = FRAMES[size] ?? WIDE;
  const logo = size === "logo_med";
  return (
    <>
      <div
        className={`relative mt-2 flex items-center justify-center overflow-hidden rounded-md ${frame} ${
          state === "ok" ? (logo ? "bg-white p-3" : "") : "sk"
        }`}
      >
        {id === null ? null : state === "bad" || !id ? (
          <span className="px-3 text-center">No image with this id</span>
        ) : (
          <img
            src={`https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg`}
            alt=""
            className={`max-h-full max-w-full object-contain ${state === "ok" ? "" : "opacity-0"}`}
            onLoad={() => setState("ok")}
            onError={() => setState("bad")}
          />
        )}
      </div>
      {/* There from the start: a line that came with the image moved the bubble once more. */}
      <div className="tip-sub mt-1.5 font-mono">{id ? `imageUrl("${id}", "${size}")` : "\u00a0"}</div>
    </>
  );
}
