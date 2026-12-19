import { useEffect, useMemo, useRef, useState } from 'react';
import { areasForVersion, specialAppliesToVersion, unlockAreas, type Area, type EngineContext, type RunState } from '@nuzlocke/engine';
import { appendEvent } from '../../lib/db';
import { startingMoves } from '../../lib/levelUp';
import { ALT_MAPS, GAME_MAPS, MAP_NAME, ZONE_MAPS, mapHelpers } from '../../lib/maps';
import { ConfirmAction } from '../../components/ConfirmAction';
import { RouteMap, type ZoneSummary } from '../../components/RouteMap';
import { StarterPicker, claimedSpecial, starterHeading } from '../../components/SpecialsSection';
import { AreaEncounter } from '../../components/routes/AreaEncounter';
import { AreaList } from '../../components/routes/AreaList';
import { CaughtHere } from '../../components/routes/CaughtHere';
import { EncountersCard } from '../../components/routes/EncountersCard';
import { MoreEncounters } from '../../components/routes/MoreEncounters';
import { type Outcome } from '../../components/routes/EncounterForm';
import { ItemsHere } from '../../components/routes/ItemsHere';
import { RaidSection } from '../../components/routes/RaidSection';
import { ShinyClauseCatch } from '../../components/routes/ShinyClauseCatch';
import { SpecialsHere } from '../../components/routes/SpecialsHere';
import { TrainersHere } from '../../components/routes/TrainersHere';
import { QuestsHere } from '../../components/routes/QuestsHere';
import { PoolUpdateNotice, PoolUpdatesBanner } from '../../components/routes/PoolUpdateNotice';

const zoneIdOf = (area: Area): string | null =>
  area.tags.find((t) => t.startsWith('zone:'))?.slice('zone:'.length) ?? null;

/** The alternate map (Grand Underground, an SV DLC region) an area lives on, if any. */
const altMapIdOf = (gameId: string, area: Area): string | null =>
  ALT_MAPS[gameId]?.find((m) => area.tags.includes(m.tag))?.id ?? null;

