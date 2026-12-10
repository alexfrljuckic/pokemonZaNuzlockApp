// Scarlet / Violet — species-per-area from Serebii's pokearth icon grids
// (https://www.serebii.net/pokearth/<region>/<area>.shtml) for base Paldea and
// both DLC regions. Serebii publishes NO per-species wild rates or levels for
// SV, so levels are per-area bands (BASE_LEVEL_BANDS below, approximate and
// hand-maintained) and every slot is a plain `walk`.
import { makeResolver } from '../lib/slugs.mjs';

// ── slug resolution ────────────────────────────────────────────────────────
// Serebii ids are dex*10+form. Multi-form species the datasets carry as ONE
// representative slug are mapped by display name.
const SHARED = {
  formById: {
    1941: 'wooper-paldea',
    1281: 'tauros-paldea-combat-breed',
    1282: 'tauros-paldea-blaze-breed',
    1283: 'tauros-paldea-aqua-breed',
    7450: 'lycanroc-midday',
    7451: 'lycanroc-midnight',
    // Dusk Lycanroc is an evolution-only form (Own Tempo Rockruff), not a wild spawn,
    // though Serebii lists it in the area grid — omit it rather than invent a slug.
    7452: null,
  },
  nameOverride: {
    Oricorio: 'oricorio-baile',
    Toxtricity: 'toxtricity-amped',
    Tatsugiri: 'tatsugiri-curly',
    Mimikyu: 'mimikyu-disguised',
    Eiscue: 'eiscue-ice',
    Indeedee: 'indeedee-male',
    Pyroar: 'pyroar-male',
    Basculin: 'basculin-red-striped',
    Maushold: 'maushold',
    Dudunsparce: 'dudunsparce',
    Palafin: 'palafin',
    Squawkabilly: 'squawkabilly-green-plumage',
    Meowstic: 'meowstic',
    Gimmighoul: 'gimmighoul',
  },
};
const KITAKAMI = {
  formById: { 5502: 'basculin-white-striped', 7413: 'oricorio-sensu' },
  nameOverride: { Ursaluna: 'ursaluna', Ogerpon: 'ogerpon', Morpeko: 'morpeko-full-belly' },
};
const TERARIUM = {
  formById: {
    5502: 'basculin-white-striped',
    7413: 'oricorio-sensu',
    // regional forms present in the Terarium
    271: 'sandshrew-alola', 371: 'vulpix-alola', 501: 'diglett-alola', 511: 'dugtrio-alola',
    791: 'slowpoke-galar', 881: 'grimer-alola', 891: 'muk-alola', 1031: 'exeggutor-alola', 2111: 'qwilfish-hisui',
    1030: 'exeggutor',
    // seasonal / multi-form species: species-data only carries the base form
    5850: 'deerling', 5851: 'deerling', 5852: 'deerling', 5853: 'deerling',
    5860: 'sawsbuck', 5861: 'sawsbuck', 5862: 'sawsbuck', 5863: 'sawsbuck',
    6780: 'meowstic', 6781: 'meowstic',
    8540: 'sinistea', 8541: 'sinistea',
    7740: 'minior-red-meteor', 7741: 'minior-red-meteor', 7742: 'minior-red-meteor',
    7743: 'minior-red-meteor', 7744: 'minior-red-meteor', 7745: 'minior-red-meteor', 7746: 'minior-red-meteor',
  },
  nameOverride: { Morpeko: 'morpeko-full-belly', Minior: 'minior-red-meteor' },
};

