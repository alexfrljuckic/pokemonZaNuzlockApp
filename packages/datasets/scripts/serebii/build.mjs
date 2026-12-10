#!/usr/bin/env node
// Rebuilds a game's wild encounter tables from Serebii "pokearth" pages.
//
//   node scripts/serebii/build.mjs <game> [--region=<id>] [--fetch] [--write] [--check]
//
//   <game>      pla | sv   (see ./games)
//   --fetch     download pages that aren't cached yet (otherwise cache only)
//   --write     apply the rebuilt encounters to the dataset
//   --prune     also DROP existing slots Serebii doesn't list (default: keep them)
//   --check     dry run that exits 1 when the dataset has drifted from Serebii
//   (default)   dry run: print what would change
//
// Merge semantics: a slot is keyed by (species, first method). Slots Serebii
// lists are refreshed in place; slots it does NOT list are kept, because the
// dataset legitimately holds hand-curated spawns Serebii's tables omit (e.g.
// PLA's mass-outbreak / shaking-tree / IGN-confirmed restorations — see
// 'encountersRevision'). Use --prune for a pure Serebii rebuild and review the
// diff before committing: it can delete curated data.
//
// Pages are cached in packages/datasets/.cache/serebii (gitignored), so re-runs
// are offline and deterministic. Only encounters (and DLC areas/specials for SV)
// are touched — hand-curated trainers, items, quests and milestones are preserved.
// See README.md for adding a game.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPage, readCached } from './lib/cache.mjs';
import { mergeEncounters, slotKey } from '../lib/merge.mjs';
import { parseRaidTier, parseSpawnTables, parseSpeciesGrid, parseWildTera } from './lib/pokearth.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url)))); // packages/datasets
const args = process.argv.slice(2);
const gameId = args.find((a) => !a.startsWith('--'));
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

if (!gameId) {
  console.error('usage: node scripts/serebii/build.mjs <game> [--region=<id>] [--fetch] [--write] [--check]');
  process.exit(2);
}

const config = (await import(`./games/${gameId}.mjs`).catch(() => null))?.default;
if (!config) {
  console.error(`No Serebii config for "${gameId}" — add games/${gameId}.mjs (see README.md).`);
  process.exit(2);
}

const datasetPath = join(root, 'games', config.datasetFile);
const dataset = JSON.parse(readFileSync(datasetPath, 'utf8'));
const knownSpecies = new Set(Object.keys(JSON.parse(readFileSync(join(root, 'generated/species-data.json'), 'utf8')).types));
const wantRegion = opt('region');

const html = (region, slug) =>
  flag('fetch') ? fetchPage(config.id, region.id, slug, `${region.baseUrl}${slug}.shtml`) : Promise.resolve(readCached(config.id, region.id, slug));

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const problems = { unresolved: new Set(), unmapped: new Set(), uncached: [] };
let keptCurated = 0; // existing slots Serebii doesn't list, preserved
const changes = []; // { areaId, before, after, created }
const addedSpecials = [];

/** Encounters for one page of a species-grid game. */
function gridEncounters(region, areaId, page) {
  const out = [];
  const seen = new Set();
  const band = region.levelBands?.[areaId];
  for (const { id, name } of parseSpeciesGrid(page)) {
    const species = region.resolver(id, name);
    if (species === null) continue; // form deliberately omitted
    if (!knownSpecies.has(species)) {
      problems.unresolved.add(`${name} (#${id}) → ${species}`);
      continue;
    }
    if (seen.has(species)) continue;
    seen.add(species);
    const e = { species, methods: ['walk'] };
    const version = region.versions.scarlet.has(species) ? ['scarlet'] : region.versions.violet.has(species) ? ['violet'] : null;
    if (version) e.conditions = { version };
    if (band) [e.levelMin, e.levelMax] = band;
    out.push(e);
  }
  return out;
}

