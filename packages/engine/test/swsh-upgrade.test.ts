import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameDataset } from '../src/index.js';

// Sword/Shield data upgrades: wild levels, rival battles, route trainers.
const swsh = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8')) as GameDataset;
const wild = swsh.areas.flatMap((a) => a.encounters.filter((e) => !e.methods.includes('max-raid')));

describe('Sword/Shield wild levels', () => {
  it('almost every wild slot has a level range, and ranges are well-formed', () => {
    const withLevels = wild.filter((e) => e.levelMin != null);
    expect(withLevels.length / wild.length).toBeGreaterThan(0.95);
    for (const e of withLevels) expect(e.levelMin!).toBeLessThanOrEqual(e.levelMax!);
  });
});

describe('Sword/Shield rival battles', () => {
  const rivals = swsh.milestones.filter((m) => m.type === 'rival');

  it('never gate the level cap', () => {
    for (const m of rivals) expect(m.countsForLevelCap, m.id).toBe(false);
  });

  it("Hop's battles have one team per player starter, holding the starter weak to yours", () => {
    const line = (s: string) => (/grookey|thwackey|rillaboom/.test(s) ? 'grass' : /scorbunny|raboot|cinderace/.test(s) ? 'fire' : /sobble|drizzile|inteleon/.test(s) ? 'water' : null);
    const typeOf: Record<string, string> = { grookey: 'grass', scorbunny: 'fire', sobble: 'water' };
    const beats: Record<string, string> = { grass: 'water', fire: 'grass', water: 'fire' };
    const hop = rivals.filter((m) => m.rosterByStarter);
    expect(hop.length).toBeGreaterThanOrEqual(7);
    // Serebii's first Motostoke Hop team is Hop as your multi-battle PARTNER
    // against the Budew Drop Inn grunts, not a battle against him
    expect(rivals.some((m) => m.id === 'rival-hop-motostoke-1')).toBe(false);
    expect(rivals.find((m) => m.id === 'rival-hop-motostoke-2')?.name).toBe('Hop (Motostoke)');
    for (const m of hop) {
      expect(Object.keys(m.rosterByStarter!).sort(), m.id).toEqual(['grookey', 'scorbunny', 'sobble']);
      for (const [player, team] of Object.entries(m.rosterByStarter!)) {
        const hopsStarter = team.map((p) => line(p.species)).find(Boolean)!;
        expect(beats[typeOf[player]], `${m.id}: player ${player} vs Hop's ${hopsStarter}`).toBe(hopsStarter);
        // a single starter per team — not all three at once
        expect(team.filter((p) => line(p.species)).length, m.id).toBe(1);
      }
    }
  });

  it('keeps regional forms on rival teams (Bede\'s Ponyta is Galarian)', () => {
    const bede = swsh.milestones.find((m) => m.id === 'rival-bede-galar-mine-2')!;
    expect(bede.roster!.map((p) => p.species)).toContain('ponyta-galar');
  });

  it('rivals sit between the right gyms (story order)', () => {
    const order = (id: string) => swsh.milestones.find((m) => m.id === id)!.order;
    expect(order('rival-hop-route-2')).toBeLessThan(order('gym-1-milo'));
    expect(order('rival-marnie-motostoke')).toBeGreaterThan(order('gym-2-nessa'));
    // Hop is fought on Route 5 on the way to Hulbury; Bede in Galar Mine
    // No. 2 (Hulbury → Motostoke) comes after Nessa
    expect(order('rival-hop-route-5')).toBeGreaterThan(order('gym-1-milo'));
    expect(order('rival-hop-route-5')).toBeLessThan(order('gym-2-nessa'));
    expect(order('rival-bede-galar-mine-2')).toBeGreaterThan(order('gym-2-nessa'));
    expect(order('rival-bede-galar-mine-2')).toBeLessThan(order('rival-marnie-motostoke'));
    // Serebii's Galar Mine No. 2 Hop team is a multi-battle PARTNER, not a fight
    expect(swsh.milestones.some((m) => m.id === 'rival-hop-galar-mine-2')).toBe(false);
    expect(order('rival-marnie-motostoke')).toBeLessThan(order('gym-3-kabu'));
    expect(order('rival-marnie-route-9')).toBeLessThan(order('gym-7-piers'));
  });
});

