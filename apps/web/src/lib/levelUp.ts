import type { PokemonInstance, RunEvent } from '@nuzlocke/engine';
import { expectedMovesAt, levelUpMovesFor } from './speciesData';

export const MAX_LEVEL = 100;
const MOVE_SLOTS = 4;

export interface LevelUpResult {
  /** the single pokemon_updated payload to append (level, plus moves when any were learned) */
  payload: Extract<RunEvent, { type: 'pokemon_updated' }>['payload'];
  level: number;
  /** moves learned at the new level that went into empty slots */
  learned: string[];
  /** moves learned at the new level that didn't fit (all four slots taken) */
  skipped: string[];
}

/** Level a Pokémon up by one. Moves the species learns at exactly the new
 * level (in this game) fill its empty move slots in learnset order; moves it
 * already knows are ignored and existing moves are never replaced, so any that
 * don't fit come back as `skipped` for the player to swap in by hand. The level
 * and the moves go out as ONE event, so they can't land apart. null at Lv 100. */
export function levelUpOnce(p: PokemonInstance, gameId: string): LevelUpResult | null {
  if (p.level >= MAX_LEVEL) return null;
  const level = p.level + 1;
  const known = p.moves ?? [];
  const fresh = levelUpMovesFor(p.species, gameId)
    .filter((m) => m.level === level && !known.includes(m.move))
    .map((m) => m.move);
  const room = Math.max(0, MOVE_SLOTS - known.length);
  const learned = fresh.slice(0, room);
  const skipped = fresh.slice(room);
  const payload: LevelUpResult['payload'] = { pokemonId: p.id, level };
  if (learned.length) payload.moves = [...known, ...learned];
  return { payload, level, learned, skipped };
}

/** The moves a newly caught or obtained Pokémon starts with: its last four
 * level-up moves at that level in this game (the rule the games use). An empty
 * object when the level or the game's learnset is unknown, so nothing is
 * invented. Spread it into a catch/claim payload. */
export function startingMoves(species: string, level: number | undefined, gameId: string): { moves?: string[] } {
  if (!level) return {};
  const moves = expectedMovesAt(species, level, gameId);
  return moves?.length ? { moves } : {};
}
