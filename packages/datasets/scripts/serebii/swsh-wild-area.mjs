#!/usr/bin/env node
// Rebuilds Sword/Shield's WILD AREA zones (areas tagged 'wild-area', base game
// + both DLCs) from Serebii's Galar pages, with the encounter types split the
// way the game does: overworld ('walk', incl. "In the Sky"), random in grass
// ('grass'), berry trees, surfing (incl. wandering in water), fishing and
// "coming from underground" — each with Serebii's rate, level range, version
// and weather.
//
// Why: the original Wild Area data lumped every type into one 'walk' list with
// rates that matched neither Serebii nor Gamer Guides (e.g. Dappled Grove's
// Skwovet/Cherubi — berry-tree only in both sources — appeared as walking
// spawns). Routes are not touched (they already agree with Serebii).
//
//   node scripts/serebii/swsh-wild-area.mjs [--fetch] [--write]
//
// Curated 'max-raid' den slots are kept as they are.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPage, readCached } from './lib/cache.mjs';
import { parseSwshDens, parseSwshTables } from './lib/pokearth.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const flag = (n) => process.argv.includes(`--${n}`);
const path = join(root, 'games', 'swsh.json');
const d = JSON.parse(readFileSync(path, 'utf8'));
const known = new Set(Object.keys(JSON.parse(readFileSync(join(root, 'generated', 'species-data.json'), 'utf8')).types));

const SECTION_METHOD = {
  Overworld: 'walk',
  'In the Sky': 'walk',
  'Random in Grass': 'grass',
  'In the Water': 'surf',
  'In the Water - Wandering': 'surf',
  Fishing: 'fish',
  'Shake a Berry Tree': 'berry-tree',
  'Coming from Underground': 'underground',
  // the Wild Area's strong, high-level wandering Pokémon (e.g. Rolling Fields'
  // Onix): real catchable spawns, kept apart from the regular overworld table
  'Special Overworld Encounters': 'strong',
  // the Sharpedo that chases you on the open sea; Soothing Wetlands' swamp spawns
  Sharpedo: 'surf',
  Swamp: 'walk',
};
const METHOD_ORDER = ['walk', 'grass', 'surf', 'fish', 'berry-tree', 'underground', 'strong', 'max-raid'];
// dataset weather slugs, in the game's menu order ("Normal Weather" = clear)
const WEATHER = { 'Normal Weather': 'clear', Overcast: 'overcast', Raining: 'raining', Thunderstorm: 'thunderstorm', Snowing: 'snowing', Snowstorm: 'snowstorm', 'Intense Sun': 'intense-sun', Sandstorm: 'sandstorm', Fog: 'heavy-fog' };
const WEATHER_ORDER = Object.values(WEATHER);

