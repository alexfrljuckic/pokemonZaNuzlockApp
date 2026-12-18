// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRuleset, deriveState, type Area, type EngineContext, type GameDataset, type RunEvent } from '@nuzlocke/engine';

vi.mock('../../lib/db', () => ({ appendEvent: vi.fn(async () => {}) }));
vi.mock('../SpriteImg', () => ({ SpriteImg: () => null }));

import { MoreEncounters } from './MoreEncounters';
import { EncountersCard } from './EncountersCard';
import { caughtHere } from './CaughtHere';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sp = (species: string, lvl: number) => ({ species, methods: ['walk'], levelMin: lvl, levelMax: lvl + 2 });
const zone: Area = {
  id: 'rolling-fields',
  name: 'Rolling Fields',
  unlockAfter: null,
  tags: ['wild-area'],
  encounters: [sp('a', 5), sp('b', 8), sp('c', 12), sp('d', 22), sp('e', 23), sp('f', 24), sp('g', 25), sp('h', 25)],
};
const dataset = {
  schemaVersion: 1,
  gameId: 'swsh',
  name: 'test',
  versions: ['sword'],
  areas: [zone],
  specials: [],
  milestones: [1, 2, 3].map((n) => ({ id: `gym-${n}`, name: `Gym ${n}`, type: 'gym', order: n, aceLevel: 20 + n })),
  catchLevelByBadges: [20, 25, 30, 35, 40, 45, 50, 55, 100],
  dlcAdvice: [{ tag: 'dlc:isle-of-armor', name: 'Isle of Armor', afterBadges: 2, note: 'Open any time.' }],
  mechanics: {},
} as unknown as GameDataset;
const ctx: EngineContext = { dataset, speciesToLine: {} };
const ev = (seq: number, type: string, payload: unknown) => ({ seq, at: `2026-01-01T00:00:${String(seq).padStart(2, '0')}Z`, type, payload }) as RunEvent;
const stateWith = (gyms: number, extra: RunEvent[] = [], dlc = true) => {
  const ruleset = buildRuleset('standard', 'swsh');
  ruleset.rules['dlc-content'] = { enabled: dlc, params: {} };
  return deriveState(
    [ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset }), ...Array.from({ length: gyms }, (_, i) => ev(2 + i, 'milestone_cleared', { milestoneId: `gym-${i + 1}` })), ...extra],
    ctx,
  );
};

async function render(node: React.ReactElement) {
  const c = document.createElement('div');
  document.body.appendChild(c);
  await act(async () => createRoot(c).render(node));
  return c;
}
const base = { zone, ctx, runId: 'r', onChange: async () => {}, onResolve: vi.fn(), onReset: vi.fn() };

describe('MoreEncounters', () => {
  it('locked: names the badge count and new species, with a read-only preview', async () => {
    const c = await render(<MoreEncounters {...base} state={stateWith(0)} />);
    expect(c.textContent).toContain('Encounter at 1 badge · 5 new Pokémon');
    expect(c.textContent).toContain('opens after your 1st badge');
    expect([...c.querySelectorAll('.more-encounter-preview li')].map((l) => l.textContent?.split(' ')[0])).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect(c.querySelector('.encounter-slot')).toBeNull();
    expect(c.querySelector('button')).toBeNull();
  });

  it('open: renders a rollable encounter limited to the new species', async () => {
    const c = await render(<MoreEncounters {...base} state={stateWith(1)} />);
    expect(c.textContent).toContain('Encounter unlocked at 1 badge');
    expect([...c.querySelectorAll('.encounter-slot-name')].map((n) => n.textContent).sort()).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect([...c.querySelectorAll('button')].some((b) => /roll/i.test(b.textContent ?? ''))).toBe(true);
  });

  it('resolved: shows the outcome and a confirm-guarded reset on the virtual id', async () => {
    const onReset = vi.fn();
    const s = stateWith(1, [
      ev(10, 'encounter_resolved', { areaId: 'rolling-fields~b1', species: 'd', outcome: 'caught', pokemonId: 'p1', nickname: 'Dee', level: 22 }),
    ]);
    const c = await render(<MoreEncounters {...base} onReset={onReset} state={s} />);
    expect(c.querySelector('.outcome-caught')).not.toBeNull();
    expect(c.textContent).toContain('Dee');
    await act(async () => c.querySelector<HTMLButtonElement>('button[aria-label="Reset 1 badge encounter"]')!.click());
    expect(onReset).not.toHaveBeenCalled();
    await act(async () => c.querySelector<HTMLButtonElement>('.end-run-confirm .danger')!.click());
    expect(onReset).toHaveBeenCalledWith(expect.objectContaining({ id: 'rolling-fields~b1' }));
  });

  it('renders nothing when the rule is off or the zone has no unlocks', async () => {
    const ruleset = buildRuleset('standard', 'swsh');
    delete ruleset.rules['wild-area-unlocks'];
    const off = deriveState([ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset })], ctx);
    expect((await render(<MoreEncounters {...base} state={off} />)).innerHTML).toBe('');
  });

  it('CaughtHere lists Pokémon from the zone\'s unlock encounters', () => {
    const s = stateWith(1, [ev(10, 'encounter_resolved', { areaId: 'rolling-fields~b1', species: 'd', outcome: 'caught', pokemonId: 'p1', nickname: 'Dee', level: 22 })]);
    expect(caughtHere('rolling-fields', s).map((p) => p.nickname)).toEqual(['Dee']);
    expect(caughtHere('rolling-fields~b1', s)).toHaveLength(1);
  });
});

describe('EncountersCard', () => {
  it('shows open-now zones, the next badge, the timeline and DLC advice at its badge point', async () => {
    const onOpen = vi.fn();
    const c = await render(<EncountersCard areas={[zone]} state={stateWith(0)} ctx={ctx} onOpenArea={onOpen} />);
    expect(c.textContent).toContain('1 open now');
    expect(c.textContent).toContain('Next badge (1) · catch limit Lv 25');
    expect(c.textContent).toContain('Rolling Fields (+5)');
    expect(c.textContent).toContain('After 2 badges: Isle of Armor recommended — Open any time.');
    await act(async () => c.querySelector<HTMLButtonElement>('.encounters-chips button')!.click());
    expect(onOpen).toHaveBeenCalledWith('rolling-fields');
  });

  it('counts the unlock encounter once its badge is held; hides DLC advice when DLC is off', async () => {
    const c = await render(<EncountersCard areas={[zone]} state={stateWith(1, [], false)} ctx={ctx} onOpenArea={() => {}} />);
    expect(c.textContent).toContain('2 open now');
    expect(c.textContent).not.toContain('Isle of Armor');
  });

  it('renders nothing when the rule is off', async () => {
    const ruleset = buildRuleset('standard', 'swsh');
    delete ruleset.rules['wild-area-unlocks'];
    const off = deriveState([ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset })], ctx);
    expect((await render(<EncountersCard areas={[zone]} state={off} ctx={ctx} onOpenArea={() => {}} />)).innerHTML).toBe('');
  });
});
