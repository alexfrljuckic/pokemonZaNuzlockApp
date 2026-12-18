import { describe, expect, it } from 'vitest';
import {
  buildRuleset,
  deriveState,
  raidInfo,
  raidTier,
  type Area,
  type EngineContext,
  type GameDataset,
  type RunEvent,
} from '../src/index.js';

// 'raid-encounters' (SV): one raid catch per area on top of the area's normal
// encounter. Raids aren't location-based — the pool is the area's region at
// the highest star tier the run has unlocked.

const paldea: Area = { id: 'south-province-area-one', name: 'South Province (Area One)', unlockAfter: null, tags: [], encounters: [{ species: 'lechonk', methods: ['walk'] }] };
const kitakami: Area = { id: 'apple-hills', name: 'Apple Hills', unlockAfter: null, tags: ['dlc:teal-mask'], encounters: [{ species: 'ekans', methods: ['walk'] }] };
const gym = (n: number) => ({ id: `gym-${n}`, name: `Gym ${n}`, type: 'gym' as const, order: n, aceLevel: 10 + n * 5 });

const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'sv',
  name: 'Test SV',
  versions: ['scarlet', 'violet'],
  areas: [paldea, kitakami],
  specials: [],
  milestones: [gym(1), gym(2), gym(3), gym(4), gym(5), gym(6), { id: 'finale', name: 'Finale', type: 'story', order: 9, aceLevel: 70 }],
  mechanics: {} as GameDataset['mechanics'],
  raids: {
    tiers: [
      { stars: 2, level: 20 },
      { stars: 3, level: 35 },
      { stars: 4, level: 45 },
      { stars: 5, level: 75 },
      { stars: 6, level: 75 },
    ],
    unlocks: [{ stars: 2 }, { stars: 3, gymsCleared: 3 }, { stars: 4, gymsCleared: 6 }, { stars: 5, afterAnyMilestone: ['finale'] }, { stars: 6, ruleParam: 'sixStar' }],
    defaultRegion: 'paldea',
    regionByAreaTag: { 'dlc:teal-mask': 'kitakami' },
    pools: {
      paldea: {
        '2': [{ species: 'pichu' }, { species: 'drifloon', version: ['scarlet'] }, { species: 'misdreavus', version: ['violet'] }, { species: 'pikachu' }],
        '3': [{ species: 'gardevoir' }],
        '4': [{ species: 'garchomp' }],
        '5': [{ species: 'dragonite' }],
        '6': [{ species: 'tyranitar' }],
      },
      kitakami: { '2': [{ species: 'ekans' }] },
    },
  },
};
const ctx: EngineContext = { dataset, speciesToLine: { pichu: 'pikachu', pikachu: 'pikachu', raichu: 'pikachu' } };

let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown): RunEvent =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload }) as RunEvent;
const start = (version = 'scarlet', raids = true, sixStar = false, levelCap = false) => {
  const ruleset = buildRuleset('standard', 'sv');
  ruleset.rules['raid-encounters'] = { enabled: raids, params: { sixStar } };
  ruleset.rules['level-cap'] = { enabled: levelCap, params: { mode: 'ace', offset: 0 } };
  return ev('run_started', { gameId: 'sv', version, ruleset });
};
const clear = (id: string) => ev('milestone_cleared', { milestoneId: id });
const raid = (areaId: string, species: string, pokemonId = `r-${areaId}`, outcome = 'caught') =>
  ev('raid_resolved', { areaId, species, outcome, pokemonId, level: 20 });
const species = (info: ReturnType<typeof raidInfo>) => info.candidates.map((c) => c.species);

describe('raid-encounters rule', () => {
  it('is SV-only and off by default', () => {
    expect(buildRuleset('standard', 'sv').rules['raid-encounters']).toEqual({ enabled: false, params: { sixStar: false } });
    expect(buildRuleset('standard', 'pla').rules['raid-encounters']).toBeUndefined();
  });

  it('offers nothing while the rule is off', () => {
    expect(raidInfo(deriveState([start('scarlet', false)], ctx), paldea, ctx).enabled).toBe(false);
  });
});

