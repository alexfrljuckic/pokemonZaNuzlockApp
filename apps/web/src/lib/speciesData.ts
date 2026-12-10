/* Generated PokeAPI-derived data (packages/datasets/generated/species-data.json):
   per-species movepools + base stats + evolutions, and the global holdable-item
   list. Powers the move/held-item pickers, evolution previews and milestone
   base-stats. Species without an entry (a few form slugs PokeAPI didn't resolve)
   degrade gracefully — the pickers stay free-text, previews just render nothing. */
import raw from '@nuzlocke/datasets/generated/species-data.json';
import machinesByGameRaw from '@nuzlocke/datasets/generated/machines-by-game.json';
import { EVOLUTION_OVERRIDES, evolutionOverrideFor } from './evolutionOverrides';
import { curatedEvolutionCondition } from './evolutionConditions';

export interface Evolution {
  to: string;
  trigger: string | null;
  minLevel: number | null;
  item: string | null;
  minHappiness?: number;
  timeOfDay?: string;
  knownMove?: string;
  location?: string;
}

interface SpeciesData {
  stats: Record<string, Record<string, number>>;
  types: Record<string, string[]>;
  /** Per-game base-stat overrides — Radical Red rebalances stats, so an RR run
   * must show its values, not PokeAPI's. Games without an entry use the global
   * `stats` dex. */
  statsByGame: Record<string, Record<string, Record<string, number>>>;
  /** Per-game type overrides — Radical Red retypes some species (Arbok →
   * Poison/Dark, …). Games without an entry use the global `types` dex. */
  typesByGame: Record<string, Record<string, string[]>>;
  moves: Record<string, string[]>;
  movesByGame: Record<string, Record<string, string[]>>;
  levelUpMovesByGame: Record<string, Record<string, [string, number][]>>;
  moveTypes: Record<string, string>;
  evolutions: Record<string, Evolution[]>;
  heldItems: string[];
  /** Each species' possible abilities (PokeAPI slugs, slot order incl. hidden). */
  abilities: Record<string, string[]>;
  /** Per-game ability overrides (Radical Red retweaks some) — reserved; falls
   * back to the global `abilities` dex when a game/species has no entry. */
  abilitiesByGame?: Record<string, Record<string, string[]>>;
}

// generated JSON widens tuple/record types (e.g. levelUpMovesByGame entries
// read as (string|number)[][] not [string, number][]); the shape is correct by
// construction, so cast through unknown rather than fight the inferred JSON type
const data = raw as unknown as SpeciesData;

export const HELD_ITEMS: string[] = data.heldItems;

/** A species' types, scoped to the given game where it differs from the
 * global dex. Radical Red retypes some species, so an RR run passes its
 * gameId to get the RR typing; every other game (or no gameId) falls back to
 * the PokeAPI-derived global `types` — exactly like `movesFor`. */
export const typesFor = (species: string, gameId?: string): string[] =>
  (gameId ? data.typesByGame[gameId]?.[species] : undefined) ?? data.types[species] ?? [];
/** A species' possible abilities (slot order incl. hidden), for the ability
 * picker. Game-aware for a future RR override; falls back to the global dex. */
export const abilitiesFor = (species: string, gameId?: string): string[] =>
  (gameId ? data.abilitiesByGame?.[gameId]?.[species] : undefined) ?? data.abilities[species] ?? [];
export const moveType = (move: string): string | null => data.moveTypes[move] ?? null;

// Per-game machine tags: move slug -> "TM" | "HM" | "TR" for each game that has
// a machine system (bdsp/lgpe/swsh/plza; SwSh also uses TRs). Legends Arceus has
// no machines (move shop) and gets no tags. Games without an entry return null.
export type MachineTag = 'TM' | 'HM' | 'TR';
const machinesByGame = machinesByGameRaw as Record<string, Record<string, MachineTag>>;
export const machineType = (move: string, gameId: string): MachineTag | null =>
  machinesByGame[gameId]?.[move] ?? null;

