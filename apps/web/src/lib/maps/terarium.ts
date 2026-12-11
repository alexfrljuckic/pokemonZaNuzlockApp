// The Terarium (The Indigo Disk DLC) — an alternate map toggled from Paldea in
// Scarlet/Violet. No artwork ships for it, so it renders as a LABELLED
// schematic of the dome: Central Plaza at the hub, the four biomes in their
// quadrants (Polar NW, Coastal NE, Canyon SW, Savanna SE — from where Serebii's
// spawn-map markers for each biome cluster), each cave beside its biome
// (Chargestone Cavern in the Polar Biome, Torchlit Labyrinth in the Canyon
// Biome), and Blueberry Academy below, connected to the plaza.
import type { GameMap } from './types';

const W = 180;
const H = 46;

export const TERARIUM_MAP: GameMap = {
  // extra width on the right keeps the last column clear of the zoom controls
  viewBox: { w: 790, h: 560 },
  ariaLabel: 'Terarium map (schematic)',
  nodes: [
    { id: 'polar-biome', x: 40, y: 40, w: W, h: H, kind: 'route' },
    { id: 'chargestone-cavern', x: 40, y: 120, w: W, h: H, kind: 'cave' },
    { id: 'coastal-biome', x: 520, y: 40, w: W, h: H, kind: 'route' },
    { id: 'central-plaza', x: 280, y: 220, w: W, h: H, kind: 'town' },
    { id: 'canyon-biome', x: 40, y: 330, w: W, h: H, kind: 'route' },
    { id: 'torchlit-labyrinth', x: 40, y: 410, w: W, h: H, kind: 'cave' },
    { id: 'savanna-biome', x: 520, y: 330, w: W, h: H, kind: 'route' },
    { id: 'blueberry-academy', x: 280, y: 490, w: W, h: H, kind: 'city' },
  ],
  edges: [
    ['blueberry-academy', 'central-plaza'],
    ['central-plaza', 'polar-biome'],
    ['central-plaza', 'coastal-biome'],
    ['central-plaza', 'canyon-biome'],
    ['central-plaza', 'savanna-biome'],
    ['polar-biome', 'chargestone-cavern'],
    ['canyon-biome', 'torchlit-labyrinth'],
  ],
};
