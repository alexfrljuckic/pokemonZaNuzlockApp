// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type Area, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';
import type { GameMap } from '../lib/maps/types';
import { RouteMap } from './RouteMap';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const area = (id: string): Area => ({ id, name: id, unlockAfter: null, tags: ['route'], encounters: [{ species: 'bidoof', methods: ['walk'] }] });
const areas = [area('south'), area('north')];
const dataset = {
  schemaVersion: 1, gameId: 'bdsp', name: 't', versions: ['x'], areas, specials: [],
  milestones: [{ id: 'gym-1', name: 'G', type: 'gym', order: 1, aceLevel: 10 }],
  mechanics: { heldItems: true, wildBattles: true, setModeOption: true, raids: false, overworldAggro: false },
} as GameDataset;
const ctx: EngineContext = { dataset, speciesToLine: {} };
const ev = (seq: number, type: RunEvent['type'], payload: unknown) => ({ seq, at: new Date(1e12 + seq).toISOString(), type, payload }) as RunEvent;

async function viewBoxOf(map: GameMap, events: RunEvent[]) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const state = deriveState(events, ctx);
  await act(async () =>
    createRoot(container).render(
      <RouteMap map={map} areas={areas} state={state} version="x" milestones={dataset.milestones} onSelect={() => {}} />,
    ),
  );
  return container.querySelector('svg.route-map-svg')!.getAttribute('viewBox')!.split(' ').map(Number);
}

const start = [ev(1, 'run_started', { gameId: 'bdsp', version: 'x', ruleset: buildRuleset('standard', 'bdsp') })];
// a Galar-like map: 2.5x taller than wide, start at the bottom, then north
const tall: GameMap = {
  viewBox: { w: 400, h: 1000 },
  ariaLabel: 'tall',
  nodes: [
    { id: 'south', x: 100, y: 900, w: 50, h: 40, kind: 'route' },
    { id: 'north', x: 100, y: 100, w: 50, h: 40, kind: 'route' },
  ],
  edges: [],
};

describe('RouteMap opening view', () => {
  it('shows a normal map in full', async () => {
    const wide: GameMap = { ...tall, viewBox: { w: 1000, h: 700 } };
    expect(await viewBoxOf(wide, start)).toEqual([0, 0, 1000, 700]);
  });

  it('opens a too-tall map as a 1.2:1 window centred on the up-next area, at normal size', async () => {
    const [x, y, vw, vh] = await viewBoxOf(tall, start);
    expect([x, vw, vh]).toEqual([0, 400, 480]); // full width, capped height, not zoomed
    expect(y).toBeGreaterThan(400); // "south" (y 900) is up next, so the window sits at the bottom
    const afterSouth = [...start, ev(2, 'encounter_resolved', { areaId: 'south', species: 'bidoof', outcome: 'caught', pokemonId: 'p1' })];
    const [, y2] = await viewBoxOf(tall, afterSouth);
    expect(y2).toBeLessThan(100); // now "north" is up next: the window moves to the top
  });
});