const zoneNameOf = (zoneId: string) => zoneId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function RoutesTab({
  runId,
  state,
  ctx,
  onChange,
  openAreaId,
  setOpenAreaId,
}: {
  runId: string;
  state: RunState;
  ctx: EngineContext;
  onChange: () => Promise<void>;
  /** Lifted to RunView so the open encounter section persists across tab switches. */
  openAreaId: string | null;
  setOpenAreaId: (id: string | null) => void;
}) {
  // Opened with an area already chosen (e.g. from the Quests tab): start in its zone.
  const [activeZone, setActiveZone] = useState<string | null>(() => {
    const a = openAreaId ? ctx.dataset.areas.find((x) => x.id === openAreaId) : undefined;
    return a ? (zoneIdOf(a) ?? altMapIdOf(ctx.dataset.gameId, a)) : null;
  });

  // Desktop side-by-side: cap the details column to the map's height and let it
  // scroll internally, so an open encounter panel + area list matches the map
  // beside it instead of stretching the page down. No-op below 1100px (stacked).
  const mapColRef = useRef<HTMLDivElement>(null);
  const sideColRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mapEl = mapColRef.current;
    const sideEl = sideColRef.current;
    if (!mapEl || !sideEl) return;
    const sync = () => {
      // portrait maps (Galar) keep their own sticky-map + page-scroll layout
      const isPortrait = !!mapEl.closest('.route-stage-portrait');
      if (!isPortrait && window.matchMedia('(min-width: 1100px)').matches) {
        sideEl.style.maxHeight = `${mapEl.offsetHeight}px`;
        sideEl.style.overflowY = 'auto';
      } else {
        sideEl.style.maxHeight = '';
        sideEl.style.overflowY = '';
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(mapEl);
    window.addEventListener('resize', sync);
    // fires exactly when crossing the side-by-side breakpoint
    const mql = window.matchMedia('(min-width: 1100px)');
    mql.addEventListener('change', sync);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', sync);
      mql.removeEventListener('change', sync);
    };
  }, []);

  const appendResolved = (area: Area, species: string, outcome: Outcome, extra: Record<string, unknown> = {}) =>
    appendEvent(runId, {
      type: 'encounter_resolved',
      payload: {
        areaId: area.id,
        species,
        outcome,
        pokemonId: outcome === 'caught' ? crypto.randomUUID() : undefined,
        ...extra,
        // a catch starts knowing its last four level-up moves at the catch level
        ...(outcome === 'caught' ? startingMoves(species, extra.level as number | undefined, ctx.dataset.gameId) : {}),
      },
    });

  async function resolve(area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) {
    await appendResolved(area, species, outcome, { nickname, level, ...(shiny ? { shiny: true } : {}) });
    setOpenAreaId(null);
    await onChange();
  }

  // Wild Area unlock encounters live inside the zone's panel, which stays open
  async function resolveUnlock(area: Area, species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) {
    await appendResolved(area, species, outcome, { nickname, level, ...(shiny ? { shiny: true } : {}) });
    await onChange();
  }

  async function resetUnlock(area: Area) {
    await appendEvent(runId, { type: 'encounter_reset', payload: { areaId: area.id } });
    await onChange();
  }

  // Shiny Clause bonus catch: adds a shiny from this area WITHOUT using up its
  // first encounter, so it works even when the area is resolved or the species
  // is a dupe. Stays on this area's panel (doesn't close it).
  async function shinyClauseCatch(area: Area, species: string, nickname: string, level: number) {
    await appendResolved(area, species, 'caught', { nickname, level, shiny: true, shinyClause: true });
    await onChange();
  }

  async function resetRoute(area: Area) {
    await appendEvent(runId, { type: 'encounter_reset', payload: { areaId: area.id } });
    setOpenAreaId(null);
    await onChange();
  }

  // respects the run's 'dlc-content' toggle (base-game runs hide DLC areas),
  // and hides areas whose only documented encounters are locked to the other
  // version (e.g. Giant's Mirror on a Sword run — its lone slot is Shield-only)
  const areas = areasForVersion(ctx.dataset, state.version, state.ruleset);
  const map = GAME_MAPS[ctx.dataset.gameId];
  // 'wild-area-unlocks': per-zone count of OPEN, unused extra encounters
  const openUnlocks = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of areas) {
      const n = unlockAreas(a, state, ctx).filter((u) => u.open && !u.outcome).length;
      if (n > 0) counts[a.id] = n;
    }
    return counts;
  }, [areas, state, ctx]);

  // Starter is normally claimed in the game-picker flow before a run even
  // starts; this is only a fallback for runs where it was skipped (or
  // pre-existing runs from before that flow existed).
  const starters = (ctx.dataset.specials ?? []).filter(
    (s) => s.id.startsWith('starter-') && specialAppliesToVersion(s, state.version),
  );
  const starterUnclaimed = starters.length > 0 && !starters.some((s) => claimedSpecial(s.id, state));

  // Zone mode (PLA): areas carry zone:* tags and the map's zone nodes act as
  // group selectors — the list below shows one zone at a time. When the game
  // has a per-zone map for the active zone, it replaces the overview.
  const zones = useMemo(() => {
    const byZone = new Map<string, ZoneSummary>();
    for (const a of areas) {
      const z = zoneIdOf(a);
      if (!z) continue;
      const cur = byZone.get(z) ?? { id: z, name: zoneNameOf(z), resolved: 0, total: 0 };
      cur.total += 1;
      if (state.encounterOutcomes[a.id]) cur.resolved += 1;
      byZone.set(z, cur);
    }
    return byZone;
  }, [areas, state.encounterOutcomes]);
  const zoneMode = zones.size > 0;

  if (!map) {
    return (
      <section>
        <h2>Routes</h2>
        {starterUnclaimed && (
          <div className="specials-section">
            <h3 className="route-offmap-title">{starterHeading(starters)}</h3>
            <StarterPicker runId={runId} state={state} starters={starters} gameId={ctx.dataset.gameId} onChange={onChange} />
          </div>
        )}
        <PoolUpdatesBanner state={state} ctx={ctx} runId={runId} onOpenArea={setOpenAreaId} />
        <EncountersCard areas={areas} state={state} ctx={ctx} runId={runId} onOpenArea={setOpenAreaId} />
        <AreaList
          areas={areas}
          state={state}
          ctx={ctx}
          runId={runId}
          openAreaId={openAreaId}
          setOpenAreaId={setOpenAreaId}
          onResolve={resolve}
          onReset={resetRoute}
          onResolveUnlock={resolveUnlock}
          onResetUnlock={resetUnlock}
          onShinyCatch={shinyClauseCatch}
          onChange={onChange}
        />
      </section>
    );
  }

  const selected = openAreaId ? areas.find((a) => a.id === openAreaId) ?? null : null;
  const selectedOutcome = selected ? state.encounterOutcomes[selected.id] : undefined;

  // Alternate maps toggled from the main one (BDSP Grand Underground, SV DLC
  // regions). Only offered while the run actually has areas on them — SV DLC
  // areas are filtered out of `areas` when the 'dlc-content' rule is off.
  const altMaps = zoneMode ? [] : (ALT_MAPS[ctx.dataset.gameId] ?? []).filter((m) => areas.some((a) => a.tags.includes(m.tag)));
  const activeAlt = altMaps.find((m) => m.id === activeZone);
  const onAltMap = (a: Area) => altMaps.some((m) => a.tags.includes(m.tag));

  const zoneMap = activeZone ? (ZONE_MAPS[ctx.dataset.gameId]?.[activeZone] ?? activeAlt?.map) : undefined;
  const activeMap = zoneMap ?? map;
  const { hasMapNode } = mapHelpers(activeMap);

  // Portrait maps (Galar is 1:1.95) are height-capped on desktop and would
  // leave the stage's width empty — the side content moves next to them.
  const portrait = activeMap.viewBox.h / activeMap.viewBox.w > 1.15;

  const offMapAreas = zoneMode
    ? activeZone
      ? areas.filter((a) => zoneIdOf(a) === activeZone && !hasMapNode(a.id))
      : areas.filter((a) => !zoneIdOf(a) && !hasMapNode(a.id))
    : activeAlt
      // an alt map is showing: list only its own areas that have no node there
      ? areas.filter((a) => a.tags.includes(activeAlt.tag) && !hasMapNode(a.id))
      // main map: alt-map areas live on their own map, not the "Other areas" spillover
      : areas.filter((a) => !hasMapNode(a.id) && !onAltMap(a));
  const regionName = activeAlt?.name ?? (activeZone ? zoneNameOf(activeZone) : null);
  const offMapTitle = zoneMode && activeZone
    ? zoneMap
      ? `More in ${zoneNameOf(activeZone)}`
      : zoneNameOf(activeZone)
    : activeAlt
      ? `More in ${activeAlt.name}`
      : 'Other areas';

  // Banner shortcut: jump to the area's zone (zone games) and open it.
  function openUpdatedArea(areaId: string) {
    const a = areas.find((x) => x.id === areaId);
    if (a && zoneMode) setActiveZone(zoneIdOf(a));
    else if (a) setActiveZone(altMapIdOf(ctx.dataset.gameId, a));
    setOpenAreaId(areaId);
  }

  // DLC banner shortcut: show that region's map and bring it into view
  function openAltMapForTag(tag: string) {
    const m = altMaps.find((x) => x.tag === tag);
    if (!m) return;
    setActiveZone(m.id);
    setOpenAreaId(null);
    mapColRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function selectZone(zoneId: string) {
    setActiveZone((cur) => (cur === zoneId ? null : zoneId));
    setOpenAreaId(null);
  }

  return (
    <section className={`route-map-stage${portrait ? ' route-stage-portrait' : ''}`}>
      <h2>Routes</h2>

      {starterUnclaimed && (
        <div className="specials-section">
          <h3 className="route-offmap-title">{starterHeading(starters)}</h3>
          <StarterPicker runId={runId} state={state} starters={starters} gameId={ctx.dataset.gameId} onChange={onChange} />
        </div>
      )}

      <PoolUpdatesBanner state={state} ctx={ctx} runId={runId} onOpenArea={openUpdatedArea} />
      <EncountersCard areas={areas} state={state} ctx={ctx} runId={runId} onOpenArea={openUpdatedArea} onOpenMap={openAltMapForTag} />

      {/* plain block wrappers everywhere except desktop portrait mode, where
          .route-stage-body becomes a map | side-content grid */}
      <div className="route-stage-body">
        <div className="route-stage-map" ref={mapColRef}>
          {zoneMap && activeZone && (
            <div className="zone-map-head">
              <button type="button" className="secondary zone-back" onClick={() => setActiveZone(null)}>
                {zoneMode ? '← All zones' : `← Back to ${MAP_NAME[ctx.dataset.gameId] ?? 'the main map'}`}
              </button>
              <h3 className="route-offmap-title">{regionName}</h3>
            </div>
          )}

          {/* alternate maps (Grand Underground, SV DLC regions): a toggle for
              each one that isn't already showing */}
          {altMaps.some((m) => m.id !== activeZone) && (
            <div className="underground-toggle">
              {altMaps
                .filter((m) => m.id !== activeZone)
                .map((m) => (
                  <button key={m.id} type="button" className="secondary" onClick={() => selectZone(m.id)}>
                    {m.button}
                  </button>
                ))}
            </div>
          )}

          <RouteMap
            key={zoneMap ? activeZone : 'overview'}
            map={activeMap}
            areas={areas}
            state={state}
            version={state.version}
            milestones={ctx.dataset.milestones}
            onSelect={(id) => setOpenAreaId(id)}
            zones={zoneMode && !zoneMap ? zones : undefined}
            onSelectZone={zoneMode && !zoneMap ? selectZone : undefined}
            openUnlocks={openUnlocks}
          />

          {zoneMode && (
            <div className="zone-chips" role="tablist" aria-label="Zones">
              {[...zones.values()].map((z) => (
                <button
                  key={z.id}
                  type="button"
                  role="tab"
                  aria-selected={activeZone === z.id}
                  className={`zone-chip${activeZone === z.id ? ' selected' : ''}`}
                  onClick={() => selectZone(z.id)}
                >
                  {z.name} <span className="muted">{z.resolved}/{z.total}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="route-stage-side" ref={sideColRef}>
      {selected && (
        <div className="route-resolve-panel">
          <div className="route-resolve-head">
            <strong>{selected.name}</strong>
            <button className="secondary route-resolve-close" onClick={() => setOpenAreaId(null)} aria-label="Close">
              ✕
            </button>
          </div>
          <PoolUpdateNotice area={selected} state={state} runId={runId} onChange={onChange} />
          <MoreEncounters zone={selected} state={state} ctx={ctx} runId={runId} onChange={onChange} onResolve={resolveUnlock} onReset={resetUnlock} mainOutcome={selectedOutcome ?? undefined}>
            {selectedOutcome ? (
              <div className="route-resolved-body">
                <p>
                  This route is resolved — outcome:{' '}
                  <span className={`outcome-${selectedOutcome}`}>{selectedOutcome}</span>.
                </p>
                <CaughtHere areaId={selected.id} state={state} />
                <p className="muted">
                  Resetting clears the outcome and removes any Pokémon caught here from your team, box and graveyard.
                </p>
                <ConfirmAction
                  label="Reset route"
                  triggerClass="secondary route-reset-btn"
                  prompt={`Reset ${selected.name}? Removes any Pokémon caught here.`}
                  ariaLabel={`Reset ${selected.name}`}
                  onConfirm={() => resetRoute(selected)}
                />
              </div>
            ) : (
              <AreaEncounter
                area={selected}
                state={state}
                ctx={ctx}
                runId={runId}
                onChange={onChange}
                onResolve={(sp, out, nick, lvl, sh) => resolve(selected, sp, out, nick, lvl, sh)}
                onSkip={() => resolve(selected, '', 'skipped')}
              />
            )}
          </MoreEncounters>
          <RaidSection area={selected} state={state} ctx={ctx} runId={runId} onChange={onChange} />
          <ShinyClauseCatch
            area={selected}
            state={state}
            ctx={ctx}
            runId={runId}
            onCatch={(sp, nick, lvl) => shinyClauseCatch(selected, sp, nick, lvl)}
          />
          <SpecialsHere areaId={selected.id} runId={runId} state={state} ctx={ctx} onChange={onChange} />
          <TrainersHere area={selected} version={state.version} gameId={ctx.dataset.gameId} state={state} runId={runId} onChange={onChange} />
          <QuestsHere area={selected} state={state} ctx={ctx} />
          <ItemsHere area={selected} version={state.version} state={state} runId={runId} onChange={onChange} />
        </div>
      )}

      {zoneMode && !activeZone && offMapAreas.length === 0 && (
        <p className="muted zone-hint">Pick a zone on the map (or a chip above) to browse its areas.</p>
      )}

      {offMapAreas.length > 0 && (
        <div className="route-offmap">
          <h3 className="route-offmap-title">{offMapTitle}</h3>
          <AreaList
            areas={offMapAreas}
            state={state}
            ctx={ctx}
            runId={runId}
            openAreaId={openAreaId}
            setOpenAreaId={setOpenAreaId}
            onResolve={resolve}
            onReset={resetRoute}
            onResolveUnlock={resolveUnlock}
            onResetUnlock={resetUnlock}
            onShinyCatch={shinyClauseCatch}
            onChange={onChange}
          />
        </div>
      )}
        </div>
      </div>
    </section>
  );
}
