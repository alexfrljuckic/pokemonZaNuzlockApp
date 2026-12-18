import { useState } from 'react';
import { classifyEncounterPool, encounterRollInfo, rollEncounterSpecies, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { SpriteImg } from '../SpriteImg';
import { AllFilteredOut, hasDocumentedEncounters } from './AllFilteredOut';
import { EncounterForm, dupesScope, weatherLabel, type Outcome } from './EncounterForm';

/** The unresolved-area encounter body, shared by the map panel (RoutesTab)
 * and the area list. Open-world games (PLA, Z-A) with the Random Encounter
 * Roll rule on get a roll step first: the app picks the one species you may
 * catch here, and only that species stays selectable in the form. */
export function AreaEncounter({
  area,
  state,
  ctx,
  runId,
  onChange,
  onResolve,
  onSkip,
}: {
  area: Area;
  state: RunState;
  ctx: EngineContext;
  /** owner run id; omit for read-only views (no roll button) */
  runId?: string;
  onChange?: () => Promise<void>;
  onResolve: (species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onSkip: () => void;
}) {
  const pool = classifyEncounterPool(state, area, ctx);
  // weather the player declares before rolling (null = any weather)
  const [weather, setWeather] = useState<string | null>(null);
  const roll = encounterRollInfo(state, area, ctx, { weather });
  const canRoll = runId != null && onChange != null;
  // After a roll only one species is catchable, so the list collapses to it by
  // default; "show all" is remembered per roll target, so a reroll collapses again.
  const [expandedFor, setExpandedFor] = useState<string | null>(null);

  async function doRoll(reroll: boolean) {
    if (!runId || !onChange) return;
    const species = rollEncounterSpecies(roll.candidates, reroll ? roll.target : null);
    if (!species) return;
    await appendEvent(runId, {
      type: 'encounter_rolled',
      payload: { areaId: area.id, species, ...(reroll ? { reroll: true } : {}), ...(!reroll && roll.weather ? { weather: roll.weather } : {}) },
    });
    await onChange();
  }

  if (pool.length === 0) {
    return hasDocumentedEncounters(area, state.version) ? (
      // Base pool empty but the area documents encounters (all locked to the
      // other version / alpha-only) — nothing to show; skip.
      <AllFilteredOut onSkip={onSkip} />
    ) : (
      <p className="muted">No wild encounters documented here.</p>
    );
  }

  const needsRoll = roll.enabled && !roll.target && roll.candidates.length > 0;
  // everything here is above the badge catch limit: nothing to roll yet, and
  // the list stays read-only (not a free pick) until the next gym
  const allAboveLimit = roll.enabled && !roll.target && roll.candidates.length === 0 && roll.aboveLimit > 0;
  const collapsible = roll.enabled && roll.target != null;
  const expanded = collapsible && expandedFor === roll.target;
  const otherSpecies = collapsible ? new Set(pool.map((e) => e.slot.species).filter((s) => s !== roll.target)).size : 0;
  // After a roll the form holds just the rolled species, so its catch details
  // and buttons sit right under its card; "show all" lists the others below
  // the toggle, read-only.
  const shownPool = collapsible ? pool.filter((e) => e.slot.species === roll.target) : pool;
  const otherPool = collapsible ? pool.filter((e) => e.slot.species !== roll.target) : [];

  return (
    <>
      {roll.enabled && roll.candidates.length > 0 && (
        <div className={`encounter-roll${roll.target ? ' rolled' : ''}`}>
          {roll.target ? (
            <>
              <div className="encounter-roll-target">
                <SpriteImg species={roll.target} size={56} />
                <div>
                  <span className="muted encounter-roll-label">Your roll</span>
                  <strong className="encounter-roll-species">{roll.target}</strong>
                  <span className="muted">
                    The only Pokémon you may catch here.
                    {roll.weather && <> Rolled in {weatherLabel(roll.weather)}.</>}
                  </span>
                </div>
              </div>
              {canRoll &&
                (roll.rerollsLeft > 0 && roll.candidates.length > 1 ? (
                  <button type="button" className="secondary" onClick={() => doRoll(true)}>
                    ↺ Reroll ({roll.rerollsLeft} left)
                  </button>
                ) : (
                  <span className="muted encounter-roll-note">No rerolls left</span>
                ))}
            </>
          ) : (
            <>
              <p className="encounter-roll-intro">
                Open world: roll which Pokémon is your encounter here.{' '}
                <span className="muted">
                  {roll.candidates.length} possible · {roll.rerollsLeft} reroll{roll.rerollsLeft === 1 ? '' : 's'}
                </span>
              </p>
              {roll.weathers.length > 0 && canRoll && (
                <div className="roll-weather" role="radiogroup" aria-label="Weather here right now">
                  <span className="roll-weather-label muted">Weather now</span>
                  {[null, ...roll.weathers].map((w) => (
                    <button
                      key={w ?? 'any'}
                      type="button"
                      role="radio"
                      aria-checked={roll.weather === w}
                      className={`roll-weather-chip${roll.weather === w ? ' active' : ''}`}
                      onClick={() => setWeather(w)}
                    >
                      {w ? weatherLabel(w) : 'Any'}
                    </button>
                  ))}
                  {roll.weather && roll.outOfWeather > 0 && (
                    <span className="muted roll-weather-note">
                      {roll.outOfWeather} not out in {weatherLabel(roll.weather)}
                    </span>
                  )}
                </div>
              )}
              {roll.aboveLimit > 0 && roll.catchLimit != null && (
                <p className="muted encounter-roll-limit">
                  {roll.aboveLimit} more here {roll.aboveLimit === 1 ? 'is' : 'are'} above your badge catch limit (Lv{' '}
                  {roll.catchLimit}) and won't be rolled. Roll this area later if you'd rather wait for them.
                </p>
              )}
              {canRoll ? (
                <div className="encounter-roll-actions">
                  <button type="button" onClick={() => doRoll(false)}>
                    🎲 Roll my encounter
                  </button>
                  <button type="button" className="secondary" onClick={onSkip}>
                    Skip area
                  </button>
                </div>
              ) : (
                <p className="muted">Not rolled yet.</p>
              )}
            </>
          )}
        </div>
      )}
      {/* Before the roll, show the candidates read-only so the player can see
          what lives here; after the roll, the same form becomes interactive
          (only the rolled species is selectable). */}
      {/* Keyed on the roll: the form picks its default species when it mounts,
          so a roll/reroll must remount it or it keeps the pre-roll default
          (first species in the area) and records the wrong Pokémon. */}
      {allAboveLimit && (
        <div className="encounter-roll">
          <p className="encounter-roll-intro">
            Everything here is above your badge catch limit (Lv {roll.catchLimit}). Come back after your next gym.
          </p>
          {canRoll && (
            <div className="encounter-roll-actions">
              <button type="button" className="secondary" onClick={onSkip}>
                Skip area
              </button>
            </div>
          )}
        </div>
      )}
      <EncounterForm
        key={`${needsRoll || allAboveLimit ? 'preview' : 'form'}:${roll.target ?? ''}`}
        pool={shownPool}
        scope={dupesScope(state)}
        gameId={ctx.dataset.gameId}
        onResolve={onResolve}
        onSkip={onSkip}
        preview={needsRoll || allAboveLimit}
      />
      {collapsible && otherSpecies > 0 && (
        <button
          type="button"
          className="secondary encounter-roll-toggle"
          aria-expanded={expanded}
          onClick={() => setExpandedFor(expanded ? null : roll.target)}
        >
          {expanded ? 'Hide the other Pokémon here' : `Show all ${otherSpecies + 1} Pokémon here`}
        </button>
      )}
      {expanded && otherPool.length > 0 && (
        <EncounterForm
          key={`others:${roll.target ?? ''}`}
          pool={otherPool}
          scope={dupesScope(state)}
          gameId={ctx.dataset.gameId}
          onResolve={onResolve}
          onSkip={onSkip}
          preview
          hint="Other Pokémon here:"
        />
      )}
    </>
  );
}
