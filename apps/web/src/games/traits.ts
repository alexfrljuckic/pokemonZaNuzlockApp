import { ALL_TYPES } from '../lib/typeChart';
import type { MonTraitDef } from './types';

// Shared per-Pokémon option definitions; each game's config lists the ones it has.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Scarlet/Violet: the type a Pokémon Terastallizes into. */
export const TERA_TYPE: MonTraitDef = {
  id: 'teraType',
  label: 'Tera Type',
  kind: 'select',
  options: [...ALL_TYPES, 'stellar'],
  chip: (v) => `Tera ${cap(String(v))}`,
  hint: 'The type this Pokémon becomes when it Terastallizes.',
};

// Species with a Gigantamax form in Sword/Shield (incl. the Isle of Armor and
// Crown Tundra additions). Toxtricity and Urshifu match every form.
const GIGANTAMAX = new Set([
  'venusaur', 'charizard', 'blastoise', 'butterfree', 'pikachu', 'meowth', 'machamp', 'gengar',
  'kingler', 'lapras', 'eevee', 'snorlax', 'garbodor', 'melmetal', 'rillaboom', 'cinderace',
  'inteleon', 'corviknight', 'orbeetle', 'drednaw', 'coalossal', 'flapple', 'appletun',
  'sandaconda', 'centiskorch', 'hatterene', 'grimmsnarl', 'alcremie', 'copperajah', 'duraludon',
]);
export const canGigantamax = (species: string): boolean =>
  GIGANTAMAX.has(species) || species.startsWith('toxtricity') || species.startsWith('urshifu');

/** Sword/Shield: whether this Pokémon has the Gigantamax Factor. */
export const GIGANTAMAX_FACTOR: MonTraitDef = {
  id: 'gigantamax',
  label: 'Gigantamax Factor',
  kind: 'flag',
  chip: () => 'G-Max',
  hint: 'It Gigantamaxes instead of Dynamaxing (only species with a Gigantamax form).',
  appliesTo: canGigantamax,
};

/** Legends: Arceus / Z-A: a bigger, stronger Alpha Pokémon. */
export const ALPHA: MonTraitDef = {
  id: 'alpha',
  label: 'Alpha',
  kind: 'flag',
  chip: () => 'Alpha',
  hint: 'Caught as an Alpha: larger, with higher stats.',
};
