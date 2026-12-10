// PokeAPI location → dataset encounters (pure; unit-tested).
//
// `areaDocs` are a location's location-area documents (its sub-areas, e.g. cave
// floors). Per (species, dataset method):
// - rate: the best single table's summed slot chances — a table is one
//   (sub-area, version, PokeAPI method), because several PokeAPI methods can map
//   to one dataset method (three flower colours → 'flowers') and each is its own
//   100% table;
// - levels: span of every slot;
// - conditions.version when only some of the game's versions have it;
// - conditions.floor when the location has several NAMED floors and the
//   species isn't on all of them (BDSP convention).
// Methods missing from config.methods (hordes, gifts, statics…) and slots with
// a skipped condition (Friend Safari slots) are dropped.
export function aggregateLocation(areaDocs, config) {
  const acc = new Map();
  const floorsInLocation = new Set();
  for (const area of areaDocs) {
    const floor = config.floorOf(area.name);
    if (floor) floorsInLocation.add(floor);
    for (const pe of area.pokemon_encounters) {
      for (const vd of pe.version_details) {
        const version = vd.version.name;
        if (!config.versions.includes(version)) continue;
        for (const ed of vd.encounter_details) {
          const method = config.methods[ed.method.name];
          if (!method) continue;
          if (ed.condition_values.some((c) => config.skipConditionPrefixes.some((p) => c.name.startsWith(p)))) continue;
          const key = `${pe.pokemon.name}|${method}`;
          const a = acc.get(key) ?? { species: pe.pokemon.name, method, versions: new Set(), rate: new Map(), min: Infinity, max: -Infinity, floors: new Set() };
          a.versions.add(version);
          const table = `${area.name}|${version}|${ed.method.name}`;
          a.rate.set(table, (a.rate.get(table) ?? 0) + ed.chance);
          a.min = Math.min(a.min, ed.min_level);
          a.max = Math.max(a.max, ed.max_level);
          if (floor) a.floors.add(floor);
          acc.set(key, a);
        }
      }
    }
  }
  const encounters = [];
  for (const a of acc.values()) {
    const e = { species: a.species, methods: [a.method], rate: Math.min(100, Math.max(...a.rate.values())), levelMin: a.min, levelMax: a.max };
    const conditions = {};
    if (a.versions.size < config.versions.length) conditions.version = [...a.versions];
    if (floorsInLocation.size > 1 && a.floors.size && a.floors.size < floorsInLocation.size) conditions.floor = [...a.floors];
    if (Object.keys(conditions).length) e.conditions = conditions;
    encounters.push(e);
  }
  return encounters;
}