/** A species' movepool, scoped to the given game where PokeAPI documents it.
 * Each game learns different moves (Pikachu knows 31 moves in LGPE, 50 in
 * BDSP, 8 in Legends Arceus) — the per-game pool comes from the game's
 * `pokeapiVersionGroups`. Legends Z-A has no PokeAPI learnsets, so its plza
 * pools are hand-scraped from Serebii (build-za-movepools.mjs); species outside
 * the Z-A dex (and any per-game coverage gaps) fall back to the all-games union. */
export const movesFor = (species: string, gameId?: string): string[] =>
  (gameId ? data.movesByGame[gameId]?.[species] : undefined) ?? data.moves[species] ?? [];

/** Level-up learnset for a species in a game, sorted by learn level.
 * Empty for games without PokeAPI move data (Z-A) — callers should treat an
 * empty list as "unknown", not "learns nothing". */
export const levelUpMovesFor = (species: string, gameId?: string): { move: string; level: number }[] =>
  (gameId ? data.levelUpMovesByGame[gameId]?.[species] : undefined)?.map(([move, level]) => ({ move, level })) ??
  [];

/** A species' movepool ordered for the move pickers: level-up moves first
 * (by learn level), then TMs, TRs, HMs, then everything else (tutor/egg)
 * alphabetically — the learnable-by-playing moves surface before the
 * machine shopping list. */
export function orderedMovesFor(species: string, gameId?: string): string[] {
  const pool = movesFor(species, gameId);
  const RANK: Record<string, number> = { TM: 1, TR: 2, HM: 3 };
  const rank = (m: string): number => {
    if (learnLevel(m, species, gameId) != null) return 0;
    const tag = gameId ? machineType(m, gameId) : null;
    return tag ? RANK[tag] : 4;
  };
  return [...pool].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0) {
      const la = learnLevel(a, species, gameId)!;
      const lb = learnLevel(b, species, gameId)!;
      if (la !== lb) return la - lb;
    }
    return a.localeCompare(b);
  });
}

/** The level a species learns a move at in a game, or null when it isn't a
 * level-up move there (TM/tutor/egg — or Z-A's missing data). */
export function learnLevel(move: string, species: string, gameId?: string): number | null {
  if (!gameId) return null;
  const entry = data.levelUpMovesByGame[gameId]?.[species]?.find(([m]) => m === move);
  return entry ? entry[1] : null;
}

/** What the game actually gives an undocumented trainer mon: its last four
 * level-up moves at the given level (the mainline-games default). Null when
 * the learnset is unknown for this game, so callers can distinguish
 * "expected moveset" from "no data". */
export function expectedMovesAt(species: string, level: number, gameId?: string): string[] | null {
  const learnset = levelUpMovesFor(species, gameId);
  if (learnset.length === 0) return null;
  const known = learnset.filter((e) => e.level <= level);
  return known.slice(-4).map((e) => e.move);
}

/** How a trainer mon's moves should be shown:
 *  - `confirmed`  — the dataset documents this exact moveset (render as-is);
 *  - `expected`   — undocumented, so we surface the last four level-up moves at
 *                   the mon's level (what the games actually assign), labelled
 *                   as expected/not-confirmed — never presented as truth;
 *  - `unknown`    — undocumented AND no level-up data (Z-A), so we invent
 *                   nothing and render no chips and no "expected" note.
 * `moves` is null only for `unknown`. An empty explicit `moves` array counts as
 * undocumented (falls through to expected/unknown) — a note never renders
 * without chips. */
export type TrainerMoveSource = 'confirmed' | 'expected' | 'unknown';
export function resolveTrainerMoves(
  mon: { species: string; level: number; moves?: string[] },
  gameId?: string,
): { source: TrainerMoveSource; moves: string[] | null } {
  if (mon.moves && mon.moves.length > 0) return { source: 'confirmed', moves: mon.moves };
  const expected = expectedMovesAt(mon.species, mon.level, gameId);
  if (expected && expected.length > 0) return { source: 'expected', moves: expected };
  return { source: 'unknown', moves: null };
}
/** A species' base stats, scoped to the given game where it differs from the
 * global dex. Radical Red rebalances base stats, so an RR run passes its
 * gameId to get the RR spread; every other game (or no gameId) falls back to
 * the PokeAPI-derived global `stats` — exactly like `movesFor`. */
