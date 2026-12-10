import { useState } from 'react';
import { isKnownMissing, markMissing } from '../lib/missingImages';
import { noteSpriteLoaded, spriteSources, trainerSpritePath } from '../lib/sprites';

/** Neutral trainer silhouette shown when the real Showdown sprite can't be
 * resolved or fails to load. Inline + themeable (uses currentColor) so it
 * always renders — no remote fetch, works offline and under a strict CSP. */
function GenericTrainerSprite({ size, className }: { size: number; className?: string }) {
  return (
    <svg
      className={className}
      height={size}
      width={size}
      viewBox="0 0 24 24"
      role="img"
      aria-hidden="true"
      style={{ opacity: 0.55, color: 'currentColor' }}
    >
      {/* head */}
      <circle cx="12" cy="7.5" r="4" fill="currentColor" />
      {/* shoulders / torso */}
      <path
        d="M4 22c0-4.42 3.58-8 8-8s8 3.58 8 8z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Trainer sprite from Showdown's community CDN. On a load failure it falls
 * back to a bundled generic silhouette rather than rendering nothing, so every
 * trainer shows something. The fallback is local (no second network hit that
 * could also 404) and can't re-trigger onError, so there's no error loop. */
export function TrainerSprite({ trainerKey, size = 56, className }: { trainerKey: string; size?: number; className?: string }) {
  const [, rerender] = useState(0);
  // A sprite that already failed this page load is never requested again; a new
  // key is judged on its own URL, so no reset-on-change effect is needed.
  const url = trainerKey ? (spriteSources(trainerSpritePath(trainerKey)).find((u) => !isKnownMissing(u)) ?? null) : null;

  if (url === null) {
    return <GenericTrainerSprite size={size} className={className} />;
  }

  return (
    <img
      className={className}
      src={url}
      alt=""
      height={size}
      loading="lazy"
      onLoad={() => noteSpriteLoaded(url)}
      onError={() => {
        markMissing(url);
        rerender((n) => n + 1);
      }}
      style={{ imageRendering: 'pixelated', width: 'auto' }}
    />
  );
}
