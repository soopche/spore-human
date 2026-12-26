import * as THREE from 'three';
import {
  AdventurePlanetDefinition,
  getAdventurePlanetGroundHeightAt,
} from '../adventures/planetTypes';
import {
  BossAiState,
  BossDefinition,
  BossRuntimeState,
  createInitialBossState,
  hitTestBossBody,
  isJumpDodgingShockwave,
  stepBossAI,
} from '../core/bossSystem';
import { buildAdventureResultPayload } from '../core/adventureMode';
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
  gravity: number;
  difficulty: number;
  isSkyWorld: boolean;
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
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    state: BossAiState;
    warning: string | null;
  } | null;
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
  kind: 'enemy' | 'turret' | 'boss';
  x: number;
  y: number;
  z: number;
  dist: number;
}

export interface AdventureLayerCallbacks {
  showToast: (msg: string, dur?: number) => void;
  spawnParticles: (pos: THREE.Vector3, count: number, color: string, speed?: number, scale?: number) => void;
  spawnFloatingDamage: (pos: THREE.Vector3, text: string, color?: string) => void;
  damagePlayer: (damage: number, attackKind?: 'melee' | 'ranged') => void;
  damageAlly: (allyId: string, damage: number) => void;
  fireEnemyProjectile: (origin: THREE.Vector3, vel: THREE.Vector3, damage: number) => void;
  onHitConfirm: () => void;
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
  mesh: THREE.Mesh;
}

