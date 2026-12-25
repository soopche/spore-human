import * as THREE from 'three';
import { createGroundDetailTexture, createWaterRippleTexture } from './glUtils';

export const WATER_LEVEL = 0.0;
// 4.4x wider island (~19x area) with 4 distinct biomes & deep sea for sailing
export const WORLD_PLAY_RADIUS = 275;
export const TERRAIN_SIZE = 740;

export const NEST_POS = new THREE.Vector3(19, 0, -7);
export const PLAYER_SPAWN_POS = new THREE.Vector3(3.5, 0, 2.5);

export type BiomeType =
  | 'deep_water'
  | 'shallow_water'
  | 'beach'
  | 'forest'
  | 'mountains'
  | 'plains';

export const BIOME_LABELS: Record<BiomeType, string> = {
  deep_water: 'Глубокое море',
  shallow_water: 'Мелководье',
  beach: 'Пляж',
  forest: 'Густой лес',
  mountains: 'Скалы и горы',
  plains: 'Равнина',
};

// True flat circular plateaus for player camp + 4 distinct biome AI settlements
export const SETTLEMENT_PADS: {
  x: number;
  z: number;
  flatRadius: number;
  blendWidth: number;
  targetY: number;
}[] = [
  { x: NEST_POS.x, z: NEST_POS.z, flatRadius: 27.0, blendWidth: 12.5, targetY: 2.75 },
  { x: 46, z: 68, flatRadius: 26.0, blendWidth: 11.5, targetY: 3.15 },       // Янтарный Риф (Пляж/Залив)
  { x: 118, z: 105, flatRadius: 26.5, blendWidth: 12.5, targetY: 11.2 },     // Багровый Клык (Скалы/Горы)
  { x: 78, z: -112, flatRadius: 26.0, blendWidth: 11.5, targetY: 5.2 },      // Изумрудная Крона (Лес)
  { x: 168, z: -12, flatRadius: 27.0, blendWidth: 12.5, targetY: 5.8 },      // Железный Бастион (Равнина)
];

export interface MiniLakeSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  waterY: number;
  depth: number;
  fishCount: number;
}

// 5 scenic inland freshwater mini-lakes across the island (safely away from all 5 settlement pads & bosses!)
export const MINI_LAKES: MiniLakeSpec[] = [
  { id: 'lake_meadow', name: 'Озеро Луговое', x: 86, z: -16, radius: 9.8, waterY: 3.35, depth: 1.55, fishCount: 4 },
  { id: 'lake_forest', name: 'Лесной Родник', x: 126, z: -68, radius: 9.2, waterY: 5.85, depth: 1.45, fishCount: 3 },
  { id: 'lake_south', name: 'Изумрудный Пруд', x: 88, z: 44, radius: 9.5, waterY: 4.55, depth: 1.5, fishCount: 4 },
  { id: 'lake_east', name: 'Степное Озеро', x: 158, z: 48, radius: 8.8, waterY: 4.95, depth: 1.4, fishCount: 3 },
  { id: 'lake_north', name: 'Тихая Заводь', x: 46, z: -64, radius: 8.6, waterY: 3.75, depth: 1.4, fishCount: 3 },
];

export function findMiniLakeAt(x: number, z: number, extraShoreMargin = 0): MiniLakeSpec | null {
  for (let i = 0; i < MINI_LAKES.length; i++) {
    const lake = MINI_LAKES[i];
    const r = lake.radius + extraShoreMargin;
    const dx = x - lake.x;
    const dz = z - lake.z;
    if (dx * dx + dz * dz <= r * r) return lake;
  }
  return null;
}

/**
 * Effective water surface height at (x, z): returns the inland mini-lake water surface if inside a lake,
 * otherwise ocean WATER_LEVEL.
 */
export function getWaterSurfaceHeightAt(x: number, z: number): number {
  const lake = findMiniLakeAt(x, z, 0.8);
  return lake ? lake.waterY : WATER_LEVEL;
}

function shorelineX(z: number): number {
  return (
    Math.sin(z * 0.032) * 14.0 +
    Math.cos(z * 0.014) * 11.0 +
    Math.sin(z * 0.075) * 4.2 -
    // Gently curves into an island peninsula at north/south ends
    Math.pow(Math.abs(z) / 215, 2.2) * 62
  );
}

/**
 * Pure biome classification for any world coordinate (used by terrain colors, props, fauna & Map!).
 */
export function getBiomeAt(x: number, z: number, ignoreLakes = false): BiomeType {
  if (!ignoreLakes) {
    const lake = findMiniLakeAt(x, z, -0.3);
    if (lake) return 'shallow_water';
  }

  const h = groundHeightAt(x, z);
  if (h < -2.2) return 'deep_water';
  if (h < -0.05) return 'shallow_water';

  const landDist = x - shorelineX(z);
  const edgeDist = Math.hypot(x - 65, z) / 245;
  if (h < 1.55 || landDist < 14 || edgeDist > 0.92) return 'beach';

  // South-East rugged mountain massif
  const mtnBlend = mountainMask(x, z);
  if (mtnBlend > 0.36 || h > 9.4) return 'mountains';

  // Northern lush forest belt
  const forestBlend = forestMask(x, z);
  if (forestBlend > 0.35) return 'forest';

  // Sweeping central/eastern plains
  return 'plains';
}

