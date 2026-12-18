// Galar (base region) for the SwSh interactive map. Backdrop
// public/maps/galar.png (382x976) is the official labeled map's panel
// (Postwick south / Wyndon north, cities labeled, wild-area points numbered
// 1-26), theme-transparent so the app's --bg-inset shows through. The two DLC
// islands are their own alternate maps (galar-dlc.ts), toggled from this one.
// Calibrated with the debug overlay (stroke the map SVG's rects).
import type { GameMap } from './types';

export const GALAR_MAP: GameMap = {
  viewBox: { w: 382, h: 976 },
  backdropSrc: '/maps/galar.png',
  ariaLabel: 'Galar route map',
  nodes: [
    // — south: Postwick / Wedgehurst / Route 1-2 into the South Wild Area —
    { id: 'postwick', x: 207, y: 893, w: 55, h: 45, kind: 'town' },
    { id: 'wedgehurst', x: 247, y: 846, w: 55, h: 42, kind: 'town' },
    // Slumbering Weald: the blue "1" circle west of Postwick (first visit), and
    // the same forest's post-game spawns as a second box beside it
    { id: 'slumbering-weald', x: 101, y: 910, w: 30, h: 28, kind: 'forest' },
    { id: 'slumbering-weald-post-game', x: 72, y: 910, w: 28, h: 28, kind: 'forest' },
    { id: 'route-1', x: 182, y: 883, w: 45, h: 35, kind: 'route' },
    { id: 'route-2', x: 222, y: 800, w: 55, h: 42, kind: 'route' },
    // — South Wild Area: the lakes cluster, calibrated onto the official map's
    //   numbered points (4-12). Dense but hover tooltips carry the names —
    { id: 'watchtower-ruins', x: 124, y: 681, w: 30, h: 24, kind: 'route' },
    { id: 'east-lake-axewell', x: 162, y: 688, w: 30, h: 24, kind: 'route' },
    { id: 'north-lake-miloch', x: 210, y: 685, w: 30, h: 24, kind: 'route' },
    { id: 'west-lake-axewell', x: 121, y: 707, w: 30, h: 24, kind: 'route' },
    { id: 'axews-eye', x: 152, y: 712, w: 30, h: 24, kind: 'route' },
    { id: 'south-lake-miloch', x: 199, y: 740, w: 30, h: 24, kind: 'route' },
    { id: 'giants-seat', x: 219, y: 739, w: 30, h: 24, kind: 'route' },
    { id: 'rolling-fields', x: 141, y: 748, w: 30, h: 24, kind: 'route' },
    { id: 'dappled-grove', x: 116, y: 761, w: 30, h: 24, kind: 'route' },
    // — Motostoke (Fire Gym) + its mine / routes —
    { id: 'motostoke', x: 137, y: 593, w: 78, h: 55, kind: 'city' },
    { id: 'route-3', x: 90, y: 615, w: 34, h: 28, kind: 'route' },
    { id: 'galar-mine', x: 57, y: 588, w: 48, h: 42, kind: 'cave' },
    // — Turffield (Grass Gym) + Route 4/5 west —
    { id: 'turffield', x: 65, y: 523, w: 56, h: 46, kind: 'town' },
    { id: 'route-4', x: 50, y: 559, w: 34, h: 28, kind: 'route' },
    { id: 'route-5', x: 124, y: 541, w: 34, h: 28, kind: 'route' },
    // — Hulbury (Water Gym) east + Galar Mine No.2 —
    { id: 'hulbury', x: 277, y: 510, w: 58, h: 45, kind: 'city' },
    { id: 'galar-mine-no-2', x: 250, y: 576, w: 50, h: 40, kind: 'cave' },
    // — Motostoke Outskirts (#15) + Riverbank (#13) around Motostoke, into the
    //   North Wild Area (Bridge Field / Giant's Cap / Dusty Bowl / Lake of Outrage) —
    { id: 'motostoke-outskirts', x: 219, y: 614, w: 34, h: 28, kind: 'route' },
    { id: 'motostoke-riverbank', x: 208, y: 639, w: 28, h: 24, kind: 'route' },
    { id: 'bridge-field', x: 197, y: 581, w: 28, h: 24, kind: 'route' },
    { id: 'giants-cap', x: 155, y: 506, w: 28, h: 24, kind: 'route' },
    { id: 'dusty-bowl', x: 179, y: 516, w: 28, h: 24, kind: 'route' },
    { id: 'lake-of-outrage', x: 140, y: 497, w: 28, h: 24, kind: 'route' },
    { id: 'postgame-route-10-hero-path', x: 197, y: 487, w: 28, h: 24, kind: 'route' },
    { id: 'giants-mirror', x: 199, y: 514, w: 28, h: 24, kind: 'route' },
    { id: 'stony-wilderness', x: 197, y: 537, w: 28, h: 24, kind: 'route' },
    // — Hammerlocke (Dragon Gym) central + Route 6 west to Stow/Ballonlea —
    { id: 'hammerlocke', x: 134, y: 450, w: 80, h: 55, kind: 'city' },
    { id: 'route-6', x: 93, y: 443, w: 34, h: 28, kind: 'route' },
    { id: 'stow-on-side', x: 84, y: 410, w: 56, h: 46, kind: 'town' },
    { id: 'glimwood-tangle', x: 64, y: 356, w: 58, h: 46, kind: 'forest' },
    { id: 'ballonlea', x: 44, y: 311, w: 52, h: 44, kind: 'town' },
    // — Route 7/8 east to Circhester (Rock/Ice Gym), Route 9 to Spikemuth —
    { id: 'route-7', x: 233, y: 464, w: 34, h: 28, kind: 'route' },
    { id: 'route-8', x: 248, y: 407, w: 34, h: 28, kind: 'route' },
    { id: 'circhester', x: 267, y: 300, w: 60, h: 46, kind: 'city' },
    { id: 'circhester-bay', x: 250, y: 350, w: 44, h: 42, kind: 'route' },
    { id: 'route-9', x: 321, y: 368, w: 34, h: 28, kind: 'route' },
    { id: 'spikemuth', x: 310, y: 406, w: 52, h: 42, kind: 'town' },
    // — Route 10 up to Wyndon (Pokémon League / Rose Tower) —
    { id: 'route-10', x: 165, y: 240, w: 55, h: 95, kind: 'route' },
    { id: 'wyndon', x: 114, y: 110, w: 122, h: 96, kind: 'city' },
  ],
  edges: [
    ['route-1', 'route-2'],
    ['route-2', 'rolling-fields'],
    ['rolling-fields', 'motostoke-riverbank'],
    ['motostoke-riverbank', 'motostoke'],
    ['motostoke', 'route-3'],
    ['route-3', 'galar-mine'],
    ['galar-mine', 'route-4'],
    ['route-4', 'route-5'],
    ['route-5', 'hulbury'],
    ['motostoke', 'bridge-field'],
    ['bridge-field', 'giants-cap'],
    ['giants-cap', 'dusty-bowl'],
    ['giants-cap', 'lake-of-outrage'],
    ['giants-cap', 'hammerlocke'],
    ['hammerlocke', 'route-6'],
    ['route-6', 'stow-on-side'],
    ['stow-on-side', 'glimwood-tangle'],
    ['glimwood-tangle', 'ballonlea'],
    ['hammerlocke', 'route-7'],
    ['route-7', 'route-8'],
    ['route-8', 'circhester'],
    ['hulbury', 'galar-mine-no-2'],
    ['galar-mine-no-2', 'motostoke'],
    ['circhester', 'circhester-bay'],
    ['circhester-bay', 'route-9'],
    ['route-9', 'spikemuth'],
    ['route-9', 'route-10'],
  ],
};
