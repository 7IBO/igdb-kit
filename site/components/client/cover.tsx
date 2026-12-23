"use client";
import { useEffect, useState } from "react";
import { fit, imageCode, imageSrc, imageTable, type Size, tooDark, usual } from "@/lib/images";

/** What is known of an image already loaded, by its address: its size, and whether it needs a light plate. */
const seen = new Map<string, { size: Size; plate: boolean }>();
const MOST = 500;

/** Reads an image once it is loaded. IGDB's CDN lets a page read the pixels of its images. */
function look(img: HTMLImageElement, clear?: boolean) {
  const known = seen.get(img.src);
  if (known) return known;
  let plate = false;
  if (clear)
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 48;
      const at = c.getContext("2d", { willReadFrequently: true });
      at?.drawImage(img, 0, 0, 48, 48);
      plate = !!at && tooDark(at.getImageData(0, 0, 48, 48).data);
    } catch {}
  const is = { size: [img.naturalWidth, img.naturalHeight] as Size, plate };
  if (seen.size >= MOST) seen.delete(seen.keys().next().value as string);
  seen.set(img.src, is);
  return is;
}

/**
 * An image of IGDB's CDN, with the code that writes its address. The frame
 * is the image's own from the start, by the width and height of its row, so
 * that nothing moves when it comes. It has no background: a dark logo with
 * transparent parts alone gets a light one, or it would not be seen.
 */
export function Cover({
  id,
  table,
  size,
}: {
  /** null while it is being read: the frame is there first. */
  id: string | null;
  table: string | undefined;
  /** Its width and height, when the answer holds them. */
  size?: Size;
}) {
  const of = imageTable(table);
  const src = id ? imageSrc(id, of) : "";
  const known = seen.get(src);
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const [plate, setPlate] = useState(known?.plate ?? false);
  // Read with CORS for its pixels. A browser that stored the image without it
  // refuses that, and shows it without: only the plate is lost then.
  const [cors, setCors] = useState(true);
  // Kept as it opened: a frame that took the image's size on its way made the bubble jump.
  const [found] = useState(known?.size);
  const its = size ?? found;
  const [w, h] = its ? fit(its) : usual(of);
  return (
    <>
      <div
        className={`relative mt-2 flex max-w-full items-center justify-center overflow-hidden rounded-md ${
          state === "ok" ? (plate ? "bg-zinc-300 p-2" : "") : "sk"
        }`}
        style={state === "bad" || id === "" ? { width: 240, height: 48 } : { width: w, height: h }}
      >
        {id === null ? null : state === "bad" || !id ? (
          <span className="px-3 text-center">No image with this id</span>
        ) : (
          <img
            key={String(cors)}
            src={src}
            crossOrigin={cors ? "anonymous" : undefined}
            alt=""
            className={`max-h-full max-w-full object-contain ${its ? "size-full" : ""} ${state === "ok" ? "" : "opacity-0"}`}
            onLoad={(e) => {
              setPlate(look(e.currentTarget, cors && of.clear).plate);
              setState("ok");
            }}
            onError={() => (cors ? setCors(false) : setState("bad"))}
          />
        )}
      </div>
      {/* There from the start: a line that came with the image moved the bubble once more. */}
      <div className="tip-sub mt-1.5 font-mono">
        {id
          ? imageCode(`"${id}"`, of)
              .split(/ (?=\{)/)
              .map((part) => (
                <span key={part} className="inline-block whitespace-pre-wrap">{`${part} `}</span>
              ))
          : "\u00a0"}
      </div>
    </>
  );
}

/**
 * Loads an image of the answer whose row gives no width or height, so that
 * its bubble opens at the right size. Only for a line that stays on screen,
 * and never for a visitor who saves data. The CDN needs no key: this is no
 * request to IGDB's API.
 */
export function Ahead({ id, table }: { id: string; table: string | undefined }) {
  useEffect(() => {
    const of = imageTable(table);
    const src = imageSrc(id, of);
    const net = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (seen.has(src) || net?.saveData) return;
    const later = setTimeout(() => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.fetchPriority = "low";
      img.onload = () => look(img, of.clear);
      img.src = src;
    }, 400);
    return () => clearTimeout(later);
  }, [id, table]);
  return null;
}
