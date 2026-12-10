import { useState } from 'react';
import { isKnownMissing, markMissing } from '../lib/missingImages';
import { itemSpritePath, noteSpriteLoaded, spriteSources } from '../lib/sprites';

const pretty = (s: string) => s.replace(/-/g, ' ');

/** Held-item icon (Showdown itemicons). Falls back to "@ name" text if the
 * sprite 404s, so an unknown/custom item still reads. Used in the condensed
 * mon-card meta line. */
export function ItemSprite({ item, size = 28 }: { item: string; size?: number }) {
  const [, rerender] = useState(0);
  const url = spriteSources(itemSpritePath(item)).find((u) => !isKnownMissing(u)) ?? null;
  if (url === null) return <span className="item-sprite-fallback">@ {pretty(item)}</span>;
  return (
    <img
      className="item-sprite"
      src={url}
      alt={pretty(item)}
      title={pretty(item)}
      width={size}
      height={size}
      loading="lazy"
      onLoad={() => noteSpriteLoaded(url)}
      onError={() => {
        markMissing(url);
        rerender((n) => n + 1);
      }}
    />
  );
}
