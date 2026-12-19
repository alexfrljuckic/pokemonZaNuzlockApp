import { useState } from 'react';
import { dlcEnabled, encounterTimeline, unlockThreshold, zoneIdOfUnlock, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';

/** Sword/Shield 'wild-area-unlocks' progress strip at the top of the Routes tab.
 * Compact by default: a one-line header ("N open") plus a badge track (0–8)
 * where each step shows how many Wild Area encounters it opens. Tapping a step
 * shows which zones open there (and any DLC suggestion); tapping "N open"
 * lists the zones with an unused encounter, each a shortcut to that zone. */
export function EncountersCard({
  areas,
  state,
  ctx,
  onOpenArea,
  onOpenMap,
  runId,
}: {
  /** the run's visible areas (DLC zones already dropped when DLC is off) */
  areas: Area[];
  state: RunState;
  ctx: EngineContext;
  onOpenArea: (areaId: string) => void;
  /** switch the map to the DLC region with this area tag (omit where there's no map) */
  onOpenMap?: (tag: string) => void;
  /** remembers dismissed DLC banners per run (this browser only) */
  runId?: string;
}) {
  const [showOpen, setShowOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(runId));
  const caps = ctx.dataset.catchLevelByBadges;
  if (!caps?.length || unlockThreshold(state.ruleset) == null) return null;

  const tl = encounterTimeline(areas, state, ctx);
  if (tl.steps.length === 0) return null;
  const capAt = (b: number) => caps[Math.min(b, caps.length - 1)];
  const capFor = (b: number) => (capAt(b) >= 100 ? 'no catch limit' : `catch limit Lv ${capAt(b)}`);
  const advice = dlcEnabled(state.ruleset) ? (ctx.dataset.dlcAdvice ?? []) : [];
  const maxBadges = Math.max(8, ...tl.steps.map((s) => s.badges));
  const track = Array.from({ length: maxBadges + 1 }, (_, b) => b);
  const nextBadge = Math.min(tl.gyms + 1, maxBadges);
  const focus = picked ?? nextBadge;
  const step = tl.steps.find((s) => s.badges === focus);
  const focusAdvice = advice.filter((a) => a.afterBadges === focus);

  // one chip per zone (a zone's own + unlock encounter can both be open)
  const openZones = new Map<string, { id: string; name: string; count: number }>();
  for (const o of tl.openNow) {
    const zid = zoneIdOfUnlock(o.areaId);
    const cur = openZones.get(zid) ?? { id: zid, name: areas.find((a) => a.id === zid)?.name ?? o.name, count: 0 };
    cur.count += 1;
    openZones.set(zid, cur);
  }
  const short = (name: string) => name.replace(/^Wild Area:\s*/i, '');
  // DLC banners: shown once you've reached a DLC's suggested badge count, until
  // you've used an encounter there or dismissed it
  const banners = advice.filter(
    (a) =>
      tl.gyms >= a.afterBadges &&
      !dismissed.includes(a.tag) &&
      !areas.some((x) => x.tags.includes(a.tag) && state.encounterOutcomes[x.id]),
  );
  const dismiss = (tag: string) => {
    const next = [...dismissed, tag];
    setDismissed(next);
    writeDismissed(runId, next);
  };
  const zoneNames = (s: typeof step) => {
    const names = [...new Set((s?.opens ?? []).map((o) => short(o.name)))];
    return names.length > 4 ? `${names.slice(0, 4).join(', ')} +${names.length - 4} more` : names.join(', ');
  };

  return (
    <section className="wa-strip" aria-label="Wild Area encounters">
      {banners.map((a) => {
        const zones = areas.filter((x) => x.tags.includes(a.tag)).length;
        return (
          <div key={a.tag} className="wa-dlc-banner" role="status">
            <p>
              <strong>Time for the {a.name}</strong>
              <span className="muted">
                {' '}
                · {zones} zone{zones === 1 ? '' : 's'}
              </span>
            </p>
            <div className="wa-dlc-banner-actions">
              {onOpenMap && (
                <button type="button" className="wa-dlc-go" onClick={() => onOpenMap(a.tag)}>
                  View map
                </button>
              )}
              <button type="button" className="wa-dlc-dismiss" aria-label={`Dismiss ${a.name} suggestion`} onClick={() => dismiss(a.tag)}>
                ✕
              </button>
            </div>
          </div>
        );
      })}
      <div className="wa-strip-head">
        <span className="wa-strip-title">Wild Area</span>
        <button
          type="button"
          className={`wa-open-pill${tl.openNow.length === 0 ? ' empty' : ''}`}
          aria-expanded={showOpen}
          onClick={() => setShowOpen((v) => !v)}
          disabled={tl.openNow.length === 0}
        >
          {tl.openNow.length} open {tl.openNow.length > 0 && <span aria-hidden="true">{showOpen ? '▴' : '▾'}</span>}
        </button>
      </div>

      {showOpen && openZones.size > 0 && (
        <div className="wa-open-list">
          {[...openZones.values()].map((z) => (
            <button key={z.id} type="button" className="wa-zone-chip" onClick={() => onOpenArea(z.id)}>
              {short(z.name)}
              {z.count > 1 && <span className="wa-zone-count">×{z.count}</span>}
            </button>
          ))}
        </div>
      )}

      <ol className="wa-track" aria-label="Encounters by badge count">
        {track.map((b) => {
          const s = tl.steps.find((x) => x.badges === b);
          const n = s?.opens.length ?? 0;
          const dlc = advice.some((a) => a.afterBadges === b);
          const cls = [b <= tl.gyms ? 'reached' : '', b === tl.gyms ? 'current' : '', b === focus ? 'focus' : '', n === 0 ? 'none' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <li key={b} className={cls}>
              <button
                type="button"
                onClick={() => setPicked(b)}
                aria-pressed={b === focus}
                aria-label={`${b} badges: ${n} encounter${n === 1 ? '' : 's'}${dlc ? ', DLC suggested' : ''}`}
              >
                <span className="wa-node">{b}</span>
                <span className="wa-gain">{n > 0 ? `+${n}` : ''}</span>
                {dlc && <span className="wa-dlc-dot" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ol>

      <p className="wa-detail">
        <strong>
          {focus === tl.gyms ? 'Now' : focus === tl.gyms + 1 ? 'Next badge' : `${focus} badges`}
        </strong>{' '}
        <span className="muted">· {capFor(focus)}</span>
        {step && step.opens.length > 0 ? (
          <>
            {' '}
            · {step.opens.length} encounter{step.opens.length === 1 ? '' : 's'}:{' '}
            <span className="wa-detail-zones">{zoneNames(step)}</span>
          </>
        ) : (
          <span className="muted"> · no new encounters</span>
        )}
      </p>
      {focusAdvice.map((a) => (
        <p key={a.tag} className="wa-dlc-tip">
          <span className="wa-dlc-dot" aria-hidden="true" /> {a.name} suggested from here — {a.note}
        </p>
      ))}
    </section>
  );
}

const dismissKey = (runId: string) => `nuzlocke-dlc-banner-dismissed:${runId}`;
function readDismissed(runId?: string): string[] {
  if (!runId) return [];
  try {
    const raw = localStorage.getItem(dismissKey(runId));
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function writeDismissed(runId: string | undefined, tags: string[]) {
  if (!runId) return;
  try {
    localStorage.setItem(dismissKey(runId), JSON.stringify(tags));
  } catch {
    /* storage unavailable: the banner just comes back next visit */
  }
}
