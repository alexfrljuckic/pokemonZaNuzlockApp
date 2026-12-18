import { classifyEncounterPool, frontierAreas, poolUpdateOffer, unlockAreas, usesDenRaids, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { ConfirmAction } from '../ConfirmAction';
import { AreaEncounter } from './AreaEncounter';
import { RaidSection } from './RaidSection';
import { areaProgress, RAID_GLYPH } from '../../lib/areaProgress';
import { ShinyClauseCatch } from './ShinyClauseCatch';
import { CaughtHere } from './CaughtHere';
import { type Outcome } from './EncounterForm';
import { ItemsHere } from './ItemsHere';
import { SpecialsHere } from './SpecialsHere';
import { TrainersHere } from './TrainersHere';
import { QuestsHere } from './QuestsHere';
import { PoolUpdateNotice } from './PoolUpdateNotice';
import { MoreEncounters } from './MoreEncounters';

/** Flat expandable list of areas — the fallback for games without a map, and
 * the supplemental view for map-less areas (e.g. Grand Underground). */
export function AreaList({
  areas,
  state,
  ctx,
  runId,
  openAreaId,
  setOpenAreaId,
  onResolve,
  onReset,
  onResolveUnlock,
  onResetUnlock,
  onShinyCatch,
  onChange,
}: {
  areas: Area[];
  state: RunState;
  ctx: EngineContext;
  runId: string;
  openAreaId: string | null;
  setOpenAreaId: (id: string | null) => void;
  onResolve: (area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onReset: (area: Area) => void;
  /** Wild Area unlock encounters (virtual areas); default to onResolve/onReset */
  onResolveUnlock?: (area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onResetUnlock?: (area: Area) => void;
  /** Shiny Clause bonus catch (doesn't use the area's encounter) */
  onShinyCatch: (area: Area, species: string, nickname: string, level: number) => void;
  onChange: () => Promise<void>;
}) {
  // "Up next" window scoped to the areas THIS list renders (the off-map subset),
  // matching how the map scopes its frontier to its own nodes — so a big block
  // of off-map areas (Grand Underground) can't steal the highlight from either.
  const frontier = frontierAreas(areas, state, ctx.dataset.milestones);
  return (
    <>
      {areas.map((area) => {
        const outcome = state.encounterOutcomes[area.id];
        // Classified base pool: available species + dupes-dimmed ones (shown,
        // not hidden). `available` is what the "N available" count reflects.
        const pool = !outcome ? classifyEncounterPool(state, area, ctx) : [];
        const availableCount = pool.filter((e) => e.available).length;

        return (
          <div key={area.id} className={`area-row${frontier.has(area.id) ? ' area-row-frontier' : ''}`}>
            <button
              type="button"
              className="area-row-header"
              aria-expanded={openAreaId === area.id}
              onClick={() => setOpenAreaId(openAreaId === area.id ? null : area.id)}
            >
              <span>{area.name}</span>
              {poolUpdateOffer(state, area) && runId && <span className="pool-update-tag">🆕 updated</span>}
              {outcome && <span className={`outcome-${outcome}`}>{outcome}</span>}
              {!outcome && state.encounterRolls?.[area.id] && state.ruleset.rules['random-encounter-roll']?.enabled ? (
                <span className="muted">🎲 {state.encounterRolls[area.id].species}</span>
              ) : (
                !outcome && <span className="muted">{availableCount} available</span>
              )}
              {(() => {
                const raid = areaProgress(area, state, usesDenRaids(ctx.dataset.areas)).raid;
                return raid ? (
                  <span className={`raid-chip raid-chip-${raid}`} title={raid === 'pending' ? 'Raid catch still to do' : `Raid: ${raid}`}>
                    {RAID_GLYPH[raid]} raid
                  </span>
                ) : null;
              })()}
              {(() => {
                const n = unlockAreas(area, state, ctx).filter((u) => u.open && !u.outcome).length;
                return n > 0 ? <span className="raid-chip raid-chip-pending" title="An extra encounter is open here">＋{n} more</span> : null;
              })()}
            </button>
            {openAreaId === area.id && <PoolUpdateNotice area={area} state={state} runId={runId} onChange={onChange} />}
            {openAreaId === area.id && (
              <MoreEncounters
                zone={area}
                state={state}
                ctx={ctx}
                runId={runId}
                onChange={onChange}
                onResolve={onResolveUnlock ?? onResolve}
                onReset={onResetUnlock ?? onReset}
                mainOutcome={outcome ?? undefined}
              >
                {outcome ? (
                <div className="route-resolved-body">
                  <p>
                    Resolved — <span className={`outcome-${outcome}`}>{outcome}</span>.
                  </p>
                  <CaughtHere areaId={area.id} state={state} />
                  <p className="muted">Resetting clears the outcome and removes any Pokémon caught here.</p>
                  <ConfirmAction
                    label="Reset route"
                    triggerClass="secondary route-reset-btn"
                    prompt={`Reset ${area.name}? Removes any Pokémon caught here.`}
                    ariaLabel={`Reset ${area.name}`}
                    onConfirm={() => onReset(area)}
                  />
                </div>
              ) : (
                <AreaEncounter
                  area={area}
                  state={state}
                  ctx={ctx}
                  runId={runId}
                  onChange={onChange}
                  onResolve={(sp, out, nick, lvl, sh) => onResolve(area, sp, out, nick, lvl, sh)}
                  onSkip={() => onResolve(area, '', 'skipped')}
                />
              )}
              </MoreEncounters>
            )}
            {openAreaId === area.id && (
              <>
                <RaidSection area={area} state={state} ctx={ctx} runId={runId} onChange={onChange} />
                <ShinyClauseCatch
                  area={area}
                  state={state}
                  ctx={ctx}
                  runId={runId}
                  onCatch={(sp, nick, lvl) => onShinyCatch(area, sp, nick, lvl)}
                />
                <SpecialsHere areaId={area.id} runId={runId} state={state} ctx={ctx} onChange={onChange} />
                <TrainersHere area={area} version={state.version} gameId={ctx.dataset.gameId} state={state} runId={runId} onChange={onChange} />
                <QuestsHere area={area} state={state} ctx={ctx} />
                <ItemsHere area={area} version={state.version} state={state} runId={runId} onChange={onChange} />
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
