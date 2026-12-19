import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRuleset, chosenStarter, deriveState, milestoneRoster, type GameDataset, type RunEvent } from '../src/index.js';

const dataset = JSON.parse(readFileSync(new URL('../../datasets/games/swsh.json', import.meta.url), 'utf8')) as GameDataset;
const ctx = { dataset, speciesToLine: {} };
const ev = (seq: number, type: string, payload: unknown) =>
  ({ seq, at: `2026-01-01T00:00:${String(seq).padStart(2, '0')}Z`, type, payload }) as RunEvent;
const start = ev(1, 'run_started', { gameId: 'swsh', version: 'sword', ruleset: buildRuleset('standard', 'swsh') });
const claimSobble = ev(2, 'special_claimed', { specialId: 'starter-sobble', species: 'sobble', pokemonId: 'p1', level: 5 });
const hop = dataset.milestones.find((m) => m.id === 'rival-hop-route-5')!;
const hopStarterLine = (state: ReturnType<typeof deriveState>) =>
  (milestoneRoster(hop, chosenStarter(state)) ?? []).map((p) => p.species).filter((s) => /scorbunny|raboot|cinderace|grookey|thwackey|rillaboom|sobble|drizzile|inteleon/.test(s));

describe('chosenStarter', () => {
  it('is the claimed starter species, and Hop takes the starter weak to it', () => {
    const s = deriveState([start, claimSobble], ctx);
    expect(chosenStarter(s)).toBe('sobble');
    expect(hopStarterLine(s)[0]).toMatch(/scorbunny|raboot|cinderace/);
  });

  it('stays the claimed starter after it evolves (regression: Drizzile fell back to the default team)', () => {
    const s = deriveState([start, claimSobble, ev(3, 'pokemon_evolved', { pokemonId: 'p1', toSpecies: 'drizzile', level: 16 })], ctx);
    expect(s.pokemon.p1.species).toBe('drizzile');
    expect(chosenStarter(s)).toBe('sobble');
    expect(hopStarterLine(s)[0]).toMatch(/scorbunny|raboot|cinderace/);
  });

  it('is null before a starter is claimed', () => {
    expect(chosenStarter(deriveState([start], ctx))).toBeNull();
  });
});
