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
}

export interface ResourceNode {
  id: string;
  kind: 'wood' | 'ore';
  position: THREE.Vector3;
  instanceIndex: number;
  baseScale: number;
  baseRotY: number;
  collected: boolean;
  respawnTimer: number;
  yieldAmount: number;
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
  updateFish: (dt: number, elapsed: number, playerPos?: THREE.Vector3, visionRange?: number) => void;
  updateFlora: (dt: number) => void;
  setDecorVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function createEmptyWorldPropsBundle(): WorldPropsBundle {
  const dummyGeo = new THREE.BufferGeometry();
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
  const emptyFish = new THREE.InstancedMesh(dummyGeo, dummyMat, 0);
  const emptyFishTail = new THREE.InstancedMesh(dummyGeo, dummyMat, 0);
  return {
    group: new THREE.Group(),
    fruitNodes: [],
    stoneNodes: [],
    resourceNodes: [],
    fishAgents: [],
    fishMesh: emptyFish,
    fishTailMesh: emptyFishTail,
    markFruitCollected: () => {},
    markStoneCollected: () => {},
    markResourceCollected: () => {},
    updateFish: () => {},
    updateFlora: () => {},
    setDecorVisible: () => {},
    dispose: () => {
      dummyGeo.dispose();
      dummyMat.dispose();
    },
  };
}

function isInsideSettlementClearance(x: number, z: number): boolean {
  for (const pad of SETTLEMENT_PADS) {
    const clearR = pad.flatRadius + 1.6;
    if (Math.hypot(x - pad.x, z - pad.z) < clearR) return true;
  }
  if (findMiniLakeAt(x, z, 2.4)) return true;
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
 * Fully InstancedMesh 4-biome flora, boulders, wood piles, mountain ore veins & shallow/deep-sea fish
 * designed for smooth 50-60 FPS across the expanded 275m-radius island.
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

  // ---- 1. INSTANCED TREES (Trunks + Main Canopy + Upper Crown) ----
  // All starter trees are safely outside the 20m player settlement plateau so ZERO trunks ever clip into city walls!
  const treeCoords: { x: number; z: number; sc: number; isForest: boolean }[] = [
    { x: 14.0, z: 16.5, sc: 1.15, isForest: false },
    { x: 34.5, z: -21.0, sc: 1.22, isForest: true },
    { x: 38.5, z: 6.5, sc: 1.12, isForest: false },
    { x: 24.5, z: 19.0, sc: 1.25, isForest: false },
    { x: 39.5, z: -6.5, sc: 1.28, isForest: false },
    { x: 16.5, z: -28.5, sc: 1.2, isForest: true },
  ];

  const targetTrees = compact ? 24 : 210;
  let attempts = 0;
  while (treeCoords.length < targetTrees && attempts < 1800) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const rad = 16 + Math.sqrt(rand()) * (compact ? 45 : 215);
    const tx = 70 + Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    if (isInsideSettlementClearance(tx, tz)) continue;
    const biome = getBiomeAt(tx, tz);
    if (biome === 'forest') {
      treeCoords.push({ x: tx, z: tz, sc: 1.05 + rand() * 0.72, isForest: true });
    } else if (biome === 'plains' && rand() < 0.22) {
      treeCoords.push({ x: tx, z: tz, sc: 0.9 + rand() * 0.45, isForest: false });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5738', roughness: 0.9 });
  const canopyGeo = new THREE.SphereGeometry(1.55, 10, 8);
  canopyGeo.scale(1.12, 0.76, 1.12);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76 });

  const treeTrunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const treeCanopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  const treeTopInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  treeTrunkInst.castShadow = true;
  treeTrunkInst.receiveShadow = true;
  treeCanopyInst.castShadow = true;
  treeCanopyInst.receiveShadow = true;

  treeCoords.forEach((t, i) => {
    const ty = groundHeightAt(t.x, t.z);
    const rotY = rand() * Math.PI * 2;

    dummy.position.set(t.x, ty + 1.55 * t.sc, t.z);
    dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.08);
    dummy.scale.setScalar(t.sc);
    dummy.updateMatrix();
    treeTrunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, ty + 3.45 * t.sc, t.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(t.sc);
    dummy.updateMatrix();
    treeCanopyInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x + 0.35 * t.sc, ty + 4.35 * t.sc, t.z - 0.25 * t.sc);
    dummy.scale.setScalar(t.sc * 0.72);
    dummy.updateMatrix();
    treeTopInst.setMatrixAt(i, dummy.matrix);

