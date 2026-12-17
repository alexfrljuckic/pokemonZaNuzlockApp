import type { GameDataset } from '@nuzlocke/engine';
import type { GameMap } from '../lib/maps/types';
import type { ThemeId } from '../lib/theme';

// Everything the web app needs to register one game, in one place. Adding a
// game = one games/<id>.ts exporting this + one line in games/index.ts (plus a
// CSS palette block for the theme). See docs/CONSOLIDATION.md item C1.

export interface VersionAppConfig {
  /** Cover-tile mascot species (a Showdown sprite — no IP-heavy box art). */
  mascot: string;
  /** The color theme this version selects, and its dropdown label. */
  theme: { id: ThemeId; name: string };
}

/** An alternate map the player toggles to from the main map — a region that
 * isn't part of the main map's geography (BDSP's Grand Underground, SV's DLC
 * regions). Areas carrying `tag` live on it: they're kept off the main map's
 * "Other areas" spillover and listed under it instead. The toggle only shows
 * while at least one such area is in the run (e.g. DLC areas hide when the
 * 'dlc-content' rule is off). */
export interface AltMapConfig {
  id: string;
  /** Display name, e.g. "Kitakami". */
  name: string;
  /** Toggle button text, e.g. "⛏ View Grand Underground". */
  button: string;
  /** Area tag that places an area on this map. */
  tag: string;
  map: GameMap;
}

/** A game-specific per-Pokémon option shown on the Pokémon card's editor and
 * glance row (Scarlet/Violet's Tera Type, Sword/Shield's Gigantamax Factor,
 * the Legends games' Alpha). Stored as `PokemonInstance.traits[id]`. */
export interface MonTraitDef {
  id: string;
  /** Editor label, e.g. "Tera Type". */
  label: string;
  /** 'select' picks one of `options`; 'flag' is a yes/no checkbox. */
  kind: 'select' | 'flag';
  options?: string[];
  /** Chip text on the card's glance row when set, e.g. "Tera Fire". */
  chip: (value: string | boolean) => string;
  /** Hover text explaining the option. */
  hint?: string;
  /** Only offered for these species (e.g. Gigantamax-capable ones). */
  appliesTo?: (species: string) => boolean;
}

export interface GameAppConfig {
  dataset: GameDataset;
  /** Accent color for the game-picker card (drives --card-color). */
  cardColor: string;
  /** Optional schematic interactive route map. */
  map?: GameMap;
  /** Optional per-zone maps, keyed by the zone id from the areas' `zone:*`
   * tags (PLA). RoutesTab swaps one in while its zone is active; the main
   * `map` stays the zone-selector overview. */
  zoneMaps?: Record<string, GameMap>;
  /** Alternate maps toggled from the main one (see AltMapConfig). */
  altMaps?: AltMapConfig[];
  /** Main map's region name, for the "← Back to …" button on an alt map. */
  mapName?: string;
  /** Bosses can be tackled in a player-chosen order (open-order games like
   * Scarlet/Violet): shows the "fight this next" picker that pins the level
   * cap. Absent/false for linear games (BDSP, LGPE, SwSh, …) where the dataset
   * order IS the boss order, so the picker is just noise. */
  openBossOrder?: boolean;
  /** Whether this game has Pokémon Abilities. Absent = true; set false for
   * games without them (Let's Go Pikachu/Eevee and both Legends games) so the
   * ability editor hides. Held items follow the dataset's `mechanics.heldItems`. */
  hasAbilities?: boolean;
  /** Game-specific per-Pokémon options (see MonTraitDef). */
  monTraits?: MonTraitDef[];
  /** One entry per slug in dataset.versions. */
  versions: Record<string, VersionAppConfig>;
}
