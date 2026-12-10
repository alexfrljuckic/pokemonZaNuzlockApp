import { describe, expect, it } from 'vitest';
import { buildRuleset, deriveState, RULES, type EngineContext, type GameDataset, type RunEvent } from '../src/index.js';

// Event-log integrity: duplicate/merged events (double-taps, two devices) and
// illegal moves must derive to a sane state, never a corrupt one.

const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'bdsp',
  name: 'test',
  versions: ['brilliant-diamond'],
  areas: [{ id: 'route-201', name: 'Route 201', unlockAfter: null, tags: ['route'], encounters: [{ species: 'bidoof', methods: ['walk'] }] }],
  specials: [],
  milestones: [{ id: 'gym-1', name: 'Gym 1', type: 'gym', order: 1, aceLevel: 14 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: true, raids: false, overworldAggro: false },
};
const ctx: EngineContext = { dataset, speciesToLine: {} };

let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown): RunEvent =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload } as RunEvent);
const start = () => ev('run_started', { gameId: 'bdsp', version: 'brilliant-diamond', ruleset: buildRuleset('standard', 'bdsp') });
const catchIn = (areaId: string, id: string) =>
  ev('encounter_resolved', { areaId, species: 'bidoof', outcome: 'caught', pokemonId: id, level: 5 });

describe('duplicate events are idempotent', () => {
  it('a second resolution of the same area is ignored (first wins)', () => {
    const s = deriveState([start(), catchIn('route-201', 'p1'), catchIn('route-201', 'p2')], ctx);
    expect(Object.keys(s.pokemon)).toEqual(['p1']);
    expect(s.encounterOutcomes['route-201']).toBe('caught');
  });

  it('an area can be re-resolved after an explicit reset', () => {
    const s = deriveState([start(), catchIn('route-201', 'p1'), ev('encounter_reset', { areaId: 'route-201' }), catchIn('route-201', 'p2')], ctx);
    expect(Object.keys(s.pokemon)).toEqual(['p2']);
  });

  it('a special is claimed once; it can be claimed again after special_reset', () => {
    const claim = (id: string) => ev('special_claimed', { specialId: 'gift-1', species: 'eevee', pokemonId: id, level: 5 });
    const twice = deriveState([start(), claim('s1'), claim('s2')], ctx);
    expect(Object.keys(twice.pokemon)).toEqual(['s1']);
    const again = deriveState([start(), claim('s1'), ev('special_reset', { specialId: 'gift-1' }), claim('s3')], ctx);
    expect(Object.keys(again.pokemon)).toEqual(['s3']);
  });
});

describe('party limit on manual moves', () => {
  const sixInParty = () => [start(), ...Array.from({ length: 7 }, (_, i) => catchIn(`route-${i}`, `c${i}`))]; // c6 auto-boxed

  it('refuses to move a boxed mon into a full party', () => {
    const s = deriveState([...sixInParty(), ev('moved', { pokemonId: 'c6', to: 'party' })], ctx);
    expect(s.pokemon['c6'].status).toBe('box');
    expect(Object.values(s.pokemon).filter((p) => p.status === 'party')).toHaveLength(6);
  });

  it('allows it once a slot frees up', () => {
    const s = deriveState([...sixInParty(), ev('moved', { pokemonId: 'c0', to: 'box' }), ev('moved', { pokemonId: 'c6', to: 'party' })], ctx);
    expect(s.pokemon['c6'].status).toBe('party');
  });
});

describe('wipe detection', () => {
  it('logs one wipe for the faint that takes the last mon, not for repeat faints', () => {
    const s = deriveState(
      [start(), catchIn('route-201', 'p1'), ev('faint', { pokemonId: 'p1' }), ev('faint', { pokemonId: 'p1' }), ev('faint', { pokemonId: 'ghost' })],
      ctx,
    );
    expect(s.wipes).toHaveLength(1);
  });
});

describe('absent-means-on toggle rules', () => {
  it('flags the legacy toggle rules so the Rules tab shows them ticked when absent', () => {
    expect(RULES['dlc-content'].absentMeansOn).toBe(true);
    expect(RULES['alphas-count'].absentMeansOn).toBe(true);
    expect(RULES['za-rogue-caps'].absentMeansOn).toBe(true);
    expect(RULES['level-cap'].absentMeansOn).toBeUndefined();
  });
});
