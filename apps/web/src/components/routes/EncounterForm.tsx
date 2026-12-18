import { useState } from 'react';
import type { ClassifiedEncounter, EncounterSlot, RunState } from '@nuzlocke/engine';
import { typesFor } from '../../lib/speciesData';
import { tierBadge, tierHint } from '../../lib/undergroundTiers';
import { CatchFields, clampLevel } from '../CatchFields';
import { SpriteImg } from '../SpriteImg';
import { TypeBadges } from '../TypeBadge';

export type Outcome = 'caught' | 'failed' | 'skipped';

/** The active dupes-clause scope for a run ('evolution-line' | 'species'),
 * used to word the dimmed-card reason. undefined when the rule is off. */
export function dupesScope(state: RunState): string | undefined {
  const dupes = state.ruleset.rules['dupes-clause'];
  return dupes?.enabled ? String(dupes.params.scope ?? 'evolution-line') : undefined;
}

/** The four display buckets, rendered in this order; empty buckets are omitted.
 * A single species can appear in more than one bucket at its own per-bucket
 * rate (Psyduck: 2% walking + 30% surfing) — that's the whole point. */
type GroupKey = 'walking' | 'random' | 'surfing' | 'fishing' | 'tera' | 'other';
const GROUP_ORDER: GroupKey[] = ['walking', 'random', 'surfing', 'fishing', 'tera', 'other'];
const GROUP_LABEL: Record<GroupKey, string> = {
  walking: 'Walking',
  surfing: 'Surfing',
  fishing: 'Fishing',
  random: 'Random in grass',
  tera: 'Tera Pokémon',
  other: 'Other',
};

/** Map a raw dataset method slug to its display bucket. Anything not explicitly
 * walk/surf/rod (swarm, poke-radar, honey-tree, static, alpha, gift,
 * rock-smash, headbutt, …) lands in "Other". */
function groupForMethod(method: string): GroupKey {
  if (method === 'walk') return 'walking';
  if (method === 'surf') return 'surfing';
  if (method === 'old-rod' || method === 'good-rod' || method === 'super-rod' || method === 'fish') return 'fishing';
  // Sword/Shield: 'walk' = visible overworld spawns, 'grass' = random ("!") encounters
  if (method === 'grass') return 'random';
  // SV overworld Tera Pokémon: one fixed Pokémon per spot with a set Tera Type
  if (method === 'tera') return 'tera';
  return 'other';
}

/** One species within one group: keeps the per-sub-method rates so nothing is
 * merged away (e.g. Fishing → good-rod 55% · super-rod 40%). `unavailable` is
 * set (dupes reason) only when the species is excluded — dimmed but shown. */
type Period = 'morning' | 'day' | 'evening' | 'night';
const PERIODS: Period[] = ['morning', 'day', 'evening', 'night'];
const PERIOD_LABEL: Record<Period, string> = { morning: 'Morning', day: 'Day', evening: 'Evening', night: 'Night' };
// compact glyphs keep the chip to one line in the ~84px slot; full words go in
// the tooltip/aria label.
const PERIOD_ICON: Record<Period, string> = { morning: '🌅', day: '☀️', evening: '🌆', night: '🌙' };

type GroupEntry = {
  species: string;
  /** sub-method → its own rate, in first-seen order, within this group only */
  subMethods: { method: string; rate?: number }[];
  unavailable?: string;
  /** Grand Underground progression tier (BDSP hideaways), display-only. */
  tier?: number;
  /** time-of-day → spawn rate, for species that only appear (or appear at a
   * different rate) at certain times. A period absent here = doesn't spawn then. */
  byPeriod: Partial<Record<Period, number | undefined>>;
  /** true when any slot carried a time-of-day condition (else appears anytime). */
  hasTime: boolean;
  /** floor labels a FLOOR-RESTRICTED species is limited to (multi-floor caves).
   * Only set when the dataset tags the slot — species on every floor aren't
   * tagged, so a non-empty list always means "only on these floors". */
  floors: string[];
  /** wild level range across this species' slots in the group (min of mins,
   * max of maxs); undefined when no slot carries level data. */
  levelMin?: number;
  levelMax?: number;
  /** weather conditions a WEATHER-RESTRICTED species needs (e.g. ["cloudy"]).
   * Empty = appears in any weather. */
  weather: string[];
};

