// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { resetMissingImages } from '../lib/missingImages';
import { ItemSprite } from './ItemSprite';
import { SpriteImg } from './SpriteImg';
import { TrainerSprite } from './TrainerSprite';

// A sprite the CDN doesn't have must be requested once per page load, not on
// every mount (each failed attempt is a wasted request to a community server).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  resetMissingImages();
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
const fail = (c: HTMLElement) => act(async () => void c.querySelector('img')!.dispatchEvent(new Event('error')));

describe('SpriteImg', () => {
  it('tries the hyphen-stripped fallback, then shows the placeholder', async () => {
    const { container } = await render(<SpriteImg species="mr-mime" />);
    expect(container.querySelector('img')!.getAttribute('src')).toMatch(/\/gen5\/mr-mime\.png$/);
    await fail(container);
    expect(container.querySelector('img')!.getAttribute('src')).toMatch(/\/gen5\/mrmime\.png$/);
    await fail(container);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.sprite-missing')).toBeTruthy();
  });

  it('does not re-request a known-missing sprite when it mounts again', async () => {
    const first = await render(<SpriteImg species="mr-mime" />);
    await fail(first.container);
    await fail(first.container);
    await first.unmount();

    const again = await render(<SpriteImg species="mr-mime" />);
    expect(again.container.querySelector('img')).toBeNull(); // no request at all
    expect(again.container.querySelector('.sprite-missing')).toBeTruthy();
  });

  it('skips straight to the fallback when only the primary URL is known missing', async () => {
    const first = await render(<SpriteImg species="mr-mime" />);
    await fail(first.container); // primary fails, fallback now showing
    await first.unmount();

    const again = await render(<SpriteImg species="mr-mime" />);
    expect(again.container.querySelector('img')!.getAttribute('src')).toMatch(/mrmime\.png$/);
  });

  it('treats a species with no hyphen as one URL, not two identical requests', async () => {
    const { container } = await render(<SpriteImg species="notarealmon" />);
    await fail(container);
    expect(container.querySelector('img')).toBeNull(); // fallback === primary, already known missing
  });

  it('judges a new species on its own URL when the prop changes', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<SpriteImg species="notarealmon" />));
    await fail(container);
    await act(async () => root.render(<SpriteImg species="pikachu" />));
    expect(container.querySelector('img')!.getAttribute('src')).toMatch(/pikachu\.png$/);
  });
});

describe('TrainerSprite / ItemSprite', () => {
  it('requests a missing trainer sprite once, then shows the silhouette on remount', async () => {
    const first = await render(<TrainerSprite trainerKey="nosuchtrainer" />);
    await fail(first.container);
    await first.unmount();
    const again = await render(<TrainerSprite trainerKey="nosuchtrainer" />);
    expect(again.container.querySelector('img')).toBeNull();
    expect(again.container.querySelector('svg')).toBeTruthy();
  });

  it('requests a missing item icon once, then shows the text fallback on remount', async () => {
    const first = await render(<ItemSprite item="mystery-item" />);
    await fail(first.container);
    await first.unmount();
    const again = await render(<ItemSprite item="mystery-item" />);
    expect(again.container.querySelector('img')).toBeNull();
    expect(again.container.textContent).toContain('mystery item');
  });
});
