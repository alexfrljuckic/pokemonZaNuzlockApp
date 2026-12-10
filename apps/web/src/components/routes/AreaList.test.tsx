// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type Area, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async () => {}) }));
vi.mock('../SpriteImg', () => ({ SpriteImg: () => null }));

import { AreaList } from './AreaList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const area: Area = {
  id: 'route-201',
  name: 'Route 201',
  unlockAfter: null,
  tags: [],
  encounters: [{ species: 'starly', methods: ['walk'] }, { species: 'bidoof', methods: ['walk'] }],
};
const dataset: GameDataset = {
  schemaVersion: 1,
  gameId: 'bdsp',
  name: 'test',
  versions: ['brilliant-diamond'],
  areas: [area],
  specials: [],
  milestones: [{ id: 'gym-1', name: 'Gym 1', type: 'gym', order: 1, aceLevel: 14 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: true, raids: false, overworldAggro: false },
};
const ctx: EngineContext = { dataset, speciesToLine: {} };

function stateWith(shinyClause: boolean) {
  const ruleset = buildRuleset('standard', 'bdsp');
  ruleset.rules['shiny-clause'] = { enabled: shinyClause, params: {} };
  const events = [
    { seq: 1, at: '2026-01-01T00:00:00Z', type: 'run_started', payload: { gameId: 'bdsp', version: 'brilliant-diamond', ruleset } },
    { seq: 2, at: '2026-01-01T00:01:00Z', type: 'encounter_resolved', payload: { areaId: 'route-201', species: 'starly', outcome: 'caught', pokemonId: 'p1', level: 3 } },
  ] as unknown as RunEvent[];
  return deriveState(events, ctx);
}

async function renderOpen(shinyClause: boolean) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () =>
    createRoot(container).render(
      <AreaList
        areas={[area]}
        state={stateWith(shinyClause)}
        ctx={ctx}
        runId="r"
        openAreaId="route-201"
        setOpenAreaId={() => {}}
        onResolve={() => {}}
        onReset={() => {}}
        onShinyCatch={() => {}}
        onChange={async () => {}}
      />,
    ),
  );
  return container;
}

describe('AreaList Shiny Clause bonus catch', () => {
  it('offers the bonus-catch panel in an already-resolved area when the rule is on', async () => {
    const c = await renderOpen(true);
    expect(c.textContent).toContain('Resolved'); // normal encounter is locked…
    expect(c.textContent).toMatch(/Shiny Clause/); // …but a shiny can still be added
  });

  it('hides it when the rule is off', async () => {
    const c = await renderOpen(false);
    expect(c.textContent).not.toMatch(/Shiny Clause/);
  });
});
