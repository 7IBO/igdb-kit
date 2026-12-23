// The size igdb-kit's imageUrl() writes for each table of images, and what
// a row of it is called in code. IGDB's own url is always the 90 px
// thumbnail, with no https: in front.
//
// Only sizes that keep the whole image: screenshot_med cuts 4:3 screenshots
// to 16:9 and thumb cuts to a square, so that the frame drawn from a row's
// width and height was not the image that came (measured on 12 of each, 23/12).
export type ImageTable = {
  size: string;
  px: [number, number];
  as: string;
  /** Its images have transparent parts, which IGDB paints black in the jpg imageUrl() writes by default. */
  clear?: boolean;
};

const COVER = { size: "cover_big", px: [264, 374] as [number, number] };
const WIDE = { size: "720p", px: [1280, 720] as [number, number] };
const LOGO = { size: "logo_med", px: [284, 160] as [number, number], clear: true };

export const IMAGES: Record<string, ImageTable> = {
  covers: { ...COVER, as: "cover" },
  character_mug_shots: { ...COVER, as: "mug_shot" },
  artworks: { ...WIDE, as: "artwork" },
  screenshots: { ...WIDE, as: "screenshot" },
  event_logos: { ...WIDE, as: "event_logo" },
  logos: { ...LOGO, as: "logo" },
  company_logos: { ...LOGO, as: "logo" },
  platform_logos: { ...LOGO, as: "platform_logo" },
  game_engine_logos: { ...LOGO, as: "logo" },
  award_category_icons: { ...LOGO, as: "icon" },
  award_category_type_icons: { ...LOGO, as: "icon" },
};

const OTHER: ImageTable = { ...COVER, as: "image" };
export const imageTable = (table: string | undefined) => IMAGES[table ?? ""] ?? OTHER;

/** The call that writes an image's address, `of` its id or url as written in code. */
export const imageCode = (of: string, { size, clear }: Pick<ImageTable, "size" | "clear">) =>
  `imageUrl(${of}, "${size}"${clear ? ', { format: "webp" }' : ""})`;

/** What that call gives. */
export const imageSrc = (id: string, { size, clear }: ImageTable) =>
  `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.${clear ? "webp" : "jpg"}`;

export type Size = [width: number, height: number];
const BOX: Size = [240, 180];

/** An image's own proportions, as large as a bubble holds and never larger than the image. */
export function fit([w, h]: Size): Size {
  const by = Math.min(1, BOX[0] / w, BOX[1] / h);
  return [Math.max(1, Math.round(w * by)), Math.max(1, Math.round(h * by))];
}

/** The frame while an image's size is not known: the usual one of its table. */
export const usual = ({ size }: ImageTable): Size => (size === "cover_big" ? [135, 180] : [240, 135]);

/** An image's width and height, when the row it was met in holds both. */
export function sizeIn(row: unknown): Size | undefined {
  const { width, height } = (row ?? {}) as { width?: unknown; height?: unknown };
  return typeof width === "number" && typeof height === "number" && width > 0 && height > 0
    ? [width, height]
    : undefined;
}

/**
 * Whether a logo would vanish on the dark bubble: parts of it are dark, next
 * to none is light, and it has no background of its own. `px` is RGBA. Half
 * of IGDB's transparent logos are so (23/12).
 */
export function tooDark(px: ArrayLike<number>): boolean {
  let clear = 0;
  let dark = 0;
  let light = 0;
  let seen = 0;
  for (let i = 0; i < px.length; i += 4) {
    if ((px[i + 3] as number) < 128) {
      clear++;
      continue;
    }
    seen++;
    const l = 0.2126 * (px[i] as number) + 0.7152 * (px[i + 1] as number) + 0.0722 * (px[i + 2] as number);
    if (l < 70) dark++;
    else if (l > 170) light++;
  }
  return seen > 0 && clear > 0.05 * (clear + seen) && dark > 0.15 * seen && light < 0.25 * seen;
}
