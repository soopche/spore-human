import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CheckCircle2,
  Compass,
  Flag,
  Pause,
  Play,
  Rocket,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BossAiState,
  BossRuntimeState,
  createInitialBossState,
  hitTestBossBody,
  isJumpDodgingShockwave,
  stepBossAI,
} from '../core/bossSystem';
import {
  activateGuardShield,
  createGuardShieldState,
  isGuardShieldActive,
  tickGuardShield,
} from '../core/combatSystem';
import {
  ADVENTURE_BIOME_CONFIGS,
  ADVENTURE_QUEST_META,
  buildAdventureResultPayload,
  buildAdventureTempSave,
  computeAdventureGravityPhysics,
  generateAdventureArenaLayout,
} from '../core/adventureMode';
import {
  AdventureResultStatus,
  AdventureToSpaceResult,
  SpaceToAdventureMission,
  Stage2SquadExportItem,
  buildAdventureResultUrl,
  clearAdventureSession,
} from '../core/spaceBridge';
import { WEAPONS_BY_ID } from '../core/partsCatalog';
import { computeCreatureStats, stepFlightExhaustion } from '../core/stats';
import { computeVisionProfile } from '../core/visionSystem';
import { MqttRoomClient, MqttRoomStatusSnapshot } from '../net/mqttRoom';
import { soundEngine } from '../three/audio';
import { BossRig, buildBossRig } from '../three/bossMesh';
import { CreatureRig, buildCreatureRig, buildWildCreatureMesh } from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createGroundDetailTexture,
  createStandardRenderer,
  detectSoftwareGl,
  startPacedLoop,
} from '../three/glUtils';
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
  buildEnergyKeyRig,
  buildPuzzlePlateRig,
  buildRelicChestRig,
  buildEnemyTurretRig,
} from '../three/adventureProps';

interface AdventureSceneProps {
  mission: SpaceToAdventureMission;
  mqttClient?: MqttRoomClient | null;
  mqttStatus?: MqttRoomStatusSnapshot | null;
  onExitLocalDevTest?: () => void;
}

interface AdventureHudState {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  isFlying: boolean;
  guardActiveSec: number;
  guardCooldownSec: number;
  weaponMode: 'melee' | 'ranged';
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  objectiveCompleted: boolean;
  nearDropship: boolean;
  contextHint: string | null;
  toast: string | null;
  kills: number;
  squadCommand: 'follow' | 'attack' | 'hold';
  squadAliveCount: number;
  squadTotalCount: number;
  distToDropship: number;
  bossHud: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    state: BossAiState;
    warning: string | null;
  } | null;
  capturedCreatures: string[];
  relics: string[];
  planetConquered: boolean;
}

interface AdventureEnemyRuntime {
  id: string;
  name: string;
  isCommander: boolean;
  isRanged: boolean;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackCd: number;
  alive: boolean;
  hitFlash: number;
  mesh: THREE.Group;
  dispose: () => void;
}

