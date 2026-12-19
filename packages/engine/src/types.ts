// ---------- Game dataset (authored JSON, validated by packages/datasets) ----------

export interface GameDataset {
  schemaVersion: number;
  gameId: string;
  name: string;
  versions: string[];
  // PokeAPI version-group slugs whose move-learn data applies to this game
  // (include DLC groups, e.g. sword-shield + the-isle-of-armor). Absent when
  // PokeAPI has no move data for the game (Legends Z-A) — consumers fall
  // back to the all-games union movepool.
  pokeapiVersionGroups?: string[];
  areas: Area[];
  specials: SpecialEncounter[];
  milestones: Milestone[];
  /** Optional side quests (PLA requests): tracked separately from encounters. */
  quests?: Quest[];
  /** Tera Raid pools (Scarlet/Violet) — see RaidData. */
  raids?: RaidData;
  /** Highest wild level the game lets you catch, indexed by gym badges held
   * (Sword/Shield: [20, 25, … 55, 100] — a Pokémon above it "won't drop its
   * guard"). Absent = no such limit. */
  catchLevelByBadges?: number[];
  /** Area tags whose wild levels scale with your badges (SwSh Isle of Armor):
   * those zones get no 'wild-area-unlocks' steps. */
  levelScalingAreaTags?: string[];
  /** When to visit optional DLC content, by gym badges (shown on the progress card). */
  dlcAdvice?: { tag: string; name: string; afterBadges: number; note: string }[];
  mechanics: GameMechanics;
}

/** Tera Raids aren't location-based: the species depends on the region and
 * the star tier, and the highest tier unlocks with story progress. */
export interface RaidData {
  /** catch level per star tier */
  tiers: { stars: number; level: number }[];
  /** highest tier reachable; the highest entry whose condition holds wins,
   * an entry with no condition is the starting tier */
  unlocks: { stars: number; gymsCleared?: number; afterAnyMilestone?: string[]; ruleParam?: string }[];
  /** region of areas without a regionByAreaTag tag */
  defaultRegion?: string;
  /** area tag → region (SV DLC areas → kitakami / terarium) */
  regionByAreaTag?: Record<string, string>;
  /** region → star tier (string) → raid Pokémon */
  pools: Record<string, Record<string, { species: string; version?: string[] }[]>>;
}

export interface QuestRewardPokemon {
  species: string;
  /** caught in the overworld vs handed to you */
  how: 'catch' | 'gift';
  /** area id where you actually get it; defaults to the quest's area */
  area?: string;
  /** guaranteed shiny (e.g. PLA's Ponyta) */
  shiny?: boolean;
  level?: number;
  note?: string;
}

export interface Quest {
  id: string;
  number: number;
  name: string;
  giver?: string;
  /** area id where the quest is picked up */
  area: string;
  /** in-game place text */
  location: string;
  unlock: string;
  /** display strings, e.g. "Rare Candy ×1" */
  rewards: string[];
  /** one entry per Pokémon obtained; claimable under 'quest-reward-pokemon' */
  rewardPokemon?: QuestRewardPokemon[];
  group?: string;
}

export interface Area {
  id: string;
  name: string;
  unlockAfter: string | null; // milestone id, or null if available from start
  tags: string[];             // e.g. "route", "wild-zone", "dlc:teal-mask"
  encounters: EncounterSlot[];
  /** Documented trainer battles in this area (display-only route intel;
   * sourced, never invented — see the dataset PR rules). */
  trainers?: AreaTrainer[];
  /** Fixed overworld item pickups (display-only route intel; sourced —
   * shop stock, renewables and quest rewards excluded). */
  items?: AreaItem[];
  /** Set when this area's encounter table changed after release (e.g. missing
   * spawns restored). Active runs that already used the area before `at` get a
   * one-time choice to reroll against the new pool or keep their result. */
  encountersRevision?: EncountersRevision;
}

export interface EncountersRevision {
  /** stable id, unique per revision of this area (e.g. "2026-11-ign") */
  id: string;
  /** ISO timestamp; encounters first used before this predate the change */
  at: string;
  /** species this revision added to the area */
  added: string[];
  /** short human note on what changed / the source */
  note?: string;
}