// ── version exclusivity (Serebii's Scarlet / Violet exclusives lists) ───────
const SCARLET = [
  'vulpix', 'ninetales', 'gligar', 'gliscor', 'larvitar', 'pupitar', 'tyranitar', 'cranidos', 'rampardos',
  'drifloon', 'drifblim', 'stunky', 'skuntank', 'deino', 'zweilous', 'hydreigon', 'skrelp', 'dragalge',
  'oranguru', 'cramorant', 'stonjourner', 'armarouge', 'great-tusk', 'scream-tail', 'brute-bonnet',
  'flutter-mane', 'slither-wing', 'sandy-shocks', 'roaring-moon', 'koraidon', 'walking-wake', 'gouging-fire',
  'raging-bolt', 'tauros-paldea-blaze-breed',
];
const VIOLET = [
  'sandshrew', 'sandslash', 'aipom', 'ambipom', 'misdreavus', 'mismagius', 'gulpin', 'swalot', 'bagon', 'shelgon',
  'salamence', 'shieldon', 'bastiodon', 'clauncher', 'clawitzer', 'passimian', 'morpeko-full-belly', 'dreepy',
  'drakloak', 'dragapult', 'eiscue-ice', 'ceruledge', 'iron-treads', 'iron-bundle', 'iron-hands', 'iron-jugulis',
  'iron-moth', 'iron-thorns', 'iron-valiant', 'miraidon', 'iron-leaves', 'iron-boulder', 'iron-crown',
  'tauros-paldea-aqua-breed',
];
// Base Paldea additionally lists the Alolan forms and the base-form Morpeko slug.
const PALDEA_SCARLET = ['vulpix-alola', 'ninetales-alola'];
const PALDEA_VIOLET = ['sandshrew-alola', 'sandslash-alola', 'morpeko'];

const versionSets = (extraScarlet = [], extraViolet = []) => ({
  scarlet: new Set([...SCARLET, ...extraScarlet]),
  violet: new Set([...VIOLET, ...extraViolet]),
});

// ── base Paldea wild level bands (approximate; not Serebii-sourced) ─────────
export const BASE_LEVEL_BANDS = {
  'south-province-area-one': [2, 7], 'south-province-area-two': [11, 15], 'south-province-area-three': [13, 17],
  'south-province-area-four': [16, 21], 'south-province-area-five': [25, 30], 'south-province-area-six': [36, 41],
  'east-province-area-one': [18, 23], 'east-province-area-two': [23, 28], 'east-province-area-three': [27, 32],
  'west-province-area-one': [18, 23], 'west-province-area-two': [33, 38], 'west-province-area-three': [24, 29],
  'north-province-area-one': [56, 61], 'north-province-area-two': [52, 57], 'north-province-area-three': [48, 53],
  'poco-path': [4, 8], 'cabo-poco': [2, 6], 'inlet-grotto': [10, 14], 'asado-desert': [28, 34],
  'dalizapa-passage': [20, 27], 'glaseado-mountain': [44, 52], 'casseroya-lake': [40, 47],
  'socarrat-trail': [54, 60], 'tagtree-thicket': [44, 50], 'alfornada-cavern': [42, 50],
  'south-paldean-sea': [12, 30], 'east-paldean-sea': [20, 35], 'west-paldean-sea': [20, 38], 'north-paldean-sea': [55, 62],
  'area-zero': [55, 67],
};

// ── DLC area metadata (new areas are created from this when missing) ────────
const area = (id, name, kind) => ({ id, name, kind });
const KITAKAMI_AREAS = {
  applehills: area('apple-hills', 'Apple Hills', 'open-zone'),
  chillingwaterhead: area('chilling-waterhead', 'Chilling Waterhead', 'open-zone'),
  crystalpool: area('crystal-pool', 'Crystal Pool', 'open-zone'),
  dreadedden: area('dreaded-den', 'Dreaded Den', 'cave'),
  fellhorngorge: area('fellhorn-gorge', 'Fellhorn Gorge', 'open-zone'),
  infernalpass: area('infernal-pass', 'Infernal Pass', 'open-zone'),
  kitakamihall: area('kitakami-hall', 'Kitakami Hall', 'open-zone'),
  kitakamiroad: area('kitakami-road', 'Kitakami Road', 'open-zone'),
  kitakamiwilds: area('kitakami-wilds', 'Kitakami Wilds', 'open-zone'),
  loyaltyplaza: area('loyalty-plaza', 'Loyalty Plaza', 'town'),
  mossfellconfluence: area('mossfell-confluence', 'Mossfell Confluence', 'open-zone'),
  mossuitown: area('mossui-town', 'Mossui Town', 'town'),
  onimountain: area('oni-mountain', 'Oni Mountain', 'mountain'),
  paradisebarrens: area('paradise-barrens', 'Paradise Barrens', 'open-zone'),
  // linked differently on Serebii's Kitakami index, so the first import missed it
  "reveler'sroad": area('revelers-road', "Reveler's Road", 'open-zone'),
  timelesswoods: area('timeless-woods', 'Timeless Woods', 'open-zone'),
  wistfulfields: area('wistful-fields', 'Wistful Fields', 'open-zone'),
};
const TERARIUM_AREAS = {
  blueberryacademy: area('blueberry-academy', 'Blueberry Academy', 'town'),
  centralplaza: area('central-plaza', 'Central Plaza', 'town'),
  savannabiome: area('savanna-biome', 'Savanna Biome', 'open-zone'),
  coastalbiome: area('coastal-biome', 'Coastal Biome', 'open-zone'),
  canyonbiome: area('canyon-biome', 'Canyon Biome', 'open-zone'),
  polarbiome: area('polar-biome', 'Polar Biome', 'open-zone'),
  chargestonecavern: area('chargestone-cavern', 'Chargestone Cavern', 'cave'),
  torchlitlabyrinth: area('torchlit-labyrinth', 'Torchlit Labyrinth', 'cave'),
};

