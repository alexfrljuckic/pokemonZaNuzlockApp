import { useState, type ReactNode } from 'react';
import { unlockAreas, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { ConfirmAction } from '../ConfirmAction';
import { SpriteImg } from '../SpriteImg';
import { AreaEncounter } from './AreaEncounter';
import { CaughtHere } from './CaughtHere';
import { type Outcome } from './EncounterForm';

const badgeWord = (n: number) => `${n} badge${n === 1 ? '' : 's'}`;
const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]}`;
const STATUS_ICON: Record<string, string> = { caught: '✓', failed: '✕', skipped: '–', locked: '🔒', open: '●' };

/** Sword/Shield 'wild-area-unlocks': a zone's encounters as TABS at the top of
 * its panel — "Main" (the zone's own encounter, rendered by the caller as
 * `children`) plus one tab per badge step that made enough new Pokémon
 * catchable. Each tab shows its status (open / caught / locked …); the panel
 * opens on the first encounter you can still use. With no unlocks it renders
 * `children` unchanged. */
export function MoreEncounters({
  zone,
  state,
  ctx,
  runId,
  onChange,
  onResolve,
  onReset,
  mainOutcome,
  children,
}: {
  zone: Area;
  state: RunState;
  ctx: EngineContext;
  runId: string;
  onChange: () => Promise<void>;
  onResolve: (area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onReset: (area: Area) => void;
  /** the zone's own outcome, for the Main tab's status */
  mainOutcome?: string;
  /** the zone's own encounter UI (roll/catch or resolved + reset) */
  children?: ReactNode;
}) {
  const unlocks = unlockAreas(zone, state, ctx);
  const firstUsable = unlocks.findIndex((u) => u.open && !u.outcome);
  const defaultTab = !mainOutcome || firstUsable < 0 ? 0 : firstUsable + 1;
  // remember the picked tab per zone; fall back to the first usable encounter
  const [picked, setPicked] = useState<{ zone: string; tab: number } | null>(null);
  if (unlocks.length === 0) return <>{children}</>;
  const tab = picked?.zone === zone.id && picked.tab <= unlocks.length ? picked.tab : defaultTab;

  const tabs = [
    { label: 'Main', status: mainOutcome ?? 'open' },
    ...unlocks.map((u) => ({ label: badgeWord(u.badges), status: u.outcome ?? (u.open ? 'open' : 'locked') })),
  ];
  const u = tab > 0 ? unlocks[tab - 1] : null;

  return (
    <div className="zone-encounters">
      <div className="zone-enc-tabs" role="tablist" aria-label="Encounters in this zone">
        {tabs.map((t, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === tab}
            className={`zone-enc-tab status-${t.status}${i === tab ? ' active' : ''}`}
            onClick={() => setPicked({ zone: zone.id, tab: i })}
          >
            <span className="zone-enc-tab-icon" aria-hidden="true">{STATUS_ICON[t.status] ?? '●'}</span>
            <span className="zone-enc-tab-label">{t.label}</span>
            <span className="visually-hidden"> — {t.status}</span>
          </button>
        ))}
      </div>

      {!u ? (
        children
      ) : (
        <UnlockBody
          key={u.area.id}
          u={u}
          state={state}
          ctx={ctx}
          runId={runId}
          onChange={onChange}
          onResolve={onResolve}
          onReset={onReset}
        />
      )}
    </div>
  );
}

function UnlockBody({
  u,
  state,
  ctx,
  runId,
  onChange,
  onResolve,
  onReset,
}: {
  u: ReturnType<typeof unlockAreas>[number];
  state: RunState;
  ctx: EngineContext;
  runId: string;
  onChange: () => Promise<void>;
  onResolve: (area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  onReset: (area: Area) => void;
}) {
  const slots = u.area.encounters.filter((e, i, all) => all.findIndex((x) => x.species === e.species) === i);
  const cap = ctx.dataset.catchLevelByBadges?.[Math.min(u.badges, (ctx.dataset.catchLevelByBadges?.length ?? 1) - 1)];

  if (u.outcome) {
    return (
      <div className="zone-enc-body">
        <p className="zone-enc-note">
          {badgeWord(u.badges)} encounter · <span className={`outcome-${u.outcome}`}>{u.outcome}</span>
        </p>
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
      <div className="zone-enc-body">
        <p className="zone-enc-note">
          <span aria-hidden="true">🔒 </span>Opens after your {ordinal(u.badges)} badge
          {cap != null && cap < 100 ? ` (catch limit Lv ${cap})` : ''} · {slots.length} new Pokémon
        </p>
        <ul className="zone-enc-preview" aria-label="Pokémon this encounter adds">
          {slots.map((e) => (
            <li key={e.species}>
              <SpriteImg species={e.species} size={40} />
              <span className="zone-enc-preview-name">{e.species}</span>
              {e.levelMin != null && (
                <span className="muted">
                  Lv {e.levelMin}
                  {e.levelMax != null && e.levelMax !== e.levelMin ? `–${e.levelMax}` : ''}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="zone-enc-body">
      <p className="zone-enc-note muted">
        Unlocked at {badgeWord(u.badges)} · rolls from the {slots.length} new Pokémon only
      </p>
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
}