export interface AreaItem {
  name: string;
  /** Hidden pickup (Dowsing Machine / Itemfinder spot). */
  hidden?: boolean;
  /** Purchasable in this area's shops rather than a ground pickup. */
  shop?: boolean;
  /** Only when a single pickup yields more than one. */
  quantity?: number;
  /** Field-move (HM) requirements needed to reach this pickup — lowercase-
   * hyphenated slugs. Sourced, never invented; omit when freely reachable. */
  access?: FieldMove[];
  /** Optional short free-text spot within the area (research-backed only). */
  locationHint?: string;
  conditions?: {
    version?: string[];
  };
}

/** HM / field-move slugs an item pickup may require. Kept in sync with the
 * `access` enum in game.schema.json. */
export type FieldMove =
  | 'surf'
  | 'cut'
  | 'strength'
  | 'rock-smash'
  | 'waterfall'
  | 'rock-climb'
  | 'defog'
  | 'fly'
  | 'flash'
  | 'whirlpool'
  | 'dive';

export interface AreaTrainer {
  name: string;
  /** Trainer class, e.g. "Youngster", "Ace Trainer". */
  class?: string;
  /** A duplicate of another listed trainer ('<areaId>#<index>'): hidden
   * everywhere, kept only so the indices saved defeated marks use stay stable. */
  duplicateOf?: string;
  team: {
    species: string;
    level: number;
    moves?: string[];
    ability?: string;
    heldItem?: string;
  }[];
  /** Version gating, when a trainer exists in only one version. */
  conditions?: {
    version?: string[];
  };
}

export interface EncounterSlot {
  species: string;            // PokeAPI species slug, e.g. "mr-mime"
  methods: string[];          // "walk" | "surf" | "fish" | game-specific
  rate?: number;              // percent or weight, per dataset convention
  /** Wild level range for this slot (inclusive). For alpha-method slots this is
   * the alpha's level. DISPLAY-ONLY — the engine never gates on it. */
  levelMin?: number;
  levelMax?: number;
  /** Fixed Tera Type of a 'tera'-method slot (SV overworld Tera Pokémon). Display-only. */
  teraType?: string;
  /** Progression tier at which this slot first becomes available, for areas
   * (BDSP Grand Underground hideaways) whose pool grows in fixed steps.
   * 1 = base, 2 = +Strength(TM96), 3 = +Defog(TM97), 4 = +Icicle Badge,
   * 5 = +Waterfall(TM99), 6 = +National Dex. DISPLAY-ONLY — the engine never
   * gates on it (the app can't know the player's TM/Dex progress), it's
   * labelled like an honor rule. Absent = base (always available). */
  tier?: number;
  conditions?: {
    version?: string[];
    time?: string[];
    weather?: string[];
    [k: string]: string[] | undefined;
  };
}

export interface SpecialEncounter {
  id: string;
  type: 'gift' | 'static' | 'trade' | 'fossil' | 'egg';
  species: string;
  area: string;
  // version-locked specials (e.g. LGPE's partner Pokémon: Pikachu on that
  // version, Eevee on the other — not a real in-game choice, just fixed by
  // which version you started). Absent = available regardless of version.
  // dlc: true = only shown when the run's 'dlc-content' rule is on.
  // starter: only offered when the player's chosen starter is one of these
  // (X/Y's roaming bird). Shown regardless while no starter is chosen.
  conditions?: {
    version?: string[];
    dlc?: boolean;
    starter?: string[];
  };
}

