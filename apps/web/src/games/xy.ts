import type { GameDataset } from '@nuzlocke/engine';
import dataset from '@nuzlocke/datasets/games/xy.json';
import { KALOS_MAP } from '../lib/maps/kalos';
import type { GameAppConfig } from './types';

// Pokémon X / Y (3DS, Gen 6): a classic route-based game — one first encounter
// per route/area, linear gym order (no open-order boss picker).
export const xyConfig: GameAppConfig = {
  dataset: dataset as GameDataset,
  cardColor: '#2f6fd0',
  map: KALOS_MAP,
  mapName: 'Kalos',
  versions: {
    x: { mascot: 'xerneas', theme: { id: 'xy-x', name: 'X' } },
    y: { mascot: 'yveltal', theme: { id: 'xy-y', name: 'Y' } },
  },
};
