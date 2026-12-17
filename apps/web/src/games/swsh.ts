import type { GameDataset } from '@nuzlocke/engine';
import dataset from '@nuzlocke/datasets/games/swsh.json';
import { GALAR_MAP } from '../lib/maps/galar';
import { CROWN_TUNDRA_MAP, ISLE_OF_ARMOR_MAP } from '../lib/maps/galar-dlc';
import { GIGANTAMAX_FACTOR } from './traits';
import type { GameAppConfig } from './types';

export const swshConfig: GameAppConfig = {
  dataset: dataset as GameDataset,
  cardColor: '#00a2d8',
  map: GALAR_MAP,
  mapName: 'Galar',
  // DLC islands are separate maps; their toggles appear only when the run has
  // the 'dlc-content' rule on (the areas are filtered out otherwise).
  altMaps: [
    { id: 'isle-of-armor', name: 'Isle of Armor', button: 'View the Isle of Armor', tag: 'dlc:isle-of-armor', map: ISLE_OF_ARMOR_MAP },
    { id: 'crown-tundra', name: 'Crown Tundra', button: 'View the Crown Tundra', tag: 'dlc:crown-tundra', map: CROWN_TUNDRA_MAP },
  ],
  monTraits: [GIGANTAMAX_FACTOR],
  versions: {
    sword: { mascot: 'zacian', theme: { id: 'swsh-sword', name: 'Sword' } },
    shield: { mascot: 'zamazenta', theme: { id: 'swsh-shield', name: 'Shield' } },
  },
};