export interface Milestone {
  id: string;
  name: string;
  type: string;               // "gym" | "noble" | "promotion" | "titan" | "elite-four" | ...
  order: number;
  aceLevel: number | null;    // highest level in the boss fight; null if not a battle
  /** Whether this milestone's aceLevel gates the enforced level cap. Absent/true = gates it; false = tracked/displayed but excluded (e.g. rival battles). */
  countsForLevelCap?: boolean;
  grants?: { reviveTokens?: number };
  /** Full team, informational only — display in UI. The level-cap rule reads aceLevel, never this. */
  roster?: MilestoneRosterMember[];
  /** Per-player-starter roster variants (rival battles), keyed by the player's
   * chosen starter species slug. UI picks the matching variant, else `roster`. */
  rosterByStarter?: Record<string, MilestoneRosterMember[]>;
  /** Per-difficulty-tier roster variants (Radical Red Normal/Hardcore), keyed
   * by a difficulty slug (normal/hardcore). UI picks the variant matching the
   * run's tier (mapped from presetId), else falls back to rosterByStarter/roster.
   * Mainline games omit this and are unaffected. */
  rosterByDifficulty?: Record<string, MilestoneRosterMember[]>;
  /** Two-axis roster variants keyed difficulty -> starter (Radical Red rival
   * battles, whose team depends on BOTH the run's tier AND the player's chosen
   * starter — the rival takes the type-advantaged starter). Checked FIRST when
   * both a difficulty and a starter are known; otherwise the loader falls back
   * to rosterByDifficulty -> rosterByStarter -> roster. Mainline games omit it. */
  rosterByDifficultyAndStarter?: Record<string, Record<string, MilestoneRosterMember[]>>;
  /** Version gating for a milestone present in only one version (e.g. SV's
   * Area Zero finale or the version-split Quaking Earth Titan). Absent = shown
   * regardless of version. dlc: true = only shown when the run's
   * 'dlc-content' rule is on. */
  conditions?: {
    version?: string[];
    dlc?: boolean;
  };
  /** Showdown trainer-sprite key when the default guess (id's last segment)
   * is wrong (e.g. rival-hop-1 → "hop"). Presentation data owned by datasets. */
  trainerSprite?: string;
  /** When the boss IS a Pokémon (Z-A rogue-mega bosses, legendary encounters)
   * rather than a trainer — render this species as a Pokémon sprite instead of
   * a trainer sprite. e.g. "absol-mega". */
  species?: string;
}

export interface MilestoneRosterMember {
  species: string;
  level: number;
  moves?: string[];
  ability?: string;
  heldItem?: string;
  /** Terastal type the ace Terastallizes into (Scarlet/Violet). Data-only. */
  teraType?: string;
}

export interface GameMechanics {
  heldItems: boolean;
  wildBattles: boolean;
  setModeOption: boolean;
  raids: boolean;
  overworldAggro: boolean;
  /** the encounter roll offers a "Weather now" choice where spawns depend on weather */
  rollWeather?: boolean;
}

// ---------- Rules ----------

export type RuleHook =
  | 'filterEncounterPool'
  | 'validateTeam'
  | 'onFaint'
  | 'onCatch'
  | 'onMilestone';

export interface RuleDef {
  id: string;
  name: string;
  description: string;
  category: 'core' | 'encounter' | 'difficulty' | 'death' | 'honor';
  /** 'all', or a list of gameIds the rule applies to */
  appliesTo: 'all' | string[];
  /** Rules the engine can't verify are tracked, displayed, and acknowledged — never enforced */
  enforcement: 'enforced' | 'honor';
  defaultEnabled: boolean;
  /** Toggle rules added after runs already existed: an ABSENT rule means the
   * legacy behaviour, which is ON (never "off"). The Rules tab reads this so a
   * legacy run shows the rule as ticked, matching what the engine applies. */
  absentMeansOn?: boolean;
  /** Toggle rules that gate a whole encounter method: while the rule is
   * present and OFF, slots with this method leave the encounter pool (e.g.
   * 'alpha' for PLA's guaranteed Alphas, 'tera' for SV's overworld Tera
   * Pokémon). Absent rule = included (legacy). */
  excludesMethodWhenOff?: string;
  /** Rules that contradict this one. Turning this rule ON turns those OFF
   * (each change audited as its own rule_changed). Declared on both sides. */
  conflictsWith?: string[];
  defaultParams: Record<string, unknown>;
  hooks: RuleHook[];
}

export interface RuleConfig {
  enabled: boolean;
  params: Record<string, unknown>;
}

export interface Ruleset {
  presetId: string; // 'standard' | 'hardcore' | 'casual' | 'custom'
  rules: Record<string, RuleConfig>;
  houseRules: string[]; // free-text honor rules, displayed verbatim
}

// ---------- Events (append-only; state is derived) ----------

