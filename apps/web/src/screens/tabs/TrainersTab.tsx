import { useEffect, useState } from 'react';
import { areasFor } from '@nuzlocke/engine';
import type { Area, AreaTrainer, EngineContext, MilestoneRosterMember, Ruleset, RunState } from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { trainerKey } from '../../lib/openTrainer';
import { isPokemonFightClass, trainerSpriteKeyFor } from '../../lib/sprites';
import { MilestoneCard } from '../../components/MilestoneCard';
import { OpponentFilter, type OpponentView } from '../../components/OpponentFilter';

/** Whether a trainer exists in the active version (most are unconditional). */
const appliesTo = (t: AreaTrainer, version: string) => !t.conditions?.version || t.conditions.version.includes(version);

/** Ace (highest) level of a trainer's team — the ordering key. */
export const aceLevel = (t: AreaTrainer) => (t.team.length ? Math.max(...t.team.map((p) => p.level)) : 0);

export type TrainerListEntry = { area: Area; t: AreaTrainer; index: number; ace: number };

/** Every documented trainer battle for this game as one list, ordered by each
 * trainer's highest-level Pokémon (roughly when you meet them), not by area.
 * Ties keep dataset order (area, then trainer). Each card names its area. Same
 * card format as Boss Fights. Area trainers never gate the level cap; marking
 * one defeated writes the same trainer_battled / trainer_reset events the
 * Routes rows do. Pass the run's ruleset so DLC-region trainers respect the
 * 'dlc-content' toggle (a base-game run never lists them). */
export function trainerList(ctx: EngineContext, version: string, ruleset?: Ruleset): TrainerListEntry[] {
  return areasFor(ctx.dataset, ruleset)
    .flatMap((area, areaOrder) =>
      (area.trainers ?? [])
        .map((t, index) => ({ area, t, index, ace: aceLevel(t), areaOrder }))
        .filter(({ t }) => appliesTo(t, version)),
    )
    .sort((a, b) => a.ace - b.ace || a.areaOrder - b.areaOrder || a.index - b.index)
    .map(({ areaOrder: _o, ...e }) => e);
}

export function TrainersTab({
  runId,
  state,
  ctx,
  onChange,
  focusKey,
}: {
  /** owner run id; omit (with onChange) for the read-only spectator view */
  runId?: string;
  state: RunState;
  ctx: EngineContext;
  onChange?: () => Promise<void>;
  /** `${areaId}#${index}` of a trainer to scroll to and open (from Routes) */
  focusKey?: string | null;
}) {
  const editable = runId != null && onChange != null;
  const list = trainerList(ctx, state.version, state.ruleset);
  const total = list.length;
  const battled = (key: string) => state.trainersBattled.includes(key);
  const battledCount = list.filter(({ area, index }) => battled(trainerKey(area.id, index))).length;
  // A deep link from Routes may point at a defeated trainer, so it opens on "All".
  const [view, setView] = useState<OpponentView>(focusKey ? 'all' : 'todo');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!focusKey) return;
    setView('all');
    setQuery('');
    // after the "All" list renders
    requestAnimationFrame(() =>
      document.getElementById(domIdFor(focusKey))?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
    );
  }, [focusKey]);

  const isDone = (e: TrainerListEntry) => battled(trainerKey(e.area.id, e.index));
  const q = query.trim().toLowerCase();
  const matches = (e: TrainerListEntry) =>
    !q || [e.t.name, e.t.class ?? '', e.area.name].some((f) => f.toLowerCase().includes(q));
  const todo = list.filter((e) => !isDone(e));
  // "Up next": the first unbeaten trainer in story order (hidden while searching)
  const upNext = view === 'todo' && !q ? todo.slice(0, 1) : [];
  const shown = (view === 'todo' ? todo : view === 'done' ? list.filter(isDone) : list)
    .filter((e) => !upNext.includes(e))
    .filter(matches);

  async function mark(areaId: string, index: number, name: string, defeated: boolean) {
    if (!runId || !onChange) return;
    await appendEvent(
      runId,
      defeated
        ? { type: 'trainer_battled', payload: { areaId, trainerIndex: index, name } }
        : { type: 'trainer_reset', payload: { areaId, trainerIndex: index } },
    );
    await onChange();
  }

  if (total === 0) {
    return (
      <section>
        <h2>Trainers</h2>
        <p className="muted">No trainer battles are documented for this game yet.</p>
      </section>
    );
  }

  const card = ({ area, t, index, ace }: TrainerListEntry, open: boolean) => {
    const key = trainerKey(area.id, index);
    const isPokemonFight = isPokemonFightClass(t.class);
    return (
      <MilestoneCard
        key={`${key}-${open}`}
        domId={domIdFor(key)}
        milestone={{
          id: key,
          name: t.name,
          type: `${t.class ?? 'Trainer'} · ${area.name}`,
          order: index,
          aceLevel: ace,
          trainerSprite: isPokemonFight ? undefined : trainerSpriteKeyFor(t),
          species: isPokemonFight ? t.team[0].species : undefined,
        }}
        roster={t.team as MilestoneRosterMember[]}
        gameId={ctx.dataset.gameId}
        cleared={battled(key)}
        isNext={false}
        initiallyExpanded={open}
        onClear={editable ? () => mark(area.id, index, t.name, true) : undefined}
        onUndo={editable ? () => mark(area.id, index, t.name, false) : undefined}
      />
    );
  };

  return (
    <section>
      <h2>
        Trainers ({battledCount}/{total} defeated)
      </h2>
      <p className="muted">
        Every documented trainer battle, ordered by their highest-level Pokémon (roughly story order). The area is shown on each; these don't set the level cap.
      </p>
      <OpponentFilter
        view={view}
        onView={setView}
        todo={todo.length}
        done={battledCount}
        query={query}
        onQuery={setQuery}
        searchLabel="Search trainer or area"
      />
      {upNext.length > 0 && (
        <>
          <h3 className="opponent-section-title">Up next</h3>
          <div className="trainers-tab milestone-card-grid">{upNext.map((e) => card(e, true))}</div>
        </>
      )}
      {view === 'todo' && todo.length === 0 && <p className="muted">Every trainer is defeated.</p>}
      {shown.length > 0 ? (
        <>
          {upNext.length > 0 && <h3 className="opponent-section-title">Later</h3>}
          <div className="trainers-tab milestone-card-grid">{shown.map((e) => card(e, focusKey === trainerKey(e.area.id, e.index)))}</div>
        </>
      ) : (
        (q || view === 'done') && <p className="muted">{q ? 'No trainers match.' : 'No trainers defeated yet.'}</p>
      )}
    </section>
  );
}

const domIdFor = (key: string) => `trainer-${key.replace(/[^a-z0-9-]/gi, '-')}`;
