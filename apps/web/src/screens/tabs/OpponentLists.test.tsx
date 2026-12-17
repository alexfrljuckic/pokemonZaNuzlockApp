// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type EngineContext, type RunEvent } from '@nuzlocke/engine';
import { GAMES } from '../../games';
import { MilestonesTab } from './MilestonesTab';
import { TrainersTab } from './TrainersTab';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const xy = GAMES.find((g) => g.dataset.gameId === 'xy')!.dataset;
const ctx: EngineContext = { dataset: xy, speciesToLine: {} };
let seq = 0;
const ev = (type: RunEvent['type'], payload: unknown) =>
  ({ seq: ++seq, at: new Date(1700000000000 + seq * 60000).toISOString(), type, payload }) as RunEvent;

async function render(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => createRoot(container).render(node));
  const click = async (el: Element) => act(async () => (el as HTMLElement).click());
  return { container, click };
}
const titles = (c: HTMLElement) => [...c.querySelectorAll('.opponent-section-title')].map((h) => h.textContent);

describe('Boss Fights / Trainers lists', () => {
  const sorted = [...xy.milestones].sort((a, b) => a.order - b.order);
  const first = sorted[0];
  const state = deriveState(
    [
      ev('run_started', { gameId: 'xy', version: 'x', ruleset: buildRuleset('standard', 'xy') }),
      ev('milestone_cleared', { milestoneId: first.id }),
    ],
    ctx,
  );

  it('Boss Fights: hides defeated bosses by default and opens the next one under "Up next"', async () => {
    const { container, click } = await render(<MilestonesTab state={state} ctx={ctx} />);
    expect(titles(container)).toEqual(['Up next', 'Later']);
    const all = container.textContent ?? '';
    expect(all).not.toContain(first.name); // beaten, so filtered out of "To fight"
    expect(container.querySelector('.milestone-card.expanded')).not.toBeNull(); // up next is open
    const defeated = [...container.querySelectorAll('.opponent-filter-views button')].find((b) => b.textContent?.startsWith('Defeated'))!;
    await click(defeated);
    expect(container.querySelectorAll('.milestone-card')).toHaveLength(1);
    expect(container.textContent).toContain(first.name);
  });

  it('Trainers: up next is the first unbeaten trainer; search filters by name or area', async () => {
    const { container } = await render(<TrainersTab state={state} ctx={ctx} />);
    expect(titles(container)).toEqual(['Up next', 'Later']);
    const input = container.querySelector<HTMLInputElement>('.opponent-filter-search')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Route 5');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const cards = [...container.querySelectorAll('.milestone-card')];
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(c.textContent).toMatch(/Route 5/i);
    expect(titles(container)).toEqual([]); // no "Up next" while searching
  });
});
