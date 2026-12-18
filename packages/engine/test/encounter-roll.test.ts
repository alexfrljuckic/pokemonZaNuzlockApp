import { describe, expect, it } from 'vitest';
import {
  buildRuleset,
  classifyEncounterPool,
  deriveState,
  encounterRollInfo,
  rollEncounterSpecies,
  type Area,
  type EngineContext,
  type GameDataset,
  type RunEvent,
} from '../src/index.js';

// One open-world area with three species (bidoof listed twice, two methods).
const area: Area = {
  id: 'horseshoe-plains',
  name: 'Horseshoe Plains',
  unlockAfter: null,
  tags: ['named-location'],
  encounters: [
    { species: 'bidoof', methods: ['walk'], rate: 40 },
    { species: 'bidoof', methods: ['tree'], rate: 10 },
    { species: 'starly', methods: ['walk'], rate: 30 },
    { species: 'shinx', methods: ['walk'], rate: 20 },
  ],
};
const other: Area = { ...area, id: 'floaro-gardens', name: 'Floaro Gardens' };
const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'pla',
  name: 'Test PLA',
  versions: ['legends-arceus'],
  areas: [area, other],
  specials: [],
  milestones: [],
  mechanics: {} as GameDataset['mechanics'],
};
const ctx: EngineContext = {
  dataset,
  speciesToLine: { bidoof: 'bidoof', bibarel: 'bidoof', starly: 'starly', shinx: 'shinx' },
};

let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown): RunEvent =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload }) as RunEvent;
const start = (rerolls?: number, enabled = true) => {
  const ruleset = buildRuleset('standard', 'pla');
  ruleset.rules['random-encounter-roll'] = { enabled, params: { rerolls: rerolls ?? 1 } };
  return ev('run_started', { gameId: 'pla', version: 'legends-arceus', ruleset });
};
const available = (events: RunEvent[], a: Area = area) =>
  [...new Set(classifyEncounterPool(deriveState(events, ctx), a, ctx).filter((e) => e.available).map((e) => e.slot.species))];