describe('Sword/Shield Wild Area (rebuilt from Serebii, cross-checked with Gamer Guides)', () => {
  const area = (id: string) => swsh.areas.find((a) => a.id === id)!;
  const slot = (id: string, species: string) => area(id).encounters.filter((e) => e.species === species);

  it('splits encounter types instead of one merged walk list', () => {
    const methods = new Set(area('dappled-grove').encounters.flatMap((e) => e.methods));
    for (const m of ['walk', 'grass', 'berry-tree']) expect(methods.has(m), m).toBe(true);
  });

  it("Dappled Grove matches both sources: Skwovet/Cherubi only from berry trees, Oddish 60% overworld in clear weather", () => {
    // (raid-den slots are separate: Max Raid catches, not wild spawns)
    const wild = (id: string, sp: string) => slot(id, sp).filter((e) => e.methods[0] !== 'max-raid');
    expect(wild('dappled-grove', 'skwovet').map((e) => e.methods[0])).toEqual(['berry-tree']);
    expect(wild('dappled-grove', 'cherubi').map((e) => e.methods[0])).toEqual(['berry-tree']);
    const oddish = slot('dappled-grove', 'oddish').find((e) => e.methods[0] === 'walk')!;
    expect(oddish.rate).toBe(60);
    expect(oddish.conditions?.weather).toContain('clear');
  });

  it("no longer lists trainers' or raid-den Pokémon as wild spawns", () => {
    expect(slot('motostoke-outskirts', 'growlithe')).toEqual([]); // Police Officer Raymond's
    // raid den only: listed as a Max Raid den Pokémon, never as a wild spawn
    expect(slot('challenge-beach', 'drifloon').map((e) => e.methods)).toEqual([['max-raid']]);
  });

  it('keeps forms and the curated raid dens', () => {
    expect(slot('ballimere-lake', 'basculin-blue-striped').length).toBeGreaterThan(0);
    expect(area('rolling-fields').encounters.some((e) => e.methods.includes('max-raid'))).toBe(true);
  });

  it('marks strong wandering Pokémon separately, with a single level', () => {
    const strong = swsh.areas.flatMap((a) => a.encounters.filter((e) => e.methods.includes('strong')));
    expect(strong.length).toBeGreaterThan(0);
    for (const e of strong) expect(e.levelMax).toBeGreaterThanOrEqual(e.levelMin!);
  });
});

describe('Sword/Shield early-game "up next" order', () => {
  it('goes Route 1, Route 2, the South Wild Area, then Route 3 and Galar Mine (story order)', async () => {
    const { buildRuleset, deriveState, frontierAreas } = await import('../src/index.js');
    const d = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8'));
    const ctx = { dataset: d, speciesToLine: {} };
    const s = deriveState([{ seq: 1, at: new Date(1e12).toISOString(), type: 'run_started', payload: { gameId: 'swsh', version: 'sword', ruleset: buildRuleset('standard', 'swsh') } }], ctx);
    const base = d.areas.filter((a: { tags: string[] }) => !a.tags.some((t) => t.startsWith('dlc:')));
    const order = [...frontierAreas(base, s, d.milestones, 20)];
    expect(order.slice(0, 2)).toEqual(['route-1', 'route-2']);
    expect(order.indexOf('rolling-fields')).toBeLessThan(order.indexOf('route-3'));
    expect(order.indexOf('motostoke-riverbank')).toBeLessThan(order.indexOf('route-3'));
    expect(order.indexOf('route-3')).toBeLessThan(order.indexOf('galar-mine'));
    expect(order.indexOf('galar-mine')).toBeLessThan(order.indexOf('route-4'));
  });
});

describe('Sword/Shield Wild Area trainers', () => {
  it('has Breeder Chloe in Rolling Fields: the Lv 13 starters plus her Lv 30 and Lv 60 rematches', () => {
    const d = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8'));
    const rf = d.areas.find((a: { id: string }) => a.id === 'rolling-fields');
    const chloe = rf.trainers.filter((t: { name: string }) => t.name.startsWith('Chloe'));
    expect(chloe.map((t: { team: { level: number }[] }) => t.team[0].level)).toEqual([13, 30, 60]);
    expect(chloe[0].team.map((m: { species: string }) => m.species)).toEqual(['grookey', 'scorbunny', 'sobble']);
    expect(chloe.every((t: { class: string }) => t.class === 'Pokémon Breeder')).toBe(true);
  });
});


describe('Sword/Shield trainer duplicates', () => {
  const data = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8')) as GameDataset;
  const team = (t: { team: { species: string; level: number }[] }) => t.team.map((p) => `${p.species}:${p.level}`).join(',');

  it('no shown trainer repeats another shown trainer in the same area', () => {
    for (const a of data.areas) {
      const shown = (a.trainers ?? []).filter((t) => !t.duplicateOf).map(team);
      expect(new Set(shown).size, a.id).toBe(shown.length);
    }
  });

  it('Motostoke shows the two Budew Drop Inn grunts and their multi battle once each', () => {
    const moto = data.areas.find((a) => a.id === 'motostoke')!.trainers!;
    const grunts = moto.filter((t) => !t.duplicateOf && /yell/i.test(`${t.class} ${t.name}`));
    expect(grunts.map((t) => t.name)).toEqual([
      'Grunt (Budew Drop Inn)',
      'Grunt (Budew Drop Inn)',
      'Grunt Duo (Budew Drop Inn, Multi Battle with Hop)',
    ]);
    // the hidden copies stay in place so saved defeated marks keep their indices
    expect(moto[3].duplicateOf).toBe('motostoke#0');
    expect(moto[4].duplicateOf).toBe('motostoke#1');
  });
});

describe('Sword/Shield Galar Mine No. 2 grunts', () => {
  it('the two grunts at the end of the mine are one multi battle with Hop', () => {
    const data = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8')) as GameDataset;
    const ts = data.areas.find((a) => a.id === 'galar-mine-no-2')!.trainers!;
    const grunts = ts.filter((t) => !t.duplicateOf && /yell/i.test(`${t.class} ${t.name}`));
    expect(grunts).toHaveLength(1);
    expect(grunts[0].name).toBe('Grunt Duo (Multi Battle with Hop)');
    expect(grunts[0].team.map((p) => p.species)).toEqual(['linoone-galar', 'pancham', 'thievul', 'liepard']);
    expect(ts[3].duplicateOf).toBe('galar-mine-no-2#2');
  });
});

