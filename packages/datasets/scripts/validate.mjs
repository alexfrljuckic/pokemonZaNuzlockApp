import Ajv2020 from 'ajv/dist/2020.js';
const Ajv = Ajv2020.default ?? Ajv2020;
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const schema = JSON.parse(readFileSync(join(root, 'schema/game.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true });
const validate = ajv.compile(schema);

// species-data.json is a committed, PokeAPI-fetched build artifact (see
// scripts/build-species-data.mjs) — types/stats/movepools for every species
// referenced anywhere in games/*.json. If a dataset PR adds a species (in an
// encounter, special, milestone roster, or a rosterByStarter variant) without
// re-running that build script, the app silently shows no type/stats for it.
// Catch that here instead of relying on someone noticing a missing badge.
const speciesData = JSON.parse(readFileSync(join(root, 'generated/species-data.json'), 'utf8'));
const knownSpecies = new Set(Object.keys(speciesData.types));
// Every move slug PokeAPI knows (built from movepools). A roster move absent
// here is a typo/wrong slug. The per-species union movepool is a softer signal.
const knownMoves = new Set(Object.keys(speciesData.moveTypes ?? {}));
const unionMoves = speciesData.moves ?? {};

let failed = false;
for (const file of readdirSync(join(root, 'games')).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(join(root, 'games', file), 'utf8'));
  if (!validate(data)) {
    failed = true;
    console.error(`FAIL ${file}`);
    for (const err of validate.errors) console.error(`   ${err.instancePath} ${err.message}`);
    continue;
  }
  const problems = [];
  const warnings = [];
  const milestoneIds = new Set(data.milestones.map((m) => m.id));
  const areaIds = new Set(data.areas.map((a) => a.id));
  for (const a of data.areas) {
    if (a.unlockAfter && !milestoneIds.has(a.unlockAfter))
      problems.push(`area "${a.id}" unlockAfter references unknown milestone "${a.unlockAfter}"`);
  }
  if (data.areas.length !== areaIds.size) problems.push('duplicate area ids');
  const orders = data.milestones.map((m) => m.order);
  if (new Set(orders).size !== orders.length) problems.push('duplicate milestone orders');
  for (const m of data.milestones) {
    if (m.aceLevel != null && Array.isArray(m.roster) && m.roster.length) {
      const maxRosterLevel = Math.max(...m.roster.map((p) => p.level));
      if (m.aceLevel !== maxRosterLevel)
        problems.push(
          `milestone "${m.id}" aceLevel (${m.aceLevel}) does not match max roster level (${maxRosterLevel})`
        );
    }
    // per-starter roster variants must agree with aceLevel too (no drift)
    if (m.aceLevel != null && m.rosterByStarter && typeof m.rosterByStarter === 'object') {
      for (const [key, variant] of Object.entries(m.rosterByStarter)) {
        if (Array.isArray(variant) && variant.length) {
          const maxV = Math.max(...variant.map((p) => p.level));
          if (m.aceLevel !== maxV)
            problems.push(
              `milestone "${m.id}" rosterByStarter.${key} max level (${maxV}) does not match aceLevel (${m.aceLevel})`
            );
        }
      }
    }
    // per-difficulty variants: the `normal` tier defines the milestone's cap so
    // it must equal aceLevel exactly (same no-drift guard as rosterByStarter).
    // Harder tiers (RR Hardcore) legitimately raise early-gym caps, so they only
    // have to stay in [aceLevel, aceLevel + 3] — never below Normal, and a wider
    // gap flags a likely tier/cap mix-up.
    if (m.aceLevel != null && m.rosterByDifficulty && typeof m.rosterByDifficulty === 'object') {
      for (const [key, variant] of Object.entries(m.rosterByDifficulty)) {
        if (Array.isArray(variant) && variant.length) {
          const maxV = Math.max(...variant.map((p) => p.level));
          if (key === 'normal') {
            if (m.aceLevel !== maxV)
              problems.push(
                `milestone "${m.id}" rosterByDifficulty.normal max level (${maxV}) does not match aceLevel (${m.aceLevel})`
              );
          } else if (maxV < m.aceLevel || maxV > m.aceLevel + 3) {
            problems.push(
              `milestone "${m.id}" rosterByDifficulty.${key} max level (${maxV}) is outside the allowed ` +
                `aceLevel..aceLevel+3 range (${m.aceLevel}..${m.aceLevel + 3})`
            );
          }
        }
      }
    }
    // Two-axis difficulty×starter variants (RR rival battles) get the same
    // cap-drift guard, per difficulty tier: the `normal` starter variants must
    // hit aceLevel exactly; harder tiers stay in [aceLevel, aceLevel + 3].
    if (
      m.aceLevel != null &&
      m.rosterByDifficultyAndStarter &&
      typeof m.rosterByDifficultyAndStarter === 'object'
    ) {
      for (const [diff, byStarter] of Object.entries(m.rosterByDifficultyAndStarter)) {
        if (!byStarter || typeof byStarter !== 'object') continue;
        for (const [starter, variant] of Object.entries(byStarter)) {
          if (Array.isArray(variant) && variant.length) {
            const maxV = Math.max(...variant.map((p) => p.level));
            if (diff === 'normal') {
              if (m.aceLevel !== maxV)
                problems.push(
                  `milestone "${m.id}" rosterByDifficultyAndStarter.normal.${starter} max level ` +
                    `(${maxV}) does not match aceLevel (${m.aceLevel})`
                );
            } else if (maxV < m.aceLevel || maxV > m.aceLevel + 3) {
              problems.push(
                `milestone "${m.id}" rosterByDifficultyAndStarter.${diff}.${starter} max level ` +
                  `(${maxV}) is outside the allowed aceLevel..aceLevel+3 range ` +
                  `(${m.aceLevel}..${m.aceLevel + 3})`
              );
            }
          }
        }
      }
    }
  }

  // Roster move sanity. A move PokeAPI doesn't know at all is a typo/wrong slug
  // (hard fail). A real move that isn't in the species' union movepool is
  // usually a legit pre-evo/tutor move PokeAPI's learn data omits, so it's only
  // a heads-up warning — not a failure.
  const rosterMembers = [];
  for (const m of data.milestones) {
    for (const p of m.roster ?? []) rosterMembers.push([m.id, p]);
    for (const variant of Object.values(m.rosterByStarter ?? {}))
      for (const p of variant) rosterMembers.push([m.id, p]);
    for (const variant of Object.values(m.rosterByDifficulty ?? {}))
      for (const p of variant) rosterMembers.push([m.id, p]);
    for (const byStarter of Object.values(m.rosterByDifficultyAndStarter ?? {}))
      for (const variant of Object.values(byStarter ?? {}))
        for (const p of variant) rosterMembers.push([m.id, p]);
  }
  for (const [mid, p] of rosterMembers) {
    for (const mv of p.moves ?? []) {
      if (!knownMoves.has(mv))
        problems.push(
          `milestone "${mid}" roster ${p.species} has unknown move "${mv}" ` +
            `(typo/wrong slug, or re-run build-species-data.mjs)`
        );
      else if (unionMoves[p.species] && !unionMoves[p.species].includes(mv))
        warnings.push(
          `milestone "${mid}" roster ${p.species} move "${mv}" is not in its movepool ` +
            `(pre-evo/tutor move PokeAPI omits, or double-check the moveset)`
        );
    }
  }

  // A game that declares its rosters complete must not leave a milestone empty,
  // so a future edit/dataset can't silently ship 0/N rosters (cf. Legends Z-A,
  // which omits the flag because its boss rosters are intentionally partial).
  if (data.rostersRequired) {
    for (const m of data.milestones) {
      const hasRoster =
        (Array.isArray(m.roster) && m.roster.length > 0) ||
        (m.rosterByStarter &&
          Object.values(m.rosterByStarter).some((v) => Array.isArray(v) && v.length > 0)) ||
        (m.rosterByDifficulty &&
          Object.values(m.rosterByDifficulty).some((v) => Array.isArray(v) && v.length > 0)) ||
        (m.rosterByDifficultyAndStarter &&
          Object.values(m.rosterByDifficultyAndStarter).some(
            (byStarter) =>
              byStarter &&
              Object.values(byStarter).some((v) => Array.isArray(v) && v.length > 0)
          ));
      if (!hasRoster)
        problems.push(`milestone "${m.id}" has no roster but the game sets rostersRequired: true`);
    }
  }

  // Area trainers get the same guards as milestone rosters: species must be
  // in the generated data (so sprites/types render) and moves must be real.
  for (const a of data.areas) {
    for (const t of a.trainers ?? []) {
      for (const p of t.team) {
        for (const mv of p.moves ?? []) {
          if (!knownMoves.has(mv))
            problems.push(`area "${a.id}" trainer "${t.name}" ${p.species} has unknown move "${mv}"`);
        }
      }
    }
  }

  // A trainer marked `duplicateOf` must point at a real trainer that is itself
  // shown (not another duplicate), so the copy it hides is still listed.
  const areaById = new Map(data.areas.map((a) => [a.id, a]));
  for (const a of data.areas) {
    (a.trainers ?? []).forEach((t, i) => {
      if (!t.duplicateOf) return;
      const [aid, idx] = t.duplicateOf.split('#');
      const target = areaById.get(aid)?.trainers?.[Number(idx)];
      if (!target) problems.push(`area "${a.id}" trainer #${i} duplicateOf "${t.duplicateOf}" points at no trainer`);
      else if (target.duplicateOf) problems.push(`area "${a.id}" trainer #${i} duplicateOf "${t.duplicateOf}" points at another duplicate`);
      else if (aid === a.id && Number(idx) === i) problems.push(`area "${a.id}" trainer #${i} is marked a duplicate of itself`);
    });
  }

  const referencedSpecies = new Set();
  for (const a of data.areas) {
    for (const e of a.encounters ?? []) referencedSpecies.add(e.species);
    for (const t of a.trainers ?? []) for (const p of t.team) referencedSpecies.add(p.species);
    const rev = a.encountersRevision;
    if (rev) {
      if (Number.isNaN(Date.parse(rev.at))) problems.push(`area ${a.id}: encountersRevision.at "${rev.at}" is not a date`);
      for (const s of rev.added)
        if (!(a.encounters ?? []).some((e) => e.species === s))
          problems.push(`area ${a.id}: encountersRevision adds "${s}" but it is not in the area's encounters`);
    }
  }
  for (const s of data.specials ?? []) referencedSpecies.add(s.species);
  const questIds = new Set();
  for (const q of data.quests ?? []) {
    if (questIds.has(q.id)) problems.push(`quest ${q.id}: duplicate id`);
    questIds.add(q.id);
    if (!data.areas.some((a) => a.id === q.area)) problems.push(`quest ${q.id}: unknown area "${q.area}"`);
    for (const r of q.rewardPokemon ?? []) {
      referencedSpecies.add(r.species);
      if (r.area && !data.areas.some((a) => a.id === r.area)) problems.push(`quest ${q.id}: reward ${r.species} unknown area "${r.area}"`);
    }
  }
  for (const m of data.milestones) {
    for (const p of m.roster ?? []) referencedSpecies.add(p.species);
    for (const variant of Object.values(m.rosterByStarter ?? {})) for (const p of variant) referencedSpecies.add(p.species);
    for (const variant of Object.values(m.rosterByDifficulty ?? {})) for (const p of variant) referencedSpecies.add(p.species);
    for (const byStarter of Object.values(m.rosterByDifficultyAndStarter ?? {}))
      for (const variant of Object.values(byStarter ?? {})) for (const p of variant) referencedSpecies.add(p.species);
  }
  if (data.raids) {
    const r = data.raids;
    const milestoneIds = new Set(data.milestones.map((m) => m.id));
    const tierStars = new Set(r.tiers.map((t) => t.stars));
    for (const u of r.unlocks) {
      if (!tierStars.has(u.stars)) problems.push(`raids: unlock for ${u.stars}★ has no tier level`);
      for (const id of u.afterAnyMilestone ?? []) if (!milestoneIds.has(id)) problems.push(`raids: unlock ${u.stars}★ references unknown milestone "${id}"`);
    }
    for (const [region, byStar] of Object.entries(r.pools)) {
      for (const [star, mons] of Object.entries(byStar)) {
        if (!tierStars.has(Number(star))) problems.push(`raids: ${region} pool for unknown tier ${star}★`);
        for (const m of mons) {
          referencedSpecies.add(m.species);
          for (const v of m.version ?? []) if (!data.versions.includes(v)) problems.push(`raids: ${region} ${star}★ ${m.species}: unknown version "${v}"`);
        }
      }
    }
    for (const region of [r.defaultRegion, ...Object.values(r.regionByAreaTag ?? {})].filter(Boolean)) {
      if (!r.pools[region]) problems.push(`raids: region "${region}" has no pool`);
    }
  }
  const missingSpecies = [...referencedSpecies].filter((s) => !knownSpecies.has(s)).sort();
  if (missingSpecies.length) {
    problems.push(
      `species missing from generated/species-data.json (types/stats/moves won't show — re-run ` +
        `build-species-data.mjs): ${missingSpecies.join(', ')}`
    );
  }

  if (problems.length) {
    failed = true;
    console.error(`FAIL ${file}`);
    for (const p of problems) console.error(`   ${p}`);
  } else {
    console.log(`OK ${file} (${data.areas.length} areas, ${data.milestones.length} milestones)`);
  }
  // Warnings never fail CI — they only surface data worth a human glance.
  for (const w of warnings) console.warn(`   warn ${file}: ${w}`);
}
process.exit(failed ? 1 : 0);
