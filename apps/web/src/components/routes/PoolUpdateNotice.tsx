import { pendingPoolUpdates, poolUpdateOffer, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { ConfirmAction } from '../ConfirmAction';
import { SpriteImg } from '../SpriteImg';

/** One-time notice on an area whose encounter table changed after this run
 * already used it. The player either rerolls against the new pool (undoes the
 * area's encounter, removing any Pokémon from it) or keeps their result.
 * Owner views of active runs only; renders nothing otherwise. */
export function PoolUpdateNotice({
  area,
  state,
  runId,
  onChange,
}: {
  area: Area;
  state: RunState;
  runId?: string;
  onChange?: () => Promise<void>;
}) {
  const rev = poolUpdateOffer(state, area);
  if (!rev || !runId || !onChange) return null;

  const outcome = state.encounterOutcomes[area.id];
  const caught = Object.values(state.pokemon).filter((p) => p.origin?.areaId === area.id && !p.origin.shinyClause);

  async function answer(reroll: boolean) {
    await appendEvent(runId!, {
      type: 'encounter_pool_update_handled',
      payload: { areaId: area.id, revisionId: rev!.id, reroll },
    });
    await onChange!();
  }

  return (
    <div className="pool-update-notice" role="status">
      <p className="pool-update-title">
        <strong>🆕 Encounter table updated</strong>{' '}
        <span className="muted">
          {rev.added.length} Pokémon added here since you {outcome ? 'did this area' : 'rolled here'}.
        </span>
      </p>
      <div className="pool-update-added">
        {rev.added.map((s) => (
          <span key={s} className="pool-update-mon" title={s}>
            <SpriteImg species={s} size={40} />
            <span className="muted">{s}</span>
          </span>
        ))}
      </div>
      {rev.note && <p className="muted pool-update-note">{rev.note}</p>}
      <div className="pool-update-actions">
        {caught.length > 0 ? (
          <ConfirmAction
            label="↺ Reroll with new pool"
            triggerClass=""
            prompt={`Reroll ${area.name}? This removes ${caught.map((p) => p.nickname).join(', ')} from your run.`}
            confirmLabel="Remove & reroll"
            ariaLabel={`Reroll ${area.name} with the updated pool`}
            onConfirm={() => answer(true)}
          />
        ) : (
          <button type="button" onClick={() => answer(true)}>
            ↺ Reroll with new pool
          </button>
        )}
        <button type="button" className="secondary" onClick={() => answer(false)}>
          Keep my {outcome === 'caught' ? 'catch' : 'result'}
        </button>
      </div>
      <p className="muted pool-update-once">One-time offer — either choice clears this notice.</p>
    </div>
  );
}

/** Run-level summary above the map: which already-used areas got new
 * Pokémon, each a shortcut that opens the area. */
export function PoolUpdatesBanner({
  state,
  ctx,
  runId,
  onOpenArea,
}: {
  state: RunState;
  ctx: EngineContext;
  runId?: string;
  onOpenArea: (areaId: string) => void;
}) {
  if (!runId) return null;
  const pending = pendingPoolUpdates(state, ctx);
  if (pending.length === 0) return null;
  return (
    <div className="pool-updates-banner" role="status">
      <p>
        <strong>🆕 Encounter tables updated.</strong>{' '}
        {pending.length} area{pending.length === 1 ? '' : 's'} you already used now {pending.length === 1 ? 'has' : 'have'} more Pokémon. Open
        one to reroll it once with the new pool, or keep your result.
      </p>
      <div className="pool-updates-chips">
        {pending.map(({ area }) => (
          <button key={area.id} type="button" className="zone-chip" onClick={() => onOpenArea(area.id)}>
            {area.name}
          </button>
        ))}
      </div>
    </div>
  );
}
