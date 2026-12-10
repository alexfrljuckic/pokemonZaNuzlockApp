import { useState } from 'react';
import { isKnownMissing, markMissing } from '../lib/missingImages';
import { itemSpriteUrl } from '../lib/sprites';

const pretty = (s: string) => s.replace(/-/g, ' ');

/** Held-item icon (Showdown itemicons). Falls back to "@ name" text if the
 * sprite 404s, so an unknown/custom item still reads. Used in the condensed
 * mon-card meta line. */
export function ItemSprite({ item, size = 28 }: { item: string; size?: number }) {
  const [, rerender] = useState(0);
  const url = itemSpriteUrl(item);
  if (isKnownMissing(url)) return <span className="item-sprite-fallback">@ {pretty(item)}</span>;
  return (
    <img
      className="item-sprite"
      src={url}
      alt={pretty(item)}
      title={pretty(item)}
      width={size}
      height={size}
      loading="lazy"
      onError={() => {
        markMissing(url);
        rerender((n) => n + 1);
      }}
    />
  );
}