// ── overworld Tera Pokémon (separate 'tera' slots) ──────────────────────────
// Serebii's wild Tera list names the area each one is in, with a fixed level
// and Tera Type. They become their OWN slots (method 'tera') — 41 of the 108
// aren't in the area's species grid at all, and the rest must stay separable
// from the species' ordinary spawn there for the 'tera-pokemon-count' rule.
const TERA_FORM_BY_SPRITE = { '128-p': 'tauros-paldea-combat-breed' };
const TERA_NAME = { mimikyu: 'mimikyu-disguised' };

const wildTera = {
  id: 'wild-tera',
  url: 'https://www.serebii.net/scarletviolet/wildteratypepokemon.shtml',
  /** rows (parseWildTera) → Map(areaId → slots); `ctx` resolves areas/versions. */
  build(rows, ctx) {
    const byArea = new Map();
    for (const r of rows) {
      const areaId = ctx.areaIdFor(r.region, r.slug);
      if (!areaId) {
        ctx.problem(`Tera ${r.dexSlug}: no dataset area for ${r.region}/${r.slug}`);
        continue;
      }
      const species = TERA_FORM_BY_SPRITE[r.sprite] ?? TERA_NAME[r.dexSlug] ?? r.dexSlug;
      if (!ctx.knownSpecies.has(species)) {
        ctx.problem(`Tera ${species} (${r.sprite}) is not in species-data`);
        continue;
      }
      const slot = { species, methods: ['tera'], levelMin: r.level, levelMax: r.level, teraType: r.teraType };
      const version = ctx.versionFor(r.region, species);
      if (version) slot.conditions = { version };
      if (!byArea.has(areaId)) byArea.set(areaId, []);
      const list = byArea.get(areaId);
      if (!list.some((s) => s.species === species)) list.push(slot);
    }
    return byArea;
  },
};

