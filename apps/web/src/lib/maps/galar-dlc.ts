// Sword/Shield DLC regions as alternate maps toggled from Galar (like SV's
// Kitakami / Terarium). Backdrops are the islands' panels from the official
// labeled map, cropped to their visible bounds and theme-transparent.
import type { GameMap } from './types';

export const ISLE_OF_ARMOR_MAP: GameMap = {
  viewBox: { w: 400, h: 408 },
  backdropSrc: '/maps/galar-isle-of-armor.png',
  ariaLabel: 'Isle of Armor map',
  nodes: [
    { id: 'honeycalm-island', x: 117, y: 43, w: 55, h: 45, kind: 'route' },
    { id: 'honeycalm-sea', x: 60, y: 93, w: 52, h: 45, kind: 'route' },
    { id: 'potbottom-desert', x: 208, y: 57, w: 72, h: 40, kind: 'route' },
    { id: 'warm-up-tunnel', x: 237, y: 100, w: 52, h: 37, kind: 'cave' },
    { id: 'challenge-road', x: 178, y: 100, w: 55, h: 37, kind: 'route' },
    { id: 'brawlers-cave', x: 142, y: 125, w: 48, h: 37, kind: 'cave' },
    { id: 'forest-of-focus', x: 192, y: 138, w: 62, h: 42, kind: 'forest' },
    { id: 'loop-lagoon', x: 253, y: 145, w: 55, h: 42, kind: 'route' },
    { id: 'fields-of-honor', x: 93, y: 135, w: 52, h: 42, kind: 'route' },
    { id: 'challenge-beach', x: 128, y: 165, w: 55, h: 40, kind: 'route' },
    { id: 'soothing-wetlands', x: 148, y: 205, w: 65, h: 40, kind: 'route' },
    { id: 'training-lowlands', x: 205, y: 192, w: 62, h: 40, kind: 'route' },
    { id: 'courageous-cavern', x: 233, y: 230, w: 55, h: 37, kind: 'cave' },
    { id: 'workout-sea', x: 298, y: 93, w: 62, h: 45, kind: 'route' },
    { id: 'stepping-stone-sea', x: 283, y: 247, w: 65, h: 45, kind: 'route' },
    { id: 'insular-sea', x: 57, y: 152, w: 52, h: 45, kind: 'route' },
  ],
  edges: [],
};

export const CROWN_TUNDRA_MAP: GameMap = {
  viewBox: { w: 400, h: 478 },
  backdropSrc: '/maps/galar-crown-tundra.png',
  ariaLabel: 'Crown Tundra map',
  nodes: [
    { id: 'path-to-the-peak', x: 165, y: 60, w: 45, h: 38, kind: 'route' },
    { id: 'tunnel-to-the-top', x: 178, y: 108, w: 47, h: 33, kind: 'cave' },
    { id: 'frostpoint-field', x: 123, y: 100, w: 45, h: 33, kind: 'route' },
    { id: 'old-cemetery', x: 92, y: 132, w: 45, h: 33, kind: 'route' },
    { id: 'snowslide-slope', x: 145, y: 152, w: 55, h: 45, kind: 'route' },
    { id: 'slippery-slope', x: 57, y: 173, w: 55, h: 48, kind: 'route' },
    { id: 'giants-foot', x: 238, y: 180, w: 47, h: 42, kind: 'route' },
    { id: 'three-point-pass', x: 288, y: 198, w: 33, h: 28, kind: 'route' },
    { id: 'frigid-sea', x: 337, y: 188, w: 58, h: 42, kind: 'route' },
    { id: 'roaring-sea-caves', x: 302, y: 233, w: 38, h: 28, kind: 'cave' },
    { id: 'giants-bed', x: 128, y: 260, w: 122, h: 67, kind: 'route' },
    { id: 'ballimere-lake', x: 123, y: 388, w: 62, h: 47, kind: 'route' },
    { id: 'lakeside-cave', x: 235, y: 348, w: 38, h: 28, kind: 'cave' },
    { id: 'dyna-tree-hill', x: 168, y: 360, w: 47, h: 35, kind: 'landmark' },
  ],
  edges: [],
};
