import { useState } from 'react';
import { isKnownMissing, markMissing } from '../lib/missingImages';
import { spriteFallbackUrl, spriteUrl } from '../lib/sprites';

/** Pokémon sprite with automatic hyphen-stripped fallback, then a pokeball glyph.
 * Set `shiny` to pull the shiny variant from the same CDN. */
export function SpriteImg({
  species,
  size = 64,
  className,
  shiny = false,
}: {
  species: string;
  size?: number;
  className?: string;
  shiny?: boolean;
}) {
  const [, rerender] = useState(0);

  // First candidate not already known to be missing: primary, then the
  // hyphen-stripped fallback (often the same URL — it is then skipped too).
  const url = [spriteUrl(species, shiny), spriteFallbackUrl(species, shiny)].find((u) => !isKnownMissing(u)) ?? null;

  if (url === null) {
    return (
      <span className={`sprite-missing ${className ?? ''}`} style={{ width: size, height: size }} aria-hidden="true">
        ●
      </span>
    );
  }

  return (
    <img
      className={className}
      src={url}
      alt={species}
      width={size}
      height={size}
      loading="lazy"
      onError={() => {
        markMissing(url);
        rerender((n) => n + 1);
      }}
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
