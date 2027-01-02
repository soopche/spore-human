import * as THREE from 'three';
import {
  MINI_LAKES,
  NEST_POS,
  SETTLEMENT_PADS,
  WATER_LEVEL,
  WORLD_PLAY_RADIUS,
  findMiniLakeAt,
  getBiomeAt,
  groundHeightAt,
} from './terrain';
import {
  TREE_GROWTH_TICK_SEC,
  TREE_RESPAWN_SEC,
  TREE_SPECIES_BY_ID,
  type TreeSizeClass,
  type TreeSpeciesId,
  computeSaplingScale,
  selectTreeSpeciesForZone,
  stepHarvestStrike,
} from '../core/interactPriority';

export interface FruitNode {
  id: string;
  position: THREE.Vector3;
  fruitInstanceIndices: number[];
  hasFruit: boolean;
  regrowTimer: number;
  biome: string;
}

export interface StoneNode {
  id: string;
  position: THREE.Vector3;
  instanceIndex: number;
  baseScale: THREE.Vector3;
  baseRotY: number;
  collected: boolean;
  respawnTimer: number;
  isDeposit: boolean;
  yieldAmount: number;
  maxHits: number;
  hitsTaken: number;
  shakeTimer: number;
  label: string;
}

export type ResourceNodeSubtype = 'tree' | 'log' | 'ore_deposit' | 'ore_chunk' | 'pearl_shell';

export interface ResourceNode {
  id: string;
  kind: 'wood' | 'ore' | 'pearl';
  subtype: ResourceNodeSubtype;
  speciesId?: TreeSpeciesId;
  sizeClass?: TreeSizeClass;
  label: string;
  position: THREE.Vector3;
  instanceIndex: number;
  baseScale: number;
  baseRotY: number;
  collected: boolean;
  respawnTimer: number;
  yieldAmount: number;
  maxHits: number;
  hitsTaken: number;
  shakeTimer: number;
}

export interface FishAgent {
  index: number;
  x: number;
  y: number;
  z: number;
  angle: number;
  speed: number;
  turnTimer: number;
  alive: boolean;
  respawnTimer: number;
  scale: number;
  isDeepSea: boolean; // Giant deep-sea fish caught from Era 2+ boats!
  lakeId?: string;    // Freshwater fish swimming inside one of the inland mini-lakes!
}

export interface HitNodeResult {
  depleted: boolean;
  hitsTaken: number;
  maxHits: number;
}

export interface WorldPropsBundle {
  group: THREE.Group;
  fruitNodes: FruitNode[];
  stoneNodes: StoneNode[];
  resourceNodes: ResourceNode[];
  fishAgents: FishAgent[];
  fishMesh: THREE.InstancedMesh;
  fishTailMesh: THREE.InstancedMesh;
  markFruitCollected: (node: FruitNode) => void;
  markStoneCollected: (node: StoneNode) => void;
  markResourceCollected: (node: ResourceNode) => void;
  hitStoneNode: (node: StoneNode) => HitNodeResult;
  hitResourceNode: (node: ResourceNode) => HitNodeResult;
  updateFish: (dt: number, elapsed: number, playerPos?: THREE.Vector3, visionRange?: number) => void;
  updateFlora: (dt: number, opts?: { animateTreeGrowth?: boolean }) => void;
  setDecorVisible: (visible: boolean) => void;
  dispose: () => void;
}

interface InstancePartRef {
  mesh: THREE.InstancedMesh;
  index: number;
  baseMatrix: THREE.Matrix4;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
}

function isInsideSettlementClearance(x: number, z: number, extraPad = 1.6): boolean {
  for (const pad of SETTLEMENT_PADS) {
    const clearR = pad.flatRadius + extraPad;
    if (Math.hypot(x - pad.x, z - pad.z) < clearR) return true;
  }
  if (findMiniLakeAt(x, z, 2.2)) return true;
  return false;
}

function isInsideSettlementOnly(x: number, z: number, extraPad = 1.6): boolean {
  for (const pad of SETTLEMENT_PADS) {
    const clearR = pad.flatRadius + extraPad;
    if (Math.hypot(x - pad.x, z - pad.z) < clearR) return true;
  }
  return false;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---- LIGHTWEIGHT PROCEDURAL CANVAS TEXTURES (zero external assets, 60 FPS) ----
function createProceduralTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createBarkTextures(): {
  dark: THREE.CanvasTexture | null;
  birch: THREE.CanvasTexture | null;
  palm: THREE.CanvasTexture | null;
  baobab: THREE.CanvasTexture | null;
  foliage: THREE.CanvasTexture | null;
  stone: THREE.CanvasTexture | null;
} {
  const rand = seededRand(88421);

  const dark = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#6c4d32';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 65; i++) {
        const x = rand() * w;
        const bw = 2 + rand() * 5;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(46,30,17,0.45)' : 'rgba(132,99,68,0.32)';
        ctx.fillRect(x, 0, bw, h);
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = 'rgba(30,18,10,0.28)';
        ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 8 + rand() * 24);
      }
    },
    1,
    2,
  );

  const birch = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#f4f3ee');
      grad.addColorStop(0.75, '#e8e6df');
      grad.addColorStop(1, '#cfc9bc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Iconic horizontal black/charcoal birch lenticel stripes
      for (let i = 0; i < 42; i++) {
        const y = rand() * h;
        const x = rand() * w;
        const len = 14 + rand() * 36;
        const thick = 2 + rand() * 3.5;
        ctx.fillStyle = rand() > 0.2 ? 'rgba(34,36,42,0.82)' : 'rgba(92,86,78,0.55)';
        ctx.fillRect(x, y, len, thick);
      }
      // Subtle dark base knots
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = 'rgba(28,28,32,0.75)';
        ctx.fillRect(rand() * w, h * 0.8 + rand() * (h * 0.18), 10 + rand() * 18, 5 + rand() * 8);
      }
    },
    1,
    2,
  );

  const palm = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      // TubeGeometry maps UV.x (u) along the trunk length and UV.y (v) around circumference,
      // so drawing vertical bands along x wraps as authentic HORIZONTAL palm trunk rings!
      ctx.fillStyle = '#9b784e';
      ctx.fillRect(0, 0, w, h);
      const bands = 12;
      const bandW = w / bands;
      for (let b = 0; b < bands; b++) {
        const x = b * bandW;
        ctx.fillStyle = b % 2 === 0 ? '#a88559' : '#8d6b43';
        ctx.fillRect(x, 0, bandW, h);
        // Dark ring groove & warm upper ridge highlight
        ctx.fillStyle = 'rgba(52,34,16,0.56)';
        ctx.fillRect(x, 0, 2.5, h);
        ctx.fillStyle = 'rgba(218,188,144,0.28)';
        ctx.fillRect(x + 2.5, 0, 2.2, h);
      }
    },
    2,
    1,
  );

  const baobab = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b7160';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(65,50,42,0.34)' : 'rgba(164,142,126,0.28)';
        ctx.fillRect(rand() * w, rand() * h, 4 + rand() * 10, 14 + rand() * 34);
      }
    },
    1,
    1,
  );

  const foliage = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#e8ece6');
      grad.addColorStop(1, '#b8c4b4');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Dappled leaf cluster shade & specular highlights
      for (let i = 0; i < 140; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 4 + rand() * 9;
        ctx.fillStyle =
          rand() > 0.45 ? 'rgba(255,255,255,0.22)' : 'rgba(24,42,22,0.18)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1,
    1,
  );

  const stone = createProceduralTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#d4d8dd';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const s = 2 + rand() * 8;
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(95,102,110,0.24)' : 'rgba(245,248,252,0.24)';
        ctx.fillRect(rand() * w, rand() * h, s, s * (0.6 + rand() * 0.8));
      }
    },
    1,
    1,
  );

  return { dark, birch, palm, baobab, foliage, stone };
}

const PALM_CROWN_TIP = { x: 0.98, y: 4.35, z: 0.0 } as const;

function createCurvedPalmTrunkGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.24, 1.45, 0),
    new THREE.Vector3(0.68, 2.95, 0),
    new THREE.Vector3(PALM_CROWN_TIP.x, PALM_CROWN_TIP.y, PALM_CROWN_TIP.z),
  ]);
  const geo = new THREE.TubeGeometry(curve, 14, 0.24, 8, false);
  // Smooth taper from sturdy base to slender crown + subtle segmented palm ring profile
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / PALM_CROWN_TIP.y, 0, 1);
    const center = curve.getPoint(t);
    const ringRipple = 1 + Math.sin(t * Math.PI * 22) * 0.055;
    const shrink = (1.28 - t * 0.62) * ringRipple;
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * shrink,
      center.y + (pos.getY(i) - center.y) * shrink,
      center.z + (pos.getZ(i) - center.z) * shrink,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

function createPalmFrondGeo(): THREE.BufferGeometry {
  // Lush arched tropical palm frond rooted at (0,0,0) extending along +X with V-folded leaflet profile
  const length = 2.52;
  const geo = new THREE.BoxGeometry(length, 0.055, 0.92, 8, 1, 2);
  geo.translate(length * 0.5, 0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(x / length, 0, 1);
    // Graceful upward fountain arch then sweeping downward droop at the tip
    const archY = Math.sin(t * Math.PI * 0.88) * 0.54 - t * t * 0.96;
    // Slight downward V-fold on outer leaflet edges so sunlight catches both sides of the midrib
    const edgeDroop = Math.abs(z) > 0.12 ? -0.14 * (0.4 + 0.6 * t) : 0.03;
    // Broad tropical fan widening quickly from stem and tapering cleanly to a pointed frond tip
    const widthScale =
      t < 0.16
        ? 0.22 + (t / 0.16) * 0.78
        : Math.max(0.06, Math.cos(((t - 0.16) / 0.84) * Math.PI * 0.5));
    pos.setY(i, pos.getY(i) + archY + edgeDroop);
    pos.setZ(i, z * widthScale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBaobabTrunkGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.05, 0),
    new THREE.Vector2(0.98, 0.8),
    new THREE.Vector2(0.86, 2.2),
    new THREE.Vector2(0.76, 3.4),
    new THREE.Vector2(1.05, 4.1),
    new THREE.Vector2(0.01, 4.25),
  ];
  const geo = new THREE.LatheGeometry(pts, 9);
  geo.computeVertexNormals();
  return geo;
}

function createStaticNestPreview(): THREE.Group {
  const nest = new THREE.Group();
  const y = groundHeightAt(NEST_POS.x, NEST_POS.z);
  nest.position.set(NEST_POS.x, y, NEST_POS.z);

  const rimMat = new THREE.MeshStandardMaterial({ color: '#b08652', roughness: 0.92 });
  const leafBedMat = new THREE.MeshStandardMaterial({ color: '#6b9e3f', roughness: 0.85 });
  const totemMat = new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 0.82 });
  const gemMat = new THREE.MeshStandardMaterial({
    color: '#2dd4bf',
    emissive: '#14b8a6',
    emissiveIntensity: 0.75,
    roughness: 0.18,
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.42, 10, 24), rimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  nest.add(ring);

  const bed = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.55, 0.2, 20), leafBedMat);
  bed.position.y = 0.08;
  nest.add(bed);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 4.6, 8), totemMat);
  pole.position.set(2.9, 2.25, -1.5);
  nest.add(pole);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), gemMat);
  crystal.position.set(2.9, 4.75, -1.5);
  nest.add(crystal);

  return nest;
}