const pageSlug = (a) => a.name.replace(/^(Wild Area|Isle of Armor|Crown Tundra):\s*/, '').replace(/’/g, "'").toLowerCase().replace(/ /g, '');
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Species slugs: reuse the slug the dataset already uses for that species/form,
// so dupes lines and sprites keep working; otherwise derive and check it exists.
const FORM_SUFFIX = /-(galar|alola|antique|standard|disguised|solo|ice|full-belly|amped|low-key|male|female|red-striped|blue-striped|east|west|midday|midnight|baile|average|phony)$/;
const existing = new Map(); // `${core}|${region}` → slug
for (const a of d.areas) for (const e of a.encounters) {
  let core = e.species;
  while (FORM_SUFFIX.test(core)) core = core.replace(FORM_SUFFIX, '');
  const region = /-(galar|alola)(-|$)/.exec(e.species)?.[1] ?? '';
  const key = `${norm(core)}|${region}`;
  if (!existing.has(key)) existing.set(key, e.species);
}
const unresolved = new Set();
// sprite suffixes that are a non-regional form
const SPRITE_FORM = { '550-b': 'basculin-blue-striped', '550': 'basculin-red-striped', '876-f': 'indeedee-female', '876': 'indeedee-male' };
function speciesFor(row) {
  if (SPRITE_FORM[row.sprite] && known.has(SPRITE_FORM[row.sprite])) return SPRITE_FORM[row.sprite];
  // Sinistea's -a sprite is its Antique form, not Alolan (same species slug)
  const region = row.dexSlug === 'sinistea' ? '' : ({ g: 'galar', a: 'alola' }[row.sprite.split('-')[1]] ?? '');
  const hit = existing.get(`${norm(row.dexSlug)}|${region}`);
  if (hit) return hit;
  const base = row.dexSlug.replace(/['.]/g, (c) => (c === '.' ? '-' : '')).replace(/-+$/, '');
  for (const cand of [region ? `${base}-${region}` : base, `${base}-${region}-standard`]) if (known.has(cand)) return cand;
  unresolved.add(`${row.dexSlug} (${row.sprite})`);
  return null;
}

const report = [];
let rebuilt = 0;
for (const area of d.areas) {
  if (!area.tags.includes('wild-area')) continue;
  const slug = pageSlug(area);
  const html = flag('fetch') ? await fetchPage('swsh', 'galar', slug, `https://www.serebii.net/pokearth/galar/${slug}.shtml`) : readCached('swsh', 'galar', slug);
  const rows = (html ? parseSwshTables(html) : []).filter((r) => SECTION_METHOD[r.section]);
  if (!rows.length) {
    report.push(`  ${area.id}: no Serebii wild tables — left as is`);
    continue;
  }
  // weathers the page lists per method (a method can exist in only some weathers)
  const pageWeathers = new Map();
  for (const r of rows) {
    const m = SECTION_METHOD[r.section];
    if (!pageWeathers.has(m)) pageWeathers.set(m, new Set());
    pageWeathers.get(m).add(WEATHER[r.weather] ?? 'all');
  }
  const acc = new Map();
  for (const r of rows) {
    const species = speciesFor(r);
    if (!species) continue;
    const method = SECTION_METHOD[r.section];
    const key = `${species}|${method}`;
    const a = acc.get(key) ?? { species, method, versions: new Set(), weatherRate: new Map(), min: Infinity, max: -Infinity, byVersion: new Map() };
    a.versions.add(r.version);
    const vr = a.byVersion.get(r.version) ?? [Infinity, -Infinity];
    a.byVersion.set(r.version, [Math.min(vr[0], r.level[0]), Math.max(vr[1], r.level[1])]);
    const w = WEATHER[r.weather] ?? 'all';
    a.weatherRate.set(w, Math.max(a.weatherRate.get(w) ?? 0, r.rate ?? 0));
    a.min = Math.min(a.min, r.level[0]);
    a.max = Math.max(a.max, r.level[1]);
    acc.set(key, a);
  }
  // Serebii sometimes records Sword and Shield at different level snapshots
  // (Isle of Armor levels scale with badges, e.g. Potbottom Desert: Sword 19-24,
  // Shield 10-15 for the same species). A shared species then gets the union,
  // so a version-exclusive slot recorded at the same per-version range as a
  // shared one gets that same union, keeping the zone consistent.
  const sharedRange = new Map();
  for (const a of acc.values()) {
    if (a.versions.size < 2) continue;
    for (const [v, [lo, hi]] of a.byVersion) sharedRange.set(`${a.method}|${v}|${lo}-${hi}`, [a.min, a.max]);
  }
  for (const a of acc.values()) {
    if (a.versions.size !== 1) continue;
    const [v] = a.versions;
    const hit = sharedRange.get(`${a.method}|${v}|${a.min}-${a.max}`);
    if (hit) [a.min, a.max] = hit;
  }
  const derived = [];
  for (const a of acc.values()) {
    const e = { species: a.species, methods: [a.method] };
    const rate = a.weatherRate.get('clear') ?? a.weatherRate.get('all') ?? Math.max(...a.weatherRate.values());
    if (rate) e.rate = rate;
    e.levelMin = a.min;
    e.levelMax = a.max;
    const conditions = {};
    if (a.versions.size === 1) conditions.version = [...a.versions];
    const all = pageWeathers.get(a.method);
    const inAll = a.weatherRate.has('all') || [...all].every((w) => a.weatherRate.has(w));
    if (!inAll) conditions.weather = WEATHER_ORDER.filter((w) => a.weatherRate.has(w));
    if (Object.keys(conditions).length) e.conditions = conditions;
    derived.push(e);
  }
  derived.sort((x, y) => METHOD_ORDER.indexOf(x.methods[0]) - METHOD_ORDER.indexOf(y.methods[0]) || (y.rate ?? 0) - (x.rate ?? 0));
  // Max Raid den species from the page's den tables (union of the zone's dens;
  // Sword/Shield-only where the two versions differ). Falls back to whatever
  // max-raid slots the area already had when the page lists no dens.
  const denRows = parseSwshDens(html);
  let raids = area.encounters.filter((e) => e.methods.includes('max-raid'));
  if (denRows.length) {
    const byDen = new Map();
    for (const r of denRows) {
      const species = speciesFor(r);
      if (!species) continue;
      (byDen.get(species) ?? byDen.set(species, new Set()).get(species)).add(r.version);
    }
    raids = [...byDen].map(([species, vs]) => ({
      species,
      methods: ['max-raid'],
      ...(vs.size === 1 ? { conditions: { version: [...vs] } } : {}),
    }));
  }
  const before = area.encounters.length - raids.length;
  const methods = [...new Set(derived.map((e) => e.methods[0]))].join('/');
  report.push(`  ${area.id}: ${before} → ${derived.length} slots (${methods})`);
  area.encounters = [...derived, ...raids];
  rebuilt++;
}
console.log(`Rebuilt ${rebuilt} Wild Area zones:`);
console.log(report.join('\n'));
if (unresolved.size) console.log(`Unresolved species (skipped): ${[...unresolved].join(', ')}`);
if (flag('write')) {
  writeFileSync(path, `${JSON.stringify(d, null, 2)}\n`);
  console.log('Wrote swsh.json — run validate:datasets and the tests.');
}
