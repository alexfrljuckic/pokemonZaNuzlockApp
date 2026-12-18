import { catchLevelLimit, gymsCleared } from './gyms.js';
import { UNLOCK_SEP, unlockThreshold, unlockTiers } from './unlocks-core.js';
import type { Area, EngineContext, RunState, Ruleset } from './types.js';

// Wild Area unlocks ('wild-area-unlocks' rule, Sword/Shield).
//
// A Wild Area zone's spawns span several levels; the game only lets you catch
// up to a level set by your gym badges (`catchLevelByBadges`). With this rule
// a zone gets its normal encounter PLUS one more each time badges make enough
// new species catchable there (`threshold`, default 5). Each extra encounter
// is a separate "unlock area" (id `<zone>~b<badges>`) whose pool is only the
// species that badge step made catchable, so every engine mechanic that works
// on areas (rolls, dupes, first-encounter, reset, history) applies unchanged.
// The zone's own encounter is limited to the species of its first step.
//
// Zones tagged with one of the dataset's `levelScalingAreaTags` (the Isle of
// Armor: wild levels scale with your badges) never get unlocks — their listed
// levels are a snapshot, not when things become catchable.

export * from './unlocks-core.js';

export interface UnlockArea {
  /** the virtual area for this step: id `<zone>~b<badges>`, pool = its species */
  area: Area;
  badges: number;
  /** the run has the badges for it */
  open: boolean;
  outcome?: 'caught' | 'failed' | 'skipped';
}

/** A zone's EXTRA encounters (every step after the first) for this run, or []
 * when the rule is off / the zone isn't eligible / it has a single step. */
export function unlockAreas(zone: Area, state: RunState, ctx: EngineContext): UnlockArea[] {
  const threshold = unlockThreshold(state.ruleset);
  if (threshold == null) return [];
  const tiers = unlockTiers(zone, ctx, threshold);
  const gyms = gymsCleared(state, ctx);
  return tiers.slice(1).map((t) => {
    const id = `${zone.id}${UNLOCK_SEP}${t.badges}`;
    const set = new Set(t.species);
    const area: Area = {
      id,
      name: `${zone.name} (${t.badges} badge${t.badges === 1 ? '' : 's'})`,
      unlockAfter: zone.unlockAfter,
      tags: [...zone.tags, 'wild-unlock'],
      encounters: zone.encounters.filter((e) => set.has(e.species) && !e.methods.every((m) => m === 'max-raid')),
    };
    return { area, badges: t.badges, open: gyms >= t.badges, outcome: state.encounterOutcomes[id] };
  });
}

export interface EncounterTimelineStep {
  badges: number;
  /** encounters (zone own + unlocks) that open at exactly this badge count */
  opens: { zoneId: string; areaId: string; name: string; newSpecies: number }[];
}

/**
 * When the Wild Area's encounters open, by badge count, across the given zones
 * (pass the run's visible areas). Each zone's first step counts as its own
 * encounter opening. Also returns what's open-and-unused right now.
 */
export function encounterTimeline(
  zones: Area[],
  state: RunState,
  ctx: EngineContext,
): { gyms: number; catchLimit: number | null; steps: EncounterTimelineStep[]; openNow: { areaId: string; name: string }[] } {
  const threshold = unlockThreshold(state.ruleset);
  const gyms = gymsCleared(state, ctx);
  const byBadges = new Map<number, EncounterTimelineStep>();
  const openNow: { areaId: string; name: string }[] = [];
  if (threshold != null) {
    for (const zone of zones) {
      const tiers = unlockTiers(zone, ctx, threshold);
      tiers.forEach((t, i) => {
        const areaId = i === 0 ? zone.id : `${zone.id}${UNLOCK_SEP}${t.badges}`;
        const step = byBadges.get(t.badges) ?? byBadges.set(t.badges, { badges: t.badges, opens: [] }).get(t.badges)!;
        step.opens.push({ zoneId: zone.id, areaId, name: zone.name, newSpecies: t.species.length });
        if (gyms >= t.badges && !state.encounterOutcomes[areaId]) openNow.push({ areaId, name: i === 0 ? zone.name : `${zone.name} (${t.badges} badges)` });
      });
    }
  }
  return {
    gyms,
    catchLimit: catchLevelLimit(state, ctx) ?? (ctx.dataset.catchLevelByBadges?.[Math.min(gyms, (ctx.dataset.catchLevelByBadges?.length ?? 1) - 1)] ?? null),
    steps: [...byBadges.values()].sort((a, b) => a.badges - b.badges),
    openNow,
  };
}