export const statsFor = (species: string, gameId?: string): Record<string, number> | null =>
  (gameId ? data.statsByGame[gameId]?.[species] : undefined) ?? data.stats[species] ?? null;
export const evolutionsFor = (species: string): Evolution[] => data.evolutions[species] ?? [];

// ---- Interactive evolution support (MonCard "Evolve" panel) ----

const FORM_SUFFIXES = ['hisui', 'galar', 'alola', 'paldea'];

/** PokeAPI evolution chains are keyed by base species, so a regional form's
 * target comes back suffix-less (growlithe-hisui → "arcanine"). When the
 * evolving mon carries a regional suffix and the suffixed target exists in
 * our data, prefer it — regional lines evolve within their region. */
export function resolveEvolutionTarget(from: string, to: string): string {
  const suffix = FORM_SUFFIXES.find((s) => from.endsWith(`-${s}`));
  if (suffix && data.stats[`${to}-${suffix}`]) return `${to}-${suffix}`;
  return to;
}

export interface EvolutionOption {
  to: string; // resolved (form-aware) target slug
  trigger: string | null;
  minLevel: number | null;
  item: string | null;
  /** short requirement label, e.g. "Lv 36", "Use Thunder Stone", "Trade holding Metal Coat" */
  requirement: string;
  /** false only when a level-up requirement is documented and unmet */
  ready: boolean;
}

const pretty = (slug: string) => slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// Day/night phrasing consistent with the curated map's tone.
const TIME_PHRASE: Record<string, string> = {
  day: 'during the day',
  night: 'at night',
  'full-moon': 'on a full moon',
};
const timePhrase = (t: string): string => TIME_PHRASE[t] ?? `(${t})`;

/** Build the short requirement label for one evolution row.
 *
 * `from` (the evolving species) and the resolved target `to` let us consult
 * the curated special-condition map first — it carries the real, human
 * conditions for evolutions whose method our generated data can't express
 * (Feebas' Beauty, Tyrogue's stat split, Inkay upside-down, the PLA
 * style-move evolutions, …). Everything the data DOES describe cleanly (plain
 * level, held/used item, trade, friendship, known move, time, location) is
 * rendered from the fields directly; the curated map is the fallback for
 * conditions the data drops and for the ugly slug-cased "other" triggers. */
function requirementLabel(e: Evolution, from: string, to: string, gameId?: string): string {
  // The curated map wins wherever it has an entry: it only covers evolutions
  // whose real condition our generated fields can't express (Tyrogue's stat
  // split and Inkay's upside-down both carry a minLevel that alone is
  // misleading), so it takes precedence over the data-derived rendering.
  const curated = curatedEvolutionCondition(from, to, gameId);
  if (curated) return curated;

  // Clean data-derived cases — already accurate and specific.
  // PLA's Sneasler: use a Razor Claw DURING THE DAY — keep the time qualifier.
  if (e.trigger === 'use-item' && e.item)
    return `Use ${pretty(e.item)}${e.timeOfDay ? ` ${timePhrase(e.timeOfDay)}` : ''}`;
  if (e.trigger === 'trade' && e.item) return `Trade holding ${pretty(e.item)}`;
  if ((e.trigger === 'level-up' || e.trigger == null) && e.minLevel) {
    return e.timeOfDay ? `Lv ${e.minLevel} ${timePhrase(e.timeOfDay)}` : `Lv ${e.minLevel}`;
  }

  if (e.trigger === 'trade') return 'Trade';
  if (e.trigger === 'level-up' || e.trigger == null) {
    if (e.minHappiness != null) return `Level up with high friendship${e.timeOfDay ? ` ${timePhrase(e.timeOfDay)}` : ''}`;
    if (e.knownMove) return `Level up knowing ${pretty(e.knownMove)}`;
    if (e.item)
      // Razor Claw (Weavile at night / Sneasler by day) and Razor Fang (Gliscor
      // at night) also carry a time-of-day — append it so the held item isn't
      // shown without its qualifier. Held-item TRADES (Metal Coat, Dragon
      // Scale …) hit the earlier trade branch and have no timeOfDay, so they're
      // unaffected.
      return `Level up holding ${pretty(e.item)}${e.timeOfDay ? ` ${timePhrase(e.timeOfDay)}` : ''}`;
    if (e.location) return `Level up at ${pretty(e.location)}`;
    if (e.timeOfDay) return `Level up ${timePhrase(e.timeOfDay)}`;
    return 'Level up (special condition)';
  }
  return pretty(e.trigger);
}

