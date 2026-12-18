import { useEffect, useMemo, useRef, useState } from 'react';
import { frontierAreas, usesDenRaids, type Area, type Milestone, type RunState } from '@nuzlocke/engine';
import { mapHelpers, type GameMap, type MapNode } from '../lib/maps';
import { SpriteImg } from './SpriteImg';
import { previewSpecies } from '../lib/previewSpecies';
import { areaProgress, RAID_GLYPH, type NodeState } from '../lib/areaProgress';

const OUTCOME_GLYPH: Record<'caught' | 'failed' | 'skipped', string> = {
  caught: '✓',
  failed: '✕',
  skipped: '–',
};
// tooltip wording for the non-obvious states
const STATE_LABEL: Partial<Record<NodeState, string>> = { rolled: 'rolled', partial: 'partly done' };

const MAX_ZOOM = 8;
// Auto-fit-to-frontier zoom is kept in a comfortable band: always zoom in a
// little (MIN), but never slam to max on a single small area (the player can
// still pinch/zoom to MAX_ZOOM by hand).
const MIN_AUTO_ZOOM = 1.9;
const MAX_AUTO_ZOOM = 3.5;
// The map window is never taller than this × its width. Every map but Galar
// already fits (they're at most 1.2); Galar's base region is 2.55× taller than
// wide, so it shows a window of the map, opened over the "up next" area, and
// the player drags to see the rest.
const MAX_FRAME_RATIO = 1.2;

type MapView = { x: number; y: number; scale: number };

/** A map node that stands for a whole group of sub-areas (PLA zones) rather
 * than one area — clicking it browses the zone instead of resolving. */
export interface ZoneSummary {
  id: string;
  name: string;
  resolved: number;
  total: number;
}

