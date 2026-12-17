import type { GameDataset } from '@nuzlocke/engine';
import dataset from '@nuzlocke/datasets/games/sv.json';
import { KITAKAMI_MAP } from '../lib/maps/kitakami';
import { PALDEA_MAP } from '../lib/maps/paldea';
import { TERARIUM_MAP } from '../lib/maps/terarium';
import { TERA_TYPE } from './traits';
import type { GameAppConfig } from './types';

export const svConfig: GameAppConfig = {
  dataset: dataset as GameDataset,
  cardColor: '#c8102e',
  map: PALDEA_MAP,
  mapName: 'Paldea',
  // DLC regions are separate maps; their toggles appear only when the run has
  // the 'dlc-content' rule on (the areas are filtered out otherwise).
  altMaps: [
    { id: 'kitakami', name: 'Kitakami', button: 'View Kitakami (The Teal Mask)', tag: 'dlc:teal-mask', map: KITAKAMI_MAP },
    { id: 'terarium', name: 'Terarium', button: 'View the Terarium (The Indigo Disk)', tag: 'dlc:indigo-disk', map: TERARIUM_MAP },
  ],
  // gyms / titans / Team Star bases are cleared in any order the player likes
  openBossOrder: true,
  monTraits: [TERA_TYPE],
  versions: {
    scarlet: { mascot: 'koraidon', theme: { id: 'sv-scarlet', name: 'Scarlet' } },
    violet: { mascot: 'miraidon', theme: { id: 'sv-violet', name: 'Violet' } },
  },
};
