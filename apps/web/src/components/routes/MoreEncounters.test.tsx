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

const tabs = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('.zone-enc-tab')];
const clickTab = async (c: HTMLElement, i: number) => act(async () => tabs(c)[i].click());

describe('MoreEncounters (zone encounter tabs)', () => {
  it('shows a Main tab plus one tab per badge step, opening on Main while it is unused', async () => {
    const c = await render(
      <MoreEncounters {...base} state={stateWith(0)}>
        <p id="main-body">main encounter</p>
      </MoreEncounters>,
    );
    expect(tabs(c).map((t) => t.querySelector('.zone-enc-tab-label')?.textContent)).toEqual(['Main', '1 badge']);
    expect(tabs(c)[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs(c)[1].className).toContain('status-locked');
    expect(c.querySelector('#main-body')).not.toBeNull();
  });

  it('locked tab: says when it opens and previews the new species read-only', async () => {
    const c = await render(<MoreEncounters {...base} state={stateWith(0)} />);
    await clickTab(c, 1);
    expect(c.textContent).toContain('Opens after your 1st badge (catch limit Lv 25) · 5 new Pokémon');
    expect([...c.querySelectorAll('.zone-enc-preview-name')].map((l) => l.textContent)).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect(c.querySelector('.encounter-slot')).toBeNull();
  });

  it('open tab: renders a rollable encounter limited to the new species, and is the default once Main is used', async () => {
    const s = stateWith(1, [ev(10, 'encounter_resolved', { areaId: 'rolling-fields', species: 'a', outcome: 'caught', pokemonId: 'p0', level: 5 })]);
    const c = await render(<MoreEncounters {...base} state={s} mainOutcome="caught" />);
    expect(tabs(c)[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs(c)[0].className).toContain('status-caught');
    expect(c.textContent).toContain('Unlocked at 1 badge');
    expect([...c.querySelectorAll('.encounter-slot-name')].map((n) => n.textContent).sort()).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect([...c.querySelectorAll('button')].some((b) => /roll/i.test(b.textContent ?? ''))).toBe(true);
  });

  it('resolved tab: shows the outcome and a confirm-guarded reset on the virtual id', async () => {
    const onReset = vi.fn();
    const s = stateWith(1, [
      ev(10, 'encounter_resolved', { areaId: 'rolling-fields~b1', species: 'd', outcome: 'caught', pokemonId: 'p1', nickname: 'Dee', level: 22 }),
    ]);
    const c = await render(<MoreEncounters {...base} onReset={onReset} state={s} />);
    await clickTab(c, 1);
    expect(c.querySelector('.outcome-caught')).not.toBeNull();
    expect(c.textContent).toContain('Dee');
    await act(async () => c.querySelector<HTMLButtonElement>('button[aria-label="Reset 1 badge encounter"]')!.click());
    expect(onReset).not.toHaveBeenCalled();
    await act(async () => c.querySelector<HTMLButtonElement>('.end-run-confirm .danger')!.click());
    expect(onReset).toHaveBeenCalledWith(expect.objectContaining({ id: 'rolling-fields~b1' }));
  });

  it('renders just the main body (no tabs) when the rule is off', async () => {
    const ruleset = buildRuleset('standard', 'swsh');
    delete ruleset.rules['wild-area-unlocks'];
    const off = deriveState([ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset })], ctx);
    const c = await render(
      <MoreEncounters {...base} state={off}>
        <p id="main-body">main</p>
      </MoreEncounters>,
    );
    expect(tabs(c)).toHaveLength(0);
    expect(c.querySelector('#main-body')).not.toBeNull();
  });

  it('CaughtHere lists Pokémon from the zone\'s unlock encounters', () => {
    const s = stateWith(1, [ev(10, 'encounter_resolved', { areaId: 'rolling-fields~b1', species: 'd', outcome: 'caught', pokemonId: 'p1', nickname: 'Dee', level: 22 })]);
    expect(caughtHere('rolling-fields', s).map((p) => p.nickname)).toEqual(['Dee']);
    expect(caughtHere('rolling-fields~b1', s)).toHaveLength(1);
  });
});