export function RouteMap({
  map,
  areas,
  state,
  version,
  milestones,
  onSelect,
  zones,
  onSelectZone,
  openUnlocks,
}: {
  map: GameMap;
  areas: Area[];
  state: RunState;
  version: string;
  /** dataset milestones, for the frontier's progression (unlock-tier) ordering */
  milestones: Milestone[];
  onSelect: (areaId: string) => void;
  /** zone-id → summary, for maps whose nodes are zone groups (PLA) */
  zones?: Map<string, ZoneSummary>;
  onSelectZone?: (zoneId: string) => void;
  /** area-id → open, unused Wild Area unlock encounters ('wild-area-unlocks') */
  openUnlocks?: Record<string, number>;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  // On touch there is no hover, so the first tap opens the preview tip and a
  // second tap on the same region resolves — otherwise mobile users never see
  // the species/catch-rate preview desktop users get for free.
  const [tapPreview, setTapPreview] = useState(false);
  const lastPointerType = useRef('mouse');
  // Optional backdrop: drop an image at public/maps/<map.backdropSrc> and it
  // renders under the interactive regions. If absent (404), we fall back to
  // drawing visible region boxes + connector edges. Region geometry is
  // calibrated to whatever backdrop is in place — see lib/maps/*.
  const [bgOk, setBgOk] = useState(Boolean(map.backdropSrc));

  const { mapNode } = useMemo(() => mapHelpers(map), [map]);
  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  // Sword/Shield raid slots come from per-area dens, so only den areas get one
  const denRaids = useMemo(() => usesDenRaids(areas), [areas]);
  // "up next" window: progresses as areas resolve, not just on milestones
  // Scope the "up next" window to areas that are ON THIS MAP — otherwise off-map
  // areas (BDSP's Grand Underground, on a separate toggled map) flood the window
  // and the overworld highlight goes dark even though routes are still available.
  const nodeIds = useMemo(() => new Set(map.nodes.map((n) => n.id)), [map]);
  const frontier = useMemo(
    () => frontierAreas(areas.filter((a) => nodeIds.has(a.id)), state, milestones),
    [areas, state, milestones, nodeIds],
  );
  const { w, h } = map.viewBox;
  // the at-rest window (scale 1): the whole map, unless it's too tall
  const fw = w;
  const fh = Math.min(h, w * MAX_FRAME_RATIO);
  const framed = fh < h;

  // Zoom + pan via the SVG viewBox, so the whole map always fits the screen
  // at rest (crucial on phones) and regions become finger-sized when zoomed.
  // scale 1 = full map; pan clamps inside the map bounds.
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<MapView>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  // pointerId -> last position + gesture start, for drag-pan and pinch-zoom
  const pointers = useRef(new Map<number, { x: number; y: number; startX: number; startY: number }>());
  // set once a gesture moved past the tap threshold; suppresses the click
  const dragging = useRef(false);

  const clampView = (v: MapView): MapView => {
    const scale = Math.min(Math.max(v.scale, 1), MAX_ZOOM);
    const vw = fw / scale;
    const vh = fh / scale;
    return {
      scale,
      x: Math.min(Math.max(v.x, 0), w - vw),
      y: Math.min(Math.max(v.y, 0), h - vh),
    };
  };

  /** A view fitting the given nodes' bounding box (plus padding), centered —
   * used to land zoomed in on the "up next" frontier instead of the whole map. */
  const fitToNodes = (ns: MapNode[]): MapView => {
    const minX = Math.min(...ns.map((n) => n.x));
    const minY = Math.min(...ns.map((n) => n.y));
    const maxX = Math.max(...ns.map((n) => n.x + n.w));
    const maxY = Math.max(...ns.map((n) => n.y + n.h));
    const pad = 0.35; // breathing room around the frontier so it isn't edge-to-edge
    const bw = (maxX - minX) * (1 + pad * 2) || fw;
    const bh = (maxY - minY) * (1 + pad * 2) || fh;
    // Always land zoomed in (MIN_AUTO_ZOOM) even when the frontier is spread out
    // early on — centre on it so the "up next" region fills the view; the player
    // pans/resets to see the rest.
    const scale = Math.max(MIN_AUTO_ZOOM, Math.min(MAX_AUTO_ZOOM, Math.min(fw / bw, fh / bh)));
    return clampView({ scale, x: (minX + maxX) / 2 - fw / scale / 2, y: (minY + maxY) / 2 - fh / scale / 2 });
  };

  /** The view a map opens on (and ⛶ returns to). Opt-in maps zoom onto the
   * frontier; a framed (too-tall) map centres its window on the frontier at
   * normal size; every other map shows in full. */
  const homeView = (): MapView => {
    const fnodes = map.nodes.filter((n) => frontier.has(n.id));
    if (map.autoZoomToFrontier && fnodes.length) return fitToNodes(fnodes);
    // the frontier is in progression order, so its first area is where you're
    // heading; centre the window on that one, not the whole (possibly
    // map-spanning) frontier
    const next = [...frontier].map((id) => mapNode(id)).find(Boolean);
    if (framed && next) {
      return clampView({ scale: 1, x: next.x + next.w / 2 - fw / 2, y: next.y + next.h / 2 - fh / 2 });
    }
    // framed with nothing up next (fresh run or all done): the map's start,
    // which is the bottom for Galar (Postwick)
    return { x: 0, y: framed ? h - fh : 0, scale: 1 };
  };

  // Land the view on the "up next" frontier area(s) — zoomed in on where you
  // are, not the whole map. Full map when there's no frontier (fresh/all done).
  // Keyed on `map` only, so it sets the initial view without fighting the
  // user's later manual pan/zoom as areas resolve.
  useEffect(() => {
    const initial = homeView();
    viewRef.current = initial;
    setView(initial);
    pointers.current.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  const applyView = (v: MapView) => {
    const next = clampView(v);
    viewRef.current = next;
    setView(next);
  };

  /** Zoom by `factor`, keeping the map point under (clientX, clientY) fixed;
   * without a client point, zoom on the current center. */
  const zoomBy = (factor: number, clientX?: number, clientY?: number) => {
    const cur = viewRef.current;
    const scale = Math.min(Math.max(cur.scale * factor, 1), MAX_ZOOM);
    const vw = fw / cur.scale;
    const vh = fh / cur.scale;
    const nw = fw / scale;
    const nh = fh / scale;
    const rect = svgRef.current?.getBoundingClientRect();
    // fraction of the viewport the anchor point sits at (default: center)
    const fx = rect && clientX != null ? (clientX - rect.left) / rect.width : 0.5;
    const fy = rect && clientY != null ? (clientY - rect.top) / rect.height : 0.5;
    applyView({
      scale,
      x: cur.x + fx * vw - fx * nw,
      y: cur.y + fy * vh - fy * nh,
    });
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    lastPointerType.current = e.pointerType;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (pointers.current.size === 1) dragging.current = false;
    // A second finger is always a pinch — capture both so the gesture
    // survives leaving the element. (Single pointers are only captured once
    // they cross the tap threshold, so plain taps still click regions.)
    if (pointers.current.size === 2) {
      for (const id of pointers.current.keys()) {
        try {
          svgRef.current?.setPointerCapture(id);
        } catch {
          /* pointer may already be up */
        }
      }
      dragging.current = true;
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pts = pointers.current;
    const prev = pts.get(e.pointerId);
    if (!prev) return;

    if (pts.size === 1) {
      const moved = Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY);
      if (!dragging.current && moved > 8) {
        dragging.current = true;
        try {
          svgRef.current?.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (dragging.current && (viewRef.current.scale > 1 || framed)) {
        const rect = svgRef.current?.getBoundingClientRect();
        if (rect) {
          const cur = viewRef.current;
          const vw = fw / cur.scale;
          const vh = fh / cur.scale;
          applyView({
            ...cur,
            x: cur.x - ((e.clientX - prev.x) * vw) / rect.width,
            y: cur.y - ((e.clientY - prev.y) * vh) / rect.height,
          });
        }
      }
      pts.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
    } else if (pts.size === 2) {
      const [idA, idB] = [...pts.keys()];
      const a = pts.get(idA)!;
      const b = pts.get(idB)!;
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      pts.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
      const a2 = pts.get(idA)!;
      const b2 = pts.get(idB)!;
      const after = Math.hypot(a2.x - b2.x, a2.y - b2.y);
      if (before > 0 && after > 0) {
        zoomBy(after / before, (a2.x + b2.x) / 2, (a2.y + b2.y) / 2);
      }
    }
  };

  const onPointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    // dragging stays set until the trailing click is suppressed
  };

  // Browsers emulate mouseenter/focus on tap, which would skip the
  // tap-to-preview step — so hover-in ignores touch (pointerdown has already
  // recorded the pointer type by the time these fire).
  const hoverIn = (id: string) => {
    if (lastPointerType.current === 'touch') return;
    setTapPreview(false);
    setHovered(id);
  };
  const hoverOut = (id: string) => setHovered((cur) => (cur === id ? null : cur));

  /** Mouse/keyboard activates a region immediately; on touch the first tap
   * opens its preview tip and a second tap on the same region activates. */
  const tapOrActivate = (id: string, activate: () => void) => {
    if (lastPointerType.current === 'touch') {
      if (hovered !== id) {
        setTapPreview(true);
        setHovered(id);
        return;
      }
      setHovered(null);
    }
    activate();
  };

  const hoveredArea = hovered ? areaById.get(hovered) : null;
  const hoveredZone = hovered && !hoveredArea ? zones?.get(hovered) : null;
  const hoveredNode = hovered ? mapNode(hovered) : null;
  const hoveredState = hoveredArea ? areaProgress(hoveredArea, state, denRaids, openUnlocks?.[hoveredArea.id]).node : null;

  const vw = fw / view.scale;
  const vh = fh / view.scale;
  const zoomed = view.scale > 1.001;
  // a framed map drags at normal size too
  const pannable = zoomed || framed;
  const home = homeView();
  const atHome = Math.abs(view.scale - home.scale) < 0.001 && Math.abs(view.x - home.x) < 1 && Math.abs(view.y - home.y) < 1;
  const tipVisible =
    hoveredNode &&
    hoveredNode.x + hoveredNode.w / 2 >= view.x &&
    hoveredNode.x + hoveredNode.w / 2 <= view.x + vw &&
    hoveredNode.y + hoveredNode.h / 2 >= view.y &&
    hoveredNode.y + hoveredNode.h / 2 <= view.y + vh;
  // clamp horizontally so edge-region tips (max-width 220px, centered) never
  // spill outside the map container on narrow phones
  const tipStyle = hoveredNode
    ? {
        left: `clamp(110px, ${(((hoveredNode.x + hoveredNode.w / 2) - view.x) / vw) * 100}%, calc(100% - 110px))`,
        top: `${((hoveredNode.y - view.y) / vh) * 100}%`,
      }
    : undefined;

  return (
    <div className="route-map">
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${vw} ${vh}`}
        className={`route-map-svg${bgOk ? '' : ' route-map-no-bg'}${pannable ? ' route-map-zoomed' : ''}`}
        // When the map can pan (zoomed, or a framed map like Galar), one finger
        // pans it, so claim all touches; otherwise let vertical swipes keep
        // scrolling the page (pinch still reaches us).
        style={{ aspectRatio: `${fw} / ${fh}`, touchAction: pannable ? 'none' : 'pan-y' }}
        role="img"
        aria-label={map.ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={() => {
          // keyboard navigation after a tap: focus tips come back
          lastPointerType.current = 'key';
        }}
        onClickCapture={(e) => {
          if (dragging.current) {
            e.preventDefault();
            e.stopPropagation();
            dragging.current = false;
          }
        }}
      >
        {/* optional image backdrop (see lib/maps / public/maps) */}
        {bgOk && (
          <image
            href={map.backdropSrc}
            x={0}
            y={0}
            width={w}
            height={h}
            preserveAspectRatio="xMidYMid slice"
            onError={() => setBgOk(false)}
          />
        )}

        {/* connector paths — only when there's no backdrop of its own */}
        {!bgOk &&
          map.edges.map(([from, to]) => {
            const a = mapNode(from);
            const b = mapNode(to);
            if (!a || !b) return null;
            return (
              <line
                key={`${from}-${to}`}
                className="route-edge"
                x1={a.x + a.w / 2}
                y1={a.y + a.h / 2}
                x2={b.x + b.w / 2}
                y2={b.y + b.h / 2}
              />
            );
          })}

        {/* area regions — blend with the art at rest, highlight on hover */}
        {map.nodes.map((node) => {
          const area = areaById.get(node.id);
          if (!area) {
            // Zone node (PLA): stands for a group of sub-areas — clicking it
            // browses the zone in the list below instead of resolving.
            const zone = zones?.get(node.id);
            if (!zone || !onSelectZone) return null;
            const done = zone.total > 0 && zone.resolved >= zone.total;
            return (
              <g
                key={node.id}
                className={`route-region-g route-region-zone route-region-${done ? 'caught' : 'available'}`}
                tabIndex={0}
                role="button"
                aria-label={`${zone.name} — browse ${zone.total} areas (${zone.resolved} resolved)`}
                onMouseEnter={() => hoverIn(node.id)}
                onMouseLeave={() => hoverOut(node.id)}
                onFocus={() => hoverIn(node.id)}
                onBlur={() => hoverOut(node.id)}
                onClick={() => tapOrActivate(node.id, () => onSelectZone(node.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectZone(node.id);
                  }
                }}
              >
                <rect className="route-region" x={node.x} y={node.y} width={node.w} height={node.h} rx={10} />
                <g className="route-region-badge" transform={`translate(${node.x + node.w - 26} ${node.y + 14})`}>
                  <rect x={-22} y={-11} width={46} height={22} rx={11} className="route-zone-count-bg" />
                  <text y={4.5} fontSize={13}>{`${zone.resolved}/${zone.total}`}</text>
                </g>
              </g>
            );
          }
          const progress = areaProgress(area, state, denRaids, openUnlocks?.[area.id]);
          const st = progress.node;
          // any unlocked area is clickable — available opens the encounter
          // picker, a resolved one opens its outcome + reset.
          const interactive = st !== 'locked';
          const badge = progress.encounter ? OUTCOME_GLYPH[progress.encounter] : st === 'rolled' ? '🎲' : undefined;
          // "up next" glow: the sliding frontier window on normal maps, or every
          // unresolved node on busy-backdrop maps (Grand Underground) so they're
          // findable.
          const upNext = map.highlightAllNodes ? st === 'available' : frontier.has(area.id);
          return (
            <g
              key={node.id}
              className={`route-region-g route-region-${st}${upNext ? ' route-region-frontier' : ''}`}
              tabIndex={interactive ? 0 : -1}
              role={interactive ? 'button' : undefined}
              aria-label={`${area.name}${interactive ? ' — resolve encounter' : ` (${st})`}`}
              onMouseEnter={() => hoverIn(node.id)}
              onMouseLeave={() => hoverOut(node.id)}
              onFocus={() => hoverIn(node.id)}
              onBlur={() => hoverOut(node.id)}
              onClick={() => interactive && tapOrActivate(node.id, () => onSelect(node.id))}
              onKeyDown={(e) => {
                if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelect(node.id);
                }
              }}
            >
              <rect className="route-region" x={node.x} y={node.y} width={node.w} height={node.h} rx={10} />
              {/* no artwork to read the place from → name the box */}
              {!bgOk && (
                <text className="route-region-label" x={node.x + node.w / 2} y={node.y + node.h / 2 + 4} textAnchor="middle" fontSize={13}>
                  {area.name}
                </text>
              )}
              {badge && (
                <g className="route-region-badge" transform={`translate(${node.x + node.w - 12} ${node.y + 12})`}>
                  <circle r={11} />
                  <text y={4.5} fontSize={st === 'rolled' ? 11 : 14}>{badge}</text>
                </g>
              )}
              {/* raid slot (raid-encounters rule): ☆ still to do, ★ caught, ✕ lost, – skipped */}
              {progress.raid && (
                <g className={`route-region-badge route-raid-badge route-raid-${progress.raid}`} transform={`translate(${node.x + 12} ${node.y + node.h - 12})`}>
                  <circle r={10} />
                  <text y={4.5} fontSize={13}>{RAID_GLYPH[progress.raid]}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      <div className="route-map-controls" role="group" aria-label="Map zoom">
        <button type="button" aria-label="Zoom in" disabled={view.scale >= MAX_ZOOM} onClick={() => zoomBy(1.6)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" disabled={!zoomed} onClick={() => zoomBy(1 / 1.6)}>
          −
        </button>
        <button
          type="button"
          aria-label="Reset view"
          title={framed ? 'Back to the up-next area' : 'Show the whole map'}
          disabled={atHome}
          onClick={() => applyView(home)}
        >
          ⛶
        </button>
      </div>

      <ul className="route-map-legend" aria-label="Map legend">
        <li>
          <span className="rlg-swatch rlg-frontier" aria-hidden="true" /> Up next
        </li>
        <li>
          <span className="rlg-swatch rlg-available" aria-hidden="true" /> Available
        </li>
        <li>
          <span className="rlg-swatch rlg-caught" aria-hidden="true">
            ✓
          </span>{' '}
          Caught
        </li>
        <li>
          <span className="rlg-swatch rlg-failed" aria-hidden="true">
            ✕
          </span>{' '}
          Fled / fainted
        </li>
        <li>
          <span className="rlg-swatch rlg-skipped" aria-hidden="true">
            –
          </span>{' '}
          Skipped
        </li>
        {state.ruleset.rules['random-encounter-roll']?.enabled && (
          <li>
            <span className="rlg-swatch rlg-rolled" aria-hidden="true">
              🎲
            </span>{' '}
            Rolled, not caught yet
          </li>
        )}
        {state.ruleset.rules['raid-encounters']?.enabled && (
          <>
            <li>
              <span className="rlg-swatch rlg-partial" aria-hidden="true" /> Partly done (raid or extra encounter left)
            </li>
            <li>
              <span className="rlg-swatch rlg-raid" aria-hidden="true">
                ☆
              </span>{' '}
              Raid to do · ★ raid caught
            </li>
          </>
        )}
      </ul>

      {hoveredArea && hoveredNode && tipVisible && (
        <div className="route-tip" style={tipStyle}>
          <div className="route-tip-head">
            <strong>{hoveredArea.name}</strong>
            <span className={`route-tip-state route-tip-${hoveredState}`}>{hoveredState ? (STATE_LABEL[hoveredState] ?? hoveredState) : null}</span>
          </div>
          <div className="route-tip-sprites">
            {previewSpecies(hoveredArea, version)
              .slice(0, 12)
              .map((e) => (
                <span key={e.species} className="route-tip-mon" title={`${e.species}${e.rate != null ? ` — ${e.rate}%` : ''}`}>
                  <SpriteImg species={e.species} size={32} />
                  {e.rate != null && <span className="route-tip-rate">{e.rate}%</span>}
                </span>
              ))}
            {previewSpecies(hoveredArea, version).length === 0 && (
              <span className="muted">No wild encounters</span>
            )}
          </div>
          {(hoveredState === 'available' || hoveredState === 'rolled' || hoveredState === 'partial') && (
            <div className="route-tip-cta">{tapPreview ? 'Double-tap to resolve encounter' : 'Click to resolve encounter'}</div>
          )}
        </div>
      )}

      {hoveredZone && hoveredNode && tipVisible && (
        <div className="route-tip" style={tipStyle}>
          <div className="route-tip-head">
            <strong>{hoveredZone.name}</strong>
            <span className="route-tip-state">
              {hoveredZone.resolved}/{hoveredZone.total} areas
            </span>
          </div>
          <div className="route-tip-cta">
            {tapPreview ? "Double-tap to browse this zone's areas" : "Click to browse this zone's areas"}
          </div>
        </div>
      )}
    </div>
  );
}