export type RunEvent =
  | { seq: number; at: string; type: 'run_started'; payload: { gameId: string; version: string; ruleset: Ruleset } }
  | { seq: number; at: string; type: 'encounter_resolved'; payload: { areaId: string; species: string; outcome: 'caught' | 'failed' | 'skipped'; pokemonId?: string; nickname?: string; level?: number; shiny?: boolean; /** Shiny Clause bonus catch: adds the Pokémon WITHOUT using up the area's first-encounter (so it works even in a resolved area). */ shinyClause?: boolean; /** starting moves (last four level-up moves at the catch level) */ moves?: string[] } }
  | { seq: number; at: string; type: 'encounter_reset'; payload: { areaId: string } }
  | {
      seq: number;
      at: string;
      type: 'raid_resolved';
      payload: { areaId: string; species: string; outcome: 'caught' | 'failed' | 'skipped'; pokemonId?: string; nickname?: string; level?: number; shiny?: boolean; /** starting moves (last four level-up moves at the catch level) */ moves?: string[] };
    }
  | { seq: number; at: string; type: 'raid_reset'; payload: { areaId: string } }
  /** Open-world roll: the app picked which species is this area's one legal
   * catch. The species is chosen when the event is created (never re-rolled on
   * replay), so state stays deterministic. reroll: true spends a reroll. */
  | { seq: number; at: string; type: 'encounter_pool_update_handled'; payload: { areaId: string; revisionId: string; /** true = undo the area's encounter (and any Pokémon from it) so it can be rerolled */ reroll: boolean } }
  | { seq: number; at: string; type: 'encounter_rolled'; payload: { areaId: string; species: string; reroll?: boolean; /** weather the player declared before rolling (rolls only drew from Pokémon out in it) */ weather?: string } }
  | { seq: number; at: string; type: 'special_claimed'; payload: { specialId: string; species: string; pokemonId: string; nickname?: string; level?: number; shiny?: boolean; /** set when this claim uses up that area's encounter (quest-reward rule 'area-encounter') */ areaId?: string; /** starting moves (last four level-up moves at the claim level) */ moves?: string[] } }
  | { seq: number; at: string; type: 'special_reset'; payload: { specialId: string } }
  /** Side quest marked done / undone (display only; never affects caps). */
  | { seq: number; at: string; type: 'quest_completed'; payload: { questId: string } }
  | { seq: number; at: string; type: 'quest_reset'; payload: { questId: string } }
  | { seq: number; at: string; type: 'level_up'; payload: { pokemonId: string; level: number } }
  | { seq: number; at: string; type: 'moved'; payload: { pokemonId: string; to: 'party' | 'box' } }
  | { seq: number; at: string; type: 'pokemon_updated'; payload: { pokemonId: string; nickname?: string; level?: number; heldItem?: string | null; moves?: string[]; nature?: string | null; ability?: string | null; /** per-trait: a value sets it, null clears it, absent keys stay */ traits?: Record<string, string | boolean | null> } }
  | { seq: number; at: string; type: 'pokemon_evolved'; payload: { pokemonId: string; toSpecies: string; level?: number } }
  | { seq: number; at: string; type: 'pokemon_evolution_reverted'; payload: { pokemonId: string } }
  | { seq: number; at: string; type: 'pokemon_devolved'; payload: { pokemonId: string; toSpecies: string } }
  | { seq: number; at: string; type: 'pokemon_imported'; payload: { pokemonId: string; species: string; nickname?: string; level?: number; fromRunId: string; retiredSpecies?: string } }
  | { seq: number; at: string; type: 'faint'; payload: { pokemonId: string; cause?: string; killer?: string; milestoneId?: string } }
  | { seq: number; at: string; type: 'revive'; payload: { pokemonId: string } }
  | { seq: number; at: string; type: 'milestone_cleared'; payload: { milestoneId: string } }
  | { seq: number; at: string; type: 'next_boss_set'; payload: { milestoneId: string | null } }
  | { seq: number; at: string; type: 'trainer_battled'; payload: { areaId: string; trainerIndex: number; name?: string } }
  | { seq: number; at: string; type: 'trainer_reset'; payload: { areaId: string; trainerIndex: number } }
  | { seq: number; at: string; type: 'item_picked'; payload: { areaId: string; itemIndex: number; name?: string } }
  | { seq: number; at: string; type: 'item_reset'; payload: { areaId: string; itemIndex: number } }
  | { seq: number; at: string; type: 'rule_changed'; payload: { ruleId: string; before: RuleConfig | null; after: RuleConfig; note?: string } }
  | { seq: number; at: string; type: 'house_rules_changed'; payload: { before: string[]; after: string[]; note?: string } }
  | { seq: number; at: string; type: 'wipe_decision'; payload: { decision: 'reset' | 'continue' } }
  | { seq: number; at: string; type: 'run_ended'; payload: { result: 'victory' | 'abandoned' } }
  | { seq: number; at: string; type: 'note'; payload: { text: string } };