// Supplements: extra slots from a whole-game page (e.g. SV's wild Tera list),
// merged into each area's derived slots before the merge with the dataset.
const SUPPLEMENT_PARSERS = { 'wild-tera': parseWildTera };
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const supplementSlots = new Map(); // areaId → slots
for (const sup of config.supplements ?? []) {
  const page = flag('fetch') ? await fetchPage(config.id, '_supplements', sup.id, sup.url) : readCached(config.id, '_supplements', sup.id);
  if (page === null) {
    problems.uncached.push(`_supplements/${sup.id}`);
    continue;
  }
  const regionById = new Map(config.regions.map((r) => [r.id, r]));
  const ctx = {
    knownSpecies,
    problem: (msg) => problems.unresolved.add(msg),
    // a supplement row names a pokearth region + page slug → our area id
    areaIdFor(regionId, slug) {
      const region = regionById.get(regionId);
      if (!region) return null;
      if (region.areas) return region.areas[slug]?.id ?? Object.values(region.areas).find((m) => norm(m.id) === norm(slug))?.id ?? null;
      return dataset.areas.find((a) => region.owns(a) && norm(region.pageSlug(a)) === norm(slug))?.id ?? null;
    },
    versionFor(regionId, species) {
      const v = regionById.get(regionId)?.versions;
      return v?.scarlet.has(species) ? ['scarlet'] : v?.violet.has(species) ? ['violet'] : null;
    },
  };
  for (const [areaId, slots] of sup.build(SUPPLEMENT_PARSERS[sup.id](page), ctx)) {
    supplementSlots.set(areaId, [...(supplementSlots.get(areaId) ?? []), ...slots]);
  }
}

for (const region of config.regions) {
  if (wantRegion && wantRegion !== region.id) continue;

  // Which areas does this region manage, and which page backs each one?
  const targets = [];
  if (region.areas) {
    // DLC region: areas are declared in the config and created when missing
    for (const [slug, meta] of Object.entries(region.areas)) targets.push({ slug, meta, area: dataset.areas.find((a) => a.id === meta.id) });
  } else {
    for (const area of dataset.areas.filter(region.owns)) targets.push({ slug: region.pageSlug(area), area });
  }

  for (const { slug, meta, area } of targets) {
    const page = await html(region, slug);
    if (page === null) {
      problems.uncached.push(`${region.id}/${slug}`);
      continue;
    }
    let encounters;
    if (config.layout === 'spawn-tables') {
      const built = config.buildEncounters(parseSpawnTables(page));
      built.unmapped.forEach((u) => problems.unmapped.add(u));
      encounters = built.encounters;
    } else {
      encounters = gridEncounters(region, meta?.id ?? area.id, page);
    }
    const id = meta?.id ?? area.id;
    encounters = [...encounters, ...(supplementSlots.get(id) ?? [])];
    if (!area) {
      changes.push({ areaId: id, before: null, after: encounters, created: { meta, region } });
      continue;
    }
    const merged = mergeEncounters(area.encounters, encounters, flag('prune'));
    keptCurated += merged.filter((e) => !encounters.some((d) => slotKey(d) === slotKey(e))).length;
    if (!sameJson(area.encounters, merged)) changes.push({ areaId: id, before: area.encounters, after: merged, area });
  }

  for (const sp of region.specials ?? []) {
    if (!dataset.specials.some((s) => s.id === sp.id)) addedSpecials.push(sp);
  }
}