describe('star tier unlocks (highest tier only)', () => {
  const tierAfter = (events: RunEvent[]) => raidTier(deriveState(events, ctx), ctx)?.stars;
  it('starts at 2★, then 3★ at 3 gyms, 4★ at 6 gyms, 5★ after the finale', () => {
    expect(tierAfter([start()])).toBe(2);
    expect(tierAfter([start(), clear('gym-1'), clear('gym-2')])).toBe(2);
    expect(tierAfter([start(), clear('gym-1'), clear('gym-2'), clear('gym-3')])).toBe(3);
    expect(tierAfter([start(), ...[1, 2, 3, 4, 5, 6].map((n) => clear(`gym-${n}`))])).toBe(4);
    expect(tierAfter([start(), ...[1, 2, 3, 4, 5, 6].map((n) => clear(`gym-${n}`)), clear('finale')])).toBe(5);
  });

  it('counts gyms in any order (open-order game)', () => {
    expect(tierAfter([start(), clear('gym-6'), clear('gym-2'), clear('gym-4')])).toBe(3);
  });

  it('6★ needs the rule checkbox (Jacq postgame quest isn’t tracked)', () => {
    expect(tierAfter([start('scarlet', true, true)])).toBe(6);
  });

  it('only the highest tier is offered, at its fixed catch level', () => {
    const s = deriveState([start(), clear('gym-1'), clear('gym-2'), clear('gym-3')], ctx);
    const info = raidInfo(s, paldea, ctx);
    expect(info).toMatchObject({ enabled: true, stars: 3, level: 35, region: 'paldea' });
    expect(species(info)).toEqual(['gardevoir']);
  });
});

describe('raid pool', () => {
  it('uses the area’s region (DLC areas get the DLC pool)', () => {
    const s = deriveState([start()], ctx);
    expect(raidInfo(s, kitakami, ctx).region).toBe('kitakami');
    expect(species(raidInfo(s, kitakami, ctx))).toEqual(['ekans']);
  });

  it('filters version exclusives', () => {
    expect(species(raidInfo(deriveState([start('scarlet')], ctx), paldea, ctx))).toEqual(['pichu', 'drifloon', 'pikachu']);
    expect(species(raidInfo(deriveState([start('violet')], ctx), paldea, ctx))).toEqual(['pichu', 'misdreavus', 'pikachu']);
  });

  it('marks dupes (by evolution line) unavailable but keeps them listed', () => {
    const s = deriveState([start(), ev('encounter_resolved', { areaId: kitakami.id, species: 'raichu', outcome: 'caught', pokemonId: 'p1', level: 5 })], ctx);
    const byName = Object.fromEntries(raidInfo(s, paldea, ctx).candidates.map((c) => [c.species, c]));
    expect(byName.pichu).toMatchObject({ available: false, reason: 'dupes-clause' });
    expect(byName.pikachu).toMatchObject({ available: false, reason: 'dupes-clause' });
    expect(byName.drifloon.available).toBe(true);
  });

  it('flags a catch level above the level cap (allowed, not blocked)', () => {
    const capped = () => start('scarlet', true, false, true);
    // 3 gyms → 3★ (Lv 35); next boss gym-4 ace 30 → cap 30
    const s = deriveState([capped(), clear('gym-1'), clear('gym-2'), clear('gym-3')], ctx);
    expect(raidInfo(s, paldea, ctx).overCap).toBe(30);
    // at the start: 2★ Lv 20 vs gym-1 cap 15 → also flagged
    expect(raidInfo(deriveState([capped()], ctx), paldea, ctx).overCap).toBe(15);
    // no level-cap rule → nothing to flag
    expect(raidInfo(deriveState([start()], ctx), paldea, ctx).overCap).toBeNull();
  });
});

describe('raid slot in the event log', () => {
  it('is independent of the area encounter: neither uses up the other', () => {
    const s = deriveState([start(), raid(paldea.id, 'pichu')], ctx);
    expect(s.raidOutcomes[paldea.id]).toBe('caught');
    expect(s.encounterOutcomes[paldea.id]).toBeUndefined();
    expect(s.pokemon[`r-${paldea.id}`].origin).toEqual({ areaId: paldea.id, raid: true });

    const both = deriveState(
      [start(), ev('encounter_resolved', { areaId: paldea.id, species: 'lechonk', outcome: 'caught', pokemonId: 'e1', level: 3 }), raid(paldea.id, 'pichu')],
      ctx,
    );
    expect(both.encounterOutcomes[paldea.id]).toBe('caught');
    expect(both.raidOutcomes[paldea.id]).toBe('caught');
    expect(Object.keys(both.pokemon).sort()).toEqual(['e1', `r-${paldea.id}`]);
  });

  it('a second raid in the same area is ignored (first wins)', () => {
    const s = deriveState([start(), raid(paldea.id, 'pichu', 'a'), raid(paldea.id, 'drifloon', 'b')], ctx);
    expect(Object.keys(s.pokemon)).toEqual(['a']);
  });

  it('raid_reset frees the raid slot and removes only the raid catch', () => {
    const s = deriveState(
      [
        start(),
        ev('encounter_resolved', { areaId: paldea.id, species: 'lechonk', outcome: 'caught', pokemonId: 'e1', level: 3 }),
        raid(paldea.id, 'pichu', 'r1'),
        ev('raid_reset', { areaId: paldea.id }),
      ],
      ctx,
    );
    expect(s.raidOutcomes[paldea.id]).toBeUndefined();
    expect(Object.keys(s.pokemon)).toEqual(['e1']);
  });

  it('resetting the area encounter keeps the raid catch', () => {
    const s = deriveState(
      [
        start(),
        ev('encounter_resolved', { areaId: paldea.id, species: 'lechonk', outcome: 'caught', pokemonId: 'e1', level: 3 }),
        raid(paldea.id, 'pichu', 'r1'),
        ev('encounter_reset', { areaId: paldea.id }),
      ],
      ctx,
    );
    expect(Object.keys(s.pokemon)).toEqual(['r1']);
    expect(s.raidOutcomes[paldea.id]).toBe('caught');
  });

  it('areas with no wild encounters (towns) get no raid slot', () => {
    const town: Area = { id: 'cortondo', name: 'Cortondo', unlockAfter: null, tags: [], encounters: [] };
    expect(raidInfo(deriveState([start()], ctx), town, ctx).enabled).toBe(false);
  });

  it('records a failed or skipped raid without a Pokémon', () => {
    const s = deriveState([start(), ev('raid_resolved', { areaId: paldea.id, species: '', outcome: 'failed' })], ctx);
    expect(s.raidOutcomes[paldea.id]).toBe('failed');
    expect(Object.keys(s.pokemon)).toEqual([]);
  });
});