// ---------- Derived state ----------

export interface PokemonInstance {
  id: string;
  species: string;
  nickname: string;
  level: number;
  status: 'party' | 'box' | 'dead';
  /** `raid`: a raid catch credited to `areaId` ('raid-encounters' rule) — like
   * a Shiny Clause catch it never uses the area's first encounter. */
  origin: { areaId?: string; specialId?: string; imported?: boolean; shinyClause?: boolean; raid?: boolean };
  death?: { at: string; cause?: string; killer?: string; milestoneId?: string };
  heldItem?: string;
  moves?: string[];
  nature?: string;
  ability?: string;
  shiny?: boolean;
  /** Game-specific per-Pokémon traits, keyed by trait id: Scarlet/Violet's
   * `teraType`, Sword/Shield's `gigantamax`, the Legends games' `alpha`. Which
   * traits a game offers is app config; the engine just stores them. */
  traits?: Record<string, string | boolean>;
  /** Stack of pre-evolution species (oldest first), maintained by the
   * pokemon_evolved / pokemon_evolution_reverted fold — powers un-evolve.
   * Species only: un-evolving corrects a wrong pick, it never rolls the
   * level back (the mon's actual level didn't change in-game). */
  preEvolutions?: string[];
}

export interface RuleChangeRecord {
  at: string;
  ruleId: string;
  before: RuleConfig | null;
  after: RuleConfig;
  note?: string;
}

export interface RunState {
  gameId: string;
  version: string;
  ruleset: Ruleset;
  status: 'active' | 'victory' | 'wiped-continuing' | 'wiped' | 'abandoned';
  pokemon: Record<string, PokemonInstance>;
  /** areaId -> outcome of that area's one legal encounter */
  encounterOutcomes: Record<string, 'caught' | 'failed' | 'skipped'>;
  /** areaId -> outcome of that area's one raid catch ('raid-encounters' rule),
   * independent of the area's encounter */
  raidOutcomes: Record<string, 'caught' | 'failed' | 'skipped'>;
  /** areaId -> the rolled target species ('random-encounter-roll' rule) and
   * how many rerolls have been spent on it. Cleared by encounter_reset. */
  encounterRolls: Record<string, { species: string; rerollsUsed: number; weather?: string }>;
  /** areaId -> `at` of the first roll/resolve/area-claim since the area was
   * last reset — compared against an area's encountersRevision.at. */
  encounterUsedAt: Record<string, string>;
  /** `${areaId}@${revisionId}` encounter-table updates the player has answered
   * (rerolled or kept); each is offered once. */
  poolUpdatesHandled: string[];
  milestonesCleared: string[];
  questsCompleted: string[];
  /** User-designated next boss (open-order games like SV) — the level cap keys
   * off this milestone while it stays uncleared; null = follow dataset order. */
  nextBossId: string | null;
  /** `${areaId}#${trainerIndex}` keys of route trainers marked battled */
  trainersBattled: string[];
  /** `${areaId}#${itemIndex}` keys of route items marked picked up */
  itemsPicked: string[];
  reviveTokens: number;
  /** set once the whole team has fainted; never unset except by 'reset' decision (a new run) */
  wipes: { at: string }[];
  ruleChanges: RuleChangeRecord[];
}

// ---------- Context the app injects (data the engine can't know) ----------

export interface EngineContext {
  dataset: GameDataset;
  /** species slug -> evolution-line id, for the dupes clause. Built from PokeAPI evolution chains. */
  speciesToLine: Record<string, string>;
}

export interface Violation {
  ruleId: string;
  message: string;
}
