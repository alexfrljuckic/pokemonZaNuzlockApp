/* Remembers image URLs that failed to load, so a sprite Showdown doesn't have is
   requested ONCE per page load instead of on every render. The failed state used
   to live in each <img> component, so a species with no sprite re-requested its
   primary and fallback URLs (two 404s) every time it mounted — every tab switch,
   area open or list re-render. Module-level on purpose: it is shared by every
   sprite component and resets on reload, so a sprite Showdown adds later is
   picked up on the next visit. */

const missing = new Set<string>();

export const isKnownMissing = (url: string): boolean => missing.has(url);

export const markMissing = (url: string): void => {
  missing.add(url);
};

/** Test helper — forget everything. */
export const resetMissingImages = (): void => missing.clear();
