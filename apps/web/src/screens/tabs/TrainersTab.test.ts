import { describe, expect, it } from 'vitest';
import type { EngineContext, Ruleset } from '@nuzlocke/engine';
import { aceLevel, trainerList } from './TrainersTab';

// Minimal ctx: trainerList only reads ctx.dataset.areas[].trainers[].team[].level
// (and optional conditions.version).
const mkCtx = (areas: unknown[]) => ({ dataset: { areas } }) as unknown as EngineContext;
const trainer = (name: string, levels: number[], extra: Record<string, unknown> = {}) => ({
  name,
  team: levels.map((level) => ({ species: 'bidoof', level })),
  ...extra,
});

describe('trainerList ordering', () => {
  it('orders every trainer by its highest-level Pokémon, not by area', () => {
    const ctx = mkCtx([
      { id: 'a', name: 'A', trainers: [trainer('a-late', [30, 41]), trainer('a-early', [5])] },
      { id: 'b', name: 'B', trainers: [trainer('b-mid', [20, 18])] },
      { id: 'none', name: 'None', trainers: [] },
    ]);
    expect(trainerList(ctx, 'x').map((e) => e.t.name)).toEqual(['a-early', 'b-mid', 'a-late']);
  });

  it('keeps dataset order (area, then trainer) on ties and keeps each index', () => {
    const ctx = mkCtx([
      { id: 'a', name: 'A', trainers: [trainer('a0', [10]), trainer('a1', [10])] },
      { id: 'b', name: 'B', trainers: [trainer('b0', [10])] },
    ]);
    expect(trainerList(ctx, 'x').map((e) => `${e.area.id}#${e.index}`)).toEqual(['a#0', 'a#1', 'b#0']);
  });

  it('drops trainers from the other version', () => {
    const ctx = mkCtx([
      { id: 'a', name: 'A', trainers: [trainer('shield-only', [50], { conditions: { version: ['shield'] } }), trainer('both', [10])] },
    ]);
    expect(trainerList(ctx, 'sword').map((e) => e.t.name)).toEqual(['both']);
  });
});

describe('trainerList DLC gating', () => {
  const ctx = mkCtx([
    { id: 'base', name: 'Base', tags: [], trainers: [trainer('base-t', [10])] },
    { id: 'dlc', name: 'DLC', tags: ['dlc:indigo-disk'], trainers: [trainer('dlc-t', [70])] },
  ]);
  const rs = (on: boolean) => ({ rules: { 'dlc-content': { enabled: on, params: {} } } }) as unknown as Ruleset;

  it('hides DLC-region trainers when dlc-content is off', () => {
    expect(trainerList(ctx, 'x', rs(false)).map((e) => e.t.name)).toEqual(['base-t']);
  });

  it('shows them when dlc-content is on, or when no ruleset is given', () => {
    expect(trainerList(ctx, 'x', rs(true)).map((e) => e.t.name)).toEqual(['base-t', 'dlc-t']);
    expect(trainerList(ctx, 'x').map((e) => e.t.name)).toEqual(['base-t', 'dlc-t']);
  });
});

describe('aceLevel', () => {
  it('is the highest team level, 0 for an empty team', () => {
    expect(aceLevel(trainer('t', [5, 9, 7]) as never)).toBe(9);
    expect(aceLevel(trainer('t', []) as never)).toBe(0);
  });
});
