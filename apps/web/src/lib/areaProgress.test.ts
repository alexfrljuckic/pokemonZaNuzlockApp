import { describe, expect, it } from 'vitest';
import type { Area, RunState } from '@nuzlocke/engine';
import { areaProgress } from './areaProgress';

const area = { id: 'a', name: 'A', unlockAfter: null, tags: [], encounters: [{ species: 'pichu', methods: ['walk'] }] } as Area;
const state = (over: { rules?: Record<string, boolean>; enc?: string; raid?: string; roll?: boolean }) =>
  ({
    ruleset: {
      rules: Object.fromEntries(Object.entries(over.rules ?? {}).map(([k, v]) => [k, { enabled: v, params: {} }])),
    },
    encounterOutcomes: over.enc ? { a: over.enc } : {},
    raidOutcomes: over.raid ? { a: over.raid } : {},
    encounterRolls: over.roll ? { a: { species: 'pichu', rerollsUsed: 0 } } : {},
  }) as unknown as RunState;

describe('areaProgress', () => {
  it('plain games: available until resolved, then the outcome', () => {
    expect(areaProgress(area, state({})).node).toBe('available');
    expect(areaProgress(area, state({ enc: 'caught' }))).toMatchObject({ node: 'caught', raid: null });
  });

  it('roll games: a rolled-but-unresolved area is "rolled"', () => {
    expect(areaProgress(area, state({ rules: { 'random-encounter-roll': true }, roll: true })).node).toBe('rolled');
    // roll rule off → a stale roll doesn't show
    expect(areaProgress(area, state({ rules: { 'random-encounter-roll': false }, roll: true })).node).toBe('available');
    // resolved wins over rolled
    expect(areaProgress(area, state({ rules: { 'random-encounter-roll': true }, roll: true, enc: 'caught' })).node).toBe('caught');
  });

  it('raid games: partial while exactly one of encounter / raid is done', () => {
    const raids = { 'raid-encounters': true };
    expect(areaProgress(area, state({ rules: raids }))).toMatchObject({ node: 'available', raid: 'pending' });
    expect(areaProgress(area, state({ rules: raids, enc: 'caught' }))).toMatchObject({ node: 'partial', encounter: 'caught', raid: 'pending' });
    expect(areaProgress(area, state({ rules: raids, raid: 'caught' }))).toMatchObject({ node: 'partial', raid: 'caught' });
    expect(areaProgress(area, state({ rules: raids, enc: 'failed', raid: 'skipped' }))).toMatchObject({ node: 'failed', raid: 'skipped' });
  });

  it('a town with no wild encounters has no raid marker', () => {
    const town = { ...area, encounters: [] } as Area;
    expect(areaProgress(town, state({ rules: { 'raid-encounters': true } }))).toMatchObject({ node: 'available', raid: null });
  });

  it('raid done + encounter rolled reads as partial (something is still left)', () => {
    expect(areaProgress(area, state({ rules: { 'raid-encounters': true, 'random-encounter-roll': true }, roll: true, raid: 'caught' })).node).toBe('partial');
  });

  it('an open, unused Wild Area unlock keeps a done zone "partial"; none = unchanged', () => {
    expect(areaProgress(area, state({ enc: 'caught' }), false, 1).node).toBe('partial');
    expect(areaProgress(area, state({ enc: 'caught' }), false, 1).encounter).toBe('caught');
    expect(areaProgress(area, state({ enc: 'caught' }), false, 0).node).toBe('caught');
    expect(areaProgress(area, state({}), false, 1).node).toBe('available');
  });
});
