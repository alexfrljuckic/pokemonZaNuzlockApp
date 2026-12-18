/* Pokémon sprites from Pokémon Showdown's community-standard sprite CDN,
   addressable by name (PokeAPI's own sprite repo is keyed by dex number,
   which our datasets don't carry). Most PokeAPI slugs map directly; base
   species whose slug contains a hyphen (mr-mime, ho-oh, ...) need it
   stripped, while regional forms (stunfisk-galar) keep theirs — the <img>
   onError fallback in SpriteImg tries the stripped variant automatically. */

// ── Where sprites are loaded from ─────────────────────────────────────────
// Preferred: our own origin (`/sprites/…`), which vercel.json rewrites to
// Showdown (and the Vite dev server proxies). Same-origin responses can be
// cached for good by the service worker (cross-origin ones would be opaque —
// Showdown sends no CORS header — and Chrome counts each at ~7 MB of quota),
// and the Vercel edge can share one copy across users, so Showdown sees far
// fewer requests than one per visitor.
//
// Self-healing fallback: until a proxied sprite has loaded once, the direct
// Showdown URL is kept as a last candidate. If the proxy fails but the direct
// URL works, the proxy is treated as broken for the rest of the page load and
// everything goes direct — so a proxy outage can never blank the sprites.
const DIRECT = 'https://play.pokemonshowdown.com/sprites';
const PROXY = '/sprites';
let proxyOk = false; // a proxied sprite loaded → proxy works, drop direct candidates
let proxyBroken = false; // a direct sprite loaded after the proxied one failed

/** Candidate URLs for sprite paths (e.g. `gen5/pikachu.png`), best first, deduped. */
export function spriteSources(...paths: string[]): string[] {
  const proxied = proxyBroken ? [] : paths.map((p) => `${PROXY}/${p}`);
  const direct = proxyOk ? [] : paths.map((p) => `${DIRECT}/${p}`);
  return [...new Set([...proxied, ...direct])];
}

/** Call from an <img> onLoad — learns whether the proxy works. */
export function noteSpriteLoaded(url: string): void {
  if (url.startsWith(`${PROXY}/`)) proxyOk = true;
  else if (url.startsWith(`${DIRECT}/`) && !proxyOk) proxyBroken = true;
}

/** Test helper — forget what was learned about the proxy. */
export function resetSpriteSource(): void {
  proxyOk = false;
  proxyBroken = false;
}

/** Single best URL for a sprite path (for plain <img>s without fallback logic). */
const bestUrl = (path: string) => spriteSources(path)[0];

// PokeAPI slugs whose Showdown sprite lives under a different key — datasets
// carry the canonical PokeAPI slug (often a default-variety suffix PokeAPI
// requires), sprites remap here. The onError hyphen-stripping fallback in
// SpriteImg covers most other forms; these are the ones it can't reach.
const SPECIES_SPRITE_ALIAS: Record<string, string> = {
  'giratina-altered': 'giratina',
  'darmanitan-galar-standard': 'darmanitan-galar',
  'frillish-male': 'frillish',
  'jellicent-male': 'jellicent',
  'morpeko-full-belly': 'morpeko',
  'wishiwashi-solo': 'wishiwashi',
  'mimikyu-disguised': 'mimikyu',
  'eiscue-ice': 'eiscue',
  'toxtricity-amped': 'toxtricity',
  'toxtricity-low-key': 'toxtricity-lowkey',
  'indeedee-male': 'indeedee',
  'indeedee-female': 'indeedee-f',
  'oinkologne-male': 'oinkologne',
  'oinkologne-female': 'oinkologne-f',
  'dudunsparce-two-segment': 'dudunsparce',
  'squawkabilly-green-plumage': 'squawkabilly',
  'basculin-red-striped': 'basculin',
  'basculin-blue-striped': 'basculin-bluestriped',
  'basculin-white-striped': 'basculin-whitestriped',
  'tauros-paldea-combat-breed': 'tauros-paldeacombat',
  'tauros-paldea-blaze-breed': 'tauros-paldeablaze',
  'tauros-paldea-aqua-breed': 'tauros-paldeaaqua',
  // default-form slugs PokeAPI requires; Showdown files the plain species
  // (every key below verified 200 on the Showdown gen5 sprite CDN)
  'aegislash-shield': 'aegislash',
  'basculegion-male': 'basculegion',
  'darmanitan-standard': 'darmanitan',
  'deoxys-normal': 'deoxys',
  'enamorus-incarnate': 'enamorus',
  'gourgeist-average': 'gourgeist',
  'keldeo-ordinary': 'keldeo',
  'landorus-incarnate': 'landorus',
  'lycanroc-midday': 'lycanroc',
  'meloetta-aria': 'meloetta',
  'meowstic-male': 'meowstic',
  'minior-red-meteor': 'minior-meteor',
  'mr-mime-galar': 'mrmime-galar',
  'necrozma-dawn': 'necrozma-dawnwings',
  'necrozma-dusk': 'necrozma-duskmane',
  'ogerpon-cornerstone-mask': 'ogerpon-cornerstone',
  'ogerpon-hearthflame-mask': 'ogerpon-hearthflame',
  'ogerpon-wellspring-mask': 'ogerpon-wellspring',
  'oricorio-baile': 'oricorio',
  'palafin-zero': 'palafin',
  'pumpkaboo-average': 'pumpkaboo',
  'pyroar-male': 'pyroar',
  'shaymin-land': 'shaymin',
  'squawkabilly-white-plumage': 'squawkabilly-white',
  'tatsugiri-curly': 'tatsugiri',
  'thundurus-incarnate': 'thundurus',
  'tornadus-incarnate': 'tornadus',
  'urshifu-single-strike': 'urshifu',
  'urshifu-rapid-strike': 'urshifu-rapidstrike',
  'wormadam-plant': 'wormadam',
  'zygarde-50': 'zygarde',
};

