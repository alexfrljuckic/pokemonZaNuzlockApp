#!/usr/bin/env node
// Adds wild level ranges to Sword/Shield's existing encounter slots from
// Serebii's Galar pages — ENRICHMENT ONLY: species, methods, rates, weather and
// version conditions are left exactly as they are; only levelMin/levelMax are
// set. (The SwSh tables were curated before the encounter pipeline existed, so
// this deliberately doesn't rebuild them.)
//
//   node scripts/serebii/swsh-levels.mjs [--fetch] [--write]
//
// Pages are cached like build.mjs (.cache/serebii/swsh/galar/<slug>.html).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPage, readCached } from './lib/cache.mjs';
import { parseSwshTables } from './lib/pokearth.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const flag = (n) => process.argv.includes(`--${n}`);
const path = join(root, 'games', 'swsh.json');
const d = JSON.parse(readFileSync(path, 'utf8'));

// Serebii section → our method(s)
const SECTION_METHOD = {
  Overworld: 'walk',
  'In the Sky': 'walk',
  'Random in Grass': 'grass',
  'In the Water': 'surf',
  'In the Water - Wandering': 'surf',
  Fishing: 'fish',
  'Shake a Berry Tree': 'berry-tree',
  'Coming from Underground': 'underground',
};
const WEATHER = { Overcast: 'overcast', Raining: 'raining', Thunderstorm: 'thunderstorm', Snowing: 'snowing', Snowstorm: 'snowstorm', 'Intense Sun': 'intense-sun', Sandstorm: 'sandstorm', Fog: 'heavy-fog' };
const REGIONAL = { g: 'galar', a: 'alola' };

/** Serebii page slug: the area name without its region prefix, apostrophes kept. */
const pageSlug = (a) => a.name.replace(/^(Wild Area|Isle of Armor|Crown Tundra):\s*/, '').replace(/’/g, "'").toLowerCase().replace(/ /g, '');
// Name matching: compare letters+digits only ("mimejr." ↔ mime-jr, "nidoranf" ↔
// nidoran-f, "mr.mime" + -g sprite ↔ mr-mime-galar), after stripping the
// dataset's form suffixes. Regional forms must agree on both sides.
const FORM_SUFFIX = /-(galar|alola|standard|zen|east|west|blue-striped|red-striped|white-striped|male|female|midnight|midday|dusk|heat|wash|frost|fan|mow|antique|phony|small|average|large|super|disguised|solo|ice|full-belly|amped|low-key|baile|plumage)$/;
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function sameSpecies(row, species) {
  let core = species;
  while (FORM_SUFFIX.test(core)) core = core.replace(FORM_SUFFIX, '');
  if (norm(core) !== norm(row.dexSlug)) return false;
  const region = REGIONAL[row.sprite.split('-')[1]];
  const speciesRegion = /-(galar|alola)(-|$)/.exec(species)?.[1];
  return (region ?? null) === (speciesRegion ?? null);
}

let filled = 0;
let total = 0;
const noPage = [];
const unmatched = [];
const fallback = []; // matched by species only (method/weather didn't line up)
for (const area of d.areas) {
  if (!area.encounters.length) continue;
  const slug = pageSlug(area);
  const html = flag('fetch') ? await fetchPage('swsh', 'galar', slug, `https://www.serebii.net/pokearth/galar/${slug}.shtml`) : readCached('swsh', 'galar', slug);
  const rows = html ? parseSwshTables(html) : [];
  if (!rows.length) noPage.push(area.id);
  // The page part this area's curated slots describe: the one whose rows match
  // the most slots by species + exact rate (Route 2's data is its main area).
  const score = new Map();
  for (const slot of area.encounters) {
    for (const r of rows) if (slot.rate != null && r.rate === slot.rate && sameSpecies(r, slot.species)) score.set(r.part, (score.get(r.part) ?? 0) + 1);
  }
  const mainPart = [...score].sort((x, y) => y[1] - x[1])[0]?.[0];
  for (const slot of area.encounters) {
    // raid-den slots: their levels come from the den tables, not wild ones
    if (slot.methods.includes('max-raid')) continue;
    total++;
    const versions = slot.conditions?.version ?? ['sword', 'shield'];
    const weathers = slot.conditions?.weather;
    const wildRows = rows.filter((r) => SECTION_METHOD[r.section] && versions.includes(r.version) && sameSpecies(r, slot.species));
    let hits = wildRows.filter((r) => slot.methods.includes(SECTION_METHOD[r.section]) && (!weathers || weathers.includes(WEATHER[r.weather])));
    // A page can describe several parts of an area (Route 2: Main Area, Lake,
    // Lakeside) at very different levels. The curated slot carries its spawn
    // rate, so prefer the rows with that exact rate — that's the right part.
    if (slot.rate != null && hits.some((r) => r.rate === slot.rate)) hits = hits.filter((r) => r.rate === slot.rate);
    if (mainPart != null && hits.some((r) => r.part === mainPart)) hits = hits.filter((r) => r.part === mainPart);
    // Fallback: same species in the same area under another wild section (the
    // Wild Area's level ranges are area-wide bands; method labels in the curated
    // data don't always line up with Serebii's sections)
    if (!hits.length && wildRows.length) {
      hits = wildRows;
      fallback.push(`${area.id}:${slot.species}/${slot.methods[0]}`);
    }
    if (!hits.length) {
      if (rows.length) unmatched.push(`${area.id}:${slot.species}/${slot.methods[0]}`);
      continue;
    }
    slot.levelMin = Math.min(...hits.map((r) => r.level[0]));
    slot.levelMax = Math.max(...hits.map((r) => r.level[1]));
    filled++;
  }
}
console.log(`levels for ${filled}/${total} wild slots (${fallback.length} via the same species elsewhere in the area)`);
if (flag('verbose') && fallback.length) console.log(`  method/weather mismatches vs Serebii: ${fallback.join(' ')}`);
if (noPage.length) console.log(`no Serebii table data for: ${noPage.join(', ')}`);
if (unmatched.length) {
  console.log(`${unmatched.length} slots without a matching Serebii row`);
  if (flag('verbose')) {
    const byArea = {};
    for (const u of unmatched) (byArea[u.split(':')[0]] ??= []).push(u.split(':')[1]);
    for (const [a, l] of Object.entries(byArea)) console.log(`  ${a} (${l.length}): ${l.join(' ')}`);
  }
}
if (flag('write')) {
  writeFileSync(path, `${JSON.stringify(d, null, 2)}\n`);
  console.log('Wrote swsh.json');
}