/** The actionable evolution choices for a mon at a given level. Branching
 * species (Eevee, Applin, Galarian Meowth's chain…) return several — the
 * player picks the branch that matches what they did in-game.
 *
 * `gameId` engages the per-game evolution-target override layer
 * (`evolutionOverrides.ts`): PokeAPI chains are species-level, but which
 * VARIETY a mon evolves into is game-specific (Dartrix → Hisuian Decidueye in
 * PLA, Koffing → Galarian Weezing in SwSh). An override for the species in
 * this game REPLACES the PokeAPI-derived rows; without one the derived,
 * parent-suffix-resolved options stand. */
export function evolutionOptionsFor(species: string, level: number, gameId?: string): EvolutionOption[] {
  const override = evolutionOverrideFor(species, gameId);
  const evos = override ?? evolutionsFor(species);
  return evos.map((e) => {
    // an override row already names the exact variety; only derived rows need
    // the parent-suffix resolution pass
    const to = override ? e.to : resolveEvolutionTarget(species, e.to);
    return {
      to,
      trigger: e.trigger,
      minLevel: e.minLevel,
      item: e.item,
      requirement: requirementLabel(e, species, to, gameId),
      ready: !(e.trigger === 'level-up' && e.minLevel != null && level < e.minLevel),
    };
  });
}

/** The species that evolves INTO `species` in this game, or null when `species`
 * is a base form — the reverse of evolutionOptionsFor. Per-game overrides win
 * (so a Hisuian line devolves correctly: samurott-hisui → dewott in PLA), then
 * the PokeAPI-derived lines with parent-suffix resolution (growlithe-hisui →
 * arcanine-hisui, ambipom → aipom). Powers the devolve option for caught mons
 * that never evolved in-run. */
export function preEvolutionOf(species: string, gameId?: string): string | null {
  return (gameId ? overrideParents(gameId).get(species) : undefined) ?? derivedParents().get(species) ?? null;
}

// Reverse (target → pre-evolution) indexes, built once instead of scanning
// every evolution row per lookup (called per MonCard render). First match
// wins, matching the order a linear scan would find.
const overrideParentCache = new Map<string, Map<string, string>>();
function overrideParents(gameId: string): Map<string, string> {
  let m = overrideParentCache.get(gameId);
  if (!m) {
    m = new Map();
    for (const [from, rows] of Object.entries(EVOLUTION_OVERRIDES[gameId] ?? {})) {
      for (const r of rows) if (!m.has(r.to)) m.set(r.to, from);
    }
    overrideParentCache.set(gameId, m);
  }
  return m;
}
let derivedParentCache: Map<string, string> | null = null;
function derivedParents(): Map<string, string> {
  if (!derivedParentCache) {
    derivedParentCache = new Map();
    for (const [from, steps] of Object.entries(data.evolutions)) {
      for (const st of steps) {
        const to = resolveEvolutionTarget(from, st.to);
        if (!derivedParentCache.has(to)) derivedParentCache.set(to, from);
      }
    }
  }
  return derivedParentCache;
}

/** Plain-language "evolves into X at Lv N / with item" summary, or null. */
export function evolutionSummary(species: string): string | null {
  const evos = evolutionsFor(species);
  if (evos.length === 0) return null;
  return evos
    .map((e) => {
      if (e.minLevel) return `${e.to} at Lv ${e.minLevel}`;
      if (e.item) return `${e.to} w/ ${e.item.replace(/-/g, ' ')}`;
      if (e.trigger === 'trade') return `${e.to} by trade`;
      return e.to;
    })
    .join(', ');
}

const STAT_LABEL: Record<string, string> = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  'special-attack': 'SpA',
  'special-defense': 'SpD',
  speed: 'Spe',
};
export const STAT_ORDER = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
export const statLabel = (k: string): string => STAT_LABEL[k] ?? k;
