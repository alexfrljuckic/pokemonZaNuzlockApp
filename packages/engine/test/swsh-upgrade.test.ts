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
    expect(hop.length).toBeGreaterThanOrEqual(9);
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
    expect(order('rival-marnie-motostoke')).toBeLessThan(order('gym-3-kabu'));
    expect(order('rival-marnie-route-9')).toBeLessThan(order('gym-7-piers'));
  });
});
