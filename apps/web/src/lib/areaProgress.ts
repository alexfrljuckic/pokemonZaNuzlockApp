import { hasRaidSlot, type Area, type RunState } from '@nuzlocke/engine';

/** Map/list state of an area.
 * - available: nothing done yet
 * - rolled: the encounter roll picked a species, not resolved yet (roll games)
 * - partial: raids are on and only ONE of the area's encounter / raid is done,
 *   or the encounter is done but an open Wild Area unlock encounter is still unused
 * - caught / failed / skipped: the area's encounter result (and its raid, if raids are on) */
export type NodeState = 'locked' | 'available' | 'rolled' | 'partial' | 'caught' | 'failed' | 'skipped';
export type RaidMark = 'pending' | 'caught' | 'failed' | 'skipped';

export interface AreaProgress {
  node: NodeState;
  /** the area's encounter outcome, if any (drives the main badge) */
  encounter?: 'caught' | 'failed' | 'skipped';
  /** raid slot status when the 'raid-encounters' rule is on; null otherwise */
  raid: RaidMark | null;
  /** an unresolved roll exists */
  rolled: boolean;
}

/** One place that decides how an area reads on the map and in the area list. */
export function areaProgress(area: Area, state: RunState, denRaids = false, openUnlocks = 0): AreaProgress {
  const rules = state.ruleset.rules;
  const encounter = state.encounterOutcomes[area.id];
  const raidsOn = Boolean(rules['raid-encounters']?.enabled) && hasRaidSlot(area, denRaids);
  const raidOutcome = state.raidOutcomes?.[area.id] as RaidMark | undefined; // index lookups can miss
  const raid: RaidMark | null = raidsOn ? (raidOutcome ?? 'pending') : null;
  const rolled = Boolean(rules['random-encounter-roll']?.enabled) && !encounter && Boolean(state.encounterRolls?.[area.id]);
  let node: NodeState;
  // 'wild-area-unlocks': an OPEN, unused extra encounter keeps the zone partly done
  if (encounter) node = raid === 'pending' || openUnlocks > 0 ? 'partial' : encounter;
  else if (raid && raid !== 'pending') node = 'partial';
  else node = rolled ? 'rolled' : 'available';
  return { node, encounter, raid, rolled };
}

export const RAID_GLYPH: Record<RaidMark, string> = { pending: '☆', caught: '★', failed: '✕', skipped: '–' };
