// The Terarium (The Indigo Disk DLC) — an alternate map toggled from Paldea in
// Scarlet/Violet. No artwork ships for it, so it renders as a LABELLED
// schematic: Central Plaza at the hub of the dome with the four biomes around
// it, Blueberry Academy at the entrance, and each cave beside its biome
// (Chargestone Cavern in the Polar Biome, Torchlit Labyrinth in the Canyon
// Biome). Approximate placement, not calibrated to the in-game map.
import type { GameMap } from './types';

const W = 180;
const H = 46;

export const TERARIUM_MAP: GameMap = {
  // extra width on the right keeps the last column clear of the zoom controls
  viewBox: { w: 790, h: 560 },
  ariaLabel: 'Terarium map (schematic)',
  nodes: [
    { id: 'polar-biome', x: 260, y: 30, w: W, h: H, kind: 'route' },
    { id: 'chargestone-cavern', x: 480, y: 30, w: W, h: H, kind: 'cave' },
    { id: 'canyon-biome', x: 30, y: 200, w: W, h: H, kind: 'route' },
    { id: 'torchlit-labyrinth', x: 30, y: 290, w: W, h: H, kind: 'cave' },
    { id: 'central-plaza', x: 260, y: 200, w: W, h: H, kind: 'town' },
    { id: 'coastal-biome', x: 490, y: 200, w: W, h: H, kind: 'route' },
    { id: 'savanna-biome', x: 260, y: 370, w: W, h: H, kind: 'route' },
    { id: 'blueberry-academy', x: 260, y: 480, w: W, h: H, kind: 'city' },
  ],
  edges: [
    ['blueberry-academy', 'savanna-biome'],
    ['savanna-biome', 'central-plaza'],
    ['central-plaza', 'polar-biome'],
    ['central-plaza', 'canyon-biome'],
    ['central-plaza', 'coastal-biome'],
    ['polar-biome', 'chargestone-cavern'],
    ['canyon-biome', 'torchlit-labyrinth'],
  ],
};