describe('EncountersCard (Wild Area strip)', () => {
  it('shows the open count, a badge track and the next badge in one compact strip', async () => {
    const c = await render(<EncountersCard areas={[zone]} state={stateWith(0)} ctx={ctx} onOpenArea={() => {}} />);
    expect(c.querySelector('.wa-open-pill')?.textContent).toContain('1 open');
    expect(c.querySelectorAll('.wa-track li')).toHaveLength(9);
    expect(c.querySelector('.wa-track li:nth-child(2) .wa-gain')?.textContent).toBe('+1');
    expect(c.querySelector('.wa-detail')?.textContent).toContain('Next badge · catch limit Lv 25 · 1 encounter: Rolling Fields');
    expect(c.querySelector('.wa-open-list')).toBeNull();
  });

  it('lists open zones on demand as shortcuts, and shows DLC advice for its badge', async () => {
    const onOpen = vi.fn();
    const c = await render(<EncountersCard areas={[zone]} state={stateWith(0)} ctx={ctx} onOpenArea={onOpen} />);
    await act(async () => c.querySelector<HTMLButtonElement>('.wa-open-pill')!.click());
    await act(async () => c.querySelector<HTMLButtonElement>('.wa-zone-chip')!.click());
    expect(onOpen).toHaveBeenCalledWith('rolling-fields');
    await act(async () => c.querySelector<HTMLButtonElement>('.wa-track li:nth-child(3) button')!.click());
    expect(c.textContent).toContain('Isle of Armor suggested from here — Open any time.');
  });

  it('counts the unlock encounter once its badge is held; hides DLC advice when DLC is off', async () => {
    const c = await render(<EncountersCard areas={[zone]} state={stateWith(1, [], false)} ctx={ctx} onOpenArea={() => {}} />);
    expect(c.querySelector('.wa-open-pill')?.textContent).toContain('2 open');
    expect(c.querySelector('.wa-dlc-dot')).toBeNull();
  });

  const ioa: Area = { id: 'fields-of-honor', name: 'Fields of Honor', unlockAfter: null, tags: ['dlc:isle-of-armor'], encounters: [] };

  it('DLC banner: appears at the suggested badge count and opens that map', async () => {
    localStorage.clear();
    const onMap = vi.fn();
    expect((await render(<EncountersCard areas={[zone, ioa]} state={stateWith(1)} ctx={ctx} onOpenArea={() => {}} onOpenMap={onMap} runId="r1" />)).querySelector('.wa-dlc-banner')).toBeNull();
    const c = await render(<EncountersCard areas={[zone, ioa]} state={stateWith(2)} ctx={ctx} onOpenArea={() => {}} onOpenMap={onMap} runId="r1" />);
    expect(c.querySelector('.wa-dlc-banner')?.textContent).toContain('Time for the Isle of Armor · 1 zone');
    await act(async () => c.querySelector<HTMLButtonElement>('.wa-dlc-go')!.click());
    expect(onMap).toHaveBeenCalledWith('dlc:isle-of-armor');
  });

  it('DLC banner: dismissing it sticks for the run; using an encounter there also hides it', async () => {
    localStorage.clear();
    const c = await render(<EncountersCard areas={[zone, ioa]} state={stateWith(2)} ctx={ctx} onOpenArea={() => {}} runId="r2" />);
    expect(c.querySelector('.wa-dlc-go')).toBeNull(); // no map shortcut without onOpenMap
    await act(async () => c.querySelector<HTMLButtonElement>('.wa-dlc-dismiss')!.click());
    expect(c.querySelector('.wa-dlc-banner')).toBeNull();
    expect((await render(<EncountersCard areas={[zone, ioa]} state={stateWith(2)} ctx={ctx} onOpenArea={() => {}} runId="r2" />)).querySelector('.wa-dlc-banner')).toBeNull();
    const used = stateWith(2, [ev(20, 'encounter_resolved', { areaId: 'fields-of-honor', species: '', outcome: 'skipped' })]);
    expect((await render(<EncountersCard areas={[zone, ioa]} state={used} ctx={ctx} onOpenArea={() => {}} runId="r3" />)).querySelector('.wa-dlc-banner')).toBeNull();
    expect((await render(<EncountersCard areas={[zone, ioa]} state={stateWith(2, [], false)} ctx={ctx} onOpenArea={() => {}} runId="r4" />)).querySelector('.wa-dlc-banner')).toBeNull();
  });

  it('renders nothing when the rule is off', async () => {
    const ruleset = buildRuleset('standard', 'swsh');
    delete ruleset.rules['wild-area-unlocks'];
    const off = deriveState([ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset })], ctx);
    expect((await render(<EncountersCard areas={[zone]} state={off} ctx={ctx} onOpenArea={() => {}} />)).innerHTML).toBe('');
  });
});