// ── Tera Raid pools (dataset.raids) ───────────────────────────────────────
let raidsChanged = false;
if (config.raids && !wantRegion) {
  const cfg = config.raids;
  const pools = {};
  const tiers = [];
  let complete = true;
  for (const stars of cfg.tiers) {
    const page = flag('fetch') ? await fetchPage(config.id, '_raids', `${stars}star`, cfg.tierUrl(stars)) : readCached(config.id, '_raids', `${stars}star`);
    if (page === null) {
      problems.uncached.push(`_raids/${stars}star`);
      complete = false;
      continue;
    }
    let level = 0;
    for (const [region, rows] of Object.entries(parseRaidTier(page))) {
      const list = [];
      for (const r of rows) {
        const species = cfg.species(r.dexSlug, r.sprite, knownSpecies);
        if (!knownSpecies.has(species)) {
          problems.unresolved.add(`raid ${stars}★ ${r.dexSlug} (${r.sprite}) → ${species}`);
          continue;
        }
        const version = r.game === 'Scarlet' ? ['scarlet'] : r.game === 'Violet' ? ['violet'] : undefined;
        if (!list.some((m) => m.species === species && sameJson(m.version, version))) list.push(version ? { species, version } : { species });
        level = Math.max(level, r.level);
      }
      (pools[region] ??= {})[String(stars)] = list;
    }
    tiers.push({ stars, level });
  }
  if (complete) {
    const built = { tiers, unlocks: cfg.unlocks, defaultRegion: cfg.defaultRegion, regionByAreaTag: cfg.regionByAreaTag, pools };
    raidsChanged = !sameJson(dataset.raids, built);
    if (raidsChanged) {
      const n = Object.values(pools).reduce((t, byStar) => t + Object.values(byStar).reduce((u, l) => u + l.length, 0), 0);
      console.log(`Raid pools differ from the dataset (${n} raid entries across ${Object.keys(pools).length} regions, tiers ${cfg.tiers[0]}–${cfg.tiers.at(-1)}★)`);
      dataset.raids = built;
    }
  }
}

// ── report ───────────────────────────────────────────────────────────────
const speciesOf = (encs) => new Set((encs ?? []).map((e) => e.species));
console.log(`Serebii ${config.id}: ${changes.length} area(s) differ from the dataset`);
for (const c of changes) {
  const b = speciesOf(c.before);
  const a = speciesOf(c.after);
  const added = [...a].filter((s) => !b.has(s));
  const removed = [...b].filter((s) => !a.has(s));
  const tag = c.created ? ' (new area)' : '';
  const detail = [added.length && `+${added.join(',')}`, removed.length && `-${removed.join(',')}`].filter(Boolean).join(' ') || 'same species, rates/levels/conditions changed';
  console.log(`  ${c.areaId}${tag}: ${c.before?.length ?? 0} → ${c.after.length} slots  ${detail}`);
}
if (keptCurated) console.log(`Kept ${keptCurated} existing slot(s) Serebii doesn't list${flag('prune') ? ' (none: --prune)' : ' (pass --prune to drop them)'}`);
if (addedSpecials.length) console.log(`New specials: ${addedSpecials.map((s) => s.id).join(', ')}`);
if (problems.uncached.length) console.log(`No page for ${problems.uncached.length} area(s) (not cached${flag('fetch') ? ' / 404' : ' — pass --fetch'}): ${problems.uncached.join(', ')}`);
if (problems.unresolved.size) console.log(`Unresolved species (not in species-data; add a form/name override): ${[...problems.unresolved].join('; ')}`);
if (problems.unmapped.size) console.log(`Unmapped forms: ${[...problems.unmapped].join(', ')}`);

const drift = changes.length > 0 || addedSpecials.length > 0 || raidsChanged;

if (flag('write')) {
  for (const c of changes) {
    if (c.created) {
      const { meta, region } = c.created;
      dataset.areas.push({ id: meta.id, name: meta.name, unlockAfter: null, tags: [meta.kind, region.dlcTag].filter(Boolean), encounters: c.after });
    } else {
      c.area.encounters = c.after;
    }
  }
  dataset.specials.push(...addedSpecials);
  writeFileSync(datasetPath, `${JSON.stringify(dataset, null, 2)}\n`);
  console.log(`Wrote ${config.datasetFile}. Run \`npm run validate:datasets\` and the engine tests before committing.`);
} else if (flag('check') && drift) {
  process.exit(1);
}
