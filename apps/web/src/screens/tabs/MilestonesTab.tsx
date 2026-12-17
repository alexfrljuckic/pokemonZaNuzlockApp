import { useState } from 'react';
import {
  chosenStarter,
  difficultyForPreset,
  milestoneRoster,
  milestonesFor,
  nextBoss,
  validateTeam,
  type EngineContext,
  type RunState,
} from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { openBossOrderFor } from '../../games';
import { MilestoneCard } from '../../components/MilestoneCard';
import { OpponentFilter, type OpponentView } from '../../components/OpponentFilter';

export function MilestonesTab({
  runId,
  state,
  ctx,
  onChange,
}: {
  /** owner run id; omit (with onChange) for the read-only spectator view */
  runId?: string;
  state: RunState;
  ctx: EngineContext;
  onChange?: () => Promise<void>;
}) {
  // read-only (spectator): no clear/next-pick buttons, no Declare Victory.
  const editable = runId != null && onChange != null;
  const boss = nextBoss(state, ctx);
  const [view, setView] = useState<OpponentView>('todo');
  const violations = validateTeam(state, ctx);
  const starter = chosenStarter(state);
  // Radical Red: pick the boss roster for the run's difficulty tier (Normal /
  // Hardcore). null for every mainline game → milestoneRoster is unchanged.
  const difficulty = difficultyForPreset(state.ruleset.presetId);
  // linear games (BDSP/LGPE/…) clear bosses in dataset order — no need to pick
  // a next target; the picker shows only for open-order games (SV).
  const openBoss = openBossOrderFor(ctx.dataset.gameId);
  const milestones = milestonesFor(ctx.dataset, state.version, state.ruleset).sort((a, b) => a.order - b.order);
  const isCleared = (id: string) => state.milestonesCleared.includes(id);
  const clearedCount = milestones.filter((m) => isCleared(m.id)).length;
  const allCleared = milestones.length > 0 && clearedCount === milestones.length;
  const todo = milestones.filter((m) => !isCleared(m.id));
  // "Up next": the boss that sets the level cap, plus (linear games) any
  // unbeaten fight that comes before it, such as a rival on the way. Open-order
  // games show just the picked/next boss. Falls back to the first unbeaten
  // fight once every cap boss is down.
  const upNext = !boss
    ? todo.slice(0, 1)
    : openBoss
      ? [boss]
      : todo.filter((m) => m.order <= boss.order);
  const upNextIds = new Set(upNext.map((m) => m.id));
  const shown =
    view === 'todo' ? todo.filter((m) => !upNextIds.has(m.id)) : view === 'done' ? milestones.filter((m) => isCleared(m.id)) : milestones;

  async function clear(id: string) {
    if (!runId || !onChange) return;
    await appendEvent(runId, { type: 'milestone_cleared', payload: { milestoneId: id } });
    await onChange();
  }

  // Open-order games (SV): pick which boss you're doing next — the level cap
  // keys off it. Picking the boss that's already next reverts to dataset order.
  async function setNext(id: string) {
    if (!runId || !onChange) return;
    await appendEvent(runId, {
      type: 'next_boss_set',
      payload: { milestoneId: state.nextBossId === id ? null : id },
    });
    await onChange();
  }

  async function declareVictory() {
    if (!runId || !onChange) return;
    await appendEvent(runId, { type: 'run_ended', payload: { result: 'victory' } });
    await onChange();
  }

  const card = (m: (typeof milestones)[number], open: boolean) => (
    <MilestoneCard
      key={m.id}
      milestone={m}
      roster={milestoneRoster(m, starter, difficulty) ?? []}
      gameId={ctx.dataset.gameId}
      cleared={isCleared(m.id)}
      isNext={boss?.id === m.id}
      isPinnedNext={state.nextBossId === m.id}
      initiallyExpanded={open}
      onClear={editable ? () => clear(m.id) : undefined}
      onSetNext={
        editable && openBoss && m.aceLevel !== null && m.countsForLevelCap !== false ? () => setNext(m.id) : undefined
      }
    />
  );

  return (
    <section>
      <h2>
        Boss Fights ({clearedCount}/{milestones.length} defeated)
      </h2>
      {state.reviveTokens > 0 && <p className="muted">Revive tokens: {state.reviveTokens}</p>}

      {violations.length > 0 && (
        <div className="violations">
          {violations.map((v, i) => (
            <div key={i} className="violation">
              {v.message}
            </div>
          ))}
        </div>
      )}

      <OpponentFilter view={view} onView={setView} todo={todo.length} done={clearedCount} />

      {view === 'todo' && upNext.length > 0 && (
        <>
          <h3 className="opponent-section-title">Up next</h3>
          <div className="milestone-card-grid">{upNext.map((m) => card(m, true))}</div>
        </>
      )}
      {view === 'todo' && todo.length === 0 && milestones.length > 0 && (
        <p className="muted">Every boss is defeated.</p>
      )}
      {shown.length > 0 && (
        <>
          {view === 'todo' && upNext.length > 0 && <h3 className="opponent-section-title">Later</h3>}
          <div className="milestone-card-grid">{shown.map((m) => card(m, false))}</div>
        </>
      )}
      {view === 'done' && shown.length === 0 && <p className="muted">No bosses defeated yet.</p>}

      {editable && allCleared && state.status === 'active' && (
        <button onClick={declareVictory}>Declare Victory</button>
      )}
    </section>
  );
}
