import type {
  Area,
  AreaTrainer,
  EncounterSlot,
  EngineContext,
  GameDataset,
  Milestone,
  RuleDef,
  Ruleset,
  RunState,
  SpecialEncounter,
  Violation,
} from '../types.js';
import { catchLevelLimit, gymsCleared } from '../gyms.js';
import { baseUnlockSpecies } from '../unlocks-core.js';

export { catchLevelLimit, gymsCleared };

// ---------- Rule definitions (data). UI renders these; engine interprets them. ----------

export const RULES: Record<string, RuleDef> = {
  'first-encounter': {
    id: 'first-encounter',
    name: 'First Encounter Only',
    description: 'You may only attempt to catch the first wild Pokémon encountered in each area.',
    category: 'core',
    appliesTo: 'all',
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: {},
    hooks: ['filterEncounterPool'],
  },
  'random-encounter-roll': {
    id: 'random-encounter-roll',
    name: 'Random Encounter Roll',
    description:
      "Open-world games show you many Pokémon at once, so there's no natural \"first encounter\". Instead the app rolls which species is your one legal catch in each area, from what you're still allowed to catch there (dupes excluded). You get a set number of rerolls per area.",
    category: 'encounter',
    // games with visible overworld spawns, where there's no single natural
    // "first encounter": PLA, Z-A, SV (no random encounters at all) and SwSh
    // (overworld spawns alongside random grass encounters)
    appliesTo: ['pla', 'plza', 'sv', 'swsh'],
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: { rerolls: 1 },
    hooks: ['filterEncounterPool'],
  },
  'badge-catch-limit': {
    id: 'badge-catch-limit',
    name: 'Rolls Respect the Badge Catch Limit',
    description:
      "The game won't let you catch a wild Pokémon above a level set by your gym badges (Sword/Shield: Lv 20 with none, +5 per badge, no limit after the 8th). With this on, an encounter roll only lands on Pokémon you could actually catch now; higher-level ones stay listed. Roll an area when you're ready to use it.",
    category: 'encounter',
    appliesTo: ['swsh'],
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: {},
    hooks: ['filterEncounterPool'],
  },
  'wild-area-unlocks': {
    id: 'wild-area-unlocks',
    name: 'Wild Area Unlocks',
    description:
      "One extra Wild Area encounter whenever your badges make 5 or more new Pokémon catchable in a zone (smaller unlocks add up). Each extra encounter rolls from only those newly catchable Pokémon, and a zone's first encounter is limited to what's catchable at the start. Isle of Armor zones are left out because their wild levels scale with your badges.",
    category: 'encounter',
    appliesTo: ['swsh'],
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: { threshold: 5 },
    hooks: ['filterEncounterPool'],
  },
  'quest-reward-pokemon': {
    id: 'quest-reward-pokemon',
    name: 'Quest Reward Pokémon',
    description:
      "How Pokémon you get from side quests count. Area encounter: claiming one uses up the encounter of the area where you catch or receive it, so it's only allowed if that area is still open (a guaranteed shiny is exempt under the Shiny Clause). Free: always keepable, no encounter used. Banned: rewards are tracked but can't join your team.",
    category: 'encounter',
    appliesTo: ['pla'],
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: { mode: 'area-encounter' },
    hooks: [],
  },
  'dupes-clause': {
    id: 'dupes-clause',
    name: 'Dupes Clause',
    description: 'Skip encounters whose species (or evolution line) you already own.',
    category: 'encounter',
    appliesTo: 'all',
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: { scope: 'evolution-line' }, // or 'species'
    hooks: ['filterEncounterPool'],
  },
  'level-cap': {
    id: 'level-cap',
    name: 'Level Cap',
    description: "Party Pokémon may not exceed the next boss's ace level (plus optional offset).",
    category: 'difficulty',
    appliesTo: 'all',
    enforcement: 'enforced',
    defaultEnabled: false,
    defaultParams: { mode: 'ace', offset: 0 }, // mode: 'ace' | 'off'
    hooks: ['validateTeam'],
  },
  'revive-tokens': {
    id: 'revive-tokens',
    name: 'Revive Tokens',
    description: 'Milestones grant tokens that can revive a fallen Pokémon to the box.',
    category: 'death',
    appliesTo: ['plza'], // conditionally applied; other games can opt in via custom preset
    enforcement: 'enforced',
    defaultEnabled: true,
    defaultParams: {},
    hooks: ['onMilestone', 'onFaint'],
  },
  'no-items-in-battle': {
    id: 'no-items-in-battle',
    name: 'No Items in Battle',
    description: 'No bag items during battle (held items OK). Honor rule — the app cannot see your bag.',
    category: 'honor',
    appliesTo: 'all',
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },
  'set-mode': {
    id: 'set-mode',
    name: 'Set Mode',
    description: 'Battle style set to "Set". Honor rule, shown in shared views.',
    category: 'honor',
    appliesTo: 'all',
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },
  'shiny-clause': {
    id: 'shiny-clause',
    name: 'Shiny Clause',
    description:
      'A shiny wild Pokémon may always be caught and kept, even if another rule (dupes, first-encounter) would skip it. Mark shinies on the encounter screen.',
    category: 'honor',
    appliesTo: 'all',
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },

  'alphas-count': {
    id: 'alphas-count',
    name: 'Alphas Count as Encounters',
    description:
      'Hard mode: guaranteed (fixed-spawn) Alpha Pokémon count as legal encounters — "first Pokémon counts even if it\'s an Alpha". Off (the community default), fixed Alphas are excluded from the encounter pool: they are massively over-leveled for when you first reach them.',
    category: 'encounter',
    appliesTo: ['pla', 'plza'],
    enforcement: 'enforced',
    absentMeansOn: true,
    excludesMethodWhenOff: 'alpha',
    defaultEnabled: false,
    defaultParams: {},
    hooks: ['filterEncounterPool'],
  },
  'raid-encounters': {
    id: 'raid-encounters',
    name: 'Raid Encounters',
    description:
      "One raid catch per area, on top of the area's normal encounter; you pick what you actually raided. Scarlet/Violet: Tera Raids appear anywhere in the region, so the pick is your region's pool at the highest star tier you've unlocked (2★ at the start, 3★ at 3 badges, 4★ at 6 badges, 5★ after the finale); their fixed level can be above your level cap (allowed, flagged). Sword/Shield: one Max Raid catch per Wild Area zone with dens, picked from that zone's dens. Dupes still apply.",
    category: 'encounter',
    appliesTo: ['sv', 'swsh'],
    enforcement: 'enforced',
    defaultEnabled: false,
    conflictsWith: ['sv-no-raid-encounters'],
    // 6★ unlocks through Jacq's postgame raid quest, which the app doesn't track
    defaultParams: { sixStar: false },
    hooks: ['filterEncounterPool'],
  },
  'tera-pokemon-count': {
    id: 'tera-pokemon-count',
    name: 'Tera Pokémon Count as Encounters',
    description:
      "Scarlet/Violet's overworld Tera Pokémon — one fixed, glowing Pokémon per spot with a set Tera Type, often a species that doesn't otherwise live in that area — can be your area's encounter (and come up in a roll). Off: they're left out of every area's pool; the same species' ordinary spawns there still count.",
    category: 'encounter',
    appliesTo: ['sv'],
    enforcement: 'enforced',
    absentMeansOn: true,
    excludesMethodWhenOff: 'tera',
    defaultEnabled: true,
    defaultParams: {},
    hooks: ['filterEncounterPool'],
  },
  'dlc-content': {
    id: 'dlc-content',
    name: 'Playing the DLC',
    description:
      'Show DLC content in this run: expansion areas, boss fights and one-time legendaries/gifts (SwSh: Isle of Armor + Crown Tundra; SV: The Teal Mask + The Indigo Disk). Off = base-game run; DLC areas, milestones and specials are hidden and never gate the level cap.',
    category: 'core',
    appliesTo: ['swsh', 'sv'],
    enforcement: 'enforced',
    absentMeansOn: true,
    defaultEnabled: false,
    defaultParams: {},
    hooks: ['filterEncounterPool', 'validateTeam'],
  },

  // ---- Radical Red difficulty tiers surface as presets (see buildRuleset);
  // these are the toggles the tiers switch on. Honor rules — the app can't see
  // your save. Minimal Grinding auto-pairs with Hardcore; Restricted is opt-in.
  'rr-min-grinding': {
    id: 'rr-min-grinding',
    name: 'Minimal Grinding',
    description:
      "Radical Red's Minimal Grinding mode: perfect IVs and no EVs for you AND the AI, and trading is disabled. Auto-paired with Hardcore.",
    category: 'honor',
    appliesTo: ['radical-red'],
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },
  'rr-restricted': {
    id: 'rr-restricted',
    name: 'Restricted',
    description: "Radical Red's Restricted mode: no set-up / cheese team compositions.",
    category: 'honor',
    appliesTo: ['radical-red'],
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },

  // ---- Per-game honor packs (docs/CHALLENGE-MODES.md; sourced community
  // conventions). Honor rules are displayed and acknowledged, never enforced.

  'pla-use-only-first-catch': {
    id: 'pla-use-only-first-catch',
    name: 'Use-Only First Catch',
    description:
      'PLA variant of first-encounter: keep catching Pokémon freely for Grit items and materials income, but only the first catch from each named location may be used on your team.',
    category: 'honor',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'pla-no-crafted-revives': {
    id: 'pla-no-crafted-revives',
    name: 'No Crafted or Bought Revives',
    description:
      'Revives and Max Revives may not be crafted or bought — unrestricted crafting trivializes deaths. Milestone revive tokens are the sanctioned second chance.',
    category: 'honor',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'pla-no-distortions': {
    id: 'pla-no-distortions',
    name: 'No Distortion Encounters',
    description:
      'Space-time distortion spawns are not legal encounters and may not be used on your team (repeatable high-value spawns; the community does not count them).',
    category: 'honor',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'pla-outbreak-shiny-clause': {
    id: 'pla-outbreak-shiny-clause',
    name: 'Outbreak Shinies Not Exempt',
    description:
      'Mass-outbreak shinies do not get the shiny-clause exemption — outbreaks are repeatable with boosted odds, so exempting them means never running out of Pokémon.',
    category: 'honor',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'pla-noble-two-attempts': {
    id: 'pla-noble-two-attempts',
    name: 'Noble Two-Attempt Clause',
    description:
      'Your first loss to a Noble is free — retreat and retry with no deaths counted. From the second attempt on, deaths are permanent.',
    category: 'honor',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },

  'sv-no-raid-encounters': {
    id: 'sv-no-raid-encounters',
    name: 'No Raid Encounters or Rewards',
    description:
      'Tera raids are not legal encounters, and raid rewards (items, XP candy) are banned — raids are repeatable, high-BST fountains.',
    category: 'honor',
    appliesTo: ['sv'],
    enforcement: 'honor',
    defaultEnabled: true,
    conflictsWith: ['raid-encounters'],
    defaultParams: {},
    hooks: [],
  },
  'sv-no-picnic-eggs': {
    id: 'sv-no-picnic-eggs',
    name: 'No Picnic Eggs',
    description:
      'Eggs from picnic breeding are not legal encounters — infinite breeding means never running out of Pokémon. Allowed only in egglocke variants.',
    category: 'honor',
    appliesTo: ['sv'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'sv-symmetric-tera': {
    id: 'sv-symmetric-tera',
    name: 'Symmetric Terastallization',
    description:
      'Terastallize only in fights where the opponent does (gyms, Elite Four, rivals) — no free Tera in regular battles. Stricter variants (full ban, once per boss) go in house rules.',
    category: 'honor',
    appliesTo: ['sv'],
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },

  'za-symmetric-mega': {
    id: 'za-symmetric-mega',
    name: 'Symmetric Mega Evolution',
    description:
      'Mega Evolve only in fights where the opponent does — the Z-A analog of the SV symmetric-Tera clause (early community convention).',
    category: 'honor',
    appliesTo: ['plza'],
    enforcement: 'honor',
    defaultEnabled: false,
    defaultParams: {},
    hooks: [],
  },
  'pla-player-ko': {
    id: 'pla-player-ko',
    name: 'Player Knockout Costs a Pokémon',
    category: 'honor',
    description:
      'If you (the player) are knocked out by wild Pokémon in the overworld, one party Pokémon of your choice dies. Log it as a faint with cause "player knocked out". Honor rule: the app cannot see overworld knockouts.',
    appliesTo: ['pla'],
    enforcement: 'honor',
    defaultEnabled: true,
    defaultParams: {},
    hooks: [],
  },
  'za-rogue-caps': {
    id: 'za-rogue-caps',
    name: 'Rogue Battles Gate the Level Cap',
    description:
      'On: Rogue mega-boss milestones count for the level cap like promotion matches. Off: rogues become optional targets and the cap tracks promotion matches only (Nuzlocke University lists rogue caps as optional).',
    category: 'difficulty',
    appliesTo: ['plza'],
    enforcement: 'enforced',
    absentMeansOn: true,
    defaultEnabled: true,
    defaultParams: {},
    hooks: ['validateTeam'],
  },
};

// ---------- Presets ----------

// Non-RR games use the generic tiers; Radical Red replaces them with its own
// in-game difficulty modes (see RR_PRESETS). presetId is stored verbatim.
export function buildRuleset(presetId: string, gameId: string): Ruleset {
  const rules: Ruleset['rules'] = {};
  for (const def of Object.values(RULES)) {
    const applies = def.appliesTo === 'all' || def.appliesTo.includes(gameId);
    if (!applies) continue;
    rules[def.id] = { enabled: def.defaultEnabled, params: { ...def.defaultParams } };
  }
  // Radical Red: difficulty is an in-game TIER (Normal / Hardcore) that replaces
  // the generic presets. The soft level cap (next boss's ace) is inherent to
  // EVERY RR mode — not a difficulty toggle — so it's always on. Hardcore adds
  // the player-facing restrictions RR enforces in that mode.
  if (gameId === 'radical-red') {
    rules['level-cap'] = { enabled: true, params: { mode: 'ace', offset: 0 } };
    if (presetId === 'rr-hardcore') {
      rules['set-mode'] = { enabled: true, params: {} }; // forced Set
      rules['no-items-in-battle'] = { enabled: true, params: {} }; // no bag vs gym leaders/bosses
      rules['rr-min-grinding'] = { enabled: true, params: {} }; // auto-paired with Hardcore
    }
    return { presetId, rules, houseRules: [] };
  }
  if (presetId === 'hardcore') {
    rules['level-cap'] = { enabled: true, params: { mode: 'ace', offset: 0 } };
    rules['no-items-in-battle'] = { enabled: true, params: {} };
    rules['set-mode'] = { enabled: true, params: {} };
    // "no free Tera on trash fights" is the hardcore norm (docs/CHALLENGE-MODES.md);
    // guard on presence so the bump only lands where the rule applies (SV).
    if (rules['sv-symmetric-tera']) rules['sv-symmetric-tera'] = { enabled: true, params: {} };
  }
  return { presetId, rules, houseRules: [] };
}

// ---------- Enforced hooks ----------

function ownedLines(state: RunState, ctx: EngineContext): Set<string> {
  const lines = new Set<string>();
  for (const p of Object.values(state.pokemon)) {
    lines.add(ctx.speciesToLine[p.species] ?? p.species);
  }
  return lines;
}

function ownedSpecies(state: RunState): Set<string> {
  return new Set(Object.values(state.pokemon).map((p) => p.species));
}

/** Why a base-pool slot is currently uncatchable. Only the dupes clause is a
 * *dynamic* "not available anymore" exclusion (the species/line became owned
 * mid-run) — version/alpha/first-encounter exclusions are "never in this run"
 * and are never surfaced as classified entries (they don't enter the base pool
 * / short-circuit to []). */
/** 'not-rolled': the random-encounter-roll rule picked a different species
 * as this area's legal catch. */
export type EncounterExclusionReason = 'dupes-clause' | 'not-rolled';

/** A base-pool slot tagged with whether it's currently catchable. `available:
 * false` always carries a `reason`. */
export interface ClassifiedEncounter {
  slot: EncounterSlot;
  available: boolean;
  reason?: EncounterExclusionReason;
}

/**
 * The version/alpha/first-encounter-appropriate base pool for an area, with
 * each slot tagged available vs excluded-by-dupes. Single source of truth for
 * the encounter-pool rule logic — `filterEncounterPool` is derived from this.
 *
 * Returns [] when the area is already resolved under the first-encounter rule
 * (the area is done — the resolved UI handles it), matching the legacy pool.
 *
 * The base pool applies the STATIC exclusions (other-version slots, guaranteed
 * Alphas when 'alphas-count' is off) — those slots never belong to this run and
 * are simply absent, never returned as dimmed. The DYNAMIC dupes-clause
 * exclusion is expressed as `available: false, reason: 'dupes-clause'` so the UI
 * can still show what lives here while keeping it non-catchable.
 */
export function classifyEncounterPool(
  state: RunState,
  area: Area,
  ctx: EngineContext,
): ClassifiedEncounter[] {
  const rs = state.ruleset.rules;

  if (rs['first-encounter']?.enabled && state.encounterOutcomes[area.id]) {
    return [];
  }

  let base = area.encounters.filter(
    (slot) =>
      (!slot.conditions?.version || slot.conditions.version.includes(state.version)) &&
      // Max Raid den Pokémon aren't wild encounters: they're caught through the
      // 'raid-encounters' raid slot, never as the area's first encounter
      !slot.methods.every((m) => m === 'max-raid'),
  );

  // 'wild-area-unlocks': the zone's own encounter is limited to its first
  // badge step (virtual unlock areas carry only their own species already)
  const unlockBase = baseUnlockSpecies(area, state, ctx);
  if (unlockBase) base = base.filter((slot) => unlockBase.has(slot.species));

  // Method-gating toggle rules (PLA's guaranteed Alphas, SV's Tera Pokémon):
  // a rule that is present and OFF removes its method's slots. ABSENT rule =
  // included — runs started before the rule existed keep the pools they had.
  for (const def of Object.values(RULES)) {
    const cfg = def.excludesMethodWhenOff ? rs[def.id] : undefined;
    if (cfg != null && !cfg.enabled) base = base.filter((slot) => !slot.methods.includes(def.excludesMethodWhenOff!));
  }

  const dupes = rs['dupes-clause'];
  const byLine = dupes?.enabled && dupes.params.scope === 'evolution-line';
  const bySpecies = dupes?.enabled && !byLine;
  const lines = byLine ? ownedLines(state, ctx) : null;
  const species = bySpecies ? ownedSpecies(state) : null;

  const classified: ClassifiedEncounter[] = base.map((slot) => {
    const owned = byLine
      ? lines!.has(ctx.speciesToLine[slot.species] ?? slot.species)
      : bySpecies
        ? species!.has(slot.species)
        : false;
    return owned
      ? { slot, available: false, reason: 'dupes-clause' as const }
      : { slot, available: true };
  });

  // Open-world roll: only the rolled species stays catchable. A roll that has
  // since become illegal (e.g. now a dupe) is void, so the full pool shows and
  // the player rolls again (activeRoll returns null for it).
  const roll = activeRoll(state, area, classified);
  if (!roll) return classified;
  return classified.map((e) =>
    e.available && e.slot.species !== roll.species
      ? { slot: e.slot, available: false, reason: 'not-rolled' as const }
      : e,
  );
}

/** The area's current roll when the random-encounter-roll rule is on and the
 * rolled species is still legal here; null otherwise. */
function activeRoll(
  state: RunState,
  area: Area,
  classified: ClassifiedEncounter[],
): { species: string; rerollsUsed: number } | null {
  if (!state.ruleset.rules['random-encounter-roll']?.enabled) return null;
  const roll = state.encounterRolls[area.id];
  if (!roll) return null;
  return classified.some((e) => e.available && e.slot.species === roll.species) ? roll : null;
}

/** What the roll UI needs for one area: whether rolling applies, the live
 * target (if any), rerolls left, and the distinct species a roll can land on. */
export function encounterRollInfo(
  state: RunState,
  area: Area,
  ctx: EngineContext,
  /** weather the player says is active in the area right now: a NEW roll only
   * draws from Pokémon out in it (slots with no weather list spawn in any).
   * Ignored once rolled — a reroll keeps the weather recorded with the roll. */
  opts: { weather?: string | null } = {},
): {
  enabled: boolean;
  target: string | null;
  rerollsLeft: number;
  candidates: string[];
  /** species left out of the roll because they're above the badge catch limit */
  aboveLimit: number;
  /** the badge catch limit in force, or null */
  catchLimit: number | null;
  /** weathers that change what can be rolled here (empty when weather doesn't matter) */
  weathers: string[];
  /** the weather the candidates are filtered by (declared, or recorded with the roll) */
  weather: string | null;
  /** catchable species left out because they aren't out in that weather */
  outOfWeather: number;
} {
  const rule = state.ruleset.rules['random-encounter-roll'];
  const enabled = Boolean(rule?.enabled) && !state.encounterOutcomes[area.id];
  if (!enabled)
    return { enabled: false, target: null, rerollsLeft: 0, candidates: [], aboveLimit: 0, catchLimit: null, weathers: [], weather: null, outOfWeather: 0 };
  // Candidates come from the pool WITHOUT the roll applied.
  const withoutRoll = { ...state, encounterRolls: {} };
  // Raid-den slots (SwSh 'max-raid') aren't wild encounters you walk into, so a
  // roll never lands on them. Strong wandering Pokémon (SwSh 'strong') are
  // rollable unless the `rollStrong` param is false (absent = rollable). Both
  // stay listed and catchable either way.
  const rollStrong = rule!.params.rollStrong !== false;
  const rollable = (methods: string[]) =>
    !methods.every((m) => m === 'max-raid' || (!rollStrong && m === 'strong'));
  // 'badge-catch-limit': a slot whose lowest level is above what the badges
  // allow can't be caught yet, so a roll never lands on it
  const limit = catchLevelLimit(state, ctx);
  const catchable = (slot: EncounterSlot) => limit == null || slot.levelMin == null || slot.levelMin <= limit;
  const open = classifyEncounterPool(withoutRoll, area, ctx).filter((e) => e.available && rollable(e.slot.methods));
  const catchableSlots = open.filter((e) => catchable(e.slot));
  const inLimit = [...new Set(catchableSlots.map((e) => e.slot.species))];
  const openSpecies = [...new Set(open.map((e) => e.slot.species))];
  const aboveLimit = openSpecies.filter((s) => !inLimit.includes(s)).length;
  const roll = state.encounterRolls[area.id];
  // Weather: only offered when some catchable slot is weather-restricted. A
  // slot with no weather list spawns in any weather.
  const slotWeather = (slot: EncounterSlot) => (slot.conditions as { weather?: string[] } | undefined)?.weather;
  const weathers = ctx.dataset.mechanics?.rollWeather && catchableSlots.some((e) => slotWeather(e.slot)?.length)
    ? [...new Set(catchableSlots.flatMap((e) => slotWeather(e.slot) ?? []))]
    : [];
  const rolledIn = roll && openSpecies.includes(roll.species) ? (roll.weather ?? null) : null;
  const weather = roll && openSpecies.includes(roll.species) ? rolledIn : opts.weather && weathers.includes(opts.weather) ? opts.weather : null;
  const candidates = weather
    ? [...new Set(catchableSlots.filter((e) => { const w = slotWeather(e.slot); return !w?.length || w.includes(weather); }).map((e) => e.slot.species))]
    : inLimit;
  const outOfWeather = inLimit.length - candidates.length;
  // an existing roll stays valid even if it's above the limit (e.g. the rule
  // was switched on after rolling): the limit only shapes NEW rolls
  const live = roll && openSpecies.includes(roll.species) ? roll : null;
  const allowed = Number(rule!.params.rerolls ?? 1);
  return {
    enabled: true,
    target: live?.species ?? null,
    rerollsLeft: live ? Math.max(0, allowed - live.rerollsUsed) : allowed,
    candidates,
    aboveLimit,
    catchLimit: limit,
    weathers,
    weather,
    outOfWeather,
  };
}

/** Pick a species for an area roll, uniformly across distinct legal species.
 * On a reroll the current target is excluded when anything else is left.
 * `random` is injectable for tests. Returns null when nothing is catchable. */
export function rollEncounterSpecies(
  candidates: string[],
  current: string | null = null,
  random: () => number = Math.random,
): string | null {
  const pool = current && candidates.length > 1 ? candidates.filter((s) => s !== current) : candidates;
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)];
}

/**
 * The legal encounter pool for an area under the active ruleset.
 * Returns [] if the area's encounter has already been used (first-encounter rule).
 *
 * Derived from `classifyEncounterPool` (single source of truth): the catchable
 * pool is exactly the classified entries that are still available.
 */
export function filterEncounterPool(state: RunState, area: Area, ctx: EngineContext): EncounterSlot[] {
  return classifyEncounterPool(state, area, ctx)
    .filter((e) => e.available)
    .map((e) => e.slot);
}

/**
 * Next uncleared battle milestone that gates the level cap.
 * Milestones with countsForLevelCap === false (e.g. rival battles) are tracked and
 * displayed like any other milestone, but never targeted by the level-cap rule.
 *
 * Open-order games (SV): the user can designate any uncleared gating milestone
 * as their next boss (`next_boss_set` event) and the cap keys off it. Once that
 * milestone clears — or if the id never matches a gating milestone — we fall
 * back to dataset order, so a stale choice can never wedge the cap.
 *
 * Z-A: the 'za-rogue-caps' rule, when present and switched OFF, drops
 * rogue-mega milestones from cap gating — the cap then tracks promotion
 * matches only. Absent (other games, older runs) or enabled = no change.
 */
export function nextBoss(state: RunState, ctx: EngineContext): Milestone | null {
  const rogueCaps = state.ruleset.rules['za-rogue-caps'];
  const roguesExcluded = rogueCaps != null && !rogueCaps.enabled;
  const gating = milestonesFor(ctx.dataset, state.version, state.ruleset).filter(
    (m) =>
      m.aceLevel !== null &&
      m.countsForLevelCap !== false &&
      !(roguesExcluded && m.type === 'rogue-mega') &&
      !state.milestonesCleared.includes(m.id),
  );
  if (state.nextBossId) {
    const chosen = gating.find((m) => m.id === state.nextBossId);
    if (chosen) return chosen;
  }
  return gating.sort((a, b) => a.order - b.order)[0] ?? null;
}

/** Whether the run shows DLC-gated content. Keyed off the 'dlc-content' rule:
 * enabled = show, disabled = base-game run. ABSENT = show — games without the
 * rule have no DLC content anyway, and runs started before the rule existed
 * keep seeing the DLC areas they could already use (absent ≠ off, same
 * semantics as za-rogue-caps). */
export function dlcEnabled(ruleset: Ruleset | undefined): boolean {
  return ruleset?.rules['dlc-content']?.enabled ?? true;
}

/** Milestones that apply to the given run version — a few are version-gated
 * (e.g. SV's Area Zero finale, the split Quaking Earth Titan). Absent
 * conditions.version = shown in every version. Use this wherever the milestone
 * list is displayed or counted so a run never shows the other version's bosses.
 * Pass the run's ruleset so DLC-gated milestones respect the 'dlc-content'
 * toggle; omitting it includes everything (legacy callers/tests). */
export function milestonesFor(dataset: GameDataset, version: string, ruleset?: Ruleset): Milestone[] {
  const withDlc = ruleset === undefined || dlcEnabled(ruleset);
  return dataset.milestones.filter(
    (m) =>
      (!m.conditions?.version || m.conditions.version.includes(version)) &&
      (withDlc || !m.conditions?.dlc),
  );
}

/** Areas that apply to the run — everything, minus `dlc:*`-tagged areas when
 * the 'dlc-content' rule is off. */
export function areasFor(dataset: GameDataset, ruleset?: Ruleset): Area[] {
  if (ruleset === undefined || dlcEnabled(ruleset)) return dataset.areas;
  return dataset.areas.filter((a) => !a.tags.some((t) => t.startsWith('dlc:')));
}

/** Whether an area is a dead end for the given version: it documents wild
 * encounters, but every one of them is locked to the OTHER version — so the
 * player can never resolve it and it should be hidden. An area with NO
 * documented encounters at all (a town, an item/trainer-only stop) is NOT a
 * dead end — those carry items/trainers/specials and must stay visible. */
export function isVersionDeadArea(area: Area, version: string): boolean {
  if (area.encounters.length === 0) return false;
  return !area.encounters.some((slot) => !slot.conditions?.version || slot.conditions.version.includes(version));
}

/** `areasFor`, additionally dropping areas whose only documented encounters
 * belong to the other game version (e.g. SwSh's Giant's Mirror — a single
 * Shield-locked Galarian Corsola — is hidden from Sword runs, and vice versa).
 * Areas already resolved keep their real encounters, so they never trip this. */
export function areasForVersion(dataset: GameDataset, version: string, ruleset?: Ruleset): Area[] {
  return areasFor(dataset, ruleset).filter((a) => !isVersionDeadArea(a, version));
}

/** Whether a special encounter is available for the given version — most
 * specials have no version lock and apply everywhere; a few (e.g. LGPE's
 * partner Pokémon: Pikachu on one version, Eevee on the other) are fixed by
 * which version you're playing, not a real in-game choice. Pass the run's
 * ruleset so DLC-gated specials respect the 'dlc-content' toggle. */
export function specialAppliesToVersion(
  special: SpecialEncounter,
  version: string,
  ruleset?: Ruleset,
  starter?: string | null,
): boolean {
  if (special.conditions?.dlc && ruleset !== undefined && !dlcEnabled(ruleset)) return false;
  // starter-dependent specials: hidden only once a non-matching starter is known
  if (special.conditions?.starter && starter && !special.conditions.starter.includes(starter)) return false;
  return !special.conditions?.version || special.conditions.version.includes(version);
}

/** Whether an area trainer is shown for this version: version-gated trainers
 * only in their version, and `duplicateOf` copies never. */
export function trainerShown(t: AreaTrainer, version: string): boolean {
  return !t.duplicateOf && (!t.conditions?.version || t.conditions.version.includes(version));
}

/** The player's chosen starter species (from a claimed `starter-*` special), or null.
 * Read from the special's id (`starter-<species>`), NOT the Pokémon's current
 * species: once the starter evolves (Sobble → Drizzile) the current species no
 * longer matches the per-starter roster keys, and rivals fell back to their
 * default team. */
export function chosenStarter(state: RunState): string | null {
  const id = Object.values(state.pokemon).find((p) => p.origin?.specialId?.startsWith('starter-'))?.origin?.specialId;
  return id ? id.slice('starter-'.length) : null;
}

/** Map a run's presetId to a `rosterByDifficulty` key. Radical Red's tiers
 * (rr-normal / rr-hardcore) select the matching boss roster; every other preset
 * (and any game without difficulty rosters) returns null so behavior is
 * unchanged. Kept next to buildRuleset's RR branch so the two stay in sync. */
export function difficultyForPreset(presetId: string | undefined): string | null {
  switch (presetId) {
    case 'rr-normal':
      return 'normal';
    case 'rr-hardcore':
      return 'hardcore';
    default:
      return null;
  }
}

/** A milestone's effective roster. Precedence: the two-axis
 * difficulty×starter variant (RR rival battles) when BOTH are known > the
 * per-difficulty variant matching the run's tier (RR Normal/Hardcore) > the
 * per-starter variant matching the chosen starter > the default `roster`.
 * `difficulty` is the key from difficultyForPreset(state.ruleset.presetId);
 * null/absent leaves mainline games on exactly their prior behavior. */
export function milestoneRoster(
  m: Milestone,
  starter: string | null,
  difficulty: string | null = null,
): Milestone['roster'] {
  if (difficulty && starter && m.rosterByDifficultyAndStarter?.[difficulty]?.[starter])
    return m.rosterByDifficultyAndStarter[difficulty][starter];
  if (difficulty && m.rosterByDifficulty?.[difficulty]) return m.rosterByDifficulty[difficulty];
  if (starter && m.rosterByStarter?.[starter]) return m.rosterByStarter[starter];
  return m.roster;
}

/** The active level cap and the boss it comes from, or null when the
 * 'level-cap' rule is off or no capped boss remains. */
export function currentLevelCap(state: RunState, ctx: EngineContext): { limit: number; boss: Milestone } | null {
  const cap = state.ruleset.rules['level-cap'];
  if (!cap?.enabled || cap.params.mode === 'off') return null;
  const boss = nextBoss(state, ctx);
  if (boss?.aceLevel == null) return null;
  return { limit: boss.aceLevel + Number(cap.params.offset ?? 0), boss };
}

/** Level-cap and future team validators. Empty array = team is legal. */
export function validateTeam(state: RunState, ctx: EngineContext): Violation[] {
  const violations: Violation[] = [];
  const cap = currentLevelCap(state, ctx);
  if (cap) {
    for (const p of Object.values(state.pokemon)) {
      if (p.status === 'party' && p.level > cap.limit) {
        violations.push({
          ruleId: 'level-cap',
          message: `${p.nickname} (Lv ${p.level}) exceeds the cap of ${cap.limit} for ${cap.boss.name}.`,
        });
      }
    }
  }
  return violations;
}

// ---------- Tera Raids ('raid-encounters' rule) ----------

/** The highest raid star tier the run has unlocked, with its catch level, or
 * null when the game has no raid data. Gym count = gym-type milestones cleared. */
export function raidTier(state: RunState, ctx: EngineContext): { stars: number; level: number } | null {
  const raids = ctx.dataset.raids;
  if (!raids) return null;
  const params = state.ruleset.rules['raid-encounters']?.params ?? {};
  const gyms = gymsCleared(state, ctx);
  let stars = 0;
  for (const u of raids.unlocks) {
    const ok =
      (u.gymsCleared == null || gyms >= u.gymsCleared) &&
      (u.afterAnyMilestone == null || u.afterAnyMilestone.some((id) => state.milestonesCleared.includes(id))) &&
      (u.ruleParam == null || Boolean(params[u.ruleParam]));
    if (ok && u.stars > stars) stars = u.stars;
  }
  const tier = raids.tiers.find((t) => t.stars === stars);
  return tier ? { ...tier } : null;
}

/** Whether an area gets a raid slot: only areas with wild encounters do. */
export function hasRaidSlot(area: Area, denRaids = false): boolean {
  // den-based raids (Sword/Shield): only areas with Max Raid dens get a slot
  return denRaids ? area.encounters.some((e) => e.methods.includes('max-raid')) : area.encounters.length > 0;
}

/** Whether a game's raids come from per-area Max Raid dens (Sword/Shield: the
 * areas carry 'max-raid' slots) rather than a region-wide pool (Scarlet/Violet's
 * `raids` data). Pass the game's areas. */
export function usesDenRaids(areas: Area[]): boolean {
  return areas.some((a) => a.encounters.some((e) => e.methods.includes('max-raid')));
}

/** Which raid region an area belongs to (SV: Paldea, or a DLC region by tag). */
export function raidRegionFor(area: Area, ctx: EngineContext): string | null {
  const raids = ctx.dataset.raids;
  if (!raids) return null;
  for (const [tag, region] of Object.entries(raids.regionByAreaTag ?? {})) if (area.tags.includes(tag)) return region;
  return raids.defaultRegion ?? null;
}

export type RaidInfo = {
  /** rule on and the game has raid data */
  enabled: boolean;
  outcome?: 'caught' | 'failed' | 'skipped';
  stars: number;
  /** fixed catch level of this tier */
  level: number;
  region: string;
  /** current tier's pool for this region/version, dupes marked unavailable */
  candidates: { species: string; available: boolean; reason?: EncounterExclusionReason }[];
  /** the level cap when this tier's catch level exceeds it (allowed, flagged) */
  overCap: number | null;
};

/** A raid pool for this version, one entry per species, dupes marked unavailable. */
function markDupes(
  state: RunState,
  ctx: EngineContext,
  pool: { species: string; version?: string[] }[],
): RaidInfo['candidates'] {
  const dupes = state.ruleset.rules['dupes-clause'];
  const byLine = dupes?.enabled && dupes.params.scope === 'evolution-line';
  const bySpecies = dupes?.enabled && !byLine;
  const lines = byLine ? ownedLines(state, ctx) : null;
  const owned = bySpecies ? ownedSpecies(state) : null;
  const seen = new Set<string>();
  const candidates: RaidInfo['candidates'] = [];
  for (const m of pool) {
    if (m.version && !m.version.includes(state.version)) continue;
    if (seen.has(m.species)) continue;
    seen.add(m.species);
    const dupe = (lines && lines.has(ctx.speciesToLine[m.species] ?? m.species)) || (owned && owned.has(m.species));
    candidates.push(dupe ? { species: m.species, available: false, reason: 'dupes-clause' } : { species: m.species, available: true });
  }
  return candidates;
}

/** Everything the raid UI needs for one area. */
export function raidInfo(state: RunState, area: Area, ctx: EngineContext): RaidInfo {
  const off: RaidInfo = { enabled: false, stars: 0, level: 0, region: '', candidates: [], overCap: null };
  if (!state.ruleset.rules['raid-encounters']?.enabled) return off;
  const denRaids = !ctx.dataset.raids && usesDenRaids(ctx.dataset.areas);
  // one raid per ENCOUNTER area — towns/buildings with no wild Pokémon get none
  if (!hasRaidSlot(area, denRaids)) return off;
  if (denRaids) {
    // Sword/Shield: pick from this area's own dens; the raid's level depends on
    // its star rank, so there's no fixed catch level here
    const pool = area.encounters
      .filter((e) => e.methods.includes('max-raid'))
      .map((e) => ({ species: e.species, version: e.conditions?.version }));
    return { enabled: true, outcome: state.raidOutcomes[area.id], stars: 0, level: 0, region: '', candidates: markDupes(state, ctx, pool), overCap: null };
  }
  const tier = raidTier(state, ctx);
  const region = raidRegionFor(area, ctx);
  const pool = tier && region ? ctx.dataset.raids?.pools[region]?.[String(tier.stars)] : undefined;
  if (!tier || !region || !pool) return off;

  const candidates = markDupes(state, ctx, pool);
  const cap = currentLevelCap(state, ctx);
  return {
    enabled: true,
    outcome: state.raidOutcomes[area.id],
    stars: tier.stars,
    level: tier.level,
    region,
    candidates,
    overCap: cap && tier.level > cap.limit ? cap.limit : null,
  };
}

/** True when the derived state shows a full wipe with no decision recorded yet. */
export function pendingWipeDecision(state: RunState): boolean {
  return state.wipes.length > 0 && state.status === 'active';
}

export type QuestRewardMode = 'area-encounter' | 'free' | 'banned';

/** Whether a quest reward Pokémon may be claimed right now, under the
 * 'quest-reward-pokemon' rule. `areaId` is set when the claim must use up an
 * area's encounter (pass it into special_claimed): the reward's own area when
 * it has one (where you catch it), else the quest's area. A guaranteed shiny
 * under an enabled Shiny Clause is always free. Rule absent or off = free. */
export function questRewardStatus(
  state: RunState,
  quest: { area: string },
  reward?: { area?: string; shiny?: boolean },
): { mode: QuestRewardMode; allowed: boolean; reason?: string; areaId?: string } {
  const rule = state.ruleset.rules['quest-reward-pokemon'];
  const mode: QuestRewardMode = rule?.enabled ? ((rule.params.mode as QuestRewardMode) ?? 'area-encounter') : 'free';
  if (mode === 'banned') return { mode, allowed: false, reason: 'Quest reward Pokémon are banned by your rules' };
  if (mode === 'free') return { mode, allowed: true };
  if (reward?.shiny && state.ruleset.rules['shiny-clause']?.enabled) return { mode, allowed: true };
  const areaId = reward?.area ?? quest.area;
  if (state.encounterOutcomes[areaId]) return { mode, allowed: false, reason: "This area's encounter is already used" };
  return { mode, allowed: true, areaId };
}
