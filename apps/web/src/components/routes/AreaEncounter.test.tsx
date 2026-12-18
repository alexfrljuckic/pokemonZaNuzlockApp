// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type Area, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async () => {}) }));
vi.mock('../SpriteImg', () => ({ SpriteImg: () => null }));

import { AreaEncounter } from './AreaEncounter';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const area: Area = {
  id: 'south-province-area-one',
  name: 'South Province (Area One)',
  unlockAfter: null,
  tags: [],
  encounters: ['lechonk', 'pawmi', 'fletchling', 'tarountula'].map((species) => ({ species, methods: ['walk'] })),
};
const ctx: EngineContext = {
  dataset: { schemaVersion: 1, gameId: 'sv', name: 'SV', versions: ['scarlet'], areas: [area], specials: [], milestones: [], mechanics: {} } as unknown as GameDataset,
  speciesToLine: {},
};
const ev = (seq: number, type: RunEvent['type'], payload: unknown) => ({ seq, at: `2026-01-01T00:0${seq}:00Z`, type, payload }) as RunEvent;
const stateWith = (extra: RunEvent[]) =>
  deriveState([ev(1, 'run_started', { gameId: 'sv', version: 'scarlet', ruleset: buildRuleset('standard', 'sv') }), ...extra], ctx);

async function render(node: React.ReactElement) {
  const c = document.createElement('div');
  document.body.appendChild(c);
  const root = createRoot(c);
  await act(async () => root.render(node));
  return { c, root };
}
const names = (c: HTMLElement) => [...c.querySelectorAll('.encounter-slot-name')].map((n) => n.textContent);
const props = { area, ctx, runId: 'r', onChange: async () => {}, onResolve: () => {}, onSkip: () => {} };

describe('AreaEncounter after a roll', () => {
  it('before the roll: every possible species is previewed, no toggle', async () => {
    const { c } = await render(<AreaEncounter {...props} state={stateWith([])} />);
    expect(names(c)).toEqual(['lechonk', 'pawmi', 'fletchling', 'tarountula']);
    expect(c.querySelector('.encounter-roll-toggle')).toBeNull();
  });

  it('after the roll: only the rolled species shows; "show all" reveals the rest', async () => {
    const { c } = await render(<AreaEncounter {...props} state={stateWith([ev(2, 'encounter_rolled', { areaId: area.id, species: 'pawmi' })])} />);
    expect(names(c)).toEqual(['pawmi']);
    const toggle = c.querySelector<HTMLButtonElement>('.encounter-roll-toggle')!;
    expect(toggle.textContent).toBe('Show all 4 Pokémon here');
    await act(async () => toggle.click());
    // rolled one first, then the others
    expect(names(c)).toEqual(['pawmi', 'lechonk', 'fletchling', 'tarountula']);
    expect(c.querySelector('.encounter-roll-toggle')!.textContent).toBe('Hide the other Pokémon here');
    // order on the page: rolled card → its catch buttons → hide toggle → the other Pokémon
    const order = (el: Element) => [...c.querySelectorAll('*')].indexOf(el);
    const slots = [...c.querySelectorAll('.encounter-slot')];
    const caught = [...c.querySelectorAll('button')].find((b) => b.textContent === 'Caught')!;
    const hide = c.querySelector('.encounter-roll-toggle')!;
    expect(order(slots[0])).toBeLessThan(order(caught));
    expect(order(caught)).toBeLessThan(order(hide));
    expect(order(hide)).toBeLessThan(order(slots[1]));
  });

  it('a reroll collapses the list again', async () => {
    const rolled = stateWith([ev(2, 'encounter_rolled', { areaId: area.id, species: 'pawmi' })]);
    const { c, root } = await render(<AreaEncounter {...props} state={rolled} />);
    await act(async () => c.querySelector<HTMLButtonElement>('.encounter-roll-toggle')!.click());
    const rerolled = stateWith([
      ev(2, 'encounter_rolled', { areaId: area.id, species: 'pawmi' }),
      ev(3, 'encounter_rolled', { areaId: area.id, species: 'fletchling', reroll: true }),
    ]);
    await act(async () => root.render(<AreaEncounter {...props} state={rerolled} />));
    expect(names(c)).toEqual(['fletchling']);
  });

  it('"show all" keeps each Pokémon\'s rate and level next to the "Not your roll" tag', async () => {
    const detailed: Area = {
      ...area,
      encounters: [
        { species: 'lechonk', methods: ['walk'], rate: 40, levelMin: 2, levelMax: 5 },
        { species: 'pawmi', methods: ['walk'], rate: 20, levelMin: 3, levelMax: 6 },
      ],
    };
    const dctx = { ...ctx, dataset: { ...ctx.dataset, areas: [detailed] } };
    const st = deriveState([
      ev(1, 'run_started', { gameId: 'sv', version: 'scarlet', ruleset: buildRuleset('standard', 'sv') }),
      ev(2, 'encounter_rolled', { areaId: detailed.id, species: 'pawmi' }),
    ], dctx);
    const { c } = await render(<AreaEncounter {...props} area={detailed} ctx={dctx} state={st} />);
    await act(async () => c.querySelector<HTMLButtonElement>('.encounter-roll-toggle')!.click());
    const lechonk = [...c.querySelectorAll('.encounter-slot')].find((s) => s.querySelector('.encounter-slot-name')?.textContent === 'lechonk')!;
    expect(lechonk.querySelector('.encounter-slot-unavailable-tag')).not.toBeNull();
    expect(lechonk.textContent).toContain('40%');
    expect(lechonk.querySelector('.encounter-slot-level')?.textContent).toMatch(/2.*5/);
  });
});

