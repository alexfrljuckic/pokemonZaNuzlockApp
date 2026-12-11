import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { specialAppliesToVersion, type GameDataset } from '../src/index.js';

// Pokémon X / Y dataset invariants (owner decisions + data shape).
const xy = JSON.parse(readFileSync(new URL('../../datasets/games/xy.json', import.meta.url), 'utf8')) as GameDataset;
const slots = xy.areas.flatMap((a) => a.encounters.map((e) => ({ area: a.id, ...e })));

describe('X/Y dataset', () => {
  it('has both versions and the PokeAPI version group for movepools', () => {
    expect(xy.versions).toEqual(['x', 'y']);
    expect(xy.pokeapiVersionGroups).toEqual(['x-y']);
  });

  it('excludes hordes, the Friend Safari and the Berry Fields (owner decisions)', () => {
    expect(slots.some((s) => s.methods.includes('horde'))).toBe(false);
    expect(xy.areas.some((a) => a.id.startsWith('friend-safari') || a.id === 'berry-fields')).toBe(false);
  });

  it('records version exclusives (Route 2: Weedle in X, Caterpie in Y)', () => {
    const r2 = xy.areas.find((a) => a.id === 'route-2')!;
    expect(r2.encounters.find((e) => e.species === 'weedle')?.conditions?.version).toEqual(['x']);
    expect(r2.encounters.find((e) => e.species === 'caterpie')?.conditions?.version).toEqual(['y']);
  });

  it('every wild slot has a rate and a level range', () => {
    for (const s of slots) {
      expect(s.rate, `${s.area} ${s.species}`).toBeGreaterThan(0);
      expect(s.levelMin, `${s.area} ${s.species}`).toBeLessThanOrEqual(s.levelMax!);
    }
  });

  it('bosses run in story order and only rivals skip the level cap', () => {
    const ids = xy.milestones.map((m) => m.id);
    expect(ids.filter((id) => id.startsWith('gym-'))).toEqual([
      'gym-1-viola', 'gym-2-grant', 'gym-3-korrina', 'gym-4-ramos', 'gym-5-clemont', 'gym-6-valerie', 'gym-7-olympia', 'gym-8-wulfric',
    ]);
    expect(ids.indexOf('team-flare-lysandre')).toBeLessThan(ids.indexOf('gym-8-wulfric'));
    expect(ids.at(-1)).toBe('champion-diantha');
    for (const m of xy.milestones) expect(m.countsForLevelCap === false, m.id).toBe(m.type === 'rival');
  });

  it('rival battles have a team for every starter, holding the right counter-starter', () => {
    const line = (s: string) => (/chespin|quilladin|chesnaught/.test(s) ? 'grass' : /fennekin|braixen|delphox/.test(s) ? 'fire' : /froakie|frogadier|greninja/.test(s) ? 'water' : null);
    const beats: Record<string, string> = { grass: 'water', fire: 'grass', water: 'fire' };
    const typeOf: Record<string, string> = { chespin: 'grass', fennekin: 'fire', froakie: 'water' };
    for (const m of xy.milestones.filter((x) => x.type === 'rival')) {
      expect(Object.keys(m.rosterByStarter ?? {}).sort(), m.id).toEqual(['chespin', 'fennekin', 'froakie']);
      for (const [player, team] of Object.entries(m.rosterByStarter!)) {
        const rival = team.map((p) => line(p.species)).find(Boolean)!;
        const shauna = m.id.includes('shauna');
        // Serena/Calem pick the starter strong vs yours; Shauna the one weak vs yours
        expect(shauna ? beats[typeOf[player]] === rival : beats[rival] === typeOf[player], `${m.id} vs ${player}`).toBe(true);
      }
    }
  });

  it('box legendaries are version-locked specials', () => {
    const sp = Object.fromEntries(xy.specials.map((s) => [s.id, s]));
    expect(sp['static-xerneas'].conditions?.version).toEqual(['x']);
    expect(sp['static-yveltal'].conditions?.version).toEqual(['y']);
    expect(xy.specials.filter((s) => s.id.startsWith('starter-')).map((s) => s.species)).toEqual(['chespin', 'fennekin', 'froakie']);
  });

  it('offers only the legendary bird that matches the chosen starter', () => {
    const birds = xy.specials.filter((s) => ['articuno', 'zapdos', 'moltres'].includes(s.species));
    const shown = (starter: string | null) =>
      birds.filter((b) => specialAppliesToVersion(b, 'x', undefined, starter)).map((b) => b.species);
    expect(shown('chespin')).toEqual(['articuno']);
    expect(shown('fennekin')).toEqual(['zapdos']);
    expect(shown('froakie')).toEqual(['moltres']);
    expect(shown(null)).toEqual(['articuno', 'zapdos', 'moltres']); // no starter chosen yet
  });
});
