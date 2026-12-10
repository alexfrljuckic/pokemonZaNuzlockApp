// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { resetMissingImages } from '../lib/missingImages';
import { resetSpriteSource } from '../lib/sprites';
import { ItemSprite } from './ItemSprite';
import { SpriteImg } from './SpriteImg';
import { TrainerSprite } from './TrainerSprite';

// A sprite the CDN doesn't have must be requested once per page load, not on
// every mount (each failed attempt is a wasted request to a community server).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  resetMissingImages();
  resetSpriteSource();
  document.body.innerHTML = '';
});

async function render(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root!: ReturnType<typeof createRoot>;
  await act(async () => {
    root = createRoot(container);
    root.render(node);
  });
  return { container, unmount: () => act(async () => root.unmount()) };
}
const load = (c: HTMLElement) => act(async () => void c.querySelector('img')!.dispatchEvent(new Event('load')));
const fail = (c: HTMLElement) => act(async () => void c.querySelector('img')!.dispatchEvent(new Event('error')));

const src = (c: HTMLElement) => c.querySelector('img')?.getAttribute('src') ?? null;
const DIRECT = 'https://play.pokemonshowdown.com/sprites';

describe('sprite source: same-origin proxy with self-healing fallback', () => {
  it('requests the same-origin /sprites/ path first', async () => {
    const { container } = await render(<SpriteImg species="pikachu" />);
    expect(src(container)).toBe('/sprites/gen5/pikachu.png');
  });

  it('once a proxied sprite has loaded, a missing one never falls through to Showdown', async () => {
    const ok = await render(<SpriteImg species="pikachu" />);
    await load(ok.container); // proxy proven healthy
    const { container } = await render(<SpriteImg species="mr-mime" />);
    expect(src(container)).toBe('/sprites/gen5/mr-mime.png');
    await fail(container);
    expect(src(container)).toBe('/sprites/gen5/mrmime.png');
    await fail(container);
    expect(container.querySelector('img')).toBeNull(); // two proxied tries, zero direct ones
    expect(container.querySelector('.sprite-missing')).toBeTruthy();
  });

  it('falls back to the direct CDN when the proxy fails, and switches everything over once that works', async () => {
    const first = await render(<SpriteImg species="pikachu" />);
    await fail(first.container); // proxy failed
    expect(src(first.container)).toBe(`${DIRECT}/gen5/pikachu.png`);
    await load(first.container); // direct worked → proxy is broken
    const next = await render(<SpriteImg species="bidoof" />);
    expect(src(next.container)).toBe(`${DIRECT}/gen5/bidoof.png`); // no more proxy attempts
  });

  it('shiny sprites use the gen5-shiny directory through the proxy', async () => {
    const { container } = await render(<SpriteImg species="pikachu" shiny />);
    expect(src(container)).toBe('/sprites/gen5-shiny/pikachu.png');
  });
});

describe('SpriteImg missing-sprite memory', () => {
  // proxy proven healthy first, so only proxied candidates are in play
  const healthy = async () => load((await render(<SpriteImg species="pikachu" />)).container);

  it('does not re-request a known-missing sprite when it mounts again', async () => {
    await healthy();
    const first = await render(<SpriteImg species="mr-mime" />);
    await fail(first.container);
    await fail(first.container);
    await first.unmount();
    const again = await render(<SpriteImg species="mr-mime" />);
    expect(again.container.querySelector('img')).toBeNull(); // no request at all
    expect(again.container.querySelector('.sprite-missing')).toBeTruthy();
  });

  it('skips straight to the fallback when only the primary URL is known missing', async () => {
    await healthy();
    const first = await render(<SpriteImg species="mr-mime" />);
    await fail(first.container);
    await first.unmount();
    const again = await render(<SpriteImg species="mr-mime" />);
    expect(src(again.container)).toBe('/sprites/gen5/mrmime.png');
  });

  it('treats a species with no hyphen as one URL, not two identical requests', async () => {
    await healthy();
    const { container } = await render(<SpriteImg species="notarealmon" />);
    await fail(container);
    expect(container.querySelector('img')).toBeNull();
  });

  it('judges a new species on its own URL when the prop changes', async () => {
    await healthy();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<SpriteImg species="notarealmon" />));
    await fail(container);
    await act(async () => root.render(<SpriteImg species="bidoof" />));
    expect(src(container)).toBe('/sprites/gen5/bidoof.png');
  });
});

describe('TrainerSprite / ItemSprite', () => {
  it('requests a missing trainer sprite once, then shows the silhouette on remount', async () => {
    await load((await render(<SpriteImg species="pikachu" />)).container);
    const first = await render(<TrainerSprite trainerKey="nosuchtrainer" />);
    expect(src(first.container)).toBe('/sprites/trainers/nosuchtrainer.png');
    await fail(first.container);
    await first.unmount();
    const again = await render(<TrainerSprite trainerKey="nosuchtrainer" />);
    expect(again.container.querySelector('img')).toBeNull();
    expect(again.container.querySelector('svg')).toBeTruthy();
  });

  it('requests a missing item icon once, then shows the text fallback on remount', async () => {
    await load((await render(<SpriteImg species="pikachu" />)).container);
    const first = await render(<ItemSprite item="mystery-item" />);
    expect(src(first.container)).toBe('/sprites/itemicons/mystery-item.png');
    await fail(first.container);
    await first.unmount();
    const again = await render(<ItemSprite item="mystery-item" />);
    expect(again.container.querySelector('img')).toBeNull();
    expect(again.container.textContent).toContain('mystery item');
  });
});
