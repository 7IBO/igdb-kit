import { idOf, type Ref, type Requires } from "./game/select";
import type { KeptDeprecated } from "./generated/schema";

/** Image sizes served by IGDB. */
export type ImageSize =
  | "thumb" // 90x90, thumb crop
  | "micro" // 40x40, thumb crop
  | "cover_small" // 90x128 at most, fit
  | "cover_big" // 264x374 at most, fit
  | "logo_med" // 284x160 at most, fit
  | "screenshot_med" // 555x312, lfill center
  | "screenshot_big" // 940x529, lfill center
  | "screenshot_huge" // 1280x720, lfill center
  | "720p" // 1280x720 at most, fit center
  | "1080p"; // 1920x1080 at most, fit center

export interface ImageUrlOptions {
  /** Twice the pixels, for high-density screens. */
  retina?: boolean | undefined;
  /**
   * Default `jpg`, which paints the transparent parts of a logo or an icon black: ask for `webp` or
   * `png` there.
   */
  format?: "jpg" | "png" | "webp" | undefined;
}

/** Matches the `url` field IGDB returns: `//images.igdb.com/igdb/image/upload/t_thumb/co1wyy.jpg`. */
const IGDB_URL = /^(?:https?:)?\/\/images\.igdb\.com\/igdb\/image\/upload\/t_[^/]+\/([^/.]+)\.\w+$/;

/**
 * URL of an IGDB image from its `image_id` (covers, screenshots, artworks, logos...), or from the
 * `url` field IGDB returns (always `t_thumb`, without protocol). Returns undefined when the input is
 * missing, since IGDB omits empty fields:
 * `imageUrl(game.cover?.image_id, "cover_big", { retina: true })`.
 *
 * ```ts
 * imageUrl("coaarl", "cover_big");
 * // "https://images.igdb.com/igdb/image/upload/t_cover_big/coaarl.jpg"
 * imageUrl("coaarl", "cover_big", { retina: true, format: "webp" });
 * // "https://…/t_cover_big_2x/coaarl.webp"
 * ```
 *
 * The sizes, in pixels, `thumb` by default:
 *
 * - the whole image, inside `cover_small` 90x128, `cover_big` 264x374, `logo_med` 284x160,
 *   `720p` 1280x720 or `1080p` 1920x1080: a usual cover is 264x352 in `cover_big`;
 * - cut to fill `micro` 40x40, `thumb` 90x90, `screenshot_med` 555x312, `screenshot_big` 940x529
 *   or `screenshot_huge` 1280x720.
 */
export function imageUrl(imageId: string, size?: ImageSize, options?: ImageUrlOptions): string;
export function imageUrl(
  imageId: string | undefined,
  size?: ImageSize,
  options?: ImageUrlOptions,
): string | undefined;
export function imageUrl(
  imageId: string | undefined,
  size: ImageSize = "thumb",
  options: ImageUrlOptions = {},
): string | undefined {
  if (!imageId) return undefined;
  const id = IGDB_URL.exec(imageId)?.[1] ?? imageId;
  if (id.includes("/")) throw new TypeError(`Not an IGDB image id or URL: ${imageId}`);
  const suffix = options.retina ? "_2x" : "";
  return `https://images.igdb.com/igdb/image/upload/t_${size}${suffix}/${id}.${options.format ?? "jpg"}`;
}

/**
 * A `srcset` for an IGDB image, its size at 1x and 2x for high-density screens:
 * `<img src={imageUrl(id, "cover_big")} srcSet={imageSrcSet(id, "cover_big")}>`. Undefined when the
 * id is missing.
 *
 * ```ts
 * imageSrcSet("coaarl", "cover_big");
 * // "https://…/t_cover_big/coaarl.jpg 1x, https://…/t_cover_big_2x/coaarl.jpg 2x"
 * ```
 */
export function imageSrcSet(
  imageId: string,
  size: ImageSize,
  options?: Omit<ImageUrlOptions, "retina">,
): string;
export function imageSrcSet(
  imageId: string | undefined,
  size: ImageSize,
  options?: Omit<ImageUrlOptions, "retina">,
): string | undefined;
export function imageSrcSet(
  imageId: string | undefined,
  size: ImageSize,
  options: Omit<ImageUrlOptions, "retina"> = {},
): string | undefined {
  if (!imageId) return undefined;
  const format = options.format;
  return `${imageUrl(imageId, size, { format })} 1x, ${imageUrl(imageId, size, { format, retina: true })} 2x`;
}

/** `image_types` id of each `artwork_types` id: the two endpoints number some types differently. */
const IMAGE_TYPE_OF_ARTWORK_TYPE: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 12, // Infographic
  9: 10, // Alternative cover
  10: 9, // Historical cover
  11: 11,
  12: 13, // Icon
  13: 14, // Historical logo
  14: 15, // Historical icon
  15: 16, // Historical artwork
};

/**
 * Fields of `artworks` that {@link artworkType} reads: `image_type`, and `artwork_type` while IGDB's
 * schema still has it. Once IGDB removes it, the schema regenerated without it drops it from this
 * type too, so code that spreads `bestImageFields()` keeps compiling.
 */
export type ArtworkTypeFields =
  | "image_type"
  | (KeptDeprecated extends { Artwork: infer F extends string } ? F & "artwork_type" : never);

interface ArtworkTypeInput {
  image_type?: Ref | undefined;
  artwork_type?: Ref | undefined;
}

/**
 * The type of an artwork as an `ImageType` id: its `image_type`, else its `artwork_type` converted.
 *
 * ```ts
 * const game = await igdb.games
 *   .select("artworks.artwork_type", "artworks.image_type")
 *   .findByIdOrThrow(1942);
 * const keyArt = game.artworks?.filter(
 *   (a) => artworkType(a) === ImageType.KeyArtWithoutLogo,
 * );
 * ```
 *
 * IGDB replaced `artwork_type` with `image_type` but fills `image_type` on about half of the
 * artworks and `artwork_type` on nearly all, and the two endpoints number some types differently: 8
 * is "Infographic" in one and "Main cover" in the other. Null when the artwork has neither, or an
 * `artwork_type` added to IGDB after this version.
 *
 * IGDB announced in August 2026 that covers and logos leave `artworks` for `covers` and `logos`,
 * that the cover and logo types of `artwork_type` stop at the end of 2026, and that the field goes
 * later. This version asks for it, so upgrade igdb-kit once IGDB has removed it.
 */
export function artworkType<A extends object>(artwork: A & Requires<A, ArtworkTypeFields>): number | null {
  return imageTypeOf(artwork as ArtworkTypeInput);
}

/** {@link artworkType} for any row with an `image_type`: artworks, covers, logos. */
export function imageTypeOf(row: ArtworkTypeInput): number | null {
  const image = idOf(row.image_type);
  if (image !== undefined) return image;
  const legacy = idOf(row.artwork_type);
  return (legacy === undefined ? undefined : IMAGE_TYPE_OF_ARTWORK_TYPE[legacy]) ?? null;
}
