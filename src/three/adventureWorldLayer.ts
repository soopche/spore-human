import * as THREE from 'three';
import {
  AdventurePlanetDefinition,
  getAdventurePlanetGroundHeightAt,
} from '../adventures/planetTypes';
import {
  ADVENTURE_BOSS_ARCHETYPES,
  AdventureBossArchetypeId,
  AdventureBossRuntime,
  applyDamageToAdventureBoss,
  createAdventureBossRuntime,
  stepAdventureBoss,
} from '../adventures/adventureBossSystem';
import {
  LABYRINTH_FLY_CEILING_Y,
  LabyrinthLayout,
  LabyrinthMinimapSnapshot,
  LabyrinthTrapKind,
  buildLabyrinthMinimapSnapshot,
  generateAdventureLabyrinth,
  hasLabyrinthLineOfSight,
  revealLabyrinthFog,
} from '../adventures/labyrinthGenerator';
import {
  SAFARI_WAVE_INTERVAL_SEC,
  SafariWaveEnemySpec,
  SafariWaveState,
  buildSafariWaveEnemies,
  computeSafariWaveBonusLoot,
  createInitialSafariWaveState,
} from '../adventures/safariWaveSystem';
import { BossDefinition } from '../core/bossSystem';
import { buildAdventureResultPayload, createDeterministicRng } from '../core/adventureMode';
import {
  AdventureResultStatus,
  AdventureToSpaceResult,
  SpaceToAdventureMission,
  Stage2SquadExportItem,
} from '../core/spaceBridge';
import { soundEngine } from './audio';
import { BossRig, buildBossRig } from './bossMesh';
import { buildWildCreatureMesh } from './creatureMesh';
import { createGroundDetailTexture } from './glUtils';
import {
  BaseFlagRig,
  DropshipRig,
  EnergyKeyRig,
  PuzzlePlateRig,
  RelicChestRig,
  TurretRig,
  buildAlienEnvironmentProp,
  buildBaseFlagRig,
  buildDropshipRig,
  buildEnemyTurretRig,
  buildEnergyKeyRig,
  buildPuzzlePlateRig,
  buildRelicChestRig,
} from './adventureProps';

export interface AdventureHudSnapshot {
  planetName: string;
  planetTitle: string;
  biomeLabel: string;
  mechanicsTag?: string;
  gravity: number;
  difficulty: number;
  isSkyWorld: boolean;
  isLabyrinth: boolean;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  objectiveCompleted: boolean;
  nearDropship: boolean;
  distToDropship: number;
  contextHint: string | null;
  kills: number;
  planetConquered: boolean;
  relics: string[];
  capturedCreatures: string[];
  bossHud: {
    name: string;
    title: string;
    archetype: AdventureBossArchetypeId;
    roleBadgeRu: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    maxPhases: 1 | 2 | 3;
    meleeShieldActive: boolean;
    warning: string | null;
  } | null;
  safariWaveHud: {
    waveNumber: number;
    aliveCount: number;
    nextWaveInSec: number;
    elitesKilled: number;
  } | null;
  labyrinthMinimap: LabyrinthMinimapSnapshot | null;
}

export interface AdventureAllyTargetRef {
  id: string;
  pos: THREE.Vector3;
  recruited: boolean;
  reviveTimer: number;
  hp: number;
  maxHp: number;
  name: string;
}

export interface AdventureHostileTarget {
  id: string;
  kind: 'enemy' | 'turret' | 'boss' | 'generator';
  x: number;
  y: number;
  z: number;
  dist: number;
}

export interface AdventureLayerCallbacks {
  showToast: (msg: string, dur?: number) => void;
  spawnParticles: (
    pos: THREE.Vector3,
    count: number,
    color: string,
    speed?: number,
    scale?: number
  ) => void;
  spawnFloatingDamage: (pos: THREE.Vector3, text: string, color?: string) => void;
  damagePlayer: (damage: number, attackKind?: 'melee' | 'ranged') => void;
  damageAlly: (allyId: string, damage: number) => void;
  fireEnemyProjectile: (origin: THREE.Vector3, vel: THREE.Vector3, damage: number) => void;
  onHitConfirm: () => void;
  stunPlayer?: (durationSec: number) => void;
  slowPlayer?: (durationSec: number) => void;
  stunAlly?: (allyId: string, durationSec: number) => void;
}

interface WallRuntime {
  id: string;
  x: number;
  z: number;
  baseY: number;
  halfW: number;
  halfD: number;
  height: number;
  destructible: boolean;
  isGate: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  mesh: THREE.Mesh | null;
}

interface EnemyRuntime {
  id: string;
  name: string;
  isCommander: boolean;
  isRanged: boolean;
  isFlying: boolean;
  hasShield: boolean;
  isEliteAlpha: boolean;
  isVaultMiniBoss: boolean;
  isSafariWaveUnit: boolean;
  eliteSkill?: 'splash_leap' | 'stun_charge';
  eliteSkillCd: number;
  x: number;
  y: number;
  baseY: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackCd: number;
  alive: boolean;
  hitFlash: number;
  scale: number;
  mesh: THREE.Group;
  dispose: () => void;
}

interface SafariRuntime {
  id: string;
  speciesName: string;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  dazed: boolean;
  captured: boolean;
  wanderAngle: number;
  wanderTimer: number;
  mesh: THREE.Group;
  ringMesh: THREE.Mesh;
  dispose: () => void;
}

interface RampSpec {
  x: number;
  z: number;
  width: number;
  length: number;
  baseY: number;
  topY: number;
  /** Direction of ascent: '+z' | '-z' | '+x' | '-x' */
  dir: '+z' | '-z' | '+x' | '-x';
}

interface CyclicTrapRuntime {
  id: string;
  kind: LabyrinthTrapKind | 'pulse_pad';
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z';
  radius: number;
  cycleSec: number;
  phaseOffset: number;
  active: boolean;
  hitCd: number;
  /** For stun_mine arming countdown */
  armedTimer: number;
  rearmCd: number;
  group: THREE.Group;
  primaryMesh: THREE.Mesh;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMesh?: THREE.Object3D;
}

interface LocalEliteTelegraph {
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'splash' | 'stun';
  duration: number;
  elapsed: number;
  damage: number;
  stunSec: number;
  mesh: THREE.Mesh;
}

const BIOME_RU_LABELS: Record<string, string> = {
  lush: 'Изумрудные джунгли',
  volcanic: 'Вулканическая пустошь',
  ice: 'Ледяная тундра',
  desert: 'Песчаные дюны',
  toxic: 'Кислотные болота',
  crystal: 'Кристальные шпили',
};

function disposeObject3D(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => mats.add(m));
      } else {
        mats.add(mesh.material);
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export interface AdventureWorldLayer {
  planet: AdventurePlanetDefinition;
  group: THREE.Group;
  effectiveDropshipPos: { x: number; y: number; z: number };
  effectivePlayerSpawn: { x: number; y: number; z: number; yaw: number };
  flyCeilingY: number | null;
  getGroundHeightAt: (x: number, z: number, refY?: number) => number;
  sampleUpdraftBoost: (pos: THREE.Vector3) => number;
  resolveWallCollision: (
    x: number,
    z: number,
    y: number,
    radius: number
  ) => { x: number; z: number; collided: boolean };
  getAimTargetPoint: (origin: THREE.Vector3, dir: THREE.Vector3, maxRange: number) => THREE.Vector3 | null;
  applyPlayerMeleeHit: (
    playerPos: THREE.Vector3,
    playerYaw: number,
    range: number,
    coneDeg: number,
    damage: number
  ) => boolean;
  testProjectileHit: (pos: THREE.Vector3, damage: number, fromPlayerOrAlly: boolean) => boolean;
  findNearestHostile: (x: number, z: number, range: number) => AdventureHostileTarget | null;
  damageHostileById: (id: string, damage: number) => boolean;
  tryInteract: (playerPos: THREE.Vector3) => { handled: boolean; evacuateStatus?: AdventureResultStatus };
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    allies: AdventureAllyTargetRef[],
    visionHighlightRange: number
  ) => void;
  getHudSnapshot: (playerPos: THREE.Vector3, playerYaw: number) => AdventureHudSnapshot;
  isObjectiveCompleted: () => boolean;
  buildResultPayload: (
    status: AdventureResultStatus,
    survivingSquad: Stage2SquadExportItem[]
  ) => AdventureToSpaceResult;
  dispose: () => void;
}

