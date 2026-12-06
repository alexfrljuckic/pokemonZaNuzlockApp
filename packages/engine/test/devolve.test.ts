import { describe, expect, it } from 'vitest';
import { buildRuleset, deriveState, type EngineContext, type GameDataset, type RunEvent } from '../src/index.js';

const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'pla',
  name: 'test',
  versions: ['legends-arceus'],
  areas: [
    {
      id: 'aspiration-hill',
      name: 'Aspiration Hill',
      unlockAfter: null,
      tags: ['route'],
      encounters: [{ species: 'ambipom', methods: ['walk'] }],
    },
  ],
  specials: [],
  milestones: [{ id: 'noble-1', name: 'Kleavor', type: 'noble', order: 1, aceLevel: 18 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: false, raids: false, overworldAggro: true },
};
const ctx: EngineContext = { dataset, speciesToLine: {} };

let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown): RunEvent =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload } as RunEvent);

describe('pokemon_devolved event', () => {
  const base: RunEvent[] = [
    ev('run_started', { gameId: 'pla', version: 'legends-arceus', ruleset: buildRuleset('standard', 'pla') }),
    // caught already-evolved (never evolved in-run → no preEvolutions)
    ev('encounter_resolved', { areaId: 'aspiration-hill', species: 'ambipom', outcome: 'caught', pokemonId: 'p1', nickname: 'Monkey', level: 30 }),
  ];

  it('steps a caught mon down to its pre-evolution, keeping level and nickname', () => {
    const p = deriveState([...base, ev('pokemon_devolved', { pokemonId: 'p1', toSpecies: 'aipom' })], ctx).pokemon['p1'];
    expect(p.species).toBe('aipom');
    expect(p.level).toBe(30);
    expect(p.nickname).toBe('Monkey');
    expect(p.preEvolutions).toBeUndefined(); // no in-run evolution recorded
  });

  it('a later Evolve then Un-evolve round-trips cleanly', () => {
    const events = [
      ...base,
      ev('pokemon_devolved', { pokemonId: 'p1', toSpecies: 'aipom' }),
      ev('pokemon_evolved', { pokemonId: 'p1', toSpecies: 'ambipom', level: 32 }),
    ];
    expect(deriveState(events, ctx).pokemon['p1'].species).toBe('ambipom');
    // un-evolve pops the in-run evolution back to aipom (level stays)
    const reverted = deriveState([...events, ev('pokemon_evolution_reverted', { pokemonId: 'p1' })], ctx).pokemon['p1'];
    expect(reverted.species).toBe('aipom');
    expect(reverted.level).toBe(32);
  });

  it('is a no-op for an unknown mon or a self-devolve', () => {
    const state = deriveState(
      [
        ...base,
        ev('pokemon_devolved', { pokemonId: 'ghost', toSpecies: 'aipom' }),
        ev('pokemon_devolved', { pokemonId: 'p1', toSpecies: 'ambipom' }), // same species
      ],
      ctx,
    );
    expect(state.pokemon['ghost']).toBeUndefined();
    expect(state.pokemon['p1'].species).toBe('ambipom');
  });
});
