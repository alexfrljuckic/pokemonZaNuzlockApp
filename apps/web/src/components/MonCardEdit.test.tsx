// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { PokemonInstance } from '@nuzlocke/engine';

const appendEvent = vi.fn(async () => {});
vi.mock('../lib/db', () => ({ appendEvent: (...a: unknown[]) => appendEvent(...(a as [])) }));
const { MonCard } = await import('./MonCard');
const { Combobox } = await import('./Combobox');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mon: PokemonInstance = { id: 'm1', species: 'bulbasaur', nickname: 'Bulby', level: 5, status: 'party', origin: {} };

async function render(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => createRoot(container).render(node));
  return container;
}
const click = (el: Element) => act(async () => (el as HTMLElement).click());
const setSelect = (el: HTMLSelectElement, value: string) =>
  act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });

describe('Team tab card editor', () => {
  it('picks the ability from a dropdown of the species\' abilities', async () => {
    const c = await render(<MonCard p={mon} gameId="bdsp" runId="r1" onChange={async () => {}} />);
    await click(c.querySelector('.mon-card-head')!);
    const label = [...c.querySelectorAll('.poke-edit-grid label')].find((l) => l.textContent?.startsWith('Ability'))!;
    const select = label.querySelector('select')!;
    expect([...select.options].map((o) => o.value)).toEqual(['', 'overgrow', 'chlorophyll']);
  });

  it('saves the picked ability and folds the card back to its condensed row', async () => {
    appendEvent.mockClear();
    const c = await render(<MonCard p={mon} gameId="bdsp" runId="r1" onChange={async () => {}} />);
    await click(c.querySelector('.mon-card-head')!);
    const label = [...c.querySelectorAll('.poke-edit-grid label')].find((l) => l.textContent?.startsWith('Ability'))!;
    await setSelect(label.querySelector('select')!, 'chlorophyll');
    await click([...c.querySelectorAll('button')].find((b) => b.textContent === 'Save')!);
    expect(appendEvent).toHaveBeenCalledWith('r1', { type: 'pokemon_updated', payload: { pokemonId: 'm1', ability: 'chlorophyll' } });
    expect(c.querySelector('.mon-card.expanded')).toBeNull();
    expect(c.querySelector('.poke-edit-grid')).toBeNull();
  });
});

describe('Combobox suggestion list', () => {
  it('is placed in page coordinates so it scrolls with the input (not pinned to the screen)', async () => {
    const c = await render(<Combobox value="" onChange={() => {}} options={['oran-berry', 'sitrus-berry']} />);
    const input = c.querySelector('input')!;
    await act(async () => {
      input.focus();
      input.dispatchEvent(new FocusEvent('focus'));
      input.click();
    });
    const list = document.querySelector<HTMLElement>('.combobox-list');
    expect(list).not.toBeNull();
    expect(list!.style.position).toBe('absolute');
  });
});
