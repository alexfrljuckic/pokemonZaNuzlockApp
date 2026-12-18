import type { EngineContext, RunEvent, RunState } from './types.js';

/**
 * Derive run state by folding the append-only event log.
 * Pure function: same events + same dataset => same state. This is what makes
 * undo, sync-merge, timelines, and stats all "free".
 */
export function deriveState(events: RunEvent[], ctx: EngineContext): RunState {
  const state: RunState = {
    gameId: ctx.dataset.gameId,
    version: '',
    ruleset: { presetId: 'standard', rules: {}, houseRules: [] },
    status: 'active',
    pokemon: {},
    encounterOutcomes: {},
    raidOutcomes: {},
    encounterRolls: {},
    encounterUsedAt: {},
    poolUpdatesHandled: [],
    milestonesCleared: [],
    questsCompleted: [],
    nextBossId: null,
    trainersBattled: [],
    itemsPicked: [],
    reviveTokens: 0,
    wipes: [],
    ruleChanges: [],
  };

  const sorted = [...events].sort((a, b) => a.seq - b.seq);

  for (const ev of sorted) {
    switch (ev.type) {
      case 'run_started': {
        state.version = ev.payload.version;
        state.ruleset = structuredClone(ev.payload.ruleset);
        break;
      }
      case 'encounter_resolved': {
        // A Shiny Clause catch is a BONUS: it adds the Pokémon but does NOT use
        // up the area's first-encounter, so it works even in an already-resolved
        // area and never blocks the normal encounter.
        // A second resolution of an already-resolved area (a double-tap, or two
        // devices' events merged) is ignored — first by seq wins. Re-rolling an
        // area goes through encounter_reset, which clears the outcome first.
        if (!ev.payload.shinyClause && state.encounterOutcomes[ev.payload.areaId]) break;
        if (!ev.payload.shinyClause) {
          state.encounterOutcomes[ev.payload.areaId] = ev.payload.outcome;
          state.encounterUsedAt[ev.payload.areaId] ??= ev.at;
        }
        if (ev.payload.outcome === 'caught' && ev.payload.pokemonId) {
          // A full party (6) auto-boxes the new catch, like the games.
          const inParty = Object.values(state.pokemon).filter((q) => q.status === 'party').length;
          state.pokemon[ev.payload.pokemonId] = {
            id: ev.payload.pokemonId,
            species: ev.payload.species,
            nickname: ev.payload.nickname ?? ev.payload.species,
            level: ev.payload.level ?? 1,
            status: inParty < 6 ? 'party' : 'box',
            origin: { areaId: ev.payload.areaId, ...(ev.payload.shinyClause ? { shinyClause: true } : {}) },
            ...(ev.payload.shiny ? { shiny: true } : {}),
            ...(ev.payload.moves?.length ? { moves: ev.payload.moves } : {}),
          };
        }
        break;
      }
      case 'encounter_rolled': {
        const prev = state.encounterRolls[ev.payload.areaId];
        state.encounterUsedAt[ev.payload.areaId] ??= ev.at;
        // a reroll keeps the weather declared for the original roll
        const weather = ev.payload.weather ?? (ev.payload.reroll ? prev?.weather : undefined);
        state.encounterRolls[ev.payload.areaId] = {
          species: ev.payload.species,
          rerollsUsed: ev.payload.reroll ? (prev?.rerollsUsed ?? 0) + 1 : 0,
          ...(weather ? { weather } : {}),
        };
        break;
      }
      case 'encounter_reset': {
        // Undo a route's encounter: clear its outcome (making it selectable
        // again) and cascade-remove any Pokémon it produced — from party, box
        // or graveyard. Downstream events referencing a removed id no-op, since
        // every handler guards on the Pokémon still existing.
        resetArea(state, ev.payload.areaId);
        break;
      }
      case 'raid_resolved': {
        // An area's one raid catch ('raid-encounters' rule). Its own slot: it
        // never touches the area's encounter outcome, and a second resolution
        // (double-tap / merged devices) is ignored until raid_reset.
        const { areaId } = ev.payload;
        if (state.raidOutcomes[areaId]) break;
        state.raidOutcomes[areaId] = ev.payload.outcome;
        if (ev.payload.outcome === 'caught' && ev.payload.pokemonId) {
          const inParty = Object.values(state.pokemon).filter((q) => q.status === 'party').length;
          state.pokemon[ev.payload.pokemonId] = {
            id: ev.payload.pokemonId,
            species: ev.payload.species,
            nickname: ev.payload.nickname ?? ev.payload.species,
            level: ev.payload.level ?? 1,
            status: inParty < 6 ? 'party' : 'box',
            origin: { areaId, raid: true },
            ...(ev.payload.shiny ? { shiny: true } : {}),
            ...(ev.payload.moves?.length ? { moves: ev.payload.moves } : {}),
          };
        }
        break;
      }
      case 'raid_reset': {
        delete state.raidOutcomes[ev.payload.areaId];
        for (const [id, p] of Object.entries(state.pokemon)) {
          if (p.origin?.areaId === ev.payload.areaId && p.origin.raid) delete state.pokemon[id];
        }
        break;
      }
      case 'encounter_pool_update_handled': {
        // One-time answer to an area's encounter-table update: keep the
        // result, or undo it exactly like encounter_reset so it can be rerolled.
        const key = `${ev.payload.areaId}@${ev.payload.revisionId}`;
        if (state.poolUpdatesHandled.includes(key)) break;
        state.poolUpdatesHandled.push(key);
        if (ev.payload.reroll) resetArea(state, ev.payload.areaId);
        break;
      }
      case 'special_claimed': {
        // A gift/starter/fossil/static is claimed → creates a Pokémon tagged
        // with its specialId. A special counts as "claimed" iff a Pokémon with
        // that origin.specialId exists (derive from state, no separate field).
        // A special is claimed once: a duplicate claim (double-click / merged
        // devices) is ignored until special_reset removes the first.
        if (Object.values(state.pokemon).some((q) => q.origin?.specialId === ev.payload.specialId)) break;
        const inPartySp = Object.values(state.pokemon).filter((q) => q.status === 'party').length;
        state.pokemon[ev.payload.pokemonId] = {
          id: ev.payload.pokemonId,
          species: ev.payload.species,
          nickname: ev.payload.nickname ?? ev.payload.species,
          level: ev.payload.level ?? 5,
          status: inPartySp < 6 ? 'party' : 'box',
          origin: { specialId: ev.payload.specialId, ...(ev.payload.areaId ? { areaId: ev.payload.areaId } : {}) },
          ...(ev.payload.shiny ? { shiny: true } : {}),
          ...(ev.payload.moves?.length ? { moves: ev.payload.moves } : {}),
        };
        // A quest reward claimed as the area's encounter uses that area up.
        if (ev.payload.areaId && !state.encounterOutcomes[ev.payload.areaId]) {
          state.encounterOutcomes[ev.payload.areaId] = 'caught';
          state.encounterUsedAt[ev.payload.areaId] ??= ev.at;
        }
        break;
      }
      case 'special_reset': {
        // Undo a claimed special — remove the Pokémon it produced, and give
        // back the area encounter if that claim was what used it.
        for (const [id, p] of Object.entries(state.pokemon)) {
          if (p.origin?.specialId !== ev.payload.specialId) continue;
          delete state.pokemon[id];
          const areaId = p.origin.areaId;
          if (areaId && !Object.values(state.pokemon).some((q) => usesAreaEncounter(q, areaId))) {
            delete state.encounterOutcomes[areaId];
            delete state.encounterUsedAt[areaId];
          }
        }
        break;
      }
      case 'quest_completed': {
        if (!state.questsCompleted.includes(ev.payload.questId)) state.questsCompleted.push(ev.payload.questId);
        break;
      }
      case 'quest_reset': {
        state.questsCompleted = state.questsCompleted.filter((q) => q !== ev.payload.questId);
        break;
      }
      case 'level_up': {
        const p = state.pokemon[ev.payload.pokemonId];
        if (p) p.level = ev.payload.level;
        break;
      }
      case 'moved': {
        const p = state.pokemon[ev.payload.pokemonId];
        if (p && p.status !== 'dead') {
          // the party holds at most 6, like the games
          const partyFull = Object.values(state.pokemon).filter((q) => q.status === 'party').length >= 6;
          if (ev.payload.to === 'party' && p.status !== 'party' && partyFull) break;
          p.status = ev.payload.to;
        }
        break;
      }
      case 'pokemon_updated': {
        const p = state.pokemon[ev.payload.pokemonId];
        if (p) {
          if (ev.payload.nickname !== undefined) p.nickname = ev.payload.nickname;
          if (ev.payload.level !== undefined) p.level = ev.payload.level;
          // null clears an optional field; undefined leaves it untouched
          if (ev.payload.heldItem !== undefined) p.heldItem = ev.payload.heldItem ?? undefined;
          if (ev.payload.moves !== undefined) p.moves = ev.payload.moves;
          if (ev.payload.nature !== undefined) p.nature = ev.payload.nature ?? undefined;
          if (ev.payload.ability !== undefined) p.ability = ev.payload.ability ?? undefined;
          if (ev.payload.traits) {
            const traits = { ...p.traits };
            for (const [k, v] of Object.entries(ev.payload.traits)) {
              if (v === null) delete traits[k];
              else traits[k] = v;
            }
            p.traits = Object.keys(traits).length ? traits : undefined;
          }
        }
        break;
      }
      case 'pokemon_imported': {
        // Genlocke graduation (docs/GENLOCKE.md): a survivor from a previous
        // run joins this one. Free extra — consumes no encounter; its line
        // still blocks dupes because ownedLines reads state.pokemon. Joins
        // the party if there's room, else the box. `retiredSpecies` marks a
        // legacy successor standing in for a mon whose line doesn't exist in
        // this game (recorded for the campaign page, no fold behavior).
        const inParty = Object.values(state.pokemon).filter((q) => q.status === 'party').length;
        state.pokemon[ev.payload.pokemonId] = {
          id: ev.payload.pokemonId,
          species: ev.payload.species,
          nickname: ev.payload.nickname ?? ev.payload.species,
          level: ev.payload.level ?? 5,
          status: inParty < 6 ? 'party' : 'box',
          origin: { imported: true },
        };
        break;
      }
      case 'pokemon_evolved': {
        const p = state.pokemon[ev.payload.pokemonId];
        // A self-evolution is meaningless — ignore it entirely so a stray
        // event (the pre-#126 stale-pick bug emitted them) can't pollute the
        // un-evolve stack on replay. The NICKNAME never changes: evolving
        // updates what the Pokémon IS, not what the player calls it.
        if (p && ev.payload.toSpecies !== p.species) {
          // remember what we were, so un-evolve can restore the species
          p.preEvolutions = [...(p.preEvolutions ?? []), p.species];
          p.species = ev.payload.toSpecies;
          // evolving at the requirement level bumps the mon to it (UI sends
          // the max of current level and the evolution's minLevel)
          if (ev.payload.level != null) p.level = ev.payload.level;
        }
        break;
      }
      case 'pokemon_evolution_reverted': {
        // Un-evolve (misclick / wrong branch): pop the latest pre-evolution
        // species; no-op when there's nothing to revert. LEVEL and NICKNAME
        // both stay — this corrects the species pick, nothing else.
        const p = state.pokemon[ev.payload.pokemonId];
        const prev = p?.preEvolutions?.pop();
        if (p && prev) {
          p.species = prev;
          if (p.preEvolutions!.length === 0) delete p.preEvolutions;
        }
        break;
      }
      case 'pokemon_devolved': {
        // Step a caught mon DOWN to a pre-evolution it never evolved through in
        // this run (freedom to walk the line / fix a mis-logged catch). Sets the
        // species outright; LEVEL and NICKNAME stay. No preEvolutions entry —
        // there was no in-run evolution to undo, and a later Evolve records its
        // own. The app computes the pre-evolution target (species-data +
        // per-game overrides) and passes it in, so the fold stays pure.
        const p = state.pokemon[ev.payload.pokemonId];
        if (p && ev.payload.toSpecies !== p.species) p.species = ev.payload.toSpecies;
        break;
      }
      case 'faint': {
        const p = state.pokemon[ev.payload.pokemonId];
        const wasAlive = p != null && p.status !== 'dead';
        if (p) {
          p.status = 'dead';
          p.death = { at: ev.at, cause: ev.payload.cause, killer: ev.payload.killer, milestoneId: ev.payload.milestoneId };
        }
        // Wipe detection: no living pokemon left at all.
        const anyAlive = Object.values(state.pokemon).some((q) => q.status !== 'dead');
        // Only the faint that takes the last living mon down is a wipe — a
        // repeat faint of an already-dead mon must not log another one.
        if (wasAlive && !anyAlive) {
          state.wipes.push({ at: ev.at });
        }
        break;
      }
      case 'revive': {
        const p = state.pokemon[ev.payload.pokemonId];
        if (p && p.status === 'dead' && state.reviveTokens > 0) {
          p.status = 'box';
          delete p.death;
          state.reviveTokens -= 1;
        }
        break;
      }
      case 'milestone_cleared': {
        if (!state.milestonesCleared.includes(ev.payload.milestoneId)) {
          state.milestonesCleared.push(ev.payload.milestoneId);
          const m = ctx.dataset.milestones.find((x) => x.id === ev.payload.milestoneId);
          if (m?.grants?.reviveTokens) state.reviveTokens += m.grants.reviveTokens;
        }
        break;
      }
      case 'next_boss_set': {
        state.nextBossId = ev.payload.milestoneId;
        break;
      }
      case 'trainer_battled': {
        const key = `${ev.payload.areaId}#${ev.payload.trainerIndex}`;
        if (!state.trainersBattled.includes(key)) state.trainersBattled.push(key);
        break;
      }
      case 'trainer_reset': {
        const key = `${ev.payload.areaId}#${ev.payload.trainerIndex}`;
        state.trainersBattled = state.trainersBattled.filter((k) => k !== key);
        break;
      }
      case 'item_picked': {
        const key = `${ev.payload.areaId}#${ev.payload.itemIndex}`;
        if (!state.itemsPicked.includes(key)) state.itemsPicked.push(key);
        break;
      }
      case 'item_reset': {
        const key = `${ev.payload.areaId}#${ev.payload.itemIndex}`;
        state.itemsPicked = state.itemsPicked.filter((k) => k !== key);
        break;
      }
      case 'rule_changed': {
        state.ruleset.rules[ev.payload.ruleId] = structuredClone(ev.payload.after);
        state.ruleChanges.push({
          at: ev.at,
          ruleId: ev.payload.ruleId,
          before: ev.payload.before,
          after: ev.payload.after,
          note: ev.payload.note,
        });
        break;
      }
      case 'house_rules_changed': {
        // Mid-run house-rule edits are legal — the event records before AND
        // after for the audit trail, mirroring rule_changed's spirit.
        state.ruleset.houseRules = [...ev.payload.after];
        break;
      }
      case 'wipe_decision': {
        // 'continue' flags this run honestly; 'reset' ends it as 'wiped' —
        // the wipe stays in history and the player starts a fresh run.
        if (ev.payload.decision === 'continue') state.status = 'wiped-continuing';
        else state.status = 'wiped';
        break;
      }
      case 'run_ended': {
        state.status = ev.payload.result === 'victory' ? 'victory' : 'abandoned';
        break;
      }
      case 'note':
        break;
    }
  }

  return state;
}

/** Whether a Pokémon's origin consumed the area's first encounter. Shiny Clause
 * bonus catches and raid catches share the areaId but never use the encounter. */
function usesAreaEncounter(p: { origin?: { areaId?: string; shinyClause?: boolean; raid?: boolean } }, areaId: string): boolean {
  return p.origin?.areaId === areaId && !p.origin.shinyClause && !p.origin.raid;
}

function resetArea(state: RunState, areaId: string) {
  delete state.encounterOutcomes[areaId];
  delete state.encounterRolls[areaId];
  delete state.encounterUsedAt[areaId];
  for (const [id, p] of Object.entries(state.pokemon)) {
    // Keep Shiny Clause bonus catches — they didn't use the area's encounter,
    // so resetting that encounter shouldn't delete them.
    if (usesAreaEncounter(p, areaId)) delete state.pokemon[id];
  }
}
