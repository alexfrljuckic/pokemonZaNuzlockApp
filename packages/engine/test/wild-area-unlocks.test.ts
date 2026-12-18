import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  baseUnlockSpecies,
  buildRuleset,
  classifyEncounterPool,
  deriveState,
  encounterRollInfo,
  encounterTimeline,
  filterEncounterPool,
  unlockAreas,
  unlockTiers,
  zoneIdOfUnlock,
  type Area,
  type EncounterSlot,
  type EngineContext,
  type GameDataset,
  type RunEvent,
} from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const real = JSON.parse(readFileSync(join(here, '../../datasets/games/swsh.json'), 'utf8')) as GameDataset;

const slot = (species: string, levelMin: number | undefined, methods = ['walk']): EncounterSlot => ({
  species,
  methods,
  ...(levelMin != null ? { levelMin, levelMax: levelMin } : {}),
});

// caps [20,25,30,35,40,45,50,55,100]
const zone: Area = {
  id: 'test-zone',
  name: 'Test Zone',
  unlockAfter: null,
  tags: ['wild-area'],
  encounters: [
    slot('a', 5), slot('b', 12), slot('c', 20), // badge 0: 3 species (first tier, always)
    slot('d', 24), slot('e', 25), // badge 1: +2 (below threshold)
    slot('f', 30), slot('g', 28), slot('h', 29), // badge 2: +3 → accumulates to 5 → tier at 2
    slot('i', 36), // badge 4: +1 only
    slot('j', 50, ['max-raid']), // raid den: ignored
    { species: 'k', methods: ['walk'] }, // no level data: ignored
    slot('l', 90), // badge 8: +1 leftover
  ],
};
const gyms = Array.from({ length: 8 }, (_, i) => ({ id: `gym-${i + 1}`, name: `Gym ${i + 1}`, type: 'gym', order: i + 1, aceLevel: 20 + i * 5 }));
const baseDs: GameDataset = {
  ...real,
  areas: [zone],
  milestones: gyms as GameDataset['milestones'],
  catchLevelByBadges: [20, 25, 30, 35, 40, 45, 50, 55, 100],
  levelScalingAreaTags: ['dlc:isle-of-armor'],
};
const ctx: EngineContext = { dataset: baseDs, speciesToLine: {} };

let seq = 0;
const ev = (type: string, payload: object): RunEvent =>
  ({ seq: ++seq, at: new Date(2026, 0, 1, 0, 0, seq).toISOString(), type, payload }) as RunEvent;
const start = (ruleset = buildRuleset('standard', 'swsh')) => ev('run_started', { gameId: 'swsh', version: 'sword', ruleset });
const badges = (n: number) => Array.from({ length: n }, (_, i) => ev('milestone_cleared', { milestoneId: `gym-${i + 1}` }));
const run = (n: number, extra: RunEvent[] = [], c = ctx) => deriveState([start(), ...badges(n), ...extra], c);

describe('unlockTiers', () => {
  it('first tier is the first badge with anything catchable; later tiers need `threshold` new species', () => {
    const t = unlockTiers(zone, ctx, 5);
    expect(t.map((x) => x.badges)).toEqual([0, 2]);
    expect(t[0]).toEqual({ badges: 0, species: ['a', 'b', 'c'] });
    // d,e (badge 1) accumulate with f,g,h (badge 2) into one tier at 2 (i, l are leftovers)
    expect(t[1].species.slice(0, 5)).toEqual(['d', 'e', 'f', 'g', 'h']);
  });

  it('leftovers below the threshold join the last tier; raid-only and level-less species are ignored', () => {
    const t = unlockTiers(zone, ctx, 5);
    expect(t).toHaveLength(2);
    expect(t[1].species).toEqual(['d', 'e', 'f', 'g', 'h', 'i', 'l']);
    const all = t.flatMap((x) => x.species);
    expect(all).not.toContain('j');
    expect(all).not.toContain('k');
  });

  it('a lower threshold makes more tiers', () => {
    expect(unlockTiers(zone, ctx, 2).map((x) => x.badges)).toEqual([0, 1, 2, 8]) // i (badge 4) accumulates with l (badge 8);
  });

  it('zones that are not wild-area, or whose tag scales with badges, have none', () => {
    expect(unlockTiers({ ...zone, tags: ['route'] }, ctx, 5)).toEqual([]);
    expect(unlockTiers({ ...zone, tags: ['wild-area', 'dlc:isle-of-armor'] }, ctx, 5)).toEqual([]);
    expect(unlockTiers(zone, { ...ctx, dataset: { ...baseDs, catchLevelByBadges: undefined } }, 5)).toEqual([]);
  });
});