function mountainMask(x: number, z: number): number {
  // Centered around South-East highlands (x ~ 135, z ~ 105)
  const dx = (x - 135) / 96;
  const dz = (z - 102) / 86;
  const d2 = dx * dx + dz * dz;
  return Math.exp(-d2 * 1.15);
}

function forestMask(x: number, z: number): number {
  // Northern woodland belt (z < -25, x from 25..210)
  const dx = (x - 105) / 128;
  const dz = (z + 108) / 86;
  const d2 = dx * dx + dz * dz;
  return Math.exp(-d2 * 1.1);
}

export function groundHeightAt(x: number, z: number): number {
  const coast = shorelineX(z);
  const landDist = x - coast;

  // Island eastern coastline drop-off so the whole continent sits in a vast turquoise sea
  const islandDist = Math.hypot((x - 95) * 0.88, z * 0.95);
  const outerOceanFalloff = Math.max(0, (islandDist - 195) / 55);

  let h = 0;
  if (landDist < 0) {
    // Seafloor: gentle sandy shelf into deep blue sea (up to -11m deep for big fish & sailing)
    const t = Math.min(1, -landDist / 95);
    h = -0.25 - Math.pow(t, 1.15) * 10.2;
    h += Math.sin(x * 0.09 + z * 0.08) * 0.35;
  } else {
    const beachRise = Math.min(2.1, landDist * 0.14);
    const inlandFactor = Math.min(1, Math.max(0, (landDist - 10) / 38));

    // Base rolling meadow / plains (smooth & drivable for carts & hover vehicles!)
    const plainsRoll =
      2.2 * inlandFactor +
      (Math.sin(x * 0.035) * Math.cos(z * 0.032) * 2.1 +
        Math.sin(x * 0.075 - z * 0.06) * 0.85) *
        inlandFactor;

    // Forest undulating hills (north)
    const fMask = forestMask(x, z) * inlandFactor;
    const forestHills =
      fMask *
      (3.4 + Math.sin(x * 0.065 + z * 0.055) * 1.9 + Math.cos(x * 0.11 - z * 0.09) * 0.75);

    // Rugged craggy mountain peaks (south-east)
    const mMask = mountainMask(x, z) * inlandFactor;
    const ridgeNoise =
      Math.abs(Math.sin(x * 0.048 + z * 0.041)) * 7.5 +
      Math.abs(Math.cos(x * 0.095 - z * 0.082)) * 3.8 +
      Math.sin(x * 0.18 + z * 0.15) * 1.1;
    const mountains = mMask * (8.5 + ridgeNoise);

    h = -0.25 + beachRise + plainsRoll + forestHills + mountains;

    // Smoothly taper eastern/far shore back down into the ocean
    if (outerOceanFalloff > 0) {
      const seaDrop = Math.min(1.6, outerOceanFalloff) * 10.5;
      h -= seaDrop;
    }
  }

  // Perfectly level inner plateau + smooth Hermite ramp outside for every settlement
  for (let i = 0; i < SETTLEMENT_PADS.length; i++) {
    const pad = SETTLEMENT_PADS[i];
    const dx = x - pad.x;
    const dz = z - pad.z;
    const outerR = pad.flatRadius + pad.blendWidth;
    const d2 = dx * dx + dz * dz;
    if (d2 < outerR * outerR) {
      const d = Math.sqrt(d2);
      if (d <= pad.flatRadius) {
        h = pad.targetY;
      } else {
        const u = (d - pad.flatRadius) / pad.blendWidth; // 0 at flat edge -> 1 at outerR
        const smooth = u * u * (3 - 2 * u);
        h = pad.targetY * (1 - smooth) + h * smooth;
      }
    }
  }

  // Gently carve depressed sandy basins for the 5 inland mini-lakes!
  for (let i = 0; i < MINI_LAKES.length; i++) {
    const lake = MINI_LAKES[i];
    const dx = x - lake.x;
    const dz = z - lake.z;
    const bankOuterR = lake.radius + 5.2;
    const d2 = dx * dx + dz * dz;
    if (d2 < bankOuterR * bankOuterR) {
      const d = Math.sqrt(d2);
      const rimY = lake.waterY + 0.34;
      if (d <= lake.radius) {
        const frac = d / lake.radius; // 0 at center -> 1 at water's edge
        const bowl = Math.cos(frac * Math.PI * 0.5);
        h = lake.waterY - bowl * lake.depth;
      } else {
        const u = (d - lake.radius) / 5.2; // 0 at shoreline -> 1 at outer bank
        const smooth = u * u * (3 - 2 * u);
        h = rimY * (1 - smooth) + h * smooth;
      }
    }
  }

  return h;
}