/**
 * Rich 10-species instanced forest (with procedural bark/foliage textures, chop shake & stumps),
 * clustered stone quarries, unmistakably distinct iron ore veins, underwater pearl oyster shells,
 * fruit bushes, mini-lakes, and swimming fish — tuned for steady 60 FPS across the 275m island.
 */
export function buildWorldProps(opts?: { compact?: boolean; includeStaticNest?: boolean }): WorldPropsBundle {
  const group = new THREE.Group();
  const rand = seededRand(202607);
  const compact = Boolean(opts?.compact);
  const includeStaticNest = opts?.includeStaticNest ?? compact;

  if (includeStaticNest) {
    group.add(createStaticNestPreview());
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const hiddenMat = new THREE.Matrix4().makeTranslation(0, -80, 0).scale(new THREE.Vector3(0.001, 0.001, 0.001));

  const textures = createBarkTextures();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // Shared resourceNodes array (trees, fallen logs, iron ore deposits/chunks, underwater pearls!)
  const resourceNodes: ResourceNode[] = [];
  // Parts map for every resourceNode that uses composite InstancedMesh parts (trees, iron ore, pearls)
  const resourcePartsMap = new Map<ResourceNode, InstancePartRef[]>();
  const treeStumpMap = new Map<ResourceNode, { stumpIdx: number; baseMatrix: THREE.Matrix4; topMatrix: THREE.Matrix4 }>();
  const shakingResources = new Set<ResourceNode>();
  const shakingStones = new Set<StoneNode>();

  // ---- 1. 10-SPECIES LUSH FOREST (ALL CHOPPABLE WITH STUMPS & SHUDDER ANIMATION) ----
  interface TreePlacement {
    x: number;
    z: number;
    speciesId: TreeSpeciesId;
    sc: number;
    rotY: number;
  }

  // Cohesive regional grove placement (NO mixed "garbage dump" scatter!):
  // Palms line the sandy beaches, weeping willows hug mini-lakes, and each inland zone has its own natural forest!
  const treePlacements: TreePlacement[] = [];

  const tryAddTree = (
    x: number,
    z: number,
    speciesId: TreeSpeciesId,
    minSpacing: number,
    rotYOverride?: number,
    allowNearLake = false,
  ): boolean => {
    if (allowNearLake ? isInsideSettlementOnly(x, z, 2.4) : isInsideSettlementClearance(x, z, 2.2)) {
      return false;
    }
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL + 0.42) return false;
    if (treePlacements.some((t) => Math.hypot(t.x - x, t.z - z) < minSpacing)) return false;
    const spec = TREE_SPECIES_BY_ID[speciesId];
    treePlacements.push({
      x,
      z,
      speciesId,
      sc: spec.scaleRange[0] + rand() * (spec.scaleRange[1] - spec.scaleRange[0]),
      rotY: rotYOverride ?? rand() * Math.PI * 2,
    });
    return true;
  };

  // A. Starter coastal beach palms (leaning organically toward the sea, strictly palms on the sand!)
  const starterBeachPalms: [number, number][] = [
    [2.8, 19.5],
    [3.6, -24.5],
    [-1.5, 34.0],
    [1.8, -39.0],
  ];
  for (const [px, pz] of starterBeachPalms) {
    // Lean gently toward the western ocean (-X -> rotY ~ PI) with organic variation
    const seaLeanRot = Math.PI + (rand() - 0.5) * 1.1;
    tryAddTree(px, pz, 'palm', 7.5, seaLeanRot);
  }

  // B. Natural coastal palm belt along sandy western/southern/northern beaches ONLY (~25% fewer palms!)
  const beachPalmTarget = compact ? 6 : 28;
  let palmAttempts = 0;
  let palmAdded = treePlacements.length;
  while (palmAdded < beachPalmTarget && palmAttempts < 900) {
    palmAttempts++;
    const px = -14 + rand() * 44;
    const pz = (rand() - 0.5) * (compact ? 74 : 330);
    const py = groundHeightAt(px, pz);
    if (py < WATER_LEVEL + 0.42 || py > 3.6) continue;
    if (getBiomeAt(px, pz) !== 'beach') continue;
    const seaLeanRot = Math.PI + (rand() - 0.5) * 1.35;
    if (tryAddTree(px, pz, 'palm', 8.2, seaLeanRot)) {
      palmAdded++;
    }
  }

  // C. Scenic weeping willows exclusively bordering all 5 inland freshwater mini-lakes!
  if (!compact) {
    for (const lake of MINI_LAKES) {
      for (let w = 0; w < 4; w++) {
        const ang = (w / 4) * Math.PI * 2 + lake.x * 0.07 + (rand() - 0.5) * 0.35;
        const dist = lake.radius + 2.6 + rand() * 2.4;
        const wx = lake.x + Math.cos(ang) * dist;
        const wz = lake.z + Math.sin(ang) * dist;
        tryAddTree(wx, wz, 'willow', 5.0, undefined, true);
      }
    }
  }

  // D. Cohesive signature groves in their own clean geographic zones (zero cross-contamination!)
  const signatureGroves: { species: TreeSpeciesId; cx: number; cz: number; radius: number; count: number; spacing: number }[] = compact
    ? [
        { species: 'birch', cx: 26, cz: -36, radius: 14, count: 6, spacing: 4.8 },
        { species: 'oak', cx: 46, cz: 10, radius: 14, count: 6, spacing: 5.2 },
        { species: 'cypress', cx: 36, cz: 32, radius: 12, count: 5, spacing: 4.6 },
        { species: 'pine', cx: 64, cz: 26, radius: 14, count: 5, spacing: 5.2 },
      ]
    : [
        // Bright Birch Grove just north-west of starter valley
        { species: 'birch', cx: 42, cz: -44, radius: 24, count: 16, spacing: 5.0 },
        // Classic Oak Woodland in central-north valley
        { species: 'oak', cx: 92, cz: -66, radius: 30, count: 18, spacing: 5.8 },
        // Dedicated Golden-Crimson Autumn Maple Forest in the North-East
        { species: 'maple', cx: 162, cz: -72, radius: 30, count: 18, spacing: 5.4 },
        // Serene Pink Sakura Blossom Glade in the Eastern Valley
        { species: 'sakura', cx: 146, cz: 14, radius: 24, count: 15, spacing: 5.2 },
        // Slender Mediterranean Cypress Hills on sunny South-West ridge
        { species: 'cypress', cx: 54, cz: 40, radius: 20, count: 12, spacing: 4.8 },
        // Majestic Ancient Baobab Savanna on warm Far-East plateau (generously spaced!)
        { species: 'baobab', cx: 178, cz: 58, radius: 28, count: 10, spacing: 9.5 },
        // Mountain Conifer Taiga — Pines on foothills & Spruces on higher ridges
        { species: 'pine', cx: 112, cz: 68, radius: 26, count: 16, spacing: 5.4 },
        { species: 'spruce', cx: 148, cz: 112, radius: 30, count: 18, spacing: 5.2 },
      ];

  for (const grove of signatureGroves) {
    let placed = 0;
    let gAttempts = 0;
    while (placed < grove.count && gAttempts < grove.count * 12) {
      gAttempts++;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * grove.radius;
      const gx = grove.cx + Math.cos(a) * r;
      const gz = grove.cz + Math.sin(a) * r;
      const b = getBiomeAt(gx, gz);
      if (b === 'deep_water' || b === 'shallow_water' || b === 'beach') continue;
      if (tryAddTree(gx, gz, grove.species, grove.spacing)) {
        placed++;
      }
    }
  }

  // E. Fill remaining island forest using deterministic spatial biome/grove zoning!
  const targetTrees = compact ? 34 : 326;
  let attempts = 0;
  while (treePlacements.length < targetTrees && attempts < 5500) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const rad = 16 + Math.sqrt(rand()) * (compact ? 54 : 228);
    const tx = 74 + Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    if (isInsideSettlementClearance(tx, tz, 2.2)) continue;
    const ty = groundHeightAt(tx, tz);
    if (ty < WATER_LEVEL + 0.55) continue;
    const biome = getBiomeAt(tx, tz);
    // Keep coastal palm count strictly capped at our reduced beachPalmTarget!
    if (biome === 'beach') continue;
    if (biome === 'plains' && rand() > 0.36) continue;
    if (biome === 'mountains' && (ty > 24 || rand() > 0.38)) continue;

    const nearLake = Boolean(findMiniLakeAt(tx, tz, 10.5));
    const speciesId = selectTreeSpeciesForZone({
      x: tx,
      z: tz,
      biome,
      elevation: ty,
      nearMiniLake: nearLake,
      edgeJitter: rand(),
    });
    if (!speciesId) continue;

    const minSpacing = speciesId === 'baobab' ? 9.5 : 4.8;
    tryAddTree(tx, tz, speciesId, minSpacing, undefined, nearLake);
  }

  // Count capacities for each shared InstancedMesh bucket
  let darkTrunkCap = 0;
  let birchTrunkCap = 0;
  let palmTrunkCap = 0;
  let baobabTrunkCap = 0;
  let roundCanopyCap = 0;
  let coneCanopyCap = 0;
  let discCanopyCap = 0;
  let flameCanopyCap = 0;
  let palmFrondCap = 0;
  let palmCoconutCap = 0;
  let willowDrapeCap = 0;

  for (const t of treePlacements) {
    switch (t.speciesId) {
      case 'oak':
        darkTrunkCap += 1;
        roundCanopyCap += 3;
        break;
      case 'pine':
        darkTrunkCap += 1;
        discCanopyCap += 3;
        break;
      case 'spruce':
        darkTrunkCap += 1;
        coneCanopyCap += 3;
        break;
      case 'birch':
        birchTrunkCap += 1;
        roundCanopyCap += 2;
        break;
      case 'palm':
        palmTrunkCap += 1;
        palmFrondCap += 8;
        palmCoconutCap += 3;
        break;
      case 'willow':
        darkTrunkCap += 1;
        roundCanopyCap += 1;
        willowDrapeCap += 4;
        break;
      case 'cypress':
        darkTrunkCap += 1;
        flameCanopyCap += 1;
        break;
      case 'baobab':
        baobabTrunkCap += 1;
        discCanopyCap += 2;
        break;
      case 'sakura':
        darkTrunkCap += 1;
        roundCanopyCap += 3;
        break;
      case 'maple':
        darkTrunkCap += 1;
        roundCanopyCap += 3;
        break;
    }
  }

  // Shared Geometries & Materials for the 10 species (grounded at y=0 for clean pivot placement)
  const darkTrunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 3.6, 7);
  darkTrunkGeo.translate(0, 1.8, 0);
  const birchTrunkGeo = new THREE.CylinderGeometry(0.15, 0.28, 3.8, 7);
  birchTrunkGeo.translate(0, 1.9, 0);
  const palmTrunkGeo = createCurvedPalmTrunkGeo();
  const baobabTrunkGeo = createBaobabTrunkGeo();

  const roundCanopyGeo = new THREE.DodecahedronGeometry(1.45, 1);
  roundCanopyGeo.scale(1.15, 0.82, 1.12);
  const coneCanopyGeo = new THREE.ConeGeometry(1.42, 2.15, 8);
  const discCanopyGeo = new THREE.CylinderGeometry(1.35, 1.95, 0.85, 9);
  const flameCanopyGeo = new THREE.ConeGeometry(0.92, 4.9, 8);
  flameCanopyGeo.translate(0, 2.45, 0);
  const palmFrondGeo = createPalmFrondGeo();
  const palmCoconutGeo = new THREE.SphereGeometry(0.18, 7, 6);
  const willowDrapeGeo = new THREE.ConeGeometry(0.62, 2.75, 6);
  willowDrapeGeo.rotateX(Math.PI); // Taper downward like hanging willow curtains!

  const stumpGeo = new THREE.CylinderGeometry(0.32, 0.46, 0.46, 8);
  stumpGeo.translate(0, 0.23, 0);
  const stumpTopGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.04, 8);
  stumpTopGeo.translate(0, 0.47, 0);

  disposableGeos.push(
    darkTrunkGeo,
    birchTrunkGeo,
    palmTrunkGeo,
    baobabTrunkGeo,
    roundCanopyGeo,
    coneCanopyGeo,
    discCanopyGeo,
    flameCanopyGeo,
    palmFrondGeo,
    palmCoconutGeo,
    willowDrapeGeo,
    stumpGeo,
    stumpTopGeo,
  );

  const darkBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dark,
    roughness: 0.92,
    metalness: 0.02,
  });
  const birchBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.birch,
    roughness: 0.84,
    metalness: 0.02,
  });
  const palmBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.palm,
    roughness: 0.9,
    metalness: 0.02,
  });
  const baobabBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.baobab,
    roughness: 0.92,
    metalness: 0.02,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliage,
    roughness: 0.78,
    metalness: 0.02,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliage,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const palmCoconutMat = new THREE.MeshStandardMaterial({
    color: '#6b4226',
    roughness: 0.85,
  });
  const stumpTopMat = new THREE.MeshStandardMaterial({
    color: '#d8b484',
    roughness: 0.88,
  });

  disposableMats.push(
    darkBarkMat,
    birchBarkMat,
    palmBarkMat,
    baobabBarkMat,
    foliageMat,
    palmFrondMat,
    palmCoconutMat,
    stumpTopMat,
  );

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    cap: number,
    castShadow = true,
    receiveShadow = true,
  ): THREE.InstancedMesh => {
    const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, cap));
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    inst.frustumCulled = false;
    // Initialize slot 0 hidden in case cap === 0
    if (cap === 0) inst.setMatrixAt(0, hiddenMat);
    group.add(inst);
    return inst;
  };

  const darkTrunkInst = makeInst(darkTrunkGeo, darkBarkMat, darkTrunkCap, true, true);
  const birchTrunkInst = makeInst(birchTrunkGeo, birchBarkMat, birchTrunkCap, true, true);
  const palmTrunkInst = makeInst(palmTrunkGeo, palmBarkMat, palmTrunkCap, true, true);
  const baobabTrunkInst = makeInst(baobabTrunkGeo, baobabBarkMat, baobabTrunkCap, true, true);
  const roundCanopyInst = makeInst(roundCanopyGeo, foliageMat, roundCanopyCap, true, true);
  const coneCanopyInst = makeInst(coneCanopyGeo, foliageMat, coneCanopyCap, true, true);
  const discCanopyInst = makeInst(discCanopyGeo, foliageMat, discCanopyCap, true, true);
  const flameCanopyInst = makeInst(flameCanopyGeo, foliageMat, flameCanopyCap, true, true);
  const palmFrondInst = makeInst(palmFrondGeo, palmFrondMat, palmFrondCap, true, true);
  const palmCoconutInst = makeInst(palmCoconutGeo, palmCoconutMat, palmCoconutCap, false, false);
  const willowDrapeInst = makeInst(willowDrapeGeo, foliageMat, willowDrapeCap, false, false);

  const stumpInst = makeInst(stumpGeo, darkBarkMat, treePlacements.length, false, false);
  const stumpTopInst = makeInst(stumpTopGeo, stumpTopMat, treePlacements.length, false, false);

  let darkTrunkCursor = 0;
  let birchTrunkCursor = 0;
  let palmTrunkCursor = 0;
  let baobabTrunkCursor = 0;
  let roundCanopyCursor = 0;
  let coneCanopyCursor = 0;
  let discCanopyCursor = 0;
  let flameCanopyCursor = 0;
  let palmFrondCursor = 0;
  let palmCoconutCursor = 0;
  let willowDrapeCursor = 0;

  const pushPart = (
    parts: InstancePartRef[],
    mesh: THREE.InstancedMesh,
    index: number,
    px: number,
    py: number,
    pz: number,
    colorHexOrHsl?: { hex?: string; hsl?: [number, number, number] },
  ) => {
    dummy.updateMatrix();
    const matCopy = dummy.matrix.clone();
    mesh.setMatrixAt(index, matCopy);
    if (colorHexOrHsl?.hex) {
      tmpColor.set(colorHexOrHsl.hex);
      mesh.setColorAt(index, tmpColor);
    } else if (colorHexOrHsl?.hsl) {
      tmpColor.setHSL(colorHexOrHsl.hsl[0], colorHexOrHsl.hsl[1], colorHexOrHsl.hsl[2]);
      mesh.setColorAt(index, tmpColor);
    }
    parts.push({ mesh, index, baseMatrix: matCopy, pivotX: px, pivotY: py, pivotZ: pz });
  };

  treePlacements.forEach((t, ti) => {
    const ty = groundHeightAt(t.x, t.z);
    const sc = t.sc;
    const rotY = t.rotY;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const spec = TREE_SPECIES_BY_ID[t.speciesId];
    const parts: InstancePartRef[] = [];

    // Prepare hidden stump matrix (revealed immediately when tree is felled!)
    dummy.position.set(t.x, ty - 0.04, t.z);
    dummy.rotation.set(0, rotY, 0);
    const stumpSc = t.speciesId === 'baobab' ? sc * 1.9 : t.speciesId === 'oak' || t.speciesId === 'willow' ? sc * 1.25 : sc * 0.95;
    dummy.scale.set(stumpSc, sc, stumpSc);
    dummy.updateMatrix();
    const stumpMat = dummy.matrix.clone();
    const stumpTopMatrix = stumpMat.clone();
    stumpInst.setMatrixAt(ti, hiddenMat);
    stumpTopInst.setMatrixAt(ti, hiddenMat);
    tmpColor.set(t.speciesId === 'birch' ? '#dcd8cf' : '#856546');
    stumpInst.setColorAt(ti, tmpColor);

    // Exact Three.js +Y rotation (x' = x*cos + z*sin, z' = -x*sin + z*cos) anchored to trunk base (ty - 0.08)!
    const placeLocal = (lx: number, ly: number, lz: number) => {
      const wx = t.x + (lx * cosR + lz * sinR) * sc;
      const wz = t.z + (-lx * sinR + lz * cosR) * sc;
      return { wx, wy: ty - 0.08 + ly * sc, wz };
    };

    switch (t.speciesId) {
      case 'oak': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.06);
        dummy.scale.set(sc * 1.32, sc * 1.05, sc * 1.32);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#7e5a3a' });

        const hue = 0.28 + (rand() - 0.5) * 0.04;
        const lobes: [number, number, number, number][] = [
          [0, 3.85, 0, 1.35],
          [1.05, 3.45, 0.45, 1.05],
          [-0.95, 3.6, -0.55, 1.08],
        ];
        for (const [lx, ly, lz, lsc] of lobes) {
          const p = placeLocal(lx, ly, lz);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + lx, 0);
          dummy.scale.set(sc * lsc * 1.12, sc * lsc * 0.88, sc * lsc * 1.1);
          pushPart(parts, roundCanopyInst, roundCanopyCursor++, t.x, ty, t.z, {
            hsl: [hue, 0.52, 0.31 + rand() * 0.09],
          });
        }
        break;
      }

      case 'pine': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.04);
        dummy.scale.set(sc * 0.95, sc * 1.55, sc * 0.95);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#8f5938' });

        const hue = 0.35 + (rand() - 0.5) * 0.03;
        const tiers: [number, number, number][] = [
          [3.65, 1.25, 0.92],
          [4.85, 1.08, 0.86],
          [5.85, 0.78, 0.76],
        ];
        for (const [ly, rx, ry] of tiers) {
          dummy.position.set(t.x, ty + ly * sc, t.z);
          dummy.rotation.set(0, rotY + ly, 0);
          dummy.scale.set(sc * rx, sc * ry, sc * rx);
          pushPart(parts, discCanopyInst, discCanopyCursor++, t.x, ty, t.z, {
            hsl: [hue, 0.48, 0.25 + (ly - 3.5) * 0.03],
          });
        }
        break;
      }

      case 'spruce': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 0.85, sc * 1.05, sc * 0.85);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#63462e' });

        const hue = 0.39 + (rand() - 0.5) * 0.03;
        const cones: [number, number, number][] = [
          [2.45, 1.26, 1.15],
          [3.85, 1.02, 1.08],
          [5.1, 0.74, 0.98],
        ];
        for (const [ly, rx, ry] of cones) {
          dummy.position.set(t.x, ty + ly * sc, t.z);
          dummy.rotation.set(0, rotY + ly * 0.8, 0);
          dummy.scale.set(sc * rx, sc * ry, sc * rx);
          pushPart(parts, coneCanopyInst, coneCanopyCursor++, t.x, ty, t.z, {
            hsl: [hue, 0.52, 0.2 + (ly - 2.2) * 0.028],
          });
        }
        break;
      }

      case 'birch': {
        dummy.position.set(t.x, ty - 0.06, t.z);
        dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.07);
        dummy.scale.set(sc * 0.95, sc * 1.18, sc * 0.95);
        pushPart(parts, birchTrunkInst, birchTrunkCursor++, t.x, ty, t.z, { hex: '#ffffff' });

        const hue = 0.24 + (rand() - 0.5) * 0.04;
        const crowns: [number, number, number, number][] = [
          [0, 4.25, 0, 1.02],
          [0.45, 5.15, -0.3, 0.76],
        ];
        for (const [lx, ly, lz, lsc] of crowns) {
          const p = placeLocal(lx, ly, lz);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + ly, 0);
          dummy.scale.set(sc * lsc, sc * lsc * 0.92, sc * lsc);
          pushPart(parts, roundCanopyInst, roundCanopyCursor++, t.x, ty, t.z, {
            hsl: [hue, 0.62, 0.44 + rand() * 0.08],
          });
        }
        break;
      }

      case 'palm': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.setScalar(sc);
        pushPart(parts, palmTrunkInst, palmTrunkCursor++, t.x, ty, t.z, { hex: '#ffffff' });

        // Exact tip of curved palm trunk in world space — zero floating crown at ANY rotY!
        const crownPos = placeLocal(PALM_CROWN_TIP.x, PALM_CROWN_TIP.y - 0.06, PALM_CROWN_TIP.z);

        // 5 wide outer drooping palm fronds
        for (let f = 0; f < 5; f++) {
          const fa = rotY + (f / 5) * Math.PI * 2 + 0.15;
          dummy.position.set(crownPos.wx, crownPos.wy, crownPos.wz);
          dummy.rotation.set(0, fa, 0.04);
          dummy.scale.set(sc * 1.12, sc, sc * 1.15);
          pushPart(parts, palmFrondInst, palmFrondCursor++, t.x, ty, t.z, {
            hsl: [0.27 + (f % 2) * 0.02, 0.62, 0.34 + (f % 3) * 0.035],
          });
        }
        // 3 slightly raised inner crown fronds for a lush full tropical palm silhouette
        for (let f = 0; f < 3; f++) {
          const fa = rotY + ((f + 0.5) / 3) * Math.PI * 2;
          dummy.position.set(crownPos.wx, crownPos.wy + 0.08 * sc, crownPos.wz);
          dummy.rotation.set(0, fa, 0.32);
          dummy.scale.set(sc * 0.86, sc * 0.9, sc * 0.92);
          pushPart(parts, palmFrondInst, palmFrondCursor++, t.x, ty, t.z, {
            hsl: [0.25 + (f % 2) * 0.02, 0.65, 0.41 + (f % 2) * 0.03],
          });
        }
        // 3 coconuts tucked cleanly right beneath the frond hub
        for (let c = 0; c < 3; c++) {
          const ca = rotY + (c / 3) * Math.PI * 2;
          const cp = placeLocal(
            PALM_CROWN_TIP.x + Math.cos(ca - rotY) * 0.22,
            PALM_CROWN_TIP.y - 0.28,
            PALM_CROWN_TIP.z + Math.sin(ca - rotY) * 0.22,
          );
          dummy.position.set(cp.wx, cp.wy, cp.wz);
          dummy.rotation.set(0, ca, 0);
          dummy.scale.set(sc * 0.95, sc * 1.1, sc * 0.95);
          pushPart(parts, palmCoconutInst, palmCoconutCursor++, t.x, ty, t.z, {
            hex: c === 0 ? '#784824' : '#5e361a',
          });
        }
        break;
      }

      case 'willow': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 1.28, sc * 1.02, sc * 1.28);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#735a42' });

        // Lush dome top
        dummy.position.set(t.x, ty + 3.65 * sc, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 1.48, sc * 0.95, sc * 1.48);
        pushPart(parts, roundCanopyInst, roundCanopyCursor++, t.x, ty, t.z, {
          hsl: [0.25, 0.48, 0.39],
        });

        // 4 drooping weeping curtain clusters around the dome
        for (let d = 0; d < 4; d++) {
          const da = (d / 4) * Math.PI * 2 + 0.4;
          const p = placeLocal(Math.cos(da) * 1.45, 2.35, Math.sin(da) * 1.45);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + da, 0);
          dummy.scale.set(sc * 1.25, sc * 1.18, sc * 1.25);
          pushPart(parts, willowDrapeInst, willowDrapeCursor++, t.x, ty, t.z, {
            hsl: [0.24 + (d % 2) * 0.02, 0.5, 0.42 + (d % 2) * 0.04],
          });
        }
        break;
      }

      case 'cypress': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 0.72, sc * 0.55, sc * 0.72);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#634832' });

        dummy.position.set(t.x, ty + 1.15 * sc, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 0.95, sc * 1.12, sc * 0.95);
        pushPart(parts, flameCanopyInst, flameCanopyCursor++, t.x, ty, t.z, {
          hsl: [0.39 + (rand() - 0.5) * 0.03, 0.48, 0.22 + rand() * 0.06],
        });
        break;
      }

      case 'baobab': {
        dummy.position.set(t.x, ty - 0.1, t.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc * 1.15, sc * 1.05, sc * 1.15);
        pushPart(parts, baobabTrunkInst, baobabTrunkCursor++, t.x, ty, t.z, { hex: '#ffffff' });

        const crownLayers: [number, number, number, number][] = [
          [0, 4.45, 0, 1.55],
          [0.95, 4.85, -0.55, 1.12],
        ];
        for (const [lx, ly, lz, lsc] of crownLayers) {
          const p = placeLocal(lx, ly, lz);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + lx, 0);
          dummy.scale.set(sc * lsc, sc * 0.82, sc * lsc);
          pushPart(parts, discCanopyInst, discCanopyCursor++, t.x, ty, t.z, {
            hsl: [0.22 + (rand() - 0.5) * 0.03, 0.48, 0.34 + rand() * 0.06],
          });
        }
        break;
      }

      case 'sakura': {
        dummy.position.set(t.x, ty - 0.06, t.z);
        dummy.rotation.set(0.06, rotY, 0.1);
        dummy.scale.set(sc * 0.82, sc * 0.88, sc * 0.82);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#543c38' });

        const blooms: [number, number, number, number, string][] = [
          [0.2, 3.25, 0, 1.15, '#f6a5c0'],
          [-0.85, 3.0, 0.55, 0.92, '#fbcfe8'],
          [0.85, 3.45, -0.4, 0.88, '#f472b6'],
        ];
        for (const [lx, ly, lz, lsc, hex] of blooms) {
          const p = placeLocal(lx, ly, lz);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + lx, 0);
          dummy.scale.set(sc * lsc, sc * lsc * 0.8, sc * lsc);
          pushPart(parts, roundCanopyInst, roundCanopyCursor++, t.x, ty, t.z, { hex });
        }
        break;
      }

      case 'maple': {
        dummy.position.set(t.x, ty - 0.08, t.z);
        dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.05);
        dummy.scale.set(sc * 0.98, sc * 1.0, sc * 0.98);
        pushPart(parts, darkTrunkInst, darkTrunkCursor++, t.x, ty, t.z, { hex: '#6c4932' });

        const autumnColors = ['#d94826', '#ea7317', '#e59f24'];
        const lobes: [number, number, number, number][] = [
          [0, 3.6, 0, 1.2],
          [0.85, 3.3, 0.4, 0.92],
          [-0.8, 3.45, -0.45, 0.95],
        ];
        lobes.forEach(([lx, ly, lz, lsc], li) => {
          const p = placeLocal(lx, ly, lz);
          dummy.position.set(p.wx, p.wy, p.wz);
          dummy.rotation.set(0, rotY + li, 0);
          dummy.scale.set(sc * lsc, sc * lsc * 0.88, sc * lsc);
          pushPart(parts, roundCanopyInst, roundCanopyCursor++, t.x, ty, t.z, {
            hex: autumnColors[(ti + li) % autumnColors.length],
          });
        });
        break;
      }
    }

    const node: ResourceNode = {
      id: `tree_${t.speciesId}_${ti}`,
      kind: 'wood',
      subtype: 'tree',
      speciesId: t.speciesId,
      sizeClass: spec.sizeClass,
      label: spec.nameRu,
      position: new THREE.Vector3(t.x, ty + 0.55, t.z),
      instanceIndex: ti,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: spec.woodYield,
      maxHits: spec.maxHits,
      hitsTaken: 0,
      shakeTimer: 0,
    };
    resourceNodes.push(node);
    resourcePartsMap.set(node, parts);
    treeStumpMap.set(node, { stumpIdx: ti, baseMatrix: stumpMat, topMatrix: stumpTopMatrix });
  });

  const allTreeInsts = [
    darkTrunkInst,
    birchTrunkInst,
    palmTrunkInst,
    baobabTrunkInst,
    roundCanopyInst,
    coneCanopyInst,
    discCanopyInst,
    flameCanopyInst,
    palmFrondInst,
    palmCoconutInst,
    willowDrapeInst,
    stumpInst,
    stumpTopInst,
  ];
  for (const inst of allTreeInsts) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }

  // ---- 2. INSTANCED FRUIT BUSHES & RENEWABLE FRUITS ----
  const bushCoords: { x: number; z: number; sc: number; biome: string }[] = [
    { x: 8.5, z: 15.5, sc: 1.05, biome: 'beach' },
    { x: 5.0, z: -23.5, sc: 1.0, biome: 'beach' },
    { x: 19.5, z: 17.5, sc: 1.1, biome: 'plains' },
    { x: 38.0, z: 2.2, sc: 1.0, biome: 'plains' },
    { x: 22.0, z: -28.5, sc: 1.05, biome: 'forest' },
    { x: 9.8, z: -26.0, sc: 0.95, biome: 'forest' },
  ];

  const targetBushes = compact ? 14 : 92;
  attempts = 0;
  while (bushCoords.length < targetBushes && attempts < 1400) {
    attempts++;
    const bx = 8 + rand() * (compact ? 48 : 210);
    const bz = (rand() - 0.5) * (compact ? 56 : 360);
    if (isInsideSettlementClearance(bx, bz)) continue;
    const b = getBiomeAt(bx, bz);
    if (b === 'forest' || (b === 'plains' && rand() < 0.45)) {
      bushCoords.push({ x: bx, z: bz, sc: 0.85 + rand() * 0.45, biome: b });
    }
  }

  const bushGeo = new THREE.SphereGeometry(0.82, 9, 7);
  bushGeo.scale(1.22, 0.78, 1.15);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.foliage, roughness: 0.8 });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;

  const fruitsPerBush = 4;
  const fruitGeo = new THREE.SphereGeometry(0.17, 7, 6);
  const fruitMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 0.55 });
  const fruitInst = new THREE.InstancedMesh(fruitGeo, fruitMat, bushCoords.length * fruitsPerBush);
  const fruitBaseMatrices: THREE.Matrix4[] = [];
  const fruitNodes: FruitNode[] = [];
  disposableGeos.push(bushGeo, fruitGeo);
  disposableMats.push(bushMat, fruitMat);

  bushCoords.forEach((b, idx) => {
    const by = groundHeightAt(b.x, b.z);
    dummy.position.set(b.x, by + 0.48 * b.sc, b.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(b.sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(idx, dummy.matrix);
    tmpColor.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.48, 0.32 + rand() * 0.1);
    bushInst.setColorAt(idx, tmpColor);

    const indices: number[] = [];
    for (let f = 0; f < fruitsPerBush; f++) {
      const fi = idx * fruitsPerBush + f;
      const a = (f / fruitsPerBush) * Math.PI * 2 + idx * 0.4;
      dummy.position.set(
        b.x + Math.cos(a) * 0.76 * b.sc,
        by + (0.48 + (f % 2) * 0.24) * b.sc,
        b.z + Math.sin(a) * 0.76 * b.sc,
      );
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(b.sc);
      dummy.updateMatrix();
      fruitInst.setMatrixAt(fi, dummy.matrix);
      fruitBaseMatrices[fi] = dummy.matrix.clone();
      tmpColor.set(f % 2 === 0 ? '#c93479' : '#f3b73f');
      fruitInst.setColorAt(fi, tmpColor);
      indices.push(fi);
    }

    fruitNodes.push({
      id: `bush_${idx}`,
      position: new THREE.Vector3(b.x, by + 0.65, b.z),
      fruitInstanceIndices: indices,
      hasFruit: true,
      regrowTimer: 0,
      biome: b.biome,
    });
  });

  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  fruitInst.instanceMatrix.needsUpdate = true;
  if (fruitInst.instanceColor) fruitInst.instanceColor.needsUpdate = true;
  fruitInst.computeBoundingSphere();
  group.add(bushInst, fruitInst);

  // ---- 3. INSTANCED SCENIC HIGH-MOUNTAIN CLIFF CRAGS ONLY (ZERO fake plains boulders!) ----
  // Keep decorative cliffs strictly in high mountains with dark earthy rock color so players NEVER confuse
  // decorative boulders with real mineable Stone Deposits on plains, beaches, or foothills!
  const rockCount = compact ? 10 : 64;
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.02,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  disposableGeos.push(rockGeo);
  disposableMats.push(rockMat);

  let rockPlaced = 0;
  let rockAttempts = 0;
  while (rockPlaced < rockCount && rockAttempts < rockCount * 16) {
    rockAttempts++;
    const rx = 85 + rand() * 125;
    const rz = 46 + rand() * 125;
    if (isInsideSettlementClearance(rx, rz, 4.0)) continue;
    const ry = groundHeightAt(rx, rz);
    const biome = getBiomeAt(rx, rz);
    if (biome !== 'mountains' || ry < 9.5) continue;
    const sx = 3.2 + rand() * 3.6;
    const sy = 2.6 + rand() * 3.4;
    const sz = 3.0 + rand() * 3.4;
    dummy.position.set(rx, ry + sy * 0.16, rz);
    dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rockPlaced, dummy.matrix);
    // Dark earthy brown-slate cliff tone (unmistakably distinct from light-grey collectable stone!)
    tmpColor.setHSL(0.08, 0.16, 0.24 + rand() * 0.08);
    rockInst.setColorAt(rockPlaced, tmpColor);
    rockPlaced++;
  }
  for (let i = rockPlaced; i < rockCount; i++) {
    rockInst.setMatrixAt(i, hiddenMat);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // ---- 4. STONE QUARRY CLUSTERS (MULTI-HIT, 3–4 STONE) + REAL LAKESIDE & LOOSE STONES (1 STONE) ----
  const stoneNodes: StoneNode[] = [];
  interface StoneSpec {
    x: number;
    z: number;
    isDeposit: boolean;
    yieldAmount: number;
  }
  const stoneSpecs: StoneSpec[] = [];

  // Curated single loose stones (including right near shore for clean [E] pickup!)
  const curatedLooseStones: [number, number][] = [
    [-1.8, -9.8],
    [4.5, 16.8],
    [22.5, 15.2],
    [38.5, -1.5],
    [29.0, -24.5],
  ];
  for (const [sx, sz] of curatedLooseStones) {
    stoneSpecs.push({ x: sx, z: sz, isDeposit: false, yieldAmount: 1 });
  }
  // Place 2 REAL collectable loose stones on the rim of every mini-lake (ZERO fake decorative lake rocks!)
  if (!compact) {
    MINI_LAKES.forEach((lk, li) => {
      for (let k = 0; k < 2; k++) {
        const ang = 0.6 + li * 1.4 + k * Math.PI;
        stoneSpecs.push({
          x: lk.x + Math.cos(ang) * (lk.radius + 1.05),
          z: lk.z + Math.sin(ang) * (lk.radius + 1.05),
          isDeposit: false,
          yieldAmount: 1,
        });
      }
    });
  }

  // Rich Stone Quarry Clusters (large limestone boulder formations, 3-4 stone per deposit, 3 hits!)
  const quarryCenters: [number, number][] = compact
    ? [[32, 18]]
    : [
        [34, 24],     // Starter foothill quarry
        [54, -28],    // Southern ridge quarry
        [88, 42],     // Mountain approach quarry
        [124, 78],    // High mountain quarry
        [96, -74],    // South-east rocky outcrop
        [148, -14],   // Eastern limestone bluff
        [62, 76],     // Northern ridge quarry
      ];

  for (const [qx, qz] of quarryCenters) {
    const clusterSize = compact ? 3 : 4;
    for (let k = 0; k < clusterSize; k++) {
      const ang = (k / clusterSize) * Math.PI * 2 + rand() * 0.55;
      const dist = 2.6 + rand() * 5.2;
      const bx = qx + Math.cos(ang) * dist;
      const bz = qz + Math.sin(ang) * dist;
      if (isInsideSettlementClearance(bx, bz, 1.5)) continue;
      if (groundHeightAt(bx, bz) < WATER_LEVEL + 0.4) continue;
      stoneSpecs.push({
        x: bx,
        z: bz,
        isDeposit: true,
        yieldAmount: k % 2 === 0 ? 4 : 3,
      });
    }
  }

  // A few extra scattered single stones across the island (rare!)
  const extraLooseCount = compact ? 3 : 10;
  attempts = 0;
  let looseAdded = 0;
  while (looseAdded < extraLooseCount && attempts < 500) {
    attempts++;
    const sx = 6 + rand() * (compact ? 45 : 195);
    const sz = (rand() - 0.5) * (compact ? 54 : 300);
    if (isInsideSettlementClearance(sx, sz)) continue;
    const sy = groundHeightAt(sx, sz);
    if (sy < WATER_LEVEL + 0.35) continue;
    stoneSpecs.push({ x: sx, z: sz, isDeposit: false, yieldAmount: 1 });
    looseAdded++;
  }

  const stoneGeo = new THREE.DodecahedronGeometry(0.46, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stone,
    roughness: 0.9,
    metalness: 0.04,
  });
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneSpecs.length);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  stoneInst.frustumCulled = false;
  disposableGeos.push(stoneGeo);
  disposableMats.push(stoneMat);

  stoneSpecs.forEach((sp, i) => {
    const sy = groundHeightAt(sp.x, sp.z);
    const rotY = rand() * Math.PI * 2;
    const baseScale = sp.isDeposit
      ? new THREE.Vector3(2.35 + rand() * 0.55, 1.55 + rand() * 0.42, 2.15 + rand() * 0.5)
      : new THREE.Vector3(0.88 + rand() * 0.28, 0.52 + rand() * 0.18, 0.85 + rand() * 0.25);
    const yOffset = sp.isDeposit ? baseScale.y * 0.24 : 0.14;

    dummy.position.set(sp.x, sy + yOffset, sp.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.copy(baseScale);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);

    // Light cool-warm limestone grey — clearly distinct from dark graphite + rusty/steel iron ore!
    tmpColor.setHSL(0.58, 0.06, sp.isDeposit ? 0.62 + rand() * 0.08 : 0.68 + rand() * 0.08);
    stoneInst.setColorAt(i, tmpColor);

    stoneNodes.push({
      id: sp.isDeposit ? `stone_deposit_${i}` : `stone_${i}`,
      position: new THREE.Vector3(sp.x, sy + (sp.isDeposit ? 0.55 : 0.2), sp.z),
      instanceIndex: i,
      baseScale,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      isDeposit: sp.isDeposit,
      yieldAmount: sp.yieldAmount,
      maxHits: sp.isDeposit ? 3 : 1,
      hitsTaken: 0,
      shakeTimer: 0,
      label: sp.isDeposit ? 'Залежь камня' : 'Камень',
    });
  });
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  group.add(stoneInst);

  // ---- 5A. RARE FALLEN LOGS (QUICK PICKUP, STRICTLY 1 WOOD!) ----
  const logCoords: [number, number][] = compact
    ? [
        [15.5, 13.0],
        [30.0, -16.0],
        [24.0, 21.0],
        [38.0, 12.0],
      ]
    : [
        [15.5, 13.0],
        [35.5, -18.5],
        [44.5, 9.5],
        [18.0, -24.5],
      ];

  const targetLogs = compact ? 4 : 16; // Rare fallen logs (down from 88!)
  attempts = 0;
  while (logCoords.length < targetLogs && attempts < 700) {
    attempts++;
    const lx = 14 + rand() * 185;
    const lz = (rand() - 0.5) * 280;
    if (isInsideSettlementClearance(lx, lz)) continue;
    const b = getBiomeAt(lx, lz);
    if (b === 'forest' || (b === 'plains' && rand() < 0.35)) {
      if (logCoords.some(([ox, oz]) => Math.hypot(ox - lx, oz - lz) < 14)) continue;
      logCoords.push([lx, lz]);
    }
  }

  const logGeo = new THREE.CylinderGeometry(0.19, 0.23, 1.85, 7);
  logGeo.rotateZ(Math.PI / 2);
  const logInst = new THREE.InstancedMesh(logGeo, darkBarkMat, logCoords.length);
  logInst.castShadow = true;
  logInst.receiveShadow = true;
  logInst.frustumCulled = false;
  disposableGeos.push(logGeo);

  logCoords.forEach(([lx, lz], i) => {
    const ly = groundHeightAt(lx, lz);
    const rotY = rand() * Math.PI * 2;
    const sc = 0.92 + rand() * 0.22;
    dummy.position.set(lx, ly + 0.16 * sc, lz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    const baseMat = dummy.matrix.clone();
    logInst.setMatrixAt(i, baseMat);
    tmpColor.set('#845e3d');
    logInst.setColorAt(i, tmpColor);

    const node: ResourceNode = {
      id: `log_${i}`,
      kind: 'wood',
      subtype: 'log',
      label: 'Поваленное бревно',
      position: new THREE.Vector3(lx, ly + 0.22, lz),
      instanceIndex: i,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: 1, // Strictly 1 wood!
      maxHits: 1,
      hitsTaken: 0,
      shakeTimer: 0,
    };
    resourceNodes.push(node);
    resourcePartsMap.set(node, [{ mesh: logInst, index: i, baseMatrix: baseMat, pivotX: lx, pivotY: ly, pivotZ: lz }]);
  });
  logInst.instanceMatrix.needsUpdate = true;
  if (logInst.instanceColor) logInst.instanceColor.needsUpdate = true;
  logInst.computeBoundingSphere();
  group.add(logInst);

  // ---- 5B. UNMISTAKABLY DISTINCT IRON ORE VEINS (DARK GRAPHITE + RUSTY IRON + SILVERY STEEL CRYSTALS) ----
  interface OreSpec {
    x: number;
    z: number;
    isDeposit: boolean;
    yieldAmount: number;
  }
  const oreSpecs: OreSpec[] = [];

  // Curated early-game iron ore chunks & first deposit near foothills so player immediately learns its look
  oreSpecs.push(
    { x: 42.5, z: 13.5, isDeposit: true, yieldAmount: 3 },
    { x: 37.5, z: 15.2, isDeposit: false, yieldAmount: 1 },
    { x: 46.0, z: -22.5, isDeposit: false, yieldAmount: 1 },
  );

  // Rich Iron Ore Vein Clusters in mountains & highlands (3–4 ore per deposit, 3–4 hits!)
  const oreClusterCenters: [number, number][] = compact
    ? [[44, 16]]
    : [
        [78, 52],
        [108, 86],
        [136, 48],
        [118, 118],
        [152, 92],
        [86, -54],
        [134, -46],
      ];

  for (const [cx, cz] of oreClusterCenters) {
    const count = compact ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + rand() * 0.6;
      const dist = 2.4 + rand() * 5.0;
      const ox = cx + Math.cos(ang) * dist;
      const oz = cz + Math.sin(ang) * dist;
      if (isInsideSettlementClearance(ox, oz, 1.5)) continue;
      if (groundHeightAt(ox, oz) < WATER_LEVEL + 0.5) continue;
      oreSpecs.push({
        x: ox,
        z: oz,
        isDeposit: true,
        yieldAmount: k === 0 ? 4 : 3,
      });
    }
  }

  // Scattered rare small iron ore chunks (quick pickup, 1 ore)
  const extraOreChunks = compact ? 2 : 10;
  attempts = 0;
  let chunksAdded = 0;
  while (chunksAdded < extraOreChunks && attempts < 600) {
    attempts++;
    const ox = 42 + rand() * (compact ? 35 : 165);
    const oz = (rand() - 0.5) * (compact ? 60 : 280);
    if (isInsideSettlementClearance(ox, oz)) continue;
    const b = getBiomeAt(ox, oz);
    if (b === 'mountains' || (b === 'plains' && rand() < 0.25)) {
      oreSpecs.push({ x: ox, z: oz, isDeposit: false, yieldAmount: 1 });
      chunksAdded++;
    }
  }

  // Angular dark graphite base + oxidized rusty-iron crystal spikes + gleaming steel-silver crystal veins
  const oreGraphiteGeo = new THREE.OctahedronGeometry(0.68, 0);
  const oreRustSpikeGeo = new THREE.ConeGeometry(0.24, 0.78, 5);
  const oreSteelVeinGeo = new THREE.OctahedronGeometry(0.26, 0);
  oreSteelVeinGeo.scale(0.65, 1.95, 0.65);

  const oreGraphiteMat = new THREE.MeshStandardMaterial({
    color: '#232934',
    roughness: 0.72,
    metalness: 0.28,
  });
  const oreRustMat = new THREE.MeshStandardMaterial({
    color: '#cf5c24',
    emissive: '#6e2508',
    emissiveIntensity: 0.24,
    roughness: 0.26,
    metalness: 0.82,
  });
  const oreSteelMat = new THREE.MeshStandardMaterial({
    color: '#e2eaf5',
    emissive: '#334155',
    emissiveIntensity: 0.18,
    roughness: 0.16,
    metalness: 0.94,
  });

  disposableGeos.push(oreGraphiteGeo, oreRustSpikeGeo, oreSteelVeinGeo);
  disposableMats.push(oreGraphiteMat, oreRustMat, oreSteelMat);

  const oreGraphiteInst = makeInst(oreGraphiteGeo, oreGraphiteMat, oreSpecs.length, true, true);
  const oreRustInst = makeInst(oreRustSpikeGeo, oreRustMat, oreSpecs.length * 2, false, false);
  const oreSteelInst = makeInst(oreSteelVeinGeo, oreSteelMat, oreSpecs.length * 2, false, false);

  let rustCursor = 0;
  let steelCursor = 0;

  oreSpecs.forEach((sp, i) => {
    const oy = groundHeightAt(sp.x, sp.z);
    const rotY = rand() * Math.PI * 2;
    const sc = sp.isDeposit ? 1.55 + rand() * 0.4 : 0.72 + rand() * 0.18;
    const parts: InstancePartRef[] = [];

    // Dark graphite angular rock base
    dummy.position.set(sp.x, oy + 0.32 * sc, sp.z);
    dummy.rotation.set(0.18, rotY, -0.14);
    dummy.scale.set(1.22 * sc, 0.92 * sc, 1.08 * sc);
    pushPart(parts, oreGraphiteInst, i, sp.x, oy, sp.z);

    // 2 protruding rusty oxidized iron spikes
    const rustOffsets: [number, number, number, number, number][] = [
      [0.24, 0.56, 0.12, 0.38, -0.28],
      [-0.28, 0.48, -0.18, -0.35, 0.42],
    ];
    for (const [ox, oyy, oz, rx, rz] of rustOffsets) {
      dummy.position.set(sp.x + ox * sc, oy + oyy * sc, sp.z + oz * sc);
      dummy.rotation.set(rx, rotY + ox * 2, rz);
      dummy.scale.setScalar(sc * 0.98);
      pushPart(parts, oreRustInst, rustCursor++, sp.x, oy, sp.z);
    }

    // 2 protruding silvery-steel metallic veins
    const steelOffsets: [number, number, number, number, number][] = [
      [-0.14, 0.64, 0.22, -0.25, -0.34],
      [0.26, 0.44, -0.24, 0.42, 0.3],
    ];
    for (const [ox, oyy, oz, rx, rz] of steelOffsets) {
      dummy.position.set(sp.x + ox * sc, oy + oyy * sc, sp.z + oz * sc);
      dummy.rotation.set(rx, rotY + oz * 2, rz);
      dummy.scale.setScalar(sc * 0.92);
      pushPart(parts, oreSteelInst, steelCursor++, sp.x, oy, sp.z);
    }

    const node: ResourceNode = {
      id: sp.isDeposit ? `ore_deposit_${i}` : `ore_chunk_${i}`,
      kind: 'ore',
      subtype: sp.isDeposit ? 'ore_deposit' : 'ore_chunk',
      label: sp.isDeposit ? 'Жила железной руды' : 'Кусок железной руды',
      position: new THREE.Vector3(sp.x, oy + 0.45 * sc, sp.z),
      instanceIndex: i,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: sp.yieldAmount,
      maxHits: sp.isDeposit ? (sp.yieldAmount >= 4 ? 4 : 3) : 1,
      hitsTaken: 0,
      shakeTimer: 0,
    };
    resourceNodes.push(node);
    resourcePartsMap.set(node, parts);
  });

  oreGraphiteInst.instanceMatrix.needsUpdate = true;
  oreRustInst.instanceMatrix.needsUpdate = true;
  oreSteelInst.instanceMatrix.needsUpdate = true;
  oreGraphiteInst.computeBoundingSphere();
  oreRustInst.computeBoundingSphere();
  oreSteelInst.computeBoundingSphere();

  // ---- 5C. 4TH RESOURCE: TRULY RARE UNDERWATER PEARL OYSTER SHELLS (ONLY 6 ACROSS WHOLE MAP!) ----
  interface PearlSpec {
    x: number;
    y: number;
    z: number;
  }
  const pearlSpecs: PearlSpec[] = [];

  // Place ONLY 1 rare pearl oyster deep inside 2 distant inland lakes (NOT every lake, NOT right by shore!)
  if (!compact) {
    const pearlLakeIds = new Set(['lake_forest', 'lake_east']);
    for (const lk of MINI_LAKES) {
      if (!pearlLakeIds.has(lk.id)) continue;
      const ang = lk.x * 0.13 + 1.4;
      const dist = Math.max(1.5, lk.radius * 0.35);
      const px = lk.x + Math.cos(ang) * dist;
      const pz = lk.z + Math.sin(ang) * dist;
      const py = Math.min(lk.waterY - 0.85, groundHeightAt(px, pz) + 0.08);
      pearlSpecs.push({ x: px, y: py, z: pz });
    }
  }

  // Only 4 rare deeper coastal reef pearls far from starter beach (requires swimming/diving & exploring!)
  const targetPearls = compact ? 2 : 6;
  attempts = 0;
  while (pearlSpecs.length < targetPearls && attempts < 1200) {
    attempts++;
    const px = -34 + rand() * 30;
    const pz = (rand() - 0.5) * (compact ? 70 : 300);
    // Keep pearls away from the easy starter cove so they feel genuinely rare & rewarding!
    if (!compact && Math.abs(pz) < 48) continue;
    const py = groundHeightAt(px, pz);
    if (py > WATER_LEVEL - 1.3 || py < WATER_LEVEL - 2.9) continue;
    if (pearlSpecs.some((p) => Math.hypot(p.x - px, p.z - pz) < 42)) continue;
    pearlSpecs.push({ x: px, y: py + 0.08, z: pz });
  }

  // Two-valve open oyster shell + glowing pearlescent orb inside (subtle emissive, ZERO PointLights!)
  const shellValveGeo = new THREE.SphereGeometry(0.42, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
  shellValveGeo.scale(1.18, 0.45, 1.0);
  const pearlOrbGeo = new THREE.SphereGeometry(0.18, 10, 8);

  const shellMat = new THREE.MeshStandardMaterial({
    color: '#4e5b73',
    roughness: 0.42,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const pearlOrbMat = new THREE.MeshStandardMaterial({
    color: '#fff5ff',
    emissive: '#e9d5ff',
    emissiveIntensity: 0.78,
    roughness: 0.12,
    metalness: 0.32,
  });

  disposableGeos.push(shellValveGeo, pearlOrbGeo);
  disposableMats.push(shellMat, pearlOrbMat);

  const pearlBottomInst = makeInst(shellValveGeo, shellMat, pearlSpecs.length, false, true);
  const pearlTopInst = makeInst(shellValveGeo, shellMat, pearlSpecs.length, false, true);
  const pearlOrbInst = makeInst(pearlOrbGeo, pearlOrbMat, pearlSpecs.length, false, false);

  pearlSpecs.forEach((sp, i) => {
    const rotY = rand() * Math.PI * 2;
    const sc = 1.05 + rand() * 0.22;
    const parts: InstancePartRef[] = [];

    // Bottom valve resting on seabed
    dummy.position.set(sp.x, sp.y + 0.12 * sc, sp.z);
    dummy.rotation.set(Math.PI, rotY, 0);
    dummy.scale.setScalar(sc);
    pushPart(parts, pearlBottomInst, i, sp.x, sp.y, sp.z);

    // Open hinged upper valve
    const backX = -Math.sin(rotY) * 0.22 * sc;
    const backZ = -Math.cos(rotY) * 0.22 * sc;
    dummy.position.set(sp.x + backX, sp.y + 0.34 * sc, sp.z + backZ);
    dummy.rotation.set(-0.95, rotY, 0);
    dummy.scale.setScalar(sc);
    pushPart(parts, pearlTopInst, i, sp.x, sp.y, sp.z);

    // Pearlescent orb nested inside
    dummy.position.set(sp.x, sp.y + 0.22 * sc, sp.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    pushPart(parts, pearlOrbInst, i, sp.x, sp.y, sp.z);

    const node: ResourceNode = {
      id: `pearl_${i}`,
      kind: 'pearl',
      subtype: 'pearl_shell',
      label: 'Жемчужница',
      position: new THREE.Vector3(sp.x, sp.y + 0.28, sp.z),
      instanceIndex: i,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: 1,
      maxHits: 1,
      hitsTaken: 0,
      shakeTimer: 0,
    };
    resourceNodes.push(node);
    resourcePartsMap.set(node, parts);
  });

  pearlBottomInst.instanceMatrix.needsUpdate = true;
  pearlTopInst.instanceMatrix.needsUpdate = true;
  pearlOrbInst.instanceMatrix.needsUpdate = true;
  pearlBottomInst.computeBoundingSphere();
  pearlTopInst.computeBoundingSphere();
  pearlOrbInst.computeBoundingSphere();

  // ---- 5D. SCENIC INLAND MINI-LAKES (Drinkable Freshwater + Shoreline Reeds & Stones) ----
  const lakeWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#14b8a6',
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const reedMat = new THREE.MeshStandardMaterial({ color: '#3f7d2f', roughness: 0.85 });
  disposableMats.push(lakeWaterMat, reedMat);
  const decorObjects: THREE.Object3D[] = [rockInst];
  const lakeFishTotal = compact ? 0 : MINI_LAKES.reduce((acc, l) => acc + l.fishCount, 0);

  if (!compact) {
    const reedGeo = new THREE.CylinderGeometry(0.04, 0.08, 1.35, 5);
    disposableGeos.push(reedGeo);

    for (const lake of MINI_LAKES) {
      const discGeo = new THREE.CircleGeometry(lake.radius + 0.35, 28);
      discGeo.rotateX(-Math.PI / 2);
      disposableGeos.push(discGeo);
      const surface = new THREE.Mesh(discGeo, lakeWaterMat);
      surface.position.set(lake.x, lake.waterY, lake.z);
      surface.renderOrder = 2;
      surface.name = `MiniLake_${lake.id}`;
      group.add(surface);

      // Shoreline reeds ONLY (no fake non-collectable rocks — every rock by a lake is a real stoneNode!)
      for (let r = 0; r < 6; r++) {
        const ang = (r / 6) * Math.PI * 2 + lake.x * 0.1 + 0.35;
        const rr = lake.radius + 0.4 + (r % 2) * 0.45;
        const rx = lake.x + Math.cos(ang) * rr;
        const rz = lake.z + Math.sin(ang) * rr;
        const ry = groundHeightAt(rx, rz);
        for (let k = -1; k <= 1; k++) {
          const reed = new THREE.Mesh(reedGeo, reedMat);
          reed.position.set(rx + k * 0.22, ry + 0.55, rz + (k === 0 ? 0.15 : -0.1));
          reed.rotation.z = k * 0.14;
          group.add(reed);
          decorObjects.push(reed);
        }
      }
    }
  }

  // ---- 6. INSTANCED SWIMMING FISH (Shallow Reef + Deep-Sea + Inland Mini-Lake Fish!) ----
  const seaFishCount = compact ? 20 : 88;
  const fishCount = seaFishCount + lakeFishTotal;
  const fishBodyGeo = new THREE.SphereGeometry(0.24, 9, 7);
  fishBodyGeo.scale(0.65, 0.85, 1.65);
  const fishBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.2,
    clearcoat: 0.65,
  });
  const fishMesh = new THREE.InstancedMesh(fishBodyGeo, fishBodyMat, fishCount);
  fishMesh.frustumCulled = false;

  const fishTailGeo = new THREE.ConeGeometry(0.19, 0.36, 4);
  fishTailGeo.rotateX(Math.PI / 2);
  const fishTailMesh = new THREE.InstancedMesh(fishTailGeo, fishBodyMat, fishCount);
  fishTailMesh.frustumCulled = false;
  disposableGeos.push(fishBodyGeo, fishTailGeo);
  disposableMats.push(fishBodyMat);

  const fishAgents: FishAgent[] = [];
  for (let i = 0; i < seaFishCount; i++) {
    const isDeepSea = !compact && i >= Math.floor(seaFishCount * 0.55);
    const fx = isDeepSea ? -48 - rand() * 155 : -3.5 - rand() * (compact ? 18 : 42);
    const fz = (rand() - 0.5) * (compact ? 26 : 340);
    const floor = groundHeightAt(fx, fz);
    const fy = Math.min(WATER_LEVEL - 0.34, Math.max(floor + 0.4, WATER_LEVEL - 0.5 - rand() * (isDeepSea ? 3.2 : 1.4)));
    fishAgents.push({
      index: i,
      x: fx,
      y: fy,
      z: fz,
      angle: rand() * Math.PI * 2,
      speed: isDeepSea ? 2.4 + rand() * 2.0 : 1.4 + rand() * 1.5,
      turnTimer: 1 + rand() * 3,
      alive: true,
      respawnTimer: 0,
      scale: isDeepSea ? 1.55 + rand() * 0.75 : 0.7 + rand() * 0.55,
      isDeepSea,
    });

    if (isDeepSea) {
      tmpColor.set(i % 2 === 0 ? '#1e40af' : '#0284c7');
    } else {
      const pick = i % 3;
      tmpColor.set(pick === 0 ? '#4eb8c7' : pick === 1 ? '#eb8861' : '#eab308');
    }
    fishMesh.setColorAt(i, tmpColor);
    fishTailMesh.setColorAt(i, tmpColor);
  }

  if (!compact) {
    let idx = seaFishCount;
    for (const lake of MINI_LAKES) {
      for (let k = 0; k < lake.fishCount; k++) {
        const ang = (k / lake.fishCount) * Math.PI * 2 + rand() * 0.6;
        const rad = 1.6 + rand() * Math.max(1.2, lake.radius - 3.2);
        const fx = lake.x + Math.cos(ang) * rad;
        const fz = lake.z + Math.sin(ang) * rad;
        const fy = lake.waterY - 0.36;
        fishAgents.push({
          index: idx,
          x: fx,
          y: fy,
          z: fz,
          angle: rand() * Math.PI * 2,
          speed: 1.15 + rand() * 0.85,
          turnTimer: 1.2 + rand() * 2.4,
          alive: true,
          respawnTimer: 0,
          scale: 0.78 + rand() * 0.34,
          isDeepSea: false,
          lakeId: lake.id,
        });
        tmpColor.set(k % 2 === 0 ? '#fb923c' : '#38bdf8');
        fishMesh.setColorAt(idx, tmpColor);
        fishTailMesh.setColorAt(idx, tmpColor);
        idx++;
      }
    }
  }
  if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;
  if (fishTailMesh.instanceColor) fishTailMesh.instanceColor.needsUpdate = true;
  group.add(fishMesh, fishTailMesh);

  // ---- INSTANCE UPDATE & CHOP/MINE HELPERS ----
  const dirtyMeshes = new Set<THREE.InstancedMesh>();
  const flushDirtyMeshes = () => {
    if (dirtyMeshes.size === 0) return;
    for (const m of dirtyMeshes) m.instanceMatrix.needsUpdate = true;
    dirtyMeshes.clear();
  };

  const markFruitCollected = (node: FruitNode) => {
    node.hasFruit = false;
    node.regrowTimer = 78; // 3x slower regrowth to reward exploring the island!
    for (const fi of node.fruitInstanceIndices) {
      fruitInst.setMatrixAt(fi, hiddenMat);
    }
    fruitInst.instanceMatrix.needsUpdate = true;
  };

  const markStoneCollected = (node: StoneNode) => {
    node.collected = true;
    node.hitsTaken = 0;
    node.shakeTimer = 0;
    shakingStones.delete(node);
    node.respawnTimer = node.isDeposit ? 126 : 84; // 3x longer quarry & stone respawn
    stoneInst.setMatrixAt(node.instanceIndex, hiddenMat);
    stoneInst.instanceMatrix.needsUpdate = true;
  };

  // Pre-allocated scratch matrices for zero-GC tree/deposit shake & sapling growth animation!
  const _fDummy = new THREE.Object3D();
  const _pivotToOrigin = new THREE.Matrix4();
  const _pivotBack = new THREE.Matrix4();
  const _shakeRot = new THREE.Matrix4();
  const _shakeTransform = new THREE.Matrix4();
  const _shakeFinal = new THREE.Matrix4();

  // Active set of felled trees regrowing over exactly 180s (avoids scanning all trees every frame)
  const regrowingTrees = new Set<ResourceNode>();
  let lastAnimateTreeGrowth = false;
  let treeGrowTickAccum = 0;

  const applySaplingScaleToTree = (node: ResourceNode, scale: number) => {
    const parts = resourcePartsMap.get(node);
    if (!parts || parts.length === 0) return;
    const p0 = parts[0];
    _pivotToOrigin.makeTranslation(-p0.pivotX, -p0.pivotY, -p0.pivotZ);
    _shakeRot.makeScale(scale, scale, scale);
    _pivotBack.makeTranslation(p0.pivotX, p0.pivotY, p0.pivotZ);
    _shakeTransform.copy(_pivotBack).multiply(_shakeRot).multiply(_pivotToOrigin);
    for (const p of parts) {
      _shakeFinal.copy(_shakeTransform).multiply(p.baseMatrix);
      p.mesh.setMatrixAt(p.index, _shakeFinal);
      dirtyMeshes.add(p.mesh);
    }
    const stump = treeStumpMap.get(node);
    if (stump) {
      stumpInst.setMatrixAt(stump.stumpIdx, hiddenMat);
      stumpTopInst.setMatrixAt(stump.stumpIdx, hiddenMat);
      dirtyMeshes.add(stumpInst);
      dirtyMeshes.add(stumpTopInst);
    }
  };

  const applyStaticStumpToTree = (node: ResourceNode) => {
    const parts = resourcePartsMap.get(node);
    if (parts) {
      for (const p of parts) {
        p.mesh.setMatrixAt(p.index, hiddenMat);
        dirtyMeshes.add(p.mesh);
      }
    }
    const stump = treeStumpMap.get(node);
    if (stump) {
      stumpInst.setMatrixAt(stump.stumpIdx, stump.baseMatrix);
      stumpTopInst.setMatrixAt(stump.stumpIdx, stump.topMatrix);
      dirtyMeshes.add(stumpInst);
      dirtyMeshes.add(stumpTopInst);
    }
  };

  const markResourceCollected = (node: ResourceNode) => {
    node.collected = true;
    node.hitsTaken = 0;
    node.shakeTimer = 0;
    shakingResources.delete(node);

    if (node.subtype === 'tree') {
      node.respawnTimer = TREE_RESPAWN_SEC; // Exact 3-minute (180s) tree regrowth!
      regrowingTrees.add(node);
      if (lastAnimateTreeGrowth) {
        applySaplingScaleToTree(node, computeSaplingScale(node.respawnTimer, TREE_RESPAWN_SEC));
      } else {
        applyStaticStumpToTree(node);
      }
      flushDirtyMeshes();
      return;
    }

    if (node.subtype === 'pearl_shell') {
      node.respawnTimer = 225; // 3x rarer/slower pearl respawn (~3.75 min!)
    } else if (node.subtype === 'ore_deposit') {
      node.respawnTimer = 138; // 3x slower iron ore vein respawn (~2.3 min!)
    } else {
      node.respawnTimer = 84; // 3x slower fallen log & ore chunk respawn
    }

    const parts = resourcePartsMap.get(node);
    if (parts) {
      for (const p of parts) {
        p.mesh.setMatrixAt(p.index, hiddenMat);
        dirtyMeshes.add(p.mesh);
      }
    }
    flushDirtyMeshes();
  };

  const hitStoneNode = (node: StoneNode): HitNodeResult => {
    const res = stepHarvestStrike(node.hitsTaken, node.maxHits);
    node.hitsTaken = res.hitsTaken;
    if (res.depleted) {
      markStoneCollected(node);
    } else {
      node.shakeTimer = 0.32;
      shakingStones.add(node);
    }
    return { depleted: res.depleted, hitsTaken: res.hitsTaken, maxHits: res.maxHits };
  };

  const hitResourceNode = (node: ResourceNode): HitNodeResult => {
    const res = stepHarvestStrike(node.hitsTaken, node.maxHits);
    node.hitsTaken = res.hitsTaken;
    if (res.depleted) {
      markResourceCollected(node);
    } else {
      node.shakeTimer = 0.38;
      shakingResources.add(node);
    }
    return { depleted: res.depleted, hitsTaken: res.hitsTaken, maxHits: res.maxHits };
  };

  const updateFish = (dt: number, elapsed: number, playerPos?: THREE.Vector3, visionRange = 140) => {
    const cullRangeSq = Math.pow(Math.max(55, visionRange + 26), 2);
    for (let i = 0; i < fishAgents.length; i++) {
      const f = fishAgents[i];
      if (!f.alive) {
        f.respawnTimer -= dt;
        if (f.respawnTimer <= 0) {
          f.alive = true;
          if (f.lakeId) {
            const lk = MINI_LAKES.find((l) => l.id === f.lakeId);
            if (lk) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 1.4 + Math.random() * Math.max(1.2, lk.radius - 3.4);
              f.x = lk.x + Math.cos(ang) * rad;
              f.z = lk.z + Math.sin(ang) * rad;
              f.y = lk.waterY - 0.36;
            }
          } else {
            f.x = f.isDeepSea ? -55 - Math.random() * 110 : -7 - Math.random() * 24;
            f.z = (Math.random() - 0.5) * 180;
          }
        } else {
          fishMesh.setMatrixAt(i, hiddenMat);
          fishTailMesh.setMatrixAt(i, hiddenMat);
          continue;
        }
      }

      if (playerPos) {
        const dx = f.x - playerPos.x;
        const dz = f.z - playerPos.z;
        if (dx * dx + dz * dz > cullRangeSq) {
          continue;
        }
      }

      f.turnTimer -= dt;
      if (f.turnTimer <= 0) {
        f.turnTimer = 1.6 + Math.random() * 2.8;
        f.angle += (Math.random() - 0.5) * 1.5;
      }

      const nextX = f.x + Math.sin(f.angle) * f.speed * dt;
      const nextZ = f.z + Math.cos(f.angle) * f.speed * dt;

      if (f.lakeId) {
        const lk = MINI_LAKES.find((l) => l.id === f.lakeId);
        if (lk) {
          const distCenter = Math.hypot(nextX - lk.x, nextZ - lk.z);
          if (distCenter > lk.radius - 1.7) {
            f.angle = Math.atan2(lk.x - f.x, lk.z - f.z) + (Math.random() - 0.5) * 0.6;
          } else {
            f.x = nextX;
            f.z = nextZ;
            f.y = lk.waterY - 0.36;
          }
        }
      } else {
        const nextFloor = groundHeightAt(nextX, nextZ);
        if (
          nextFloor > WATER_LEVEL - (f.isDeepSea ? 1.8 : 0.35) ||
          nextX < -WORLD_PLAY_RADIUS + 20 ||
          Math.abs(nextZ) > WORLD_PLAY_RADIUS - 20
        ) {
          f.angle += Math.PI * 0.72;
        } else {
          f.x = nextX;
          f.z = nextZ;
          const targetY = Math.min(WATER_LEVEL - 0.34, Math.max(nextFloor + 0.42, f.y));
          f.y = THREE.MathUtils.lerp(f.y, targetY, 0.08);
        }
      }

      const wiggle = Math.sin(elapsed * 9.0 + i * 1.7) * 0.25;
      _fDummy.position.set(f.x, f.y + Math.sin(elapsed * 2.4 + i) * 0.06, f.z);
      _fDummy.rotation.set(0, f.angle + wiggle * 0.25, 0);
      _fDummy.scale.setScalar(f.scale);
      _fDummy.updateMatrix();
      fishMesh.setMatrixAt(i, _fDummy.matrix);

      _fDummy.position.set(
        f.x - Math.sin(f.angle) * 0.38 * f.scale,
        f.y + Math.sin(elapsed * 2.4 + i) * 0.06,
        f.z - Math.cos(f.angle) * 0.38 * f.scale,
      );
      _fDummy.rotation.set(0, f.angle + wiggle * 1.4, 0);
      _fDummy.updateMatrix();
      fishTailMesh.setMatrixAt(i, _fDummy.matrix);
    }

    fishMesh.instanceMatrix.needsUpdate = true;
    fishTailMesh.instanceMatrix.needsUpdate = true;
  };

  const updateFlora = (dt: number, opts?: { animateTreeGrowth?: boolean }) => {
    const animateTreeGrowth = Boolean(opts?.animateTreeGrowth);
    const growthModeChanged = animateTreeGrowth !== lastAnimateTreeGrowth;
    lastAnimateTreeGrowth = animateTreeGrowth;

    // 1. Fruit regrow
    let fruitDirty = false;
    for (const node of fruitNodes) {
      if (!node.hasFruit) {
        node.regrowTimer -= dt;
        if (node.regrowTimer <= 0) {
          node.hasFruit = true;
          for (const fi of node.fruitInstanceIndices) {
            fruitInst.setMatrixAt(fi, fruitBaseMatrices[fi]);
          }
          fruitDirty = true;
        }
      }
    }
    if (fruitDirty) fruitInst.instanceMatrix.needsUpdate = true;

    // 2. Stone respawn & strike shake
    let stoneDirty = false;
    for (const s of stoneNodes) {
      if (s.collected) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.collected = false;
          s.hitsTaken = 0;
          const sy = groundHeightAt(s.position.x, s.position.z);
          const yOffset = s.isDeposit ? s.baseScale.y * 0.24 : 0.14;
          dummy.position.set(s.position.x, sy + yOffset, s.position.z);
          dummy.rotation.set(0, s.baseRotY, 0);
          dummy.scale.copy(s.baseScale);
          dummy.updateMatrix();
          stoneInst.setMatrixAt(s.instanceIndex, dummy.matrix);
          stoneDirty = true;
        }
      }
    }
    if (shakingStones.size > 0) {
      for (const s of shakingStones) {
        s.shakeTimer = Math.max(0, s.shakeTimer - dt);
        const sy = groundHeightAt(s.position.x, s.position.z);
        const yOffset = s.isDeposit ? s.baseScale.y * 0.24 : 0.14;
        const decay = s.shakeTimer / 0.32;
        const jitter = s.shakeTimer > 0 ? Math.sin(s.shakeTimer * 52) * decay * 0.12 : 0;
        dummy.position.set(s.position.x + jitter, sy + yOffset, s.position.z - jitter * 0.6);
        dummy.rotation.set(jitter * 0.35, s.baseRotY, -jitter * 0.35);
        dummy.scale.copy(s.baseScale);
        dummy.updateMatrix();
        stoneInst.setMatrixAt(s.instanceIndex, dummy.matrix);
        stoneDirty = true;
        if (s.shakeTimer <= 0) shakingStones.delete(s);
      }
    }
    if (stoneDirty) stoneInst.instanceMatrix.needsUpdate = true;

    // 3A. Non-tree resource respawn (fallen logs, iron ore veins/chunks, rare pearls)
    for (const r of resourceNodes) {
      if (!r.collected || r.subtype === 'tree') continue;
      r.respawnTimer -= dt;
      if (r.respawnTimer <= 0) {
        r.collected = false;
        r.hitsTaken = 0;
        const parts = resourcePartsMap.get(r);
        if (parts) {
          for (const p of parts) {
            p.mesh.setMatrixAt(p.index, p.baseMatrix);
            dirtyMeshes.add(p.mesh);
          }
        }
      }
    }

    // 3B. Exact 3-minute (180s) standing tree regrowth (active set only!)
    if (regrowingTrees.size > 0) {
      // Immediately switch visual representation if the user toggles animateTreeGrowth mid-regrowth
      if (growthModeChanged) {
        treeGrowTickAccum = 0;
        for (const r of regrowingTrees) {
          if (animateTreeGrowth) {
            applySaplingScaleToTree(r, computeSaplingScale(r.respawnTimer, TREE_RESPAWN_SEC));
          } else {
            applyStaticStumpToTree(r);
          }
        }
      }

      // Tick regrowth timers & restore mature full-size trees when 180s completes
      for (const r of regrowingTrees) {
        r.respawnTimer -= dt;
        if (r.respawnTimer <= 0) {
          r.collected = false;
          r.hitsTaken = 0;
          r.respawnTimer = 0;
          regrowingTrees.delete(r);
          const parts = resourcePartsMap.get(r);
          if (parts) {
            for (const p of parts) {
              p.mesh.setMatrixAt(p.index, p.baseMatrix);
              dirtyMeshes.add(p.mesh);
            }
          }
          const stump = treeStumpMap.get(r);
          if (stump) {
            stumpInst.setMatrixAt(stump.stumpIdx, hiddenMat);
            stumpTopInst.setMatrixAt(stump.stumpIdx, hiddenMat);
            dirtyMeshes.add(stumpInst);
            dirtyMeshes.add(stumpTopInst);
          }
        }
      }

      // Mode animateTreeGrowth === true: throttle sapling scale updates to 4x/sec (every 0.25s) on regrowingTrees only
      if (animateTreeGrowth && regrowingTrees.size > 0) {
        treeGrowTickAccum += dt;
        if (treeGrowTickAccum >= TREE_GROWTH_TICK_SEC) {
          treeGrowTickAccum %= TREE_GROWTH_TICK_SEC;
          for (const r of regrowingTrees) {
            applySaplingScaleToTree(r, computeSaplingScale(r.respawnTimer, TREE_RESPAWN_SEC));
          }
        }
      } else if (!animateTreeGrowth) {
        treeGrowTickAccum = 0;
      }
    } else {
      treeGrowTickAccum = 0;
    }

    // 4. Active tree/ore shudder animation (only runs for the 1–2 actively struck nodes!)
    if (shakingResources.size > 0) {
      for (const r of shakingResources) {
        r.shakeTimer = Math.max(0, r.shakeTimer - dt);
        const parts = resourcePartsMap.get(r);
        if (parts && parts.length > 0) {
          if (r.shakeTimer <= 0) {
            for (const p of parts) {
              p.mesh.setMatrixAt(p.index, p.baseMatrix);
              dirtyMeshes.add(p.mesh);
            }
            shakingResources.delete(r);
          } else {
            const decay = r.shakeTimer / 0.38;
            const swayAngle = Math.sin(r.shakeTimer * 44) * decay * (r.subtype === 'tree' ? 0.13 : 0.08);
            const p0 = parts[0];
            _pivotToOrigin.makeTranslation(-p0.pivotX, -p0.pivotY, -p0.pivotZ);
            _shakeRot.makeRotationZ(swayAngle);
            _pivotBack.makeTranslation(p0.pivotX, p0.pivotY, p0.pivotZ);
            _shakeTransform.copy(_pivotBack).multiply(_shakeRot).multiply(_pivotToOrigin);
            for (const p of parts) {
              _shakeFinal.copy(_shakeTransform).multiply(p.baseMatrix);
              p.mesh.setMatrixAt(p.index, _shakeFinal);
              dirtyMeshes.add(p.mesh);
            }
          }
        } else {
          shakingResources.delete(r);
        }
      }
    }

    flushDirtyMeshes();
  };

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    textures.dark?.dispose();
    textures.birch?.dispose();
    textures.palm?.dispose();
    textures.baobab?.dispose();
    textures.foliage?.dispose();
    textures.stone?.dispose();
  };

  const setDecorVisible = (visible: boolean) => {
    for (const obj of decorObjects) {
      obj.visible = visible;
    }
  };

  return {
    group,
    fruitNodes,
    stoneNodes,
    resourceNodes,
    fishAgents,
    fishMesh,
    fishTailMesh,
    markFruitCollected,
    markStoneCollected,
    markResourceCollected,
    hitStoneNode,
    hitResourceNode,
    updateFish,
    updateFlora,
    setDecorVisible,
    dispose,
  };
}