describe('virtual unlock areas', () => {
  it('open and close by gyms cleared; the id embeds the badge count', () => {
    const closed = unlockAreas(zone, run(1), ctx);
    expect(closed.map((u) => [u.area.id, u.open])).toEqual([['test-zone~b2', false]]);
    expect(unlockAreas(zone, run(2), ctx)[0].open).toBe(true);
    expect(zoneIdOfUnlock('test-zone~b2')).toBe('test-zone');
    expect(unlockAreas(zone, run(2), ctx)[0].area.encounters.map((e) => e.species)).toEqual(['d', 'e', 'f', 'g', 'h', 'i', 'l']);
  });

  it('is off (no unlocks, no base restriction) when the rule is absent from the run', () => {
    const rs = buildRuleset('standard', 'swsh');
    delete rs.rules['wild-area-unlocks'];
    const s = deriveState([start(rs)], ctx);
    expect(unlockAreas(zone, s, ctx)).toEqual([]);
    expect(baseUnlockSpecies(zone, s, ctx)).toBeNull();
    expect(new Set(filterEncounterPool(s, zone, ctx).map((e) => e.species)).has('l')).toBe(true);
  });

  it("the zone's own pool is limited to its first tier (plus level-less species)", () => {
    const s = run(0);
    const species = new Set(classifyEncounterPool(s, zone, ctx).map((e) => e.slot.species));
    expect(species).toEqual(new Set(['a', 'b', 'c', 'k']));
  });

  it('a roll + catch on a virtual id works and leaves the zone own outcome alone', () => {
    const s0 = run(2);
    const [u] = unlockAreas(zone, s0, ctx);
    expect(encounterRollInfo(s0, u.area, ctx).enabled).toBe(true);
    const s = run(2, [
      ev('encounter_rolled', { areaId: u.area.id, species: 'f' }),
      ev('encounter_resolved', { areaId: u.area.id, species: 'f', outcome: 'caught', pokemonId: 'p1', level: 30 }),
    ]);
    expect(s.encounterOutcomes[u.area.id]).toBe('caught');
    expect(s.encounterOutcomes[zone.id]).toBeUndefined();
    expect(s.pokemon.p1.origin?.areaId).toBe('test-zone~b2');
    expect(filterEncounterPool(s, u.area, ctx)).toEqual([]);
    expect(filterEncounterPool(s, zone, ctx).length).toBeGreaterThan(0);
    expect(unlockAreas(zone, s, ctx)[0].outcome).toBe('caught');
    // reset frees only the virtual encounter
    const r = run(2, [
      ev('encounter_resolved', { areaId: u.area.id, species: 'f', outcome: 'caught', pokemonId: 'p1', level: 30 }),
      ev('encounter_resolved', { areaId: zone.id, species: 'a', outcome: 'caught', pokemonId: 'p2', level: 5 }),
      ev('encounter_reset', { areaId: u.area.id }),
    ]);
    expect(r.encounterOutcomes[u.area.id]).toBeUndefined();
    expect(r.encounterOutcomes[zone.id]).toBe('caught');
    expect(r.pokemon.p1).toBeUndefined();
  });

  it('dupes carry across a zone and its unlock areas', () => {
    const s = run(2, [ev('encounter_resolved', { areaId: zone.id, species: 'a', outcome: 'caught', pokemonId: 'p1', level: 5 })]);
    const alt: Area = { ...zone, id: 'other~b2', encounters: [slot('a', 5), slot('f', 30)] };
    expect(classifyEncounterPool(s, alt, ctx).find((e) => e.slot.species === 'a')?.available).toBe(false);
  });
});

