import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { areasFor, buildRuleset, milestonesFor, type GameDataset } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(join(here, '../../datasets/games/sv.json'), 'utf8'),
) as GameDataset;

// Milestones may carry a version condition (Area Zero finale, Quaking Earth
// Titan) — the engine type doesn't model it yet, so read it structurally.
type MilestoneRaw = GameDataset['milestones'][number] & {
  conditions?: { version?: string[] };
  roster?: Array<{ species: string; level: number; teraType?: string }>;
};

describe('SV dataset', () => {
  it('has the expected shape (both versions, DLC version groups, rosters required)', () => {
    expect(dataset.gameId).toBe('sv');
    expect(dataset.versions).toEqual(['scarlet', 'violet']);
    expect((dataset as { pokeapiVersionGroups: string[] }).pokeapiVersionGroups).toEqual([
      'scarlet-violet',
      'the-teal-mask',
      'the-indigo-disk',
    ]);
    expect((dataset as { rostersRequired?: boolean }).rostersRequired).toBe(true);
    const orders = dataset.milestones.map((m) => m.order);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it('gives every milestone a roster with ace == max level', () => {
    for (const m of dataset.milestones) {
      expect(m.roster, `milestone "${m.id}" should have a roster`).toBeTruthy();
      const all = [...(m.roster ?? []), ...Object.values(m.rosterByStarter ?? {}).flat()];
      expect(Math.max(...all.map((p) => p.level)), `${m.id} ace mismatch`).toBe(m.aceLevel);
    }
  });

  it('version-splits the Area Zero finale and Quaking Earth Titan by run version', () => {
    const ms = dataset.milestones as MilestoneRaw[];
    const sada = ms.find((m) => m.id === 'finale-professor-sada')!;
    const turo = ms.find((m) => m.id === 'finale-professor-turo')!;
    expect(sada.conditions?.version).toEqual(['scarlet']);
    expect(turo.conditions?.version).toEqual(['violet']);
    // the mascot legendary is the finale ace on each side
    expect(sada.roster!.some((p) => p.species === 'koraidon')).toBe(true);
    expect(turo.roster!.some((p) => p.species === 'miraidon')).toBe(true);
    expect(ms.find((m) => m.id === 'quaking-earth-titan-scarlet')!.conditions?.version).toEqual(['scarlet']);
    expect(ms.find((m) => m.id === 'quaking-earth-titan-violet')!.conditions?.version).toEqual(['violet']);
  });

  it('records tera types on gym/E4/champion aces (SV Terastallization)', () => {
    const ms = dataset.milestones as MilestoneRaw[];
    const ace = (id: string) => {
      const r = ms.find((m) => m.id === id)!.roster!;
      return r.reduce((a, b) => (b.level > a.level ? b : a));
    };
    expect(ace('gym-8-grusha').teraType).toBe('ice');
    expect(ace('champion-geeta').teraType).toBe('rock');
    expect(ace('e4-poppy').teraType).toBe('steel');
  });

  it('milestonesFor hides the other version\'s split bosses', () => {
    const scarlet = milestonesFor(dataset, 'scarlet').map((m) => m.id);
    const violet = milestonesFor(dataset, 'violet').map((m) => m.id);
    expect(scarlet).toContain('finale-professor-sada');
    expect(scarlet).not.toContain('finale-professor-turo');
    expect(scarlet).toContain('quaking-earth-titan-scarlet');
    expect(scarlet).not.toContain('quaking-earth-titan-violet');
    expect(violet).toContain('finale-professor-turo');
    expect(violet).not.toContain('finale-professor-sada');
    // shared (unconditioned) milestones appear in both
    expect(scarlet).toContain('champion-geeta');
    expect(violet).toContain('champion-geeta');
    // each version sees the same total (one of each split pair)
    expect(scarlet.length).toBe(violet.length);
  });

  it('models Nemona as starter-conditional (ace = final evo of the player-weak starter)', () => {
    const nemona = dataset.milestones.find((m) => m.id === 'nemona-final')!;
    expect(Object.keys(nemona.rosterByStarter!).sort()).toEqual(['fuecoco', 'quaxly', 'sprigatito']);
    const aceFor = (starter: string) => {
      const r = nemona.rosterByStarter![starter];
      return r.reduce((a, b) => (b.level > a.level ? b : a)).species;
    };
    expect(aceFor('sprigatito')).toBe('quaquaval'); // grass starter → water ace
    expect(aceFor('fuecoco')).toBe('meowscarada'); // fire starter → grass ace
    expect(aceFor('quaxly')).toBe('skeledirge'); // water starter → fire ace
  });

  it('gates DLC (Teal Mask / Kitakami) areas + legendaries behind dlc-content', () => {
    const kitakami = ['kitakami-wilds', 'oni-mountain', 'mossui-town', 'loyalty-plaza'];
    // tagged dlc:teal-mask in the raw dataset
    for (const id of kitakami) {
      const a = dataset.areas.find((x) => x.id === id)!;
      expect(a, `area ${id} should exist`).toBeTruthy();
      expect(a.tags).toContain('dlc:teal-mask');
    }
    // base-game run (dlc-content off by default) hides them; the DLC on shows them
    const base = buildRuleset('standard', 'sv');
    const off = areasFor(dataset, base).map((a) => a.id);
    for (const id of kitakami) expect(off).not.toContain(id);
    // Paldea stays visible either way
    expect(off).toContain('south-province-area-one');

    const withDlc = { ...base, rules: { ...base.rules, 'dlc-content': { enabled: true, params: {} } } };
    const on = areasFor(dataset, withDlc).map((a) => a.id);
    for (const id of kitakami) expect(on).toContain(id);

    // Indigo Disk / Terarium areas are gated the same way, under their own tag
    const terarium = ['savanna-biome', 'coastal-biome', 'canyon-biome', 'polar-biome', 'blueberry-academy'];
    for (const id of terarium) {
      const a = dataset.areas.find((x) => x.id === id)!;
      expect(a, `area ${id} should exist`).toBeTruthy();
      expect(a.tags).toContain('dlc:indigo-disk');
      expect(off).not.toContain(id);
      expect(on).toContain(id);
    }

    // the Loyal Three + Ogerpon + Terapagos are dlc-gated specials
    const legendaries = ['ogerpon', 'okidogi', 'munkidori', 'fezandipiti', 'terapagos'];
    for (const id of legendaries) {
      const s = (dataset as { specials: Array<{ id: string; conditions?: { dlc?: boolean } }> }).specials.find(
        (x) => x.id === id,
      )!;
      expect(s, `special ${id} should exist`).toBeTruthy();
      expect(s.conditions?.dlc).toBe(true);
    }
  });

  it('gates the Indigo Disk bosses behind dlc-content and orders them after the base game', () => {
    const dlcIds = [
      'dlc-e4-crispin',
      'dlc-e4-amarys',
      'dlc-e4-drayton',
      'dlc-e4-lacey',
      'dlc-champion-kieran',
      'dlc-terapagos-underdepths',
    ];
    const base = buildRuleset('standard', 'sv'); // dlc-content off by default
    const withDlc = { ...base, rules: { ...base.rules, 'dlc-content': { enabled: true, params: {} } } };

    const off = milestonesFor(dataset, 'scarlet', base).map((m) => m.id);
    const on = milestonesFor(dataset, 'scarlet', withDlc).map((m) => m.id);
    for (const id of dlcIds) {
      expect(off, `${id} must be hidden in a base-game run`).not.toContain(id);
      expect(on, `${id} must show with DLC on`).toContain(id);
    }
    // the DLC adds exactly these milestones — nothing else leaks in or out
    expect(on.filter((id) => !off.includes(id)).sort()).toEqual([...dlcIds].sort());
    // both versions see the same DLC bosses (none are version-split)
    expect(milestonesFor(dataset, 'violet', withDlc).length).toBe(on.length);

    // ordered after every base-game milestone, ace level climbing E4 -> champion -> Terapagos
    const byId = new Map(dataset.milestones.map((m) => [m.id, m]));
    const baseMaxOrder = Math.max(...dataset.milestones.filter((m) => !dlcIds.includes(m.id)).map((m) => m.order));
    for (const id of dlcIds) expect(byId.get(id)!.order).toBeGreaterThan(baseMaxOrder);
    const ace = (id: string) => byId.get(id)!.aceLevel as number;
    const e4Aces = dlcIds.slice(0, 4).map(ace);
    expect(Math.max(...e4Aces)).toBeLessThanOrEqual(ace('dlc-champion-kieran'));
    expect(ace('dlc-champion-kieran')).toBeLessThan(ace('dlc-terapagos-underdepths'));
  });

  it('records the BB Elite Four ace Tera types (Steel / Fire / Dragon / Fairy)', () => {
    const ms = dataset.milestones as MilestoneRaw[];
    const aceTera = (id: string) => {
      const r = ms.find((m) => m.id === id)!.roster!;
      return r.reduce((a, b) => (b.level > a.level ? b : a)).teraType;
    };
    expect(aceTera('dlc-e4-amarys')).toBe('steel');
    expect(aceTera('dlc-e4-crispin')).toBe('fire');
    expect(aceTera('dlc-e4-drayton')).toBe('dragon');
    expect(aceTera('dlc-e4-lacey')).toBe('fairy');
    // Crispin's Rotom is the Heat appliance form, not a regional "Hisui" form (none exists)
    const crispin = ms.find((m) => m.id === 'dlc-e4-crispin')!.roster!;
    expect(crispin.some((p) => p.species === 'rotom-heat')).toBe(true);
  });

  it('carries fixed-level Terarium trainers; Kitakami trainers are deliberately omitted', () => {
    type TrainerArea = { id: string; tags: string[]; trainers?: Array<{ team: Array<{ level: number }> }> };
    const areas = dataset.areas as unknown as TrainerArea[];

    // Indigo Disk trainers sit at fixed endgame levels (above the base game's top ace)
    const terarium = areas.filter((a) => a.tags.includes('dlc:indigo-disk') && a.trainers?.length);
    expect(terarium.length).toBeGreaterThan(0);
    const baseTopAce = Math.max(
      ...(dataset.milestones as Array<{ aceLevel: number; conditions?: { dlc?: boolean } }>)
        .filter((m) => !m.conditions?.dlc)
        .map((m) => m.aceLevel),
    );
    for (const a of terarium) {
      for (const t of a.trainers!) for (const p of t.team) expect(p.level, a.id).toBeGreaterThan(baseTopAce - 10);
    }

    // The Teal Mask's levels SCALE with base-game story progress (Lv ~12 early access vs ~60+ after
    // the story) and Serebii publishes only one set per ordinary trainer, so Kitakami trainers are
    // left out rather than shown at a level that is wrong for most players. If scaled levels get
    // modelled later, replace this assertion with that model's own invariants.
    const kitakami = areas.filter((a) => a.tags.includes('dlc:teal-mask'));
    expect(kitakami.length).toBeGreaterThan(0);
    for (const a of kitakami) expect(a.trainers ?? [], a.id).toEqual([]);
  });
});