/** Concise floor-restriction label for a species card, or null when unrestricted.
 * e.g. ["b1f"] → "B1F", ["4f","5f"] → "4F/5F". */
export function floorChip(floors: string[]): string | null {
  if (!floors.length) return null;
  const seen = new Set<string>();
  const norm = floors
    .map((f) => f.trim().toUpperCase())
    .filter((f) => (seen.has(f) ? false : (seen.add(f), true)));
  return norm.join('/');
}

/** "Lv 24-27", or "Lv 27" when min==max, or null when no level data. */
export function levelLabel(min?: number, max?: number): string | null {
  if (min == null && max == null) return null;
  const lo = min ?? max!;
  const hi = max ?? min!;
  return lo === hi ? `Lv ${lo}` : `Lv ${lo}-${hi}`;
}

const WEATHER_LABEL: Record<string, string> = {
  // Legends: Arceus
  sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain', rainstorm: 'Rainstorm',
  snow: 'Snow', snowstorm: 'Snowstorm', fog: 'Fog', drought: 'Drought',
  // Sword / Shield (Wild Area)
  clear: 'Clear', overcast: 'Overcast', raining: 'Rain', thunderstorm: 'Thunderstorm',
  snowing: 'Snow', 'intense-sun': 'Harsh sun', sandstorm: 'Sandstorm', 'heavy-fog': 'Fog',
};
/** Display name for one weather id (e.g. 'intense-sun' → 'Harsh sun'). */
export const weatherLabel = (w: string) => WEATHER_LABEL[w] ?? w;

/** Weather-restriction label for a species card, or null when any-weather.
 * e.g. ["cloudy","snow"] → { text: "Cloudy/Snow", title: "Only in Cloudy/Snow" }. */
export function weatherChip(weather: string[]): { text: string; title: string } | null {
  if (!weather.length) return null;
  const words = weather.map((w) => WEATHER_LABEL[w] ?? w).join('/');
  return { text: words, title: `Only in ${words}` };
}

type Group = { key: GroupKey; label: string; entries: GroupEntry[] };

/** Time-of-day summary for a species card. null when it spawns anytime at one
 * rate (no time relevance). Otherwise a concise, icon-based label (full words in
 * `title`) — flagged `restricted` when the species is time-exclusive (can't be
 * caught at other times). */
export function timeChip(
  byPeriod: Partial<Record<Period, number | undefined>>,
  hasTime: boolean,
): { text: string; title: string; restricted: boolean } | null {
  if (!hasTime) return null;
  const present = PERIODS.filter((p) => byPeriod[p] != null);
  if (present.length === 0) return null;
  const rates = new Set(present.map((p) => byPeriod[p]));
  // appears every period at one rate → not actually time-relevant
  if (present.length === PERIODS.length && rates.size === 1) return null;
  const restricted = present.length < PERIODS.length;
  // group periods that share a rate, e.g. Morning+Night both 30%
  const byRate = new Map<number | undefined, Period[]>();
  for (const p of present) {
    const r = byPeriod[p];
    if (!byRate.has(r)) byRate.set(r, []);
    byRate.get(r)!.push(p);
  }
  const groups = [...byRate.entries()];
  const iconSeg = ([rate, ps]: [number | undefined, Period[]]) =>
    `${ps.map((p) => PERIOD_ICON[p]).join('')}${rate != null ? ` ${rate}%` : ''}`;
  const wordSeg = ([rate, ps]: [number | undefined, Period[]]) =>
    `${ps.map((p) => PERIOD_LABEL[p]).join('/')}${rate != null ? ` ${rate}%` : ''}`;
  const text = groups.map(iconSeg).join(' · ');
  const words = groups.map(wordSeg).join(' · ');
  return { text: restricted ? `only ${text}` : text, title: restricted ? `Only ${words}` : words, restricted };
}

