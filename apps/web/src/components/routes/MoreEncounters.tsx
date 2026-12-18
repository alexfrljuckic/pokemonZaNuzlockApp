import { unlockAreas, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { ConfirmAction } from '../ConfirmAction';
import { AreaEncounter } from './AreaEncounter';
import { CaughtHere } from './CaughtHere';
import { type Outcome } from './EncounterForm';

const badgeWord = (n: number) => `${n} badge${n === 1 ? '' : 's'}`;

/** Sword/Shield 'wild-area-unlocks': the zone's EXTRA encounters, one per
 * badge step that made enough new Pokémon catchable. Locked ones preview what
 * they will hold; open ones are a normal encounter (roll/catch/skip) on a
 * virtual area; resolved ones show the outcome and can be reset. */
export function MoreEncounters({
  zone,
  state,
  ctx,
  runId,
  onChange,
  onResolve,
  onReset,
}: {
  zone: Area;
  state: RunState;
  ctx: EngineContext;
  runId: string;
  onChange: () => Promise<void>;
  onResolve: (area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onReset: (area: Area) => void;
}) {
  const unlocks = unlockAreas(zone, state, ctx);
  if (unlocks.length === 0) return null;
  return (
    <section className="more-encounters" aria-label="More encounters here">
      <h4 className="more-encounters-title">More encounters here</h4>
      {unlocks.map((u) => {
        const species = [...new Set(u.area.encounters.map((e) => e.species))];
        if (u.outcome) {
          return (
            <div key={u.area.id} className="more-encounter more-encounter-done">
              <div className="more-encounter-head">
                <strong>{badgeWord(u.badges)} encounter</strong>
                <span className={`outcome-${u.outcome}`}>{u.outcome}</span>
              </div>
              <CaughtHere areaId={u.area.id} state={state} />
              <ConfirmAction
                label="Reset encounter"
                triggerClass="secondary route-reset-btn"
                prompt={`Reset the ${badgeWord(u.badges)} encounter? Removes any Pokémon caught with it.`}
                ariaLabel={`Reset ${badgeWord(u.badges)} encounter`}
                onConfirm={() => onReset(u.area)}
              />
            </div>
          );
        }
        if (!u.open) {
          return (
            <details key={u.area.id} className="more-encounter more-encounter-locked">
              <summary>
                <span className="more-encounter-lock" aria-hidden="true">🔒</span> Encounter at {badgeWord(u.badges)} ·{' '}
                {species.length} new Pokémon{' '}
                <span className="muted">(opens after your {ordinal(u.badges)} badge)</span>
              </summary>
              <ul className="more-encounter-preview">
                {u.area.encounters
                  .filter((e, i, all) => all.findIndex((x) => x.species === e.species) === i)
                  .map((e) => (
                    <li key={e.species}>
                      {e.species}
                      {e.levelMin != null && <span className="muted"> Lv {e.levelMin}{e.levelMax != null && e.levelMax !== e.levelMin ? `–${e.levelMax}` : ''}</span>}
                    </li>
                  ))}
              </ul>
            </details>
          );
        }
        return (
          <div key={u.area.id} className="more-encounter more-encounter-open">
            <div className="more-encounter-head">
              <strong>Encounter unlocked at {badgeWord(u.badges)}</strong>
              <span className="muted">{species.length} new Pokémon</span>
            </div>
            <AreaEncounter
              area={u.area}
              state={state}
              ctx={ctx}
              runId={runId}
              onChange={onChange}
              onResolve={(sp, out, nick, lvl, sh) => onResolve(u.area, sp, out, nick, lvl, sh)}
              onSkip={() => onResolve(u.area, '', 'skipped')}
            />
          </div>
        );
      })}
    </section>
  );
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]}`;
