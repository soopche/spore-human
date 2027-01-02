export type TreeSpeciesId =
  | 'oak'
  | 'pine'
  | 'spruce'
  | 'birch'
  | 'palm'
  | 'willow'
  | 'cypress'
  | 'baobab'
  | 'sakura'
  | 'maple';

export type TreeSizeClass = 'small' | 'medium' | 'large';

export type TreeBiomeTag = 'beach' | 'plains' | 'forest' | 'mountains' | 'lakeside';

export interface TreeSpeciesSpec {
  id: TreeSpeciesId;
  nameRu: string;
  sizeClass: TreeSizeClass;
  biomes: TreeBiomeTag[];
  maxHits: number;
  woodYield: number;
  respawnSec: number;
  scaleRange: [number, number];
}

/** Exact 3-minute (180 seconds) regrowth duration for every felled standing tree. */
export const TREE_RESPAWN_SEC = 180;
/** Initial visible scale of a regrowing sapling right after felling when animateTreeGrowth is enabled. */
export const TREE_SAPLING_MIN_SCALE = 0.18;
/** Throttled matrix update interval (4x/sec) for active regrowing saplings. */
export const TREE_GROWTH_TICK_SEC = 0.25;

export const TREE_SPECIES_CATALOG: readonly TreeSpeciesSpec[] = [
  {
    id: 'oak',
    nameRu: 'Раскидистый дуб',
    sizeClass: 'large',
    biomes: ['forest', 'plains'],
    maxHits: 4,
    woodYield: 4,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [1.05, 1.38],
  },
  {
    id: 'pine',
    nameRu: 'Многоярусная сосна',
    sizeClass: 'large',
    biomes: ['forest', 'mountains'],
    maxHits: 4,
    woodYield: 4,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [1.05, 1.36],
  },
  {
    id: 'spruce',
    nameRu: 'Пушистая ель',
    sizeClass: 'medium',
    biomes: ['mountains', 'forest'],
    maxHits: 3,
    woodYield: 3,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.95, 1.24],
  },
  {
    id: 'birch',
    nameRu: 'Берёза',
    sizeClass: 'medium',
    biomes: ['plains', 'forest'],
    maxHits: 3,
    woodYield: 3,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.92, 1.2],
  },
  {
    id: 'palm',
    nameRu: 'Прибрежная пальма',
    sizeClass: 'medium',
    biomes: ['beach'],
    maxHits: 3,
    woodYield: 3,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.96, 1.28],
  },
  {
    id: 'willow',
    nameRu: 'Плакучая ива',
    sizeClass: 'large',
    biomes: ['lakeside', 'beach'],
    maxHits: 5,
    woodYield: 4,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [1.04, 1.3],
  },
  {
    id: 'cypress',
    nameRu: 'Стройный кипарис',
    sizeClass: 'small',
    biomes: ['plains', 'mountains'],
    maxHits: 2,
    woodYield: 2,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.92, 1.22],
  },
  {
    id: 'baobab',
    nameRu: 'Древний баобаб',
    sizeClass: 'large',
    biomes: ['plains', 'forest'],
    maxHits: 5,
    woodYield: 4,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [1.08, 1.32],
  },
  {
    id: 'sakura',
    nameRu: 'Цветущая сакура',
    sizeClass: 'small',
    biomes: ['plains', 'lakeside', 'forest'],
    maxHits: 2,
    woodYield: 2,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.88, 1.14],
  },
  {
    id: 'maple',
    nameRu: 'Осенний клён',
    sizeClass: 'medium',
    biomes: ['forest', 'plains'],
    maxHits: 3,
    woodYield: 3,
    respawnSec: TREE_RESPAWN_SEC,
    scaleRange: [0.94, 1.22],
  },
] as const;

export const TREE_SPECIES_BY_ID: Record<TreeSpeciesId, TreeSpeciesSpec> = TREE_SPECIES_CATALOG.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<TreeSpeciesId, TreeSpeciesSpec>,
);

