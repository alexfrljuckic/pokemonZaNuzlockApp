// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { PokemonInstance } from '@nuzlocke/engine';

const appendEvent = vi.fn(async () => {});
vi.mock('../lib/db', () => ({ appendEvent: (...a: unknown[]) => appendEvent(...(a as [])) }));
const { MonCard } = await import('./MonCard');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mon: PokemonInstance = {
  id: 'm1', species: 'bulbasaur', nickname: 'Bulby', level: 5, status: 'party',
  moves: ['tackle', 'growl', 'vine-whip'], origin: {},
};

async function render(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => createRoot(container).render(node));
  return container;
}
const levelBtn = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('.mon-level-up');

describe('MonCard +1 Lv', () => {
  it('levels up by one and fills the empty slot with the new move in a single event', async () => {
    const onChange = vi.fn(async () => {});
    const c = await render(<MonCard p={mon} gameId="bdsp" runId="r1" onChange={onChange} />);
    await act(async () => levelBtn(c)!.click());
    expect(appendEvent).toHaveBeenCalledTimes(1);
    expect(appendEvent).toHaveBeenCalledWith('r1', {
      type: 'pokemon_updated',
      payload: { pokemonId: 'm1', level: 6, moves: ['tackle', 'growl', 'vine-whip', 'growth'] },
    });
    expect(onChange).toHaveBeenCalled();
    expect(c.querySelector('.mon-level-note')?.textContent).toBe('Lv 6 · learned growth');
  });

  it('is offered only on living Pokémon in an editable run, below Lv 100', async () => {
    expect(levelBtn(await render(<MonCard p={{ ...mon, status: 'box' }} gameId="bdsp" runId="r1" onChange={async () => {}} />))).not.toBeNull();
    expect(levelBtn(await render(<MonCard p={{ ...mon, status: 'dead' }} gameId="bdsp" runId="r1" onChange={async () => {}} />))).toBeNull();
    expect(levelBtn(await render(<MonCard p={mon} gameId="bdsp" />))).toBeNull(); // spectator view
    expect(levelBtn(await render(<MonCard p={{ ...mon, level: 100 }} gameId="bdsp" runId="r1" onChange={async () => {}} />))).toBeNull();
  });
});
