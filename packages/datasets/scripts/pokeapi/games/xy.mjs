// Pokémon X / Y — wild encounters from PokeAPI (which, unlike later games,
// has full Gen 6 encounter data: per-version species, method, rate, levels).

// PokeAPI method → dataset method. Hordes are excluded by design (owner
// decision: a horde isn't a single first encounter), as are gifts/statics
// (those are specials) and berry-tree ambushes (Berry Fields only).
const METHODS = {
  walk: 'walk',
  surf: 'surf',
  'old-rod': 'old-rod',
  'good-rod': 'good-rod',
  'super-rod': 'super-rod',
  'rock-smash': 'rock-smash',
  'rough-terrain': 'rough-terrain',
  'yellow-flowers': 'flowers',
  'red-flowers': 'flowers',
  'purple-flowers': 'flowers',
  'ceiling-ambush': 'ambush',
  'ground-ambush': 'ambush',
  'rustling-bush-ambush': 'ambush',
  'trash-can-ambush': 'ambush',
  'sky-ambush': 'ambush',
};

/** Area kind from the location slug, for the dataset's area tags. */
function kindOf(slug) {
  if (/route-\d+/.test(slug)) return 'route';
  if (/cave|cavern|den|dungeon|victory-road/.test(slug)) return 'cave';
  if (/forest/.test(slug)) return 'forest';
  if (/town|village/.test(slug)) return 'town';
  if (/city/.test(slug)) return 'city';
  return 'landmark';
}

export default {
  id: 'xy',
  datasetFile: 'xy.json',
  region: 'kalos',
  versions: ['x', 'y'],
  methods: METHODS,
  // Locations that aren't wild-encounter areas in a nuzlocke sense. Friend
  // Safari: pools depend on other players' friend codes (owner decision: out).
  // Roaming birds + Berry Fields: modelled as specials / not an area.
  skipLocations: ['friend-safari', 'roaming-kalos', 'kalos-berry-fields'],
  skipConditionPrefixes: ['friend-safari-'],
  /** dataset area id: drop the "kalos-" prefix PokeAPI uses to disambiguate */
  areaId: (slug) => slug.replace(/^kalos-/, ''),
  kindOf,
  /** floor label for a sub-area, only where PokeAPI names the floor (Terminus
   * Cave); unnamed "unknown-area-NNN" sub-areas just merge into the location */
  floorOf: (areaSlug) => areaSlug.match(/-(\d+f|b\d+f)(?:-|$)/)?.[1] ?? null,
};
