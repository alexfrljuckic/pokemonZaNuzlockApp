// Legends: Arceus — rebuilt from Serebii's per-area spawn tables
// (https://www.serebii.net/pokearth/hisui/<area>.shtml). Every slot carries
// method, spawn rate, level range, time of day and weather.
// Serebii's method headings → dataset method. Space-time distortions, mass
// outbreaks and event spawns are mechanics, not area first-encounters, so they
// are deliberately excluded (see CLAUDE.md "domain invariants").
const METHODS = {
  'Standard Spawn': 'walk',
  'Standard Spawn - In Air': 'walk',
  Flying: 'walk',
  Swimming: 'surf',
  'Alpha Spawn': 'alpha',
  'Shaking Tree': 'shaking-tree',
  'Shaking Ore Deposits': 'in-ore',
  'Unown Spawn': 'walk',
};
const METHOD_ORDER = ['walk', 'surf', 'shaking-tree', 'in-ore', 'alpha'];
const TIMES = { Morning: 'morning', Day: 'day', Evening: 'evening', Night: 'night' };
const ALL_TIMES = ['morning', 'day', 'evening', 'night'];
const WEATHERS = { Sunny: 'sunny', Cloudy: 'cloudy', Rain: 'rain', Rainstorm: 'rainstorm', Snow: 'snow', Snowstorm: 'snowstorm', Fog: 'fog', Drought: 'drought' };

// Serebii sprite suffix → form. `-h` is the Hisuian form on every species except
// the ones special-cased here.
function speciesSlug(alt, suf) {
  if (alt === 'Unown') return 'unown';
  if (alt === 'Burmy') return 'burmy';
  if (alt === 'Wormadam') return { '': 'wormadam-plant', '-t': 'wormadam-trash', '-c': 'wormadam-sandy' }[suf] ?? null;
  const base = alt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (alt === 'Basculin' && suf === '-w') return 'basculin-white-striped';
  if (suf === '-h') return `${base}-hisui`;
  return base; // other suffixes (Shellos sea forms, …) collapse to the base species
}

export default {
  id: 'pla',
  layout: 'spawn-tables',
  datasetFile: 'pla.json',
  /** One region: the whole of Hisui. Pages live at <baseUrl><slug>.shtml. */
  regions: [
    {
      id: 'hisui',
      baseUrl: 'https://www.serebii.net/pokearth/hisui/',
      // "Arena's Approach" → "arena'sapproach"; our area id is the cache key.
      pageSlug: (area) => area.name.toLowerCase().replace(/\s+/g, ''),
      owns: () => true,
    },
  ],
  METHODS,
  speciesSlug,

  /** Serebii rows for one area page → dataset encounters. */
  buildEncounters(rows) {
    const agg = new Map(); // `${species}|${method}` → accumulator
    const unmapped = new Set();
    for (const r of rows) {
      const method = METHODS[r.method];
      if (!method) continue;
      const species = speciesSlug(r.alt, r.suf);
      if (!species) {
        unmapped.add(`${r.alt}${r.suf}`);
        continue;
      }
      const key = `${species}|${method}`;
      const a = agg.get(key) ?? { species, method, times: new Set(), weathers: new Set(), allDay: false, allWeather: false, slots: [] };
      agg.set(key, a);
      if (r.time === 'All Day') a.allDay = true;
      else if (TIMES[r.time]) a.times.add(TIMES[r.time]);
      if (r.weather === 'All Weather') a.allWeather = true;
      else if (WEATHERS[r.weather]) a.weathers.add(WEATHERS[r.weather]);
      if (r.level && r.rate !== null) a.slots.push([r.rate, r.level]);
    }
    const encounters = [];
    for (const a of agg.values()) {
      if (!a.slots.length) continue;
      // headline slot = highest rate (ties: higher level range)
      a.slots.sort((x, y) => y[0] - x[0] || y[1][0] - x[1][0] || y[1][1] - x[1][1]);
      const [rate, [levelMin, levelMax]] = a.slots[0];
      const conditions = {};
      if (!a.allDay && a.times.size && a.times.size !== ALL_TIMES.length) conditions.time = ALL_TIMES.filter((t) => a.times.has(t));
      if (!a.allWeather && a.weathers.size) conditions.weather = [...a.weathers].sort();
      const e = { species: a.species, methods: [a.method], rate: Math.round(rate * 100) / 100, levelMin, levelMax };
      if (Object.keys(conditions).length) e.conditions = conditions;
      encounters.push(e);
    }
    const rank = (e) => (METHOD_ORDER.includes(e.methods[0]) ? METHOD_ORDER.indexOf(e.methods[0]) : 9);
    encounters.sort((a, b) => rank(a) - rank(b) || b.rate - a.rate);
    return { encounters, unmapped: [...unmapped] };
  },
};