// Showdown keeps shiny sprites in a sibling dir (gen5-shiny), not a subfolder.
const dir = (shiny: boolean) => (shiny ? 'gen5-shiny' : 'gen5');

/** Sprite paths for a species: the alias-mapped key, then its hyphen-stripped
 * fallback (identical for most species — spriteSources dedupes it). */
export function speciesSpritePaths(species: string, shiny = false): string[] {
  const key = SPECIES_SPRITE_ALIAS[species] ?? species;
  return [`${dir(shiny)}/${key}.png`, `${dir(shiny)}/${key.replace(/-/g, '')}.png`];
}

export function spriteUrl(species: string, shiny = false): string {
  return bestUrl(speciesSpritePaths(species, shiny)[0]);
}

export function spriteFallbackUrl(species: string, shiny = false): string {
  return bestUrl(speciesSpritePaths(species, shiny)[1]);
}

/** Trainer sprite path — same source as the Pokémon sprites. Key is a
 * lowercased, punctuation-stripped trainer name. */
export const trainerSpritePath = (key: string) => `trainers/${key}.png`;
export function trainerSpriteUrl(key: string): string {
  return bestUrl(trainerSpritePath(key));
}

// Held-item icons from Showdown's itemicons CDN (24×24). Our held-item slugs
// (choice-band, life-orb, …) match Showdown's item ids directly, so no remap.
export const itemSpritePath = (item: string) => `itemicons/${item}.png`;
export function itemSpriteUrl(item: string): string {
  return bestUrl(itemSpritePath(item));
}

// Showdown trainer-sprite keys that don't match the milestone id's trailer.
const TRAINER_ALIAS: Record<string, string> = {
  wake: 'crasherwake',
  // Radical Red (Kanto/FireRed) uses bare Kanto E4 + Lt. Surge ids; Showdown
  // files them under different keys (gen-1 variants / the "lt" prefix).
  surge: 'ltsurge',
  lorelei: 'lorelei-gen1',
  agatha: 'agatha-gen1',
};

/** Best-effort Showdown trainer key from a milestone id (e.g. `gym-1-roark`
 * → `roark`, `gym-4-wake` → `crasherwake`). The sprite hides itself on a miss. */
export function trainerKeyFromMilestone(id: string): string {
  const tail = id.split('-').pop() ?? id;
  return TRAINER_ALIAS[tail] ?? tail;
}

// Trainer classes whose squashed name doesn't match a real Showdown sprite
// filename, remapped to the closest sprite that exists. Every value here was
// verified to return 200 on the Showdown trainers CDN. Classes with no
// reasonable Showdown match (Commander, Galactic Boss, Tamer, Gamer, PI,
// Game Freak, League Club, Macro Cosmos, Rail Staff, ...) are
// deliberately omitted so they fall through to the generic TrainerSprite fallback.
const TRAINER_CLASS_ALIAS: Record<string, string> = {
  coachtrainer: 'acetrainer', // SwSh generic trainer class → generic ace sprite
  gymtrainer: 'acetrainer',
  student: 'schoolkid',
  fisher: 'fisherman',
  rocker: 'guitarist',
  ranchers: 'rancher',
  policeofficer: 'policeman',
  daringcouple: 'youngcouple',
  medicalteam: 'doctor',
  // Team grunts: datasets prefix "Team", Showdown files don't.
  teamgalacticgrunt: 'galacticgrunt',
  teamrocketgrunt: 'rocketgrunt',
  teamyellgrunt: 'yellgrunt',
  teamyellgrunts: 'yellgrunt',
  teamyellgruntgymtrainer: 'yellgrunt',
  // classes whose squashed name has no Showdown file (verified 200 targets)
  aceduo: 'acetrainer',
  furisodegirl: 'kimonogirl',
  hexmaniac: 'hexmaniac-gen6',
  honeymooners: 'youngcouple-gen6',
  madam: 'lady',
  model: 'beauty',
  musiccrew: 'musician',
  mysterioussisters: 'twins-gen6',
  pokefanfamily: 'pokefan',
  punkcouple: 'punkguy',
  rangers: 'pokemonranger',
  swimmerm: 'swimmer-gen6',
  teamflare: 'flaregrunt',
  teamyell: 'yellgrunt',
  colleagues: 'worker',
  engineer: 'worker',
};

