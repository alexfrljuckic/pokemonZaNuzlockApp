// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type Area, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

const appended: { type: string; payload: Record<string, unknown> }[] = [];
vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async (_id: string, e: never) => void appended.push(e)) }));
vi.mock('../SpriteImg', () => ({ SpriteImg: () => null }));

import { RaidSection } from './RaidSection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// raids only apply to areas with wild encounters
const area: Area = { id: 'south-province-area-one', name: 'South Province (Area One)', unlockAfter: null, tags: [], encounters: [{ species: 'lechonk', methods: ['walk'] }] };
const dataset = {
  schemaVersion: 1,
  gameId: 'sv',
  name: 'SV',
  versions: ['scarlet', 'violet'],
  areas: [area],
  specials: [],
  milestones: [{ id: 'gym-1', name: 'Gym 1', type: 'gym', order: 1, aceLevel: 15 }],
  mechanics: {},
  raids: {
    tiers: [{ stars: 2, level: 20 }],
    unlocks: [{ stars: 2 }],
    defaultRegion: 'paldea',
    pools: { paldea: { '2': [{ species: 'pichu' }, { species: 'drifloon', version: ['scarlet'] }] } },
  },
} as unknown as GameDataset;
const ctx: EngineContext = { dataset, speciesToLine: {} };

function stateWith(extra: RunEvent[] = [], levelCap = false, raids = true) {
  const ruleset = buildRuleset('standard', 'sv');
  ruleset.rules['raid-encounters'] = { enabled: raids, params: { sixStar: false } };
  ruleset.rules['level-cap'] = { enabled: levelCap, params: { mode: 'ace', offset: 0 } };
  return deriveState([{ seq: 1, at: '2026-01-01T00:00:00Z', type: 'run_started', payload: { gameId: 'sv', version: 'scarlet', ruleset } } as RunEvent, ...extra], ctx);
}

async function render(node: React.ReactElement) {
  const c = document.createElement('div');
  document.body.appendChild(c);
  await act(async () => createRoot(c).render(node));
  return c;
}
const button = (c: HTMLElement, text: string) => [...c.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

describe('RaidSection', () => {
  it('renders nothing for a town (no wild encounters)', async () => {
    const town: Area = { ...area, id: 'cortondo', name: 'Cortondo', encounters: [] };
    const c = await render(<RaidSection area={town} state={stateWith()} ctx={ctx} runId="r" onChange={async () => {}} />);
    expect(c.textContent).toBe('');
  });

  it('renders nothing while the raid rule is off', async () => {
    const c = await render(<RaidSection area={area} state={stateWith([], false, false)} ctx={ctx} runId="r" onChange={async () => {}} />);
    expect(c.textContent).toBe('');
  });

  it('offers the current tier pool as a pick and records a catch at the tier level', async () => {
    appended.length = 0;
    const c = await render(<RaidSection area={area} state={stateWith()} ctx={ctx} runId="r" onChange={async () => {}} />);
    expect(c.textContent).toContain('Tera Raid');
    expect(c.textContent).toContain('Lv 20');
    expect([...c.querySelectorAll('.encounter-slot-name')].map((n) => n.textContent)).toEqual(['pichu', 'drifloon']);
    await act(async () => button(c, 'drifloon').click());
    await act(async () => button(c, 'Caught from raid').click());
    expect(appended).toHaveLength(1);
    expect(appended[0]).toMatchObject({ type: 'raid_resolved', payload: { areaId: area.id, species: 'drifloon', outcome: 'caught', level: 20 } });
  });

  it('flags a tier above the level cap without blocking it', async () => {
    const c = await render(<RaidSection area={area} state={stateWith([], true)} ctx={ctx} runId="r" onChange={async () => {}} />);
    expect(c.querySelector('.raid-overcap')?.textContent).toContain('above your level cap of 15');
    expect(button(c, 'Caught from raid').disabled).toBe(false);
  });

  it('shows the result and a reset once the raid is recorded', async () => {
    const done = stateWith([{ seq: 2, at: '2026-01-01T00:01:00Z', type: 'raid_resolved', payload: { areaId: area.id, species: 'pichu', outcome: 'caught', pokemonId: 'p', nickname: 'Zap', level: 20 } } as RunEvent]);
    const c = await render(<RaidSection area={area} state={done} ctx={ctx} runId="r" onChange={async () => {}} />);
    expect(c.textContent).toContain('caught');
    expect(c.textContent).toContain('Zap');
    expect(button(c, 'Reset raid')).toBeTruthy();
  });
});