describe('random-encounter-roll', () => {
  it('is on by default for the overworld-spawn games (PLA, Z-A, SV, SwSh) only, with one reroll', () => {
    expect(buildRuleset('standard', 'pla').rules['random-encounter-roll']).toEqual({ enabled: true, params: { rerolls: 1 } });
    expect(buildRuleset('standard', 'plza').rules['random-encounter-roll']?.enabled).toBe(true);
    expect(buildRuleset('standard', 'sv').rules['random-encounter-roll']).toEqual({ enabled: true, params: { rerolls: 1 } });
    expect(buildRuleset('standard', 'bdsp').rules['random-encounter-roll']).toBeUndefined();
    expect(buildRuleset('standard', 'swsh').rules['random-encounter-roll']).toEqual({ enabled: true, params: { rerolls: 1 } });
    expect(buildRuleset('standard', 'xy').rules['random-encounter-roll']).toBeUndefined();
  });

  it('SV: candidates respect version exclusives and need no spawn rates', () => {
    const svArea: Area = {
      id: 'south-province-area-one',
      name: 'South Province (Area One)',
      unlockAfter: null,
      tags: [],
      encounters: [
        { species: 'lechonk', methods: ['walk'] },
        { species: 'drifloon', methods: ['walk'], conditions: { version: ['scarlet'] } },
        { species: 'misdreavus', methods: ['walk'], conditions: { version: ['violet'] } },
      ],
    };
    const svCtx: EngineContext = {
      dataset: { ...dataset, gameId: 'sv', versions: ['scarlet', 'violet'], areas: [svArea] },
      speciesToLine: {},
    };
    const svStart = (version: string) =>
      ev('run_started', { gameId: 'sv', version, ruleset: buildRuleset('standard', 'sv') });
    const info = (version: string) => encounterRollInfo(deriveState([svStart(version)], svCtx), svArea, svCtx);
    expect(info('scarlet')).toMatchObject({ enabled: true, candidates: ['lechonk', 'drifloon'] });
    expect(info('violet')).toMatchObject({ enabled: true, candidates: ['lechonk', 'misdreavus'] });
  });

  it('before a roll: offers each distinct legal species once, nothing restricted yet', () => {
    const state = deriveState([start()], ctx);
    const info = encounterRollInfo(state, area, ctx);
    expect(info).toEqual({ enabled: true, target: null, rerollsLeft: 1, candidates: ['bidoof', 'starly', 'shinx'], aboveLimit: 0, catchLimit: null, weathers: [], weather: null, outOfWeather: 0 });
    expect(available([start()])).toEqual(['bidoof', 'starly', 'shinx']);
  });

  it('after a roll only the rolled species is catchable; the rest are "not-rolled"', () => {
    const events = [start(), ev('encounter_rolled', { areaId: area.id, species: 'starly' })];
    expect(available(events)).toEqual(['starly']);
    const reasons = classifyEncounterPool(deriveState(events, ctx), area, ctx)
      .filter((e) => !e.available)
      .map((e) => e.reason);
    expect(new Set(reasons)).toEqual(new Set(['not-rolled']));
    // other areas are untouched
    expect(available(events, other)).toEqual(['bidoof', 'starly', 'shinx']);
  });

  it('counts rerolls and stops at the limit', () => {
    const events = [
      start(1),
      ev('encounter_rolled', { areaId: area.id, species: 'starly' }),
      ev('encounter_rolled', { areaId: area.id, species: 'shinx', reroll: true }),
    ];
    const info = encounterRollInfo(deriveState(events, ctx), area, ctx);
    expect(info.target).toBe('shinx');
    expect(info.rerollsLeft).toBe(0);
  });

  it('encounter_reset clears the roll and its rerolls', () => {
    const events = [
      start(),
      ev('encounter_rolled', { areaId: area.id, species: 'starly' }),
      ev('encounter_resolved', { areaId: area.id, species: 'starly', outcome: 'failed' }),
      ev('encounter_reset', { areaId: area.id }),
    ];
    const state = deriveState(events, ctx);
    expect(state.encounterRolls[area.id]).toBeUndefined();
    expect(encounterRollInfo(state, area, ctx).rerollsLeft).toBe(1);
  });

  it('a roll that became a dupe is void: full pool shows again', () => {
    const events = [
      start(),
      ev('encounter_rolled', { areaId: area.id, species: 'bidoof' }),
      // caught a Bibarel elsewhere first → bidoof is now a dupe here
      ev('encounter_resolved', { areaId: other.id, species: 'bibarel', outcome: 'caught', pokemonId: 'p1' }),
    ];
    const info = encounterRollInfo(deriveState(events, ctx), area, ctx);
    expect(info.target).toBeNull();
    expect(info.candidates).toEqual(['starly', 'shinx']);
    expect(available(events)).toEqual(['starly', 'shinx']);
  });

  it('switched off, rolls are ignored', () => {
    const events = [start(1, false), ev('encounter_rolled', { areaId: area.id, species: 'starly' })];
    expect(available(events)).toEqual(['bidoof', 'starly', 'shinx']);
    expect(encounterRollInfo(deriveState(events, ctx), area, ctx).enabled).toBe(false);
  });

  it('rollEncounterSpecies picks uniformly and avoids the current target on a reroll', () => {
    expect(rollEncounterSpecies(['a', 'b', 'c'], null, () => 0)).toBe('a');
    expect(rollEncounterSpecies(['a', 'b', 'c'], null, () => 0.99)).toBe('c');
    expect(rollEncounterSpecies(['a', 'b'], 'a', () => 0)).toBe('b');
    expect(rollEncounterSpecies(['a'], 'a', () => 0)).toBe('a');
    expect(rollEncounterSpecies([], null)).toBeNull();
  });
});

describe('tera-pokemon-count (SV overworld Tera Pokémon)', () => {
  const svArea: Area = {
    id: 'alfornada-cavern',
    name: 'Alfornada Cavern',
    unlockAfter: null,
    tags: [],
    encounters: [
      { species: 'umbreon', methods: ['walk'] },
      { species: 'umbreon', methods: ['tera'], levelMin: 50, levelMax: 50, teraType: 'dark' },
      { species: 'houndoom', methods: ['tera'], levelMin: 42, levelMax: 42, teraType: 'ghost' },
    ],
  };
  const svCtx: EngineContext = {
    dataset: { ...dataset, gameId: 'sv', versions: ['scarlet', 'violet'], areas: [svArea] },
    speciesToLine: {},
  };
  const pool = (tera: boolean | undefined) => {
    const ruleset = buildRuleset('standard', 'sv');
    if (tera === undefined) delete ruleset.rules['tera-pokemon-count'];
    else ruleset.rules['tera-pokemon-count'] = { enabled: tera, params: {} };
    const s = deriveState([ev('run_started', { gameId: 'sv', version: 'scarlet', ruleset })], svCtx);
    return encounterRollInfo(s, svArea, svCtx).candidates;
  };

  it('is on by default for SV only', () => {
    expect(buildRuleset('standard', 'sv').rules['tera-pokemon-count']?.enabled).toBe(true);
    expect(buildRuleset('standard', 'pla').rules['tera-pokemon-count']).toBeUndefined();
  });

  it('on (and absent, for older runs): Tera-only species can be rolled', () => {
    expect(pool(true)).toEqual(['umbreon', 'houndoom']);
    expect(pool(undefined)).toEqual(['umbreon', 'houndoom']);
  });

  it('off: Tera slots leave the pool, but the species ordinary spawn there still counts', () => {
    expect(pool(false)).toEqual(['umbreon']);
  });

  it('alphas-count still gates PLA alphas through the same mechanism', () => {
    const ruleset = buildRuleset('standard', 'pla'); // alphas-count off by default
    const s = deriveState([ev('run_started', { gameId: 'pla', version: 'legends-arceus', ruleset })], ctx);
    const alphaArea: Area = { ...area, id: 'alpha-test', encounters: [...area.encounters, { species: 'rapidash', methods: ['alpha'] }] };
    expect(encounterRollInfo(s, alphaArea, ctx).candidates).not.toContain('rapidash');
  });
});

