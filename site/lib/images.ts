// The size igdb-kit's imageUrl() writes for each table of images, and what
// a row of it is called in code. IGDB's own url is always the 90 px
// thumbnail, with no https: in front.
export type ImageTable = { size: string; px: [number, number]; as: string };

const COVER = { size: "cover_big", px: [264, 374] as [number, number] };
const WIDE = { size: "screenshot_med", px: [569, 320] as [number, number] };
const LOGO = { size: "logo_med", px: [284, 160] as [number, number] };
const SMALL = { size: "thumb", px: [90, 90] as [number, number] };

export const IMAGES: Record<string, ImageTable> = {
  covers: { ...COVER, as: "cover" },
  artworks: { ...WIDE, as: "artwork" },
  screenshots: { ...WIDE, as: "screenshot" },
  event_logos: { ...WIDE, as: "event_logo" },
  logos: { ...LOGO, as: "logo" },
  company_logos: { ...LOGO, as: "logo" },
  platform_logos: { ...LOGO, as: "platform_logo" },
  game_engine_logos: { ...LOGO, as: "logo" },
  award_category_icons: { ...SMALL, as: "icon" },
  award_category_type_icons: { ...SMALL, as: "icon" },
  character_mug_shots: { ...SMALL, as: "mug_shot" },
};
