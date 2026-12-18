import { describe, expect, it } from 'vitest';
import type { PokemonInstance } from '@nuzlocke/engine';
import { levelUpOnce, startingMoves } from './levelUp';

const mon = (over: Partial<PokemonInstance>): PokemonInstance => ({
  id: 'm1',
  species: 'bulbasaur',
  nickname: 'Bulby',
  level: 5,
  status: 'party',
  origin: {},
  ...over,
});

// BDSP Bulbasaur: growl/tackle Lv1, vine-whip 3, growth 6, leech-seed 9, ...
// Arbok: spit-up, stockpile and swallow all at Lv 27.
describe('levelUpOnce', () => {
  it('adds one level and fills an empty slot with the move learned at that level, in one payload', () => {
    const r = levelUpOnce(mon({ level: 5, moves: ['tackle', 'growl', 'vine-whip'] }), 'bdsp')!;
    expect(r.payload).toEqual({ pokemonId: 'm1', level: 6, moves: ['tackle', 'growl', 'vine-whip', 'growth'] });
    expect(r.learned).toEqual(['growth']);
    expect(r.skipped).toEqual([]);
  });

  it('only changes the level when nothing is learned at the new level', () => {
    const r = levelUpOnce(mon({ level: 6, moves: ['tackle'] }), 'bdsp')!;
    expect(r.payload).toEqual({ pokemonId: 'm1', level: 7 });
    expect(r.learned).toEqual([]);
  });

  it('never replaces a move: with four moves the new one is reported as skipped', () => {
    const r = levelUpOnce(mon({ level: 5, moves: ['tackle', 'growl', 'vine-whip', 'leech-seed'] }), 'bdsp')!;
    expect(r.payload).toEqual({ pokemonId: 'm1', level: 6 });
    expect(r.skipped).toEqual(['growth']);
  });

  it('fills as many empty slots as there are, in learnset order, and skips the rest', () => {
    const r = levelUpOnce(mon({ species: 'arbok', level: 26, moves: ['wrap', 'leer', 'poison-sting'] }), 'bdsp')!;
    expect(r.learned).toHaveLength(1);
    expect(r.skipped).toHaveLength(2);
    expect(r.payload.moves).toEqual(['wrap', 'leer', 'poison-sting', r.learned[0]]);
  });

  it('ignores moves already known, and a Pokémon with no moves recorded gets the new ones', () => {
    expect(levelUpOnce(mon({ level: 5, moves: ['growth'] }), 'bdsp')!.payload).toEqual({ pokemonId: 'm1', level: 6 });
    expect(levelUpOnce(mon({ level: 5, moves: undefined }), 'bdsp')!.payload.moves).toEqual(['growth']);
  });

  it('stops at level 100', () => {
    expect(levelUpOnce(mon({ level: 100 }), 'bdsp')).toBeNull();
  });
});

describe('startingMoves', () => {
  it('is the last four level-up moves at the given level', () => {
    // BDSP Bulbasaur: growl/tackle 1, vine-whip 3, growth 6, leech-seed 9, razor-leaf 12
    expect(startingMoves('bulbasaur', 12, 'bdsp')).toEqual({ moves: ['vine-whip', 'growth', 'leech-seed', 'razor-leaf'] });
    expect(startingMoves('bulbasaur', 1, 'bdsp')).toEqual({ moves: ['growl', 'tackle'] });
  });

  it('invents nothing when the level or the learnset is unknown', () => {
    expect(startingMoves('bulbasaur', undefined, 'bdsp')).toEqual({});
    expect(startingMoves('not-a-mon', 10, 'bdsp')).toEqual({});
  });
});
