import type { Platform } from "../generated/schema";
import type { Selection } from "../links/selection";
import type { IdOf } from "../query/ids";
import { idOf, positive, type Ref, type Requires } from "./select";

/**
 * Fields that {@link multiplayer} reads (`multiplayer_modes.*` covers all but `platforms`, which it
 * reads when it is given a platform).
 */
export type MultiplayerFields =
  | "multiplayer_modes.platform"
  | "multiplayer_modes.onlinemax"
  | "multiplayer_modes.onlinecoop"
  | "multiplayer_modes.onlinecoopmax"
  | "multiplayer_modes.offlinemax"
  | "multiplayer_modes.offlinecoop"
  | "multiplayer_modes.offlinecoopmax"
  | "multiplayer_modes.lancoop"
  | "multiplayer_modes.splitscreen"
  | "multiplayer_modes.dropin"
  | "multiplayer_modes.campaigncoop"
  | "platforms";

/** The fields {@link multiplayer} reads, to spread into `select()`. */
export function multiplayerFields(): Selection<"games", MultiplayerFields> {
  return Object.freeze([
    "multiplayer_modes.platform",
    "multiplayer_modes.onlinemax",
    "multiplayer_modes.onlinecoop",
    "multiplayer_modes.onlinecoopmax",
    "multiplayer_modes.offlinemax",
    "multiplayer_modes.offlinecoop",
    "multiplayer_modes.offlinecoopmax",
    "multiplayer_modes.lancoop",
    "multiplayer_modes.splitscreen",
    "multiplayer_modes.dropin",
    "multiplayer_modes.campaigncoop",
    "platforms",
  ] as const);
}

interface MultiplayerModeRow {
  platform?: Ref | undefined;
  onlinemax?: number | undefined;
  onlinecoop?: boolean | undefined;
  onlinecoopmax?: number | undefined;
  offlinemax?: number | undefined;
  offlinecoop?: boolean | undefined;
  offlinecoopmax?: number | undefined;
  lancoop?: boolean | undefined;
  splitscreen?: boolean | undefined;
  dropin?: boolean | undefined;
  campaigncoop?: boolean | undefined;
}

/** A game whose selection lets {@link multiplayer} work. */
export interface MultiplayerInput {
  multiplayer_modes?: readonly MultiplayerModeRow[] | undefined;
  platforms?: readonly Ref[] | undefined;
}

/**
 * Multiplayer support on one platform. Player counts are `null` when unknown, as they often are:
 * IGDB stores 0 or nothing for "not filled in", never for "none". Flags are `null` when not selected
 * or not filled in.
 */
export interface Multiplayer {
  /** `Platform` id; `null` for a row that names none, which counts for the platforms of the game. */
  platform: number | null;
  /** Most players in online multiplayer. */
  onlineMax: number | null;
  /** Online co-op. */
  onlineCoop: boolean | null;
  /** Most players in online co-op. */
  onlineCoopMax: number | null;
  /** Most players in offline (local) multiplayer. */
  offlineMax: number | null;
  /** Offline (local) co-op. */
  offlineCoop: boolean | null;
  /** Most players in offline (local) co-op. */
  offlineCoopMax: number | null;
  /** Co-op over a local network. */
  lanCoop: boolean | null;
  /** Offline split screen. */
  splitscreen: boolean | null;
  /** Players can join and leave a running game. */
  dropIn: boolean | null;
  /** The campaign can be played in co-op. */
  campaignCoop: boolean | null;
}

/**
 * Multiplayer support from `multiplayer_modes`: every row that the game has, or the one of a
 * platform. Few games have a row: an empty list means unknown, not single-player. A platform gets the
 * row that names it, else the one that names none if the game is on that platform, else `null`.
 *
 * ```ts
 * const game = await igdb.games
 *   .select("multiplayer_modes.*", "platforms")
 *   .findByIdOrThrow(1121); // Watch Dogs
 * multiplayer(game, Platform.XboxOne); // { onlineMax: 8, onlineCoop: true, onlineCoopMax: null, ... }
 * ```
 */
export function multiplayer<G extends object>(
  game: G & Requires<G, Exclude<MultiplayerFields, "platforms">>,
): Multiplayer[];
export function multiplayer<G extends object>(
  game: G & Requires<G, MultiplayerFields>,
  platform: IdOf<Platform>,
): Multiplayer | null;
export function multiplayer(game: MultiplayerInput, platform?: number): Multiplayer[] | Multiplayer | null {
  const modes = (game.multiplayer_modes ?? []).map(toMultiplayer);
  if (platform === undefined) return modes;
  const named = modes.find((m) => m.platform === platform);
  if (named) return named;
  // A row without a platform says nothing of one that the game is not on.
  const isOnIt = game.platforms?.some((p) => idOf(p) === platform);
  return (isOnIt && modes.find((m) => m.platform === null)) || null;
}

function toMultiplayer(row: MultiplayerModeRow): Multiplayer {
  return {
    platform: idOf(row.platform) ?? null,
    onlineMax: positive(row.onlinemax) ?? null,
    onlineCoop: row.onlinecoop ?? null,
    onlineCoopMax: positive(row.onlinecoopmax) ?? null,
    offlineMax: positive(row.offlinemax) ?? null,
    offlineCoop: row.offlinecoop ?? null,
    offlineCoopMax: positive(row.offlinecoopmax) ?? null,
    lanCoop: row.lancoop ?? null,
    splitscreen: row.splitscreen ?? null,
    dropIn: row.dropin ?? null,
    campaignCoop: row.campaigncoop ?? null,
  };
}
