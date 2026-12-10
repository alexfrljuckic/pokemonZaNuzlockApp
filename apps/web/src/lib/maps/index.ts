export type { GameMap, MapNode, MapNodeKind } from './types';
export { mapHelpers } from './types';

// Route maps are now declared on each game's config (games/<id>.ts) and
// collected in the registry. Re-exported here so map importers are unchanged.
export { ALT_MAPS, GAME_MAPS, MAP_NAME, ZONE_MAPS } from '../../games';
