// Turns Serebii's (dex id, display name) into the PokeAPI slug the datasets
// use ("mr-mime", "wooper-paldea", "tauros-paldea-blaze-breed"). Shared by every
// game config so a form fix lands once.

/** Lowercase, strip accents/apostrophes, dots and spaces → dashes. */
export function defaultSlug(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/\. /g, '-')
    .replace(/ /g, '-')
    .replace(/\./g, '-');
}

/**
 * Build a resolver. Precedence: exact Serebii id (dex*10+form) → display-name
 * override (single representative form of a multi-form species) → default slug.
 * Layers are merged, later ones winning, so a region can extend the shared base.
 * A `formById` value of `null` means "deliberately omit this form" (the resolver
 * returns null and callers skip it silently).
 */
export function makeResolver(...layers) {
  const formById = Object.assign({}, ...layers.map((l) => l.formById ?? {}));
  const nameOverride = Object.assign({}, ...layers.map((l) => l.nameOverride ?? {}));
  return (id, name) => (id in formById ? formById[id] : (nameOverride[name] ?? defaultSlug(name)));
}