describe('rule conflicts', () => {
  it('raid-encounters and the honor no-raids rule declare each other (both sides)', async () => {
    const { RULES } = await import('../src/index.js');
    for (const def of Object.values(RULES)) {
      for (const other of def.conflictsWith ?? []) {
        expect(RULES[other], `${def.id} conflicts with unknown rule ${other}`).toBeTruthy();
        expect(RULES[other].conflictsWith ?? [], `${other} must declare ${def.id} back`).toContain(def.id);
      }
    }
    expect(RULES['raid-encounters'].conflictsWith).toContain('sv-no-raid-encounters');
  });

  it('no preset starts with both on', () => {
    for (const preset of ['standard', 'hardcore', 'casual']) {
      const r = buildRuleset(preset, 'sv').rules;
      expect(r['raid-encounters']?.enabled && r['sv-no-raid-encounters']?.enabled).toBeFalsy();
    }
  });
});

describe('Sword/Shield Max Raid dens (raid-encounters, den mode)', async () => {
  const { buildRuleset, classifyEncounterPool, deriveState, hasRaidSlot, raidInfo, usesDenRaids } = await import('../src/index.js');
  const zone = {
    id: 'rolling-fields', name: 'Rolling Fields', unlockAfter: null, tags: ['wild-area'],
    encounters: [
      { species: 'bunnelby', methods: ['walk'], rate: 40 },
      { species: 'wooloo', methods: ['max-raid'] },
      { species: 'sizzlipede', methods: ['max-raid'], conditions: { version: ['sword'] } },
      { species: 'vulpix', methods: ['max-raid'], conditions: { version: ['shield'] } },
    ],
  };
  const route = { id: 'route-1', name: 'Route 1', unlockAfter: null, tags: ['route'], encounters: [{ species: 'skwovet', methods: ['walk'] }] };
  const ctx = {
    dataset: { schemaVersion: 1, gameId: 'swsh', name: 't', versions: ['sword', 'shield'], areas: [zone, route], specials: [], milestones: [], mechanics: {} },
    speciesToLine: {},
  } as never;
  const rs = buildRuleset('standard', 'swsh');
  rs.rules['raid-encounters'] = { enabled: true, params: {} };
  const ev = (type: string, payload: unknown, seq: number) => ({ seq, at: new Date(1e12 + seq).toISOString(), type, payload }) as never;
  const state = deriveState([ev('run_started', { gameId: 'swsh', version: 'sword', ruleset: rs }, 1)], ctx);

  it('only areas with dens get a raid slot', () => {
    expect(usesDenRaids([zone, route] as never)).toBe(true);
    expect(hasRaidSlot(zone as never, true)).toBe(true);
    expect(hasRaidSlot(route as never, true)).toBe(false);
    expect(raidInfo(state, route as never, ctx).enabled).toBe(false);
  });

  it("offers this zone's den species for the run's version, with no fixed level", () => {
    const info = raidInfo(state, zone as never, ctx);
    expect(info.enabled).toBe(true);
    expect(info.candidates.map((c) => c.species)).toEqual(['wooloo', 'sizzlipede']);
    expect(info.level).toBe(0);
  });

  it('keeps den Pokémon out of the normal encounter pool', () => {
    expect(classifyEncounterPool(state, zone as never, ctx).map((e) => e.slot.species)).toEqual(['bunnelby']);
  });
});
