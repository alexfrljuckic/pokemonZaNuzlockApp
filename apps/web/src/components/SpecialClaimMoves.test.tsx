// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

const appendEvent = vi.fn(async () => {});
vi.mock('../lib/db', () => ({ appendEvent: (...a: unknown[]) => appendEvent(...(a as [])) }));
const { SpecialCard } = await import('./SpecialsSection');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dataset = {
  schemaVersion: 1, gameId: 'bdsp', name: 't', versions: ['brilliant-diamond'], areas: [], specials: [],
  milestones: [{ id: 'gym-1', name: 'G', type: 'gym', order: 1, aceLevel: 10 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: true, raids: false, overworldAggro: false },
} as GameDataset;
const ctx: EngineContext = { dataset, speciesToLine: {} };
const state = deriveState(
  [{ seq: 1, at: new Date(1e12).toISOString(), type: 'run_started', payload: { gameId: 'bdsp', version: 'brilliant-diamond', ruleset: buildRuleset('standard', 'bdsp') } } as RunEvent],
  ctx,
);

async function claim(specialId: string, species: string) {
  appendEvent.mockClear();
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () =>
    createRoot(container).render(
      <SpecialCard s={{ id: specialId, type: 'gift', species, area: 'x' }} runId="r1" state={state} gameId="bdsp" onChange={async () => {}} />,
    ),
  );
  await act(async () => container.querySelector<HTMLButtonElement>('.special-card-pick')!.click());
  const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Claim')!;
  await act(async () => btn.click());
  return (appendEvent.mock.calls[0] as unknown[])[1] as { payload: { moves?: string[]; level: number } };
}

describe('claiming a special', () => {
  it('gives a starter its last four level-up moves at the claim level', async () => {
    // BDSP Turtwig: tackle 1, withdraw 5, leafage 6, …
    const ev = await claim('starter-turtwig', 'turtwig');
    expect(ev.payload.level).toBe(5);
    expect(ev.payload.moves).toEqual(['tackle', 'withdraw']);
  });

  it('does the same for gifts and other specials', async () => {
    expect((await claim('gift-turtwig', 'turtwig')).payload.moves).toEqual(['tackle', 'withdraw']);
  });
});
