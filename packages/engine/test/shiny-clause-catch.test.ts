import { describe, expect, it } from 'vitest';
import { buildRuleset, deriveState, type EngineContext, type GameDataset, type RunEvent } from '../src/index.js';

const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'bdsp',
  name: 'test',
  versions: ['brilliant-diamond'],
  areas: [
    { id: 'route-201', name: 'Route 201', unlockAfter: null, tags: ['route'], encounters: [{ species: 'starly', methods: ['walk'] }, { species: 'bidoof', methods: ['walk'] }] },
  ],
  specials: [],
  milestones: [{ id: 'gym-1', name: 'Gym 1', type: 'gym', order: 1, aceLevel: 14 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: true, raids: false, overworldAggro: false },
};
const ctx: EngineContext = { dataset, speciesToLine: {} };
let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown): RunEvent =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload } as RunEvent);
const start = () => ev('run_started', { gameId: 'bdsp', version: 'brilliant-diamond', ruleset: buildRuleset('standard', 'bdsp') });

describe('Shiny Clause bonus catch (encounter_resolved shinyClause)', () => {
  it('adds a shiny in an already-resolved area without re-using the encounter', () => {
    const events = [
      start(),
      ev('encounter_resolved', { areaId: 'route-201', species: 'starly', outcome: 'caught', pokemonId: 'p1', nickname: 'Jet', level: 3 }),
      // area is now resolved; a shiny shows up later and we add it
      ev('encounter_resolved', { areaId: 'route-201', species: 'bidoof', outcome: 'caught', pokemonId: 'p2', nickname: 'Sparkle', level: 4, shiny: true, shinyClause: true }),
    ];
    const s = deriveState(events, ctx);
    expect(s.encounterOutcomes['route-201']).toBe('caught'); // still the ORIGINAL catch
    expect(s.pokemon['p1'].species).toBe('starly');
    expect(s.pokemon['p2'].species).toBe('bidoof');
    expect(s.pokemon['p2'].shiny).toBe(true);
    expect(s.pokemon['p2'].origin.shinyClause).toBe(true);
  });

  it('does not use up the encounter when the area is still open', () => {
    const s = deriveState(
      [start(), ev('encounter_resolved', { areaId: 'route-201', species: 'bidoof', outcome: 'caught', pokemonId: 'p2', level: 4, shiny: true, shinyClause: true })],
      ctx,
    );
    expect(s.encounterOutcomes['route-201']).toBeUndefined(); // area stays open for the normal encounter
    expect(s.pokemon['p2'].species).toBe('bidoof');
  });

  it('survives an area reset (the normal catch is removed, the shiny bonus is kept)', () => {
    const events = [
      start(),
      ev('encounter_resolved', { areaId: 'route-201', species: 'starly', outcome: 'caught', pokemonId: 'p1', level: 3 }),
      ev('encounter_resolved', { areaId: 'route-201', species: 'bidoof', outcome: 'caught', pokemonId: 'p2', level: 4, shiny: true, shinyClause: true }),
      ev('encounter_reset', { areaId: 'route-201' }),
    ];
    const s = deriveState(events, ctx);
    expect(s.encounterOutcomes['route-201']).toBeUndefined();
    expect(s.pokemon['p1']).toBeUndefined(); // normal catch removed
    expect(s.pokemon['p2']?.species).toBe('bidoof'); // shiny bonus kept
  });

  it('undoing a special claim in an area frees the encounter even if a shiny bonus catch shares the area', () => {
    const events = [
      start(),
      ev('special_claimed', { specialId: 'gift-1', species: 'starly', pokemonId: 's1', level: 3, areaId: 'route-201' }),
      ev('encounter_resolved', { areaId: 'route-201', species: 'bidoof', outcome: 'caught', pokemonId: 'p2', level: 4, shiny: true, shinyClause: true }),
      ev('special_reset', { specialId: 'gift-1' }),
    ];
    const s = deriveState(events, ctx);
    expect(s.encounterOutcomes['route-201']).toBeUndefined(); // bonus catch never used the encounter
    expect(s.pokemon['s1']).toBeUndefined();
    expect(s.pokemon['p2']?.species).toBe('bidoof');
  });
});
