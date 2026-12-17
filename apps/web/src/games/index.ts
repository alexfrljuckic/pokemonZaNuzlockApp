import type { GameDataset } from '@nuzlocke/engine';
import type { GameMap } from '../lib/maps/types';
import type { ThemeId } from '../lib/theme';
import type { AltMapConfig, GameAppConfig, MonTraitDef } from './types';
import { bdspConfig } from './bdsp';
import { plzaConfig } from './plza';
import { lgpeConfig } from './lgpe';
import { swshConfig } from './swsh';
import { plaConfig } from './pla';
import { svConfig } from './sv';
import { xyConfig } from './xy';
import { radicalRedConfig } from './radical-red';

export type { GameAppConfig, VersionAppConfig } from './types';

// The single game registry. Adding a game = one games/<id>.ts + one line here
// (+ a CSS palette block for its theme). Order drives the game-picker cards.
export const GAMES: GameAppConfig[] = [bdspConfig, plzaConfig, lgpeConfig, swshConfig, plaConfig, svConfig, xyConfig, radicalRedConfig];

export const DATASETS: Record<string, GameDataset> = Object.fromEntries(
  GAMES.map((g) => [g.dataset.gameId, g.dataset]),
);

export function listGames(): GameDataset[] {
  return GAMES.map((g) => g.dataset);
}

// Games with a schematic route map, keyed by gameId. Absent games fall back to
// the flat area list in RoutesTab.
export const GAME_MAPS: Record<string, GameMap> = Object.fromEntries(
  GAMES.filter((g) => g.map).map((g) => [g.dataset.gameId, g.map as GameMap]),
);

// Per-zone maps (PLA): gameId -> zoneId -> map. RoutesTab swaps one in while
// its zone is active; the game's `map` stays the zone-selector overview.
export const ZONE_MAPS: Record<string, Record<string, GameMap>> = Object.fromEntries(
  GAMES.filter((g) => g.zoneMaps).map((g) => [g.dataset.gameId, g.zoneMaps as Record<string, GameMap>]),
);

// Alternate maps (BDSP Grand Underground, SV DLC regions): gameId -> list.
export const ALT_MAPS: Record<string, AltMapConfig[]> = Object.fromEntries(
  GAMES.filter((g) => g.altMaps?.length).map((g) => [g.dataset.gameId, g.altMaps as AltMapConfig[]]),
);

// Main map region name ("Sinnoh", "Paldea") for the alt-map back button.
export const MAP_NAME: Record<string, string> = Object.fromEntries(
  GAMES.filter((g) => g.mapName).map((g) => [g.dataset.gameId, g.mapName as string]),
);

const versionEntries = GAMES.flatMap((g) => Object.entries(g.versions));

// version slug -> cover mascot species.
export const VERSION_MASCOT: Record<string, string> = Object.fromEntries(
  versionEntries.map(([v, c]) => [v, c.mascot]),
);

// version slug -> the theme it selects (drives F3 "theme follows the game").
export const VERSION_THEME: Record<string, ThemeId> = Object.fromEntries(
  versionEntries.map(([v, c]) => [v, c.theme.id]),
);

// The color-theme dropdown: the neutral default, then each version's theme.
export const THEMES: { id: ThemeId; name: string }[] = [
  { id: 'default-dark', name: 'Dark' },
  ...versionEntries.map(([, c]) => c.theme),
];

export const cardColorFor = (gameId: string): string =>
  GAMES.find((g) => g.dataset.gameId === gameId)?.cardColor ?? 'var(--accent)';

/** Whether this game's bosses can be fought in a player-chosen order — drives
 * the "fight this next" picker (SV). Linear games return false (no picker;
 * the level cap just follows dataset order). */
export const openBossOrderFor = (gameId: string): boolean =>
  GAMES.find((g) => g.dataset.gameId === gameId)?.openBossOrder ?? false;

/** Whether the game has Abilities (default true; false for Let's Go and both
 * Legends games). Gates the MonCard ability editor and glance text. */
export const hasAbilitiesFor = (gameId: string): boolean =>
  GAMES.find((g) => g.dataset.gameId === gameId)?.hasAbilities ?? true;

/** Whether Pokémon can hold items in this game (the dataset's
 * `mechanics.heldItems`; default true). False for Let's Go and Legends: Arceus. */
export const hasHeldItemsFor = (gameId: string): boolean =>
  GAMES.find((g) => g.dataset.gameId === gameId)?.dataset.mechanics?.heldItems ?? true;

/** The game-specific per-Pokémon options that apply to this species. */
export const monTraitsFor = (gameId: string, species: string): MonTraitDef[] =>
  (GAMES.find((g) => g.dataset.gameId === gameId)?.monTraits ?? []).filter(
    (t) => !t.appliesTo || t.appliesTo(species),
  );

/** Friendly game name for run lists ("Legends: Arceus", not "pla"). Falls
 * back to the raw id for runs from unknown/removed games — those rows still
 * need to render (for export/delete) even though they can't be opened. */
export const gameName = (gameId: string): string =>
  GAMES.find((g) => g.dataset.gameId === gameId)?.dataset.name.replace(/^Pokémon\s+/, '') ?? gameId;

// Dev-only completeness check: every dataset version needs an app config so the
// picker never renders a version with no mascot/theme. Cheap; runs once on load.
if (import.meta.env?.DEV) {
  for (const g of GAMES)
    for (const v of g.dataset.versions)
      if (!g.versions[v])
        console.warn(`[games] ${g.dataset.gameId} version "${v}" is missing an app config entry`);
}
