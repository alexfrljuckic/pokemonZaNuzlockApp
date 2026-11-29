import { describe, expect, it } from 'vitest';
import {
  buildRuleset,
  deriveState,
  pendingPoolUpdates,
  poolUpdateOffer,
  type Area,
  type EngineContext,
  type GameDataset,
  type RunEvent,
} from '../src/index.js';

const REV_AT = '2026-11-29T06:00:00Z';
const before = (min: number) => new Date(Date.parse(REV_AT) - min * 60000).toISOString();
const after = (min: number) => new Date(Date.parse(REV_AT) + min * 60000).toISOString();

const updated: Area = {
  id: 'lake-valor',
  name: 'Lake Valor',
  unlockAfter: null,
  tags: [],
  encountersRevision: { id: 'r1', at: REV_AT, added: ['onix'] },
  encounters: [
    { species: 'barboach', methods: ['surf'] },
    { species: 'onix', methods: ['walk'] },
  ],
};
const unchanged: Area = { ...updated, id: 'gapejaw-bog', name: 'Gapejaw Bog', encountersRevision: undefined };
const ctx: EngineContext = {
  dataset: {
    schemaVersion: 1,
    gameId: 'pla',
    name: 'Test',
    versions: ['legends-arceus'],
    areas: [updated, unchanged],
    specials: [],
    milestones: [],
    mechanics: {} as GameDataset['mechanics'],
  },
  speciesToLine: {},
};

let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown, at: string): RunEvent =>
  ({ seq: ++seq, at, type, payload }) as RunEvent;
const start = () => ev('run_started', { gameId: 'pla', version: 'legends-arceus', ruleset: buildRuleset('standard', 'pla') }, before(600));
const caught = (areaId: string, at: string, id = `p-${areaId}`) =>
  ev('encounter_resolved', { areaId, species: 'barboach', outcome: 'caught', pokemonId: id, level: 20 }, at);

describe('encounter-table update offer', () => {
  it('offers an area used before the revision, once', () => {
    const events = [start(), caught('lake-valor', before(60)), caught('gapejaw-bog', before(50))];
    const s = deriveState(events, ctx);
    expect(poolUpdateOffer(s, updated)?.id).toBe('r1');
    expect(poolUpdateOffer(s, unchanged)).toBeNull();
    expect(pendingPoolUpdates(s, ctx).map((p) => p.area.id)).toEqual(['lake-valor']);
  });

  it('does not offer areas first used after the revision, or never used', () => {
    expect(poolUpdateOffer(deriveState([start(), caught('lake-valor', after(5))], ctx), updated)).toBeNull();
    expect(poolUpdateOffer(deriveState([start()], ctx), updated)).toBeNull();
  });

  it('counts a roll made before the revision even if resolved after it', () => {
    const events = [
      start(),
      ev('encounter_rolled', { areaId: 'lake-valor', species: 'barboach' }, before(10)),
      caught('lake-valor', after(10)),
    ];
    expect(poolUpdateOffer(deriveState(events, ctx), updated)).not.toBeNull();
  });

  it('reroll undoes the encounter (and its Pokémon) and clears the offer', () => {
    const events = [
      start(),
      caught('lake-valor', before(60)),
      ev('encounter_pool_update_handled', { areaId: 'lake-valor', revisionId: 'r1', reroll: true }, after(1)),
    ];
    const s = deriveState(events, ctx);
    expect(s.encounterOutcomes['lake-valor']).toBeUndefined();
    expect(s.pokemon['p-lake-valor']).toBeUndefined();
    expect(poolUpdateOffer(s, updated)).toBeNull();
    // the fresh encounter afterwards isn't offered again
    const s2 = deriveState([...events, caught('lake-valor', after(2), 'p2')], ctx);
    expect(s2.pokemon.p2).toBeDefined();
    expect(poolUpdateOffer(s2, updated)).toBeNull();
  });

  it('keep leaves the catch alone and clears the offer', () => {
    const s = deriveState(
      [
        start(),
        caught('lake-valor', before(60)),
        ev('encounter_pool_update_handled', { areaId: 'lake-valor', revisionId: 'r1', reroll: false }, after(1)),
      ],
      ctx,
    );
    expect(s.pokemon['p-lake-valor']).toBeDefined();
    expect(poolUpdateOffer(s, updated)).toBeNull();
  });

  it('a second answer for the same revision is a no-op (offered once)', () => {
    const s = deriveState(
      [
        start(),
        caught('lake-valor', before(60)),
        ev('encounter_pool_update_handled', { areaId: 'lake-valor', revisionId: 'r1', reroll: false }, after(1)),
        ev('encounter_pool_update_handled', { areaId: 'lake-valor', revisionId: 'r1', reroll: true }, after(3)),
      ],
      ctx,
    );
    expect(s.pokemon['p-lake-valor']).toBeDefined();
  });

  it('is never offered on finished runs', () => {
    const s = deriveState(
      [start(), caught('lake-valor', before(60)), ev('run_ended', { result: 'victory' }, after(1))],
      ctx,
    );
    expect(s.status).toBe('victory');
    expect(poolUpdateOffer(s, updated)).toBeNull();
  });
});
