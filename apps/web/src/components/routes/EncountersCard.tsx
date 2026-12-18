import { useState } from 'react';
import { dlcEnabled, encounterTimeline, unlockThreshold, zoneIdOfUnlock, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';

/** Sword/Shield 'wild-area-unlocks' progress card at the top of the Routes tab:
 * what's open now, what the next badge opens, a timeline by badge count and
 * (when DLC content is on) when to visit the expansions. */
export function EncountersCard({
  areas,
  state,
  ctx,
  onOpenArea,
}: {
  /** the run's visible areas (DLC zones already dropped when DLC is off) */
  areas: Area[];
  state: RunState;
  ctx: EngineContext;
  onOpenArea: (areaId: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const caps = ctx.dataset.catchLevelByBadges;
  if (!caps?.length || unlockThreshold(state.ruleset) == null) return null;

  const tl = encounterTimeline(areas, state, ctx);
  if (tl.steps.length === 0) return null;
  const nextStep = tl.steps.find((s) => s.badges === tl.gyms + 1);
  const capFor = (b: number) => (caps[Math.min(b, caps.length - 1)] >= 100 ? 'no limit' : `Lv ${caps[Math.min(b, caps.length - 1)]}`);
  const advice = dlcEnabled(state.ruleset) ? (ctx.dataset.dlcAdvice ?? []) : [];
  const badgeSet = [...new Set([...tl.steps.map((s) => s.badges), ...advice.map((a) => a.afterBadges)])].sort((a, b) => a - b);

  // one chip per zone (a zone's own + unlock encounter can both be open)
  const openZones = new Map<string, { id: string; name: string; count: number }>();
  for (const o of tl.openNow) {
    const zid = zoneIdOfUnlock(o.areaId);
    const cur = openZones.get(zid) ?? { id: zid, name: areas.find((a) => a.id === zid)?.name ?? o.name, count: 0 };
    cur.count += 1;
    openZones.set(zid, cur);
  }

  return (
    <details className="encounters-card" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        Wild Area encounters · {tl.openNow.length} open now
      </summary>
      <section aria-label="Open now">
        <h4>Open now</h4>
        {openZones.size === 0 ? (
          <p className="muted">Nothing open — every available Wild Area encounter is used up.</p>
        ) : (
          <div className="encounters-chips">
            {[...openZones.values()].map((z) => (
              <button key={z.id} type="button" className="secondary" onClick={() => onOpenArea(z.id)}>
                {z.name}
                {z.count > 1 ? ` ×${z.count}` : ''}
              </button>
            ))}
          </div>
        )}
      </section>
      <section aria-label="Next badge">
        <h4>
          Next badge ({tl.gyms + 1}) · catch limit {capFor(tl.gyms + 1)}
        </h4>
        {nextStep ? (
          <p className="muted">
            New encounters in: {nextStep.opens.map((o) => `${o.name} (+${o.newSpecies})`).join(', ')}
          </p>
        ) : (
          <p className="muted">No new Wild Area encounters at that badge.</p>
        )}
      </section>
      <section aria-label="Timeline">
        <h4>Timeline</h4>
        <ul className="encounters-timeline">
          {badgeSet.map((b) => {
            const step = tl.steps.find((s) => s.badges === b);
            return (
              <li key={b} className={tl.gyms >= b ? 'reached' : undefined}>
                <strong>{b} badge{b === 1 ? '' : 's'}</strong> <span className="muted">({capFor(b)})</span>
                {step && <> · {step.opens.length} encounter{step.opens.length === 1 ? '' : 's'}</>}
                {advice
                  .filter((a) => a.afterBadges === b)
                  .map((a) => (
                    <div key={a.tag} className="encounters-dlc">
                      After {b} badge{b === 1 ? '' : 's'}: {a.name} recommended — {a.note}
                    </div>
                  ))}
              </li>
            );
          })}
        </ul>
      </section>
    </details>
  );
}