export function createAdventureWorldLayer(
  scene: THREE.Scene,
  planet: AdventurePlanetDefinition,
  mission: SpaceToAdventureMission,
  playerPrimaryColor: string,
  isSoftwareGl: boolean,
  cb: AdventureLayerCallbacks
): AdventureWorldLayer {
  const group = new THREE.Group();
  scene.add(group);

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const extraTexs: THREE.Texture[] = [];

  const diff = Math.max(1, Math.min(10, mission.difficulty || 1));
  const heroLevel = Math.max(1, Math.min(50, mission.hero?.heroLevel || 5));
  const diffMult = 1 + (diff - 1) * 0.22;
  const rng = createDeterministicRng((mission.seed || 1337) ^ 0x9e3779b1);

  const isComplexLabyrinth = planet.questType === 'labyrinth' && !planet.isSkyWorld;
  const labyrinthLayout: LabyrinthLayout | null = isComplexLabyrinth
    ? generateAdventureLabyrinth(mission.seed || 1337, diff, heroLevel)
    : null;
  const labyrinthExplored: Uint8Array | null = labyrinthLayout
    ? new Uint8Array(labyrinthLayout.gridSize * labyrinthLayout.gridSize)
    : null;

  const effectiveArenaRadius = labyrinthLayout
    ? Math.max(88, Math.ceil(labyrinthLayout.halfExtent + 28))
    : planet.arenaRadius;

  const effectiveDropshipPos = labyrinthLayout
    ? { x: labyrinthLayout.dropshipPos.x, y: 0, z: labyrinthLayout.dropshipPos.z }
    : { x: planet.dropshipPos.x, y: planet.dropshipPos.y ?? 0, z: planet.dropshipPos.z };

  const effectivePlayerSpawn = labyrinthLayout
    ? {
        x: labyrinthLayout.playerSpawn.x,
        y: 0,
        z: labyrinthLayout.playerSpawn.z,
        yaw: labyrinthLayout.playerSpawn.yaw,
      }
    : {
        x: planet.playerSpawn.x,
        y: planet.playerSpawn.y ?? 0,
        z: planet.playerSpawn.z,
        yaw: planet.playerSpawn.yaw,
      };

  const effectiveRelicPos = labyrinthLayout
    ? { x: labyrinthLayout.relicPos.x, y: 0, z: labyrinthLayout.relicPos.z }
    : planet.relicPos
      ? { x: planet.relicPos.x, y: planet.relicPos.y ?? 0, z: planet.relicPos.z }
      : null;

  const groundTex = createGroundDetailTexture();
  extraTexs.push(groundTex);

  // Ramps for smoother elevation traversal on non-labyrinth ground planets
  const ramps: RampSpec[] = [];

  // 1) Planetary Surface or Sky Cloud Sea
  if (planet.isSkyWorld) {
    const cloudSeaGeo = new THREE.CircleGeometry(effectiveArenaRadius + 95, 44);
    const cloudSeaMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
    });
    extraGeos.push(cloudSeaGeo);
    extraMats.push(cloudSeaMat);
    const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
    cloudSea.rotation.x = -Math.PI / 2;
    cloudSea.position.y = (planet.voidFloorY ?? -14) + 1.5;
    group.add(cloudSea);
  } else {
    const groundGeo = new THREE.CircleGeometry(effectiveArenaRadius + 72, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: planet.groundHex,
      bumpMap: groundTex,
      bumpScale: 0.25,
      roughness: 0.9,
      metalness: 0.05,
    });
    extraGeos.push(groundGeo);
    extraMats.push(groundMat);
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    group.add(groundMesh);

    if (!isComplexLabyrinth) {
      const pathLen = Math.max(40, Math.min(72, effectivePlayerSpawn.z + 10));
      const pathGeo = new THREE.PlaneGeometry(7.2, pathLen);
      const pathMat = new THREE.MeshStandardMaterial({
        color: planet.groundAltHex,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      extraGeos.push(pathGeo);
      extraMats.push(pathMat);
      const pathMesh = new THREE.Mesh(pathGeo, pathMat);
      pathMesh.rotation.x = -Math.PI / 2;
      pathMesh.position.set(0, 0.03, effectivePlayerSpawn.z - pathLen * 0.42);
      pathMesh.receiveShadow = true;
      group.add(pathMesh);
    }
  }

  // 2) Elevated Platforms / Mesas / Floating Sky Islands + Ramps
  const floatingSpireMat = new THREE.MeshStandardMaterial({
    color: planet.rockHex,
    roughness: 0.82,
    metalness: 0.14,
  });
  extraMats.push(floatingSpireMat);

  if (!isComplexLabyrinth) {
    for (const plat of planet.platforms) {
      const platMat = new THREE.MeshStandardMaterial({
        color: plat.color ?? planet.groundAltHex,
        bumpMap: groundTex,
        bumpScale: 0.18,
        roughness: 0.82,
        metalness: 0.08,
      });
      extraMats.push(platMat);

      if (plat.shape === 'circle') {
        const r = plat.radius ?? 5;
        const topGeo = new THREE.CylinderGeometry(
          r,
          r * (plat.isFloatingIsland ? 0.84 : 1.06),
          plat.thickness,
          22
        );
        extraGeos.push(topGeo);
        const topMesh = new THREE.Mesh(topGeo, platMat);
        topMesh.position.set(plat.x, plat.topY - plat.thickness * 0.5, plat.z);
        topMesh.receiveShadow = true;
        topMesh.castShadow = !isSoftwareGl;
        group.add(topMesh);

        if (plat.rimColor) {
          const rimGeo = new THREE.TorusGeometry(r * 0.96, 0.14, 8, 28);
          const rimMat = new THREE.MeshStandardMaterial({
            color: plat.rimColor,
            emissive: plat.rimColor,
            emissiveIntensity: 0.85,
            roughness: 0.3,
          });
          extraGeos.push(rimGeo);
          extraMats.push(rimMat);
          const rimMesh = new THREE.Mesh(rimGeo, rimMat);
          rimMesh.rotation.x = Math.PI / 2;
          rimMesh.position.set(plat.x, plat.topY + 0.03, plat.z);
          group.add(rimMesh);
        }

        if (plat.isFloatingIsland) {
          const spireH = Math.max(4.5, r * 1.15);
          const spireGeo = new THREE.ConeGeometry(r * 0.78, spireH, 10);
          extraGeos.push(spireGeo);
          const spireMesh = new THREE.Mesh(spireGeo, floatingSpireMat);
          spireMesh.rotation.x = Math.PI;
          spireMesh.position.set(plat.x, plat.topY - plat.thickness - spireH * 0.45, plat.z);
          group.add(spireMesh);
        } else if (plat.topY > 0.6 && plat.topY <= 3.5) {
          // Add climbable stone ramp facing arena center on low/mid ground plateaus
          const dir: RampSpec['dir'] =
            plat.x < -4 ? '-x' : plat.x > 4 ? '+x' : plat.z > 0 ? '-z' : '+z';
          const rampLen = 4.6;
          const rampW = 3.2;
          const rx =
            dir === '-x' ? plat.x + r + rampLen * 0.45 : dir === '+x' ? plat.x - r - rampLen * 0.45 : plat.x;
          const rz =
            dir === '-z' ? plat.z + r + rampLen * 0.45 : dir === '+z' ? plat.z - r - rampLen * 0.45 : plat.z;
          ramps.push({
            x: rx,
            z: rz,
            width: dir === '-z' || dir === '+z' ? rampW : rampLen,
            length: dir === '-z' || dir === '+z' ? rampLen : rampW,
            baseY: 0,
            topY: plat.topY,
            dir,
          });
          const slopeLen = Math.hypot(rampLen, plat.topY);
          const rampGeo = new THREE.BoxGeometry(
            dir === '-z' || dir === '+z' ? rampW : slopeLen,
            0.35,
            dir === '-z' || dir === '+z' ? slopeLen : rampW
          );
          extraGeos.push(rampGeo);
          const rampMesh = new THREE.Mesh(rampGeo, floatingSpireMat);
          rampMesh.position.set(rx, plat.topY * 0.5 - 0.1, rz);
          const tilt = Math.atan2(plat.topY, rampLen);
          if (dir === '-z') rampMesh.rotation.x = tilt;
          else if (dir === '+z') rampMesh.rotation.x = -tilt;
          else if (dir === '-x') rampMesh.rotation.z = -tilt;
          else rampMesh.rotation.z = tilt;
          rampMesh.receiveShadow = true;
          group.add(rampMesh);
        }
      } else {
        const w = plat.width ?? 6;
        const d = plat.depth ?? 6;
        const boxGeo = new THREE.BoxGeometry(w, plat.thickness, d);
        extraGeos.push(boxGeo);
        const boxMesh = new THREE.Mesh(boxGeo, platMat);
        boxMesh.position.set(plat.x, plat.topY - plat.thickness * 0.5, plat.z);
        boxMesh.receiveShadow = true;
        boxMesh.castShadow = !isSoftwareGl;
        group.add(boxMesh);
      }
    }
  }

  // 3) Biome Environment Props & Rich Instanced Cover Pillars / Landmarks
  const propRigs = isComplexLabyrinth
    ? []
    : planet.props.map((p) => {
        const rig = buildAlienEnvironmentProp(planet.biome, p.kind, p.scale);
        rig.root.position.set(p.x, p.y ?? 0, p.z);
        rig.root.rotation.y = p.rotY;
        group.add(rig.root);
        return rig;
      });

  const walls: WallRuntime[] = [];

  // Instanced Biome Landmarks + Tactical Cover Pillars on non-sky, non-labyrinth, non-fortress arenas
  if (!planet.isSkyWorld && !isComplexLabyrinth && planet.questType !== 'base_assault') {
    const scaleSpan = Math.max(1, effectiveArenaRadius / 68);
    const coverSpots: Array<{ x: number; z: number; h: number; r: number }> = [
      { x: -16 * scaleSpan, z: 12 * scaleSpan, h: 5.4, r: 2.1 },
      { x: 16 * scaleSpan, z: 12 * scaleSpan, h: 5.4, r: 2.1 },
      { x: -21 * scaleSpan, z: -8 * scaleSpan, h: 6.2, r: 2.3 },
      { x: 21 * scaleSpan, z: -8 * scaleSpan, h: 6.2, r: 2.3 },
      { x: -13 * scaleSpan, z: -24 * scaleSpan, h: 5.8, r: 2.1 },
      { x: 13 * scaleSpan, z: -24 * scaleSpan, h: 5.8, r: 2.1 },
    ];
    const pillarGeo = new THREE.CylinderGeometry(1.0, 1.24, 1.0, 7);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: planet.rockHex,
      roughness: 0.78,
      metalness: 0.16,
    });
    const capGeo = new THREE.OctahedronGeometry(0.75, 0);
    const capMat = new THREE.MeshStandardMaterial({
      color: planet.accentHex,
      emissive: planet.accentHex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    extraGeos.push(pillarGeo, capGeo);
    extraMats.push(pillarMat, capMat);

    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, coverSpots.length);
    const capInst = new THREE.InstancedMesh(capGeo, capMat, coverSpots.length);
    pillarInst.castShadow = !isSoftwareGl;
    pillarInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    coverSpots.forEach((c, i) => {
      dummy.position.set(c.x, c.h * 0.5, c.z);
      dummy.scale.set(c.r, c.h, c.r);
      dummy.rotation.set(0, i * 0.85, 0);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(c.x, c.h + 0.55, c.z);
      dummy.scale.set(c.r * 0.55, 1.15, c.r * 0.55);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      walls.push({
        id: `cover_pillar_${i}`,
        x: c.x,
        z: c.z,
        baseY: 0,
        halfW: c.r * 0.95,
        halfD: c.r * 0.95,
        height: c.h,
        destructible: false,
        isGate: false,
        hp: 99999,
        maxHp: 99999,
        destroyed: false,
        mesh: null,
      });
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    group.add(pillarInst, capInst);

    // Biome-distinct ground accents (lava fissures, ice crystal ridges, arcane glowing crystal shards)
    const accentCount = 12;
    const shardGeo =
      planet.biome === 'volcanic' || planet.biome === 'toxic'
        ? new THREE.BoxGeometry(5.5, 0.14, 1.15)
        : new THREE.ConeGeometry(0.9, 4.4, 5);
    const shardMat = new THREE.MeshStandardMaterial({
      color: planet.biome === 'volcanic' ? '#f97316' : planet.accentHex,
      emissive: planet.biome === 'volcanic' ? '#ea580c' : planet.accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    extraGeos.push(shardGeo);
    extraMats.push(shardMat);
    const accentInst = new THREE.InstancedMesh(shardGeo, shardMat, accentCount);
    for (let i = 0; i < accentCount; i++) {
      const a = (i / accentCount) * Math.PI * 2 + 0.28;
      const dist = 30 + (i % 3) * 8;
      const ax = Math.cos(a) * dist;
      const az = Math.sin(a) * dist;
      if (planet.biome === 'volcanic' || planet.biome === 'toxic') {
        dummy.position.set(ax, 0.06, az);
        dummy.rotation.set(0, a + 0.6, 0);
        dummy.scale.set(1 + (i % 2) * 0.35, 1, 1);
      } else {
        const sc = 0.8 + (i % 3) * 0.45;
        dummy.position.set(ax, 2.0 * sc, az);
        dummy.rotation.set((i % 2 ? 1 : -1) * 0.14, a, 0.08);
        dummy.scale.set(sc, sc, sc);
      }
      dummy.updateMatrix();
      accentInst.setMatrixAt(i, dummy.matrix);
    }
    accentInst.instanceMatrix.needsUpdate = true;
    group.add(accentInst);
  }

  // 4) Landing Dropship
  const dropshipRig: DropshipRig = buildDropshipRig(playerPrimaryColor, planet.accentHex);
  const shipY = effectiveDropshipPos.y;
  dropshipRig.root.position.set(effectiveDropshipPos.x, shipY, effectiveDropshipPos.z);
  group.add(dropshipRig.root);

  // 5) Walls — Either Instanced 15x15 Tall-Wall Labyrinth (26m) OR Planet Walls
  const wallMat = new THREE.MeshStandardMaterial({
    color: planet.questType === 'base_assault' ? '#334155' : planet.rockHex,
    roughness: 0.74,
    metalness: planet.questType === 'base_assault' ? 0.45 : 0.16,
  });
  const gateMat = new THREE.MeshStandardMaterial({
    color: '#b45309',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.55,
  });
  extraMats.push(wallMat, gateMat);

  let energyDomeMat: THREE.MeshBasicMaterial | null = null;

  if (labyrinthLayout) {
    const N = labyrinthLayout.walls.length;
    const cs = labyrinthLayout.cellSize;
    const wh = labyrinthLayout.wallHeight;
    const blockGeo = new THREE.BoxGeometry(cs, wh, cs);
    const pillarGeo = new THREE.BoxGeometry(cs * 0.34, wh + 1.4, cs * 0.34);
    const trimGeo = new THREE.BoxGeometry(cs * 1.02, 0.75, cs * 1.02);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: planet.accentHex,
      emissive: planet.accentHex,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    extraGeos.push(blockGeo, pillarGeo, trimGeo);
    extraMats.push(pillarMat, trimMat);

    const wallInst = new THREE.InstancedMesh(blockGeo, wallMat, N);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, N);
    const trimInst = new THREE.InstancedMesh(trimGeo, trimMat, N);
    wallInst.receiveShadow = true;
    const dummy = new THREE.Object3D();

    labyrinthLayout.walls.forEach((w, i) => {
      dummy.position.set(w.x, wh * 0.5, w.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, (wh + 1.4) * 0.5, w.z);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, wh + 0.38, w.z);
      dummy.updateMatrix();
      trimInst.setMatrixAt(i, dummy.matrix);

      walls.push({
        id: `lab_w_${w.col}_${w.row}`,
        x: w.x,
        z: w.z,
        baseY: 0,
        halfW: cs * 0.5,
        halfD: cs * 0.5,
        height: wh + 2.0,
        destructible: false,
        isGate: false,
        hp: 999999,
        maxHp: 999999,
        destroyed: false,
        mesh: null,
      });
    });
    wallInst.instanceMatrix.needsUpdate = true;
    pillarInst.instanceMatrix.needsUpdate = true;
    trimInst.instanceMatrix.needsUpdate = true;
    group.add(wallInst, pillarInst, trimInst);

    // Translucent overhead Energy Forcefield Dome at y = 20m (anti-flyover visual)
    const domeGeo = new THREE.PlaneGeometry(
      labyrinthLayout.gridSize * cs + 4,
      labyrinthLayout.gridSize * cs + 4
    );
    energyDomeMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraGeos.push(domeGeo);
    extraMats.push(energyDomeMat);
    const domeMesh = new THREE.Mesh(domeGeo, energyDomeMat);
    domeMesh.rotation.x = Math.PI / 2;
    domeMesh.position.set(0, LABYRINTH_FLY_CEILING_Y + 0.5, 0);
    group.add(domeMesh);
  } else {
    for (const w of planet.walls) {
      const geo = new THREE.BoxGeometry(w.width, w.height, w.depth);
      extraGeos.push(geo);
      const mat = w.isGate ? gateMat.clone() : w.destructible ? wallMat.clone() : wallMat;
      if (w.destructible) extraMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      const baseY = w.baseY ?? 0;
      mesh.position.set(w.x, baseY + w.height * 0.5, w.z);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      group.add(mesh);
      const scaledHp = Math.round((w.maxHp ?? 300) * diffMult);
      walls.push({
        id: w.id,
        x: w.x,
        z: w.z,
        baseY,
        halfW: w.width * 0.5,
        halfD: w.depth * 0.5,
        height: w.height,
        destructible: Boolean(w.destructible),
        isGate: Boolean(w.isGate),
        hp: scaledHp,
        maxHp: scaledHp,
        destroyed: false,
        mesh,
      });
    }
  }

  // 6) Relic Vault
  let relicRig: RelicChestRig | null = null;
  if (effectiveRelicPos) {
    relicRig = buildRelicChestRig(planet.accentHex);
    relicRig.root.position.set(effectiveRelicPos.x, effectiveRelicPos.y, effectiveRelicPos.z);
    group.add(relicRig.root);
  }

  // 7) Energy Keys
  const keySpecs = labyrinthLayout
    ? labyrinthLayout.keys.map((k) => ({ ...k, y: 0 }))
    : planet.keys.map((k) => ({ ...k, y: k.y ?? 0 }));
  const keyStates = keySpecs.map((k) => {
    const rig: EnergyKeyRig = buildEnergyKeyRig(k.hidden);
    rig.root.position.set(k.x, k.y, k.z);
    group.add(rig.root);
    return { ...k, activated: false, rig };
  });

  // 8) Cyclic Traps (4 distinct types in Labyrinth, or pulse pads on other planets)
  const sharedSpikePlateGeo = new THREE.BoxGeometry(5.6, 0.14, 5.6);
  const sharedSpikeConeGeo = new THREE.ConeGeometry(0.28, 2.0, 6);
  const sharedJetBeamGeo = new THREE.CylinderGeometry(0.65, 0.95, 6.4, 10);
  const sharedLaserBarGeo = new THREE.CylinderGeometry(0.16, 0.16, 6.6, 8);
  const sharedMineRingGeo = new THREE.CylinderGeometry(2.1, 2.3, 0.16, 18);
  const sharedPulseGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.14, 20);
  const sharedSpikeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.78,
    roughness: 0.25,
  });
  extraGeos.push(
    sharedSpikePlateGeo,
    sharedSpikeConeGeo,
    sharedJetBeamGeo,
    sharedLaserBarGeo,
    sharedMineRingGeo,
    sharedPulseGeo
  );
  extraMats.push(sharedSpikeMat);

  const traps: CyclicTrapRuntime[] = [];

  if (labyrinthLayout) {
    for (const t of labyrinthLayout.traps) {
      const tg = new THREE.Group();
      tg.position.set(t.x, 0, t.z);
      if (t.kind === 'floor_spikes') {
        const plateMat = new THREE.MeshStandardMaterial({
          color: '#334155',
          emissive: '#ef4444',
          emissiveIntensity: 0.15,
          roughness: 0.55,
          metalness: 0.65,
        });
        extraMats.push(plateMat);
        const plate = new THREE.Mesh(sharedSpikePlateGeo, plateMat);
        plate.position.y = 0.08;
        tg.add(plate);

        const spikesGroup = new THREE.Group();
        const offsets = [
          [0, 0],
          [-1.5, -1.5],
          [1.5, -1.5],
          [-1.5, 1.5],
          [1.5, 1.5],
        ];
        for (const [ox, oz] of offsets) {
          const spike = new THREE.Mesh(sharedSpikeConeGeo, sharedSpikeMat);
          spike.position.set(ox, 0.95, oz);
          spikesGroup.add(spike);
        }
        spikesGroup.position.y = -1.9;
        tg.add(spikesGroup);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'floor_spikes',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 2.8,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: plate,
          primaryMat: plateMat,
          secondaryMesh: spikesGroup,
        });
      } else if (t.kind === 'wall_jet') {
        const jetMat = new THREE.MeshStandardMaterial({
          color: planet.biome === 'toxic' ? '#84cc16' : '#f97316',
          emissive: planet.biome === 'toxic' ? '#65a30d' : '#ea580c',
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.2,
        });
        extraMats.push(jetMat);
        const beam = new THREE.Mesh(sharedJetBeamGeo, jetMat);
        beam.position.y = 1.4;
        if (t.axis === 'x') {
          beam.rotation.z = Math.PI / 2;
        } else {
          beam.rotation.x = Math.PI / 2;
        }
        tg.add(beam);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'wall_jet',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 2.9,
          cycleSec: 3.5,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: beam,
          primaryMat: jetMat,
        });
      } else if (t.kind === 'sliding_laser') {
        const laserMat = new THREE.MeshStandardMaterial({
          color: '#f43f5e',
          emissive: '#fb7185',
          emissiveIntensity: 1.9,
          roughness: 0.15,
        });
        extraMats.push(laserMat);
        const bar = new THREE.Mesh(sharedLaserBarGeo, laserMat);
        bar.position.y = 1.15;
        if (t.axis === 'x') {
          bar.rotation.z = Math.PI / 2;
        } else {
          bar.rotation.x = Math.PI / 2;
        }
        tg.add(bar);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'sliding_laser',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 3.0,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: true,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: bar,
          primaryMat: laserMat,
        });
      } else {
        // stun_mine
        const mineMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#facc15',
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.72,
        });
        extraMats.push(mineMat);
        const pad = new THREE.Mesh(sharedMineRingGeo, mineMat);
        pad.position.y = 0.09;
        tg.add(pad);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'stun_mine',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 4.0,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: pad,
          primaryMat: mineMat,
        });
      }
    }
  } else {
    for (const t of planet.traps) {
      const tg = new THREE.Group();
      const ty = t.y ?? 0;
      tg.position.set(t.x, ty, t.z);
      const padMat = new THREE.MeshStandardMaterial({
        color: planet.hazardHex,
        emissive: planet.hazardHex,
        emissiveIntensity: 1.2,
        transparent: true,
        opacity: 0.55,
      });
      extraMats.push(padMat);
      const pad = new THREE.Mesh(sharedPulseGeo, padMat);
      pad.scale.set(t.radius, 1, t.radius);
      pad.position.y = 0.08;
      tg.add(pad);
      group.add(tg);
      traps.push({
        id: t.id,
        kind: 'pulse_pad',
        x: t.x,
        y: ty,
        z: t.z,
        axis: 'x',
        radius: t.radius,
        cycleSec: t.cycleSec,
        phaseOffset: t.phaseOffset,
        active: false,
        hitCd: 0,
        armedTimer: 0,
        rearmCd: 0,
        group: tg,
        primaryMesh: pad,
        primaryMat: padMat,
      });
    }
  }

  // 9) Puzzle Plates
  const plates = planet.puzzlePlates.map((p) => {
    const rig: PuzzlePlateRig = buildPuzzlePlateRig(p.elevation, p.radius);
    rig.root.position.set(p.x, 0, p.z);
    group.add(rig.root);
    return { ...p, activated: false, rig };
  });

  // 10) Defense Turrets & Conquest Flag
  const turrets = planet.turrets.map((t) => {
    const rig: TurretRig = buildEnemyTurretRig('#ef4444');
    rig.root.position.set(t.x, t.y ?? 0, t.z);
    group.add(rig.root);
    const maxHp = Math.round(t.hp * diffMult);
    return {
      ...t,
      y: t.y ?? 0,
      hp: maxHp,
      maxHp,
      destroyed: false,
      fireCd: 1.2 + rng() * 1.1,
      rig,
    };
  });

  let flagRig: BaseFlagRig | null = null;
  if (planet.flagPos) {
    flagRig = buildBaseFlagRig('#ef4444');
    flagRig.root.position.set(planet.flagPos.x, planet.flagPos.y ?? 0, planet.flagPos.z);
    group.add(flagRig.root);
  }

  // 10b) Base Assault Shield Generators + Citadel Barrier Dome
  interface ShieldGeneratorRuntime {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    hp: number;
    maxHp: number;
    destroyed: boolean;
    root: THREE.Group;
    crystalMesh: THREE.Mesh;
    ringMesh: THREE.Mesh;
    beamMesh: THREE.Mesh | null;
  }
  const shieldGenerators: ShieldGeneratorRuntime[] = [];
  let citadelBarrierMesh: THREE.Mesh | null = null;

  if (planet.shieldGenerators && planet.shieldGenerators.length > 0) {
    const genPedGeo = new THREE.CylinderGeometry(1.75, 2.25, 1.4, 8);
    const genCoreGeo = new THREE.OctahedronGeometry(1.18, 0);
    const genRingGeo = new THREE.TorusGeometry(2.15, 0.14, 8, 24);
    const genPedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.65,
      roughness: 0.35,
    });
    const genCoreMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    });
    const genRingMat = new THREE.MeshStandardMaterial({
      color: '#a3e635',
      emissive: '#65a30d',
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const genBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.42,
    });
    extraGeos.push(genPedGeo, genCoreGeo, genRingGeo);
    extraMats.push(genPedMat, genCoreMat, genRingMat, genBeamMat);

    for (const gs of planet.shieldGenerators) {
      const root = new THREE.Group();
      const gy = gs.y ?? 0;
      root.position.set(gs.x, gy, gs.z);

      const ped = new THREE.Mesh(genPedGeo, genPedMat);
      ped.position.y = 0.7;
      ped.castShadow = !isSoftwareGl;
      ped.receiveShadow = true;
      root.add(ped);

      const crystalMesh = new THREE.Mesh(genCoreGeo, genCoreMat);
      crystalMesh.position.y = 2.7;
      root.add(crystalMesh);

      const ringMesh = new THREE.Mesh(genRingGeo, genRingMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 2.7;
      root.add(ringMesh);

      let beamMesh: THREE.Mesh | null = null;
      if (planet.flagPos) {
        const fx = planet.flagPos.x;
        const fy = (planet.flagPos.y ?? 0) + 4.5;
        const fz = planet.flagPos.z;
        const dx = fx - gs.x;
        const dy = fy - (gy + 2.7);
        const dz = fz - gs.z;
        const len = Math.hypot(dx, dy, dz);
        const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, len, 6);
        extraGeos.push(beamGeo);
        beamMesh = new THREE.Mesh(beamGeo, genBeamMat);
        beamMesh.position.set((gs.x + fx) * 0.5, (gy + 2.7 + fy) * 0.5, (gs.z + fz) * 0.5);
        beamMesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dx, dy, dz).normalize()
        );
        group.add(beamMesh);
      }

      group.add(root);
      const scaledHp = Math.round(gs.hp * (1 + (diff - 1) * 0.25));
      shieldGenerators.push({
        id: gs.id,
        name: gs.name,
        x: gs.x,
        y: gy,
        z: gs.z,
        hp: scaledHp,
        maxHp: scaledHp,
        destroyed: false,
        root,
        crystalMesh,
        ringMesh,
        beamMesh,
      });
    }

    if (planet.flagPos) {
      const domeGeo = new THREE.SphereGeometry(9.5, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const domeMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      extraGeos.push(domeGeo);
      extraMats.push(domeMat);
      citadelBarrierMesh = new THREE.Mesh(domeGeo, domeMat);
      citadelBarrierMesh.position.set(planet.flagPos.x, planet.flagPos.y ?? 0, planet.flagPos.z);
      group.add(citadelBarrierMesh);
    }
  }

  // 10c) Sky Islands Thermal Updraft Wind Columns
  interface UpdraftRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    radius: number;
    height: number;
    liftVelocity: number;
    rings: THREE.Mesh[];
  }
  const updrafts: UpdraftRuntime[] = [];
  if (planet.updrafts && planet.updrafts.length > 0) {
    const updraftRingGeo = new THREE.TorusGeometry(1.0, 0.09, 8, 24);
    const updraftColGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 14, 1, true);
    const updraftRingMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.68,
    });
    const updraftColMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraGeos.push(updraftRingGeo, updraftColGeo);
    extraMats.push(updraftRingMat, updraftColMat);

    for (const u of planet.updrafts) {
      const colMesh = new THREE.Mesh(updraftColGeo, updraftColMat);
      colMesh.position.set(u.x, u.y + u.height * 0.5, u.z);
      colMesh.scale.set(u.radius * 0.85, u.height, u.radius * 0.85);
      group.add(colMesh);

      const rings: THREE.Mesh[] = [];
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const rm = new THREE.Mesh(updraftRingGeo, updraftRingMat);
        rm.rotation.x = Math.PI / 2;
        rm.position.set(u.x, u.y + (rIdx / 3) * u.height, u.z);
        rm.scale.setScalar(u.radius * 0.9);
        group.add(rm);
        rings.push(rm);
      }
      updrafts.push({ ...u, rings });
    }
  }

  // 11) Enhanced Multi-Phase Adventure Super-Boss (HP x5, 4 Archetypes, Fair Telegraphs, Stuns, Acid Puddles)
  let advBoss: AdventureBossRuntime | null = null;
  let bossRig: BossRig | null = null;
  let bossShieldDome: THREE.Mesh | null = null;

  // Shared pooled geometries/materials for Boss Telegraphs, Expanding Rings & Acid Puddles (0 per-frame GC!)
  const sharedTelegraphDiscGeo = new THREE.CircleGeometry(1, 28);
  const sharedTelegraphRingGeo = new THREE.RingGeometry(0.84, 1.0, 28);
  const sharedPuddleGeo = new THREE.CircleGeometry(1, 22);
  const splashTelegraphMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stunTelegraphMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stunOutlineMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const splashOutlineMat = new THREE.MeshBasicMaterial({
    color: '#fca5a5',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const acidPuddleMat = new THREE.MeshBasicMaterial({
    color: '#84cc16',
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  extraGeos.push(sharedTelegraphDiscGeo, sharedTelegraphRingGeo, sharedPuddleGeo);
  extraMats.push(
    splashTelegraphMat,
    stunTelegraphMat,
    stunOutlineMat,
    splashOutlineMat,
    acidPuddleMat
  );

  // Pool of 12 telegraph circles + 4 shockwave rings + 8 acid puddles
  const telegraphPool: Array<{ disc: THREE.Mesh; ring: THREE.Mesh }> = [];
  for (let i = 0; i < 12; i++) {
    const disc = new THREE.Mesh(sharedTelegraphDiscGeo, splashTelegraphMat);
    disc.rotation.x = -Math.PI / 2;
    disc.visible = false;
    const ring = new THREE.Mesh(sharedTelegraphRingGeo, splashOutlineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    group.add(disc, ring);
    telegraphPool.push({ disc, ring });
  }
  const shockwavePool: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const swMesh = new THREE.Mesh(sharedTelegraphRingGeo, splashOutlineMat);
    swMesh.rotation.x = -Math.PI / 2;
    swMesh.visible = false;
    group.add(swMesh);
    shockwavePool.push(swMesh);
  }
  const puddlePool: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const pMesh = new THREE.Mesh(sharedPuddleGeo, acidPuddleMat);
    pMesh.rotation.x = -Math.PI / 2;
    pMesh.visible = false;
    group.add(pMesh);
    puddlePool.push(pMesh);
  }

  if (planet.boss) {
    const bs = planet.boss;
    advBoss = createAdventureBossRuntime({
      id: bs.templateId,
      name: `${bs.name} · ${planet.defaultPlanetName}`,
      biome: planet.biome,
      seed: mission.seed || 1337,
      difficulty: diff,
      heroLevel,
      baseHp: bs.baseMaxHp,
      x: bs.homeX,
      y: 0,
      z: bs.homeZ,
      scale: Math.min(3.8, bs.baseScale + (diff - 1) * 0.08),
    });
    const archMeta = ADVENTURE_BOSS_ARCHETYPES[advBoss.archetype];
    const visualBossDef: BossDefinition = {
      id: bs.templateId,
      name: advBoss.name,
      title: archMeta.roleBadgeRu,
      biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
      homeX: bs.homeX,
      homeZ: bs.homeZ,
      scale: advBoss.scale,
      maxHp: advBoss.maxHp,
      armor: Math.round(bs.baseArmor + diff * 2),
      moveSpeed: archMeta.baseSpeed,
      aggroRadius: 48,
      leashRadius: 64,
      meleeDamage: archMeta.baseMeleeDamage,
      boulderDamage: 32,
      chargeDamage: 36,
      boulderRadius: 4.8,
      chargeLength: 22,
      chargeWidth: 4.4,
      chargeSpeed: 16,
      dnaReward: 200,
      xpReward: 300,
      primaryColor: archMeta.primaryColor,
      secondaryColor: archMeta.secondaryColor,
      accentColor: archMeta.accentColor,
      poiName: planet.title,
      dropPartId: 'special_shell_armor',
      dropPartLabel: planet.relicName,
    };
    bossRig = buildBossRig(visualBossDef);
    bossRig.root.position.set(advBoss.x, 0, advBoss.z);
    group.add(bossRig.root);

    // Artillery Leviathan Phase 2 Energy Shield Dome visual
    const shieldGeo = new THREE.SphereGeometry(advBoss.scale * 1.45, 20, 14);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
    });
    extraGeos.push(shieldGeo);
    extraMats.push(shieldMat);
    bossShieldDome = new THREE.Mesh(shieldGeo, shieldMat);
    bossShieldDome.position.set(advBoss.x, advBoss.scale * 1.1, advBoss.z);
    bossShieldDome.visible = false;
    group.add(bossShieldDome);
  }

  // 12) Enemy Units (Labyrinth 15 enemies, Planet enemies with 5x Commander HP, or Safari Wave enemies)
  const enemies: EnemyRuntime[] = [];
  // Shared reusable low-poly 3D hexagonal combat shield geometries & materials (zero per-enemy GPU bloat)
  const sharedShieldRimGeo = new THREE.CylinderGeometry(0.56, 0.5, 0.11, 6);
  sharedShieldRimGeo.rotateX(Math.PI / 2);
  const sharedShieldPlateGeo = new THREE.CylinderGeometry(0.45, 0.42, 0.13, 6);
  sharedShieldPlateGeo.rotateX(Math.PI / 2);
  const sharedShieldDomeGeo = new THREE.SphereGeometry(0.36, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.48);
  sharedShieldDomeGeo.rotateX(Math.PI / 2);
  const sharedShieldTrimGeo = new THREE.TorusGeometry(0.47, 0.028, 6, 6);
  const sharedShieldBossGeo = new THREE.OctahedronGeometry(0.11, 0);
  const sharedShieldGripGeo = new THREE.BoxGeometry(0.16, 0.22, 0.28);

  const sharedShieldRimMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.78,
    roughness: 0.28,
  });
  const sharedShieldPlateMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.62,
    roughness: 0.34,
  });
  const sharedShieldTrimMat = new THREE.MeshStandardMaterial({
    color: planet.accentHex,
    emissive: planet.accentHex,
    emissiveIntensity: 0.52,
    metalness: 0.35,
    roughness: 0.3,
  });
  const sharedShieldBossMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    metalness: 0.82,
    roughness: 0.24,
  });
  const sharedShieldGripMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.45,
    roughness: 0.6,
  });
  extraGeos.push(
    sharedShieldRimGeo,
    sharedShieldPlateGeo,
    sharedShieldDomeGeo,
    sharedShieldTrimGeo,
    sharedShieldBossGeo,
    sharedShieldGripGeo
  );
  extraMats.push(
    sharedShieldRimMat,
    sharedShieldPlateMat,
    sharedShieldTrimMat,
    sharedShieldBossMat,
    sharedShieldGripMat
  );

  const buildEnemyShieldRig = (isLarge: boolean): THREE.Group => {
    const shieldGroup = new THREE.Group();
    const rim = new THREE.Mesh(sharedShieldRimGeo, sharedShieldRimMat);
    rim.castShadow = true;
    const plate = new THREE.Mesh(sharedShieldPlateGeo, sharedShieldPlateMat);
    plate.position.z = 0.02;
    const dome = new THREE.Mesh(sharedShieldDomeGeo, sharedShieldPlateMat);
    dome.scale.set(1, 1, 0.38);
    dome.position.z = 0.04;
    const trim = new THREE.Mesh(sharedShieldTrimGeo, sharedShieldTrimMat);
    trim.position.z = 0.068;
    const boss = new THREE.Mesh(sharedShieldBossGeo, sharedShieldBossMat);
    boss.scale.set(1, 1, 0.55);
    boss.position.z = 0.165;
    const grip = new THREE.Mesh(sharedShieldGripGeo, sharedShieldGripMat);
    grip.position.set(-0.08, -0.02, -0.15);
    shieldGroup.add(rim, plate, dome, trim, boss, grip);
    // Anchor naturally on the left forearm/flank at a battle-ready guard angle
    shieldGroup.position.set(isLarge ? 0.66 : 0.6, isLarge ? 0.94 : 0.86, isLarge ? 0.86 : 0.8);
    shieldGroup.rotation.set(0.08, 0.34, -0.08);
    if (isLarge) shieldGroup.scale.setScalar(1.12);
    return shieldGroup;
  };

  const spawnEnemyRuntime = (spec: {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    hp: number;
    damage: number;
    speed: number;
    scale: number;
    isCommander?: boolean;
    isRanged?: boolean;
    isFlying?: boolean;
    hasShield?: boolean;
    isEliteAlpha?: boolean;
    isVaultMiniBoss?: boolean;
    isSafariWaveUnit?: boolean;
    eliteSkill?: 'splash_leap' | 'stun_charge';
  }): EnemyRuntime => {
    const archetype =
      spec.isCommander || spec.isVaultMiniBoss || spec.isEliteAlpha
        ? 'colossus_predator'
        : spec.isFlying
          ? 'sky_hunter'
          : spec.isRanged
            ? 'spitter'
            : 'predator';
    const built = buildWildCreatureMesh(archetype, {
      primary: spec.isVaultMiniBoss
        ? '#dc2626'
        : spec.isEliteAlpha
          ? '#f59e0b'
          : spec.isCommander
            ? '#ef4444'
            : spec.isRanged
              ? planet.accentHex
              : planet.rockHex,
      secondary: spec.isEliteAlpha || spec.isVaultMiniBoss ? '#fef08a' : planet.hazardHex,
    });
    built.root.scale.setScalar(spec.scale);
    built.root.position.set(spec.x, spec.y, spec.z);

    // Attach 3D beveled hexagonal composite shield to left forearm on shielded enemies
    if (spec.hasShield) {
      const isLarge = Boolean(spec.isCommander || spec.isVaultMiniBoss || spec.isEliteAlpha);
      built.root.add(buildEnemyShieldRig(isLarge));
    }

    group.add(built.root);
    const runtime: EnemyRuntime = {
      id: spec.id,
      name: spec.name,
      isCommander: Boolean(spec.isCommander),
      isRanged: Boolean(spec.isRanged),
      isFlying: Boolean(spec.isFlying),
      hasShield: Boolean(spec.hasShield),
      isEliteAlpha: Boolean(spec.isEliteAlpha),
      isVaultMiniBoss: Boolean(spec.isVaultMiniBoss),
      isSafariWaveUnit: Boolean(spec.isSafariWaveUnit),
      eliteSkill: spec.eliteSkill,
      eliteSkillCd: 4.5,
      x: spec.x,
      y: spec.y,
      baseY: spec.y,
      z: spec.z,
      yaw: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      damage: spec.damage,
      speed: spec.speed,
      attackCd: 1.0 + rng() * 0.9,
      alive: true,
      hitFlash: 0,
      scale: spec.scale,
      mesh: built.root,
      dispose: () => {
        group.remove(built.root);
        disposeObject3D(built.root);
      },
    };
    enemies.push(runtime);
    return runtime;
  };

  if (labyrinthLayout) {
    for (const le of labyrinthLayout.enemies) {
      spawnEnemyRuntime({
        id: le.id,
        name: le.name,
        x: le.x,
        y: 0,
        z: le.z,
        hp: le.hp,
        damage: le.damage,
        speed: le.isVaultMiniBoss ? 5.1 : le.isRanged ? 4.8 : 5.6,
        scale: le.scale,
        isCommander: le.isVaultMiniBoss,
        isRanged: le.isRanged,
        hasShield: le.hasShield,
        isVaultMiniBoss: le.isVaultMiniBoss,
        eliteSkill: le.isVaultMiniBoss ? 'splash_leap' : undefined,
      });
    }
  } else {
    for (const e of planet.enemies) {
      const isCmd = Boolean(e.isCommander);
      const isElite = Boolean(e.isElite);
      const hpScaled = isCmd
        ? Math.round(
            e.hp *
              (1 + (diff - 1) * 0.34) *
              (1 + Math.min(0.08, Math.max(0, heroLevel - 1) * 0.005))
          )
        : Math.round(e.hp * diffMult);
      spawnEnemyRuntime({
        id: e.id,
        name: e.name,
        x: e.x,
        y: e.y ?? 0,
        z: e.z,
        hp: hpScaled,
        damage: Math.round(e.damage * (0.85 + (diff - 1) * 0.14)),
        speed: e.isFlying ? 6.4 : isCmd ? 5.3 : isElite ? 5.9 : 5.8,
        scale: isCmd ? Math.max(1.95, e.scale) : e.scale,
        isCommander: isCmd,
        isRanged: Boolean(e.isRanged),
        isFlying: Boolean(e.isFlying),
        hasShield: Boolean(e.hasShield || isCmd),
        isEliteAlpha: isElite,
        eliteSkill: isCmd
          ? 'stun_charge'
          : isElite
            ? e.hasShield
              ? 'stun_charge'
              : 'splash_leap'
            : undefined,
      });
    }
  }

  // Local telegraphs used by Vault Mini-Boss, Base Commander & Safari Elite Alphas
  const eliteTelegraphs: LocalEliteTelegraph[] = [];
  const spawnEliteTelegraph = (
    x: number,
    y: number,
    z: number,
    radius: number,
    kind: 'splash' | 'stun',
    damage: number,
    stunSec: number
  ) => {
    const m = new THREE.Mesh(
      sharedTelegraphDiscGeo,
      kind === 'stun' ? stunTelegraphMat : splashTelegraphMat
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.14, z);
    m.scale.setScalar(0.2);
    group.add(m);
    eliteTelegraphs.push({
      x,
      y,
      z,
      radius,
      kind,
      duration: 1.1,
      elapsed: 0,
      damage,
      stunSec,
      mesh: m,
    });
  };

  // 13) Safari Rare Targets + Escalating Hostile Wave State
  const safariRingGeo = new THREE.RingGeometry(1.4, 1.85, 22);
  extraGeos.push(safariRingGeo);
  const safariList: SafariRuntime[] = planet.safariTargets.map((s) => {
    const built = buildWildCreatureMesh('grazer', {
      primary: planet.accentHex,
      secondary: '#fef08a',
    });
    built.root.scale.setScalar(1.3);
    built.root.position.set(s.x, 0, s.z);
    group.add(built.root);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    extraMats.push(ringMat);
    const ringMesh = new THREE.Mesh(safariRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(s.x, 0.16, s.z);
    group.add(ringMesh);
    const maxHp = Math.round(130 * diffMult);
    return {
      id: s.id,
      speciesName: s.speciesName,
      x: s.x,
      z: s.z,
      yaw: 0,
      hp: maxHp,
      maxHp,
      speed: 4.9,
      dazed: false,
      captured: false,
      wanderAngle: rng() * Math.PI * 2,
      wanderTimer: 2,
      mesh: built.root,
      ringMesh,
      dispose: () => {
        group.remove(built.root);
        group.remove(ringMesh);
        disposeObject3D(built.root);
      },
    };
  });

  const safariWaveState: SafariWaveState | null =
    planet.questType === 'safari_capture' ? createInitialSafariWaveState() : null;

  const triggerSafariWave = (playerPos: THREE.Vector3, reason: 'timer' | 'ambush') => {
    if (!safariWaveState) return;
    const prevAlive = enemies.filter((e) => e.alive && e.isSafariWaveUnit).length;
    if (safariWaveState.waveNumber > 0 && prevAlive === 0) {
      safariWaveState.wavesSurvived += 1;
    }
    safariWaveState.waveNumber += 1;
    safariWaveState.nextWaveTimerSec = SAFARI_WAVE_INTERVAL_SEC;
    const specs: SafariWaveEnemySpec[] = buildSafariWaveEnemies({
      waveNumber: safariWaveState.waveNumber,
      biome: planet.biome,
      difficulty: diff,
      heroLevel,
      playerX: playerPos.x,
      playerZ: playerPos.z,
      arenaRadius: effectiveArenaRadius,
      rng,
    });
    for (const sp of specs) {
      spawnEnemyRuntime({
        id: sp.id,
        name: sp.name,
        x: sp.x,
        y: 0,
        z: sp.z,
        hp: sp.hp,
        damage: sp.damage,
        speed: sp.speed,
        scale: sp.scale,
        isRanged: sp.isRanged,
        isEliteAlpha: sp.isEliteAlpha,
        isSafariWaveUnit: true,
        eliteSkill: sp.eliteSkill,
      });
      cb.spawnParticles(
        new THREE.Vector3(sp.x, 1.2, sp.z),
        sp.isEliteAlpha ? 18 : 8,
        sp.isEliteAlpha ? '#f59e0b' : '#ef4444',
        5.5,
        sp.isEliteAlpha ? 1.1 : 0.7
      );
    }
    const hasAlpha = specs.some((s) => s.isEliteAlpha);
    cb.showToast(
      reason === 'ambush'
        ? hasAlpha
          ? `ЗАСАДА! Волна #${safariWaveState.waveNumber} (${specs.length} врагов + Элитный Альфа)!`
          : `ЗАСАДА! Поимка привлекла волну #${safariWaveState.waveNumber} (${specs.length} хищников)!`
        : hasAlpha
          ? `Волна врагов #${safariWaveState.waveNumber}: идёт Элитный Альфа!`
          : `Волна врагов #${safariWaveState.waveNumber}: ${specs.length} хищников!`,
      3.4
    );
  };

  // Quest progression state
  let kills = 0;
  let relicUnlocked = false;
  let relicCollected = false;
  let planetConquered = false;
  let objectiveCompleted = false;
  let bossDefeatedFlag = false;
  const relics: string[] = [];
  const capturedCreatures: string[] = [];
  const collectedKeyIds = new Set<string>();

  let baseReinforcementsSpawned = false;

  const triggerBaseReinforcements = (reason: 'gate' | 'generator') => {
    if (planet.questType !== 'base_assault' || baseReinforcementsSpawned) return;
    baseReinforcementsSpawned = true;
    const dropSpots = [
      { x: -16, z: -12, ranged: false, shield: true, name: 'Десант-Щитоносец' },
      { x: 16, z: -12, ranged: false, shield: true, name: 'Десант-Щитоносец' },
      { x: -10, z: -20, ranged: true, shield: false, name: 'Плазма-Снайпер Резерва' },
      { x: 10, z: -20, ranged: true, shield: false, name: 'Плазма-Снайпер Резерва' },
      { x: 0, z: -6, ranged: false, shield: true, name: 'Штурмовой Капитан Резерва' },
    ];
    dropSpots.forEach((ds, idx) => {
      const gy = getGroundHeightAt(ds.x, ds.z, 0);
      spawnEnemyRuntime({
        id: `base_reinf_${idx + 1}`,
        name: ds.name,
        x: ds.x,
        y: gy,
        z: ds.z,
        hp: Math.round((idx === 4 ? 320 : ds.ranged ? 155 : 210) * diffMult),
        damage: Math.round((idx === 4 ? 22 : 18) * (0.85 + (diff - 1) * 0.14)),
        speed: 6.0,
        scale: idx === 4 ? 1.42 : 1.2,
        isRanged: ds.ranged,
        hasShield: ds.shield,
        isEliteAlpha: idx === 4,
        eliteSkill: idx === 4 ? 'splash_leap' : undefined,
      });
      cb.spawnParticles(new THREE.Vector3(ds.x, gy + 1.4, ds.z), 16, '#a3e635', 6.5, 0.95);
    });
    cb.showToast(
      reason === 'gate'
        ? 'ТРЕВОГА! Прорыв ворот вызвал десант подкрепления (5 бойцов)!'
        : 'ТРЕВОГА! Уничтожение генератора вызвало подкрепление гарнизона (5 бойцов)!',
      3.8
    );
  };

  const hasActiveShieldGenerators = () => shieldGenerators.some((g) => !g.destroyed);

  const checkBaseAssaultVictory = () => {
    if (planet.questType !== 'base_assault' || objectiveCompleted) return;
    const allGensDown = shieldGenerators.every((g) => g.destroyed);
    const allTurretsDown = turrets.every((t) => t.destroyed);
    const commander = enemies.find((e) => e.isCommander);
    const commanderDown = !commander || !commander.alive;
    if (allGensDown && allTurretsDown && commanderDown) {
      planetConquered = true;
      objectiveCompleted = true;
      bossDefeatedFlag = true;
      if (flagRig) {
        flagRig.setConqueredColor(playerPrimaryColor);
      }
      cb.showToast('Цитадель захвачена! Флаг вашего вида поднят — вернитесь к кораблю!', 4.4);
      soundEngine.play('dna');
    }
  };

  const getGroundHeightAt = (x: number, z: number, refY?: number): number => {
    if (isComplexLabyrinth) return 0;
    let bestY = getAdventurePlanetGroundHeightAt(planet, x, z, refY);
    for (const r of ramps) {
      const halfW = r.width * 0.5;
      const halfL = r.length * 0.5;
      if (x >= r.x - halfW && x <= r.x + halfW && z >= r.z - halfL && z <= r.z + halfL) {
        let t = 0;
        if (r.dir === '-z') t = (r.z + halfL - z) / r.length;
        else if (r.dir === '+z') t = (z - (r.z - halfL)) / r.length;
        else if (r.dir === '-x') t = (r.x + halfW - x) / r.width;
        else t = (x - (r.x - halfW)) / r.width;
        const clampedT = Math.max(0, Math.min(1, t));
        const ry = r.baseY + (r.topY - r.baseY) * clampedT;
        if (ry > bestY && (refY === undefined || ry <= refY + 2.2)) {
          bestY = ry;
        }
      }
    }
    return bestY;
  };

  const resolveWallCollision = (
    x: number,
    z: number,
    y: number,
    radius: number
  ): { x: number; z: number; collided: boolean } => {
    let rx = x;
    let rz = z;
    let collided = false;
    const dist = Math.hypot(rx, rz);
    const maxR = effectiveArenaRadius - 3.0;
    if (dist > maxR && dist > 0.001) {
      rx = (rx / dist) * maxR;
      rz = (rz / dist) * maxR;
      collided = true;
    }
    for (const w of walls) {
      if (w.destroyed) continue;
      if (y > w.baseY + w.height - 0.15) continue;
      const dx = rx - w.x;
      const dz = rz - w.z;
      const ox = w.halfW + radius - Math.abs(dx);
      const oz = w.halfD + radius - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) {
          rx += dx >= 0 ? ox : -ox;
        } else {
          rz += dz >= 0 ? oz : -oz;
        }
        collided = true;
      }
    }
    return { x: rx, z: rz, collided };
  };

  const damageEnemy = (
    e: EnemyRuntime,
    dmg: number,
    source: 'melee' | 'ranged' = 'melee'
  ): boolean => {
    if (!e.alive) return false;
    const citadelShielded = e.isCommander && hasActiveShieldGenerators();
    let mult = 1.0;
    if (citadelShielded) mult *= 0.6;
    else if (e.hasShield && source === 'melee') mult *= 0.72;
    const effectiveDmg = Math.max(1, Math.round(dmg * mult));
    e.hp = Math.max(0, e.hp - effectiveDmg);
    e.hitFlash = 0.2;
    cb.spawnParticles(
      new THREE.Vector3(e.x, e.y + 1.2, e.z),
      7,
      citadelShielded ? '#38bdf8' : '#f87171',
      4.5,
      0.7
    );
    cb.spawnFloatingDamage(
      new THREE.Vector3(e.x, e.y + 2.0, e.z),
      citadelShielded ? `-${effectiveDmg} (щит)` : `-${effectiveDmg}`,
      citadelShielded ? '#7dd3fc' : '#fde68a'
    );
    cb.onHitConfirm();
    if (e.hp <= 0) {
      e.alive = false;
      e.mesh.visible = false;
      kills += 1;
      if (e.isSafariWaveUnit && safariWaveState) {
        safariWaveState.totalWaveKills += 1;
        if (e.isEliteAlpha) safariWaveState.elitesKilled += 1;
      }
      if (e.isVaultMiniBoss) {
        bossDefeatedFlag = true;
        cb.showToast('Хранитель Хранилища повержен!', 3.2);
      }
      cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.2, e.z), 16, '#fb923c', 6.5, 1.0);
      if (e.isCommander) checkBaseAssaultVictory();
    }
    return true;
  };

  const damageGenerator = (g: ShieldGeneratorRuntime, dmg: number): boolean => {
    if (g.destroyed) return false;
    g.hp = Math.max(0, g.hp - dmg);
    cb.spawnParticles(new THREE.Vector3(g.x, g.y + 2.4, g.z), 9, '#38bdf8', 5.5, 0.85);
    cb.spawnFloatingDamage(new THREE.Vector3(g.x, g.y + 3.4, g.z), `-${Math.round(dmg)}`, '#7dd3fc');
    cb.onHitConfirm();
    if (g.hp <= 0) {
      g.destroyed = true;
      g.root.visible = false;
      if (g.beamMesh) g.beamMesh.visible = false;
      kills += 1;
      cb.spawnParticles(new THREE.Vector3(g.x, g.y + 2.2, g.z), 28, '#38bdf8', 8.5, 1.2);
      soundEngine.play('dna');
      if (!hasActiveShieldGenerators()) {
        if (citadelBarrierMesh) citadelBarrierMesh.visible = false;
        cb.showToast('Все энергогенераторы уничтожены! Щит цитадели и броня командира (-40%) сняты!', 4.0);
      } else {
        cb.showToast(`${g.name} уничтожен! Остался ещё один генератор щита!`, 3.2);
      }
      triggerBaseReinforcements('generator');
      checkBaseAssaultVictory();
    }
    return true;
  };

  const damageTurret = (t: (typeof turrets)[number], dmg: number): boolean => {
    if (t.destroyed) return false;
    t.hp = Math.max(0, t.hp - dmg);
    cb.spawnParticles(new THREE.Vector3(t.x, t.y + 1.8, t.z), 8, '#f97316', 5.0, 0.75);
    cb.spawnFloatingDamage(new THREE.Vector3(t.x, t.y + 2.6, t.z), `-${Math.round(dmg)}`, '#fb923c');
    cb.onHitConfirm();
    if (t.hp <= 0) {
      t.destroyed = true;
      t.rig.root.visible = false;
      kills += 1;
      cb.showToast('Вражеская турель уничтожена!', 2.2);
      checkBaseAssaultVictory();
    }
    return true;
  };

  const damageWall = (w: WallRuntime, dmg: number): boolean => {
    if (w.destroyed || !w.destructible) return false;
    w.hp = Math.max(0, w.hp - dmg);
    cb.spawnParticles(new THREE.Vector3(w.x, w.baseY + 2.0, w.z), 6, '#fbbf24', 4.0, 0.65);
    cb.onHitConfirm();
    if (w.hp <= 0) {
      w.destroyed = true;
      if (w.mesh) w.mesh.visible = false;
      cb.showToast(w.isGate ? 'Ворота базы пробиты!' : 'Стена укрепления разрушена!', 2.5);
      if (w.isGate) {
        triggerBaseReinforcements('gate');
      }
    }
    return true;
  };

  const damageBoss = (dmg: number, source: 'melee' | 'ranged'): boolean => {
    if (!advBoss || !advBoss.alive) return false;
    const res = applyDamageToAdventureBoss(advBoss, dmg, source);
    cb.spawnParticles(
      new THREE.Vector3(advBoss.x, advBoss.y + 2.5, advBoss.z),
      10,
      advBoss.meleeShieldActive && source === 'melee' ? '#38bdf8' : '#f43f5e',
      6.0,
      0.95
    );
    cb.spawnFloatingDamage(
      new THREE.Vector3(advBoss.x, advBoss.y + 4.4, advBoss.z),
      advBoss.meleeShieldActive && source === 'melee'
        ? `-${res.applied} (щит)`
        : `-${res.applied}`,
      advBoss.meleeShieldActive && source === 'melee' ? '#7dd3fc' : '#fda4af'
    );
    cb.onHitConfirm();
    if (res.phaseChanged && advBoss.castHint) {
      cb.showToast(`ФАЗА ${advBoss.phase}/${advBoss.maxPhases}! ${advBoss.castHint}`, 3.5);
    }
    if (res.defeated) {
      kills += 1;
      bossDefeatedFlag = true;
      objectiveCompleted = true;
      if (bossRig) bossRig.root.visible = false;
      if (bossShieldDome) bossShieldDome.visible = false;
      if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
      cb.showToast(
        `Супер-Босс повержен! Трофей «${planet.relicName}» ваш — вернитесь к кораблю!`,
        4.6
      );
      soundEngine.play('dna');
    }
    return true;
  };

  const damageSafari = (s: SafariRuntime, dmg: number): boolean => {
    if (s.captured) return false;
    s.hp = Math.max(15, s.hp - dmg * 0.65);
    if (s.hp <= s.maxHp * 0.45 && !s.dazed) {
      s.dazed = true;
      cb.showToast(`${s.speciesName} ослаблен! Подойдите и нажмите [E] для поимки.`, 2.8);
    }
    cb.spawnParticles(new THREE.Vector3(s.x, 1.1, s.z), 6, '#facc15', 3.5, 0.6);
    cb.onHitConfirm();
    return true;
  };

  // Reveal initial fog around spawn in labyrinth
  if (labyrinthLayout && labyrinthExplored) {
    revealLabyrinthFog(
      labyrinthLayout,
      labyrinthExplored,
      effectivePlayerSpawn.x,
      effectivePlayerSpawn.z
    );
  }

  return {
    planet,
    group,
    effectiveDropshipPos,
    effectivePlayerSpawn,
    flyCeilingY: labyrinthLayout ? LABYRINTH_FLY_CEILING_Y : null,
    getGroundHeightAt,
    sampleUpdraftBoost(pos) {
      for (const u of updrafts) {
        if (
          pos.y >= u.y - 2.5 &&
          pos.y <= u.y + u.height &&
          Math.hypot(pos.x - u.x, pos.z - u.z) <= u.radius
        ) {
          return u.liftVelocity;
        }
      }
      return 0;
    },
    resolveWallCollision,

    getAimTargetPoint(origin, dir, maxRange) {
      let bestDist = maxRange;
      let bestPoint: THREE.Vector3 | null = null;
      const testSphere = (cx: number, cy: number, cz: number, rad: number) => {
        const vx = cx - origin.x;
        const vy = cy - origin.y;
        const vz = cz - origin.z;
        const proj = vx * dir.x + vy * dir.y + vz * dir.z;
        if (proj < 1.2 || proj > bestDist) return;
        const px = origin.x + dir.x * proj;
        const py = origin.y + dir.y * proj;
        const pz = origin.z + dir.z * proj;
        const dSq = (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
        if (dSq <= rad * rad) {
          bestDist = proj;
          bestPoint = new THREE.Vector3(cx, cy, cz);
        }
      };

      if (advBoss && advBoss.alive) {
        testSphere(advBoss.x, advBoss.y + 2.6, advBoss.z, advBoss.scale * 1.35);
      }
      for (const e of enemies) {
        if (e.alive) testSphere(e.x, e.y + 1.2 * e.scale, e.z, 1.35 * e.scale);
      }
      for (const t of turrets) {
        if (!t.destroyed) testSphere(t.x, t.y + 1.6, t.z, 1.9);
      }
      for (const g of shieldGenerators) {
        if (!g.destroyed) testSphere(g.x, g.y + 2.4, g.z, 2.3);
      }
      for (const s of safariList) {
        if (!s.captured) testSphere(s.x, 1.1, s.z, 1.5);
      }
      for (const w of walls) {
        if (!w.destroyed && w.destructible) testSphere(w.x, w.baseY + 2.0, w.z, 2.8);
      }
      return bestPoint;
    },

    applyPlayerMeleeHit(playerPos, playerYaw, range, coneDeg, damage) {
      let hit = false;
      const fwdX = Math.sin(playerYaw);
      const fwdZ = Math.cos(playerYaw);
      const minDot = Math.cos((coneDeg * Math.PI) / 180);

      const inArc = (tx: number, tz: number, extraR: number) => {
        const dx = tx - playerPos.x;
        const dz = tz - playerPos.z;
        const d = Math.hypot(dx, dz);
        if (d > range + extraR) return false;
        if (d < 1.8) return true;
        return (dx * fwdX + dz * fwdZ) / d >= minDot;
      };

      for (const e of enemies) {
        if (!e.alive) continue;
        if (Math.abs(e.y - playerPos.y) < 3.6 && inArc(e.x, e.z, 1.2 * e.scale)) {
          if (damageEnemy(e, damage, 'melee')) hit = true;
        }
      }
      for (const t of turrets) {
        if (!t.destroyed && Math.abs(t.y - playerPos.y) < 3.5 && inArc(t.x, t.z, 1.7)) {
          if (damageTurret(t, damage)) hit = true;
        }
      }
      for (const g of shieldGenerators) {
        if (!g.destroyed && Math.abs(g.y - playerPos.y) < 3.8 && inArc(g.x, g.z, 2.3)) {
          if (damageGenerator(g, damage)) hit = true;
        }
      }
      for (const w of walls) {
        if (!w.destroyed && w.destructible && inArc(w.x, w.z, Math.max(w.halfW, w.halfD) + 0.8)) {
          if (damageWall(w, damage * 1.15)) hit = true;
        }
      }
      if (advBoss && advBoss.alive && inArc(advBoss.x, advBoss.z, advBoss.scale * 1.25)) {
        if (damageBoss(damage, 'melee')) hit = true;
      }
      for (const s of safariList) {
        if (!s.captured && inArc(s.x, s.z, 1.4)) {
          if (damageSafari(s, damage)) hit = true;
        }
      }
      return hit;
    },

    testProjectileHit(pos, damage, fromPlayerOrAlly) {
      if (!fromPlayerOrAlly) {
        // Enemy projectiles stop on solid cover pillars & labyrinth walls!
        for (const w of walls) {
          if (w.destroyed) continue;
          if (
            pos.y >= w.baseY &&
            pos.y <= w.baseY + w.height &&
            Math.abs(pos.x - w.x) <= w.halfW + 0.2 &&
            Math.abs(pos.z - w.z) <= w.halfD + 0.2
          ) {
            return true;
          }
        }
        return false;
      }

      if (advBoss && advBoss.alive) {
        const dBoss = Math.hypot(pos.x - advBoss.x, pos.z - advBoss.z);
        if (dBoss <= advBoss.scale * 1.35 && Math.abs(pos.y - (advBoss.y + 2.4)) < 3.8) {
          return damageBoss(damage, 'ranged');
        }
      }
      for (const e of enemies) {
        if (!e.alive) continue;
        if (
          Math.hypot(pos.x - e.x, pos.z - e.z) <= 1.25 * e.scale &&
          Math.abs(pos.y - (e.y + 1.1 * e.scale)) <= 1.9 * e.scale
        ) {
          return damageEnemy(e, damage, 'ranged');
        }
      }
      for (const t of turrets) {
        if (
          !t.destroyed &&
          Math.hypot(pos.x - t.x, pos.z - t.z) <= 1.9 &&
          Math.abs(pos.y - (t.y + 1.5)) <= 2.4
        ) {
          return damageTurret(t, damage);
        }
      }
      for (const g of shieldGenerators) {
        if (
          !g.destroyed &&
          Math.hypot(pos.x - g.x, pos.z - g.z) <= 2.4 &&
          Math.abs(pos.y - (g.y + 2.2)) <= 3.0
        ) {
          return damageGenerator(g, damage);
        }
      }
      for (const s of safariList) {
        if (!s.captured && Math.hypot(pos.x - s.x, pos.z - s.z) <= 1.6 && pos.y < 3.0) {
          return damageSafari(s, damage);
        }
      }
      for (const w of walls) {
        if (w.destroyed) continue;
        if (
          pos.y >= w.baseY &&
          pos.y <= w.baseY + w.height &&
          Math.abs(pos.x - w.x) <= w.halfW + 0.3 &&
          Math.abs(pos.z - w.z) <= w.halfD + 0.3
        ) {
          if (w.destructible) damageWall(w, damage);
          return true;
        }
      }
      return false;
    },

    findNearestHostile(x, z, range) {
      let best: AdventureHostileTarget | null = null;
      let bestD = range;

      if (advBoss && advBoss.alive) {
        const d = Math.hypot(advBoss.x - x, advBoss.z - z);
        if (d < bestD) {
          bestD = d;
          best = { id: '__adv_boss__', kind: 'boss', x: advBoss.x, y: advBoss.y, z: advBoss.z, dist: d };
        }
      }
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < bestD) {
          if (labyrinthLayout && !hasLabyrinthLineOfSight(labyrinthLayout, x, z, e.x, e.z)) {
            continue;
          }
          bestD = d;
          best = { id: e.id, kind: 'enemy', x: e.x, y: e.y, z: e.z, dist: d };
        }
      }
      for (const g of shieldGenerators) {
        if (g.destroyed) continue;
        const d = Math.hypot(g.x - x, g.z - z);
        if (d < bestD) {
          bestD = d;
          best = { id: g.id, kind: 'generator', x: g.x, y: g.y, z: g.z, dist: d };
        }
      }
      for (const t of turrets) {
        if (t.destroyed) continue;
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < bestD) {
          bestD = d;
          best = { id: t.id, kind: 'turret', x: t.x, y: t.y, z: t.z, dist: d };
        }
      }
      return best;
    },

    damageHostileById(id, damage) {
      if (id === '__adv_boss__') return damageBoss(damage, 'melee');
      const enemy = enemies.find((e) => e.id === id);
      if (enemy) return damageEnemy(enemy, damage, 'melee');
      const gen = shieldGenerators.find((g) => g.id === id);
      if (gen) return damageGenerator(gen, damage);
      const turret = turrets.find((t) => t.id === id);
      if (turret) return damageTurret(turret, damage);
      return false;
    },

    tryInteract(playerPos) {
      const distShip = Math.hypot(
        playerPos.x - effectiveDropshipPos.x,
        playerPos.z - effectiveDropshipPos.z
      );
      if (distShip < 10.0 && Math.abs(playerPos.y - shipY) < 4.5) {
        return {
          handled: true,
          evacuateStatus: objectiveCompleted ? 'victory' : 'evacuated',
        };
      }

      for (const k of keyStates) {
        if (
          !k.activated &&
          Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 4.8 &&
          Math.abs(playerPos.y - k.y) < 3.6
        ) {
          k.activated = true;
          collectedKeyIds.add(k.id);
          k.rig.setActivated(true);
          const count = keyStates.filter((it) => it.activated).length;
          cb.showToast(`Активирован ${k.label} (${count}/${keyStates.length})!`, 2.6);
          soundEngine.play('pickup');
          if (count >= keyStates.length) {
            relicUnlocked = true;
            relicRig?.setUnlocked(true);
            cb.showToast('Все ключи активированы! Хранилище реликвии открыто!', 3.6);
            soundEngine.play('dna');
          }
          return { handled: true };
        }
      }

      if (
        effectiveRelicPos &&
        relicUnlocked &&
        !relicCollected &&
        Math.hypot(playerPos.x - effectiveRelicPos.x, playerPos.z - effectiveRelicPos.z) < 5.6 &&
        Math.abs(playerPos.y - effectiveRelicPos.y) < 3.8
      ) {
        relicCollected = true;
        objectiveCompleted = true;
        if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
        if (relicRig) {
          relicRig.setCollected(true);
        }
        cb.showToast(`Реликвия «${planet.relicName}» получена! Вернитесь к кораблю [E]!`, 4.2);
        soundEngine.play('dna');
        return { handled: true };
      }

      if (planet.questType === 'safari_capture') {
        for (const s of safariList) {
          if (!s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4) {
            s.captured = true;
            s.mesh.visible = false;
            s.ringMesh.visible = false;
            capturedCreatures.push(s.speciesName);
            cb.spawnParticles(new THREE.Vector3(s.x, 1.3, s.z), 20, '#38bdf8', 6.5, 1.0);
            soundEngine.play('pickup');
            if (capturedCreatures.length >= safariList.length) {
              objectiveCompleted = true;
              cb.showToast(
                'Все 3 редких образца телепортированы на корабль! Вернитесь к кораблю [E]!',
                4.2
              );
              soundEngine.play('dna');
            } else {
              cb.showToast(
                `Пойман образец: ${s.speciesName} (${capturedCreatures.length}/${safariList.length})!`,
                2.6
              );
              // Immediate ambush wave on every rare animal capture!
              triggerSafariWave(playerPos, 'ambush');
            }
            return { handled: true };
          }
        }
      }

      return { handled: false };
    },

    update(dt, elapsed, playerPos, _playerYaw, allies, visionHighlightRange) {
      // Reveal labyrinth fog of war around player
      if (labyrinthLayout && labyrinthExplored) {
        revealLabyrinthFog(labyrinthLayout, labyrinthExplored, playerPos.x, playerPos.z);
      }

      // Energy dome subtle shimmer
      if (energyDomeMat) {
        energyDomeMat.opacity = 0.06 + (playerPos.y > 14 ? (playerPos.y - 14) * 0.035 : 0);
      }

      // Dropship beacon pulse
      dropshipRig.update(elapsed, objectiveCompleted);

      // Keys animation
      for (const k of keyStates) {
        const distK = Math.hypot(playerPos.x - k.x, playerPos.z - k.z);
        k.rig.setHighlighted(k.activated || !k.hidden || distK <= visionHighlightRange * 0.6);
        k.rig.update(elapsed);
      }

      // Relic & Flag animation
      if (relicRig) {
        relicRig.setUnlocked(relicUnlocked);
        relicRig.update(elapsed);
      }
      if (flagRig) {
        flagRig.update(elapsed);
      }

      // Shield Generators & Citadel Barrier animation
      for (const g of shieldGenerators) {
        if (g.destroyed) continue;
        g.crystalMesh.rotation.y = elapsed * 2.1;
        g.crystalMesh.position.y = 2.7 + Math.sin(elapsed * 3.4) * 0.25;
        g.ringMesh.rotation.z = elapsed * 1.4;
      }
      if (citadelBarrierMesh && citadelBarrierMesh.visible) {
        citadelBarrierMesh.rotation.y = elapsed * 0.35;
      }

      // Sky Islands Thermal Updraft animated rising wind rings
      for (const u of updrafts) {
        u.rings.forEach((rm, idx) => {
          const frac = ((elapsed * 0.65 + idx / u.rings.length) % 1 + 1) % 1;
          rm.position.y = u.y + frac * u.height;
          rm.scale.setScalar(u.radius * (0.72 + frac * 0.32));
        });
      }

      // Cyclic Traps (all 4 labyrinth trap types + pulse pads)
      for (const t of traps) {
        t.hitCd = Math.max(0, t.hitCd - dt);
        t.rearmCd = Math.max(0, t.rearmCd - dt);
        const phase = ((elapsed + t.phaseOffset) % t.cycleSec) / t.cycleSec;

        if (t.kind === 'floor_spikes') {
          // 0.0..0.42 idle, 0.42..0.65 telegraph (0.8s shake + red), 0.65..1.0 spikes UP (1.2s)
          const telegraphing = phase >= 0.42 && phase < 0.65;
          const active = phase >= 0.65;
          t.active = active;
          t.primaryMat.emissiveIntensity = active ? 2.2 : telegraphing ? 1.1 + Math.sin(elapsed * 38) * 0.6 : 0.12;
          t.primaryMesh.position.x = telegraphing ? Math.sin(elapsed * 55) * 0.09 : 0;
          if (t.secondaryMesh) {
            t.secondaryMesh.position.y = active ? 0.05 : telegraphing ? -1.45 : -1.95;
          }
          if (
            active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            playerPos.y < 1.85
          ) {
            t.hitCd = 0.85;
            cb.damagePlayer(Math.round(24 * diffMult), 'melee');
            cb.slowPlayer?.(2.0);
            cb.showToast('Шипы лабиринта! Высокий урон и замедление!', 1.8);
          }
        } else if (t.kind === 'wall_jet') {
          // Every 3.5s: 0.50..0.70 warning glow, 0.70..1.0 active fire/acid jet across corridor
          const telegraphing = phase >= 0.5 && phase < 0.7;
          const active = phase >= 0.7;
          t.active = active;
          t.primaryMat.opacity = active ? 0.84 : telegraphing ? 0.25 + Math.sin(elapsed * 30) * 0.12 : 0.06;
          t.primaryMesh.scale.set(active ? 1.15 : 0.55, 1, active ? 1.15 : 0.55);
          if (
            active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            playerPos.y < 2.4
          ) {
            t.hitCd = 0.75;
            cb.damagePlayer(Math.round(20 * diffMult), 'ranged');
            cb.spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1, 0)), 8, '#f97316', 4.5, 0.75);
          }
        } else if (t.kind === 'sliding_laser') {
          // Horizontal laser beam glides back and forth across corridor (jump/fly over!)
          const slideOffset = Math.sin((elapsed + t.phaseOffset) * 2.1) * 2.6;
          const lx = t.axis === 'x' ? t.x : t.x + slideOffset;
          const lz = t.axis === 'x' ? t.z + slideOffset : t.z;
          t.primaryMesh.position.x = t.axis === 'x' ? 0 : slideOffset;
          t.primaryMesh.position.z = t.axis === 'x' ? slideOffset : 0;
          const distAlong = t.axis === 'x' ? Math.abs(playerPos.z - lz) : Math.abs(playerPos.x - lx);
          const distAcross = t.axis === 'x' ? Math.abs(playerPos.x - lx) : Math.abs(playerPos.z - lz);
          if (
            t.hitCd <= 0 &&
            distAlong < 0.72 &&
            distAcross < 3.4 &&
            playerPos.y < 1.95
          ) {
            t.hitCd = 0.85;
            cb.damagePlayer(Math.round(22 * diffMult), 'ranged');
            cb.showToast('Лазерный барьер! Перепрыгивайте или перелетайте на крыльях!', 1.8);
          }
        } else if (t.kind === 'stun_mine') {
          const distP = Math.hypot(playerPos.x - t.x, playerPos.z - t.z);
          if (t.armedTimer <= 0 && t.rearmCd <= 0 && distP < 2.6 && playerPos.y < 2.0) {
            t.armedTimer = 0.7;
          }
          if (t.armedTimer > 0) {
            t.armedTimer -= dt;
            t.primaryMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 42) * 0.9;
            t.primaryMat.color.set('#facc15');
            if (t.armedTimer <= 0) {
              // 4m Stun explosion!
              t.rearmCd = 4.5;
              t.primaryMat.color.set('#38bdf8');
              t.primaryMat.emissiveIntensity = 0.3;
              cb.spawnParticles(new THREE.Vector3(t.x, 0.9, t.z), 22, '#38bdf8', 7.5, 1.0);
              if (Math.hypot(playerPos.x - t.x, playerPos.z - t.z) <= t.radius && playerPos.y < 3.2) {
                cb.damagePlayer(Math.round(20 * diffMult), 'ranged');
                cb.stunPlayer?.(1.25);
              }
              for (const a of allies) {
                if (a.recruited && a.reviveTimer <= 0 && Math.hypot(a.pos.x - t.x, a.pos.z - t.z) <= t.radius) {
                  cb.damageAlly(a.id, Math.round(18 * diffMult));
                  cb.stunAlly?.(a.id, 1.25);
                }
              }
            }
          } else {
            t.primaryMat.emissiveIntensity = t.rearmCd > 0 ? 0.18 : 0.65 + Math.sin(elapsed * 3.5) * 0.2;
          }
        } else {
          // pulse_pad (Cryo-Geysers, Acid Pools, Sand Geysers, Arcane Pulse Traps, Storm Pads)
          t.active = phase > 0.62;
          t.primaryMat.opacity = t.active ? 0.85 : 0.22;
          t.primaryMat.emissiveIntensity = t.active ? 2.1 : 0.35;
          if (
            t.active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            Math.abs(playerPos.y - t.y) < 1.55
          ) {
            t.hitCd = 0.8;
            cb.damagePlayer(Math.round(15 * diffMult), 'ranged');
            if (planet.biome === 'ice' || planet.biome === 'desert') {
              cb.slowPlayer?.(1.6);
            }
          }
        }
      }

      // Puzzle Plates (with Crystal Construct Ambush on each plate!)
      if (planet.questType === 'puzzle_ruins') {
        for (const p of plates) {
          p.rig.update(elapsed);
          if (relicUnlocked || p.activated) continue;
          const playerOn =
            Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < p.radius + 0.8 &&
            Math.abs(playerPos.y - p.elevation) < 2.2;
          const allyOn = allies.some(
            (a) =>
              a.recruited &&
              a.reviveTimer <= 0 &&
              Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < p.radius + 1.0
          );
          if (playerOn || allyOn) {
            p.activated = true;
            p.rig.setActivated(true);
            const done = plates.filter((it) => it.activated).length;
            soundEngine.play('pickup');
            // Spawn 2 Crystal Construct ambush guards near central plaza
            const baseX = effectiveRelicPos?.x ?? 0;
            const baseZ = effectiveRelicPos?.z ?? -10;
            for (let k = 0; k < 2; k++) {
              const ang = (done * 1.4 + k * Math.PI) % (Math.PI * 2);
              const sx = baseX + Math.cos(ang) * 9.5;
              const sz = baseZ + Math.sin(ang) * 9.5;
              const sy = getGroundHeightAt(sx, sz, 0);
              spawnEnemyRuntime({
                id: `plate_ambush_${done}_${k}`,
                name: k === 0 ? 'Конструкт-Щитоносец' : 'Призмо-Каратель',
                x: sx,
                y: sy,
                z: sz,
                hp: Math.round((k === 0 ? 195 : 150) * diffMult),
                damage: Math.round(18 * (0.85 + (diff - 1) * 0.14)),
                speed: 6.1,
                scale: k === 0 ? 1.24 : 1.15,
                isRanged: k === 1,
                hasShield: k === 0,
              });
              cb.spawnParticles(new THREE.Vector3(sx, sy + 1.3, sz), 14, '#c084fc', 6.0, 0.9);
            }
            if (done >= plates.length) {
              relicUnlocked = true;
              relicRig?.setUnlocked(true);
              cb.showToast('Все 4 плиты активны! Щит хранилища снят — заберите реликвию [E]!', 3.8);
              soundEngine.play('dna');
            } else {
              cb.showToast(`Плита активирована (${done}/${plates.length})! Засада храма: +2 стража!`, 2.8);
            }
          }
        }
      }

      // Defense Turrets
      for (const t of turrets) {
        if (t.destroyed) continue;
        const dx = playerPos.x - t.x;
        const dz = playerPos.z - t.z;
        const d = Math.hypot(dx, dz);
        if (d < 36) {
          t.rig.headGroup.rotation.y = Math.atan2(dx, dz);
          t.fireCd -= dt;
          if (t.fireCd <= 0) {
            t.fireCd = 2.0;
            const orig = new THREE.Vector3(t.x, t.y + 2.1, t.z);
            const aim = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)).sub(orig).normalize();
            cb.fireEnemyProjectile(orig, aim.multiplyScalar(22), Math.round(13 * diffMult));
          }
        }
      }

      // Safari Wave Timer & Escalation
      if (safariWaveState && !objectiveCompleted) {
        safariWaveState.nextWaveTimerSec = Math.max(0, safariWaveState.nextWaveTimerSec - dt);
        if (safariWaveState.nextWaveTimerSec <= 0) {
          triggerSafariWave(playerPos, 'timer');
        }
      }

      // Resolve local Elite/MiniBoss telegraphs
      for (let i = eliteTelegraphs.length - 1; i >= 0; i--) {
        const et = eliteTelegraphs[i];
        et.elapsed += dt;
        const prog = Math.min(1, et.elapsed / et.duration);
        et.mesh.scale.setScalar(Math.max(0.25, et.radius * prog));
        if (et.elapsed >= et.duration) {
          group.remove(et.mesh);
          cb.spawnParticles(
            new THREE.Vector3(et.x, et.y + 0.9, et.z),
            16,
            et.kind === 'stun' ? '#38bdf8' : '#ef4444',
            6.5,
            0.9
          );
          if (Math.hypot(playerPos.x - et.x, playerPos.z - et.z) <= et.radius && playerPos.y < et.y + 3.2) {
            cb.damagePlayer(et.damage, 'melee');
            if (et.stunSec > 0) cb.stunPlayer?.(et.stunSec);
          }
          for (const a of allies) {
            if (a.recruited && a.reviveTimer <= 0 && Math.hypot(a.pos.x - et.x, a.pos.z - et.z) <= et.radius) {
              cb.damageAlly(a.id, et.damage);
              if (et.stunSec > 0) cb.stunAlly?.(a.id, et.stunSec);
            }
          }
          eliteTelegraphs.splice(i, 1);
        }
      }

      // Enemies AI (respecting labyrinth LOS & walls + Elite Alpha & Mini-Boss skills!)
      for (const e of enemies) {
        if (!e.alive) continue;
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.eliteSkillCd = Math.max(0, e.eliteSkillCd - dt);

        let targetX = playerPos.x;
        let targetY = playerPos.y;
        let targetZ = playerPos.z;
        let targetAllyId: string | null = null;
        let bestD = Math.hypot(playerPos.x - e.x, playerPos.z - e.z);

        for (const a of allies) {
          if (!a.recruited || a.reviveTimer > 0) continue;
          const ad = Math.hypot(a.pos.x - e.x, a.pos.z - e.z);
          if (ad < bestD - 1.5) {
            bestD = ad;
            targetX = a.pos.x;
            targetY = a.pos.y;
            targetZ = a.pos.z;
            targetAllyId = a.id;
          }
        }

        const aggroDist = e.isSafariWaveUnit ? 85 : e.isFlying ? 42 : labyrinthLayout ? 26 : 34;
        const canSee =
          bestD < aggroDist &&
          (!labyrinthLayout || hasLabyrinthLineOfSight(labyrinthLayout, e.x, e.z, targetX, targetZ));

        if (canSee) {
          const dx = targetX - e.x;
          const dz = targetZ - e.z;
          const d = Math.hypot(dx, dz) || 0.001;
          e.yaw = Math.atan2(dx, dz);
          const desiredDist = e.isRanged ? 11.5 : 2.3 * e.scale;

          if (d > desiredDist) {
            const step = Math.min(d - desiredDist + 0.2, e.speed * dt);
            const nx = e.x + (dx / d) * step;
            const nz = e.z + (dz / d) * step;
            if (e.isFlying) {
              e.x = nx;
              e.z = nz;
              e.y = Math.max(e.baseY, targetY + 3.2) + Math.sin(elapsed * 3.5 + e.x) * 0.4;
            } else {
              const moved = resolveWallCollision(nx, nz, e.y, 0.85 * e.scale);
              e.x = moved.x;
              e.z = moved.z;
              e.y = getGroundHeightAt(e.x, e.z, e.y);
            }
          }

          // Elite Alpha / Vault Mini-Boss / Base Commander telegraphed splash or stun skill!
          if (e.eliteSkill && e.eliteSkillCd <= 0 && d < 14) {
            e.eliteSkillCd = 5.4;
            const isStun = e.eliteSkill === 'stun_charge';
            spawnEliteTelegraph(
              targetX,
              getGroundHeightAt(targetX, targetZ, targetY),
              targetZ,
              isStun ? 4.4 : 5.4,
              isStun ? 'stun' : 'splash',
              Math.round(e.damage * 1.35),
              isStun ? 1.25 : 0
            );
          }

          if (e.attackCd <= 0) {
            if (e.isRanged && d < 28) {
              e.attackCd = 2.0;
              const orig = new THREE.Vector3(e.x, e.y + 1.35 * e.scale, e.z);
              const aim = new THREE.Vector3(targetX, targetY + 0.9, targetZ).sub(orig).normalize();
              cb.fireEnemyProjectile(orig, aim.multiplyScalar(22), e.damage);
            } else if (!e.isRanged && d < 3.1 * e.scale && Math.abs(targetY - e.y) < 3.4) {
              e.attackCd = 1.25;
              if (targetAllyId) cb.damageAlly(targetAllyId, e.damage);
              else cb.damagePlayer(e.damage, 'melee');
            }
          }
        }
        e.mesh.position.set(e.x, e.y, e.z);
        e.mesh.rotation.y = e.yaw;
      }

      // Safari Rare Creatures AI
      for (const s of safariList) {
        if (s.captured) continue;
        const dP = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
        let moveAngle = s.wanderAngle;
        let spd = s.dazed ? 1.4 : 2.3;
        if (dP < 15 && !s.dazed) {
          moveAngle = Math.atan2(s.x - playerPos.x, s.z - playerPos.z);
          spd = s.speed;
        } else {
          s.wanderTimer -= dt;
          if (s.wanderTimer <= 0) {
            s.wanderTimer = 2.5 + rng() * 2.5;
            s.wanderAngle = rng() * Math.PI * 2;
          }
        }
        const moved = resolveWallCollision(
          s.x + Math.sin(moveAngle) * spd * dt,
          s.z + Math.cos(moveAngle) * spd * dt,
          0,
          0.9
        );
        s.x = moved.x;
        s.z = moved.z;
        s.yaw = moveAngle;
        s.mesh.position.set(s.x, getGroundHeightAt(s.x, s.z, 0), s.z);
        s.mesh.rotation.y = s.yaw;
        s.ringMesh.position.set(s.x, s.mesh.position.y + 0.16, s.z);
        s.ringMesh.scale.setScalar(s.dazed ? 1.25 + Math.sin(elapsed * 6) * 0.15 : 1.0);
      }

      // 4-Archetype Multi-Phase Super-Boss AI & Pooled Telegraph Visuals
      if (advBoss && bossRig && advBoss.alive) {
        const events = stepAdventureBoss(
          advBoss,
          dt,
          { id: '__player__', x: playerPos.x, y: playerPos.y, z: playerPos.z, isPlayer: true },
          diff,
          effectiveArenaRadius,
          getGroundHeightAt,
          rng
        );

        if (events.toastMessage) {
          cb.showToast(events.toastMessage, 3.2);
        }

        for (const mh of events.meleeHits) {
          cb.damagePlayer(mh.damage, 'melee');
          if (mh.stunSec > 0) cb.stunPlayer?.(mh.stunSec);
        }

        for (const imp of events.areaImpacts) {
          cb.spawnParticles(
            new THREE.Vector3(imp.x, imp.y + 0.9, imp.z),
            20,
            imp.kind === 'stun' ? '#22d3ee' : '#ef4444',
            7.2,
            1.1
          );
          if (
            Math.hypot(playerPos.x - imp.x, playerPos.z - imp.z) <= imp.radius + 0.45 &&
            playerPos.y < imp.y + 3.4
          ) {
            cb.damagePlayer(imp.damage, 'ranged');
            if (imp.stunSec > 0) cb.stunPlayer?.(imp.stunSec);
          }
          for (const a of allies) {
            if (
              a.recruited &&
              a.reviveTimer <= 0 &&
              Math.hypot(a.pos.x - imp.x, a.pos.z - imp.z) <= imp.radius + 0.4
            ) {
              cb.damageAlly(a.id, imp.damage);
              if (imp.stunSec > 0) cb.stunAlly?.(a.id, imp.stunSec);
            }
          }
        }

        for (const pr of events.projectiles) {
          const orig = new THREE.Vector3(pr.originX, pr.originY, pr.originZ);
          const vel = new THREE.Vector3(pr.dirX, pr.dirY, pr.dirZ).normalize().multiplyScalar(pr.speed);
          cb.fireEnemyProjectile(orig, vel, pr.damage);
        }

        for (const sm of events.summons) {
          for (let i = 0; i < sm.count; i++) {
            const a = (i / sm.count) * Math.PI * 2 + rng() * 0.5;
            const sx = advBoss.x + Math.cos(a) * 9.5;
            const sz = advBoss.z + Math.sin(a) * 9.5;
            spawnEnemyRuntime({
              id: `boss_sum_${Date.now()}_${i}_${Math.floor(rng() * 999)}`,
              name: sm.label,
              x: sx,
              y: getGroundHeightAt(sx, sz, 0),
              z: sz,
              hp: Math.round((sm.ranged ? 160 : 230) * diffMult),
              damage: Math.round(19 * diffMult),
              speed: sm.ranged ? 5.2 : 6.4,
              scale: 1.22,
              isRanged: sm.ranged,
              hasShield: !sm.ranged,
            });
          }
        }

        // Check expanding shockwave rings (fair jump/wing dodge when playerPos.y > ring.y + 1.35!)
        for (const sw of advBoss.shockwaves) {
          const dP = Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z);
          if (
            !sw.hitTargetIds.has('__player__') &&
            Math.abs(dP - sw.currentRadius) < 1.35 &&
            playerPos.y < sw.y + 1.45
          ) {
            sw.hitTargetIds.add('__player__');
            cb.damagePlayer(sw.damage, 'ranged');
            if (sw.stunSec > 0) cb.stunPlayer?.(sw.stunSec);
          }
          for (const a of allies) {
            if (
              a.recruited &&
              a.reviveTimer <= 0 &&
              !sw.hitTargetIds.has(a.id) &&
              Math.abs(Math.hypot(a.pos.x - sw.x, a.pos.z - sw.z) - sw.currentRadius) < 1.35 &&
              a.pos.y < sw.y + 1.45
            ) {
              sw.hitTargetIds.add(a.id);
              cb.damageAlly(a.id, sw.damage);
              if (sw.stunSec > 0) cb.stunAlly?.(a.id, sw.stunSec);
            }
          }
        }

        // Acid puddles tick damage on grounded targets
        for (const pd of advBoss.acidPuddles) {
          if (
            Math.hypot(playerPos.x - pd.x, playerPos.z - pd.z) <= pd.radius &&
            playerPos.y < pd.y + 0.9 &&
            Math.floor((elapsed + dt) * 2) !== Math.floor(elapsed * 2)
          ) {
            cb.damagePlayer(Math.max(4, Math.round(pd.damagePerSec * 0.5)), 'ranged');
          }
        }

        // Sync boss 3D transform & shield dome
        bossRig.root.position.set(advBoss.x, advBoss.y, advBoss.z);
        bossRig.root.rotation.y = advBoss.yaw;
        bossRig.root.scale.setScalar(1 + (advBoss.hitFlash > 0 ? 0.04 : 0));
        if (bossShieldDome) {
          bossShieldDome.visible = advBoss.meleeShieldActive;
          if (advBoss.meleeShieldActive) {
            bossShieldDome.position.set(advBoss.x, advBoss.y + advBoss.scale * 1.05, advBoss.z);
            bossShieldDome.rotation.y += dt * 1.1;
          }
        }

        // Sync pooled telegraph visuals (zero allocation!)
        for (let i = 0; i < telegraphPool.length; i++) {
          const slot = telegraphPool[i];
          const t = advBoss.telegraphs[i];
          if (!t) {
            slot.disc.visible = false;
            slot.ring.visible = false;
            continue;
          }
          const prog = Math.min(1, t.elapsed / Math.max(0.05, t.duration));
          const isStun = t.kind === 'stun';
          slot.disc.material = isStun ? stunTelegraphMat : splashTelegraphMat;
          slot.ring.material = isStun ? stunOutlineMat : splashOutlineMat;
          slot.disc.visible = true;
          slot.ring.visible = true;
          slot.disc.position.set(t.x, t.y + 0.14, t.z);
          slot.ring.position.set(t.x, t.y + 0.16, t.z);
          slot.disc.scale.setScalar(Math.max(0.25, t.radius * prog));
          slot.ring.scale.setScalar(t.radius);
        }

        // Sync pooled expanding shockwave rings
        for (let i = 0; i < shockwavePool.length; i++) {
          const mesh = shockwavePool[i];
          const sw = advBoss.shockwaves[i];
          if (!sw) {
            mesh.visible = false;
            continue;
          }
          mesh.visible = true;
          mesh.material = sw.stunSec > 0 ? stunOutlineMat : splashOutlineMat;
          mesh.position.set(sw.x, sw.y + 0.22, sw.z);
          mesh.scale.setScalar(Math.max(1.0, sw.currentRadius));
        }

        // Sync pooled acid puddles
        for (let i = 0; i < puddlePool.length; i++) {
          const mesh = puddlePool[i];
          const pd = advBoss.acidPuddles[i];
          if (!pd) {
            mesh.visible = false;
            continue;
          }
          mesh.visible = true;
          mesh.position.set(pd.x, pd.y + 0.11, pd.z);
          mesh.scale.setScalar(pd.radius * Math.min(1, pd.remainingSec * 1.2));
        }
      } else {
        // Hide pools once boss dies
        for (const s of telegraphPool) {
          s.disc.visible = false;
          s.ring.visible = false;
        }
        for (const m of shockwavePool) m.visible = false;
        for (const p of puddlePool) p.visible = false;
      }
    },

    getHudSnapshot(playerPos, playerYaw) {
      const distShip = Math.round(
        Math.hypot(playerPos.x - effectiveDropshipPos.x, playerPos.z - effectiveDropshipPos.z)
      );
      const nearDropship = distShip < 10.0 && Math.abs(playerPos.y - shipY) < 4.5;

      let objProg = 0;
      let objTarget = 1;
      let objLabel = planet.shortGoal;

      if (planet.questType === 'labyrinth') {
        const doneKeys = keyStates.filter((k) => k.activated).length;
        objProg = relicCollected ? keyStates.length + 1 : doneKeys;
        objTarget = keyStates.length + 1;
        objLabel = relicCollected
          ? 'Реликвия собрана · К кораблю [E]'
          : relicUnlocked
            ? 'Заберите реликвию в хранилище [E]'
            : `Энергоключи: ${doneKeys}/${keyStates.length}`;
      } else if (planet.questType === 'puzzle_ruins') {
        const donePlates = plates.filter((p) => p.activated).length;
        objProg = relicCollected ? plates.length + 1 : donePlates;
        objTarget = plates.length + 1;
        objLabel = relicCollected
          ? 'Реликвия собрана · К кораблю [E]'
          : relicUnlocked
            ? 'Откройте хранилище реликвии [E]'
            : `Энергоплиты: ${donePlates}/${plates.length}`;
      } else if (planet.questType === 'super_boss') {
        objProg = objectiveCompleted ? 1 : 0;
        objTarget = 1;
        objLabel = objectiveCompleted ? 'Супер-Босс повержен · К кораблю [E]' : planet.shortGoal;
      } else if (planet.questType === 'base_assault') {
        const destroyedG = shieldGenerators.filter((g) => g.destroyed).length;
        const destroyedT = turrets.filter((t) => t.destroyed).length;
        const cmdDead = enemies.some((e) => e.isCommander && !e.alive) ? 1 : 0;
        objProg = destroyedG + destroyedT + cmdDead;
        objTarget = shieldGenerators.length + turrets.length + 1;
        objLabel = planetConquered
          ? 'Цитадель захвачена · К кораблю [E]'
          : shieldGenerators.length > 0
            ? `Генераторы: ${destroyedG}/${shieldGenerators.length} · Турели: ${destroyedT}/${turrets.length} · Командир: ${cmdDead}/1`
            : `Турели: ${destroyedT}/${turrets.length} · Командир: ${cmdDead}/1`;
      } else if (planet.questType === 'safari_capture') {
        objProg = capturedCreatures.length;
        objTarget = safariList.length;
        objLabel = objectiveCompleted
          ? 'Образцы собраны · К кораблю [E]'
          : `Поймано редких видов: ${capturedCreatures.length}/${safariList.length}`;
      }

      let ctxHint: string | null = null;
      if (nearDropship) {
        ctxHint = objectiveCompleted
          ? 'E — Вернуться на орбиту (Победа!)'
          : 'E — Вернуться на орбиту / Эвакуация';
      } else if (
        keyStates.some(
          (k) =>
            !k.activated &&
            Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 4.8 &&
            Math.abs(playerPos.y - k.y) < 3.6
        )
      ) {
        ctxHint = 'E — Активировать энергоключ';
      } else if (
        effectiveRelicPos &&
        relicUnlocked &&
        !relicCollected &&
        Math.hypot(playerPos.x - effectiveRelicPos.x, playerPos.z - effectiveRelicPos.z) < 5.6 &&
        Math.abs(playerPos.y - effectiveRelicPos.y) < 3.8
      ) {
        ctxHint = `E — Забрать реликвию «${planet.relicName}»`;
      } else if (planet.questType === 'safari_capture') {
        const nearSafari = safariList.find(
          (s) => !s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4
        );
        if (nearSafari) ctxHint = `E — Поймать: ${nearSafari.speciesName}`;
      }

      // Boss HUD: either Super-Boss OR alive Vault Mini-Boss / Base Commander when nearby!
      let bossHud: AdventureHudSnapshot['bossHud'] = null;
      if (advBoss && advBoss.alive) {
        bossHud = {
          name: advBoss.name,
          title: advBoss.roleBadgeRu,
          archetype: advBoss.archetype,
          roleBadgeRu: advBoss.roleBadgeRu,
          hp: Math.round(advBoss.hp),
          maxHp: Math.round(advBoss.maxHp),
          phase: advBoss.phase,
          maxPhases: advBoss.maxPhases,
          meleeShieldActive: advBoss.meleeShieldActive,
          warning: advBoss.castHint,
        };
      } else {
        const activeMiniBoss = enemies.find(
          (e) =>
            e.alive &&
            (e.isVaultMiniBoss || e.isCommander) &&
            Math.hypot(playerPos.x - e.x, playerPos.z - e.z) < 44
        );
        if (activeMiniBoss) {
          const ratio = activeMiniBoss.hp / Math.max(1, activeMiniBoss.maxHp);
          const shieldedByGen = activeMiniBoss.isCommander && hasActiveShieldGenerators();
          bossHud = {
            name: activeMiniBoss.name,
            title: shieldedByGen
              ? 'Уничтожьте энергогенераторы щита!'
              : activeMiniBoss.hasShield
                ? 'Щит и сплеш-атаки'
                : 'Усиленный командир',
            archetype: 'berserker_titan',
            roleBadgeRu: activeMiniBoss.isVaultMiniBoss ? 'Страж Хранилища' : 'Командир Цитадели',
            hp: Math.round(activeMiniBoss.hp),
            maxHp: Math.round(activeMiniBoss.maxHp),
            phase: ratio <= 0.5 ? 2 : 1,
            maxPhases: 2,
            meleeShieldActive: shieldedByGen,
            warning: shieldedByGen ? '⚡ Активны генераторы щита (-40% урона командиру)' : null,
          };
        }
      }

      const safariWaveHud = safariWaveState
        ? {
            waveNumber: safariWaveState.waveNumber,
            aliveCount: enemies.filter((e) => e.alive && e.isSafariWaveUnit).length,
            nextWaveInSec: Math.ceil(safariWaveState.nextWaveTimerSec),
            elitesKilled: safariWaveState.elitesKilled,
          }
        : null;

      const labyrinthMinimap =
        labyrinthLayout && labyrinthExplored
          ? buildLabyrinthMinimapSnapshot(
              labyrinthLayout,
              labyrinthExplored,
              playerPos.x,
              playerPos.z,
              playerYaw,
              collectedKeyIds
            )
          : null;

      return {
        planetName: planet.defaultPlanetName,
        planetTitle: isComplexLabyrinth ? `${planet.title} (15×15)` : planet.title,
        biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
        mechanicsTag: planet.mechanicsTag,
        gravity: planet.defaultGravity,
        difficulty: diff,
        isSkyWorld: Boolean(planet.isSkyWorld),
        isLabyrinth: isComplexLabyrinth,
        objectiveLabel: objLabel,
        objectiveProgress: objProg,
        objectiveTarget: objTarget,
        objectiveCompleted,
        nearDropship,
        distToDropship: distShip,
        contextHint: ctxHint,
        kills,
        planetConquered,
        relics: [...relics],
        capturedCreatures: [...capturedCreatures],
        bossHud,
        safariWaveHud,
        labyrinthMinimap,
      };
    },

    isObjectiveCompleted: () => objectiveCompleted,

    buildResultPayload(status, survivingSquad) {
      const waveBonus = safariWaveState
        ? computeSafariWaveBonusLoot(safariWaveState, diff)
        : { bonusDna: 0, bonusCredits: 0 };
      return buildAdventureResultPayload({
        mission,
        status,
        kills,
        objectiveCompleted,
        relics,
        capturedCreatures,
        planetConquered,
        survivingSquad,
        bonusDnaLoot: waveBonus.bonusDna,
        bonusCreditsLoot: waveBonus.bonusCredits,
        bossDefeated: bossDefeatedFlag,
      });
    },

    dispose() {
      scene.remove(group);
      dropshipRig.dispose();
      relicRig?.dispose();
      flagRig?.dispose();
      for (const p of propRigs) p.dispose();
      for (const k of keyStates) k.rig.dispose();
      for (const pl of plates) pl.rig.dispose();
      for (const t of turrets) t.rig.dispose();
      for (const e of enemies) e.dispose();
      for (const s of safariList) s.dispose();
      bossRig?.dispose();
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
      for (const tx of extraTexs) tx.dispose();
    },
  };
}
