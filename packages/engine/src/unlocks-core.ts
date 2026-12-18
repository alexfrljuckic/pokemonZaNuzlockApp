import type { Area, EngineContext, Ruleset } from './types.js';

export const UNLOCK_SEP = '~b';

export interface UnlockTier {
  /** badge count at which this step's species become catchable */
  badges: number;
  /** the species this step adds */
  species: string[];
}

/** The rule's threshold when it's on for this ruleset, else null. */
export function unlockThreshold(ruleset: Ruleset): number | null {
  const cfg = ruleset.rules['wild-area-unlocks'];
  if (!cfg?.enabled) return null;
  const t = Number(cfg.params.threshold ?? 5);
  return Number.isFinite(t) && t >= 1 ? t : 5;
}

/** Whether a zone can have unlocks at all (Wild Area, fixed levels). */
export function unlockEligible(area: Area, ctx: EngineContext): boolean {
  if (!ctx.dataset.catchLevelByBadges?.length || !area.tags.includes('wild-area') || area.tags.includes('wild-unlock')) return false;
  const scaling = ctx.dataset.levelScalingAreaTags ?? [];
  return !area.tags.some((t) => scaling.includes(t));
}

/**
 * A zone's badge steps, earliest first. The first step is when anything there
 * becomes catchable (that's the zone's own encounter); each later step starts
 * once at least `threshold` new species have become catchable since the
 * previous one (smaller unlocks accumulate into the next step). Species with no
 * level data and raid-den-only species are ignored. [] when not eligible.
 */
export function unlockTiers(area: Area, ctx: EngineContext, threshold: number): UnlockTier[] {
  if (!unlockEligible(area, ctx)) return [];
  const caps = ctx.dataset.catchLevelByBadges!;
  const minLevel = new Map<string, number>();
  for (const e of area.encounters) {
    if (e.levelMin == null || e.methods.every((m) => m === 'max-raid')) continue;
    minLevel.set(e.species, Math.min(minLevel.get(e.species) ?? Infinity, e.levelMin));
  }
  const tiers: UnlockTier[] = [];
  const placed = new Set<string>();
  let pending: string[] = [];
  caps.forEach((cap, badges) => {
    for (const [s, lvl] of minLevel) if (lvl <= cap && !placed.has(s) && !pending.includes(s)) pending.push(s);
    if (!pending.length) return;
    if (tiers.length === 0 || pending.length >= threshold) {
      tiers.push({ badges, species: pending });
      pending.forEach((s) => placed.add(s));
      pending = [];
    }
  });
  // leftovers that never reached the threshold join the last step
  if (pending.length && tiers.length) tiers[tiers.length - 1].species.push(...pending);
  return tiers;
}

/** Species the zone's OWN encounter may use under the rule: everything that
 * isn't first made catchable by a later badge step (species without level data
 * stay available). Null when the rule doesn't apply or the zone has one step. */
export function baseUnlockSpecies(zone: Area, state: { ruleset: Ruleset }, ctx: EngineContext): Set<string> | null {
  const threshold = unlockThreshold(state.ruleset);
  if (threshold == null) return null;
  const tiers = unlockTiers(zone, ctx, threshold);
  if (tiers.length < 2) return null;
  const later = new Set(tiers.slice(1).flatMap((t) => t.species));
  return new Set(zone.encounters.map((e) => e.species).filter((s) => !later.has(s)));
}

/** The zone a virtual unlock-area id belongs to (`rolling-fields~b2` → `rolling-fields`). */
export const zoneIdOfUnlock = (id: string): string => id.split(UNLOCK_SEP)[0];

