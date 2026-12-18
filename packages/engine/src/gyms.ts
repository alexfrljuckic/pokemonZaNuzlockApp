import type { EngineContext, RunState } from './types.js';

/** Gym badges held = gym-type milestones cleared. */
export function gymsCleared(state: RunState, ctx: EngineContext): number {
  return ctx.dataset.milestones.filter((m) => m.type === 'gym' && state.milestonesCleared.includes(m.id)).length;
}

/** The highest wild level the run can catch right now under the
 * 'badge-catch-limit' rule, or null when the rule is off or the game has no
 * such limit. */
export function catchLevelLimit(state: RunState, ctx: EngineContext): number | null {
  const caps = ctx.dataset.catchLevelByBadges;
  if (!caps?.length || !state.ruleset.rules['badge-catch-limit']?.enabled) return null;
  return caps[Math.min(gymsCleared(state, ctx), caps.length - 1)];
}