/** Formats remaining tree regrowth seconds as compact crosshair tooltip «Вырастет · М:СС». */
export function formatTreeRegrowStatus(remainingSec: number): string {
  const sec = Math.max(0, Math.ceil(remainingSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `Вырастет · ${m}:${String(s).padStart(2, '0')}`;
}

/** Pure sapling scale progression from TREE_SAPLING_MIN_SCALE (0.18) up to 1.0 over totalSec (180s). */
export function computeSaplingScale(remainingSec: number, totalSec = TREE_RESPAWN_SEC): number {
  const safeTotal = Math.max(1, totalSec);
  const t = Math.max(0, Math.min(1, 1 - remainingSec / safeTotal));
  return TREE_SAPLING_MIN_SCALE + (1 - TREE_SAPLING_MIN_SCALE) * t;
}

/** Default on-foot pickup/interact radius for resources (stone, ore, pearl, log, tree, fruit). */
export const RESOURCE_PICKUP_RADIUS_M = 3.4;
/** Extended pickup/interact radius when operating a vehicle. */
export const RESOURCE_PICKUP_RADIUS_VEHICLE_M = 5.0;

export interface HarvestStrikeResult {
  hitsTaken: number;
  maxHits: number;
  depleted: boolean;
  progress: number;
}

/**
 * Pure step for multi-hit chopping/mining progress.
 * Returns updated hit counter and whether the node is now depleted.
 */
export function stepHarvestStrike(hitsTaken: number, maxHits: number): HarvestStrikeResult {
  const safeMax = Math.max(1, Math.floor(maxHits));
  const nextHits = Math.min(safeMax, Math.max(0, Math.floor(hitsTaken)) + 1);
  return {
    hitsTaken: nextHits,
    maxHits: safeMax,
    depleted: nextHits >= safeMax,
    progress: nextHits / safeMax,
  };
}

export type ResourceCandidateKind = 'pearl' | 'stone' | 'ore' | 'log' | 'tree' | 'fruit';

export interface ResourceInteractCandidate {
  kind: ResourceCandidateKind;
  distance: number;
  id: string;
}

export interface InteractPriorityInput {
  /** Priority 1: interactive world structures / rescue / boss loot */
  hasReviveAlly: boolean;
  hasBossDrop: boolean;
  hasSpaceport: boolean;
  hasOwnCamp: boolean;
  hasDiplomacyNpc: boolean;
  /** Priority 2: any resource (pearl, stone, ore, log, tree, fruit) within pickup radius */
  nearestResource: ResourceInteractCandidate | null;
  /** Max pickup radius (defaults to RESOURCE_PICKUP_RADIUS_M = 3.4m) */
  resourcePickupRadius?: number;
  /** Priority 3: nearby swimming fish within catch distance */
  hasFish: boolean;
  /** Priority 4: drink water (ONLY if priorities 1-3 are all absent) */
  hasLakeWater: boolean;
  hasShoreWater: boolean;
}

export type InteractPriorityResult =
  | { category: 'revive' }
  | { category: 'boss_drop' }
  | { category: 'spaceport' }
  | { category: 'camp' }
  | { category: 'diplomacy' }
  | { category: 'resource'; resource: ResourceInteractCandidate }
  | { category: 'fish' }
  | { category: 'drink_lake' }
  | { category: 'drink_shore' }
  | { category: 'none' };

/**
 * Strict deterministic [E] interaction priority resolver used by BOTH performInteract()
 * and contextHint so on-screen prompts and actual key actions never diverge:
 *  1. Revive downed ally / Boss trophy drop / Spaceport / Own camp / Faction diplomacy
 *  2. Any resource within pickup radius (~3.4m): stone, iron ore, pearl shell, fallen log,
 *     choppable tree, fruit bush (closest resource wins)
 *  3. Catch swimming fish up close
 *  4. Drink water (mini-lake or shore) — ONLY if NO resource or higher-priority object is in range!
 */
export function resolveInteractPriority(input: InteractPriorityInput): InteractPriorityResult {
  if (input.hasReviveAlly) return { category: 'revive' };
  if (input.hasBossDrop) return { category: 'boss_drop' };
  if (input.hasSpaceport) return { category: 'spaceport' };
  if (input.hasOwnCamp) return { category: 'camp' };
  if (input.hasDiplomacyNpc) return { category: 'diplomacy' };

  const maxResDist = input.resourcePickupRadius ?? RESOURCE_PICKUP_RADIUS_M;
  if (input.nearestResource && input.nearestResource.distance <= maxResDist) {
    return { category: 'resource', resource: input.nearestResource };
  }

  if (input.hasFish) return { category: 'fish' };
  if (input.hasLakeWater) return { category: 'drink_lake' };
  if (input.hasShoreWater) return { category: 'drink_shore' };
  return { category: 'none' };
}

/**
 * Picks the closest valid resource candidate within maxRadius, breaking exact ties
 * in favor of rarer / smaller pickups (pearl > ore > stone > log > fruit > tree).
 */
const RESOURCE_TIE_WEIGHT: Record<ResourceCandidateKind, number> = {
  pearl: 0,
  ore: 1,
  stone: 2,
  log: 3,
  fruit: 4,
  tree: 5,
};

export function pickBestResourceCandidate(
  candidates: readonly ResourceInteractCandidate[],
  maxRadius: number = RESOURCE_PICKUP_RADIUS_M,
): ResourceInteractCandidate | null {
  let best: ResourceInteractCandidate | null = null;
  for (const c of candidates) {
    if (!Number.isFinite(c.distance) || c.distance > maxRadius) continue;
    if (!best) {
      best = c;
      continue;
    }
    const diff = c.distance - best.distance;
    if (diff < -0.18) {
      best = c;
    } else if (Math.abs(diff) <= 0.18 && RESOURCE_TIE_WEIGHT[c.kind] < RESOURCE_TIE_WEIGHT[best.kind]) {
      best = c;
    }
  }
  return best;
}

export interface TreeZoneInput {
  x: number;
  z: number;
  biome: 'deep_water' | 'shallow_water' | 'beach' | 'forest' | 'mountains' | 'plains';
  elevation: number;
  /** True if within ~11m of an inland freshwater mini-lake shore */
  nearMiniLake: boolean;
  /** Optional deterministic noise in [0, 1) for gentle compatible edge blending */
  edgeJitter?: number;
}

/**
 * Deterministic spatial biome/grove tree selector:
 * - Beach / coast -> strictly palms (`palm`)
 * - Mini-lake shores -> strictly weeping willows (`willow`)
 * - Mountains -> high elevation `spruce`, mid-slopes `pine`, dry western ridges `cypress`
 * - Forest & Plains -> distinct cohesive regional groves (Birch grove NW, Oak woodland N-Center,
 *   Autumn Maple woods NE, Sakura blossom glade E, Cypress hills SW, Baobab savanna far SE/E)
 *   so species never scramble randomly in a single pile.
 */
export function selectTreeSpeciesForZone(input: TreeZoneInput): TreeSpeciesId | null {
  const { x, z, biome, elevation, nearMiniLake } = input;
  const jitter = input.edgeJitter ?? 0.5;

  if (biome === 'deep_water' || biome === 'shallow_water') return null;

  // 1. Inland mini-lake shores -> cohesive weeping willow groves!
  if (nearMiniLake) {
    return 'willow';
  }

  // 2. Sandy coastal beaches -> strictly tropical palms!
  if (biome === 'beach') {
    return 'palm';
  }

  // 3. Mountain massif -> true conifer taiga (high spruce, mid pine, sunny western rocky ridges cypress)
  if (biome === 'mountains') {
    if (x < 98 && z > 42 && elevation < 10.5) {
      return 'cypress';
    }
    if (elevation >= 12.2 || z > 108) {
      return jitter < 0.82 ? 'spruce' : 'pine';
    }
    return jitter < 0.78 ? 'pine' : 'spruce';
  }

  // Organic domain warp (gentle ~12m curves so grove borders look natural, not razor-straight grids!)
  const wx = x + Math.sin(z * 0.032) * 14;
  const wz = z + Math.cos(x * 0.03) * 14;

  // 4. Northern Forest Belt -> 3 distinct woodland groves (Birch NW, Oak Center, Autumn Maple NE, Pine deep N)
  if (biome === 'forest') {
    if (wz < -142) {
      return jitter < 0.8 ? 'pine' : 'spruce';
    }
    if (wx < 76) {
      // North-West Birch Grove
      return jitter < 0.88 ? 'birch' : 'oak';
    }
    if (wx >= 134) {
      // North-East Autumn Maple Woods
      return jitter < 0.88 ? 'maple' : 'oak';
    }
    // Central Northern Oak Woodland
    return jitter < 0.86 ? 'oak' : 'birch';
  }

  // 5. Plains -> cleanly separated scenic groves (never mixed confetti!)
  // South-West sunny ridge -> slender Cypress grove
  if (wx < 78 && wz > 22) {
    return 'cypress';
  }
  // North-West sunny meadows (near starter valley north) -> Birch grove
  if (wx < 82 && wz <= 22) {
    return jitter < 0.88 ? 'birch' : 'oak';
  }
  // Far-East / South-East warm plateau -> Ancient Baobab savanna
  if (wx >= 148 && wz > 28) {
    return 'baobab';
  }
  // Eastern Blossom Valley -> Cohesive Sakura glade
  if (wx >= 128 && wz >= -34 && wz <= 36) {
    return 'sakura';
  }
  // North-East autumn plains transition -> Autumn Maple grove
  if (wx >= 132 && wz < -34) {
    return 'maple';
  }
  // Central rolling green plains -> Classic Oak woodland
  return jitter < 0.88 ? 'oak' : 'birch';
}

