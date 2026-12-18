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
  const [query, setQuery] = useState('');
  if (!info.enabled) return null;
  // Sword/Shield Max Raid dens: no star tier or fixed level (it depends on
  // the raid's stars), and a zone can have 150+ den species, so a search box
  const den = info.stars === 0;

  const editable = runId != null && onChange != null;
  const q = query.trim().toLowerCase();
  const shown = q ? info.candidates.filter((c) => c.species.includes(q)) : info.candidates;
  // only what's on screen can be the pick: a pick from another area, or one
  // the search hides, falls back to the first visible available species
  const available = shown.filter((c) => c.available).map((c) => c.species);
  const species = available.includes(picked) ? picked : (available[0] ?? '');
  const caughtHere = Object.values(state.pokemon).filter((p) => p.origin?.areaId === area.id && p.origin.raid);

  async function record(outcome: 'caught' | 'failed' | 'skipped') {
    if (!runId || !onChange) return;
    await appendEvent(runId, {
      type: 'raid_resolved',
      payload:
        outcome === 'caught'
          ? (() => {
              const lvl = level ? clampLevel(level) : den ? undefined : info.level;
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
        {den ? (
          'Max Raid den'
        ) : (
          <>
            Tera Raid <span className="raid-stars" aria-label={`${info.stars} star`}>{stars}</span>{' '}
            <span className="muted">· Lv {info.level}</span>
          </>
        )}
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
          {den ? (
            <p className="muted">
              One Max Raid catch for this area, on top of its encounter. Pick what you caught from one of its dens and
              enter its level.
            </p>
          ) : (
            <p className="muted">
              One raid catch for this area, on top of its encounter. Raids pop up anywhere, so pick what you actually
              raided — your highest unlocked tier ({info.stars}★) in this region.
            </p>
          )}
          {info.candidates.length > 30 && (
            <input
              type="search"
              className="raid-search"
              placeholder={`Search ${info.candidates.length} Pokémon`}
              aria-label="Search raid Pokémon"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {info.overCap != null && (
            <p className="raid-overcap" role="note">
              ⚠ {info.stars}★ raid Pokémon are Lv {info.level} — above your level cap of {info.overCap}. Allowed, but it can't
              battle until the cap catches up.
            </p>
          )}
          <div className="encounter-grid">
            {shown.map((c) => (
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
                  level={level || (den ? '' : String(info.level))}
                  onLevel={setLevel}
                  shiny={shiny}
                  onShiny={setShiny}
                  className="encounter-fields"
                />
              )}
              <div className="encounter-actions">
                <button
                  type="button"
                  disabled={!species || (den && !level)}
                  title={den && !level ? 'Enter the level it was caught at' : undefined}
                  onClick={() => record('caught')}
                >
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