describe('encounterTimeline', () => {
  it('lists openings by badge count and what is open now', () => {
    const t0 = encounterTimeline([zone], run(0), ctx);
    expect(t0.steps.map((s) => s.badges)).toEqual([0, 2]);
    expect(t0.steps[1].opens).toEqual([{ zoneId: 'test-zone', areaId: 'test-zone~b2', name: 'Test Zone', newSpecies: 7 }]);
    expect(t0.openNow.map((o) => o.areaId)).toEqual(['test-zone']);
    expect(t0.catchLimit).toBe(20);
    const t2 = encounterTimeline([zone], run(2), ctx);
    expect(t2.openNow.map((o) => o.areaId)).toEqual(['test-zone', 'test-zone~b2']);
    const used = run(2, [ev('encounter_resolved', { areaId: zone.id, species: 'a', outcome: 'skipped' })]);
    expect(encounterTimeline([zone], used, ctx).openNow.map((o) => o.areaId)).toEqual(['test-zone~b2']);
  });

  it('is empty when the rule is off', () => {
    const rs = buildRuleset('standard', 'swsh');
    delete rs.rules['wild-area-unlocks'];
    expect(encounterTimeline([zone], deriveState([start(rs)], ctx), ctx).steps).toEqual([]);
  });
});

describe('Sword/Shield dataset', () => {
  const rctx: EngineContext = { dataset: real, speciesToLine: {} };
  const tiersOf = (id: string) => unlockTiers(real.areas.find((a) => a.id === id)!, rctx, 5);
  const wild = real.areas.filter((a) => a.tags.includes('wild-area'));

  it('rule defaults on for new runs with threshold 5', () => {
    expect(buildRuleset('standard', 'swsh').rules['wild-area-unlocks']).toEqual({ enabled: true, params: { threshold: 5 } });
    expect(buildRuleset('standard', 'pla').rules['wild-area-unlocks']).toBeUndefined();
  });

  it('base-game Wild Area has roughly 43-52 encounters (zones own + unlocks)', () => {
    const base = wild.filter((a) => !a.tags.some((t) => t.startsWith('dlc:')));
    const total = base.reduce((n, a) => n + unlockTiers(a, rctx, 5).length, 0);
    expect(total).toBe(52); // measured: 18 zones + 34 unlocks
    expect(total).toBeGreaterThanOrEqual(35);
    expect(total).toBeLessThanOrEqual(55);
  });

  it('Rolling Fields opens at 0, 2 and 3 badges; Bridge Field at 2, 4, 6, 8', () => {
    expect(tiersOf('rolling-fields').map((t) => t.badges)).toEqual([0, 2, 3]);
    expect(tiersOf('bridge-field').map((t) => t.badges)).toEqual([2, 4, 6, 8]);
  });

  it('Isle of Armor zones have no unlocks; Crown Tundra zones have a single tier at 8 badges', () => {
    const isle = wild.filter((a) => a.tags.includes('dlc:isle-of-armor'));
    const crown = wild.filter((a) => a.tags.includes('dlc:crown-tundra'));
    expect(isle.length).toBeGreaterThan(0);
    expect(crown.length).toBeGreaterThan(0);
    for (const a of isle) expect(unlockTiers(a, rctx, 5)).toEqual([]);
    for (const a of crown) expect(unlockTiers(a, rctx, 5).map((t) => t.badges)).toEqual([8]);
  });

  it('dlcAdvice covers both expansions', () => {
    expect(real.dlcAdvice?.map((d) => [d.tag, d.afterBadges])).toEqual([
      ['dlc:isle-of-armor', 2],
      ['dlc:crown-tundra', 8],
    ]);
  });
});