export function buildTerrainMesh(isSoftwareGl = false): THREE.Mesh {
  // Adaptive resolution: rich smooth ridges while staying fast on CPU WebGL
  const segments = isSoftwareGl ? 116 : 168;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const deepSand = new THREE.Color('#1d5e6d');
  const wetSand = new THREE.Color('#b68c4c');
  const drySand = new THREE.Color('#e3c37f');
  const plainsGrass = new THREE.Color('#7db844');
  const plainsGold = new THREE.Color('#97c148');
  const forestDark = new THREE.Color('#337a30');
  const forestMoss = new THREE.Color('#478c36');
  const rockSlope = new THREE.Color('#777269');
  const highSlate = new THREE.Color('#646a73');
  const snowPeak = new THREE.Color('#dce3ea');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const noise = Math.sin(x * 0.14 + z * 0.11) * 0.5 + 0.5;
    const fMask = forestMask(x, z);
    const mMask = mountainMask(x, z);

    if (y < -1.8) {
      tmp.copy(deepSand).lerp(wetSand, Math.max(0, (y + 5.0) / 3.5) * 0.35);
    } else if (y < 0.25) {
      const t = THREE.MathUtils.clamp((y + 1.8) / 2.05, 0, 1);
      tmp.copy(deepSand).lerp(wetSand, t);
    } else if (y < 1.3) {
      const t = THREE.MathUtils.clamp((y - 0.25) / 1.05, 0, 1);
      tmp.copy(wetSand).lerp(drySand, t);
    } else if (y < 2.25) {
      const t = THREE.MathUtils.clamp((y - 1.3) / 0.95, 0, 1);
      tmp.copy(drySand).lerp(plainsGrass, t);
    } else {
      // Blend Plains -> Forest -> Mountain rock/peaks
      tmp.copy(plainsGrass).lerp(plainsGold, noise * 0.45);
      if (fMask > 0.12) {
        const ft = THREE.MathUtils.clamp((fMask - 0.12) / 0.45, 0, 1);
        tmp.lerp(noise > 0.5 ? forestMoss : forestDark, ft * 0.85);
      }
      if (mMask > 0.18 || y > 8.5) {
        const mt = THREE.MathUtils.clamp(Math.max((mMask - 0.18) / 0.45, (y - 8.5) / 5.5), 0, 1);
        tmp.lerp(rockSlope, mt * 0.85);
        if (y > 13.0) {
          tmp.lerp(highSlate, THREE.MathUtils.clamp((y - 13.0) / 5.0, 0, 1) * 0.8);
        }
        if (y > 18.5) {
          tmp.lerp(snowPeak, THREE.MathUtils.clamp((y - 18.5) / 4.0, 0, 1) * 0.72);
        }
      }
    }

    // Sandy-pebble shoreline & teal lakebed tint for inland mini-lakes
    const nearLake = findMiniLakeAt(x, z, 3.2);
    if (nearLake) {
      const ld = Math.hypot(x - nearLake.x, z - nearLake.z);
      if (ld < nearLake.radius * 0.82) {
        tmp.copy(deepSand).lerp(wetSand, ld / (nearLake.radius * 0.82) * 0.65);
      } else if (ld < nearLake.radius + 1.4) {
        const t = THREE.MathUtils.clamp((ld - nearLake.radius * 0.82) / (nearLake.radius * 0.18 + 1.4), 0, 1);
        tmp.copy(wetSand).lerp(drySand, t);
      } else {
        const t = THREE.MathUtils.clamp((ld - (nearLake.radius + 1.4)) / 1.8, 0, 1);
        tmp.copy(drySand).lerp(tmp, t);
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const detailBump = createGroundDetailTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    bumpMap: detailBump,
    bumpScale: 0.09,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'CoastalTerrain';
  return mesh;
}

export interface WaterRig {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  rippleTex: THREE.CanvasTexture;
  update: (elapsed: number, sunIntensity: number) => void;
}

export function buildWaterMesh(isSoftwareGl: boolean): WaterRig {
  const segs = isSoftwareGl ? 36 : 72;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const rippleTex = createWaterRippleTexture();
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0ea5ab'),
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.44,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.64,
    bumpMap: rippleTex,
    bumpScale: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = WATER_LEVEL;
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  mesh.name = 'TurquoiseWater';

  const basePositions = Float32Array.from(geo.attributes.position.array as Float32Array);

  const update = (elapsed: number, sunIntensity: number) => {
    rippleTex.offset.x = elapsed * 0.032;
    rippleTex.offset.y = elapsed * 0.02;

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = basePositions[i * 3];
      const bz = basePositions[i * 3 + 2];
      const wave =
        Math.sin(bx * 0.14 + elapsed * 1.55) * 0.08 +
        Math.cos(bz * 0.12 + elapsed * 1.15) * 0.065;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;

    const dayBlend = THREE.MathUtils.clamp(sunIntensity, 0.18, 1);
    material.color.setRGB(
      THREE.MathUtils.lerp(0.03, 0.06, dayBlend),
      THREE.MathUtils.lerp(0.18, 0.64, dayBlend),
      THREE.MathUtils.lerp(0.32, 0.69, dayBlend)
    );
  };

  return { mesh, material, rippleTex, update };
}
