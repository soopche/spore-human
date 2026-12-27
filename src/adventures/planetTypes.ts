import { BossId } from '../core/bossSystem';
import { AdventureBiome, AdventureQuestType } from '../core/spaceBridge';

export type AdventurePlanetId =
  | 'p01_lava_labyrinth'
  | 'p02_ice_boss_arena'
  | 'p03_crystal_ruins_puzzle'
  | 'p04_toxic_fortress'
  | 'p05_desert_safari'
  | 'p06_sky_islands_wings';

export interface AdventurePlatformSpec {
  id: string;
  x: number;
  z: number;
  /** Top walkable elevation Y in meters */
  topY: number;
  /** Thickness of the platform slab (floating sky islands have finite thickness; grounded mesas extend down to floor) */
  thickness: number;
  shape: 'circle' | 'box';
  radius?: number;
  width?: number;
  depth?: number;
  color?: string;
  rimColor?: string;
  /** Visual underside crystal/rock spire for floating sky islands */
  isFloatingIsland?: boolean;
}

export interface AdventureWallSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  baseY?: number;
  destructible?: boolean;
  isGate?: boolean;
  maxHp?: number;
}

export interface AdventureKeySpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  hidden: boolean;
  label: string;
}

export interface AdventureTrapSpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  radius: number;
  cycleSec: number;
  phaseOffset: number;
}

export interface AdventurePlateSpec {
  id: string;
  x: number;
  z: number;
  elevation: number;
  radius: number;
  label: string;
}

export interface AdventureTurretSpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  hp: number;
  fireRange: number;
}

export interface AdventureShieldGeneratorSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  hp: number;
}

export interface AdventureUpdraftSpec {
  id: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  height: number;
  liftVelocity: number;
}

export interface AdventureEnemySpec {
  id: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  isCommander?: boolean;
  isRanged?: boolean;
  isFlying?: boolean;
  hasShield?: boolean;
  isElite?: boolean;
  scale: number;
  hp: number;
  damage: number;
}

export interface AdventureSafariSpec {
  id: string;
  speciesName: string;
  x: number;
  z: number;
  maxHp: number;
  speed: number;
  accentColor: string;
}

export interface AdventurePropSpec {
  x: number;
  z: number;
  y?: number;
  scale: number;
  rotY: number;
  kind: 'spire' | 'flora' | 'crystal' | 'boulder';
}

export interface AdventureBossSpec {
  templateId: BossId;
  name: string;
  title: string;
  homeX: number;
  homeZ: number;
  baseScale: number;
  baseMaxHp: number;
  baseArmor: number;
  baseMeleeDamage: number;
  baseBoulderDamage: number;
  baseChargeDamage: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export interface AdventurePlanetDefinition {
  id: AdventurePlanetId;
  defaultPlanetName: string;
  biome: AdventureBiome;
  questType: AdventureQuestType;
  defaultGravity: number;
  skyColor: string;
  fogColor: string;
  groundHex: string;
  groundAltHex: string;
  rockHex: string;
  accentHex: string;
  hazardHex: string;
  sunHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  relicName: string;
  title: string;
  shortGoal: string;
  description: string;
  /** Optional Russian tactical badge highlighting planet difficulty profile & unique mechanics */
  mechanicsTag?: string;
  /** If true, no solid ground plane exists beneath floating sky islands; falling below voidFloorY returns hero safely to dropship island */
  isSkyWorld?: boolean;
  voidFloorY?: number;
  arenaRadius: number;
  dropshipPos: { x: number; y?: number; z: number };
  playerSpawn: { x: number; y?: number; z: number; yaw: number };
  relicPos: { x: number; y?: number; z: number } | null;
  flagPos: { x: number; y?: number; z: number } | null;
  platforms: AdventurePlatformSpec[];
  walls: AdventureWallSpec[];
  keys: AdventureKeySpec[];
  traps: AdventureTrapSpec[];
  puzzlePlates: AdventurePlateSpec[];
  turrets: AdventureTurretSpec[];
  shieldGenerators?: AdventureShieldGeneratorSpec[];
  updrafts?: AdventureUpdraftSpec[];
  enemies: AdventureEnemySpec[];
  safariTargets: AdventureSafariSpec[];
  boss: AdventureBossSpec | null;
  props: AdventurePropSpec[];
}

/**
 * Pure surface height query for handcrafted planets (flat floor + elevated mesas / sky islands / puzzle terraces).
 * Respects `refY` so entities walking UNDER a floating sky island don't snap upward onto it!
 */
export function getAdventurePlanetGroundHeightAt(
  planet: AdventurePlanetDefinition,
  x: number,
  z: number,
  refY?: number
): number {
  let bestY = planet.isSkyWorld ? (planet.voidFloorY ?? -14) : 0;

  for (const plat of planet.platforms) {
    const inside =
      plat.shape === 'circle'
        ? Math.hypot(x - plat.x, z - plat.z) <= (plat.radius ?? 4)
        : Math.abs(x - plat.x) <= (plat.width ?? 6) * 0.5 &&
          Math.abs(z - plat.z) <= (plat.depth ?? 6) * 0.5;
    if (!inside) continue;

    // Allow stepping up smoothly onto ledges up to 1.45m above current feet, or landing from above
    if (refY === undefined || refY >= plat.topY - 1.45) {
      if (plat.topY > bestY) {
        bestY = plat.topY;
      }
    }
  }

  for (const plate of planet.puzzlePlates) {
    if (plate.elevation <= 0) continue;
    if (Math.hypot(x - plate.x, z - plate.z) <= plate.radius + 1.55) {
      if (refY === undefined || refY >= plate.elevation - 1.45) {
        if (plate.elevation > bestY) {
          bestY = plate.elevation;
        }
      }
    }
  }

  return bestY;
}