interface AdventureSafariRuntime {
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

interface AdventureAllyRuntime {
  meta: Stage2SquadExportItem;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  attackCd: number;
  rig: CreatureRig;
}

interface AdventureWallRuntime {
  id: string;
  x: number;
  z: number;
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

interface AdventureProjectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  fromPlayer: boolean;
  mesh: THREE.Mesh;
}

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

export const AdventureScene: React.FC<AdventureSceneProps> = ({
  mission,
  mqttClient = null,
  mqttStatus = null,
  onExitLocalDevTest,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Build isolated temporary save (NEVER written to localStorage!)
  const tempSave = useMemo(() => buildAdventureTempSave(mission), [mission]);
  const metrics = useMemo(
    () =>
      computeCreatureStats(
        tempSave.parts,
        tempSave.diet,
        tempSave.progression.bonusStats,
        tempSave.posture,
        tempSave.internalOrgans
      ),
    [tempSave]
  );
  const vision = useMemo(
    () =>
      computeVisionProfile({
        parts: tempSave.parts,
        intellect: tempSave.stats.intellect,
        eraIndex: 6,
        timeOfDay: 0.45,
        isUnderwater: false,
        nearCampLight: false,
        rangedSkillLevel: tempSave.skills.ranged.level,
      }),
    [tempSave]
  );
  const gravityPhys = useMemo(() => computeAdventureGravityPhysics(mission.gravity), [mission.gravity]);
  const biomeCfg = ADVENTURE_BIOME_CONFIGS[mission.biome];
  const questMeta = ADVENTURE_QUEST_META[mission.questType];

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [outcome, setOutcome] = useState<{
    status: AdventureResultStatus;
    result: AdventureToSpaceResult;
    returnHref: string;
  } | null>(null);
  const outcomeRef = useRef<typeof outcome>(null);
  outcomeRef.current = outcome;

  const [hud, setHud] = useState<AdventureHudState>({
    hp: metrics.derived.maxHp,
    maxHp: metrics.derived.maxHp,
    stamina: metrics.derived.maxStamina,
    maxStamina: metrics.derived.maxStamina,
    isFlying: false,
    guardActiveSec: 0,
    guardCooldownSec: 0,
    weaponMode: 'melee',
    objectiveLabel: questMeta.shortGoal,
    objectiveProgress: 0,
    objectiveTarget: 1,
    objectiveCompleted: false,
    nearDropship: true,
    contextHint: 'E — Вернуться на орбиту / Эвакуация',
    toast: `Высадка на планету ${mission.planetName} (${biomeCfg.label} · ${mission.gravity.toFixed(2)}g)`,
    kills: 0,
    squadCommand: 'follow',
    squadAliveCount: mission.squad.length,
    squadTotalCount: mission.squad.length,
    distToDropship: 12,
    bossHud: null,
    capturedCreatures: [],
    relics: [],
    planetConquered: false,
  });

  const actionsRef = useRef<{
    triggerInteract: () => void;
    triggerEvacuateNow: (forcedStatus?: AdventureResultStatus) => void;
    setSquadCommand: (cmd: 'follow' | 'attack' | 'hold') => void;
    triggerGuard: () => void;
  }>({
    triggerInteract: () => {},
    triggerEvacuateNow: () => {},
    setSquadCommand: () => {},
    triggerGuard: () => {},
  });

  useEffect(() => {
    document.body.dataset.state = outcome ? 'gameover' : paused ? 'paused' : 'playing';
    document.body.dataset.mode = 'adventure';
    return () => {
      delete document.body.dataset.mode;
    };
  }, [paused, outcome]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStandardRenderer(container, isSoftwareGl);
    const scene = new THREE.Scene();
    const envTex = applyStudioEnvironment(renderer, scene);

    const skyCol = new THREE.Color(mission.skyColor || biomeCfg.defaultSkyHex);
    scene.background = skyCol;
    scene.fog = new THREE.FogExp2(biomeCfg.fogHex, isSoftwareGl ? 0.0085 : 0.0092);

    const camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      Math.max(180, vision.cameraFar)
    );

    // Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(biomeCfg.hemiSkyHex, biomeCfg.hemiGroundHex, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(biomeCfg.sunHex, 1.75);
    sunLight.position.set(42, 68, 34);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -68;
      sunLight.shadow.camera.right = 68;
      sunLight.shadow.camera.top = 68;
      sunLight.shadow.camera.bottom = -68;
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 160;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const extraGeos: THREE.BufferGeometry[] = [];
    const extraMats: THREE.Material[] = [];
    const extraTexs: THREE.Texture[] = [];

    // Deterministic Planetary Arena Layout
    const layout = generateAdventureArenaLayout(mission);

    // Textured Planetary Ground Disc (extended beyond playable radius so no void edge!)
    const groundTex = createGroundDetailTexture();
    extraTexs.push(groundTex);
    const groundGeo = new THREE.CircleGeometry(layout.arenaRadius + 56, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: biomeCfg.groundHex,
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
    scene.add(groundMesh);

    // Central arena emblem / road path from dropship to center landmark
    const pathGeo = new THREE.PlaneGeometry(6.4, 44);
    const pathMat = new THREE.MeshStandardMaterial({
      color: biomeCfg.groundAltHex,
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
    scene.add(pathMesh);

    // Biome Environment Props
    const propRigs = layout.props.map((p) => {
      const rig = buildAlienEnvironmentProp(mission.biome, p.kind, p.scale);
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.rotY;
      scene.add(rig.root);
      return rig;
    });

    // Player Landing Dropship at (0, 42)
    const dropshipRig: DropshipRig = buildDropshipRig(
      tempSave.appearance.primaryColor,
      biomeCfg.accentHex
    );
    dropshipRig.root.position.set(layout.dropshipPos.x, 0, layout.dropshipPos.z);
    scene.add(dropshipRig.root);

    // Walls (Labyrinth, Cover Pillars, or Base Assault Fortifications)
    const wallMat = new THREE.MeshStandardMaterial({
      color: mission.questType === 'base_assault' ? '#334155' : biomeCfg.rockHex,
      roughness: 0.72,
      metalness: mission.questType === 'base_assault' ? 0.45 : 0.15,
    });
    const gateMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.55,
    });
    extraMats.push(wallMat, gateMat);

    const wallRuntimes: AdventureWallRuntime[] = layout.walls.map((w) => {
      const geo = new THREE.BoxGeometry(w.width, w.height, w.depth);
      extraGeos.push(geo);
      const mesh = new THREE.Mesh(geo, w.isGate ? gateMat.clone() : w.destructible ? wallMat.clone() : wallMat);
      if (w.destructible) extraMats.push(mesh.material as THREE.Material);
      mesh.position.set(w.x, w.height * 0.5, w.z);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return {
        id: w.id,
        x: w.x,
        z: w.z,
        halfW: w.width * 0.5,
        halfD: w.depth * 0.5,
        height: w.height,
        destructible: Boolean(w.destructible),
        isGate: Boolean(w.isGate),
        hp: w.maxHp ?? 300,
        maxHp: w.maxHp ?? 300,
        destroyed: false,
        mesh,
      };
    });

    // Relic Chest (for labyrinth & puzzle_ruins)
    let relicRig: RelicChestRig | null = null;
    if (layout.relicPos) {
      relicRig = buildRelicChestRig(biomeCfg.accentHex);
      relicRig.root.position.set(layout.relicPos.x, 0, layout.relicPos.z);
      scene.add(relicRig.root);
    }

    // Labyrinth Energy Keys
    const keyStates = layout.keys.map((k) => {
      const rig: EnergyKeyRig = buildEnergyKeyRig(k.hidden);
      rig.root.position.set(k.x, 0, k.z);
      scene.add(rig.root);
      return { ...k, activated: false, rig };
    });

    // Labyrinth Floor Hazard Traps
    const trapMat = new THREE.MeshStandardMaterial({
      color: biomeCfg.hazardHex,
      emissive: biomeCfg.hazardHex,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.55,
    });
    extraMats.push(trapMat);
    const trapStates = layout.traps.map((t) => {
      const geo = new THREE.CylinderGeometry(t.radius, t.radius, 0.12, 20);
      extraGeos.push(geo);
      const mat = trapMat.clone();
      extraMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(t.x, 0.08, t.z);
      scene.add(mesh);
      return { ...t, mesh, mat, active: false, hitCd: 0 };
    });

    // Puzzle Ruins Pressure Plates
    const plateStates = layout.puzzlePlates.map((p) => {
      const rig: PuzzlePlateRig = buildPuzzlePlateRig(p.elevation, p.radius);
      rig.root.position.set(p.x, 0, p.z);
      scene.add(rig.root);
      return { ...p, activated: false, rig };
    });

    // Base Assault Turrets & Conquest Flag
    const turretStates = layout.turrets.map((t) => {
      const rig: TurretRig = buildEnemyTurretRig('#ef4444');
      rig.root.position.set(t.x, 0, t.z);
      scene.add(rig.root);
      return { ...t, maxHp: t.hp, destroyed: false, fireCd: 1.2 + Math.random() * 1.1, rig };
    });

    let flagRig: BaseFlagRig | null = null;
    if (layout.flagPos) {
      flagRig = buildBaseFlagRig('#ef4444');
      flagRig.root.position.set(layout.flagPos.x, 0, layout.flagPos.z);
      scene.add(flagRig.root);
    }

    // Super-Boss (using existing bossSystem.ts + bossMesh.ts, enhanced to 3 phases!)
    let bossState: BossRuntimeState | null = null;
    let bossRig: BossRig | null = null;
    let bossPhase3Triggered = false;
    if (layout.superBossDef) {
      bossState = createInitialBossState(layout.superBossDef);
      bossState.provoked = true;
      bossState.state = 'chase';
      bossRig = buildBossRig(layout.superBossDef);
      bossRig.root.position.set(bossState.x, 0, bossState.z);
      scene.add(bossRig.root);
      scene.add(bossRig.telegraphGroup);
    }

    // Enemy Units
    const enemies: AdventureEnemyRuntime[] = layout.enemies.map((e) => {
      const built = buildWildCreatureMesh(
        e.isCommander ? 'colossus_predator' : e.isRanged ? 'spitter' : 'predator',
        {
          primary: e.isCommander ? '#dc2626' : '#475569',
          secondary: e.isCommander ? '#facc15' : biomeCfg.hazardHex,
        }
      );
      built.root.scale.setScalar(e.scale);
      built.root.position.set(e.x, 0, e.z);
      scene.add(built.root);
      return {
        id: e.id,
        name: e.name,
        isCommander: Boolean(e.isCommander),
        isRanged: Boolean(e.isRanged),
        x: e.x,
        z: e.z,
        yaw: 0,
        hp: e.hp,
        maxHp: e.hp,
        damage: e.damage,
        speed: e.isCommander ? 4.4 : e.isRanged ? 3.8 : 4.8,
        attackCd: 1.1,
        alive: true,
        hitFlash: 0,
        mesh: built.root,
        dispose: () => disposeObject3D(built.root),
      };
    });

    // Safari Rare Creatures
    const safariList: AdventureSafariRuntime[] = layout.safariTargets.map((s, idx) => {
      const arch = idx === 0 ? 'grazer' : idx === 1 ? 'titan_grazer' : 'venom_stalker';
      const built = buildWildCreatureMesh(arch, {
        primary: s.accentColor,
        secondary: '#ffffff',
      });
      built.root.scale.setScalar(1.25);
      built.root.position.set(s.x, 0, s.z);
      scene.add(built.root);

      const ringGeo = new THREE.TorusGeometry(1.5, 0.09, 8, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: s.accentColor, transparent: true, opacity: 0.72 });
      extraGeos.push(ringGeo);
      extraMats.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.set(s.x, 0.16, s.z);
      scene.add(ringMesh);

      return {
        id: s.id,
        speciesName: s.speciesName,
        x: s.x,
        z: s.z,
        yaw: 0,
        hp: s.maxHp,
        maxHp: s.maxHp,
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

    // Player 3D Creature Rig (built from mission.hero parts & appearance!)
    const playerRig = buildCreatureRig(tempSave.palette, tempSave.parts, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      includeContactShadow: true,
      meleeWeaponId: 'melee_energy_blade',
      rangedWeaponId: 'ranged_plasma',
      posture: tempSave.posture,
      bodyPose: tempSave.bodyPose,
      eraGearIndex: 6,
    });
    scene.add(playerRig.root);

    // Restored Player Squad & Commander from mission.squad
    const allies: AdventureAllyRuntime[] = mission.squad.map((m, idx) => {
      const allyPalette = {
        ...tempSave.palette,
        primary: m.customColor || tempSave.palette.primary,
      };
      const isRangedAllyRole = m.role === 'archer' || m.role === 'flier';
      const allyRig = buildCreatureRig(allyPalette, tempSave.parts, {
        maxAnisotropy: 2,
        includeContactShadow: true,
        meleeWeaponId: isRangedAllyRole ? 'melee_claws' : 'melee_energy_blade',
        rangedWeaponId: isRangedAllyRole ? 'ranged_plasma' : 'ranged_stone',
        posture: tempSave.posture,
        bodyPose: tempSave.bodyPose,
        eraGearIndex: 6,
        squadRole: m.role,
        factionBannerColor: m.isCommander ? '#f59e0b' : undefined,
      });
      const allyScale = m.isCommander ? 1.24 : m.role === 'gatherer' ? 0.78 : m.role === 'archer' ? 0.9 : 1.02;
      allyRig.root.scale.setScalar(allyScale);
      const angle = (idx / Math.max(1, mission.squad.length)) * Math.PI * 2;
      const ax = layout.playerSpawn.x + Math.cos(angle) * 4.5;
      const az = layout.playerSpawn.z + 2.5 + Math.sin(angle) * 3.0;
      allyRig.root.position.set(ax, 0, az);
      scene.add(allyRig.root);
      return {
        meta: m,
        x: ax,
        z: az,
        yaw: Math.PI,
        hp: m.maxHp,
        maxHp: m.maxHp,
        alive: true,
        attackCd: 0.6,
        rig: allyRig,
      };
    });

    // Shared projectile geometry
    const projGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const playerProjMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const enemyProjMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
    extraGeos.push(projGeo);
    extraMats.push(playerProjMat, enemyProjMat);
    const projectiles: AdventureProjectile[] = [];

    // Simulation state
    const playerPos = new THREE.Vector3(layout.playerSpawn.x, 0, layout.playerSpawn.z);
    let playerVy = 0;
    let playerYaw = layout.playerSpawn.yaw;
    let camYaw = layout.playerSpawn.yaw;
    let camPitch = 0.28;
    let playerHp = metrics.derived.maxHp;
    let playerStamina = metrics.derived.maxStamina;
    let isFlying = false;
    let flightFallLocked = false;
    let lastSpacePressAt = 0;
    let guardState = createGuardShieldState();
    let attackCd = 0;
    let attackAnimTimer = 0;
    let weaponMode: 'melee' | 'ranged' = 'melee';
    let squadCommand: 'follow' | 'attack' | 'hold' = 'follow';
    let kills = 0;
    let objectiveCompleted = false;
    let relicUnlocked = false;
    let relicCollected = false;
    let planetConquered = false;
    const relics: string[] = [];
    const capturedCreatures: string[] = [];
    let toastText: string | null = `Высадка: ${mission.planetName} (${biomeCfg.label} · ${mission.gravity.toFixed(2)}g)`;
    let toastTimer = 4.2;
    let trauma = 0;
    let isAiming = false;
    let hudSyncTimer = 0.2;

    const showToast = (msg: string, dur = 3.2) => {
      toastText = msg;
      toastTimer = dur;
    };

    const spawnProjectile = (
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      speed: number,
      damage: number,
      fromPlayer: boolean
    ) => {
      const len = Math.max(0.001, Math.hypot(dx, dy, dz));
      const mesh = new THREE.Mesh(projGeo, fromPlayer ? playerProjMat : enemyProjMat);
      mesh.position.set(ox, oy, oz);
      scene.add(mesh);
      projectiles.push({
        x: ox,
        y: oy,
        z: oz,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        vz: (dz / len) * speed,
        life: 2.2,
        damage,
        fromPlayer,
        mesh,
      });
    };

    const getElevationAt = (x: number, z: number): number => {
      let elev = 0;
      for (const p of plateStates) {
        if (p.elevation > 0 && Math.hypot(x - p.x, z - p.z) <= p.radius + 1.4) {
          elev = Math.max(elev, p.elevation);
        }
      }
      return elev;
    };

    const resolveWallCollision = (x: number, z: number, y: number, radius: number): { x: number; z: number } => {
      let rx = x;
      let rz = z;
      for (const w of wallRuntimes) {
        if (w.destroyed) continue;
        if (y >= w.height - 0.35) continue; // Can fly cleanly over walls!
        const minX = w.x - w.halfW - radius;
        const maxX = w.x + w.halfW + radius;
        const minZ = w.z - w.halfD - radius;
        const maxZ = w.z + w.halfD + radius;
        if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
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
      // Keep inside planetary arena boundary
      const d = Math.hypot(rx, rz);
      if (d > layout.arenaRadius - 2) {
        const s = (layout.arenaRadius - 2) / d;
        rx *= s;
        rz *= s;
      }
      return { x: rx, z: rz };
    };

    const damagePlayer = (rawDmg: number) => {
      if (outcomeRef.current) return;
      if (isGuardShieldActive(guardState)) {
        soundEngine.play('hit');
        showToast('Блок X: урон полностью поглощён!', 1.4);
        return;
      }
      const reduced = Math.max(4, Math.round(rawDmg * (1 - Math.min(0.45, metrics.derived.armor * 0.015))));
      playerHp = Math.max(0, playerHp - reduced);
      trauma = Math.min(1, trauma + 0.35);
      soundEngine.play('hurt');
      if (playerHp <= 0) {
        finalizeMission('defeat');
      }
    };

    const finalizeMission = (status: AdventureResultStatus) => {
      if (outcomeRef.current) return;
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      clearAdventureSession();
      const survivingSquad: Stage2SquadExportItem[] = allies
        .filter((a) => a.alive && a.hp > 0)
        .map((a) => ({ ...a.meta }));

      const result = buildAdventureResultPayload({
        mission,
        status,
        kills,
        objectiveCompleted,
        relics,
        capturedCreatures,
        planetConquered,
        survivingSquad,
      });
      const returnHref = buildAdventureResultUrl(mission, result);
      const nextOutcome = { status, result, returnHref };
      outcomeRef.current = nextOutcome;
      setOutcome(nextOutcome);
    };

    const markObjectiveComplete = (bannerMsg: string) => {
      if (objectiveCompleted) return;
      objectiveCompleted = true;
      soundEngine.play('pickup');
      showToast(bannerMsg, 5.0);
    };

    const checkBaseAssaultVictory = () => {
      if (mission.questType !== 'base_assault' || objectiveCompleted) return;
      const commanderAlive = enemies.some((e) => e.isCommander && e.alive);
      const turretsAlive = turretStates.filter((t) => !t.destroyed).length;
      if (!commanderAlive && turretsAlive === 0) {
        planetConquered = true;
        flagRig?.setConqueredColor(tempSave.appearance.primaryColor);
        markObjectiveComplete('База захвачена! Флаг поднят — вернитесь к кораблю [E]!');
      }
    };

    const triggerInteract = () => {
      if (outcomeRef.current || pausedRef.current) return;

      // 1. Dropship Evacuation / Return to Orbit
      if (Math.hypot(playerPos.x - layout.dropshipPos.x, playerPos.z - layout.dropshipPos.z) < 9.5) {
        finalizeMission(objectiveCompleted ? 'victory' : 'evacuated');
        return;
      }

      // 2. Labyrinth Energy Keys
      if (mission.questType === 'labyrinth') {
        for (const k of keyStates) {
          if (!k.activated && Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 4.5) {
            k.activated = true;
            k.rig.setActivated(true);
            soundEngine.play('pickup');
            const doneCount = keyStates.filter((x) => x.activated).length;
            if (doneCount >= keyStates.length) {
              relicUnlocked = true;
              relicRig?.setUnlocked(true);
              showToast('Все 3 ключа активированы! Хранилище реликвии в центре открыто!', 4.2);
            } else {
              showToast(`${k.label} активирован (${doneCount}/${keyStates.length})`);
            }
            return;
          }
        }
      }

      // 3. Puzzle Ruins manual press fallback
      if (mission.questType === 'puzzle_ruins') {
        for (const p of plateStates) {
          if (!p.activated && Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < p.radius + 1.8) {
            p.activated = true;
            p.rig.setActivated(true);
            soundEngine.play('pickup');
            const doneCount = plateStates.filter((x) => x.activated).length;
            if (doneCount >= plateStates.length) {
              relicUnlocked = true;
              relicRig?.setUnlocked(true);
              showToast('Все 4 кристалла активны! Заберите реликвию в центре руин!', 4.2);
            } else {
              showToast(`${p.label} активирован (${doneCount}/${plateStates.length})`);
            }
            return;
          }
        }
      }

      // 4. Relic Vault Collection
      if (layout.relicPos && !relicCollected && Math.hypot(playerPos.x - layout.relicPos.x, playerPos.z - layout.relicPos.z) < 5.2) {
        if (!relicUnlocked) {
          showToast('Щит хранилища ещё активен — выполните условие открытия!');
          return;
        }
        relicCollected = true;
        relicRig?.setCollected(true);
        if (!relics.includes(biomeCfg.relicName)) {
          relics.push(biomeCfg.relicName);
        }
        markObjectiveComplete(`Реликвия «${biomeCfg.relicName}» получена! Вернитесь к кораблю [E]!`);
        return;
      }

      // 5. Safari Creature Capture
      if (mission.questType === 'safari_capture') {
        for (const s of safariList) {
          if (s.captured) continue;
          const dist = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
          if (dist < 6.2) {
            s.captured = true;
            s.mesh.visible = false;
            s.ringMesh.visible = false;
            capturedCreatures.push(s.speciesName);
            soundEngine.play('pickup');
            if (capturedCreatures.length >= safariList.length) {
              markObjectiveComplete('Все 3 редких существа пойманы! Вернитесь к кораблю [E]!');
            } else {
              showToast(`Образец «${s.speciesName}» телепортирован на корабль (${capturedCreatures.length}/${safariList.length})!`);
            }
            return;
          }
        }
      }

      showToast('Подойдите ближе к объекту или кораблю');
    };

    const performAttack = (forceRanged = false) => {
      if (outcomeRef.current || pausedRef.current || attackCd > 0) return;
      const useRanged = forceRanged || isAiming || weaponMode === 'ranged';
      const fwdX = Math.sin(camYaw);
      const fwdZ = Math.cos(camYaw);
      playerYaw = camYaw;

      if (useRanged) {
        const w = WEAPONS_BY_ID['ranged_plasma'];
        attackCd = w?.cooldown ?? 0.42;
        attackAnimTimer = 0.25;
        const dmg = Math.round((w?.damage ?? 44) + tempSave.stats.intellect * 1.1 + tempSave.progression.level * 1.5);
        spawnProjectile(
          playerPos.x + fwdX * 1.1,
          playerPos.y + 1.5,
          playerPos.z + fwdZ * 1.1,
          fwdX,
          -Math.sin(camPitch) * 0.45,
          fwdZ,
          56,
          dmg,
          true
        );
        soundEngine.play('throw');
      } else {
        const w = WEAPONS_BY_ID['melee_energy_blade'];
        attackCd = w?.cooldown ?? 0.45;
        attackAnimTimer = 0.34;
        const reach = (w?.range ?? 4.2) + 1.2;
        const dmg = Math.round((w?.damage ?? 38) + tempSave.stats.physique * 1.3 + tempSave.progression.level * 1.8);
        soundEngine.play('melee');

        // Hit enemies
        for (const e of enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - playerPos.x, e.z - playerPos.z) <= reach + e.mesh.scale.x * 0.8) {
            e.hp -= dmg;
            e.hitFlash = 0.14;
            soundEngine.play('hit');
            if (e.hp <= 0) {
              e.alive = false;
              e.mesh.visible = false;
              kills += 1;
              checkBaseAssaultVictory();
            }
          }
        }
        // Hit safari creatures (clamp at 15% HP so they get dazed for capture, never killed!)
        for (const s of safariList) {
          if (s.captured) continue;
          if (Math.hypot(s.x - playerPos.x, s.z - playerPos.z) <= reach + 1.2) {
            s.hp = Math.max(Math.round(s.maxHp * 0.15), s.hp - dmg);
            if (s.hp <= s.maxHp * 0.5) {
              s.dazed = true;
              showToast(`${s.speciesName} ослаблен! Подойдите и нажмите [E] для захвата!`);
            }
            soundEngine.play('hit');
          }
        }
        // Hit destructible base walls/gate
        for (const wSeg of wallRuntimes) {
          if (!wSeg.destructible || wSeg.destroyed) continue;
          const dist = Math.hypot(wSeg.x - playerPos.x, wSeg.z - playerPos.z);
          if (dist <= reach + Math.max(wSeg.halfW, wSeg.halfD)) {
            wSeg.hp -= dmg * 1.35;
            soundEngine.play('hit');
            if (wSeg.hp <= 0) {
              wSeg.destroyed = true;
              wSeg.mesh.visible = false;
              showToast(wSeg.isGate ? 'Ворота базы пробиты!' : 'Секция стены разрушена!');
            }
          }
        }
        // Hit turrets
        for (const t of turretStates) {
          if (t.destroyed) continue;
          if (Math.hypot(t.x - playerPos.x, t.z - playerPos.z) <= reach + 2.0) {
            t.hp -= dmg;
            t.rig.flashHit();
            soundEngine.play('hit');
            if (t.hp <= 0) {
              t.destroyed = true;
              t.rig.setDestroyed(true);
              kills += 1;
              showToast('Турель базы уничтожена!');
              checkBaseAssaultVictory();
            }
          }
        }
        // Hit Super-Boss
        if (bossState && bossState.state !== 'dead') {
          if (
            hitTestBossBody(
              bossState,
              0,
              playerPos.x + fwdX * 2.2,
              playerPos.y + 1.4,
              playerPos.z + fwdZ * 2.2,
              2.6
            )
          ) {
            bossState.hp = Math.max(0, bossState.hp - dmg);
            soundEngine.play('hit');
            if (bossState.hp <= 0) {
              bossState.state = 'dead';
              bossRig && (bossRig.root.visible = false);
              bossRig && (bossRig.telegraphGroup.visible = false);
              kills += 1;
              if (!relics.includes(biomeCfg.relicName)) relics.push(biomeCfg.relicName);
              markObjectiveComplete(`Супер-Босс повержен! Получена реликвия «${biomeCfg.relicName}»!`);
            }
          }
        }
      }
    };

    const triggerGuard = () => {
      if (outcomeRef.current || pausedRef.current) return;
      const res = activateGuardShield(guardState);
      if (res.activated) {
        guardState = res.state;
        soundEngine.play('hit');
      }
    };

    actionsRef.current = {
      triggerInteract,
      triggerEvacuateNow: (forcedStatus) => {
        finalizeMission(forcedStatus ?? (objectiveCompleted ? 'victory' : 'evacuated'));
      },
      setSquadCommand: (cmd) => {
        squadCommand = cmd;
        showToast(
          cmd === 'attack'
            ? 'Отряд: в атаку!'
            : cmd === 'hold'
              ? 'Отряд: удерживать позицию!'
              : 'Отряд: следовать за мной!'
        );
      },
      triggerGuard,
    };

    // Input listeners
    const keysPressed = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (!outcomeRef.current) {
          setPaused((p) => {
            const next = !p;
            if (next && document.pointerLockElement) document.exitPointerLock?.();
            return next;
          });
        }
        return;
      }
      if (pausedRef.current || outcomeRef.current) return;
      keysPressed.add(e.code);

      if (e.code === 'Space') {
        e.preventDefault();
        const now = performance.now();
        const canFly = metrics.derived.flightCapability !== 'none';
        const groundY = getElevationAt(playerPos.x, playerPos.z);
        if (playerPos.y <= groundY + 0.15) {
          playerVy = gravityPhys.jumpVelocity;
          soundEngine.play('jump');
        } else if (canFly && !flightFallLocked && now - lastSpacePressAt < 380) {
          isFlying = !isFlying;
        }
        lastSpacePressAt = now;
      } else if (e.code === 'KeyE') {
        triggerInteract();
      } else if (e.code === 'KeyX') {
        triggerGuard();
      } else if (e.code === 'KeyQ') {
        weaponMode = weaponMode === 'melee' ? 'ranged' : 'melee';
        showToast(weaponMode === 'ranged' ? 'Режим: Плазменное оружие' : 'Режим: Энергоклинок');
      } else if (e.code === 'F1') {
        e.preventDefault();
        actionsRef.current.setSquadCommand('follow');
      } else if (e.code === 'F2') {
        e.preventDefault();
        actionsRef.current.setSquadCommand('attack');
      } else if (e.code === 'F3') {
        e.preventDefault();
        actionsRef.current.setSquadCommand('hold');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
    };
    const clearInputs = () => {
      keysPressed.clear();
      isAiming = false;
    };

    const canvasEl = renderer.domElement;
    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current || outcomeRef.current) return;
      if (e.button === 0) {
        if (!document.pointerLockElement && !isSoftwareGl) {
          canvasEl.requestPointerLock?.();
        }
        performAttack(false);
      } else if (e.button === 2) {
        isAiming = true;
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) isAiming = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (pausedRef.current || outcomeRef.current) return;
      if (document.pointerLockElement === canvasEl || e.buttons === 2) {
        camYaw -= e.movementX * 0.0026;
        camPitch = Math.max(-0.45, Math.min(0.85, camPitch + e.movementY * 0.0022));
      }
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    canvasEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvasEl.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('resize', onResize);

    // Scratch vectors outside loop (zero GC)
    const _camDesired = new THREE.Vector3();
    const _camLook = new THREE.Vector3();
    let walkDist = 0;

    // Snap camera immediately behind hero on frame 1 (prevents initial lerp from world origin!)
    const initCamDist = 12.6;
    camera.position.set(
      playerPos.x - Math.sin(camYaw) * Math.cos(camPitch) * initCamDist,
      playerPos.y + 3.4 + Math.sin(camPitch) * initCamDist,
      playerPos.z - Math.cos(camYaw) * Math.cos(camPitch) * initCamDist
    );
    camera.lookAt(playerPos.x, playerPos.y + 2.1, playerPos.z);

    const loop = startPacedLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      if (!pausedRef.current && !outcomeRef.current) {
        attackCd = Math.max(0, attackCd - dt);
        attackAnimTimer = Math.max(0, attackAnimTimer - dt);
        guardState = tickGuardShield(guardState, dt);
        trauma = Math.max(0, trauma - dt * 1.4);
        if (toastTimer > 0) {
          toastTimer = Math.max(0, toastTimer - dt);
          if (toastTimer <= 0) toastText = null;
        }

        // Player Movement & Planetary Gravity Physics
        let moveF = 0;
        let moveR = 0;
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) moveF += 1;
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) moveF -= 1;
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) moveR += 1;
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) moveR -= 1;

        const isSprinting = (keysPressed.has('ShiftLeft') || keysPressed.has('ShiftRight')) && playerStamina > 6;
        const baseSpeed =
          (isSprinting ? metrics.derived.sprintSpeed : metrics.derived.walkSpeed) * (isFlying ? 1.28 : 1.0);
        const fwdX = Math.sin(camYaw);
        const fwdZ = Math.cos(camYaw);
        const rightX = -fwdZ;
        const rightZ = fwdX;

        let vx = fwdX * moveF + rightX * moveR;
        let vz = fwdZ * moveF + rightZ * moveR;
        const vLen = Math.hypot(vx, vz);
        if (vLen > 0.01) {
          vx = (vx / vLen) * baseSpeed;
          vz = (vz / vLen) * baseSpeed;
          playerYaw = Math.atan2(vx, vz);
          walkDist += baseSpeed * dt;
        }

        const nextPos = resolveWallCollision(playerPos.x + vx * dt, playerPos.z + vz * dt, playerPos.y, 0.85);
        playerPos.x = nextPos.x;
        playerPos.z = nextPos.z;

        const groundY = getElevationAt(playerPos.x, playerPos.z);
        const canFly = metrics.derived.flightCapability !== 'none';

        if (isFlying && canFly) {
          const ascend = keysPressed.has('Space') ? 1 : 0;
          const descend = keysPressed.has('ControlLeft') || keysPressed.has('KeyC') ? 1 : 0;
          const targetVy = (ascend * 7.8 - descend * 6.5) * gravityPhys.flightLiftMult;
          playerVy += (targetVy - playerVy) * Math.min(1, dt * 6);
          playerPos.y = Math.min(22, playerPos.y + playerVy * dt);

          const drainPerSec = metrics.derived.flightStaminaPerSec * gravityPhys.flightStaminaMult * 0.78;
          playerStamina = Math.max(0, playerStamina - drainPerSec * dt);
          const exhaust = stepFlightExhaustion({
            stamina: playerStamina,
            isGrounded: playerPos.y <= groundY + 0.05,
            isSwimming: false,
            wasExhausted: flightFallLocked,
            hasWings: canFly,
            wantRise: true,
            capability: metrics.derived.flightCapability,
          });
          flightFallLocked = exhaust.exhausted;
          if (exhaust.triggeredFall || exhaust.exhausted) {
            isFlying = false;
            showToast('Выносливость на исходе — снижение!');
          }
        } else {
          playerVy -= gravityPhys.fallAccel * dt;
          playerPos.y += playerVy * dt;
          if (playerPos.y <= groundY) {
            playerPos.y = groundY;
            playerVy = 0;
            isFlying = false;
            flightFallLocked = false;
          }
          if (isSprinting && vLen > 0.1) {
            playerStamina = Math.max(0, playerStamina - 12 * dt);
          } else {
            playerStamina = Math.min(metrics.derived.maxStamina, playerStamina + 20 * dt);
          }
        }

        playerRig.root.position.set(playerPos.x, playerPos.y, playerPos.z);
        playerRig.root.rotation.y = playerYaw;
        playerRig.update({
          moveSpeed: vLen > 0.01 ? baseSpeed : 0,
          walkPhase: walkDist * 1.15,
          isSwimming: false,
          isGrounded: playerPos.y <= groundY + 0.12,
          isGliding: false,
          isFlying,
          attackProgress: attackAnimTimer > 0 ? 1 - attackAnimTimer / 0.34 : 0,
          isAimingRanged: isAiming || weaponMode === 'ranged',
          isGuarding: isGuardShieldActive(guardState),
          hitFlash: 0,
          squashY: 1,
          time: elapsed,
          equippedMeleeWeapon: 'melee_energy_blade',
          equippedRangedWeapon: 'ranged_plasma',
        });

        // Update Dropship & Relic & Keys & Traps & Puzzle Plates
        dropshipRig.update(elapsed, objectiveCompleted);
        relicRig?.update(elapsed);
        flagRig?.update(elapsed);

        // Labyrinth Keys vision highlight + Traps
        for (const k of keyStates) {
          const dist = Math.hypot(playerPos.x - k.x, playerPos.z - k.z);
          const spotted = !k.hidden || dist <= vision.resourceHighlightRange || playerPos.y > 4.2;
          k.rig.setHighlighted(spotted);
          k.rig.update(elapsed);
        }

        for (const trap of trapStates) {
          trap.hitCd = Math.max(0, trap.hitCd - dt);
          const phase = ((elapsed + trap.phaseOffset) % trap.cycleSec) / trap.cycleSec;
          trap.active = phase > 0.58;
          trap.mat.opacity = trap.active ? 0.86 : 0.2;
          trap.mat.emissiveIntensity = trap.active ? 2.1 : 0.35;
          if (
            trap.active &&
            trap.hitCd <= 0 &&
            playerPos.y < 0.7 &&
            Math.hypot(playerPos.x - trap.x, playerPos.z - trap.z) <= trap.radius
          ) {
            trap.hitCd = 1.0;
            damagePlayer(18);
          }
        }

        // Puzzle Plates activation (player OR any living squad ally stepping on the plate!)
        if (mission.questType === 'puzzle_ruins') {
          for (const p of plateStates) {
            p.rig.update(elapsed);
            if (!p.activated) {
              const playerOn =
                Math.hypot(playerPos.x - p.x, playerPos.z - p.z) <= p.radius &&
                Math.abs(playerPos.y - p.elevation) <= 1.4;
              const allyOn = allies.some(
                (a) => a.alive && Math.hypot(a.x - p.x, a.z - p.z) <= p.radius + 0.6
              );
              if (playerOn || allyOn) {
                p.activated = true;
                p.rig.setActivated(true);
                soundEngine.play('pickup');
                const activeCount = plateStates.filter((x) => x.activated).length;
                if (activeCount >= plateStates.length) {
                  relicUnlocked = true;
                  relicRig?.setUnlocked(true);
                  showToast('Все 4 энергоплиты активированы! Хранилище реликвии открыто!', 4.2);
                } else {
                  showToast(`${p.label} активирован (${activeCount}/${plateStates.length})`);
                }
              }
            }
          }
        }

        // Squad Ally AI (follows player, attacks enemies/turrets/boss, or holds position on puzzle plates!)
        for (let ai = 0; ai < allies.length; ai++) {
          const ally = allies[ai];
          if (!ally.alive) continue;
          ally.attackCd = Math.max(0, ally.attackCd - dt);

          // Find nearest hostile target
          let tgtX = playerPos.x + Math.cos(ai * 1.9) * 3.8;
          let tgtZ = playerPos.z + Math.sin(ai * 1.9) * 3.8;
          let combatTarget: { kind: 'enemy' | 'turret' | 'boss'; idx: number; x: number; z: number; dist: number } | null = null;

          if (squadCommand !== 'hold') {
            const aggroRange = squadCommand === 'attack' ? 38 : 20;
            for (let ei = 0; ei < enemies.length; ei++) {
              const e = enemies[ei];
              if (!e.alive) continue;
              const d = Math.hypot(e.x - ally.x, e.z - ally.z);
              if (d < aggroRange && (!combatTarget || d < combatTarget.dist)) {
                combatTarget = { kind: 'enemy', idx: ei, x: e.x, z: e.z, dist: d };
              }
            }
            for (let ti = 0; ti < turretStates.length; ti++) {
              const t = turretStates[ti];
              if (t.destroyed) continue;
              const d = Math.hypot(t.x - ally.x, t.z - ally.z);
              if (d < aggroRange && (!combatTarget || d < combatTarget.dist)) {
                combatTarget = { kind: 'turret', idx: ti, x: t.x, z: t.z, dist: d };
              }
            }
            if (bossState && bossState.state !== 'dead') {
              const d = Math.hypot(bossState.x - ally.x, bossState.z - ally.z);
              if (d < aggroRange + 14 && (!combatTarget || d < combatTarget.dist)) {
                combatTarget = { kind: 'boss', idx: 0, x: bossState.x, z: bossState.z, dist: d };
              }
            }
          }

          if (combatTarget) {
            tgtX = combatTarget.x;
            tgtZ = combatTarget.z;
          } else if (squadCommand === 'hold') {
            tgtX = ally.x;
            tgtZ = ally.z;
          }

          const adx = tgtX - ally.x;
          const adz = tgtZ - ally.z;
          const adist = Math.hypot(adx, adz);
          const isRangedAlly = ally.meta.role === 'archer' || ally.meta.role === 'flier';
          const stopDist = combatTarget ? (isRangedAlly ? 11.5 : 2.8) : 1.4;
          let moveSpd = 0;
          if (adist > stopDist) {
            const spd = ally.meta.isCommander ? 6.6 : ally.meta.role === 'gatherer' ? 7.2 : 6.1;
            const moved = resolveWallCollision(
              ally.x + (adx / adist) * spd * dt,
              ally.z + (adz / adist) * spd * dt,
              ally.meta.role === 'flier' ? 3.5 : 0,
              0.75
            );
            ally.x = moved.x;
            ally.z = moved.z;
            ally.yaw = Math.atan2(adx, adz);
            moveSpd = spd;
          }

          if (combatTarget && adist <= stopDist + 2.2 && ally.attackCd <= 0) {
            ally.attackCd = isRangedAlly ? 1.15 : 0.85;
            const allyDmg = Math.round(14 + ally.meta.level * 2.5 + (ally.meta.isCommander ? 16 : 0));
            if (isRangedAlly) {
              spawnProjectile(
                ally.x,
                ally.meta.role === 'flier' ? 3.4 : 1.4,
                ally.z,
                combatTarget.x - ally.x,
                0,
                combatTarget.z - ally.z,
                42,
                allyDmg,
                true
              );
            } else if (combatTarget.kind === 'enemy') {
              const e = enemies[combatTarget.idx];
              e.hp -= allyDmg;
              if (e.hp <= 0 && e.alive) {
                e.alive = false;
                e.mesh.visible = false;
                kills += 1;
                checkBaseAssaultVictory();
              }
            } else if (combatTarget.kind === 'turret') {
              const t = turretStates[combatTarget.idx];
              t.hp -= allyDmg;
              t.rig.flashHit();
              if (t.hp <= 0 && !t.destroyed) {
                t.destroyed = true;
                t.rig.setDestroyed(true);
                kills += 1;
                checkBaseAssaultVictory();
              }
            } else if (combatTarget.kind === 'boss' && bossState) {
              bossState.hp = Math.max(0, bossState.hp - allyDmg);
              if (bossState.hp <= 0 && bossState.state !== 'dead') {
                bossState.state = 'dead';
                bossRig && (bossRig.root.visible = false);
                bossRig && (bossRig.telegraphGroup.visible = false);
                kills += 1;
                if (!relics.includes(biomeCfg.relicName)) relics.push(biomeCfg.relicName);
                markObjectiveComplete(`Супер-Босс повержен! Получена реликвия «${biomeCfg.relicName}»!`);
              }
            }
          }

          const allyY = ally.meta.role === 'flier' ? 3.2 + Math.sin(elapsed * 3.5 + ai) * 0.35 : getElevationAt(ally.x, ally.z);
          ally.rig.root.position.set(ally.x, allyY, ally.z);
          ally.rig.root.rotation.y = ally.yaw;
          ally.rig.update({
            moveSpeed: moveSpd,
            walkPhase: elapsed * (moveSpd > 0.2 ? 7.5 : 1.5) + ai,
            isSwimming: false,
            isGrounded: ally.meta.role !== 'flier',
            isGliding: false,
            isFlying: ally.meta.role === 'flier',
            attackProgress: ally.attackCd > 0.65 ? 0.55 : 0,
            isAimingRanged: isRangedAlly && Boolean(combatTarget),
            isGuarding: false,
            hitFlash: 0,
            squashY: 1,
            time: elapsed,
            equippedMeleeWeapon: isRangedAlly ? 'melee_claws' : 'melee_energy_blade',
            equippedRangedWeapon: isRangedAlly ? 'ranged_plasma' : 'ranged_stone',
          });
        }

        // Enemy AI (chases player or nearest living ally!)
        for (const e of enemies) {
          if (!e.alive) continue;
          e.attackCd = Math.max(0, e.attackCd - dt);
          e.hitFlash = Math.max(0, e.hitFlash - dt);

          const distP = Math.hypot(playerPos.x - e.x, playerPos.z - e.z);
          let tx = playerPos.x;
          let tz = playerPos.z;
          let targetAlly: AdventureAllyRuntime | null = null;
          let minD = distP;
          for (const a of allies) {
            if (!a.alive) continue;
            const da = Math.hypot(a.x - e.x, a.z - e.z);
            if (da < minD - 1.5) {
              minD = da;
              tx = a.x;
              tz = a.z;
              targetAlly = a;
            }
          }

          if (minD < 34) {
            const edx = tx - e.x;
            const edz = tz - e.z;
            e.yaw = Math.atan2(edx, edz);
            const desiredDist = e.isRanged ? 13.5 : 2.6;
            if (minD > desiredDist) {
              const moved = resolveWallCollision(
                e.x + (edx / Math.max(0.01, minD)) * e.speed * dt,
                e.z + (edz / Math.max(0.01, minD)) * e.speed * dt,
                0,
                0.85
              );
              e.x = moved.x;
              e.z = moved.z;
            }
            if (minD <= desiredDist + 1.8 && e.attackCd <= 0) {
              e.attackCd = e.isRanged ? 1.8 : 1.25;
              if (e.isRanged) {
                spawnProjectile(e.x, 1.35, e.z, edx, 0, edz, 26, e.damage, false);
              } else if (targetAlly) {
                targetAlly.hp -= e.damage;
                if (targetAlly.hp <= 0) {
                  targetAlly.alive = false;
                  targetAlly.rig.root.visible = false;
                  showToast(`${targetAlly.meta.name} выбыл из боя!`);
                }
              } else {
                damagePlayer(e.damage);
              }
            }
          }
          e.mesh.position.set(e.x, 0, e.z);
          e.mesh.rotation.y = e.yaw;
        }

        // Base Assault Turrets
        for (const t of turretStates) {
          t.rig.update(dt, elapsed);
          if (t.destroyed) continue;
          t.fireCd = Math.max(0, t.fireCd - dt);
          const dist = Math.hypot(playerPos.x - t.x, playerPos.z - t.z);
          if (dist <= t.fireRange) {
            t.rig.headGroup.rotation.y = Math.atan2(playerPos.x - t.x, playerPos.z - t.z);
            if (t.fireCd <= 0) {
              t.fireCd = 2.05;
              spawnProjectile(
                t.x,
                2.3,
                t.z,
                playerPos.x - t.x,
                playerPos.y + 0.9 - 2.3,
                playerPos.z - t.z,
                30,
                Math.round(14 + mission.difficulty * 2.4),
                false
              );
            }
          }
        }

        // Safari Rare Creatures AI (roam + flee when player approaches unless dazed)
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

        // Super-Boss AI (3 Phases on top of bossSystem.ts!)
        if (bossState && bossRig && bossState.state !== 'dead') {
          const hpFrac = bossState.hp / Math.max(1, bossState.maxHp);
          // Phase 3 Enrage at <= 33% HP!
          if (!bossPhase3Triggered && hpFrac <= 0.33) {
            bossPhase3Triggered = true;
            bossState.damageMult = 1.28;
            showToast('ФАЗА 3! Супер-Босс в ярости — ускоренные атаки!', 3.6);
          }
          const stepDt = bossPhase3Triggered ? dt * 1.24 : dt;
          const tickOut = stepBossAI(bossState, stepDt, playerPos.x, playerPos.z, playerHp > 0);
          if (tickOut.boulderImpact) {
            const b = tickOut.boulderImpact;
            if (Math.hypot(playerPos.x - b.x, playerPos.z - b.z) <= b.radius + 0.6) {
              damagePlayer(b.damage);
            }
          }
          if (tickOut.shockwaveImpact) {
            const sw = tickOut.shockwaveImpact;
            if (
              !isJumpDodgingShockwave(playerPos.y) &&
              Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) <= sw.radius
            ) {
              damagePlayer(sw.damage);
            }
          }
          if (tickOut.barrageImpact) {
            for (const pt of tickOut.barrageImpact.points) {
              if (Math.hypot(playerPos.x - pt.x, playerPos.z - pt.z) <= pt.radius + 0.5) {
                damagePlayer(tickOut.barrageImpact.damage);
                break;
              }
            }
          }
          if (tickOut.meleeStrike) {
            const ms = tickOut.meleeStrike;
            if (Math.hypot(playerPos.x - ms.x, playerPos.z - ms.z) <= ms.range) {
              damagePlayer(ms.damage);
            }
          }
          if (tickOut.chargeHitCheck && !bossState.chargeHitDone) {
            const ch = tickOut.chargeHitCheck;
            if (Math.hypot(playerPos.x - ch.x, playerPos.z - ch.z) <= ch.radius + 0.9) {
              bossState.chargeHitDone = true;
              damagePlayer(ch.damage);
            }
          }
          bossRig.update(bossState, elapsed, dt);
          // Ground Super-Boss and its dodgeable telegraph rings flush onto flat y = 0 adventure arena
          bossRig.root.position.y = 0;
          bossRig.boulderRingGroup.position.y = 0.16;
          bossRig.shockwaveRingGroup.position.y = 0.17;
          bossRig.chargeLaneGroup.position.y = 0.18;
          for (const bg of bossRig.barrageRingGroups) {
            bg.position.y = 0.16;
          }
        }

        // Update Projectiles
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.mesh.position.set(p.x, p.y, p.z);

          let remove = p.life <= 0 || p.y < 0;
          if (!remove && p.fromPlayer) {
            for (const e of enemies) {
              if (!e.alive) continue;
              if (Math.hypot(e.x - p.x, e.z - p.z) < 1.65) {
                e.hp -= p.damage;
                remove = true;
                soundEngine.play('hit');
                if (e.hp <= 0) {
                  e.alive = false;
                  e.mesh.visible = false;
                  kills += 1;
                  checkBaseAssaultVictory();
                }
                break;
              }
            }
            if (!remove) {
              for (const s of safariList) {
                if (s.captured) continue;
                if (Math.hypot(s.x - p.x, s.z - p.z) < 1.8) {
                  s.hp = Math.max(Math.round(s.maxHp * 0.15), s.hp - p.damage);
                  if (s.hp <= s.maxHp * 0.5) {
                    s.dazed = true;
                    showToast(`${s.speciesName} ослаблен! Подойдите и нажмите [E]!`);
                  }
                  remove = true;
                  soundEngine.play('hit');
                  break;
                }
              }
            }
            if (!remove) {
              for (const t of turretStates) {
                if (t.destroyed) continue;
                if (Math.hypot(t.x - p.x, t.z - p.z) < 2.2) {
                  t.hp -= p.damage;
                  t.rig.flashHit();
                  remove = true;
                  soundEngine.play('hit');
                  if (t.hp <= 0) {
                    t.destroyed = true;
                    t.rig.setDestroyed(true);
                    kills += 1;
                    showToast('Турель уничтожена!');
                    checkBaseAssaultVictory();
                  }
                  break;
                }
              }
            }
            if (!remove) {
              for (const wSeg of wallRuntimes) {
                if (!wSeg.destructible || wSeg.destroyed) continue;
                if (
                  Math.abs(p.x - wSeg.x) <= wSeg.halfW + 0.5 &&
                  Math.abs(p.z - wSeg.z) <= wSeg.halfD + 0.5
                ) {
                  wSeg.hp -= p.damage;
                  remove = true;
                  if (wSeg.hp <= 0) {
                    wSeg.destroyed = true;
                    wSeg.mesh.visible = false;
                    showToast(wSeg.isGate ? 'Ворота базы пробиты!' : 'Стена разрушена!');
                  }
                  break;
                }
              }
            }
            if (!remove && bossState && bossState.state !== 'dead') {
              if (hitTestBossBody(bossState, 0, p.x, p.y, p.z, 1.3)) {
                bossState.hp = Math.max(0, bossState.hp - p.damage);
                remove = true;
                soundEngine.play('hit');
                if (bossState.hp <= 0) {
                  bossState.state = 'dead';
                  bossRig && (bossRig.root.visible = false);
                  bossRig && (bossRig.telegraphGroup.visible = false);
                  kills += 1;
                  if (!relics.includes(biomeCfg.relicName)) relics.push(biomeCfg.relicName);
                  markObjectiveComplete(`Супер-Босс повержен! Получена реликвия «${biomeCfg.relicName}»!`);
                }
              }
            }
          } else if (!remove && !p.fromPlayer) {
            if (Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < 1.35 && Math.abs(playerPos.y + 1.0 - p.y) < 1.8) {
              damagePlayer(p.damage);
              remove = true;
            }
          }

          if (remove) {
            scene.remove(p.mesh);
            projectiles.splice(i, 1);
          }
        }
      }

      // Smooth 3rd-person damped camera
      const camDist = isAiming ? 7.2 : 12.6;
      const shake = trauma * trauma * 0.35;
      _camDesired.set(
        playerPos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist + (Math.random() - 0.5) * shake,
        playerPos.y + 3.4 + Math.sin(camPitch) * camDist,
        playerPos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist + (Math.random() - 0.5) * shake
      );
      camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
      _camLook.set(playerPos.x, playerPos.y + 2.1, playerPos.z);
      camera.lookAt(_camLook);

      renderer.render(scene, camera);

      // Throttled HUD sync (~8 Hz)
      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.12) {
        hudSyncTimer = 0;
        const distShip = Math.round(Math.hypot(playerPos.x - layout.dropshipPos.x, playerPos.z - layout.dropshipPos.z));
        const nearDropship = distShip < 9.5;

        let objProg = 0;
        let objTarget = 1;
        let objLabel = questMeta.shortGoal;

        if (mission.questType === 'labyrinth') {
          const doneKeys = keyStates.filter((k) => k.activated).length;
          objProg = relicCollected ? 4 : doneKeys;
          objTarget = 4;
          objLabel = relicCollected
            ? 'Реликвия собрана · К кораблю [E]'
            : relicUnlocked
              ? 'Заберите реликвию в центре [E]'
              : `Энергоключи: ${doneKeys}/3`;
        } else if (mission.questType === 'puzzle_ruins') {
          const donePlates = plateStates.filter((p) => p.activated).length;
          objProg = relicCollected ? 5 : donePlates;
          objTarget = 5;
          objLabel = relicCollected
            ? 'Реликвия собрана · К кораблю [E]'
            : relicUnlocked
              ? 'Откройте хранилище реликвии [E]'
              : `Энергоплиты: ${donePlates}/4`;
        } else if (mission.questType === 'super_boss') {
          objProg = objectiveCompleted ? 1 : 0;
          objTarget = 1;
          objLabel = objectiveCompleted ? 'Супер-Босс повержен · К кораблю [E]' : 'Победите Супер-Босса';
        } else if (mission.questType === 'base_assault') {
          const destroyedT = turretStates.filter((t) => t.destroyed).length;
          const cmdDead = enemies.some((e) => e.isCommander && !e.alive) ? 1 : 0;
          objProg = destroyedT + cmdDead;
          objTarget = turretStates.length + 1;
          objLabel = planetConquered
            ? 'Планета захвачена · К кораблю [E]'
            : `Турели: ${destroyedT}/${turretStates.length} · Командир: ${cmdDead}/1`;
        } else if (mission.questType === 'safari_capture') {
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
        } else if (mission.questType === 'labyrinth' && keyStates.some((k) => !k.activated && Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 4.5)) {
          ctxHint = 'E — Активировать энергоключ';
        } else if (layout.relicPos && relicUnlocked && !relicCollected && Math.hypot(playerPos.x - layout.relicPos.x, playerPos.z - layout.relicPos.z) < 5.2) {
          ctxHint = `E — Забрать реликвию «${biomeCfg.relicName}»`;
        } else if (mission.questType === 'safari_capture') {
          const nearSafari = safariList.find((s) => !s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.2);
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

        setHud({
          hp: Math.round(playerHp),
          maxHp: metrics.derived.maxHp,
          stamina: Math.round(playerStamina),
          maxStamina: metrics.derived.maxStamina,
          isFlying,
          guardActiveSec: guardState.activeRemainingSec,
          guardCooldownSec: guardState.cooldownRemainingSec,
          weaponMode,
          objectiveLabel: objLabel,
          objectiveProgress: objProg,
          objectiveTarget: objTarget,
          objectiveCompleted,
          nearDropship,
          contextHint: ctxHint,
          toast: toastText,
          kills,
          squadCommand,
          squadAliveCount: allies.filter((a) => a.alive).length,
          squadTotalCount: allies.length,
          distToDropship: distShip,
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
          capturedCreatures: [...capturedCreatures],
          relics: [...relics],
          planetConquered,
        });
      }
    });

    void walkDist;

    return () => {
      loop.stop();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      canvasEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);

      dropshipRig.dispose();
      relicRig?.dispose();
      flagRig?.dispose();
      for (const p of propRigs) p.dispose();
      for (const k of keyStates) k.rig.dispose();
      for (const pl of plateStates) pl.rig.dispose();
      for (const t of turretStates) t.rig.dispose();
      for (const e of enemies) e.dispose();
      for (const s of safariList) s.dispose();
      for (const a of allies) a.rig.dispose();
      bossRig?.dispose();
      playerRig.dispose();
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
      for (const t of extraTexs) t.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mission, tempSave, metrics, vision, gravityPhys, biomeCfg, questMeta]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-slate-950 text-stone-100 select-none">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} data-testid="adventure-canvas" className="absolute inset-0 z-0" />

      {/* Pointer-transparent HUD Overlay (solid/rgba dark-slate matching Stage 2 style, no backdrop-filter) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
        {/* TOP ROW: Compact Quest Tracker + Utility Controls */}
        <div className="flex items-start justify-between gap-3">
          {/* Top-Left: Planet & Gravity Badge */}
          <div className="pointer-events-auto rounded-xl bg-slate-950/90 border border-slate-700/80 px-3 py-2 shadow-lg max-w-[260px]">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
              <Rocket className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{mission.planetName}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-300 font-mono-num">
              <span>{biomeCfg.label}</span>
              <span className="text-slate-500">·</span>
              <span className="text-amber-300 font-bold">{mission.gravity.toFixed(2)}g</span>
              <span className="text-slate-500">·</span>
              <span>Сложн. {mission.difficulty}</span>
            </div>
            {mqttClient && (
              <div className="mt-1 text-[10px] text-emerald-300 font-semibold">
                Кооп #{mqttClient.roomCode} · {mqttStatus?.playerCount ?? 1} игр.
              </div>
            )}
          </div>

          {/* Top-Center: Compact Quest Tracker + Super-Boss Bar / Victory Banner */}
          <div className="flex flex-col items-center gap-2 flex-1 max-w-xl">
            <div
              data-testid="adventure-quest-tracker"
              className="w-full rounded-xl bg-slate-950/92 border border-slate-700/80 px-3.5 py-2 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {hud.objectiveCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Compass className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <span className="text-xs font-extrabold text-stone-100 truncate">
                    {questMeta.title}
                  </span>
                </div>
                <span className="text-[11px] font-mono-num font-bold text-teal-300 shrink-0">
                  Корабль: {hud.distToDropship}м
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-200">
                <span>{hud.objectiveLabel}</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.objectiveProgress}/{hud.objectiveTarget}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    hud.objectiveCompleted ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.round((hud.objectiveProgress / Math.max(1, hud.objectiveTarget)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Super-Boss 3-Phase HP Bar */}
            {hud.bossHud && (
              <div
                data-testid="adventure-boss-bar"
                className="w-full rounded-xl bg-slate-950/94 border border-rose-500/70 px-3.5 py-2 shadow-xl"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="flex items-center gap-1.5 text-rose-200 truncate">
                    <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="truncate">{hud.bossHud.name}</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-amber-300 shrink-0">
                    Фаза {hud.bossHud.phase}/3 · {hud.bossHud.hp}/{hud.bossHud.maxHp}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-150"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.bossHud.hp / Math.max(1, hud.bossHud.maxHp)) * 100))}%`,
                    }}
                  />
                </div>
                {hud.bossHud.warning && (
                  <div className="mt-1 text-center text-[11px] font-black text-amber-300">
                    {hud.bossHud.warning}
                  </div>
                )}
              </div>
            )}

            {/* Victory Banner + Instant Orbit Return CTA */}
            {hud.objectiveCompleted && !outcome && (
              <div
                data-testid="adventure-victory-banner"
                className="pointer-events-auto w-full rounded-xl bg-emerald-950/95 border border-emerald-400/75 px-3.5 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-100">
                  <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Миссия выполнена! Вернитесь к кораблю [E]</span>
                </div>
                <button
                  type="button"
                  data-testid="adventure-orbit-now-btn"
                  onClick={() => actionsRef.current.triggerEvacuateNow('victory')}
                  className="rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  На орбиту сейчас
                </button>
              </div>
            )}
          </div>

          {/* Top-Right: Utility Icon Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Звук"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setMuted(soundEngine.toggleMute());
              }}
              className="rounded-lg bg-slate-950/90 hover:bg-slate-800 border border-slate-700/80 p-2 text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              aria-label="Пауза"
              data-testid="adventure-pause-btn"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setPaused((p) => !p);
              }}
              className="rounded-lg bg-slate-950/90 hover:bg-slate-800 border border-slate-700/80 p-2 text-slate-200 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CENTER CROSSHAIR */}
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="w-2.5 h-2.5 rounded-full border border-sky-300/80 bg-white/30" />
        </div>

        {/* BOTTOM STACK: Toast + Context Interact Prompt + Player Vitals / Controls / Squad Orders */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-col items-center gap-1.5">
            {hud.toast && (
              <div className="rounded-xl bg-slate-950/94 border border-sky-400/45 px-3.5 py-1.5 text-xs font-semibold text-sky-100 shadow-lg">
                {hud.toast}
              </div>
            )}
            {hud.contextHint && !paused && !outcome && (
              <button
                type="button"
                data-testid="adventure-interact-btn"
                onClick={() => actionsRef.current.triggerInteract()}
                className="pointer-events-auto rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-1.5 text-xs font-extrabold text-slate-950 shadow-xl cursor-pointer"
              >
                {hud.contextHint}
              </button>
            )}
          </div>

          <div className="flex items-end justify-between gap-3">
          {/* Bottom-Left: HP / Stamina / Shield / Weapon */}
          <div className="pointer-events-auto w-60 rounded-xl bg-slate-950/92 border border-slate-700/80 p-2.5 shadow-xl space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="truncate text-stone-100">{tempSave.species}</span>
              <span className="font-mono-num text-amber-300">Ур. {tempSave.progression.level}</span>
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-mono-num text-rose-200">
                <span>Здоровье</span>
                <span>
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-rose-500 transition-all duration-150" style={{ width: `${hpPct}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-mono-num text-emerald-200">
                <span>{hud.isFlying ? 'Полёт' : 'Выносливость'}</span>
                <span>
                  {hud.stamina}/{hud.maxStamina}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all duration-150" style={{ width: `${stamPct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-1.5 pt-0.5 text-[10px]">
              <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 font-bold text-sky-200">
                <Swords className="w-3 h-3" />
                {hud.weaponMode === 'ranged' ? 'Плазма [Q]' : 'Клинок [Q]'}
              </span>
              <button
                type="button"
                onClick={() => actionsRef.current.triggerGuard()}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold cursor-pointer ${
                  hud.guardActiveSec > 0
                    ? 'bg-sky-400 text-slate-950'
                    : hud.guardCooldownSec > 0
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
                }`}
              >
                <Shield className="w-3 h-3" />
                {hud.guardActiveSec > 0
                  ? 'ЩИТ'
                  : hud.guardCooldownSec > 0
                    ? `X ${hud.guardCooldownSec.toFixed(1)}с`
                    : 'Блок [X]'}
              </button>
            </div>
          </div>

          {/* Bottom-Center: Clean flat controls line */}
          <div className="hidden md:block text-[11px] font-medium text-slate-300/90 bg-slate-950/75 px-3 py-1 rounded-lg">
            WASD Движение · Пробел Прыжок / Полёт · ЛКМ Атака · ПКМ Прицел · Q Оружие · X Щит · E Действие · F1–F3 Отряд
          </div>

          {/* Bottom-Right: Squad Orders & Quick Evac */}
          <div className="pointer-events-auto rounded-xl bg-slate-950/92 border border-slate-700/80 p-2.5 shadow-xl space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-[11px] font-bold text-emerald-200">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                Отряд: {hud.squadAliveCount}/{hud.squadTotalCount}
              </span>
              {hud.planetConquered && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Flag className="w-3 h-3" /> Захвачена
                </span>
              )}
            </div>
            <div className="flex gap-1">
              {(['follow', 'attack', 'hold'] as const).map((cmd, idx) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => actionsRef.current.setSquadCommand(cmd)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    hud.squadCommand === cmd
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  F{idx + 1} {cmd === 'follow' ? 'За мной' : cmd === 'attack' ? 'В атаку' : 'Стой'}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="adventure-evac-hud-btn"
              onClick={() => actionsRef.current.triggerEvacuateNow(hud.objectiveCompleted ? 'victory' : 'evacuated')}
              className="w-full rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/45 py-1 text-[10px] font-bold text-sky-200 cursor-pointer"
            >
              {hud.objectiveCompleted ? '🚀 На орбиту (Победа)' : '🚀 Эвакуация на орбиту'}
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* PAUSE MODAL */}
      {paused && !outcome && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
            <div className="text-center">
              <h2 className="text-lg font-black text-stone-100">Пауза · Приключение</h2>
              <p className="text-xs text-slate-400 mt-1">
                {mission.planetName} · {questMeta.title}
              </p>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/70 rounded-xl p-3 border border-slate-800">
              {questMeta.description}
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 py-2.5 text-sm font-extrabold text-slate-950 cursor-pointer"
              >
                <Play className="w-4 h-4" /> Продолжить миссию
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  actionsRef.current.triggerEvacuateNow(hud.objectiveCompleted ? 'victory' : 'evacuated');
                }}
                className="w-full rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/50 py-2 text-xs font-bold text-sky-200 cursor-pointer"
              >
                Эвакуироваться на орбиту (Этап 3)
              </button>
              {mission.isLocalDevTest && onExitLocalDevTest && (
                <button
                  type="button"
                  data-testid="adventure-exit-dev-btn"
                  onClick={() => {
                    clearAdventureSession();
                    onExitLocalDevTest();
                  }}
                  className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Вернуться на домашний остров (Dev)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* OUTCOME / RETURN TO ORBIT RECEIPT MODAL */}
      {outcome && (
        <div
          data-testid="adventure-outcome-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
            <div className="text-center">
              <div
                className={`text-lg font-black ${
                  outcome.status === 'victory'
                    ? 'text-emerald-300'
                    : outcome.status === 'evacuated'
                      ? 'text-sky-300'
                      : 'text-rose-300'
                }`}
              >
                {outcome.status === 'victory'
                  ? 'Миссия выполнена!'
                  : outcome.status === 'evacuated'
                    ? 'Эвакуация на орбиту'
                    : 'Экспедиция потерпела поражение'}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {mission.planetName} · {questMeta.title}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Опыт</div>
                <div className="text-base font-black font-mono-num text-amber-300">
                  +{outcome.result.xpGained}
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">ДНК</div>
                <div className="text-base font-black font-mono-num text-emerald-300">
                  +{outcome.result.dnaLoot}
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Кредиты</div>
                <div className="text-base font-black font-mono-num text-sky-300">
                  +{outcome.result.creditsLoot}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Реликвии:</span>
                <span className="font-bold text-amber-200">
                  {outcome.result.relics.length > 0 ? outcome.result.relics.join(', ') : 'Нет'}
                </span>
              </div>
              {outcome.result.capturedCreatures.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Пойманные виды:</span>
                  <span className="font-bold text-emerald-200">
                    {outcome.result.capturedCreatures.join(', ')}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Планета захвачена:</span>
                <span className="font-bold text-sky-200">
                  {outcome.result.planetConquered ? 'Да' : 'Нет'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Выжившие бойцы:</span>
                <span className="font-bold text-stone-100 font-mono-num">
                  {outcome.result.squadSurvivors.length}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="adventure-return-space-btn"
                onClick={() => {
                  window.location.href = outcome.returnHref;
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 py-2.5 text-sm font-extrabold text-slate-950 cursor-pointer"
              >
                <Rocket className="w-4 h-4" /> Вернуться на орбиту (Этап 3)
              </button>
              {mission.isLocalDevTest && onExitLocalDevTest && (
                <button
                  type="button"
                  data-testid="adventure-return-home-dev-btn"
                  onClick={() => {
                    clearAdventureSession();
                    onExitLocalDevTest();
                  }}
                  className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Вернуться на домашний остров (Dev тест)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
