import type { PlatformId } from "../generated/schema";
import type { Selection } from "../links/selection";
import type { IdOf } from "../query/ids";
import { idOf, positive, type Ref, type Requires } from "./select";

/** Fields of `multiplayer_modes` that {@link multiplayer} reads (`multiplayer_modes.*` covers them). */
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
  | "multiplayer_modes.campaigncoop";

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
}

/**
 * Multiplayer support on one platform. Player counts are `null` when unknown, as they often are:
 * IGDB stores 0 or nothing for "not filled in", never for "none". Flags are `null` when not selected
 * or not filled in.
 */
export interface Multiplayer {
  /** `Platform` id; `null` for a row that applies to every platform. */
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
 * Multiplayer support per platform from `multiplayer_modes`, which few games have: an empty list
 * means unknown, not single-player. With a platform, its row, else the row that applies to every
 * platform, else null.
 *
 * ```ts
 * const game = await igdb.games
 *   .select("multiplayer_modes.*")
 *   .findByIdOrThrow(1121); // Watch Dogs
 * multiplayer(game, Platform.XboxOne); // { onlineMax: 8, onlineCoop: true, onlineCoopMax: null, ... }
 * ```
 */
export function multiplayer<G extends object>(game: G & Requires<G, MultiplayerFields>): Multiplayer[];
export function multiplayer<G extends object, V extends number = number>(
  game: G & Requires<G, MultiplayerFields>,
  platform: IdOf<PlatformId, V>,
): Multiplayer | null;
export function multiplayer(game: MultiplayerInput, platform?: number): Multiplayer[] | Multiplayer | null {
  const modes = (game.multiplayer_modes ?? []).map(toMultiplayer);
  if (platform === undefined) return modes;
  return modes.find((m) => m.platform === platform) ?? modes.find((m) => m.platform === null) ?? null;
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