/** Human-readable reason a species can't be caught, for the dimmed card's
 * label/tooltip/aria. Species-scope and evolution-line-scope read differently. */
function reasonText(reason: ClassifiedEncounter['reason'], scope: string | undefined): string {
  if (reason === 'dupes-clause') {
    return scope === 'species'
      ? 'Already caught this species — dupes clause'
      : 'Already have this evolution line — dupes clause';
  }
  if (reason === 'not-rolled') return 'Not your roll';
  return 'Unavailable';
}

/** Render a group's sub-method breakdown as compact text.
 *  - single walk/surf slot: just the rate ("30%")
 *  - fishing / multi sub-method: label each ("good-rod 55% · super-rod 40%") */
function subMethodLabel(key: GroupKey, subs: GroupEntry['subMethods']): string {
  const withRate = (m: string, r?: number) => (r != null ? `${m} ${r}%` : m);
  if (key === 'fishing' || key === 'other' || subs.length > 1) {
    return subs.map((s) => withRate(s.method, s.rate)).join(' · ');
  }
  // walking / surfing single slot — the group header already names the method,
  // so just show the rate.
  const only = subs[0];
  return only?.rate != null ? `${only.rate}%` : only?.method ?? '';
}

/** Bucket the classified pool into display groups. A species can land in
 * several groups; within a group its sub-methods keep their own rates. A
 * species is `unavailable` in a group only if EVERY slot feeding that group is
 * excluded — matching the per-species rule that any catchable slot keeps it
 * selectable. */
function groupEntries(pool: ClassifiedEncounter[], scope: string | undefined): Group[] {
  const acc = new Map<GroupKey, Map<string, GroupEntry & { available: boolean }>>();
  for (const { slot, available, reason } of pool) {
    for (const method of slot.methods) {
      const key = groupForMethod(method);
      let bucket = acc.get(key);
      if (!bucket) {
        bucket = new Map();
        acc.set(key, bucket);
      }
      const cur =
        bucket.get(slot.species) ??
        ({ species: slot.species, subMethods: [], available: false, unavailable: undefined, tier: slot.tier, byPeriod: {}, hasTime: false, floors: [], weather: [], levelMin: undefined, levelMax: undefined } as GroupEntry & {
          available: boolean;
        });
      // a Tera slot's "sub-method" reads as its Tera Type ("Tera Ghost")
      const label = method === 'tera' && slot.teraType ? `Tera ${slot.teraType[0].toUpperCase()}${slot.teraType.slice(1)}` : method;
      if (!cur.subMethods.some((s) => s.method === label)) {
        cur.subMethods.push({ method: label, rate: slot.rate });
      }
      // time-of-day: a slot with conditions.time spawns only in those periods;
      // no condition = spawns any time (fills all periods at this rate).
      const times = (slot.conditions?.time as Period[] | undefined) ?? PERIODS;
      if (slot.conditions?.time?.length) cur.hasTime = true;
      for (const p of times) if (cur.byPeriod[p] == null) cur.byPeriod[p] = slot.rate;
      // floor restriction (multi-floor caves): only tagged for restricted species.
      for (const f of (slot.conditions?.floor as string[] | undefined) ?? []) if (!cur.floors.includes(f)) cur.floors.push(f);
      // level range: widen to cover every slot feeding this group card.
      if (slot.levelMin != null) cur.levelMin = cur.levelMin == null ? slot.levelMin : Math.min(cur.levelMin, slot.levelMin);
      if (slot.levelMax != null) cur.levelMax = cur.levelMax == null ? slot.levelMax : Math.max(cur.levelMax, slot.levelMax);
      // weather restriction: a slot with conditions.weather needs those; union across slots.
      for (const w of (slot.conditions?.weather as string[] | undefined) ?? []) if (!cur.weather.includes(w)) cur.weather.push(w);
      if (available) cur.available = true;
      else if (cur.unavailable === undefined) cur.unavailable = reasonText(reason, scope);
      bucket.set(slot.species, cur);
    }
  }
  return GROUP_ORDER.filter((key) => acc.has(key)).map((key) => ({
    key,
    label: GROUP_LABEL[key],
    entries: [...acc.get(key)!.values()].map(({ species, subMethods, available, unavailable, tier, byPeriod, hasTime, floors, weather, levelMin, levelMax }) => ({
      species,
      subMethods,
      unavailable: available ? undefined : unavailable,
      tier,
      byPeriod,
      hasTime,
      floors,
      weather,
      levelMin,
      levelMax,
    })),
  }));
}