interface EnemyRuntime {
  id: string;
  name: string;
  isCommander: boolean;
  isRanged: boolean;
  isFlying: boolean;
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
  getGroundHeightAt: (x: number, z: number, refY?: number) => number;
  resolveWallCollision: (x: number, z: number, y: number, radius: number) => { x: number; z: number; collided: boolean };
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
    allies: AdventureAllyTargetRef[],
    visionHighlightRange: number
  ) => void;
  getHudSnapshot: (playerPos: THREE.Vector3) => AdventureHudSnapshot;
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
  const diffMult = 1 + (diff - 1) * 0.22;

  const groundTex = createGroundDetailTexture();
  extraTexs.push(groundTex);

  // 1) Planetary Surface or Sky Cloud Sea
  if (planet.isSkyWorld) {
    const cloudSeaGeo = new THREE.CircleGeometry(planet.arenaRadius + 95, 44);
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
    const groundGeo = new THREE.CircleGeometry(planet.arenaRadius + 64, 48);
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

    const pathGeo = new THREE.PlaneGeometry(6.4, 44);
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
    pathMesh.position.set(0, 0.03, 18);
    pathMesh.receiveShadow = true;
    group.add(pathMesh);
  }

  // 2) Elevated Platforms / Mesas / Floating Sky Islands
  const floatingSpireMat = new THREE.MeshStandardMaterial({
    color: planet.rockHex,
    roughness: 0.82,
    metalness: 0.14,
  });
  extraMats.push(floatingSpireMat);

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
      const topGeo = new THREE.CylinderGeometry(r, r * (plat.isFloatingIsland ? 0.84 : 1.06), plat.thickness, 22);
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

  // 3) Biome Environment Props
  const propRigs = planet.props.map((p) => {
    const rig = buildAlienEnvironmentProp(planet.biome, p.kind, p.scale);
    rig.root.position.set(p.x, p.y ?? 0, p.z);
    rig.root.rotation.y = p.rotY;
    group.add(rig.root);
    return rig;
  });

  // 4) Landing Dropship
  const dropshipRig: DropshipRig = buildDropshipRig(playerPrimaryColor, planet.accentHex);
  const shipY = planet.dropshipPos.y ?? 0;
  dropshipRig.root.position.set(planet.dropshipPos.x, shipY, planet.dropshipPos.z);
  group.add(dropshipRig.root);

  // 5) Walls (Labyrinth, Cover Pillars, or Destructible Fortress)
  const wallMat = new THREE.MeshStandardMaterial({
    color: planet.questType === 'base_assault' ? '#334155' : planet.rockHex,
    roughness: 0.72,
    metalness: planet.questType === 'base_assault' ? 0.45 : 0.15,
  });
  const gateMat = new THREE.MeshStandardMaterial({
    color: '#b45309',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.55,
  });
  extraMats.push(wallMat, gateMat);

  const walls: WallRuntime[] = planet.walls.map((w) => {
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
    return {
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
    };
  });

  // 6) Relic Vault
  let relicRig: RelicChestRig | null = null;
  if (planet.relicPos) {
    relicRig = buildRelicChestRig(planet.accentHex);
    relicRig.root.position.set(planet.relicPos.x, planet.relicPos.y ?? 0, planet.relicPos.z);
    group.add(relicRig.root);
  }

  // 7) Energy Keys
  const keyStates = planet.keys.map((k) => {
    const rig: EnergyKeyRig = buildEnergyKeyRig(k.hidden);
    rig.root.position.set(k.x, k.y ?? 0, k.z);
    group.add(rig.root);
    return { ...k, y: k.y ?? 0, activated: false, rig };
  });

  // 8) Hazard Traps
  const trapMatBase = new THREE.MeshStandardMaterial({
    color: planet.hazardHex,
    emissive: planet.hazardHex,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.55,
  });
  extraMats.push(trapMatBase);
  const traps = planet.traps.map((t) => {
    const geo = new THREE.CylinderGeometry(t.radius, t.radius, 0.14, 20);
    extraGeos.push(geo);
    const mat = trapMatBase.clone();
    extraMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    const ty = t.y ?? 0;
    mesh.position.set(t.x, ty + 0.08, t.z);
    group.add(mesh);
    return { ...t, y: ty, mesh, mat, active: false, hitCd: 0 };
  });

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
    return { ...t, y: t.y ?? 0, hp: maxHp, maxHp, destroyed: false, fireCd: 1.2 + Math.random() * 1.1, rig };
  });

  let flagRig: BaseFlagRig | null = null;
  if (planet.flagPos) {
    flagRig = buildBaseFlagRig('#ef4444');
    flagRig.root.position.set(planet.flagPos.x, planet.flagPos.y ?? 0, planet.flagPos.z);
    group.add(flagRig.root);
  }

  // 11) 3-Phase Super-Boss
  let bossState: BossRuntimeState | null = null;
  let bossRig: BossRig | null = null;
  let bossPhase3Triggered = false;
  if (planet.boss) {
    const bs = planet.boss;
    const bossDef: BossDefinition = {
      id: bs.templateId,
      name: `${bs.name} · ${planet.defaultPlanetName}`,
      title: bs.title,
      biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
      homeX: bs.homeX,
      homeZ: bs.homeZ,
      scale: Math.min(3.8, bs.baseScale + (diff - 1) * 0.08),
      maxHp: Math.round(bs.baseMaxHp * diffMult),
      armor: Math.round(bs.baseArmor + diff * 2),
      moveSpeed: 2.5 + diff * 0.08,
      aggroRadius: 36,
      leashRadius: 62,
      meleeDamage: Math.round(bs.baseMeleeDamage * diffMult),
      boulderDamage: Math.round(bs.baseBoulderDamage * diffMult),
      chargeDamage: Math.round(bs.baseChargeDamage * diffMult),
      boulderRadius: 4.8,
      chargeLength: 22,
      chargeWidth: 4.4,
      chargeSpeed: 14.5 + diff * 0.35,
      dnaReward: Math.round(140 * diffMult),
      xpReward: Math.round(200 * diffMult),
      primaryColor: bs.primaryColor,
      secondaryColor: bs.secondaryColor,
      accentColor: bs.accentColor,
      poiName: planet.title,
      dropPartId: 'special_shell_armor',
      dropPartLabel: planet.relicName,
    };
    bossState = createInitialBossState(bossDef);
    bossState.provoked = true;
    bossState.state = 'chase';
    bossRig = buildBossRig(bossDef);
    bossRig.root.position.set(bossState.x, 0, bossState.z);
    group.add(bossRig.root);
    group.add(bossRig.telegraphGroup);
  }

  // 12) Enemy Units
  const enemies: EnemyRuntime[] = planet.enemies.map((e) => {
    const archetype = e.isCommander
      ? 'colossus_predator'
      : e.isFlying
        ? 'sky_hunter'
        : e.isRanged
          ? 'spitter'
          : 'predator';
    const built = buildWildCreatureMesh(archetype, {
      primary: e.isCommander ? '#dc2626' : e.isFlying ? '#0284c7' : '#475569',
      secondary: e.isCommander ? '#facc15' : planet.hazardHex,
    });
    built.root.scale.setScalar(e.scale);
    const ey = e.y ?? 0;
    built.root.position.set(e.x, ey, e.z);
    group.add(built.root);
    const scaledHp = Math.round(e.hp * diffMult);
    return {
      id: e.id,
      name: e.name,
      isCommander: Boolean(e.isCommander),
      isRanged: Boolean(e.isRanged),
      isFlying: Boolean(e.isFlying),
      x: e.x,
      y: ey,
      baseY: ey,
      z: e.z,
      yaw: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      damage: Math.round(e.damage * diffMult),
      speed: e.isCommander ? 4.4 : e.isFlying ? 6.2 : e.isRanged ? 3.9 : 4.8,
      attackCd: 1.0,
      alive: true,
      hitFlash: 0,
      scale: e.scale,
      mesh: built.root,
      dispose: () => disposeObject3D(built.root),
    };
  });

  // 13) Safari Rare Creatures
  const safariList: SafariRuntime[] = planet.safariTargets.map((s, idx) => {
    const arch = idx === 0 ? 'grazer' : idx === 1 ? 'titan_grazer' : 'venom_stalker';
    const built = buildWildCreatureMesh(arch, {
      primary: s.accentColor,
      secondary: '#ffffff',
    });
    built.root.scale.setScalar(1.25);
    built.root.position.set(s.x, 0, s.z);
    group.add(built.root);

    const ringGeo = new THREE.TorusGeometry(1.5, 0.09, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: s.accentColor, transparent: true, opacity: 0.72 });
    extraGeos.push(ringGeo);
    extraMats.push(ringMat);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.set(s.x, 0.16, s.z);
    group.add(ringMesh);

    const scaledHp = Math.round(s.maxHp * diffMult);
    return {
      id: s.id,
      speciesName: s.speciesName,
      x: s.x,
      z: s.z,
      yaw: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      speed: s.speed,
      dazed: false,
      captured: false,
      wanderAngle: idx * 2.1,
      wanderTimer: 2.0,
      mesh: built.root,
      ringMesh,
      dispose: () => disposeObject3D(built.root),
    };
  });

  // Quest progression state
  let kills = 0;
  let objectiveCompleted = false;
  let relicUnlocked = false;
  let relicCollected = false;
  let planetConquered = false;
  const relics: string[] = [];
  const capturedCreatures: string[] = [];

  const markObjectiveComplete = (bannerMsg: string) => {
    if (objectiveCompleted) return;
    objectiveCompleted = true;
    soundEngine.play('pickup');
    cb.showToast(bannerMsg, 5.0);
  };

  const checkBaseAssaultVictory = () => {
    if (planet.questType !== 'base_assault' || objectiveCompleted) return;
    const commanderAlive = enemies.some((e) => e.isCommander && e.alive);
    const turretsAlive = turrets.filter((t) => !t.destroyed).length;
    if (!commanderAlive && turretsAlive === 0) {
      planetConquered = true;
      flagRig?.setConqueredColor(playerPrimaryColor);
      markObjectiveComplete('База захвачена! Флаг поднят — вернитесь к кораблю [E]!');
    }
  };

  const applyDamageToBoss = (dmg: number) => {
    if (!bossState || bossState.state === 'dead') return;
    bossState.hp = Math.max(0, bossState.hp - dmg);
    if (bossRig) bossRig.hitFlash = 1;
    cb.spawnFloatingDamage(new THREE.Vector3(bossState.x, 4.2, bossState.z), `-${dmg}`, '#facc15');
    cb.spawnParticles(new THREE.Vector3(bossState.x, 2.5, bossState.z), 8, planet.accentHex, 4.2, 0.9);
    cb.onHitConfirm();
    soundEngine.play('hit');
    if (bossState.hp <= 0) {
      bossState.state = 'dead';
      if (bossRig) {
        bossRig.root.visible = false;
        bossRig.telegraphGroup.visible = false;
      }
      kills += 1;
      if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
      markObjectiveComplete(`Супер-Босс повержен! Получена реликвия «${planet.relicName}»!`);
    }
  };

  const applyDamageToEnemy = (e: EnemyRuntime, dmg: number) => {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitFlash = 0.16;
    cb.spawnFloatingDamage(new THREE.Vector3(e.x, e.y + 1.8, e.z), `-${dmg}`, '#fb7185');
    cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.1, e.z), 7, '#fb7185', 3.8, 0.8);
    cb.onHitConfirm();
    soundEngine.play('hit');
    if (e.hp <= 0) {
      e.alive = false;
      e.mesh.visible = false;
      kills += 1;
      cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.1, e.z), 16, planet.accentHex, 5.2, 1.0);
      checkBaseAssaultVictory();
    }
  };

  const applyDamageToTurret = (t: (typeof turrets)[number], dmg: number) => {
    if (t.destroyed) return;
    t.hp -= dmg;
    t.rig.flashHit();
    cb.spawnFloatingDamage(new THREE.Vector3(t.x, t.y + 2.4, t.z), `-${dmg}`, '#fbbf24');
    cb.spawnParticles(new THREE.Vector3(t.x, t.y + 1.8, t.z), 8, '#f59e0b', 4.0, 0.85);
    cb.onHitConfirm();
    soundEngine.play('hit');
    if (t.hp <= 0) {
      t.destroyed = true;
      t.rig.setDestroyed(true);
      kills += 1;
      cb.showToast('Турель базы уничтожена!');
      checkBaseAssaultVictory();
    }
  };

  const applyDamageToSafari = (s: SafariRuntime, dmg: number) => {
    if (s.captured) return;
    s.hp = Math.max(Math.round(s.maxHp * 0.15), s.hp - dmg);
    cb.spawnFloatingDamage(new THREE.Vector3(s.x, 1.8, s.z), `-${dmg}`, '#38bdf8');
    cb.onHitConfirm();
    soundEngine.play('hit');
    if (!s.dazed && s.hp <= s.maxHp * 0.52) {
      s.dazed = true;
      cb.showToast(`${s.speciesName} ослаблен! Подойдите и нажмите [E] для захвата!`, 3.4);
    }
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
    for (const w of walls) {
      if (w.destroyed) continue;
      // Can fly cleanly OVER any labyrinth or fortress wall!
      if (y >= w.baseY + w.height - 0.35) continue;
      const minX = w.x - w.halfW - radius;
      const maxX = w.x + w.halfW + radius;
      const minZ = w.z - w.halfD - radius;
      const maxZ = w.z + w.halfD + radius;
      if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
        collided = true;
        const penL = Math.abs(rx - minX);
        const penR = Math.abs(maxX - rx);
        const penT = Math.abs(rz - minZ);
        const penB = Math.abs(maxZ - rz);
        const minPen = Math.min(penL, penR, penT, penB);
        if (minPen === penL) rx = minX;
        else if (minPen === penR) rx = maxX;
        else if (minPen === penT) rz = minZ;
        else rz = maxZ;
      }
    }
    const d = Math.hypot(rx, rz);
    if (d > planet.arenaRadius - 2) {
      const s = (planet.arenaRadius - 2) / d;
      rx *= s;
      rz *= s;
      collided = true;
    }
    return { x: rx, z: rz, collided };
  };

  return {
    planet,
    group,
    getGroundHeightAt: (x, z, refY) => getAdventurePlanetGroundHeightAt(planet, x, z, refY),
    resolveWallCollision,

    getAimTargetPoint(origin, dir, maxRange) {
      let bestPoint: THREE.Vector3 | null = null;
      let bestScore = Infinity;

      const consider = (tx: number, ty: number, tz: number, radiusBonus = 0) => {
        const dx = tx - origin.x;
        const dy = ty - origin.y;
        const dz = tz - origin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.2 || dist > maxRange) return;
        const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist;
        if (dot < 0.92) return;
        const anglePenalty = (1 - dot) * 45 - radiusBonus;
        const score = dist * 0.12 + anglePenalty;
        if (score < bestScore) {
          bestScore = score;
          bestPoint = new THREE.Vector3(tx, ty, tz);
        }
      };

      for (const e of enemies) {
        if (e.alive) consider(e.x, e.y + 1.15 * e.scale, e.z, 0.4);
      }
      for (const t of turrets) {
        if (!t.destroyed) consider(t.x, t.y + 1.9, t.z, 0.5);
      }
      for (const s of safariList) {
        if (!s.captured) consider(s.x, 1.1, s.z, 0.3);
      }
      if (bossState && bossState.state !== 'dead') {
        consider(bossState.x, 2.8, bossState.z, 1.2);
      }
      return bestPoint;
    },

    applyPlayerMeleeHit(playerPos, playerYaw, range, _coneDeg, damage) {
      let hitAny = false;
      const fwdX = Math.sin(playerYaw);
      const fwdZ = Math.cos(playerYaw);
      const reach = range + 1.3;

      for (const e of enemies) {
        if (!e.alive) continue;
        if (
          Math.hypot(e.x - playerPos.x, e.z - playerPos.z) <= reach + e.scale * 0.85 &&
          Math.abs(e.y - playerPos.y) <= 3.6
        ) {
          applyDamageToEnemy(e, damage);
          hitAny = true;
        }
      }
      for (const s of safariList) {
        if (s.captured) continue;
        if (Math.hypot(s.x - playerPos.x, s.z - playerPos.z) <= reach + 1.2) {
          applyDamageToSafari(s, damage);
          hitAny = true;
        }
      }
      for (const wSeg of walls) {
        if (!wSeg.destructible || wSeg.destroyed) continue;
        const dist = Math.hypot(wSeg.x - playerPos.x, wSeg.z - playerPos.z);
        if (dist <= reach + Math.max(wSeg.halfW, wSeg.halfD)) {
          wSeg.hp -= Math.round(damage * 1.35);
          cb.spawnFloatingDamage(new THREE.Vector3(wSeg.x, wSeg.height * 0.6, wSeg.z), `-${Math.round(damage * 1.35)}`, '#fbbf24');
          cb.onHitConfirm();
          soundEngine.play('hit');
          hitAny = true;
          if (wSeg.hp <= 0) {
            wSeg.destroyed = true;
            wSeg.mesh.visible = false;
            cb.showToast(wSeg.isGate ? 'Ворота базы пробиты!' : 'Секция стены разрушена!');
          }
        }
      }
      for (const t of turrets) {
        if (t.destroyed) continue;
        if (Math.hypot(t.x - playerPos.x, t.z - playerPos.z) <= reach + 2.1) {
          applyDamageToTurret(t, damage);
          hitAny = true;
        }
      }
      if (bossState && bossState.state !== 'dead') {
        if (
          hitTestBossBody(
            bossState,
            0,
            playerPos.x + fwdX * 2.2,
            playerPos.y + 1.4,
            playerPos.z + fwdZ * 2.2,
            2.8
          )
        ) {
          applyDamageToBoss(damage);
          hitAny = true;
        }
      }
      return hitAny;
    },

    testProjectileHit(pos, damage, fromPlayerOrAlly) {
      if (!fromPlayerOrAlly) return false;
      for (const e of enemies) {
        if (!e.alive) continue;
        const cy = e.y + 1.05 * e.scale;
        if (Math.hypot(e.x - pos.x, cy - pos.y, e.z - pos.z) < 1.75 * Math.max(0.95, e.scale)) {
          applyDamageToEnemy(e, damage);
          return true;
        }
      }
      for (const s of safariList) {
        if (s.captured) continue;
        if (Math.hypot(s.x - pos.x, 1.05 - pos.y, s.z - pos.z) < 1.9) {
          applyDamageToSafari(s, damage);
          return true;
        }
      }
      for (const t of turrets) {
        if (t.destroyed) continue;
        if (Math.hypot(t.x - pos.x, t.y + 1.6 - pos.y, t.z - pos.z) < 2.3) {
          applyDamageToTurret(t, damage);
          return true;
        }
      }
      for (const wSeg of walls) {
        if (wSeg.destroyed) continue;
        if (
          pos.y <= wSeg.baseY + wSeg.height + 0.4 &&
          Math.abs(pos.x - wSeg.x) <= wSeg.halfW + 0.45 &&
          Math.abs(pos.z - wSeg.z) <= wSeg.halfD + 0.45
        ) {
          if (wSeg.destructible) {
            wSeg.hp -= Math.round(damage * 1.15);
            cb.spawnFloatingDamage(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), `-${Math.round(damage * 1.15)}`, '#fbbf24');
            cb.onHitConfirm();
            soundEngine.play('hit');
            if (wSeg.hp <= 0) {
              wSeg.destroyed = true;
              wSeg.mesh.visible = false;
              cb.showToast(wSeg.isGate ? 'Ворота базы пробиты!' : 'Стена разрушена!');
            }
          }
          return true;
        }
      }
      if (bossState && bossState.state !== 'dead') {
        if (hitTestBossBody(bossState, 0, pos.x, pos.y, pos.z, 1.35)) {
          applyDamageToBoss(damage);
          return true;
        }
      }
      return false;
    },

    findNearestHostile(x, z, range) {
      let best: AdventureHostileTarget | null = null;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < range && (!best || d < best.dist)) {
          best = { id: e.id, kind: 'enemy', x: e.x, y: e.y, z: e.z, dist: d };
        }
      }
      for (const t of turrets) {
        if (t.destroyed) continue;
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < range && (!best || d < best.dist)) {
          best = { id: t.id, kind: 'turret', x: t.x, y: t.y, z: t.z, dist: d };
        }
      }
      if (bossState && bossState.state !== 'dead') {
        const d = Math.hypot(bossState.x - x, bossState.z - z);
        if (d < range + 14 && (!best || d < best.dist)) {
          best = { id: 'adventure_boss', kind: 'boss', x: bossState.x, y: 0, z: bossState.z, dist: d };
        }
      }
      return best;
    },

    damageHostileById(id, damage) {
      if (id === 'adventure_boss' && bossState && bossState.state !== 'dead') {
        applyDamageToBoss(damage);
        return true;
      }
      const enemy = enemies.find((e) => e.id === id && e.alive);
      if (enemy) {
        applyDamageToEnemy(enemy, damage);
        return true;
      }
      const turret = turrets.find((t) => t.id === id && !t.destroyed);
      if (turret) {
        applyDamageToTurret(turret, damage);
        return true;
      }
      return false;
    },

    tryInteract(playerPos) {
      // 1) Landing Dropship Evacuation / Orbit Return
      if (
        Math.hypot(playerPos.x - planet.dropshipPos.x, playerPos.z - planet.dropshipPos.z) < 10.0 &&
        Math.abs(playerPos.y - shipY) < 4.5
      ) {
        return {
          handled: true,
          evacuateStatus: objectiveCompleted ? 'victory' : 'evacuated',
        };
      }

      // 2) Energy Keys
      for (const k of keyStates) {
        if (
          !k.activated &&
          Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 4.8 &&
          Math.abs(playerPos.y - k.y) < 3.6
        ) {
          k.activated = true;
          k.rig.setActivated(true);
          soundEngine.play('pickup');
          cb.spawnParticles(new THREE.Vector3(k.x, k.y + 1.4, k.z), 18, '#38bdf8', 5.0, 1.0);
          const doneCount = keyStates.filter((x) => x.activated).length;
          if (doneCount >= keyStates.length) {
            relicUnlocked = true;
            relicRig?.setUnlocked(true);
            cb.showToast('Все 3 ключа активированы! Хранилище реликвии открыто!', 4.2);
          } else {
            cb.showToast(`${k.label} активирован (${doneCount}/${keyStates.length})`);
          }
          return { handled: true };
        }
      }

      // 3) Puzzle Plates manual activation fallback
      for (const p of plates) {
        if (
          !p.activated &&
          Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < p.radius + 2.0 &&
          Math.abs(playerPos.y - p.elevation) < 2.2
        ) {
          p.activated = true;
          p.rig.setActivated(true);
          soundEngine.play('pickup');
          const doneCount = plates.filter((x) => x.activated).length;
          if (doneCount >= plates.length) {
            relicUnlocked = true;
            relicRig?.setUnlocked(true);
            cb.showToast('Все 4 кристалла активны! Заберите реликвию в центре руин!', 4.2);
          } else {
            cb.showToast(`${p.label} активирован (${doneCount}/${plates.length})`);
          }
          return { handled: true };
        }
      }

      // 4) Relic Vault Collection
      if (
        planet.relicPos &&
        !relicCollected &&
        Math.hypot(playerPos.x - planet.relicPos.x, playerPos.z - planet.relicPos.z) < 5.6 &&
        Math.abs(playerPos.y - (planet.relicPos.y ?? 0)) < 3.8
      ) {
        if (!relicUnlocked) {
          cb.showToast('Щит хранилища ещё активен — выполните условие открытия!');
          return { handled: true };
        }
        relicCollected = true;
        relicRig?.setCollected(true);
        if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
        cb.spawnParticles(
          new THREE.Vector3(planet.relicPos.x, (planet.relicPos.y ?? 0) + 1.5, planet.relicPos.z),
          24,
          '#fbbf24',
          5.5,
          1.2
        );
        markObjectiveComplete(`Реликвия «${planet.relicName}» получена! Вернитесь к кораблю [E]!`);
        return { handled: true };
      }

      // 5) Safari Rare Creature Capture
      for (const s of safariList) {
        if (s.captured) continue;
        if (Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4) {
          s.captured = true;
          s.mesh.visible = false;
          s.ringMesh.visible = false;
          capturedCreatures.push(s.speciesName);
          soundEngine.play('pickup');
          cb.spawnParticles(new THREE.Vector3(s.x, 1.4, s.z), 20, '#34d399', 5.2, 1.1);
          if (capturedCreatures.length >= safariList.length) {
            markObjectiveComplete('Все 3 редких существа пойманы! Вернитесь к кораблю [E]!');
          } else {
            cb.showToast(
              `Образец «${s.speciesName}» телепортирован на корабль (${capturedCreatures.length}/${safariList.length})!`
            );
          }
          return { handled: true };
        }
      }

      return { handled: false };
    },

    update(dt, elapsed, playerPos, allies, visionHighlightRange) {
      dropshipRig.update(elapsed, objectiveCompleted);
      relicRig?.update(elapsed);
      flagRig?.update(elapsed);

      // Energy Keys vision highlight
      for (const k of keyStates) {
        const dist = Math.hypot(playerPos.x - k.x, playerPos.z - k.z);
        const spotted = !k.hidden || dist <= visionHighlightRange || playerPos.y > k.y + 4.0;
        k.rig.setHighlighted(spotted);
        k.rig.update(elapsed);
      }

      // Hazard Traps
      for (const trap of traps) {
        trap.hitCd = Math.max(0, trap.hitCd - dt);
        const phase = ((elapsed + trap.phaseOffset) % trap.cycleSec) / trap.cycleSec;
        trap.active = phase > 0.58;
        trap.mat.opacity = trap.active ? 0.86 : 0.2;
        trap.mat.emissiveIntensity = trap.active ? 2.1 : 0.35;
        if (
          trap.active &&
          trap.hitCd <= 0 &&
          Math.abs(playerPos.y - trap.y) < 0.85 &&
          Math.hypot(playerPos.x - trap.x, playerPos.z - trap.z) <= trap.radius
        ) {
          trap.hitCd = 1.0;
          cb.damagePlayer(18, 'melee');
        }
      }

      // Puzzle Plates (auto-activate when hero OR any living ally stands on them!)
      for (const p of plates) {
        p.rig.update(elapsed);
        if (!p.activated) {
          const playerOn =
            Math.hypot(playerPos.x - p.x, playerPos.z - p.z) <= p.radius &&
            Math.abs(playerPos.y - p.elevation) <= 1.5;
          const allyOn = allies.some(
            (a) =>
              a.recruited &&
              a.reviveTimer <= 0 &&
              Math.hypot(a.pos.x - p.x, a.pos.z - p.z) <= p.radius + 0.7 &&
              Math.abs(a.pos.y - p.elevation) <= 1.8
          );
          if (playerOn || allyOn) {
            p.activated = true;
            p.rig.setActivated(true);
            soundEngine.play('pickup');
            const activeCount = plates.filter((x) => x.activated).length;
            if (activeCount >= plates.length) {
              relicUnlocked = true;
              relicRig?.setUnlocked(true);
              cb.showToast('Все 4 энергоплиты активированы! Хранилище реликвии открыто!', 4.2);
            } else {
              cb.showToast(`${p.label} активирован (${activeCount}/${plates.length})`);
            }
          }
        }
      }

      // Enemy Garrison / Sky Guardian AI
      for (const e of enemies) {
        if (!e.alive) continue;
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.hitFlash = Math.max(0, e.hitFlash - dt);

        const distP = Math.hypot(playerPos.x - e.x, playerPos.z - e.z);
        let tx = playerPos.x;
        let ty = playerPos.y;
        let tz = playerPos.z;
        let targetAlly: AdventureAllyTargetRef | null = null;
        let minD = distP;
        for (const a of allies) {
          if (!a.recruited || a.reviveTimer > 0) continue;
          const da = Math.hypot(a.pos.x - e.x, a.pos.z - e.z);
          if (da < minD - 1.5) {
            minD = da;
            tx = a.pos.x;
            ty = a.pos.y;
            tz = a.pos.z;
            targetAlly = a;
          }
        }

        if (minD < 34) {
          const edx = tx - e.x;
          const edz = tz - e.z;
          e.yaw = Math.atan2(edx, edz);
          const desiredDist = e.isRanged ? 14.0 : 2.6;
          if (minD > desiredDist) {
            const nx = e.x + (edx / Math.max(0.01, minD)) * e.speed * dt;
            const nz = e.z + (edz / Math.max(0.01, minD)) * e.speed * dt;
            if (e.isFlying) {
              e.x = nx;
              e.z = nz;
            } else {
              const moved = resolveWallCollision(nx, nz, e.y, 0.85);
              // Don't let grounded enemies walk off sky islands into the void
              const nextFloor = getAdventurePlanetGroundHeightAt(planet, moved.x, moved.z, e.y);
              if (!planet.isSkyWorld || nextFloor > (planet.voidFloorY ?? -14) + 2) {
                e.x = moved.x;
                e.z = moved.z;
                e.y = nextFloor;
              }
            }
          }
          if (e.isFlying) {
            const desiredY = Math.max(e.baseY, ty + 2.4) + Math.sin(elapsed * 3.1 + e.x) * 0.45;
            e.y += (desiredY - e.y) * Math.min(1, dt * 3.2);
          }

          if (minD <= desiredDist + 2.0 && e.attackCd <= 0) {
            e.attackCd = e.isRanged ? 1.85 : 1.25;
            if (e.isRanged) {
              const origin = new THREE.Vector3(e.x, e.y + 1.35, e.z);
              const dir = new THREE.Vector3(tx - e.x, ty + 1.0 - origin.y, tz - e.z).normalize();
              cb.fireEnemyProjectile(origin, dir.multiplyScalar(27), e.damage);
            } else if (targetAlly) {
              cb.damageAlly(targetAlly.id, e.damage);
            } else if (Math.abs(playerPos.y - e.y) < 3.2) {
              cb.damagePlayer(e.damage, 'melee');
            }
          }
        }
        e.mesh.position.set(e.x, e.y, e.z);
        e.mesh.rotation.y = e.yaw;
      }

      // Defense Turrets
      for (const t of turrets) {
        t.rig.update(dt, elapsed);
        if (t.destroyed) continue;
        t.fireCd = Math.max(0, t.fireCd - dt);
        const dist = Math.hypot(playerPos.x - t.x, playerPos.z - t.z);
        if (dist <= t.fireRange) {
          t.rig.headGroup.rotation.y = Math.atan2(playerPos.x - t.x, playerPos.z - t.z);
          if (t.fireCd <= 0) {
            t.fireCd = 2.05;
            const origin = new THREE.Vector3(t.x, t.y + 2.35, t.z);
            const dir = new THREE.Vector3(
              playerPos.x - t.x,
              playerPos.y + 1.0 - origin.y,
              playerPos.z - t.z
            ).normalize();
            cb.fireEnemyProjectile(origin, dir.multiplyScalar(31), Math.round(14 + diff * 2.4));
          }
        }
      }

      // Safari Rare Creatures AI
      for (const s of safariList) {
        if (s.captured) continue;
        s.wanderTimer -= dt;
        const distP = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
        let moveAngle = s.wanderAngle;
        let spd = s.dazed ? s.speed * 0.28 : s.speed * 0.45;
        if (!s.dazed && distP < 16) {
          moveAngle = Math.atan2(s.x - playerPos.x, s.z - playerPos.z);
          spd = s.speed;
        } else if (s.wanderTimer <= 0) {
          s.wanderTimer = 2.4 + Math.random() * 2.0;
          s.wanderAngle += (Math.random() - 0.5) * 2.2;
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
        s.mesh.position.set(s.x, 0, s.z);
        s.mesh.rotation.y = s.yaw;
        s.ringMesh.position.set(s.x, 0.16, s.z);
        s.ringMesh.scale.setScalar(s.dazed ? 1.25 + Math.sin(elapsed * 6) * 0.15 : 1.0);
      }

      // 3-Phase Super-Boss AI
      if (bossState && bossRig && bossState.state !== 'dead') {
        const hpFrac = bossState.hp / Math.max(1, bossState.maxHp);
        if (!bossPhase3Triggered && hpFrac <= 0.33) {
          bossPhase3Triggered = true;
          bossState.damageMult = 1.28;
          cb.showToast('ФАЗА 3! Супер-Босс в ярости — ускоренные атаки!', 3.6);
        }
        const stepDt = bossPhase3Triggered ? dt * 1.24 : dt;
        const tickOut = stepBossAI(bossState, stepDt, playerPos.x, playerPos.z, true);
        if (tickOut.boulderImpact) {
          const b = tickOut.boulderImpact;
          if (Math.hypot(playerPos.x - b.x, playerPos.z - b.z) <= b.radius + 0.6 && playerPos.y < 3.0) {
            cb.damagePlayer(b.damage, 'ranged');
          }
        }
        if (tickOut.shockwaveImpact) {
          const sw = tickOut.shockwaveImpact;
          if (
            !isJumpDodgingShockwave(playerPos.y) &&
            Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) <= sw.radius
          ) {
            cb.damagePlayer(sw.damage, 'melee');
          }
        }
        if (tickOut.barrageImpact) {
          for (const pt of tickOut.barrageImpact.points) {
            if (Math.hypot(playerPos.x - pt.x, playerPos.z - pt.z) <= pt.radius + 0.5 && playerPos.y < 3.0) {
              cb.damagePlayer(tickOut.barrageImpact.damage, 'ranged');
              break;
            }
          }
        }
        if (tickOut.meleeStrike) {
          const ms = tickOut.meleeStrike;
          if (Math.hypot(playerPos.x - ms.x, playerPos.z - ms.z) <= ms.range && playerPos.y < 3.5) {
            cb.damagePlayer(ms.damage, 'melee');
          }
        }
        if (tickOut.chargeHitCheck && !bossState.chargeHitDone) {
          const ch = tickOut.chargeHitCheck;
          if (Math.hypot(playerPos.x - ch.x, playerPos.z - ch.z) <= ch.radius + 0.9 && playerPos.y < 3.2) {
            bossState.chargeHitDone = true;
            cb.damagePlayer(ch.damage, 'melee');
          }
        }
        bossRig.update(bossState, elapsed, dt);
        // Ground Super-Boss & telegraphs cleanly on flat y = 0 adventure floor
        bossRig.root.position.y = 0;
        bossRig.boulderRingGroup.position.y = 0.16;
        bossRig.shockwaveRingGroup.position.y = 0.17;
        bossRig.chargeLaneGroup.position.y = 0.18;
        for (const bg of bossRig.barrageRingGroups) bg.position.y = 0.16;
      }
    },

    getHudSnapshot(playerPos) {
      const distShip = Math.round(
        Math.hypot(playerPos.x - planet.dropshipPos.x, playerPos.z - planet.dropshipPos.z)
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
        const destroyedT = turrets.filter((t) => t.destroyed).length;
        const cmdDead = enemies.some((e) => e.isCommander && !e.alive) ? 1 : 0;
        objProg = destroyedT + cmdDead;
        objTarget = turrets.length + 1;
        objLabel = planetConquered
          ? 'Планета захвачена · К кораблю [E]'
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
        planet.relicPos &&
        relicUnlocked &&
        !relicCollected &&
        Math.hypot(playerPos.x - planet.relicPos.x, playerPos.z - planet.relicPos.z) < 5.6 &&
        Math.abs(playerPos.y - (planet.relicPos.y ?? 0)) < 3.8
      ) {
        ctxHint = `E — Забрать реликвию «${planet.relicName}»`;
      } else if (planet.questType === 'safari_capture') {
        const nearSafari = safariList.find(
          (s) => !s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4
        );
        if (nearSafari) ctxHint = `E — Поймать: ${nearSafari.speciesName}`;
      }

      const bossHpFrac = bossState ? bossState.hp / Math.max(1, bossState.maxHp) : 0;
      const bossPhase: 1 | 2 | 3 = bossHpFrac <= 0.33 ? 3 : bossHpFrac <= 0.66 ? 2 : 1;
      const bossWarning =
        bossState?.state === 'telegraph_shockwave'
          ? 'УДАРНАЯ ВОЛНА — ПРЫГАЙТЕ!'
          : bossState?.state === 'telegraph_charge'
            ? 'ТАРАН — УКЛОНЯЙТЕСЬ В СТОРОНУ!'
            : bossState?.state === 'telegraph_barrage'
              ? 'ЗАЛП ПО 3 ЗОНАМ!'
              : bossState?.state === 'telegraph_boulder'
                ? 'УДАР ПО ЗОНЕ!'
                : null;

      return {
        planetName: planet.defaultPlanetName,
        planetTitle: planet.title,
        biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
        gravity: planet.defaultGravity,
        difficulty: diff,
        isSkyWorld: Boolean(planet.isSkyWorld),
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
        bossHud:
          bossState && bossState.state !== 'dead'
            ? {
                name: bossState.def.name,
                title: bossState.def.title,
                hp: Math.round(bossState.hp),
                maxHp: Math.round(bossState.maxHp),
                phase: bossPhase,
                state: bossState.state,
                warning: bossWarning,
              }
            : null,
      };
    },

    isObjectiveCompleted: () => objectiveCompleted,

    buildResultPayload(status, survivingSquad) {
      return buildAdventureResultPayload({
        mission,
        status,
        kills,
        objectiveCompleted,
        relics,
        capturedCreatures,
        planetConquered,
        survivingSquad,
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