    if (t.isForest) {
      tmpColor.setHSL(0.31 + (rand() - 0.5) * 0.05, 0.52, 0.3 + rand() * 0.12);
    } else {
      tmpColor.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.55, 0.38 + rand() * 0.12);
    }
    treeCanopyInst.setColorAt(i, tmpColor);
    tmpColor.offsetHSL(0.01, 0.04, 0.06);
    treeTopInst.setColorAt(i, tmpColor);
  });
  treeTrunkInst.instanceMatrix.needsUpdate = true;
  treeCanopyInst.instanceMatrix.needsUpdate = true;
  treeTopInst.instanceMatrix.needsUpdate = true;
  if (treeCanopyInst.instanceColor) treeCanopyInst.instanceColor.needsUpdate = true;
  if (treeTopInst.instanceColor) treeTopInst.instanceColor.needsUpdate = true;
  treeTrunkInst.computeBoundingSphere();
  treeCanopyInst.computeBoundingSphere();
  treeTopInst.computeBoundingSphere();
  group.add(treeTrunkInst, treeCanopyInst, treeTopInst);

  // ---- 2. INSTANCED FRUIT BUSHES & RENEWABLE FRUITS ----
  // Placed cleanly outside the 20m settlement clearing so bushes never clip inside houses/walls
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
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;

  const fruitsPerBush = 4;
  const fruitGeo = new THREE.SphereGeometry(0.17, 7, 6);
  const fruitMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 0.55 });
  const fruitInst = new THREE.InstancedMesh(fruitGeo, fruitMat, bushCoords.length * fruitsPerBush);
  const fruitBaseMatrices: THREE.Matrix4[] = [];
  const fruitNodes: FruitNode[] = [];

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
        b.z + Math.sin(a) * 0.76 * b.sc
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

  // ---- 3. INSTANCED BOULDERS & MOUNTAIN CRAGS ----
  const rockCount = compact ? 36 : 220;
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.04 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  for (let i = 0; i < rockCount; i++) {
    let rx = -4 + rand() * (compact ? 64 : 240);
    let rz = (rand() - 0.5) * (compact ? 80 : 380);
    // Bias half the rocks into the Mountain biome for dramatic crags!
    if (!compact && i >= rockCount * 0.48) {
      rx = 72 + rand() * 135;
      rz = 32 + rand() * 145;
    }
    if (isInsideSettlementClearance(rx, rz)) {
      dummy.scale.setScalar(0.001);
      dummy.position.set(0, -40, 0);
    } else {
      const ry = groundHeightAt(rx, rz);
      const biome = getBiomeAt(rx, rz);
      const isMtn = biome === 'mountains';
      const sx = (isMtn ? 1.8 : 0.7) + rand() * (isMtn ? 3.2 : 1.45);
      const sy = (isMtn ? 1.5 : 0.45) + rand() * (isMtn ? 2.8 : 0.85);
      const sz = (isMtn ? 1.8 : 0.7) + rand() * (isMtn ? 3.0 : 1.35);
      dummy.position.set(rx, ry + sy * 0.2, rz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(sx, sy, sz);
      tmpColor.setHSL(isMtn ? 0.6 : 0.09, isMtn ? 0.08 : 0.14, (isMtn ? 0.36 : 0.38) + rand() * 0.14);
      rockInst.setColorAt(i, tmpColor);
    }
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // ---- 4. INSTANCED GROUND STONES (Balanced — no longer flooding the map!) ----
  const stoneNodes: StoneNode[] = [];
  const curatedStones: [number, number][] = [
    [-1.8, -9.8],
    [4.5, 16.8],
    [22.5, 15.2],
    [38.5, -1.5],
    [29.0, -24.5],
    [5.5, -24.2],
  ];
  const stoneCount = compact ? 8 : 36;
  const stoneGeo = new THREE.DodecahedronGeometry(0.38, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', roughness: 0.72, metalness: 0.06 });
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;

  for (let i = 0; i < stoneCount; i++) {
    let sx: number;
    let sz: number;
    if (i < curatedStones.length) {
      sx = curatedStones[i][0];
      sz = curatedStones[i][1];
    } else if (i < 18) {
      sx = 2 + rand() * 68;
      sz = (rand() - 0.5) * (compact ? 44 : 185);
    } else {
      sx = 28 + rand() * 180;
      sz = (rand() - 0.5) * 300;
    }
    const sy = groundHeightAt(sx, sz);
    if (sy < 0.05 || isInsideSettlementClearance(sx, sz)) {
      dummy.position.set(0, -40, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const baseScale = new THREE.Vector3(1.25 + rand() * 0.35, 0.72 + rand() * 0.25, 1.05 + rand() * 0.3);
    const rotY = rand() * Math.PI * 2;
    dummy.position.set(sx, sy + 0.2, sz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.copy(baseScale);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);

    stoneNodes.push({
      id: `stone_${i}`,
      position: new THREE.Vector3(sx, sy + 0.24, sz),
      instanceIndex: i,
      baseScale,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
    });
  }
  stoneInst.instanceMatrix.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  group.add(stoneInst);

  // ---- 5. INSTANCED WOOD LOGS & ORE VEINS (Abundant Wood & Rich Ore Across Plains, Forest & Mountains!) ----
  const resourceNodes: ResourceNode[] = [];
  const woodCoords: [number, number][] = [
    [11.5, 15.5],
    [18.0, 17.5],
    [25.5, 16.8],
    [33.5, 12.0],
    [38.5, -1.2],
    [36.5, -14.5],
    [28.0, -23.5],
    [21.0, -28.0],
    [10.5, -24.5],
    [4.0, -19.0],
    [44.0, 5.5],
    [42.0, -24.0],
    [14.0, 24.5],
    [30.5, 22.0],
  ];
  const oreCoords: [number, number][] = [
    [15.5, 20.5],
    [31.0, 18.5],
    [40.5, 8.5],
    [42.5, -6.5],
    [46.5, -16.5],
    [36.0, -26.5],
    [24.0, -32.0],
    [54.0, 22.0],
    [49.0, 14.0],
    [58.0, -8.0],
    [18.5, -26.5],
  ];

  if (!compact) {
    // Rich Wood spawns throughout forest & plains
    let woodAttempts = 0;
    while (woodCoords.length < 88 && woodAttempts < 950) {
      woodAttempts++;
      const wx = 12 + rand() * 205;
      const wz = -195 + rand() * 365;
      if (isInsideSettlementClearance(wx, wz)) continue;
      const wy = groundHeightAt(wx, wz);
      if (wy < 0.25) continue;
      const b = getBiomeAt(wx, wz);
      if (b === 'forest' || (b === 'plains' && rand() < 0.52)) {
        woodCoords.push([wx, wz]);
      }
    }
    // Rich Ore veins across mountains, rocky hills & plains outcrops
    let oreAttempts = 0;
    while (oreCoords.length < 70 && oreAttempts < 950) {
      oreAttempts++;
      const ox = 22 + rand() * 195;
      const oz = -165 + rand() * 340;
      if (isInsideSettlementClearance(ox, oz)) continue;
      const oy = groundHeightAt(ox, oz);
      if (oy < 0.45) continue;
      const b = getBiomeAt(ox, oz);
      if (b === 'mountains' || (b === 'plains' && rand() < 0.36) || (b === 'forest' && rand() < 0.16)) {
        oreCoords.push([ox, oz]);
      }
    }
  }

  const woodPileGeo = new THREE.CylinderGeometry(0.24, 0.26, 1.55, 7);
  woodPileGeo.rotateZ(Math.PI / 2);
  const woodPileInst = new THREE.InstancedMesh(woodPileGeo, trunkMat, Math.max(1, woodCoords.length));
  woodPileInst.castShadow = true;

  woodCoords.forEach(([wx, wz], idx) => {
    const wy = groundHeightAt(wx, wz);
    const rotY = rand() * Math.PI * 2;
    const sc = 0.9 + rand() * 0.3;
    dummy.position.set(wx, wy + 0.24 * sc, wz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    woodPileInst.setMatrixAt(idx, dummy.matrix);

    resourceNodes.push({
      id: `wood_${idx}`,
      kind: 'wood',
      position: new THREE.Vector3(wx, wy + 0.35, wz),
      instanceIndex: idx,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: 3,
    });
  });
  woodPileInst.instanceMatrix.needsUpdate = true;
  woodPileInst.computeBoundingSphere();

  const oreBaseGeo = new THREE.DodecahedronGeometry(0.75, 0);
  const oreCrystalGeo = new THREE.OctahedronGeometry(0.42, 0);
  const oreRockMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
  const oreVeinMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#b45309',
    emissiveIntensity: 0.55,
    metalness: 0.72,
    roughness: 0.25,
  });

  const oreRockInst = new THREE.InstancedMesh(oreBaseGeo, oreRockMat, Math.max(1, oreCoords.length));
  const oreCrystalInst = new THREE.InstancedMesh(oreCrystalGeo, oreVeinMat, Math.max(1, oreCoords.length));

  oreCoords.forEach(([ox, oz], idx) => {
    const oy = groundHeightAt(ox, oz);
    const rotY = rand() * Math.PI * 2;
    const sc = 0.95 + rand() * 0.45;
    dummy.position.set(ox, oy + 0.35 * sc, oz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1.2 * sc, 0.85 * sc, 1.1 * sc);
    dummy.updateMatrix();
    oreRockInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ox, oy + 0.72 * sc, oz);
    dummy.rotation.set(0.35, rotY, 0.25);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    oreCrystalInst.setMatrixAt(idx, dummy.matrix);

    resourceNodes.push({
      id: `ore_${idx}`,
      kind: 'ore',
      position: new THREE.Vector3(ox, oy + 0.5, oz),
      instanceIndex: idx,
      baseScale: sc,
      baseRotY: rotY,
      collected: false,
      respawnTimer: 0,
      yieldAmount: 2,
    });
  });
  oreRockInst.instanceMatrix.needsUpdate = true;
  oreCrystalInst.instanceMatrix.needsUpdate = true;
  oreRockInst.computeBoundingSphere();
  oreCrystalInst.computeBoundingSphere();
  group.add(woodPileInst, oreRockInst, oreCrystalInst);

  // ---- 5B. SCENIC INLAND MINI-LAKES (Drinkable Freshwater + Shoreline Reeds & Stones) ----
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
  const lakeRimStoneMat = new THREE.MeshStandardMaterial({ color: '#8a857b', roughness: 0.92 });
  const lakeDisposables: THREE.BufferGeometry[] = [];
  const decorObjects: THREE.Object3D[] = [rockInst];
  const lakeFishTotal = compact ? 0 : MINI_LAKES.reduce((acc, l) => acc + l.fishCount, 0);

  if (!compact) {
    const reedGeo = new THREE.CylinderGeometry(0.04, 0.08, 1.35, 5);
    const rimRockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    lakeDisposables.push(reedGeo, rimRockGeo);

    for (const lake of MINI_LAKES) {
      const discGeo = new THREE.CircleGeometry(lake.radius + 0.35, 28);
      discGeo.rotateX(-Math.PI / 2);
      lakeDisposables.push(discGeo);
      const surface = new THREE.Mesh(discGeo, lakeWaterMat);
      surface.position.set(lake.x, lake.waterY, lake.z);
      surface.renderOrder = 2;
      surface.name = `MiniLake_${lake.id}`;
      group.add(surface);

      // Decorative shoreline rocks & reeds marking fresh drinkable water
      for (let r = 0; r < 10; r++) {
        const ang = (r / 10) * Math.PI * 2 + (lake.x * 0.1);
        const rr = lake.radius + 0.35 + (r % 3) * 0.4;
        const rx = lake.x + Math.cos(ang) * rr;
        const rz = lake.z + Math.sin(ang) * rr;
        const ry = groundHeightAt(rx, rz);
        if (r % 2 === 0) {
          const rock = new THREE.Mesh(rimRockGeo, lakeRimStoneMat);
          rock.position.set(rx, ry + 0.14, rz);
          rock.scale.set(1.15, 0.58, 0.95);
          rock.rotation.y = ang;
          group.add(rock);
          decorObjects.push(rock);
        } else {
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
  }

  // ---- 6. INSTANCED SWIMMING FISH (Shallow Reef + Large Deep-Sea Fish + Inland Mini-Lake Fish!) ----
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
      tmpColor.set(i % 2 === 0 ? '#1e40af' : '#0284c7'); // Big deep-sea blue marlin / tuna
    } else {
      const pick = i % 3;
      tmpColor.set(pick === 0 ? '#4eb8c7' : pick === 1 ? '#eb8861' : '#eab308');
    }
    fishMesh.setColorAt(i, tmpColor);
    fishTailMesh.setColorAt(i, tmpColor);
  }

  // Spawn bright freshwater fish inside each inland mini-lake!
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

  // ---- INSTANCE UPDATE HELPERS ----
  const hiddenMat = new THREE.Matrix4().makeTranslation(0, -60, 0).scale(new THREE.Vector3(0.001, 0.001, 0.001));

  const markFruitCollected = (node: FruitNode) => {
    node.hasFruit = false;
    node.regrowTimer = 26;
    for (const fi of node.fruitInstanceIndices) {
      fruitInst.setMatrixAt(fi, hiddenMat);
    }
    fruitInst.instanceMatrix.needsUpdate = true;
  };

  const markStoneCollected = (node: StoneNode) => {
    node.collected = true;
    node.respawnTimer = 26;
    stoneInst.setMatrixAt(node.instanceIndex, hiddenMat);
    stoneInst.instanceMatrix.needsUpdate = true;
  };

  const markResourceCollected = (node: ResourceNode) => {
    node.collected = true;
    node.respawnTimer = node.kind === 'wood' ? 24 : 28;
    if (node.kind === 'wood') {
      woodPileInst.setMatrixAt(node.instanceIndex, hiddenMat);
      woodPileInst.instanceMatrix.needsUpdate = true;
    } else {
      oreRockInst.setMatrixAt(node.instanceIndex, hiddenMat);
      oreCrystalInst.setMatrixAt(node.instanceIndex, hiddenMat);
      oreRockInst.instanceMatrix.needsUpdate = true;
      oreCrystalInst.instanceMatrix.needsUpdate = true;
    }
  };

  const _fDummy = new THREE.Object3D();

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

      // Skip expensive kinematics & hide fish far beyond eye vision range!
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
        f.z - Math.cos(f.angle) * 0.38 * f.scale
      );
      _fDummy.rotation.set(0, f.angle + wiggle * 1.4, 0);
      _fDummy.updateMatrix();
      fishTailMesh.setMatrixAt(i, _fDummy.matrix);
    }

    fishMesh.instanceMatrix.needsUpdate = true;
    fishTailMesh.instanceMatrix.needsUpdate = true;
  };

  const updateFlora = (dt: number) => {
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

    let stoneDirty = false;
    for (const s of stoneNodes) {
      if (s.collected) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.collected = false;
          dummy.position.set(s.position.x, s.position.y - 0.05, s.position.z);
          dummy.rotation.set(0, s.baseRotY, 0);
          dummy.scale.copy(s.baseScale);
          dummy.updateMatrix();
          stoneInst.setMatrixAt(s.instanceIndex, dummy.matrix);
          stoneDirty = true;
        }
      }
    }
    if (stoneDirty) stoneInst.instanceMatrix.needsUpdate = true;

    let woodDirty = false;
    let oreDirty = false;
    for (const r of resourceNodes) {
      if (r.collected) {
        r.respawnTimer -= dt;
        if (r.respawnTimer <= 0) {
          r.collected = false;
          if (r.kind === 'wood') {
            dummy.position.set(r.position.x, r.position.y - 0.11, r.position.z);
            dummy.rotation.set(0, r.baseRotY, 0);
            dummy.scale.setScalar(r.baseScale);
            dummy.updateMatrix();
            woodPileInst.setMatrixAt(r.instanceIndex, dummy.matrix);
            woodDirty = true;
          } else {
            dummy.position.set(r.position.x, r.position.y - 0.15, r.position.z);
            dummy.rotation.set(0, r.baseRotY, 0);
            dummy.scale.set(1.2 * r.baseScale, 0.85 * r.baseScale, 1.1 * r.baseScale);
            dummy.updateMatrix();
            oreRockInst.setMatrixAt(r.instanceIndex, dummy.matrix);

            dummy.position.set(r.position.x, r.position.y + 0.22 * r.baseScale, r.position.z);
            dummy.rotation.set(0.35, r.baseRotY, 0.25);
            dummy.scale.setScalar(r.baseScale);
            dummy.updateMatrix();
            oreCrystalInst.setMatrixAt(r.instanceIndex, dummy.matrix);
            oreDirty = true;
          }
        }
      }
    }
    if (woodDirty) woodPileInst.instanceMatrix.needsUpdate = true;
    if (oreDirty) {
      oreRockInst.instanceMatrix.needsUpdate = true;
      oreCrystalInst.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    trunkGeo.dispose();
    trunkMat.dispose();
    canopyGeo.dispose();
    canopyMat.dispose();
    bushGeo.dispose();
    bushMat.dispose();
    fruitGeo.dispose();
    fruitMat.dispose();
    rockGeo.dispose();
    rockMat.dispose();
    stoneGeo.dispose();
    stoneMat.dispose();
    woodPileGeo.dispose();
    oreBaseGeo.dispose();
    oreCrystalGeo.dispose();
    oreRockMat.dispose();
    oreVeinMat.dispose();
    fishBodyGeo.dispose();
    fishTailGeo.dispose();
    fishBodyMat.dispose();
    lakeWaterMat.dispose();
    reedMat.dispose();
    lakeRimStoneMat.dispose();
    for (const lg of lakeDisposables) lg.dispose();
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
    updateFish,
    updateFlora,
    setDecorVisible,
    dispose,
  };
}
