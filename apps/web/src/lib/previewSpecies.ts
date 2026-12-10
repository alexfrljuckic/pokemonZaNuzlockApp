import type { Area } from '@nuzlocke/engine';

/** Unique species present in an area for the active version, with best rate —
 * the at-a-glance "what lives here" preview (not the ruleset-legal catch pool,
 * which the resolution form computes separately via filterEncounterPool). */
export function previewSpecies(area: Area, version: string): { species: string; rate?: number }[] {
  const byId = new Map<string, number | undefined>();
  for (const slot of area.encounters) {
    if (slot.conditions?.version && !slot.conditions.version.includes(version)) continue;
    const prev = byId.get(slot.species);
    byId.set(slot.species, slot.rate != null ? Math.max(prev ?? 0, slot.rate) : prev);
  }
  return [...byId].map(([species, rate]) => ({ species, rate }));
}