/** Best-effort Showdown trainer key from a trainer class ("Ace Trainer" →
 * `acetrainer`, "Pokéfan" → `pokefan`). Showdown keys class sprites by the
 * squashed class name; classes whose squashed name has no Showdown file are
 * remapped via TRAINER_CLASS_ALIAS. Any remaining miss renders the generic
 * fallback sprite (see TrainerSprite), never nothing. */
export function trainerKeyFromClass(cls: string): string {
  const squashed = cls
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // é → e (Pokéfan, Pokémon Ranger)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return TRAINER_CLASS_ALIAS[squashed] ?? squashed;
}

// Named story bosses whose Showdown sprite is keyed by CHARACTER name, not
// their generic trainer class — Commander / Galactic Boss have no class sprite,
// but mars/jupiter/saturn/cyrus.png all exist. Verified 200 on the CDN.
const TRAINER_NAME_SPRITE: Record<string, string> = {
  mars: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
  cyrus: 'cyrus',
  // Legends: Arceus story trainers (area trainers, keyed by character name)
  reiakari: 'akari',
  mai: 'mai',
  lian: 'lian',
  irida: 'irida',
  adaman: 'adaman',
  coin: 'coin',
  clover: 'clover',
  charm: 'charm',
  melli: 'melli',
  ingo: 'ingo-hisui',
  gaeric: 'gaeric',
  sabi: 'sabi',
  beni: 'beni',
  kamado: 'kamado',
  volo: 'volo',
  // X/Y gym leaders met as area trainers ("Leader" / "Successor" classes)
  grant: 'grant',
  korrina: 'korrina',
  valerie: 'valerie',
  // Indigo Disk BB League Elite Four
  crispin: 'crispin',
  lacey: 'lacey',
  amarys: 'amarys',
  drayton: 'drayton',
  kieran: 'kieran',
  // "Pokémon Trainer" / "Pokémon Professor" characters (no class sprite)
  carmine: 'carmine',
  piers: 'piers',
  sordward: 'sordward',
  shielbert: 'shielbert',
  sycamore: 'sycamore',
  tierno: 'tierno',
  trevor: 'trevor',
};

/** A dataset "trainer" that is really a lone Pokémon fight (Legends: Arceus's
 * "Alpha Pokémon" / "Story Pokémon"): its class ENDS in "Pokémon". A class that
 * merely contains the word ("Pokémon Ranger", "Pokémon Breeder", "Pokémon
 * Trainer") is a person and gets a trainer sprite. */
export const isPokemonFightClass = (cls?: string): boolean => /\bpok[eé]mon$/i.test((cls ?? '').trim());

/** Character-name key: drop any "(w/ Barry)" parenthetical, then squash like a
 * class name. "Mars (w/ Barry)" → "mars". */
function trainerNameKey(name: string): string {
  return name
    .split('(')[0]
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Best Showdown trainer-sprite key for a dataset trainer: a named story boss
 * (Mars/Jupiter/Saturn/Cyrus) gets their own character sprite; everyone else
 * falls back to their class sprite. undefined only when neither resolves. */
export function trainerSpriteKeyFor(t: { name?: string; class?: string }): string | undefined {
  if (t.name) {
    const named = TRAINER_NAME_SPRITE[trainerNameKey(t.name)];
    if (named) return named;
  }
  return t.class ? trainerKeyFromClass(t.class) : undefined;
}

export const NATURES = [
  'adamant', 'bashful', 'bold', 'brave', 'calm', 'careful', 'docile', 'gentle',
  'hardy', 'hasty', 'impish', 'jolly', 'lax', 'lonely', 'mild', 'modest',
  'naive', 'naughty', 'quiet', 'quirky', 'rash', 'relaxed', 'sassy', 'serious', 'timid',
] as const;