export function EncounterForm({
  pool,
  scope,
  gameId,
  onResolve,
  onSkip,
  preview = false,
  hint,
}: {
  /** Classified base pool: available species plus dupes-dimmed ones. */
  pool: ClassifiedEncounter[];
  /** dupes-clause scope ('evolution-line' | 'species') for reason wording. */
  scope?: string;
  /** the run's game — routes type lookups through per-game overrides (Radical
   * Red retypes some species). Optional; falls back to the global dex. */
  gameId?: string;
  onResolve: (species: string, outcome: Outcome, nickname?: string, level?: number, shiny?: boolean) => void;
  /** Shown as a "Skip route" affordance when every species is dimmed. */
  onSkip?: () => void;
  /** Read-only roster view: shows every possible species in the area (with
   * levels/time/weather) but no selection or catch controls. Used to preview
   * the candidates alongside the open-world encounter roll. */
  preview?: boolean;
  /** heading over the list (defaults by mode) */
  hint?: string;
}) {
  const groups = groupEntries(pool, scope);
  // Show the time-of-day key only when some spawn here is time-gated, so the
  // legend doesn't clutter areas (or games) with no day/night differences.
  const showTimeLegend = groups.some((g) => g.entries.some((e) => timeChip(e.byPeriod, e.hasTime) !== null));
  // First selectable species across groups, in group order.
  const firstAvailable =
    groups.flatMap((g) => g.entries).find((e) => !e.unavailable)?.species ?? '';
  const allDimmed = groups.length > 0 && !firstAvailable;
  const [picked, setPicked] = useState(firstAvailable);
  // Never submit a species that isn't selectable now (pool changed under us,
  // e.g. a roll or a new dupe): fall back to the first selectable one.
  const selectable = new Set(groups.flatMap((g) => g.entries).filter((e) => !e.unavailable).map((e) => e.species));
  const species = selectable.has(picked) ? picked : firstAvailable;
  const setSpecies = setPicked;
  const [nickname, setNickname] = useState('');
  const [level, setLevel] = useState('5');
  const [shiny, setShiny] = useState(false);

  return (
    <div className="encounter-form">
      <p className="encounter-hint">{hint ?? (preview ? 'Possible encounters here:' : 'Tap what you encountered:')}</p>
      {showTimeLegend && (
        <div className="encounter-legend" aria-label="Time-of-day key">
          {PERIODS.map((p) => (
            <span key={p} className="encounter-legend-item">
              <span aria-hidden="true">{PERIOD_ICON[p]}</span> {PERIOD_LABEL[p]}
            </span>
          ))}
        </div>
      )}
      {groups.map((group) => (
        <div className="encounter-group" key={group.key}>
          <span className="encounter-group-label muted">{group.label}</span>
          <div className="encounter-grid">
            {group.entries.map((entry) => {
              const disabled = Boolean(entry.unavailable);
              const rateLabel = subMethodLabel(group.key, entry.subMethods);
              const time = timeChip(entry.byPeriod, entry.hasTime);
              const selected = entry.species === species;
              const tierLabel = tierBadge(entry.tier);
              const floorLabel = floorChip(entry.floors);
              const lvl = levelLabel(entry.levelMin, entry.levelMax);
              const wx = weatherChip(entry.weather);
              const title = disabled
                ? `${entry.species} — ${entry.unavailable}`
                : `${entry.species} (${group.label}${rateLabel ? ` · ${rateLabel}` : ''}${time ? ` · ${time.title}` : ''})`;
              const inner = (
                <>
                  <SpriteImg species={entry.species} size={72} shiny={shiny} />
                  <span className="encounter-slot-name">{entry.species}</span>
                  <TypeBadges types={typesFor(entry.species, gameId)} />
                  {tierLabel && (
                    <span className="encounter-slot-tier" title={tierHint(entry.tier) ?? undefined}>
                      {tierLabel}
                    </span>
                  )}
                  {floorLabel && (
                    <span className="encounter-slot-floor" title={`Only found on ${floorLabel}`}>
                      {floorLabel}
                    </span>
                  )}
                  {/* a dimmed slot (not your roll, dupe, …) still shows its
                      rate / time / level / weather — the tag is added, not swapped in */}
                  {disabled && <span className="encounter-slot-unavailable-tag muted">{entry.unavailable}</span>}
                  {time ? (
                    // time-varying / time-exclusive: the chip carries the per-period
                    // rates, so it replaces the plain rate line
                    <span
                      className={`encounter-slot-time${time.restricted ? ' encounter-slot-time-only' : ''}`}
                      title={time.title}
                    >
                      {time.text}
                    </span>
                  ) : (
                    rateLabel && <span className="encounter-slot-method muted">{rateLabel}</span>
                  )}
                  {(lvl || wx) && (
                    <span className="encounter-slot-meta">
                      {lvl && <span className="encounter-slot-level muted">{lvl}</span>}
                      {wx && (
                        <span className="encounter-slot-weather" title={wx.title}>
                          {wx.text}
                        </span>
                      )}
                    </span>
                  )}
                </>
              );
              // key is group-scoped so a species in two groups gets two cards
              const key = `${group.key}:${entry.species}`;
              const cls = `encounter-slot${selected && !preview ? ' selected' : ''}${disabled ? ' encounter-slot-unavailable' : ''}${preview ? ' encounter-slot-preview' : ''}`;
              // Preview mode is read-only: render a plain, non-interactive card
              // so the player can see what lives here before they roll.
              if (preview) {
                return (
                  <div key={key} className={cls} title={title} aria-label={`${entry.species}${time ? ` — ${time.title}` : ''}${lvl ? ` — ${lvl}` : ''}`}>
                    {inner}
                  </div>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  aria-disabled={disabled}
                  aria-label={
                    disabled
                      ? `${entry.species} — ${entry.unavailable}`
                      : `${entry.species} (${group.label})${floorLabel ? ` — only on ${floorLabel}` : ''}${time ? ` — ${time.title}` : ''}`
                  }
                  className={cls}
                  onClick={disabled ? undefined : () => setSpecies(entry.species)}
                  title={title}
                >
                  {inner}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!preview && (allDimmed ? (
        <div className="encounter-all-dimmed">
          <p className="muted">
            Every species that lives here is already part of your run — the dupes clause leaves nothing
            new to catch.
          </p>
          {onSkip && (
            <button className="secondary" onClick={onSkip}>
              Skip route
            </button>
          )}
        </div>
      ) : (
        <>
          <CatchFields
            species={species}
            nickname={nickname}
            onNickname={setNickname}
            level={level}
            onLevel={setLevel}
            shiny={shiny}
            onShiny={setShiny}
            className="encounter-fields"
          />
          <div className="encounter-actions">
            <button onClick={() => onResolve(species, 'caught', nickname || species, clampLevel(level), shiny)}>
              Caught
            </button>
            <button className="secondary" onClick={() => onResolve(species, 'failed')}>
              Failed
            </button>
            <button className="secondary" onClick={() => onResolve(species, 'skipped')}>
              Skipped
            </button>
          </div>
        </>
      ))}
    </div>
  );
}

/** Legacy helper retained for any caller that still passes a plain slot pool.
 * Prefer the classified pool + EncounterForm above. */
export function slotsToClassified(pool: EncounterSlot[]): ClassifiedEncounter[] {
  return pool.map((slot) => ({ slot, available: true }));
}
