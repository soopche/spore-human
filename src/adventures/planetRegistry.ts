import { SpaceToAdventureMission } from '../core/spaceBridge';
import { AdventurePlanetDefinition, AdventurePlanetId } from './planetTypes';

export const ADVENTURE_PLANET_IDS: readonly AdventurePlanetId[] = [
  'p01_lava_labyrinth',
  'p02_ice_boss_arena',
  'p03_crystal_ruins_puzzle',
  'p04_toxic_fortress',
  'p05_desert_safari',
  'p06_sky_islands_wings',
] as const;

type PlanetLoader = () => Promise<{ default: AdventurePlanetDefinition }>;

const PLANET_LOADERS: Record<AdventurePlanetId, PlanetLoader> = {
  p01_lava_labyrinth: () => import('./planets/p01_lava_labyrinth'),
  p02_ice_boss_arena: () => import('./planets/p02_ice_boss_arena'),
  p03_crystal_ruins_puzzle: () => import('./planets/p03_crystal_ruins_puzzle'),
  p04_toxic_fortress: () => import('./planets/p04_toxic_fortress'),
  p05_desert_safari: () => import('./planets/p05_desert_safari'),
  p06_sky_islands_wings: () => import('./planets/p06_sky_islands_wings'),
};

export function isValidAdventurePlanetId(id: unknown): id is AdventurePlanetId {
  return typeof id === 'string' && (ADVENTURE_PLANET_IDS as readonly string[]).includes(id);
}

/**
 * Resolves which handcrafted planet module to load:
 * 1) Exact match on `mission.planetTemplateId` if provided and valid;
 * 2) Otherwise deterministic `Math.abs(mission.seed) % 6` across all 6 handcrafted planets!
 */
export function resolvePlanetTemplateId(
  mission: Pick<SpaceToAdventureMission, 'planetTemplateId' | 'seed'>
): AdventurePlanetId {
  if (isValidAdventurePlanetId(mission.planetTemplateId)) {
    return mission.planetTemplateId;
  }
  const safeSeed = Number.isFinite(mission.seed) ? Math.abs(Math.floor(mission.seed)) : 0;
  return ADVENTURE_PLANET_IDS[safeSeed % ADVENTURE_PLANET_IDS.length];
}

/**
 * Lazily loads the handcrafted planet module via dynamic `import()`.
 * Applies incoming `mission.planetName`, `mission.gravity`, and `mission.skyColor` overrides
 * when launched from Stage 3 so orbital metadata matches the landed surface seamlessly.
 */
export async function loadAdventurePlanet(
  missionOrId: AdventurePlanetId | Pick<SpaceToAdventureMission, 'planetTemplateId' | 'seed' | 'planetName' | 'gravity' | 'skyColor'>
): Promise<AdventurePlanetDefinition> {
  const id: AdventurePlanetId =
    typeof missionOrId === 'string' ? missionOrId : resolvePlanetTemplateId(missionOrId);
  const mod = await PLANET_LOADERS[id]();
  const base = mod.default;

  if (typeof missionOrId === 'string') {
    return base;
  }

  return {
    ...base,
    defaultPlanetName: missionOrId.planetName || base.defaultPlanetName,
    defaultGravity:
      typeof missionOrId.gravity === 'number' && Number.isFinite(missionOrId.gravity)
        ? Math.max(0.55, Math.min(1.35, missionOrId.gravity))
        : base.defaultGravity,
    skyColor:
      typeof missionOrId.skyColor === 'string' && missionOrId.skyColor.startsWith('#')
        ? missionOrId.skyColor
        : base.skyColor,
  };
}