describe('random-encounter-roll in Sword/Shield', () => {
  it('never rolls a raid-den-only species', () => {
    const swArea: Area = {
      id: 'rolling-fields',
      name: 'Rolling Fields',
      unlockAfter: null,
      tags: ['wild-area'],
      encounters: [
        { species: 'bunnelby', methods: ['walk'], rate: 40 },
        { species: 'wooloo', methods: ['grass'], rate: 30 },
        { species: 'diglett', methods: ['max-raid'] },
      ],
    };
    const swCtx: EngineContext = { dataset: { ...dataset, gameId: 'swsh', versions: ['sword', 'shield'], areas: [swArea] }, speciesToLine: {} };
    const s = deriveState([ev('run_started', { gameId: 'swsh', version: 'sword', ruleset: buildRuleset('standard', 'swsh') })], swCtx);
    expect(encounterRollInfo(s, swArea, swCtx).candidates).toEqual(['bunnelby', 'wooloo']);
  });

  it('rolls strong Pokémon by default, and skips them when rollStrong is off', () => {
    const swArea: Area = {
      id: 'giants-cap',
      name: "Giant's Cap",
      unlockAfter: null,
      tags: ['wild-area'],
      encounters: [
        { species: 'roggenrola', methods: ['walk'], rate: 40 },
        { species: 'steelix', methods: ['strong'], levelMin: 36, levelMax: 36 },
      ],
    };
    const swCtx: EngineContext = { dataset: { ...dataset, gameId: 'swsh', versions: ['sword', 'shield'], areas: [swArea] }, speciesToLine: {} };
    const on = deriveState([ev('run_started', { gameId: 'swsh', version: 'sword', ruleset: buildRuleset('standard', 'swsh') })], swCtx);
    expect(encounterRollInfo(on, swArea, swCtx).candidates).toEqual(['roggenrola', 'steelix']);
    const rs = buildRuleset('standard', 'swsh');
    rs.rules['random-encounter-roll'] = { ...rs.rules['random-encounter-roll']!, params: { rerolls: 1, rollStrong: false } };
    const off = deriveState([ev('run_started', { gameId: 'swsh', version: 'sword', ruleset: rs })], swCtx);
    expect(encounterRollInfo(off, swArea, swCtx).candidates).toEqual(['roggenrola']);
  });
});

