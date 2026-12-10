// Kalos (Pokémon X / Y). Backdrop is Alex's labelled region map
// (public/maps/kalos.jpg, 736x478 — the 3DS UI strip under the map is cropped off); each box sits on its area's label. Three
// areas aren't labelled on the image and are placed by where they are in-game:
// the Tower of Mastery (Shalour City), Team Flare's Secret HQ (beneath
// Geosenge Town) and the postgame Unknown Dungeon (Pokémon Village).
import type { GameMap } from './types';

export const KALOS_MAP: GameMap = {
  viewBox: { w: 736, h: 478 },
  backdropSrc: '/maps/kalos.jpg',
  ariaLabel: 'Kalos region map',
  nodes: [
    { id: 'aquacorde-town', x: 449, y: 347, w: 76, h: 22, kind: 'town' },
    { id: 'route-2', x: 470, y: 325, w: 30, h: 18, kind: 'route' },
    { id: 'santalune-forest', x: 451, y: 307, w: 96, h: 16, kind: 'forest' },
    { id: 'route-3', x: 455, y: 287, w: 30, h: 18, kind: 'route' },
    { id: 'route-4', x: 406, y: 222, w: 30, h: 20, kind: 'route' },
    { id: 'lumiose-city', x: 338, y: 159, w: 84, h: 44, kind: 'city' },
    { id: 'route-5', x: 318, y: 226, w: 30, h: 20, kind: 'route' },
    { id: 'route-6', x: 243, y: 233, w: 30, h: 20, kind: 'route' },
    { id: 'parfum-palace', x: 191, y: 208, w: 70, h: 18, kind: 'landmark' },
    { id: 'route-7', x: 210, y: 267, w: 30, h: 20, kind: 'route' },
    { id: 'cyllage-city', x: 75, y: 264, w: 64, h: 24, kind: 'city' },
    { id: 'route-8', x: 129, y: 311, w: 30, h: 20, kind: 'route' },
    { id: 'ambrette-town', x: 117, y: 354, w: 76, h: 24, kind: 'town' },
    { id: 'route-9', x: 207, y: 356, w: 30, h: 20, kind: 'route' },
    { id: 'route-10', x: 79, y: 245, w: 30, h: 18, kind: 'route' },
    { id: 'route-11', x: 67, y: 200, w: 30, h: 18, kind: 'route' },
    { id: 'reflection-cave', x: 44, y: 183, w: 70, h: 16, kind: 'cave' },
    { id: 'shalour-city', x: 81, y: 160, w: 70, h: 22, kind: 'city' },
    { id: 'tower-of-mastery', x: 44, y: 143, w: 28, h: 18, kind: 'landmark' }, // in Shalour City (not labelled on the map)
    { id: 'route-12', x: 165, y: 147, w: 30, h: 20, kind: 'route' },
    { id: 'route-13', x: 303, y: 153, w: 30, h: 20, kind: 'route' },
    { id: 'route-14', x: 364, y: 95, w: 30, h: 20, kind: 'route' },
    { id: 'laverre-city', x: 347, y: 45, w: 66, h: 24, kind: 'city' },
    { id: 'route-15', x: 429, y: 90, w: 30, h: 20, kind: 'route' },
    { id: 'route-16', x: 425, y: 154, w: 30, h: 20, kind: 'route' },
    { id: 'frost-cavern', x: 498, y: 102, w: 62, h: 18, kind: 'cave' },
    { id: 'route-17', x: 566, y: 154, w: 30, h: 20, kind: 'route' },
    { id: 'route-18', x: 652, y: 194, w: 30, h: 18, kind: 'route' },
    { id: 'couriway-town', x: 648, y: 213, w: 72, h: 22, kind: 'town' },
    { id: 'route-19', x: 644, y: 237, w: 30, h: 18, kind: 'route' },
    { id: 'route-20', x: 589, y: 308, w: 30, h: 20, kind: 'route' },
    { id: 'pokemon-village', x: 557, y: 356, w: 74, h: 18, kind: 'town' },
    { id: 'route-21', x: 554, y: 259, w: 26, h: 18, kind: 'route' },
    { id: 'route-22', x: 495, y: 259, w: 28, h: 18, kind: 'route' },
    { id: 'victory-road', x: 523, y: 249, w: 32, h: 26, kind: 'cave' },
    { id: 'azure-bay', x: 195, y: 107, w: 56, h: 18, kind: 'landmark' },
    { id: 'glittering-cave', x: 243, y: 352, w: 46, h: 28, kind: 'cave' },
    { id: 'connecting-cave', x: 152, y: 264, w: 46, h: 28, kind: 'cave' },
    { id: 'team-flare-secret-hq', x: 30, y: 220, w: 64, h: 22, kind: 'landmark' }, // beneath Geosenge Town
    { id: 'terminus-cave', x: 684, y: 164, w: 40, h: 28, kind: 'cave' },
    { id: 'lost-hotel', x: 408, y: 117, w: 48, h: 18, kind: 'landmark' },
    { id: 'sea-spirits-den', x: 150, y: 80, w: 70, h: 16, kind: 'cave' },
    { id: 'unknown-dungeon', x: 564, y: 378, w: 60, h: 16, kind: 'cave' }, // postgame, by Pokémon Village (not labelled on the map)
  ],
  edges: [],
};
