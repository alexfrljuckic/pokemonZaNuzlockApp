// Kitakami (The Teal Mask DLC) — an alternate map toggled from Paldea in
// Scarlet/Violet. No artwork ships for it, so it renders as a LABELLED
// schematic (RouteMap names each box when there's no backdrop). Boxes follow the
// region's rough geography — Oni Mountain at the centre with Crystal Pool and
// Dreaded Den on it, Mossui Town and Kitakami Road in the south-east, the
// gorges/barrens/waterhead across the north, woods and fields to the west — but
// they are approximate, not calibrated to the in-game map. To add art later:
// drop an image in public/maps, set backdropSrc, and calibrate the boxes to it.
import type { GameMap } from './types';

const W = 160;
const H = 46;

export const KITAKAMI_MAP: GameMap = {
  // extra width on the right keeps the last column clear of the zoom controls
  viewBox: { w: 930, h: 590 },
  ariaLabel: 'Kitakami region map (schematic)',
  nodes: [
    { id: 'chilling-waterhead', x: 30, y: 30, w: W, h: H, kind: 'landmark' },
    { id: 'paradise-barrens', x: 230, y: 30, w: W, h: H, kind: 'route' },
    { id: 'fellhorn-gorge', x: 430, y: 30, w: W, h: H, kind: 'route' },
    { id: 'infernal-pass', x: 630, y: 30, w: W, h: H, kind: 'route' },
    { id: 'timeless-woods', x: 30, y: 150, w: W, h: H, kind: 'forest' },
    { id: 'dreaded-den', x: 230, y: 150, w: W, h: H, kind: 'cave' },
    { id: 'crystal-pool', x: 430, y: 150, w: W, h: H, kind: 'landmark' },
    { id: 'kitakami-hall', x: 630, y: 150, w: W, h: H, kind: 'landmark' },
    { id: 'wistful-fields', x: 30, y: 270, w: W, h: H, kind: 'route' },
    { id: 'oni-mountain', x: 230, y: 270, w: 360, h: H, kind: 'landmark' },
    { id: 'apple-hills', x: 630, y: 270, w: W, h: H, kind: 'route' },
    { id: 'mossfell-confluence', x: 30, y: 390, w: W, h: H, kind: 'route' },
    { id: 'kitakami-wilds', x: 230, y: 390, w: W, h: H, kind: 'route' },
    { id: 'loyalty-plaza', x: 430, y: 390, w: W, h: H, kind: 'landmark' },
    { id: 'kitakami-road', x: 630, y: 390, w: W, h: H, kind: 'route' },
    { id: 'mossui-town', x: 430, y: 510, w: W, h: H, kind: 'town' },
  ],
  edges: [
    ['mossui-town', 'kitakami-road'],
    ['mossui-town', 'loyalty-plaza'],
    ['kitakami-road', 'apple-hills'],
    ['apple-hills', 'kitakami-hall'],
    ['loyalty-plaza', 'oni-mountain'],
    ['kitakami-wilds', 'oni-mountain'],
    ['mossfell-confluence', 'kitakami-wilds'],
    ['mossfell-confluence', 'wistful-fields'],
    ['wistful-fields', 'timeless-woods'],
    ['timeless-woods', 'chilling-waterhead'],
    ['oni-mountain', 'dreaded-den'],
    ['oni-mountain', 'crystal-pool'],
    ['dreaded-den', 'paradise-barrens'],
    ['crystal-pool', 'fellhorn-gorge'],
    ['fellhorn-gorge', 'infernal-pass'],
    ['paradise-barrens', 'chilling-waterhead'],
  ],
};