describe('badge catch limit (Sword/Shield)', () => {
  const zone: Area = {
    id: 'rolling-fields',
    name: 'Rolling Fields',
    unlockAfter: null,
    tags: ['wild-area'],
    encounters: [
      { species: 'bunnelby', methods: ['walk'], rate: 40, levelMin: 3, levelMax: 6 },
      { species: 'nickit', methods: ['grass'], rate: 30, levelMin: 18, levelMax: 22 },
      { species: 'onix', methods: ['strong'], levelMin: 26, levelMax: 26 },
    ],
  };
  const gyms = ['gym-1', 'gym-2'].map((id, i) => ({ id, name: id, type: 'gym', order: i + 1, aceLevel: 20 + i }));
  const swCtx: EngineContext = {
    dataset: { ...dataset, gameId: 'swsh', versions: ['sword'], areas: [zone], milestones: gyms, catchLevelByBadges: [20, 25, 30, 35, 40, 45, 50, 55, 100] },
    speciesToLine: {},
  };
  const start = ev('run_started', { gameId: 'swsh', version: 'sword', ruleset: buildRuleset('standard', 'swsh') });

  it('is on by default for new Sword/Shield runs', () => {
    expect(buildRuleset('standard', 'swsh').rules['badge-catch-limit']?.enabled).toBe(true);
    expect(buildRuleset('standard', 'pla').rules['badge-catch-limit']).toBeUndefined();
  });

  it('with no badges (Lv 20) the roll skips the Lv 26 strong Onix, and says so', () => {
    const r = encounterRollInfo(deriveState([start], swCtx), zone, swCtx);
    expect(r.candidates).toEqual(['bunnelby', 'nickit']);
    expect(r.aboveLimit).toBe(1);
    expect(r.catchLimit).toBe(20);
  });

  it('each badge raises the limit (2 badges: Lv 30) and Onix becomes rollable', () => {
    const s = deriveState([start, ev('milestone_cleared', { milestoneId: 'gym-1' }), ev('milestone_cleared', { milestoneId: 'gym-2' })], swCtx);
    const r = encounterRollInfo(s, zone, swCtx);
    expect(r.catchLimit).toBe(30);
    expect(r.candidates).toEqual(['bunnelby', 'nickit', 'onix']);
    expect(r.aboveLimit).toBe(0);
  });

  it('an existing roll stays valid even if it is above the limit', () => {
    const s = deriveState([start, ev('encounter_rolled', { areaId: zone.id, species: 'onix' })], swCtx);
    expect(encounterRollInfo(s, zone, swCtx).target).toBe('onix');
  });
});


describe('random-encounter-roll: declared weather', () => {
  const wz: Area = {
    id: 'cloudy-zone',
    name: 'Cloudy Zone',
    unlockAfter: null,
    tags: [],
    encounters: [
      { species: 'bidoof', methods: ['walk'], rate: 40 },
      { species: 'starly', methods: ['walk'], rate: 30, conditions: { weather: ['cloudy', 'rain'] } },
      { species: 'shinx', methods: ['walk'], rate: 20, conditions: { weather: ['rain'] } },
    ] as Area['encounters'],
  };
  const wctx: EngineContext = {
    ...ctx,
    dataset: { ...dataset, areas: [area, other, wz], mechanics: { ...dataset.mechanics, rollWeather: true } },
  };

  it('offers the weathers that matter and filters candidates by the declared one', () => {
    const s = deriveState([start()], wctx);
    const any = encounterRollInfo(s, wz, wctx);
    expect(any.weathers).toEqual(['cloudy', 'rain']);
    expect(any.weather).toBeNull();
    expect(any.candidates.sort()).toEqual(['bidoof', 'shinx', 'starly']);
    const cloudy = encounterRollInfo(s, wz, wctx, { weather: 'cloudy' });
    expect(cloudy.candidates.sort()).toEqual(['bidoof', 'starly']);
    expect(cloudy.outOfWeather).toBe(1);
    // an unknown weather is ignored
    expect(encounterRollInfo(s, wz, wctx, { weather: 'snow' }).weather).toBeNull();
  });

  it('records the weather with the roll and keeps it for rerolls', () => {
    const events = [start(2), ev('encounter_rolled', { areaId: 'cloudy-zone', species: 'starly', weather: 'cloudy' })];
    let s = deriveState(events, wctx);
    expect(s.encounterRolls['cloudy-zone']).toMatchObject({ species: 'starly', weather: 'cloudy' });
    // once rolled, the recorded weather wins over a new declaration
    expect(encounterRollInfo(s, wz, wctx, { weather: 'rain' }).weather).toBe('cloudy');
    expect(encounterRollInfo(s, wz, wctx).candidates.sort()).toEqual(['bidoof', 'starly']);
    s = deriveState([...events, ev('encounter_rolled', { areaId: 'cloudy-zone', species: 'bidoof', reroll: true })], wctx);
    expect(s.encounterRolls['cloudy-zone']).toMatchObject({ species: 'bidoof', rerollsUsed: 1, weather: 'cloudy' });
  });

  it('offers no weather choice where weather does not matter, or where the game does not opt in', () => {
    expect(encounterRollInfo(deriveState([start()], ctx), area, ctx).weathers).toEqual([]);
    const noFlag: EngineContext = { ...ctx, dataset: { ...dataset, areas: [area, other, wz] } };
    const info = encounterRollInfo(deriveState([start()], noFlag), wz, noFlag, { weather: 'cloudy' });
    expect(info.weathers).toEqual([]);
    expect(info.weather).toBeNull();
    expect(info.candidates.sort()).toEqual(['bidoof', 'shinx', 'starly']);
  });
});
