import { useState } from 'react';
import type { Area, EngineContext, RunState } from '@nuzlocke/engine';
import { typesFor } from '../../lib/speciesData';
import { CatchFields, clampLevel } from '../CatchFields';
import { SpriteImg } from '../SpriteImg';
import { TypeBadges } from '../TypeBadge';

/** Shiny Clause bonus-catch panel. A shiny may always be kept, even when the
 * normal encounter is locked (area already resolved, or the species is a
 * dupe) — so the ordinary picker gives no way to add it. This offers an
 * explicit "I caught a shiny here" path over ALL of the area's species, and
 * the catch it records does NOT use up the area's first encounter.
 *
 * Shown only in the owner view and only while the Shiny Clause rule is on. */
export function ShinyClauseCatch({
  area,
  state,
  ctx,
  runId,
  onCatch,
}: {
  area: Area;
  state: RunState;
  ctx: EngineContext;
  /** owner run id; omit for the read-only spectator view (panel hidden) */
  runId?: string;
  onCatch: (species: string, nickname: string, level: number) => void;
}) {
  const species = [
    ...new Set(
      area.encounters
        .filter((e) => !e.conditions?.version || e.conditions.version.includes(state.version))
        .map((e) => e.species),
    ),
  ];
  const [open, setOpen] = useState(false);
  const [sp, setSp] = useState(species[0] ?? '');
  const [nickname, setNickname] = useState('');
  const [level, setLevel] = useState('5');

  // Owner-only, and only when the rule is on and there's something to catch.
  if (!runId || !state.ruleset.rules['shiny-clause']?.enabled || species.length === 0) return null;

  return (
    <div className="shiny-clause-catch">
      <button
        type="button"
        className="shiny-clause-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        ✦ Shiny Clause — add a shiny caught here
      </button>
      {open && (
        <div className="shiny-clause-body">
          <p className="muted">
            A shiny is always keepable. Pick what you caught — this won't use up the area's encounter.
          </p>
          <div className="encounter-grid">
            {species.map((s) => (
              <button
                key={s}
                type="button"
                className={`encounter-slot${s === sp ? ' selected' : ''}`}
                aria-pressed={s === sp}
                onClick={() => setSp(s)}
              >
                <SpriteImg species={s} size={72} shiny />
                <span className="encounter-slot-name">{s}</span>
                <TypeBadges types={typesFor(s, ctx.dataset.gameId)} />
              </button>
            ))}
          </div>
          <CatchFields
            species={sp}
            nickname={nickname}
            onNickname={setNickname}
            level={level}
            onLevel={setLevel}
            shiny
            onShiny={() => {}}
            className="encounter-fields"
          />
          <div className="encounter-actions">
            <button
              onClick={() => {
                onCatch(sp, nickname || sp, clampLevel(level));
                setOpen(false);
                setNickname('');
                setLevel('5');
              }}
            >
              ✦ Add shiny
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
