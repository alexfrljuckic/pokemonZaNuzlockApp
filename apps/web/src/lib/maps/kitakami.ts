// Kitakami (The Teal Mask DLC) — an alternate map toggled from Paldea in
// Scarlet/Violet. Backdrop is Alex's in-game map screenshot with area names
// added (public/maps/kitakami.png, 440x440); node boxes are calibrated to it.
//
// 12 boxes sit on the names written on the image. Crystal Pool is the summit
// pool. Four areas the image doesn't name are placed from Serebii's spawn-map
// markers (assigning each spawn table to the one area whose species list
// contains it), which are coarse but agree on direction: Reveler's Road runs
// north-east out of Mossui Town towards Kitakami Hall (the festival road),
// Kitakami Road runs south past Apple Hills, and Chilling Waterhead sits north
// of the summit. Dreaded Den has no spawn data (no wild Pokémon); it's on Oni
// Mountain's north-west slope, per Serebii's description.
import type { GameMap } from './types';

export const KITAKAMI_MAP: GameMap = {
  viewBox: { w: 440, h: 440 },
  backdropSrc: '/maps/kitakami.png',
  ariaLabel: 'Kitakami region map',
  nodes: [
    { id: 'paradise-barrens', x: 50, y: 48, w: 92, h: 42, kind: 'route' },
    { id: 'kitakami-wilds', x: 198, y: 30, w: 78, h: 36, kind: 'route' },
    { id: 'timeless-woods', x: 300, y: 28, w: 88, h: 42, kind: 'forest' },
    { id: 'dreaded-den', x: 140, y: 98, w: 50, h: 30, kind: 'cave' }, // Oni Mountain slope (Serebii text)
    { id: 'chilling-waterhead', x: 222, y: 128, w: 40, h: 34, kind: 'landmark' }, // from Serebii spawn markers
    { id: 'infernal-pass', x: 98, y: 155, w: 64, h: 34, kind: 'route' },
    { id: 'crystal-pool', x: 180, y: 190, w: 54, h: 40, kind: 'landmark' },
    { id: 'wistful-fields', x: 18, y: 250, w: 72, h: 40, kind: 'route' },
    { id: 'oni-mountain', x: 222, y: 255, w: 64, h: 34, kind: 'landmark' },
    { id: 'kitakami-hall', x: 298, y: 246, w: 72, h: 40, kind: 'landmark' },
    { id: 'fellhorn-gorge', x: 352, y: 196, w: 72, h: 46, kind: 'route' },
    { id: 'revelers-road', x: 266, y: 290, w: 44, h: 30, kind: 'route' }, // from Serebii spawn markers
    { id: 'loyalty-plaza', x: 156, y: 318, w: 72, h: 34, kind: 'landmark' },
    { id: 'mossui-town', x: 231, y: 328, w: 58, h: 34, kind: 'town' },
    { id: 'apple-hills', x: 162, y: 360, w: 70, h: 32, kind: 'route' },
    { id: 'mossfell-confluence', x: 366, y: 362, w: 70, h: 44, kind: 'route' },
    { id: 'kitakami-road', x: 196, y: 394, w: 58, h: 30, kind: 'route' }, // from Serebii spawn markers
  ],
  // decorative, schematic fallback only (drawn when the backdrop fails to load)
  edges: [
    ['mossui-town', 'loyalty-plaza'],
    ['mossui-town', 'revelers-road'],
    ['loyalty-plaza', 'apple-hills'],
    ['apple-hills', 'kitakami-road'],
    ['revelers-road', 'kitakami-hall'],
    ['kitakami-hall', 'fellhorn-gorge'],
    ['kitakami-hall', 'mossfell-confluence'],
    ['oni-mountain', 'crystal-pool'],
    ['crystal-pool', 'chilling-waterhead'],
    ['chilling-waterhead', 'kitakami-wilds'],
    ['kitakami-wilds', 'timeless-woods'],
    ['crystal-pool', 'infernal-pass'],
    ['infernal-pass', 'dreaded-den'],
    ['dreaded-den', 'paradise-barrens'],
    ['infernal-pass', 'wistful-fields'],
  ],
};
