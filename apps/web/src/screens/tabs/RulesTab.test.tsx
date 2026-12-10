// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

const appended: { type: string; payload: Record<string, unknown> }[] = [];
vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async (_id: string, e: never) => void appended.push(e)) }));

import { RulesTab } from './RulesTab';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ctx = {
  dataset: { schemaVersion: 1, gameId: 'sv', name: 'SV', versions: ['scarlet'], areas: [], specials: [], milestones: [], mechanics: {} } as unknown as GameDataset,
  speciesToLine: {},
} as EngineContext;
const state = deriveState(
  [{ seq: 1, at: '2026-01-01T00:00:00Z', type: 'run_started', payload: { gameId: 'sv', version: 'scarlet', ruleset: buildRuleset('standard', 'sv') } } as RunEvent],
  ctx,
);

describe('RulesTab conflicting rules', () => {
  it('turning Raid Encounters on also turns the honor "No Raid Encounters" rule off, both audited', async () => {
    appended.length = 0;
    const c = document.createElement('div');
    document.body.appendChild(c);
    await act(async () => createRoot(c).render(<RulesTab runId="r" state={state} ctx={ctx} onChange={async () => {}} />));
    expect(c.textContent).toContain('Turning this on turns off: No Raid Encounters or Rewards');
    const box = c.querySelector<HTMLInputElement>('input[aria-label], input')!;
    const raid = [...c.querySelectorAll('label.rule-toggle')].find((l) => l.textContent?.startsWith('Raid Encounters'))!.querySelector('input')!;
    expect(box).toBeTruthy();
    await act(async () => raid.click());
    expect(appended.map((e) => [e.payload.ruleId, (e.payload.after as { enabled: boolean }).enabled])).toEqual([
      ['raid-encounters', true],
      ['sv-no-raid-encounters', false],
    ]);
    expect(appended[1].payload.note).toBe('turned off by Raid Encounters');
  });
});
