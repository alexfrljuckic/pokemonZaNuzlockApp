import { describe, expect, it } from 'vitest';
import { ALT_MAPS, DATASETS, GAME_MAPS, GAMES, MAP_NAME, gameName, openBossOrderFor } from './index';

// The dataset-guard contract RunView's unsupported-run panel relies on:
// unknown/legacy game ids must look up to undefined (and get caught by the
// guard) rather than reaching deriveState.
describe('dataset registry guard', () => {
  it('resolves every registered game', () => {
    for (const g of GAMES) {
      expect(DATASETS[g.dataset.gameId]).toBe(g.dataset);
    }
  });

  it('is undefined for unknown game ids', () => {
    expect(DATASETS['no-such-game']).toBeUndefined();
  });
});

describe('gameName', () => {
  it('returns the friendly name without the franchise prefix', () => {
    for (const g of GAMES) {
      const name = gameName(g.dataset.gameId);
      expect(name).not.toMatch(/^Pokémon\s/);
      expect(name.length).toBeGreaterThan(0);
    }
  });

  it('falls back to the raw id for unknown games (rows must still render for export/delete)', () => {
    expect(gameName('no-such-game')).toBe('no-such-game');
  });
});

describe('openBossOrderFor', () => {
  it('is true for open-order SV', () => {
    expect(openBossOrderFor('sv')).toBe(true);
  });

  it('is false for linear games and unknown ids (no next-boss picker)', () => {
    expect(openBossOrderFor('bdsp')).toBe(false);
    expect(openBossOrderFor('lgpe')).toBe(false);
    expect(openBossOrderFor('no-such-game')).toBe(false);
  });
});

describe('alternate maps (Grand Underground, SV DLC regions)', () => {
  it('every alt-map node is a real area of that game carrying the alt map tag', () => {
    for (const [gameId, alts] of Object.entries(ALT_MAPS)) {
      const areas = new Map(DATASETS[gameId].areas.map((a) => [a.id, a]));
      for (const alt of alts) {
        for (const node of alt.map.nodes) {
          const area = areas.get(node.id);
          expect(area, `${gameId}/${alt.id}: node ${node.id} is not an area`).toBeTruthy();
          expect(area!.tags, `${gameId}/${alt.id}: ${node.id} lacks tag ${alt.tag}`).toContain(alt.tag);
        }
      }
    }
  });

  it('puts every Scarlet/Violet DLC area on its region map (none fall into "Other areas")', () => {
    const alts = ALT_MAPS.sv;
    expect(alts.map((m) => m.id)).toEqual(['kitakami', 'terarium']);
    for (const alt of alts) {
      const nodeIds = new Set(alt.map.nodes.map((n) => n.id));
      const tagged = DATASETS.sv.areas.filter((a) => a.tags.includes(alt.tag));
      expect(tagged.length).toBeGreaterThan(0);
      expect(tagged.filter((a) => !nodeIds.has(a.id)).map((a) => a.id)).toEqual([]);
    }
  });

  it('splits Sword/Shield into Galar plus one map per DLC island, every area on exactly its map', () => {
    expect(ALT_MAPS.swsh.map((m) => m.id)).toEqual(['isle-of-armor', 'crown-tundra']);
    expect(MAP_NAME.swsh).toBe('Galar');
    const base = new Set(GAME_MAPS.swsh.nodes.map((n) => n.id));
    for (const alt of ALT_MAPS.swsh) {
      const nodeIds = new Set(alt.map.nodes.map((n) => n.id));
      const tagged = DATASETS.swsh.areas.filter((a) => a.tags.includes(alt.tag));
      expect(tagged.length).toBeGreaterThan(0);
      expect(tagged.filter((a) => !nodeIds.has(a.id)).map((a) => a.id)).toEqual([]);
      expect([...nodeIds].filter((id) => base.has(id))).toEqual([]); // not also on Galar
      for (const n of alt.map.nodes) {
        expect(n.x >= 0 && n.y >= 0 && n.x + n.w <= alt.map.viewBox.w && n.y + n.h <= alt.map.viewBox.h, `${alt.id}/${n.id} in bounds`).toBe(true);
      }
    }
    for (const n of GAME_MAPS.swsh.nodes) {
      expect(n.x >= 0 && n.x + n.w <= GAME_MAPS.swsh.viewBox.w, `galar/${n.id} in bounds`).toBe(true);
    }
  });

  it('keeps BDSP on the same mechanism (Grand Underground)', () => {
    expect(ALT_MAPS.bdsp.map((m) => m.id)).toEqual(['grand-underground']);
    expect(MAP_NAME.bdsp).toBe('Sinnoh');
    expect(MAP_NAME.sv).toBe('Paldea');
  });
});

describe('X/Y Kalos map', () => {
  it('every box is an X/Y area and every X/Y area has a box', () => {
    const nodes = new Set(GAME_MAPS.xy.nodes.map((n) => n.id));
    const areas = new Set(DATASETS.xy.areas.map((a) => a.id));
    expect([...nodes].filter((id) => !areas.has(id))).toEqual([]);
    expect([...areas].filter((id) => !nodes.has(id))).toEqual([]);
    expect(MAP_NAME.xy).toBe('Kalos');
  });
});
