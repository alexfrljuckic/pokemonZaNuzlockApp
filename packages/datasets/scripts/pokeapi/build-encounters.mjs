#!/usr/bin/env node
// Builds a game's wild encounter tables from PokeAPI (games PokeAPI covers:
// Gen 1–7; later games use scripts/serebii/build.mjs).
//
//   node scripts/pokeapi/build-encounters.mjs <game> [--write] [--check] [--prune]
//
// One dataset area per PokeAPI *location* (one location name = one first
// encounter); its sub-areas (cave floors) merge in. Per (species, method,
// version): the headline rate is the best (sub-area, source method) table's
// summed slot chance, levels
// span every slot. Encounters merge into the dataset like the Serebii tool
// (refresh in place, keep curated slots unless --prune); new areas are created
// in PokeAPI's region order, which follows the game's progression.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchJson } from './fetch.mjs';
import { mergeEncounters } from '../lib/merge.mjs';
import { aggregateLocation } from './aggregate.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const args = process.argv.slice(2);
const gameId = args.find((a) => !a.startsWith('--'));
const flag = (n) => args.includes(`--${n}`);
const config = gameId && (await import(`./games/${gameId}.mjs`).catch(() => null))?.default;
if (!config) {
  console.error('usage: node scripts/pokeapi/build-encounters.mjs <game> [--write] [--check] [--prune]');
  process.exit(2);
}

const API = 'https://pokeapi.co/api/v2';
const datasetPath = join(root, 'games', config.datasetFile);
const dataset = existsSync(datasetPath) ? JSON.parse(readFileSync(datasetPath, 'utf8')) : null;
if (!dataset) {
  console.error(`${config.datasetFile} doesn't exist yet — create its skeleton first (gameId, name, versions, mechanics…).`);
  process.exit(2);
}
const englishName = (names, fallback) => names?.find((n) => n.language.name === 'en')?.name ?? fallback;

const region = await fetchJson(`${API}/region/${config.region}`);
const built = []; // { id, name, kind, encounters }
for (const locRef of region.locations) {
  if (config.skipLocations.includes(locRef.name)) continue;
  const loc = await fetchJson(locRef.url);
  const areaDocs = [];
  for (const areaRef of loc.areas) areaDocs.push(await fetchJson(areaRef.url));
  const encounters = aggregateLocation(areaDocs, config);
  if (!encounters.length) continue;
  built.push({ id: config.areaId(loc.name), name: englishName(loc.names, loc.name), kind: config.kindOf(loc.name), encounters });
}

// ── merge + report ──────────────────────────────────────────────────────
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let changed = 0;
let created = 0;
for (const b of built) {
  const existing = dataset.areas.find((a) => a.id === b.id);
  if (!existing) {
    created++;
    console.log(`  + ${b.id} (${b.name}): ${b.encounters.length} slots`);
    dataset.areas.push({ id: b.id, name: b.name, unlockAfter: null, tags: [b.kind], encounters: b.encounters });
    continue;
  }
  const merged = mergeEncounters(existing.encounters, b.encounters, flag('prune'));
  if (!sameJson(existing.encounters, merged)) {
    changed++;
    console.log(`  ~ ${b.id}: ${existing.encounters.length} → ${merged.length} slots`);
    existing.encounters = merged;
  }
}
console.log(`PokeAPI ${config.id}: ${built.length} encounter locations · ${created} new · ${changed} changed`);
if (flag('write')) {
  writeFileSync(datasetPath, `${JSON.stringify(dataset, null, 2)}\n`);
  console.log(`Wrote ${config.datasetFile}. Run \`npm run validate:datasets\` before committing.`);
} else if (flag('check') && (created || changed)) {
  process.exit(1);
}
