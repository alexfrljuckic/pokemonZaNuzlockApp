// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Area, RunState } from '@nuzlocke/engine';

const appended: unknown[] = [];
vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async (_id: string, e: unknown) => void appended.push(e)) }));
vi.mock('../SpriteImg', () => ({ SpriteImg: () => null }));

import { PoolUpdateNotice } from './PoolUpdateNotice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const area: Area = {
  id: 'lake-valor',
  name: 'Lake Valor',
  unlockAfter: null,
  tags: [],
  encountersRevision: { id: 'r1', at: '2026-11-29T06:00:00Z', added: ['onix', 'gastly'] },
  encounters: [{ species: 'onix', methods: ['walk'] }, { species: 'gastly', methods: ['walk'] }],
};
const state = (over: Partial<RunState> = {}): RunState =>
  ({
    status: 'active',
    pokemon: { p1: { id: 'p1', species: 'barboach', nickname: 'Whiskers', level: 20, status: 'party', origin: { areaId: 'lake-valor' } } },
    encounterOutcomes: { 'lake-valor': 'caught' },
    encounterRolls: {},
    encounterUsedAt: { 'lake-valor': '2026-11-28T00:00:00Z' },
    poolUpdatesHandled: [],
    ...over,
  }) as unknown as RunState;

async function render(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => createRoot(container).render(node));
  return container;
}
const click = async (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
const button = (c: HTMLElement, text: string) => [...c.querySelectorAll('button')].find((b) => b.textContent?.includes(text));

describe('PoolUpdateNotice', () => {
  it('lists the added Pokémon and keeps the catch on "Keep"', async () => {
    appended.length = 0;
    const onChange = vi.fn(async () => {});
    const c = await render(<PoolUpdateNotice area={area} state={state()} runId="r" onChange={onChange} />);
    expect(c.textContent).toContain('Encounter table updated');
    expect(c.textContent).toContain('onix');
    await click(button(c, 'Keep my catch'));
    expect(appended).toEqual([
      { type: 'encounter_pool_update_handled', payload: { areaId: 'lake-valor', revisionId: 'r1', reroll: false } },
    ]);
    expect(onChange).toHaveBeenCalled();
  });

  it('asks before a reroll that removes a caught Pokémon', async () => {
    appended.length = 0;
    const c = await render(<PoolUpdateNotice area={area} state={state()} runId="r" onChange={async () => {}} />);
    await click(button(c, 'Reroll with new pool'));
    expect(appended).toEqual([]);
    expect(c.textContent).toContain('removes Whiskers');
    await click(button(c, 'Remove & reroll'));
    expect(appended).toEqual([
      { type: 'encounter_pool_update_handled', payload: { areaId: 'lake-valor', revisionId: 'r1', reroll: true } },
    ]);
  });

  it('does not list a Shiny Clause bonus catch, which a reroll keeps', async () => {
    const withBonus = state({
      pokemon: {
        ...state().pokemon,
        p2: { id: 'p2', species: 'pikachu', nickname: 'Sparkle', level: 20, status: 'party', shiny: true, origin: { areaId: 'lake-valor', shinyClause: true } },
      },
    } as Partial<RunState>);
    const c = await render(<PoolUpdateNotice area={area} state={withBonus} runId="r" onChange={async () => {}} />);
    await click(button(c, 'Reroll with new pool'));
    expect(c.textContent).toContain('removes Whiskers');
    expect(c.textContent).not.toContain('Sparkle');
  });

  it('renders nothing once answered, for finished runs, or read-only views', async () => {
    for (const node of [
      <PoolUpdateNotice area={area} state={state({ poolUpdatesHandled: ['lake-valor@r1'] })} runId="r" onChange={async () => {}} />,
      <PoolUpdateNotice area={area} state={state({ status: 'victory' })} runId="r" onChange={async () => {}} />,
      <PoolUpdateNotice area={area} state={state()} />,
    ]) {
      const c = await render(node);
      expect(c.textContent).toBe('');
    }
  });
});