// ── Tera Raids ──────────────────────────────────────────────────────────────
// One page per star tier, each split into Paldea / Kitakami / Terarium.
// Raids aren't location-based (Serebii: "not in set locations … randomly placed
// throughout the region"), so pools are per region × tier, not per area.
// Sprite suffix → form; -a/-g are Alolan/Galarian EXCEPT Tauros (-a = Aqua).
const RAID_FORM_BY_SPRITE = {
  '194-p': 'wooper-paldea',
  '128-p': 'tauros-paldea-combat-breed', '128-b': 'tauros-paldea-blaze-breed', '128-a': 'tauros-paldea-aqua-breed',
  '550-w': 'basculin-white-striped',
  '745': 'lycanroc-midday', '745-m': 'lycanroc-midnight', '745-d': 'lycanroc-dusk',
  '849': 'toxtricity-amped', '849-l': 'toxtricity-low-key',
  '876': 'indeedee-male', '876-f': 'indeedee-female',
  '916-f': 'oinkologne-female',
  // forms species-data doesn't carry → the representative form (same typing)
  '978': 'tatsugiri-curly', '978-d': 'tatsugiri-curly', '978-s': 'tatsugiri-curly',
  '902-f': 'basculegion-male',
};
const RAID_NAME = {
  oricorio: 'oricorio-baile', eiscue: 'eiscue-ice', squawkabilly: 'squawkabilly-green-plumage',
  morpeko: 'morpeko-full-belly', mimikyu: 'mimikyu-disguised', minior: 'minior-red-meteor', basculegion: 'basculegion-male',
};
function raidSpecies(dexSlug, sprite, known) {
  if (RAID_FORM_BY_SPRITE[sprite]) return RAID_FORM_BY_SPRITE[sprite];
  const [, suffix] = sprite.split('-');
  const regional = { a: 'alola', g: 'galar' }[suffix];
  if (regional && known.has(`${dexSlug}-${regional}`)) return `${dexSlug}-${regional}`;
  return RAID_NAME[dexSlug] ?? dexSlug; // other suffixes (sea/female/cosmetic) → base species
}

const raids = {
  tierUrl: (stars) => `https://www.serebii.net/scarletviolet/teraraidbattles/${stars}star.shtml`,
  tiers: [1, 2, 3, 4, 5, 6],
  // Catch levels per tier (Serebii's tables; constant within a tier).
  // Highest tier by progress, from Serebii's unlock table: start 2★, 3 badges
  // 3★, 6 badges 4★, after the credits 5★, 6★ after Jacq's postgame raid quest
  // (not a tracked milestone → a checkbox on the raid rule).
  unlocks: [
    { stars: 2 },
    { stars: 3, gymsCleared: 3 },
    { stars: 4, gymsCleared: 6 },
    { stars: 5, afterAnyMilestone: ['finale-professor-sada', 'finale-professor-turo'] },
    { stars: 6, ruleParam: 'sixStar' },
  ],
  defaultRegion: 'paldea',
  regionByAreaTag: { 'dlc:teal-mask': 'kitakami', 'dlc:indigo-disk': 'terarium' },
  species: raidSpecies,
};

export default {
  id: 'sv',
  supplements: [wildTera],
  raids,
  layout: 'species-grid',
  datasetFile: 'sv.json',
  regions: [
    {
      id: 'paldea',
      baseUrl: 'https://www.serebii.net/pokearth/paldea/',
      resolver: makeResolver(SHARED),
      versions: versionSets(PALDEA_SCARLET, PALDEA_VIOLET),
      levelBands: BASE_LEVEL_BANDS,
      // existing dataset areas that are NOT DLC; page slug = area id
      pageSlug: (a) => a.id,
      owns: (a) => !a.tags.some((t) => t.startsWith('dlc:')),
    },
    {
      id: 'kitakami',
      baseUrl: 'https://www.serebii.net/pokearth/kitakami/',
      resolver: makeResolver(SHARED, KITAKAMI),
      versions: versionSets(),
      dlcTag: 'dlc:teal-mask',
      areas: KITAKAMI_AREAS,
      specials: [
        { id: 'ogerpon', type: 'gift', species: 'ogerpon', area: 'oni-mountain', conditions: { dlc: true } },
        { id: 'okidogi', type: 'static', species: 'okidogi', area: 'loyalty-plaza', conditions: { dlc: true } },
        { id: 'munkidori', type: 'static', species: 'munkidori', area: 'loyalty-plaza', conditions: { dlc: true } },
        { id: 'fezandipiti', type: 'static', species: 'fezandipiti', area: 'loyalty-plaza', conditions: { dlc: true } },
      ],
    },
    {
      id: 'terarium',
      baseUrl: 'https://www.serebii.net/pokearth/terarium/',
      resolver: makeResolver(SHARED, TERARIUM),
      versions: versionSets(),
      dlcTag: 'dlc:indigo-disk',
      areas: TERARIUM_AREAS,
      specials: [{ id: 'terapagos', type: 'static', species: 'terapagos', area: 'area-zero', conditions: { dlc: true } }],
    },
  ],
};
