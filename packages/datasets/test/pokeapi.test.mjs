import { describe, expect, it } from 'vitest';
import { aggregateLocation } from '../scripts/pokeapi/aggregate.mjs';
import xy from '../scripts/pokeapi/games/xy.mjs';

// Minimal PokeAPI location-area documents.
const slot = (method, chance, min, max, conditions = []) => ({
  method: { name: method },
  chance,
  min_level: min,
  max_level: max,
  condition_values: conditions.map((name) => ({ name })),
});
const mon = (name, byVersion) => ({
  pokemon: { name },
  version_details: Object.entries(byVersion).map(([version, details]) => ({ version: { name: version }, encounter_details: details })),
});
const area = (name, encounters) => ({ name, pokemon_encounters: encounters });

describe('aggregateLocation (PokeAPI → dataset encounters)', () => {
  it('sums slot chances per table and keeps the level span', () => {
    const out = aggregateLocation([area('kalos-route-2-area', [mon('pidgey', { x: [slot('walk', 10, 3, 3), slot('walk', 4, 2, 4)], y: [slot('walk', 14, 2, 4)] })])], xy);
    expect(out).toEqual([{ species: 'pidgey', methods: ['walk'], rate: 14, levelMin: 2, levelMax: 4 }]);
  });

  it('tags species present in only one version', () => {
    const out = aggregateLocation([area('a', [mon('weedle', { x: [slot('walk', 10, 3, 3)] })])], xy);
    expect(out[0].conditions).toEqual({ version: ['x'] });
  });

  it('treats each flower colour as its own table (no 200% merged rates)', () => {
    const out = aggregateLocation(
      [area('a', [mon('flabebe', { x: [slot('yellow-flowers', 35, 7, 7), slot('red-flowers', 20, 7, 7)], y: [slot('yellow-flowers', 35, 7, 7)] })])],
      xy,
    );
    expect(out).toEqual([{ species: 'flabebe', methods: ['flowers'], rate: 35, levelMin: 7, levelMax: 7 }]);
  });

  it('drops hordes, gifts/statics and Friend Safari slots', () => {
    const out = aggregateLocation(
      [
        area('a', [
          mon('hoppip', { x: [slot('horde', 100, 10, 10)], y: [slot('horde', 100, 10, 10)] }),
          mon('snorlax', { x: [slot('static', 100, 15, 15)], y: [slot('static', 100, 15, 15)] }),
          mon('pikachu', { x: [slot('walk', 50, 30, 30, ['friend-safari-slot-1'])], y: [slot('walk', 50, 30, 30, ['friend-safari-slot-1'])] }),
        ]),
      ],
      xy,
    );
    expect(out).toEqual([]);
  });

  it('floor-tags only species missing from some NAMED floors', () => {
    const out = aggregateLocation(
      [
        area('terminus-cave-1f', [mon('graveler', { x: [slot('walk', 20, 40, 40)], y: [slot('walk', 20, 40, 40)] }), mon('durant', { x: [slot('walk', 20, 40, 40)], y: [slot('walk', 20, 40, 40)] })]),
        area('terminus-cave-b2f', [mon('durant', { x: [slot('walk', 20, 40, 40)], y: [slot('walk', 20, 40, 40)] })]),
      ],
      xy,
    );
    const byName = Object.fromEntries(out.map((e) => [e.species, e]));
    expect(byName.graveler.conditions).toEqual({ floor: ['1f'] });
    expect(byName.durant.conditions).toBeUndefined();
  });

  it('merges unnamed sub-areas without floor tags', () => {
    const out = aggregateLocation(
      [area('reflection-cave-unknown-area-305', [mon('mime-jr', { x: [slot('walk', 10, 22, 22)], y: [slot('walk', 10, 22, 22)] })]), area('reflection-cave-unknown-area-306', [])],
      xy,
    );
    expect(out[0].conditions).toBeUndefined();
  });
});
