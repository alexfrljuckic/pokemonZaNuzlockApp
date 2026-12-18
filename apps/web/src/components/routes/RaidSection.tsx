import { useState } from 'react';
import { raidInfo, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { startingMoves } from '../../lib/levelUp';
import { typesFor } from '../../lib/speciesData';
import { CatchFields, clampLevel } from '../CatchFields';
import { ConfirmAction } from '../ConfirmAction';
import { SpriteImg } from '../SpriteImg';
import { TypeBadges } from '../TypeBadge';

const OUTCOME_TEXT = { caught: 'caught', failed: 'lost the raid', skipped: 'skipped' } as const;

/** An area's one Tera Raid catch ('raid-encounters' rule, Scarlet/Violet).
 * Separate from the area's encounter — neither uses up the other. Raids appear
 * at random anywhere in the region, so this is a PICK (what you actually
 * raided), not a roll, from the region's pool at the highest star tier you've
 * unlocked. A tier whose catch level is above the level cap is allowed but
 * flagged. Renders nothing while the rule is off or the game has no raids. */
export function RaidSection({
  area,
  state,
  ctx,
  runId,
  onChange,
}: {
  area: Area;
  state: RunState;
  ctx: EngineContext;
  /** owner run id; omit (with onChange) for read-only views */
  runId?: string;
  onChange?: () => Promise<void>;
}) {
  const info = raidInfo(state, area, ctx);
  const [picked, setPicked] = useState('');
  const [nickname, setNickname] = useState('');
  const [level, setLevel] = useState('');
  const [shiny, setShiny] = useState(false);
  if (!info.enabled) return null;

  const editable = runId != null && onChange != null;
  const available = info.candidates.filter((c) => c.available).map((c) => c.species);
  // the panel stays mounted across areas: a pick from another area falls back
  const species = available.includes(picked) ? picked : (available[0] ?? '');
  const caughtHere = Object.values(state.pokemon).filter((p) => p.origin?.areaId === area.id && p.origin.raid);

  async function record(outcome: 'caught' | 'failed' | 'skipped') {
    if (!runId || !onChange) return;
    await appendEvent(runId, {
      type: 'raid_resolved',
      payload:
        outcome === 'caught'
          ? (() => {
              const lvl = level ? clampLevel(level) : info.level;
              return { areaId: area.id, species, outcome, pokemonId: crypto.randomUUID(), nickname: nickname || species, level: lvl, ...(shiny ? { shiny: true } : {}), ...startingMoves(species, lvl, ctx.dataset.gameId) };
            })()
          : { areaId: area.id, species: '', outcome },
    });
    setNickname('');
    setLevel('');
    setShiny(false);
    await onChange();
  }

  async function reset() {
    if (!runId || !onChange) return;
    await appendEvent(runId, { type: 'raid_reset', payload: { areaId: area.id } });
    await onChange();
  }

  const stars = '★'.repeat(info.stars);
  return (
    <div className="raid-section">
      <h3 className="route-offmap-title">
        Tera Raid <span className="raid-stars" aria-label={`${info.stars} star`}>{stars}</span>{' '}
        <span className="muted">· Lv {info.level}</span>
      </h3>

      {info.outcome ? (
        <div className="raid-result">
          <p>
            Raid here: <strong>{OUTCOME_TEXT[info.outcome]}</strong>
            {caughtHere.length > 0 && <> — {caughtHere.map((p) => p.nickname).join(', ')}</>}
          </p>
          {editable && (
            <ConfirmAction
              label="Reset raid"
              prompt={`Reset the raid in ${area.name}? Removes the Pokémon you caught from it.`}
              ariaLabel={`Reset the raid in ${area.name}`}
              onConfirm={reset}
            />
          )}
        </div>
      ) : (
        <>
          <p className="muted">
            One raid catch for this area, on top of its encounter. Raids pop up anywhere, so pick what you actually raided —
            your highest unlocked tier ({info.stars}★) in this region.
          </p>
          {info.overCap != null && (
            <p className="raid-overcap" role="note">
              ⚠ {info.stars}★ raid Pokémon are Lv {info.level} — above your level cap of {info.overCap}. Allowed, but it can't
              battle until the cap catches up.
            </p>
          )}
          <div className="encounter-grid">
            {info.candidates.map((c) => (
              <button
                key={c.species}
                type="button"
                disabled={!c.available || !editable}
                aria-pressed={c.species === species}
                className={`encounter-slot${c.species === species ? ' selected' : ''}${c.available ? '' : ' encounter-slot-unavailable'}`}
                title={c.available ? c.species : `${c.species} — already have this line (dupes clause)`}
                onClick={() => setPicked(c.species)}
              >
                <SpriteImg species={c.species} size={72} shiny={shiny && c.species === species} />
                <span className="encounter-slot-name">{c.species}</span>
                <TypeBadges types={typesFor(c.species, ctx.dataset.gameId)} />
              </button>
            ))}
          </div>
          {editable && (
            <>
              {species && (
                <CatchFields
                  species={species}
                  nickname={nickname}
                  onNickname={setNickname}
                  level={level || String(info.level)}
                  onLevel={setLevel}
                  shiny={shiny}
                  onShiny={setShiny}
                  className="encounter-fields"
                />
              )}
              <div className="encounter-actions">
                <button type="button" disabled={!species} onClick={() => record('caught')}>
                  ★ Caught from raid
                </button>
                <button type="button" className="secondary" onClick={() => record('failed')}>
                  Lost the raid
                </button>
                <button type="button" className="secondary" onClick={() => record('skipped')}>
                  Skip raid
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
