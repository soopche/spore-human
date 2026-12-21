import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AmmoType,
  addWorldStoneAmmo,
  consumeWeaponAmmo,
  craftWoodAmmo,
  normalizeAmmoInventory,
  resupplyAmmoAtBase,
} from '../core/ammoSystem';
import {
  BOSS_DEFINITIONS,
  BossRuntimeState,
  createInitialBossState,
  stepBossAI,
} from '../core/bossSystem';
import {
  computeAimLaunchVelocity,
  computeMeleeComboHit,
  isTargetInMeleeCone,
  MELEE_COMBO_STEPS,
  sampleBallisticArc,
} from '../core/combatSystem';
import {
  CreatureSaveData,
  SkinPattern,
  SquadCommand,
  exportSaveAsJson,
  parseSporeAnalogDna,
  saveCreatureToStorage,
} from '../core/dnaContract';
import { EraIndex, EraSubStage, canAdvanceEra, getEraDefinition } from '../core/erasCatalog';
import {
  ConquestChoice,
  FORMATION_LABELS,
  FactionCampState,
  FactionId,
  NEUTRAL_TRADE_OFFERS,
  PlayableSettlementId,
  SQUAD_CLASS_LABELS,
  SquadClass,
  SquadFormation,
  TRIBE_MERCENARY_CATALOG,
  applyConquestDecision,
  computeCompassDetectionRange,
  computeFormationOffset,
  getSettlementSlot,
  getSquadClassMultipliers,
  getSquadRankTitle,
  getSquadRecruitCost,
  tickFactionsAI,
} from '../core/factionsSystem';
import { MultiplayerClient } from '../core/multiplayerClient';
import { CoopSessionConfig, RemotePlayerState } from '../core/multiplayerTypes';
import { WEAPONS_BY_ID, WEAPONS_CATALOG, normalizeBodyPose } from '../core/partsCatalog';
import {
  CoreStats,
  applyFoodEffect,
  applySleepRecovery,
  applyWaterEffect,
  awardPlayerXp,
  awardSkillXp,
  computeCombatDamage,
  computeCreatureStats,
  spendStatPoint,
  tickNeeds,
} from '../core/stats';
import {
  VEHICLES_BY_ID,
  VehicleFleetState,
  VehicleId,
  computeVehiclePerformance,
  craftOrRepairVehicle,
  damageVehicleState,
  evaluateVehicleAccess,
  normalizeVehicleFleet,
  repairDamagedVehicle,
} from '../core/vehiclesSystem';
import { computeVisionProfile } from '../core/visionSystem';
import {
  SeparableActor2D,
  SolidWallCollider,
  computeWallSiegeDamage,
  findClosestWallAtPoint,
  getWalkableSurfaceHeightAt,
  resolveWallsCollision,
  separateActors2D,
} from '../core/wallCollision';
import { soundEngine } from '../three/audio';
import { BossRig, buildBossRig } from '../three/bossMesh';
import {
  CreatureRig,
  WildArchetype,
  buildBatteringRamMesh,
  buildCreatureRig,
  buildWildCreatureMesh,
} from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  startPacedLoop,
} from '../three/glUtils';
import { SettlementBuildResult, buildSettlement3D, getSettlementRingSpec } from '../three/SettlementBuilder';
import {
  BIOME_LABELS,
  NEST_POS,
  PLAYER_SPAWN_POS,
  WATER_LEVEL,
  WORLD_PLAY_RADIUS,
  buildTerrainMesh,
  buildWaterMesh,
  getBiomeAt,
  groundHeightAt,
} from '../three/terrain';
import { VehicleRig, buildVehicleRig } from '../three/vehicleMesh';
import { buildWorldProps } from '../three/worldProps';
import {
  CompassMarker,
  CoopPlayerMarker,
  FloatingDamage,
  GATHER_FOCUS_OPTIONS,
  GameHUD,
  GatherFocus,
  LookedTargetInfo,
  WorldHudSnapshot,
} from './GameHUD';
import { MapMarkerEntity } from './WorldMapModal';
import {
  MQTT_MAX_PLAYERS,
  MqttAnimMode,
  MqttMoveMode,
  MqttPlayerMeta,
  MqttPlayerState,
  MqttRoomClient,
  MqttRoomStatusSnapshot,
  MqttWorldSnapshot,
} from '../net/mqttRoom';

interface WorldSceneProps {
  save: CreatureSaveData;
  coopSession: CoopSessionConfig | null;
  mqttClient?: MqttRoomClient | null;
  mqttStatus?: MqttRoomStatusSnapshot | null;
  onSyncSave: (next: CreatureSaveData) => void;
  onOpenEditor: (currentSave: CreatureSaveData) => void;
  onBackToMenu: (currentSave: CreatureSaveData) => void;
  onOpenCoopModal: () => void;
  onLeaveCoop: () => void;
}

interface WildActor {
  id: string;
  archetype: WildArchetype;
  name: string;
  sizeTag: string;
  baseScale: number;
  speedMult: number;
  attackDmg: number;
  root: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  limbs: THREE.Object3D[];
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  dnaReward: number;
  xpReward: number;
  isAquatic: boolean;
  pearlReward: number;
  swimDepth: number;
  homePos: THREE.Vector3;
  state: 'wander' | 'flee' | 'chase' | 'windup' | 'lunge' | 'ko';
  timer: number;
  hitFlash: number;
  bleedTimer: number;
  bleedTickCd: number;
  koTimer: number;
  respawnTimer: number;
  walkPhase: number;
}

interface FactionWarrior {
  id: string;
  factionId: FactionId;
  name: string;
  role: SquadClass;
  baseScale: number;
  speedMult: number;
  rig: CreatureRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  homePos: THREE.Vector3;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  respawnTimer: number;
  attackCd: number;
  attackAnim: number;
  hitFlash: number;
  bleedTimer: number;
  bleedTickCd: number;
  walkPhase: number;
  isRaider?: boolean;
  raidTargetId?: 'player' | FactionId;
  isVassalHelper?: boolean;
  rangedWeaponId?: string;
}

interface BossEntry {
  state: BossRuntimeState;
  rig: BossRig;
}

interface RemotePlayerVisual {
  state: RemotePlayerState;
  rig: CreatureRig;
  curPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  walkPhase: number;
  inEditor?: boolean;
  targetYaw?: number;
  curYaw?: number;
  metaHash?: string;
  attackAnim?: number;
  isGhost?: boolean;
}

interface AllyActor {
  id: string;
  name: string;
  role: SquadClass;
  originFactionId?: FactionId;
  recruited: boolean;
  level: number;
  xp: number;
  nextXp: number;
  rig: CreatureRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  walkPhase: number;
  hp: number;
  maxHp: number;
  attackCd: number;
  attackAnim: number;
  hitFlash: number;
  healRegenTimer: number;
  gatherTimer: number;
  homeOffset: THREE.Vector3;
  hasBatteringRam?: boolean;
  ramMesh?: THREE.Group | null;
  stuckTimer?: number;
  slideDir?: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  trailMesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  owner: 'player' | 'ally' | 'enemy' | 'remote_ally';
  active: boolean;
}

interface FloatingDmgRuntime {
  id: number;
  worldPos: THREE.Vector3;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _pDummy = new THREE.Object3D();

const SQUAD_NAMES_POOL = [
  'Риф',
  'Кора',
  'Шельф',
  'Грант',
  'Бриз',
  'Скала',
  'Клык',
  'Волна',
  'Прибой',
  'Лагуна',
];

function factionWeaponForStyle(
  weaponStyle: FactionCampState['weaponStyle'],
  eraIndex: EraIndex
): string {
  if (weaponStyle === 'heavy_axe') return eraIndex >= 3 ? 'melee_sword' : 'melee_stick';
  if (weaponStyle === 'musket_saber') return eraIndex >= 4 ? 'melee_saber' : 'melee_sword';
  if (weaponStyle === 'forest_bow') return eraIndex >= 2 ? 'melee_spear' : 'melee_stick';
  return getEraDefinition(eraIndex).unlockedMeleeWeaponId;
}

function factionPatternForStyle(weaponStyle: FactionCampState['weaponStyle']): SkinPattern {
  if (weaponStyle === 'heavy_axe') return 'tribal';
  if (weaponStyle === 'forest_bow') return 'camo';
  if (weaponStyle === 'musket_saber') return 'scales';
  return 'spots';
}

function factionRangedForStyle(
  weaponStyle: FactionCampState['weaponStyle'],
  eraIndex: EraIndex
): string {
  if (weaponStyle === 'musket_saber' && eraIndex >= 4) return 'ranged_musket';
  if (eraIndex >= 5) return 'ranged_plasma';
  if (eraIndex >= 3) return 'ranged_crossbow';
  if (eraIndex >= 2 || weaponStyle === 'forest_bow') return 'ranged_bow';
  return 'ranged_javelin';
}

export const WorldScene: React.FC<WorldSceneProps> = ({
  save,
  coopSession,
  mqttClient = null,
  mqttStatus = null,
  onSyncSave,
  onOpenEditor,
  onBackToMenu,
  onOpenCoopModal,
  onLeaveCoop,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef<CreatureSaveData>(save);
  saveRef.current = save;
  const coopSessionRef = useRef<CoopSessionConfig | null>(coopSession);
  coopSessionRef.current = coopSession;
  const mqttStatusRef = useRef<MqttRoomStatusSnapshot | null>(mqttStatus);
  mqttStatusRef.current = mqttStatus;

  const [progressionState, setProgressionState] = useState(() => save.progression);
  const progressionRef = useRef(progressionState);
  progressionRef.current = progressionState;

  const metrics = useMemo(
    () =>
      computeCreatureStats(
        save.parts,
        save.diet,
        progressionState.bonusStats,
        save.posture ?? 'aquatic'
      ),
    [save.parts, save.diet, progressionState, save.posture]
  );
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;

  const [gameState, setGameState] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const gameStateRef = useRef<'playing' | 'paused' | 'gameover'>('playing');
  gameStateRef.current = gameState;

  const [campModalOpen, setCampModalOpen] = useState(false);
  const campModalRef = useRef(false);
  campModalRef.current = campModalOpen;

  const [diplomacyFactionId, setDiplomacyFactionId] = useState<FactionId | null>(null);
  const diplomacyRef = useRef<FactionId | null>(diplomacyFactionId);
  diplomacyRef.current = diplomacyFactionId;

  const [conquestFaction, setConquestFaction] = useState<FactionCampState | null>(null);
  const conquestRef = useRef<FactionCampState | null>(conquestFaction);
  conquestRef.current = conquestFaction;

  const [mapOpen, setMapOpen] = useState(false);
  const mapOpenRef = useRef(false);
  mapOpenRef.current = mapOpen;

  const [focusMode, setFocusMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const initialVision = useMemo(
    () =>
      computeVisionProfile({
        parts: save.parts,
        intellect: metrics.core.intellect,
        eraIndex: save.eraIndex,
        timeOfDay: save.timeOfDay,
        isUnderwater: false,
        nearCampLight: false,
        rangedSkillLevel: save.skills.ranged.level,
      }),
    [save.parts, metrics.core.intellect, save.eraIndex, save.timeOfDay, save.skills.ranged.level]
  );

  const [hud, setHud] = useState<WorldHudSnapshot>(() => ({
    hp: save.needs.hp,
    maxHp: metrics.derived.maxHp,
    foodHealBuffer: save.needs.foodHealBuffer ?? 0,
    stamina: save.needs.stamina,
    maxStamina: metrics.derived.maxStamina,
    hunger: save.needs.hunger,
    thirst: save.needs.thirst,
    waterReserve: save.needs.waterReserve,
    fatigue: save.needs.fatigue,
    dnaPoints: save.dnaPoints,
    stones: save.inventory.stones,
    fruits: save.inventory.fruits,
    fish: save.inventory.fish,
    pearls: save.inventory.pearls ?? 0,
    ammo: normalizeAmmoInventory(save.ammo, save.inventory.stones),
    campResources: { ...save.campResources },
    eraIndex: save.eraIndex,
    eraSubStage: save.eraSubStage ?? 0,
    playerLevel: save.progression.level,
    playerXp: save.progression.xp,
    playerNextXp: save.progression.nextXp,
    unspentStatPoints: save.progression.unspentStatPoints,
    timeOfDay: save.timeOfDay,
    dayCount: save.dayCount,
    currentBiome: getBiomeAt(PLAYER_SPAWN_POS.x, PLAYER_SPAWN_POS.z),
    playerX: PLAYER_SPAWN_POS.x,
    playerZ: PLAYER_SPAWN_POS.z,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    onRampart: false,
    activeVehicleId: null,
    vehicles: normalizeVehicleFleet(save.vehicles),
    reconCamActive: false,
    pointerLocked: false,
    cursorFree: false,
    nearNest: false,
    nearFactionId: null,
    lookedTarget: null,
    contextHint: null,
    toast: null,
    squadCommand: save.squad.command,
    gatherFocus: 'all',
    gatherMenuOpen: false,
    squadFormation: save.squad.formation,
    squadMembers: save.squad.members,
    recruitedCount: save.squad.members.filter((m) => m.recruited).length,
    maxSquadSize: metrics.derived.maxSquadSize,
    recruitableNearby: false,
    hasBatteringRam: false,
    batteringRamCarrierName: null,
    meleeLevel: save.skills.melee.level,
    rangedLevel: save.skills.ranged.level,
    equippedMeleeId: save.skills.melee.equippedWeaponId,
    equippedRangedId: save.skills.ranged.equippedWeaponId,
    comboStep: 1,
    isAiming: false,
    hitmarkerActive: false,
    rearDanger: false,
    vision: initialVision,
    showVisionRing: false,
    cameraYawDeg: 0,
    compassMarkers: [],
    mapEntities: [],
    floatingDamages: [],
    factions: save.factions,
    killsCount: 0,
    gatheredCount: 0,
    sleeping: false,
    activeBoss: null,
    activeRaid: null,
    coopRoom: null,
    coopMarkers: [],
  }));

  const actionsRef = useRef<{
    setSquadCommand: (cmd: SquadCommand) => void;
    pressGatherKey: () => void;
    selectGatherFocus: (focus: GatherFocus) => void;
    cycleFormation: () => void;
    craftOrToggleBatteringRam: () => void;
    recruitAlly: (role?: SquadClass, costDna?: number) => void;
    sleepAtNest: () => void;
    drinkReserve: () => void;
    eatFromInventory: (kind: 'fruit' | 'fish') => void;
    eatBestFood: () => void;
    selectWeapon: (category: 'melee' | 'ranged', weaponId: string) => void;
    cycleMeleeWeapon: () => void;
    selectVehicle: (vehicleId: VehicleId | null) => void;
    repairVehicle: (vehicleId: VehicleId) => void;
    toggleReconCam: () => void;
    toggleCursorMode: () => void;
    craftWoodAmmo: (ammoType: AmmoType) => void;
    resupplyAmmoAtBase: (ammoType: AmmoType) => void;
    interact: () => void;
    respawn: () => void;
    spendStat: (stat: keyof CoreStats) => void;
    advanceEra: () => void;
    factionTrade: (offerId: string) => void;
    factionAlliance: (factionId: FactionId) => void;
    factionTribute: (factionId: FactionId) => void;
    factionHire: (factionId: FactionId, role: SquadClass) => void;
    hireTribeMercenary: (factionId: FactionId) => void;
    factionAttack: (factionId: FactionId) => void;
    conquestChoice: (factionId: FactionId, choice: ConquestChoice) => void;
    devAddDna: () => void;
    devAddResourcesXp: () => void;
    devSetEra: (era: EraIndex) => void;
    devToggleDayNight: () => void;
    devToggleVisionRing: () => void;
    sendCoopChat: (text: string) => void;
    shareSaveToRoom: () => void;
    flushSave: () => CreatureSaveData;
  }>({
    setSquadCommand: () => {},
    pressGatherKey: () => {},
    selectGatherFocus: () => {},
    cycleFormation: () => {},
    craftOrToggleBatteringRam: () => {},
    recruitAlly: () => {},
    sleepAtNest: () => {},
    drinkReserve: () => {},
    eatFromInventory: () => {},
    eatBestFood: () => {},
    selectWeapon: () => {},
    cycleMeleeWeapon: () => {},
    selectVehicle: () => {},
    repairVehicle: () => {},
    toggleReconCam: () => {},
    toggleCursorMode: () => {},
    craftWoodAmmo: () => {},
    resupplyAmmoAtBase: () => {},
    interact: () => {},
    respawn: () => {},
    spendStat: () => {},
    advanceEra: () => {},
    factionTrade: () => {},
    factionAlliance: () => {},
    factionTribute: () => {},
    factionHire: () => {},
    hireTribeMercenary: () => {},
    factionAttack: () => {},
    conquestChoice: () => {},
    devAddDna: () => {},
    devAddResourcesXp: () => {},
    devSetEra: () => {},
    devToggleDayNight: () => {},
    devToggleVisionRing: () => {},
    sendCoopChat: () => {},
    shareSaveToRoom: () => {},
    flushSave: () => saveRef.current,
  });

  // Track Fullscreen changes cleanly
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    document.body.dataset.state = gameState;
    if (
      (gameState !== 'playing' ||
        campModalOpen ||
        Boolean(diplomacyFactionId) ||
        Boolean(conquestFaction) ||
        mapOpen) &&
      document.pointerLockElement
    ) {
      document.exitPointerLock?.();
    }
  }, [gameState, campModalOpen, diplomacyFactionId, conquestFaction, mapOpen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStandardRenderer(container, isSoftwareGl);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#80cbf5');
    scene.background = skyColor;
    const fog = new THREE.Fog('#92d1f2', 18, 95);
    scene.fog = fog;

    const envTex = applyStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      56,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      480
    );

    const hemiLight = new THREE.HemisphereLight('#a8e0ff', '#5d823b', 0.68);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffefd0', 1.62);
    sunLight.position.set(45, 65, 35);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -52;
      sunLight.shadow.camera.right = 52;
      sunLight.shadow.camera.top = 52;
      sunLight.shadow.camera.bottom = -52;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 4-Biome Expanded Island + Water + InstancedMesh World Props
    const terrain = buildTerrainMesh();
    scene.add(terrain);

    const water = buildWaterMesh(isSoftwareGl);
    scene.add(water.mesh);

    const worldProps = buildWorldProps({ compact: false, includeStaticNest: false });
    scene.add(worldProps.group);

    // Runtime mutable state
    const initialAmmo = normalizeAmmoInventory(saveRef.current.ammo, saveRef.current.inventory.stones);
    const state = {
      needs: { ...saveRef.current.needs },
      dnaPoints: saveRef.current.dnaPoints,
      inventory: {
        ...saveRef.current.inventory,
        stones: initialAmmo.stones,
        pearls: saveRef.current.inventory.pearls ?? 0,
      },
      ammo: initialAmmo,
      campResources: { ...saveRef.current.campResources },
      eraIndex: saveRef.current.eraIndex as EraIndex,
      eraSubStage: (saveRef.current.eraSubStage ?? 0) as EraSubStage,
      skills: {
        melee: { ...saveRef.current.skills.melee },
        ranged: { ...saveRef.current.skills.ranged },
      },
      timeOfDay: saveRef.current.timeOfDay,
      dayCount: saveRef.current.dayCount,
      squadCommand: saveRef.current.squad.command as SquadCommand,
      gatherFocus: 'all' as GatherFocus,
      gatherMenuOpen: false,
      onRampart: false,
      hasBatteringRam: false,
      squadFormation: saveRef.current.squad.formation as SquadFormation,
      factions: saveRef.current.factions.map((f) => ({ ...f })) as FactionCampState[],
      activeVehicleId: null as VehicleId | null,
      vehicles: normalizeVehicleFleet(saveRef.current.vehicles) as VehicleFleetState,
      reconCamActive: false,
      pointerLocked: false,
      cursorFree: false,
      killsCount: 0,
      gatheredCount: 0,
      toast: null as string | null,
      toastTimer: 0,
      sleepTimer: 0,
      hitstop: 0,
      trauma: 0,
      hitmarkerTimer: 0,
      showVisionRing: false,
      lastTargetId: null as string | null,
    };

    let activeVehicleRig: VehicleRig | null = null;
    let vehicleRamCd = 0;

    let hudSyncTimer = 1;
    const syncHudQuick = () => {
      hudSyncTimer = 1;
      const ramCarrier = allies.find((a) => a.recruited && a.hasBatteringRam) ?? null;
      setHud((prev) => ({
        ...prev,
        hp: state.needs.hp,
        foodHealBuffer: state.needs.foodHealBuffer ?? 0,
        stamina: state.needs.stamina,
        hunger: state.needs.hunger,
        thirst: state.needs.thirst,
        waterReserve: state.needs.waterReserve,
        fatigue: state.needs.fatigue,
        dnaPoints: state.dnaPoints,
        stones: state.ammo.stones,
        fruits: state.inventory.fruits,
        fish: state.inventory.fish,
        pearls: state.inventory.pearls,
        ammo: { ...state.ammo },
        campResources: { ...state.campResources },
        eraIndex: state.eraIndex,
        eraSubStage: state.eraSubStage,
        playerLevel: progressionRef.current.level,
        playerXp: progressionRef.current.xp,
        playerNextXp: progressionRef.current.nextXp,
        unspentStatPoints: progressionRef.current.unspentStatPoints,
        timeOfDay: state.timeOfDay,
        dayCount: state.dayCount,
        onRampart: state.onRampart,
        activeVehicleId: state.activeVehicleId,
        vehicles: { ...state.vehicles },
        reconCamActive: state.reconCamActive,
        pointerLocked: state.pointerLocked,
        cursorFree: state.cursorFree,
        toast: state.toast,
        squadCommand: state.squadCommand,
        gatherFocus: state.gatherFocus,
        gatherMenuOpen: state.gatherMenuOpen,
        squadFormation: state.squadFormation,
        hasBatteringRam: state.hasBatteringRam,
        batteringRamCarrierName: ramCarrier?.name ?? null,
        equippedMeleeId: state.skills.melee.equippedWeaponId,
        equippedRangedId: state.skills.ranged.equippedWeaponId,
        showVisionRing: state.showVisionRing,
        factions: state.factions.map((f) => ({ ...f })),
      }));
    };

    const showToast = (msg: string, dur = 2.8) => {
      state.toast = msg;
      state.toastTimer = dur;
      syncHudQuick();
    };

    // Autonomous Player Settlement + 4 Distinct Biome Faction Settlements with Solid Breakable Walls
    let playerSettlement: SettlementBuildResult | null = null;
    const factionSettlements = new Map<FactionId, SettlementBuildResult>();
    let cachedWalls: SolidWallCollider[] = [];

    const refreshWallCache = () => {
      const list: SolidWallCollider[] = [];
      if (playerSettlement) list.push(...playerSettlement.walls);
      for (const fs of factionSettlements.values()) list.push(...fs.walls);
      cachedWalls = list;
    };

    const rebuildPlayerSettlement = (eraIdx: EraIndex, subStage: EraSubStage = state.eraSubStage) => {
      if (playerSettlement) {
        scene.remove(playerSettlement.group);
        playerSettlement.dispose();
      }
      playerSettlement = buildSettlement3D({
        ownerId: 'player',
        centerX: NEST_POS.x,
        centerZ: NEST_POS.z,
        eraIndex: eraIdx,
        subStage,
        primaryColor: saveRef.current.palette.primary,
        secondaryColor: saveRef.current.palette.secondary,
        includeShorePier: true,
        isSoftwareGl,
      });
      scene.add(playerSettlement.group);
      refreshWallCache();
    };
    rebuildPlayerSettlement(state.eraIndex, state.eraSubStage);

    const rebuildFactionSettlement = (faction: FactionCampState) => {
      const prev = factionSettlements.get(faction.id);
      if (prev) {
        scene.remove(prev.group);
        prev.dispose();
      }
      const isPlayerFlag = faction.relation === 'captured' || faction.relation === 'vassal';
      const built = buildSettlement3D({
        ownerId: faction.id,
        centerX: faction.posX,
        centerZ: faction.posZ,
        eraIndex: faction.eraIndex,
        subStage: faction.eraSubStage ?? 0,
        primaryColor: isPlayerFlag ? saveRef.current.palette.primary : faction.primaryColor,
        secondaryColor: isPlayerFlag ? saveRef.current.palette.secondary : faction.secondaryColor,
        includeShorePier: faction.id === 'neutral_trade',
        isSoftwareGl,
        scale: faction.settlementScale ?? 0.95,
      });
      scene.add(built.group);
      factionSettlements.set(faction.id, built);
      refreshWallCache();
    };
    for (const f of state.factions) {
      rebuildFactionSettlement(f);
    }

    // Visual Vision Radius Debug Ring (toggled in Dev panel)
    const visionRingGeo = new THREE.RingGeometry(0.96, 1.0, 48);
    visionRingGeo.rotateX(-Math.PI / 2);
    const visionRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const visionRingMesh = new THREE.Mesh(visionRingGeo, visionRingMat);
    visionRingMesh.visible = false;
    scene.add(visionRingMesh);

    // Ranged Aiming 3D Trajectory Line + Landing Target Ring
    const MAX_ARC_PTS = 32;
    const arcPositions = new Float32Array(MAX_ARC_PTS * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    const arcMat = new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.9 });
    const trajectoryLine = new THREE.Line(arcGeo, arcMat);
    trajectoryLine.visible = false;
    trajectoryLine.frustumCulled = false;
    scene.add(trajectoryLine);

    const landingRingGeo = new THREE.RingGeometry(0.32, 0.56, 20);
    landingRingGeo.rotateX(-Math.PI / 2);
    const landingRingMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const landingRing = new THREE.Mesh(landingRingGeo, landingRingMat);
    landingRing.visible = false;
    scene.add(landingRing);

    // Active home settlement (supports playing as any of the 5 island settlements in Co-op!)
    const activeCoop = coopSessionRef.current;
    const homeSettlementId: PlayableSettlementId = activeCoop?.settlementId ?? 'player';
    const homeSlot = getSettlementSlot(homeSettlementId);
    const homeCampPos = new THREE.Vector3(
      homeSettlementId === 'player' ? NEST_POS.x : homeSlot.posX,
      0,
      homeSettlementId === 'player' ? NEST_POS.z : homeSlot.posZ
    );
    homeCampPos.y = groundHeightAt(homeCampPos.x, homeCampPos.z);

    // If playing as one of the 4 biome settlements in Co-op, make that tribe allied to this player!
    if (homeSettlementId !== 'player') {
      const ownFac = state.factions.find((f) => f.id === homeSettlementId);
      if (ownFac) {
        ownFac.relation = 'allied';
        ownFac.reputation = 100;
        ownFac.discovered = true;
      }
    }

    // Player Rig & Physics State (with custom spine/head posture + visible 3D melee & ranged weapons!)
    const playerBodyPose = normalizeBodyPose(saveRef.current.bodyPose);
    const createPlayerRigInstance = () =>
      buildCreatureRig(saveRef.current.palette, saveRef.current.parts, {
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
        meleeWeaponId: state.skills.melee.equippedWeaponId,
        rangedWeaponId: state.skills.ranged.equippedWeaponId,
        eraGearIndex: state.eraIndex,
        posture: saveRef.current.posture ?? 'aquatic',
        bodyPose: playerBodyPose,
      });
    let playerRig = createPlayerRigInstance();
    const rebuildPlayerRig = () => {
      scene.remove(playerRig.root);
      playerRig.dispose();
      playerRig = createPlayerRigInstance();
      playerRig.root.position.copy(playerPos);
      playerRig.root.rotation.y = playerYaw;
      scene.add(playerRig.root);
    };
    const spawnX = activeCoop && homeSettlementId !== 'player' ? homeSlot.posX - 11 : PLAYER_SPAWN_POS.x;
    const spawnZ = activeCoop && homeSettlementId !== 'player' ? homeSlot.posZ + 11 : PLAYER_SPAWN_POS.z;
    const playerPos = new THREE.Vector3(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);
    const playerVel = new THREE.Vector3();
    let camYaw = -1.12;
    let playerYaw = camYaw + Math.PI;
    let playerWalkPhase = 0;
    let isGrounded = true;
    let coyoteTimer = 0;
    let jumpBuffer = 0;
    let doubleJumpAvailable = false;
    let airDashCd = 0;
    let playerSquashY = 1;
    let playerHitFlash = 0;
    let meleeCd = 0;
    let rangedCd = 0;
    let rangedRecoil = 0;
    let attackAnim = 0;
    let comboStep: 1 | 2 | 3 = 1;
    let comboResetTimer = 0;
    let isAimingRanged = false;
    let stepTimer = 0;

    playerRig.root.position.copy(playerPos);
    playerRig.root.rotation.y = playerYaw;
    scene.add(playerRig.root);

    let camPitch = 0.24;
    let camDist = 7.6;
    let lastMouseX: number | null = null;
    let lastMouseY: number | null = null;
    let mouseClientX: number | null = null;
    let mouseClientY: number | null = null;
    camera.position.set(
      playerPos.x + Math.sin(camYaw) * camDist,
      playerPos.y + 3.4,
      playerPos.z + Math.cos(camYaw) * camDist
    );

    // 3 Colossal Slow Bosses with Passive Aggro & Dodgeable Telegraphed Skills
    const bossEntries: BossEntry[] = BOSS_DEFINITIONS.map((def) => {
      const bState = createInitialBossState(def);
      const rig = buildBossRig(def);
      scene.add(rig.root);
      scene.add(rig.telegraphGroup);
      rig.update(bState, 0, 0.016);
      return { state: bState, rig };
    });

    // Online Co-op State & Remote Player Rigs (WebSocket or Serverless MQTT)
    const activeMqtt = mqttClient ?? null;
    const remotePlayers = new Map<string, RemotePlayerVisual>();
    const coopChatMessages: { name: string; text: string; ts: number }[] = [];
    const seenMqttKills = new Set<string>();
    let coopPlayerCount = 1;
    let coopStatusLabel = 'Подключение...';
    let mpClient: MultiplayerClient | null = null;
    let mqttUnsub: (() => void) | null = null;
    let mqttSnapshotTimer = 0;
    let coopAutoReviveTimer: number | null = null;
    let coopReviveHudTimer = 0;
    let activeRaidFactionName: string | null = null;

    // Build Allied Squad (supports own tribe AND unique mercenaries hired from neighboring tribes!)
    const buildAllyActor = (m: CreatureSaveData['squad']['members'][number], idx: number): AllyActor => {
      const mult = getSquadClassMultipliers(m.role);
      const eraDef = getEraDefinition(state.eraIndex);
      const originFac = m.originFactionId
        ? state.factions.find((f) => f.id === m.originFactionId) ?? null
        : null;
      const paletteForAlly = originFac
        ? {
            primary: originFac.primaryColor,
            secondary: originFac.secondaryColor,
            belly: '#f3dec0',
            limbs: originFac.secondaryColor,
            eyeIris: '#38bdf8',
            pattern: factionPatternForStyle(originFac.weaponStyle),
            eyeStyle: originFac.disposition === 'aggressive' ? ('slit' as const) : ('round' as const),
          }
        : saveRef.current.palette;
      const meleeW = originFac
        ? factionWeaponForStyle(originFac.weaponStyle, Math.max(state.eraIndex, originFac.eraIndex) as EraIndex)
        : eraDef.unlockedMeleeWeaponId;
      const rangedW = originFac
        ? factionRangedForStyle(originFac.weaponStyle, Math.max(state.eraIndex, originFac.eraIndex) as EraIndex)
        : eraDef.unlockedRangedWeaponId;

      const rig = buildCreatureRig(paletteForAlly, saveRef.current.parts, {
        maxAnisotropy: 2,
        meleeWeaponId: m.role === 'archer' ? 'melee_claws' : meleeW,
        rangedWeaponId: m.role === 'archer' ? rangedW : undefined,
        eraGearIndex: state.eraIndex,
        squadRole: m.role,
        factionBannerColor: originFac?.primaryColor,
        posture: saveRef.current.posture ?? 'aquatic',
        bodyPose: playerBodyPose,
      });
      const mercScale = originFac ? originFac.warriorScale * 0.96 : m.role === 'guardian' ? 1.02 : 0.9;
      rig.root.scale.setScalar(mercScale);
      const angle = (idx / 5) * Math.PI * 2 + 0.5;
      const offset = new THREE.Vector3(Math.cos(angle) * 4.5, 0, Math.sin(angle) * 4.5);
      const ax = homeCampPos.x + offset.x;
      const az = homeCampPos.z + offset.z;
      const pos = new THREE.Vector3(ax, groundHeightAt(ax, az), az);
      rig.root.position.copy(pos);
      scene.add(rig.root);

      const mercHpBonus = originFac ? 1.18 : 1.0;
      const calcMaxHp = Math.round(
        metricsRef.current.derived.maxHp * mult.hpMult * eraDef.squadHpMult * mercHpBonus * (1 + (m.level - 1) * 0.12)
      );
      return {
        id: m.id,
        name: m.name,
        role: m.role,
        originFactionId: m.originFactionId,
        recruited: m.recruited,
        level: m.level,
        xp: m.xp,
        nextXp: m.nextXp,
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: -1.4,
        walkPhase: idx * 1.3,
        hp: Math.min(calcMaxHp, Math.max(20, m.hp)),
        maxHp: calcMaxHp,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        healRegenTimer: 0,
        gatherTimer: 3 + idx * 1.5,
        homeOffset: offset,
      };
    };

    const allies: AllyActor[] = saveRef.current.squad.members.map((m, idx) => buildAllyActor(m, idx));

    const attachRamToAlly = (target: AllyActor | null) => {
      for (const a of allies) {
        if (a.ramMesh) {
          a.rig.root.remove(a.ramMesh);
          a.ramMesh = null;
        }
        a.hasBatteringRam = false;
      }
      if (target && target.recruited) {
        const ram = buildBatteringRamMesh();
        target.rig.root.add(ram);
        target.ramMesh = ram;
        target.hasBatteringRam = true;
      }
    };

    const ensureBatteringRamCarrier = (): AllyActor | null => {
      if (!state.hasBatteringRam) return null;
      const existing = allies.find((a) => a.recruited && a.hasBatteringRam);
      if (existing) {
        if (!existing.ramMesh) attachRamToAlly(existing);
        return existing;
      }
      const recruited = allies.filter((a) => a.recruited);
      if (recruited.length === 0) return null;
      const preferred =
        recruited.find((a) => a.role === 'guardian') ??
        recruited.find((a) => a.role === 'infantry') ??
        recruited[0];
      attachRamToAlly(preferred);
      return preferred;
    };

    const refreshAlliesEraGear = () => {
      const eraDef = getEraDefinition(state.eraIndex);
      for (const a of allies) {
        const oldPos = a.pos.clone();
        const wasRamCarrier = Boolean(a.hasBatteringRam);
        scene.remove(a.rig.root);
        a.rig.dispose();
        a.ramMesh = null;
        const mult = getSquadClassMultipliers(a.role);
        const originFac = a.originFactionId
          ? state.factions.find((f) => f.id === a.originFactionId) ?? null
          : null;
        const paletteForAlly = originFac
          ? {
              primary: originFac.primaryColor,
              secondary: originFac.secondaryColor,
              belly: '#f3dec0',
              limbs: originFac.secondaryColor,
              eyeIris: '#38bdf8',
              pattern: factionPatternForStyle(originFac.weaponStyle),
              eyeStyle: originFac.disposition === 'aggressive' ? ('slit' as const) : ('round' as const),
            }
          : saveRef.current.palette;
        a.rig = buildCreatureRig(paletteForAlly, saveRef.current.parts, {
          maxAnisotropy: 2,
          meleeWeaponId: a.role === 'archer' ? 'melee_claws' : eraDef.unlockedMeleeWeaponId,
          rangedWeaponId: a.role === 'archer' ? eraDef.unlockedRangedWeaponId : undefined,
          eraGearIndex: state.eraIndex,
          squadRole: a.role,
          factionBannerColor: originFac?.primaryColor,
          posture: saveRef.current.posture ?? 'aquatic',
          bodyPose: playerBodyPose,
        });
        a.rig.root.scale.setScalar(originFac ? originFac.warriorScale * 0.96 : a.role === 'guardian' ? 1.02 : 0.9);
        a.rig.root.position.copy(oldPos);
        scene.add(a.rig.root);
        if (wasRamCarrier && state.hasBatteringRam && a.recruited) {
          const ram = buildBatteringRamMesh();
          a.rig.root.add(ram);
          a.ramMesh = ram;
          a.hasBatteringRam = true;
        }
        const mercHpBonus = originFac ? 1.18 : 1.0;
        a.maxHp = Math.round(
          metricsRef.current.derived.maxHp * mult.hpMult * eraDef.squadHpMult * mercHpBonus * (1 + (a.level - 1) * 0.12)
        );
        a.hp = Math.min(a.maxHp, Math.max(a.hp, Math.round(a.maxHp * 0.75)));
      }
    };

    // Squad Permadeath: when a recruited warrior dies in battle, they are permanently lost!
    const damageAlly = (ally: AllyActor, dmg: number) => {
      if (!ally.recruited || ally.hp <= 0) return;
      ally.hp -= dmg;
      ally.hitFlash = 1.0;
      spawnFloatingDamage(ally.pos, `-${dmg}`, '#fb7185');
      if (ally.hp <= 0) {
        const fallenName = ally.name;
        spawnParticles(ally.pos, 18, '#fb7185', 5.2, 1.1);
        soundEngine.play('hurt');
        scene.remove(ally.rig.root);
        ally.rig.dispose();
        const idx = allies.indexOf(ally);
        if (idx >= 0) allies.splice(idx, 1);
        showToast(`☠ Боец ${fallenName} пал в бою! Наймите нового в лагере.`, 4.0);
      }
    };

    // Build 4 Distinct Faction Garrisons (Unique sizes, visible bows/weapons, living AI growth & raids!)
    const factionWarriors: FactionWarrior[] = [];
    let nextFactionWarriorSeq = 1;

    const spawnFactionWarrior = (
      f: FactionCampState,
      role: SquadClass,
      wi: number,
      totalSlots: number,
      isRaider = false,
      raidTargetId?: 'player' | FactionId,
      isVassalHelper = false
    ): FactionWarrior => {
      const wScale = f.warriorScale ?? 1.0;
      const wSpeedMult = Math.max(0.62, Math.min(1.16, 1 / Math.sqrt(wScale)));
      const meleeW = factionWeaponForStyle(f.weaponStyle, f.eraIndex);
      const rangedW = role === 'archer' ? factionRangedForStyle(f.weaponStyle, f.eraIndex) : undefined;
      const skinPat = factionPatternForStyle(f.weaponStyle);

      const angle = (wi / Math.max(1, totalSlots)) * Math.PI * 2 + 0.6;
      const distOut = (f.settlementScale ?? 1.0) * 14.2;
      const wx = f.posX + Math.cos(angle) * distOut;
      const wz = f.posZ + Math.sin(angle) * distOut;
      const wy = Math.max(0.2, groundHeightAt(wx, wz));
      const rig = buildCreatureRig(
        {
          primary: f.primaryColor,
          secondary: f.secondaryColor,
          belly: '#f3dec0',
          limbs: f.secondaryColor,
          eyeIris: isVassalHelper ? '#34d399' : f.disposition === 'aggressive' ? '#f97316' : '#38bdf8',
          pattern: skinPat,
          eyeStyle: f.disposition === 'aggressive' ? 'slit' : 'round',
        },
        saveRef.current.parts,
        {
          maxAnisotropy: 2,
          meleeWeaponId: role === 'archer' ? 'melee_claws' : meleeW,
          rangedWeaponId: rangedW,
          eraGearIndex: f.eraIndex,
          squadRole: role,
          factionBannerColor: isVassalHelper ? saveRef.current.palette.primary : f.primaryColor,
          posture: f.eraIndex >= 1 ? 'upright' : 'quadruped',
        }
      );
      rig.root.scale.setScalar(wScale);
      const pos = new THREE.Vector3(wx, wy, wz);
      rig.root.position.copy(pos);
      scene.add(rig.root);

      const baseHp = Math.round(
        (f.disposition === 'aggressive' ? 165 : 128) * (0.75 + wScale * 0.4) * (1 + f.eraIndex * 0.14)
      );
      const fw: FactionWarrior = {
        id: `${f.id}_w${nextFactionWarriorSeq++}`,
        factionId: f.id,
        name: isVassalHelper
          ? `${f.name} · Вассал`
          : `${f.name} · ${isRaider ? 'Налётчик' : SQUAD_CLASS_LABELS[role]}`,
        role,
        baseScale: wScale,
        speedMult: wSpeedMult,
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: Math.PI,
        homePos: pos.clone(),
        hp: baseHp,
        maxHp: baseHp,
        armor: f.eraIndex * 3 + Math.round(wScale * 4),
        alive: f.relation !== 'captured' || isVassalHelper,
        respawnTimer: 0,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        bleedTimer: 0,
        bleedTickCd: 0,
        walkPhase: wi,
        isRaider,
        raidTargetId,
        isVassalHelper,
        rangedWeaponId: rangedW,
      };
      rig.root.visible = fw.alive;
      factionWarriors.push(fw);
      return fw;
    };

    for (const f of state.factions) {
      const roles: SquadClass[] =
        f.weaponStyle === 'forest_bow'
          ? ['archer', 'archer', 'infantry']
          : f.weaponStyle === 'heavy_axe'
            ? ['guardian', 'guardian', 'infantry']
            : f.weaponStyle === 'musket_saber'
              ? ['guardian', 'archer', 'infantry']
              : ['infantry', 'archer'];
      roles.forEach((role, wi) => {
        spawnFactionWarrior(f, role, wi, roles.length, false);
      });
    }

    // 28 Diverse Wild Fauna Across Land + Deep Sea (including killable aquatic predators dropping pearls!)
    const wildSpawns: {
      archetype: WildArchetype;
      name: string;
      x: number;
      z: number;
      scale: number;
      hp: number;
      armor: number;
      dmg: number;
      dna: number;
      xp: number;
      isAquatic?: boolean;
      pearlReward?: number;
      primary?: string;
      secondary?: string;
      limbs?: string;
      pattern?: SkinPattern;
    }[] = [
      // Beach & Shoreline (tiny nimble critters + coastal crabs & predators)
      { archetype: 'scuttler', name: 'Песчаный крабик', x: -12, z: -26, scale: 0.48, hp: 28, armor: 3, dmg: 6, dna: 10, xp: 12, primary: '#f59e0b', secondary: '#fef08a', pattern: 'spots' },
      { archetype: 'grazer', name: 'Пляжный прыгун', x: -24, z: 32, scale: 0.56, hp: 32, armor: 1, dmg: 5, dna: 12, xp: 14, primary: '#38bdf8', secondary: '#fde047', pattern: 'biolum' },
      { archetype: 'scuttler', name: 'Панцирный краб', x: 8, z: -55, scale: 0.96, hp: 66, armor: 9, dmg: 11, dna: 20, xp: 24 },
      { archetype: 'scuttler', name: 'Коралловый краб', x: -42, z: 66, scale: 1.15, hp: 82, armor: 11, dmg: 13, dna: 24, xp: 26, primary: '#fb7185', secondary: '#2dd4bf', pattern: 'scales' },
      { archetype: 'predator', name: 'Береговой охотник', x: 26, z: -48, scale: 1.08, hp: 96, armor: 5, dmg: 16, dna: 32, xp: 34, primary: '#b91c1c', secondary: '#fbbf24', pattern: 'stripes' },

      // Shallow & Deep Sea Aquatic Enemies (Killable in water -> Fish food + DNA + Pearls 🦪!)
      { archetype: 'reef_shark', name: 'Рифовая акула', x: -58, z: -18, scale: 1.05, hp: 82, armor: 4, dmg: 14, dna: 26, xp: 28, isAquatic: true, pearlReward: 1, primary: '#3b82f6', secondary: '#cbd5e1', pattern: 'stripes' },
      { archetype: 'sea_ray', name: 'Электрический скат', x: -64, z: 26, scale: 1.0, hp: 68, armor: 3, dmg: 12, dna: 22, xp: 24, isAquatic: true, pearlReward: 1, primary: '#1e3a8a', secondary: '#38bdf8', pattern: 'biolum' },
      { archetype: 'abyssal_eel', name: 'Глубинный угорь', x: -78, z: -54, scale: 1.15, hp: 92, armor: 4, dmg: 16, dna: 30, xp: 32, isAquatic: true, pearlReward: 2, primary: '#0f766e', secondary: '#5eead4', pattern: 'biolum' },
      { archetype: 'reef_shark', name: 'Тигровая акула', x: -96, z: 8, scale: 1.38, hp: 135, armor: 7, dmg: 20, dna: 42, xp: 45, isAquatic: true, pearlReward: 2, primary: '#1d4ed8', secondary: '#fbbf24', pattern: 'stripes' },
      { archetype: 'sea_ray', name: 'Гигантский манта-охотник', x: -88, z: 88, scale: 1.45, hp: 128, armor: 6, dmg: 18, dna: 38, xp: 42, isAquatic: true, pearlReward: 2, primary: '#312e81', secondary: '#67e8f9', pattern: 'spots' },
      { archetype: 'abyssal_eel', name: 'Мурена бездны', x: -118, z: -12, scale: 1.42, hp: 142, armor: 6, dmg: 21, dna: 46, xp: 48, isAquatic: true, pearlReward: 3, primary: '#115e59', secondary: '#2dd4bf', pattern: 'scales' },
      { archetype: 'reef_shark', name: 'Океанская белая акула', x: -148, z: -88, scale: 1.62, hp: 175, armor: 9, dmg: 24, dna: 54, xp: 58, isAquatic: true, pearlReward: 3, primary: '#334155', secondary: '#e2e8f0', pattern: 'camo' },
      { archetype: 'sea_ray', name: 'Жемчужный скат', x: -140, z: 46, scale: 1.25, hp: 112, armor: 5, dmg: 16, dna: 36, xp: 40, isAquatic: true, pearlReward: 3, primary: '#4c1d95', secondary: '#f472b6', pattern: 'biolum' },

      // Forest (North, z < -30: tiny fast runners, colorful winged gliders, stalkers, forest gentle giant)
      { archetype: 'grazer', name: 'Лесной шмыгун', x: 52, z: -74, scale: 0.46, hp: 26, armor: 0, dmg: 4, dna: 11, xp: 12, primary: '#a3e635', secondary: '#facc15', pattern: 'spots' },
      { archetype: 'forest_flyer', name: 'Изумрудный летун', x: 84, z: -108, scale: 0.85, hp: 58, armor: 2, dmg: 12, dna: 22, xp: 24, primary: '#10b981', secondary: '#fde047', pattern: 'biolum' },
      { archetype: 'forest_flyer', name: 'Лазурный планировщик', x: 46, z: -124, scale: 1.04, hp: 72, armor: 3, dmg: 14, dna: 26, xp: 28, primary: '#06b6d4', secondary: '#f472b6', pattern: 'stripes' },
      { archetype: 'predator', name: 'Лесной сталкер', x: 112, z: -84, scale: 1.24, hp: 118, armor: 6, dmg: 19, dna: 38, xp: 40, primary: '#3f6212', secondary: '#f97316', pattern: 'camo' },
      { archetype: 'titan_grazer', name: 'Древний Лесной Титан', x: 96, z: -136, scale: 1.92, hp: 260, armor: 10, dmg: 22, dna: 68, xp: 70, primary: '#2d6a4f', secondary: '#d4a373', limbs: '#1b4332', pattern: 'camo' },

      // Plains (Central/East: tiny rodents, medium herds, fast steppe hunter, colossal titan herbivore!)
      { archetype: 'grazer', name: 'Степной грызун', x: 42, z: -12, scale: 0.45, hp: 24, armor: 0, dmg: 4, dna: 10, xp: 11, primary: '#eab308', secondary: '#fef9c3', pattern: 'spots' },
      { archetype: 'grazer', name: 'Луговой травоед', x: 64, z: 14, scale: 0.92, hp: 56, armor: 1, dmg: 8, dna: 18, xp: 18 },
      { archetype: 'grazer', name: 'Золотой пастух', x: 125, z: 18, scale: 1.18, hp: 82, armor: 3, dmg: 10, dna: 24, xp: 24, primary: '#d97706', secondary: '#fde68a', pattern: 'stripes' },
      { archetype: 'predator', name: 'Степной хищник', x: 96, z: -24, scale: 1.22, hp: 112, armor: 5, dmg: 18, dna: 36, xp: 38, primary: '#9a3412', secondary: '#fef08a', pattern: 'tribal' },
      { archetype: 'titan_grazer', name: 'Степной Бегемот-Титан', x: 148, z: 12, scale: 2.18, hp: 310, armor: 12, dmg: 26, dna: 82, xp: 85, primary: '#84a98c', secondary: '#e9c46a', limbs: '#52796f', pattern: 'spots' },

      // Mountains & Rocks (South-East, z > 55: armored rock crabs, ridge predators, slow colossal apex giants!)
      { archetype: 'scuttler', name: 'Скальный панцирник', x: 92, z: 86, scale: 1.42, hp: 138, armor: 16, dmg: 17, dna: 40, xp: 42, primary: '#64748b', secondary: '#f59e0b', pattern: 'scales' },
      { archetype: 'predator', name: 'Горный шипоспин', x: 74, z: 115, scale: 1.48, hp: 145, armor: 9, dmg: 22, dna: 46, xp: 48, primary: '#581c87', secondary: '#f43f5e', pattern: 'tribal' },
      { archetype: 'grazer', name: 'Горный прыгун-кроха', x: 112, z: 64, scale: 0.54, hp: 34, armor: 2, dmg: 6, dna: 14, xp: 15, primary: '#94a3b8', secondary: '#38bdf8', pattern: 'camo' },
      { archetype: 'colossus_predator', name: 'Горный Колосс-Хищник', x: 132, z: 98, scale: 2.2, hp: 340, armor: 14, dmg: 32, dna: 95, xp: 100, primary: '#4c1d3d', secondary: '#fb923c', limbs: '#2a1224', pattern: 'tribal' },
      { archetype: 'colossus_predator', name: 'Багровый Бегемот', x: 108, z: 142, scale: 1.98, hp: 290, armor: 12, dmg: 28, dna: 84, xp: 90, primary: '#7f1d1d', secondary: '#fde047', limbs: '#450a0a', pattern: 'stripes' },
    ];

    const wildActors: WildActor[] = wildSpawns.map((sp, i) => {
      const built = buildWildCreatureMesh(sp.archetype, {
        primary: sp.primary,
        secondary: sp.secondary,
        limbs: sp.limbs,
        pattern: sp.pattern,
      });
      const isAquatic = Boolean(sp.isAquatic);
      const gy = groundHeightAt(sp.x, sp.z);
      const swimDepth = WATER_LEVEL - 0.85 - (i % 3) * 0.25;
      const wy = isAquatic ? Math.max(gy + 0.85, swimDepth) : Math.max(0.25, gy);
      const pos = new THREE.Vector3(sp.x, wy, sp.z);
      built.root.position.copy(pos);
      built.root.scale.setScalar(sp.scale);
      scene.add(built.root);

      // Bigger creatures are heavier & noticeably slower; overall calmer & readable combat pacing!
      const speedMult = Math.max(0.38, Math.min(1.18, 0.85 / Math.pow(sp.scale, 0.72)));
      const sizeTag = isAquatic
        ? sp.scale >= 1.4
          ? 'Морской хищник'
          : 'Морской'
        : sp.scale <= 0.62
          ? 'Мелкий'
          : sp.scale >= 1.75
            ? 'Гигант'
            : sp.scale >= 1.3
              ? 'Крупный'
              : 'Средний';
      const scaledHp = Math.round(sp.hp * 1.35);
      // Wild & neutral fauna hit noticeably harder so survival, dodging, and eating food to heal matter!
      const scaledDmg = Math.max(7, Math.round(sp.dmg * 1.05));

      return {
        id: `wild_${i}`,
        archetype: sp.archetype,
        name: sp.name,
        sizeTag,
        baseScale: sp.scale,
        speedMult,
        attackDmg: scaledDmg,
        root: built.root,
        bodyMat: built.bodyMat,
        limbs: built.limbs,
        pos,
        vel: new THREE.Vector3(),
        yaw: i * 1.1,
        hp: scaledHp,
        maxHp: scaledHp,
        armor: sp.armor,
        dnaReward: sp.dna,
        xpReward: sp.xp,
        isAquatic,
        pearlReward: sp.pearlReward ?? 0,
        swimDepth,
        homePos: pos.clone(),
        state: 'wander',
        timer: 2 + i * 0.5,
        hitFlash: 0,
        bleedTimer: 0,
        bleedTickCd: 0,
        koTimer: 0,
        respawnTimer: 0,
        walkPhase: i,
      };
    });

    // Pooled Projectiles
    const projGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const trailGeo = new THREE.ConeGeometry(0.11, 0.9, 6);
    trailGeo.rotateX(Math.PI / 2);
    const projectiles: Projectile[] = Array.from({ length: 24 }, () => {
      const mat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 });
      const trailMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.65 });
      const mesh = new THREE.Mesh(projGeo, mat);
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      mesh.visible = false;
      trailMesh.visible = false;
      scene.add(mesh, trailMesh);
      return {
        mesh,
        trailMesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 14,
        owner: 'player',
        active: false,
      };
    });

    // Floating damage numbers
    let nextDmgId = 1;
    const floatingDmgs: FloatingDmgRuntime[] = [];
    const spawnFloatingDamage = (pos: THREE.Vector3, text: string, color: string) => {
      floatingDmgs.push({
        id: nextDmgId++,
        worldPos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 1.5, (Math.random() - 0.5) * 0.5)),
        text,
        color,
        life: 0.85,
        maxLife: 0.85,
      });
      if (floatingDmgs.length > 18) floatingDmgs.shift();
    };

    // Zero-GC Particle Ring Buffer
    const PARTICLE_COUNT = 110;
    const pGeo = new THREE.SphereGeometry(0.13, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleInst = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    particleInst.frustumCulled = false;
    scene.add(particleInst);

    const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -80,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      scale: 1,
      color: new THREE.Color('#ffffff'),
    }));
    let pCursor = 0;

    const spawnParticles = (origin: THREE.Vector3, count: number, hex: string, speed = 4.2, scale = 1.0) => {
      for (let i = 0; i < count; i++) {
        const p = particles[pCursor];
        pCursor = (pCursor + 1) % PARTICLE_COUNT;
        p.active = true;
        p.x = origin.x + (Math.random() - 0.5) * 0.5;
        p.y = origin.y + 0.55 + (Math.random() - 0.5) * 0.45;
        p.z = origin.z + (Math.random() - 0.5) * 0.5;
        const a = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.7);
        p.vx = Math.cos(a) * spd;
        p.vy = 1.8 + Math.random() * speed * 0.8;
        p.vz = Math.sin(a) * spd;
        p.maxLife = 0.35 + Math.random() * 0.35;
        p.life = p.maxLife;
        p.scale = scale * (0.65 + Math.random() * 0.7);
        p.color.set(hex);
      }
    };

    const grantPlayerXp = (amount: number) => {
      const res = awardPlayerXp(progressionRef.current, amount);
      progressionRef.current = res.updated;
      setProgressionState(res.updated);
      if (res.leveledUp) {
        soundEngine.play('dna');
        spawnParticles(playerPos, 24, '#fde047', 5.5, 1.3);
        showToast(`Уровень ${res.updated.level}! +2 очка характеристик`, 3.4);
      }
    };

    const grantAllyXp = (ally: AllyActor, amount: number) => {
      ally.xp += amount;
      while (ally.xp >= ally.nextXp) {
        ally.xp -= ally.nextXp;
        ally.level += 1;
        ally.nextXp = Math.round(ally.nextXp * 1.45);
        ally.maxHp = Math.round(ally.maxHp * 1.12);
        ally.hp = ally.maxHp;
        spawnParticles(ally.pos, 14, '#c084fc', 4.5, 1.1);
        showToast(`${ally.name}: ${getSquadRankTitle(ally.level)} (ур.${ally.level})!`);
      }
    };

    // Damage destructible settlement walls & gates!
    const canPlayerPassGate = (ownerId: string): boolean => {
      if (ownerId === homeSettlementId || ownerId === 'player') return true;
      const fac = state.factions.find((f) => f.id === ownerId);
      return (
        fac?.relation === 'allied' ||
        fac?.relation === 'captured' ||
        fac?.relation === 'vassal' ||
        fac?.relation === 'tributary'
      );
    };

    const damageWallNearPoint = (
      x: number,
      z: number,
      searchRadius: number,
      damage: number,
      allowOwnCamp = false,
      fromNetwork = false,
      attackerFactionId?: FactionId,
      isBatteringRam = false
    ): boolean => {
      const targetWall = findClosestWallAtPoint(
        x,
        z,
        searchRadius,
        cachedWalls,
        allowOwnCamp ? attackerFactionId : homeSettlementId
      );
      if (!targetWall) return false;
      const settlement =
        targetWall.ownerId === 'player'
          ? playerSettlement
          : factionSettlements.get(targetWall.ownerId as FactionId);
      if (!settlement) return false;

      const effectiveDmg = fromNetwork
        ? damage
        : computeWallSiegeDamage(damage, targetWall, isBatteringRam);
      const res = settlement.damageWall(targetWall.id, effectiveDmg);
      if (!res) return false;

      const wallPos = new THREE.Vector3(targetWall.centerX, groundHeightAt(targetWall.centerX, targetWall.centerZ) + 1.4, targetWall.centerZ);
      spawnParticles(
        wallPos,
        res.destroyed ? 30 : isBatteringRam ? 18 : 10,
        targetWall.isMainHall ? '#fbbf24' : targetWall.isGate ? '#b45309' : '#94a3b8',
        res.destroyed ? 7.4 : isBatteringRam ? 5.6 : 4.2,
        res.destroyed ? 1.5 : 0.95
      );
      spawnFloatingDamage(
        wallPos,
        res.destroyed
          ? res.isMainHall
            ? 'ШТАБ ПАЛ!'
            : 'ПРОЛОМ!'
          : isBatteringRam && targetWall.isGate
            ? `💥 -${effectiveDmg} ТАРАН!`
            : `-${effectiveDmg}`,
        res.destroyed || isBatteringRam ? '#fbbf24' : '#e2e8f0'
      );
      soundEngine.play('hit');
      if (!fromNetwork && !attackerFactionId) {
        state.hitmarkerTimer = 0.2;
        state.trauma = Math.min(1, state.trauma + (res.destroyed ? 0.45 : isBatteringRam ? 0.28 : 0.16));
        mpClient?.sendWallHit(targetWall.id, effectiveDmg);
        if (!isBatteringRam && !targetWall.isGate && !targetWall.isMainHall && (targetWall.eraIndex ?? 0) >= 2 && !res.destroyed) {
          showToast('Каменная стена крепка! Бейте ворота или отправьте союзника с тараном!', 2.6);
        }
      }

      if (targetWall.ownerId !== homeSettlementId && targetWall.ownerId !== 'player') {
        const fac = state.factions.find((f) => f.id === targetWall.ownerId);
        if (fac) {
          if (res.isMainHall && res.destroyed && !attackerFactionId) {
            if (fac.relation !== 'captured' && fac.relation !== 'vassal') {
              soundEngine.play('horn');
              setConquestFaction({ ...fac });
              showToast(`Главное здание «${fac.name}» разрушено! Выберите судьбу поселения!`, 4.5);
            }
          } else if (!attackerFactionId && fac.relation !== 'hostile' && fac.relation !== 'captured' && fac.relation !== 'vassal') {
            fac.relation = 'hostile';
            fac.reputation = -85;
            showToast(`Атака на укрепления! «${fac.name}» объявило войну!`, 3.4);
          } else if (res.destroyed && !attackerFactionId) {
            showToast(
              targetWall.isGate
                ? 'Ворота пробиты! Уничтожьте Главное здание для захвата!'
                : 'Стена разрушена! Проход открыт!',
              3.2
            );
          }
        }
      }
      return true;
    };

    const buildCurrentSave = (): CreatureSaveData => {
      const m = metricsRef.current;
      return {
        ...saveRef.current,
        version: 3,
        diet: m.derived.diet,
        stats: m.core,
        needs: { ...state.needs },
        dnaPoints: state.dnaPoints,
        eraIndex: state.eraIndex,
        eraSubStage: state.eraSubStage,
        era: getEraDefinition(state.eraIndex).legacyId,
        bodyPose: playerBodyPose,
        inventory: { ...state.inventory, stones: state.ammo.stones },
        ammo: { ...state.ammo },
        campResources: { ...state.campResources },
        vehicles: normalizeVehicleFleet(state.vehicles),
        factions: state.factions.map((f) => ({ ...f })),
        progression: { ...progressionRef.current, bonusStats: { ...progressionRef.current.bonusStats } },
        skills: {
          melee: { ...state.skills.melee },
          ranged: { ...state.skills.ranged },
        },
        timeOfDay: state.timeOfDay,
        dayCount: state.dayCount,
        squad: {
          command: state.squadCommand,
          formation: state.squadFormation,
          members: allies.map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            originFactionId: a.originFactionId,
            recruited: a.recruited,
            level: a.level,
            xp: a.xp,
            nextXp: a.nextXp,
            hp: Math.round(a.hp),
            maxHp: a.maxHp,
          })),
        },
      };
    };

    const applyEraUpgrade = (newEra: EraIndex, toastText: string, subStage: EraSubStage = 0) => {
      state.eraIndex = newEra;
      state.eraSubStage = subStage;
      const eraDef = getEraDefinition(newEra);
      state.skills.melee.equippedWeaponId = eraDef.unlockedMeleeWeaponId;
      state.skills.ranged.equippedWeaponId = eraDef.unlockedRangedWeaponId;
      rebuildPlayerRig();
      rebuildPlayerSettlement(newEra, subStage);
      refreshAlliesEraGear();
      for (const f of state.factions) {
        const targetFEra = Math.min(5, Math.max(f.eraIndex, Math.max(1, newEra - 1))) as EraIndex;
        if (targetFEra !== f.eraIndex) {
          f.eraIndex = targetFEra;
          rebuildFactionSettlement(f);
        }
      }
      spawnParticles(
        new THREE.Vector3(NEST_POS.x, groundHeightAt(NEST_POS.x, NEST_POS.z) + 2, NEST_POS.z),
        30,
        '#fbbf24',
        7.0,
        1.5
      );
      soundEngine.play('horn');
      showToast(toastText, 3.6);
    };

    const checkFactionCampCapture = (factionId: FactionId) => {
      const faction = state.factions.find((f) => f.id === factionId);
      if (!faction || faction.relation === 'captured') return;
      const remaining = factionWarriors.filter((w) => w.factionId === factionId && w.alive);
      if (remaining.length === 0) {
        faction.relation = 'captured';
        faction.reputation = 100;
        rebuildFactionSettlement(faction);
        state.dnaPoints += 75;
        state.campResources.wood += 10;
        state.campResources.stone += 10;
        state.campResources.ore += 8;
        grantPlayerXp(65);
        spawnParticles(
          new THREE.Vector3(faction.posX, groundHeightAt(faction.posX, faction.posZ) + 2, faction.posZ),
          32,
          saveRef.current.palette.primary,
          7.5,
          1.5
        );
        soundEngine.play('horn');
        showToast(`Город «${faction.name}» захвачен! (+75 ДНК и ресурсы)`, 4.2);
      }
    };

    const damageWild = (
      target: WildActor,
      dmg: number,
      knockDir: THREE.Vector3,
      knockForce: number,
      fromSkill: 'melee' | 'ranged' | 'ally',
      opts?: {
        isCrit?: boolean;
        appliesBleed?: boolean;
        hitstop?: number;
        sourceAlly?: AllyActor;
        fromRemoteMqtt?: boolean;
      }
    ) => {
      if (target.state === 'ko') return;
      target.hp -= dmg;
      target.hitFlash = 1.0;
      const massDamp = 1 / Math.max(0.7, target.baseScale);
      target.vel.x += knockDir.x * knockForce * massDamp;
      target.vel.z += knockDir.z * knockForce * massDamp;
      if (opts?.appliesBleed) {
        target.bleedTimer = 4.0;
        target.bleedTickCd = 1.0;
      }
      state.lastTargetId = target.id;

      spawnFloatingDamage(
        target.pos,
        opts?.isCrit ? `КРИТ -${dmg}!` : `-${dmg}`,
        opts?.isCrit ? '#fde047' : '#ffffff'
      );
      spawnParticles(target.pos, opts?.isCrit ? 18 : 12, opts?.isCrit ? '#fbbf24' : '#fde047', 5.0, 1.1);
      soundEngine.play('hit');

      if (!opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        state.hitstop = opts?.hitstop ?? 0.035;
        state.hitmarkerTimer = 0.22;
        state.trauma = Math.min(1, state.trauma + (opts?.isCrit ? 0.34 : 0.22));
        const xpGain = target.hp <= 0 ? 18 : 8;
        const res = awardSkillXp(state.skills[fromSkill], xpGain);
        state.skills[fromSkill] = res.updated;
        if (res.leveledUp) {
          showToast(`${fromSkill === 'melee' ? 'Ближний бой' : 'Дальний бой'} ур. ${res.updated.level}!`);
          soundEngine.play('dna');
        }
      } else if (opts?.sourceAlly) {
        grantAllyXp(opts.sourceAlly, target.hp <= 0 ? 22 : 6);
      }

      const wasKilled = target.hp <= 0;
      if (wasKilled) {
        target.hp = 0;
        target.state = 'ko';
        target.bleedTimer = 0;
        target.koTimer = 0.45;
        target.respawnTimer = 32;
        const killKey = `wild:${target.id}:${Math.floor(Date.now() / 4000)}`;
        seenMqttKills.add(killKey);
        if (seenMqttKills.size > 200) seenMqttKills.clear();
        state.killsCount += 1;
        state.dnaPoints += target.dnaReward;
        grantPlayerXp(target.xpReward);
        if (!opts?.fromRemoteMqtt) {
          const ate = applyFoodEffect(
            state.needs,
            target.isAquatic ? 'fish' : 'meat',
            metricsRef.current.derived.diet,
            metricsRef.current.derived.maxHp,
            metricsRef.current.derived.harvestBonus
          );
          state.needs = ate.needs;
        }
        if (target.isAquatic) {
          if (!opts?.fromRemoteMqtt) {
            state.inventory.fish += 1;
            state.inventory.pearls += target.pearlReward;
          }
          spawnParticles(target.pos, 24, '#38bdf8', 5.8, 1.35);
          soundEngine.play('dna');
          showToast(
            `Победа в воде: ${target.name} (+${target.dnaReward} ДНК${!opts?.fromRemoteMqtt ? `, +${target.pearlReward} 🦪 Жемчуг, +1 🐟` : ''})`,
            3.6
          );
        } else {
          spawnParticles(target.pos, 22, '#2dd4bf', 5.8, 1.3);
          soundEngine.play('dna');
          showToast(`Победа: ${target.name} (+${target.dnaReward} ДНК)`);
        }
      } else {
        const isPassive = target.archetype === 'grazer' || target.archetype === 'forest_flyer';
        target.state = isPassive ? 'flee' : 'chase';
        target.timer = 6.0;
      }

      if (activeMqtt && !opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        const isHost = activeMqtt.isHost();
        activeMqtt.publishEvent({
          type: 'enemy_hit',
          fromId: activeMqtt.playerId,
          targetKind: 'wild',
          targetId: target.id,
          damage: dmg,
          fromPosX: playerPos.x,
          fromPosZ: playerPos.z,
          confirmedByHost: isHost,
          confirmedHp: Math.max(0, Math.round(target.hp)),
          killed: wasKilled,
          dnaReward: target.dnaReward,
          xpReward: target.xpReward,
        });
      }
    };

    const damageFactionWarrior = (
      target: FactionWarrior,
      dmg: number,
      knockDir: THREE.Vector3,
      knockForce: number,
      fromSkill: 'melee' | 'ranged' | 'ally',
      opts?: {
        isCrit?: boolean;
        appliesBleed?: boolean;
        hitstop?: number;
        sourceAlly?: AllyActor;
        fromRemoteMqtt?: boolean;
      }
    ) => {
      if (!target.alive) return;
      const faction = state.factions.find((f) => f.id === target.factionId);
      if (faction && faction.relation !== 'hostile' && faction.relation !== 'captured') {
        faction.relation = 'hostile';
        faction.reputation = -80;
        showToast(`«${faction.name}» вступило в бой!`, 3.2);
      }

      target.hp -= dmg;
      target.hitFlash = 1.0;
      target.vel.x += knockDir.x * knockForce;
      target.vel.z += knockDir.z * knockForce;
      if (opts?.appliesBleed) {
        target.bleedTimer = 4.0;
        target.bleedTickCd = 1.0;
      }
      state.lastTargetId = target.id;

      spawnFloatingDamage(
        target.pos,
        opts?.isCrit ? `КРИТ -${dmg}!` : `-${dmg}`,
        opts?.isCrit ? '#fde047' : '#fda4af'
      );
      spawnParticles(target.pos, 14, '#fb7185', 5.0, 1.1);
      soundEngine.play('hit');

      if (!opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        state.hitstop = opts?.hitstop ?? 0.035;
        state.hitmarkerTimer = 0.22;
        state.trauma = Math.min(1, state.trauma + 0.26);
        const res = awardSkillXp(state.skills[fromSkill], target.hp <= 0 ? 24 : 9);
        state.skills[fromSkill] = res.updated;
      } else if (opts?.sourceAlly) {
        grantAllyXp(opts.sourceAlly, target.hp <= 0 ? 28 : 8);
      }

      const wasKilled = target.hp <= 0;
      if (wasKilled) {
        target.hp = 0;
        target.alive = false;
        target.rig.root.visible = false;
        target.respawnTimer = target.isRaider ? 9999 : 55;
        seenMqttKills.add(`faction:${target.id}:${Math.floor(Date.now() / 4000)}`);
        state.killsCount += 1;
        state.dnaPoints += 28;
        grantPlayerXp(36);
        spawnParticles(target.pos, 20, '#f43f5e', 5.8, 1.3);
        if (target.isRaider) {
          const leftRaiders = factionWarriors.filter((w) => w.isRaider && w.alive).length;
          if (leftRaiders === 0) {
            activeRaidFactionName = null;
            for (const f of state.factions) f.isRaiding = false;
            state.dnaPoints += 45;
            grantPlayerXp(40);
            soundEngine.play('horn');
            showToast('Набег отбит! Поселение в безопасности (+45 ДНК)', 4.0);
          }
        } else {
          checkFactionCampCapture(target.factionId);
        }
      }

      if (activeMqtt && !opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        const isHost = activeMqtt.isHost();
        activeMqtt.publishEvent({
          type: 'enemy_hit',
          fromId: activeMqtt.playerId,
          targetKind: 'faction',
          targetId: target.id,
          damage: dmg,
          fromPosX: playerPos.x,
          fromPosZ: playerPos.z,
          confirmedByHost: isHost,
          confirmedHp: Math.max(0, Math.round(target.hp)),
          killed: wasKilled,
          dnaReward: 28,
          xpReward: 36,
        });
      }
    };

    const damageBoss = (
      entry: BossEntry,
      rawDmg: number,
      fromSkill: 'melee' | 'ranged' | 'ally' | 'remote',
      opts?: { isCrit?: boolean; sourceAlly?: AllyActor; fromRemoteMqtt?: boolean }
    ) => {
      const boss = entry.state;
      if (boss.state === 'dead') return;

      if (!boss.provoked) {
        boss.provoked = true;
        boss.state = 'chase';
        boss.skillCooldown = 2.4;
        soundEngine.play('horn');
        showToast(`${boss.def.name} пробудился! Уклоняйтесь от красных зон!`, 3.6);
      }

      const armorMult = 1 - Math.min(0.45, boss.def.armor * 0.014);
      const staggerBonus = boss.state === 'staggered' ? 1.35 : 1.0;
      const dmg = Math.max(3, Math.round(rawDmg * armorMult * staggerBonus));

      boss.hp = Math.max(0, boss.hp - dmg);
      entry.rig.hitFlash = 1.0;
      const bossBaseY = boss.def.isAquatic
        ? Math.max(groundHeightAt(boss.x, boss.z) + 1.0, WATER_LEVEL - 0.5)
        : groundHeightAt(boss.x, boss.z);
      const bPos = new THREE.Vector3(boss.x, bossBaseY + 2.0, boss.z);

      spawnFloatingDamage(
        bPos,
        boss.state === 'staggered' ? `УЯЗВ. -${dmg}!` : opts?.isCrit ? `КРИТ -${dmg}!` : `-${dmg}`,
        boss.state === 'staggered' ? '#fde047' : '#fb923c'
      );
      spawnParticles(bPos, 14, boss.def.accentColor, 5.5, 1.2);
      soundEngine.play('hit');

      if (!opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        state.hitstop = 0.03;
        state.hitmarkerTimer = 0.22;
        state.trauma = Math.min(1, state.trauma + 0.24);
        const res = awardSkillXp(state.skills[fromSkill], boss.hp <= 0 ? 45 : 10);
        state.skills[fromSkill] = res.updated;
        mpClient?.sendBossHit(boss.def.id, dmg);
      } else if (opts?.sourceAlly) {
        grantAllyXp(opts.sourceAlly, boss.hp <= 0 ? 45 : 8);
      }

      const wasKilled = boss.hp <= 0;
      if (wasKilled) {
        boss.hp = 0;
        boss.state = 'dead';
        boss.provoked = false;
        boss.respawnTimer = 120;
        seenMqttKills.add(`boss:${boss.def.id}:${Math.floor(Date.now() / 4000)}`);
        state.killsCount += 1;
        state.dnaPoints += boss.def.dnaReward;
        grantPlayerXp(boss.def.xpReward);
        const pearlGain = boss.def.pearlReward ?? 0;
        const fishGain = boss.def.fishReward ?? 0;
        if (pearlGain > 0) state.inventory.pearls += pearlGain;
        if (fishGain > 0) state.inventory.fish += fishGain;
        spawnParticles(bPos, 32, boss.def.isAquatic ? '#38bdf8' : '#fde047', 7.5, 1.6);
        soundEngine.play('horn');
        const extraLoot =
          pearlGain > 0 || fishGain > 0 ? `, +${pearlGain} 🦪, +${fishGain} 🐟` : '';
        showToast(
          `Босс повержен: ${boss.def.name}! (+${boss.def.dnaReward} ДНК, +${boss.def.xpReward} XP${extraLoot})`,
          5.2
        );
      }

      if (activeMqtt && !opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        const isHost = activeMqtt.isHost();
        activeMqtt.publishEvent({
          type: 'enemy_hit',
          fromId: activeMqtt.playerId,
          targetKind: 'boss',
          targetId: boss.def.id,
          damage: rawDmg,
          fromPosX: playerPos.x,
          fromPosZ: playerPos.z,
          confirmedByHost: isHost,
          confirmedHp: Math.max(0, Math.round(boss.hp)),
          killed: wasKilled,
          dnaReward: boss.def.dnaReward,
          xpReward: boss.def.xpReward,
        });
      }
    };

    // Connect Online Co-op WebSocket Client if room session is active
    if (activeCoop) {
      const client = new MultiplayerClient(
        activeCoop.roomCode,
        activeCoop.playerName,
        homeSettlementId,
        {
          onStatusChange: (status) => {
            coopStatusLabel =
              status === 'connected'
                ? 'Онлайн'
                : status === 'reconnecting'
                  ? 'Переподкл...'
                  : status === 'connecting'
                    ? 'Подключение...'
                    : 'Отключён';
          },
          onConnected: ({ room, initialPlayers }) => {
            coopPlayerCount = room.players.length;
            showToast(`Кооператив: комната ${room.code} (${homeSlot.name})`, 3.6);
            for (const rpState of initialPlayers) {
              if (rpState.playerId === client.playerId) continue;
              const rig = buildCreatureRig(rpState.palette, rpState.parts, {
                maxAnisotropy: 2,
                meleeWeaponId: rpState.meleeWeaponId,
                rangedWeaponId: rpState.rangedWeaponId,
                eraGearIndex: rpState.eraIndex,
                posture: rpState.posture,
                bodyPose: rpState.bodyPose,
                factionBannerColor: getSettlementSlot(rpState.settlementId).primaryColor,
              });
              const p = new THREE.Vector3(rpState.x, rpState.y, rpState.z);
              rig.root.position.copy(p);
              scene.add(rig.root);
              remotePlayers.set(rpState.playerId, {
                state: rpState,
                rig,
                curPos: p.clone(),
                targetPos: p.clone(),
                walkPhase: 0,
              });
            }
          },
          onRoomState: (room, notice) => {
            coopPlayerCount = room.players.length;
            if (notice) showToast(notice, 3.2);
          },
          onPlayerState: (rpState) => {
            if (rpState.playerId === client.playerId) return;
            const existing = remotePlayers.get(rpState.playerId);
            if (existing) {
              existing.state = rpState;
              existing.targetPos.set(rpState.x, rpState.y, rpState.z);
            } else {
              const rig = buildCreatureRig(rpState.palette, rpState.parts, {
                maxAnisotropy: 2,
                meleeWeaponId: rpState.meleeWeaponId,
                rangedWeaponId: rpState.rangedWeaponId,
                eraGearIndex: rpState.eraIndex,
                posture: rpState.posture,
                bodyPose: rpState.bodyPose,
                factionBannerColor: getSettlementSlot(rpState.settlementId).primaryColor,
              });
              const p = new THREE.Vector3(rpState.x, rpState.y, rpState.z);
              rig.root.position.copy(p);
              scene.add(rig.root);
              remotePlayers.set(rpState.playerId, {
                state: rpState,
                rig,
                curPos: p.clone(),
                targetPos: p.clone(),
                walkPhase: 0,
              });
            }
          },
          onPlayerLeft: (pid, name) => {
            const existing = remotePlayers.get(pid);
            if (existing) {
              scene.remove(existing.rig.root);
              existing.rig.dispose();
              remotePlayers.delete(pid);
            }
            if (name) showToast(`${name} вышел из комнаты`, 2.6);
          },
          onBossHit: (bossId, dmg) => {
            const entry = bossEntries.find((b) => b.state.def.id === bossId);
            if (entry) damageBoss(entry, dmg, 'remote');
          },
          onWallHit: (wallId, dmg) => {
            const w = cachedWalls.find((cw) => cw.id === wallId);
            if (w) damageWallNearPoint(w.centerX, w.centerZ, 1.5, dmg, true, true);
          },
          onChat: (msg) => {
            coopChatMessages.push({ name: msg.name, text: msg.text, ts: msg.ts });
            if (coopChatMessages.length > 30) coopChatMessages.shift();
            showToast(`${msg.name}: ${msg.text}`, 3.0);
          },
          onSaveLoaded: (sharedSaveJson, byName) => {
            const parsed = parseSporeAnalogDna(sharedSaveJson);
            if (parsed.ok) {
              state.eraIndex = parsed.data.eraIndex;
              state.campResources = { ...parsed.data.campResources };
              state.factions = parsed.data.factions.map((f) => ({ ...f }));
              rebuildPlayerSettlement(state.eraIndex);
              for (const f of state.factions) rebuildFactionSettlement(f);
              showToast(`${byName} загрузил общий мир (Эпоха ${state.eraIndex})!`, 4.0);
            }
          },
          onError: (err) => {
            showToast(err, 3.6);
          },
        }
      );
      mpClient = client;
      client.connect();
    }

    // Helpers for MQTT Remote 3D Creatures (no dynamic shadows for 60 FPS + translucent editor ghost mode)
    const disableRigShadows = (rig: CreatureRig) => {
      rig.root.traverse((obj) => {
        obj.castShadow = false;
        obj.receiveShadow = false;
      });
    };

    const applyRigGhostMode = (rig: CreatureRig, ghost: boolean) => {
      rig.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if ('opacity' in mat && 'transparent' in mat) {
            const mMat = mat as THREE.Material & { opacity: number; transparent: boolean };
            mMat.transparent = ghost;
            mMat.opacity = ghost ? 0.42 : 1.0;
            mMat.needsUpdate = true;
          }
        }
      });
    };

    const lerpAngle = (a: number, b: number, t: number): number => {
      let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return a + diff * t;
    };

    const computeNestSpotForPeer = (playerId: string): THREE.Vector3 => {
      let h = 0;
      for (let i = 0; i < playerId.length; i++) h = (h * 31 + playerId.charCodeAt(i)) | 0;
      const ang = ((Math.abs(h) % 360) * Math.PI) / 180;
      const rx = NEST_POS.x + Math.cos(ang) * 4.2;
      const rz = NEST_POS.z + Math.sin(ang) * 4.2;
      return new THREE.Vector3(rx, groundHeightAt(rx, rz) + 0.12, rz);
    };

    const reviveLocalPlayerInCoop = (rx: number, ry: number, rz: number, notice: string) => {
      const mNow = metricsRef.current;
      const safeY = Math.max(groundHeightAt(rx, rz), ry);
      playerPos.set(rx, safeY, rz);
      playerVel.set(0, 0, 0);
      state.needs = {
        ...state.needs,
        hp: Math.round(mNow.derived.maxHp * 0.65),
        stamina: mNow.derived.maxStamina,
        hunger: Math.max(55, state.needs.hunger),
        thirst: Math.max(55, state.needs.thirst),
        fatigue: Math.min(25, state.needs.fatigue),
      };
      coopAutoReviveTimer = null;
      setGameState('playing');
      spawnParticles(playerPos, 20, '#38bdf8', 5.2, 1.2);
      soundEngine.play('dna');
      showToast(notice, 3.6);
    };

    const sendMqttWorldSnapshot = () => {
      if (!activeMqtt || !activeMqtt.isHost()) return;
      activeMqtt.publishWorldSnapshot({
        timeOfDay: Number(state.timeOfDay.toFixed(4)),
        dayCount: state.dayCount,
        eraIndex: state.eraIndex,
        eraSubStage: state.eraSubStage,
        campResources: { ...state.campResources },
        wild: wildActors.map((w) => ({
          id: w.id,
          x: Math.round(w.pos.x * 10) / 10,
          y: Math.round(w.pos.y * 10) / 10,
          z: Math.round(w.pos.z * 10) / 10,
          hp: Math.max(0, Math.round(w.hp)),
          state: w.state,
        })),
        fishAliveMask: worldProps.fishAgents.map((f) => f.alive),
        fruitsMask: worldProps.fruitNodes.map((n) => n.hasFruit),
        stonesCollectedMask: worldProps.stoneNodes.map((s) => s.collected),
        resourcesCollectedMask: worldProps.resourceNodes.map((r) => r.collected),
      });
    };

    const applyMqttWorldSnapshot = (snap: MqttWorldSnapshot) => {
      if (!activeMqtt || activeMqtt.isHost()) return;
      if (typeof snap.timeOfDay === 'number' && Number.isFinite(snap.timeOfDay)) {
        state.timeOfDay = Math.max(0, Math.min(1, snap.timeOfDay));
      }
      if (typeof snap.dayCount === 'number' && snap.dayCount >= 1) {
        state.dayCount = Math.round(snap.dayCount);
      }
      if (snap.campResources && typeof snap.campResources === 'object') {
        state.campResources = {
          wood: Math.max(0, Math.round(Number(snap.campResources.wood) || 0)),
          stone: Math.max(0, Math.round(Number(snap.campResources.stone) || 0)),
          ore: Math.max(0, Math.round(Number(snap.campResources.ore) || 0)),
        };
      }
      if (
        typeof snap.eraIndex === 'number' &&
        snap.eraIndex >= 0 &&
        snap.eraIndex <= 5 &&
        (snap.eraIndex !== state.eraIndex || (snap.eraSubStage ?? 0) !== state.eraSubStage)
      ) {
        state.eraIndex = snap.eraIndex as EraIndex;
        state.eraSubStage = snap.eraSubStage === 1 ? 1 : 0;
        rebuildPlayerSettlement(state.eraIndex, state.eraSubStage);
        refreshAlliesEraGear();
      }
      if (Array.isArray(snap.wild)) {
        const byId = new Map<string, WildActor>();
        for (const w of wildActors) byId.set(w.id, w);
        for (const item of snap.wild) {
          const w = byId.get(item.id);
          if (!w) continue;
          if (item.state === 'ko' || item.hp <= 0) {
            if (w.state !== 'ko') {
              w.hp = 0;
              w.state = 'ko';
              w.koTimer = 0.25;
              w.respawnTimer = 32;
            }
          } else {
            if (w.state === 'ko') {
              w.state = 'wander';
              w.root.visible = true;
            }
            w.hp = Math.min(w.maxHp, Math.max(1, item.hp));
            const distErr = Math.hypot(w.pos.x - item.x, w.pos.z - item.z);
            if (distErr > 1.8) {
              w.pos.lerp(_v1.set(item.x, item.y, item.z), distErr > 12 ? 0.8 : 0.38);
            }
          }
        }
      }
      if (Array.isArray(snap.fishAliveMask)) {
        for (let i = 0; i < Math.min(snap.fishAliveMask.length, worldProps.fishAgents.length); i++) {
          if (!snap.fishAliveMask[i] && worldProps.fishAgents[i].alive) {
            worldProps.fishAgents[i].alive = false;
            worldProps.fishAgents[i].respawnTimer = 20;
          }
        }
      }
      if (Array.isArray(snap.fruitsMask)) {
        for (let i = 0; i < Math.min(snap.fruitsMask.length, worldProps.fruitNodes.length); i++) {
          if (!snap.fruitsMask[i] && worldProps.fruitNodes[i].hasFruit) {
            worldProps.markFruitCollected(worldProps.fruitNodes[i]);
          }
        }
      }
      if (Array.isArray(snap.stonesCollectedMask)) {
        for (let i = 0; i < Math.min(snap.stonesCollectedMask.length, worldProps.stoneNodes.length); i++) {
          if (snap.stonesCollectedMask[i] && !worldProps.stoneNodes[i].collected) {
            worldProps.markStoneCollected(worldProps.stoneNodes[i]);
          }
        }
      }
      if (Array.isArray(snap.resourcesCollectedMask)) {
        for (let i = 0; i < Math.min(snap.resourcesCollectedMask.length, worldProps.resourceNodes.length); i++) {
          if (snap.resourcesCollectedMask[i] && !worldProps.resourceNodes[i].collected) {
            worldProps.markResourceCollected(worldProps.resourceNodes[i]);
          }
        }
      }
    };

    const upsertMqttRemotePlayer = (meta: MqttPlayerMeta, liveState?: MqttPlayerState | null) => {
      const metaHash = JSON.stringify([
        meta.palette,
        meta.parts,
        meta.posture,
        meta.bodyPose,
        meta.meleeWeaponId,
        meta.rangedWeaponId,
        meta.eraIndex,
      ]);
      const existing = remotePlayers.get(meta.playerId);
      const nestSpot = computeNestSpotForPeer(meta.playerId);
      const targetPos = meta.inEditor
        ? nestSpot
        : liveState
          ? new THREE.Vector3(liveState.x, liveState.y, liveState.z)
          : existing
            ? existing.targetPos.clone()
            : nestSpot;

      const nextRpState: RemotePlayerState = {
        playerId: meta.playerId,
        name: meta.name,
        settlementId: meta.settlementId,
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        yaw: liveState?.rotY ?? existing?.state.yaw ?? 0,
        hp: liveState?.hp ?? existing?.state.hp ?? 120,
        maxHp: liveState?.maxHp ?? existing?.state.maxHp ?? 120,
        eraIndex: liveState?.era ?? meta.eraIndex,
        meleeWeaponId: meta.meleeWeaponId,
        rangedWeaponId: meta.rangedWeaponId,
        posture: meta.posture,
        bodyPose: meta.bodyPose,
        palette: meta.palette,
        parts: meta.parts,
        vehicleId: liveState?.vehicleId ?? null,
        moveSpeed: liveState?.anim === 'move' ? 6.0 : 0,
        isSwimming: liveState?.mode === 'swim',
        isFlying: liveState?.mode === 'fly',
        attackProgress: liveState?.anim === 'melee' ? 0.5 : 0,
        isAimingRanged: liveState?.anim === 'range',
        updatedAt: meta.updatedAt,
      };

      if (existing && existing.metaHash === metaHash) {
        const wasInEditor = Boolean(existing.inEditor);
        existing.state = nextRpState;
        existing.inEditor = meta.inEditor;
        if (meta.inEditor) existing.targetPos.copy(nestSpot);
        if (existing.isGhost !== meta.inEditor) {
          applyRigGhostMode(existing.rig, meta.inEditor);
          existing.isGhost = meta.inEditor;
        }
        if (!wasInEditor && meta.inEditor) {
          showToast(`${meta.name} настраивает существо в редакторе…`, 2.6);
        } else if (wasInEditor && !meta.inEditor) {
          showToast(`${meta.name} вернулся из редактора!`, 2.6);
        }
        return;
      }

      if (existing) {
        scene.remove(existing.rig.root);
        existing.rig.dispose();
      }
      const rig = buildCreatureRig(meta.palette, meta.parts, {
        maxAnisotropy: 2,
        meleeWeaponId: meta.meleeWeaponId,
        rangedWeaponId: meta.rangedWeaponId,
        eraGearIndex: meta.eraIndex,
        posture: meta.posture,
        bodyPose: meta.bodyPose,
        factionBannerColor: '#38bdf8',
      });
      disableRigShadows(rig);
      applyRigGhostMode(rig, meta.inEditor);
      const startPos = existing ? existing.curPos.clone() : targetPos.clone();
      rig.root.position.copy(startPos);
      scene.add(rig.root);
      remotePlayers.set(meta.playerId, {
        state: nextRpState,
        rig,
        curPos: startPos,
        targetPos: targetPos.clone(),
        walkPhase: existing?.walkPhase ?? 0,
        inEditor: meta.inEditor,
        targetYaw: nextRpState.yaw,
        curYaw: existing?.curYaw ?? nextRpState.yaw,
        metaHash,
        attackAnim: existing?.attackAnim ?? 0,
        isGhost: meta.inEditor,
      });
      if (!existing) {
        showToast(`${meta.name} присоединился к комнате #${activeMqtt?.roomCode ?? ''}!`, 3.0);
      }
    };

    const fireProjectile = (
      origin: THREE.Vector3,
      velocity: THREE.Vector3,
      damage: number,
      owner: 'player' | 'ally' | 'enemy' | 'remote_ally',
      eraIdx: EraIndex
    ) => {
      const proj = projectiles.find((p) => !p.active);
      if (!proj) return;
      proj.active = true;
      proj.owner = owner;
      proj.life = 2.8;
      proj.damage = damage;
      proj.pos.copy(origin);
      proj.vel.copy(velocity);
      proj.mesh.position.copy(origin);
      proj.mesh.visible = true;
      proj.trailMesh.visible = true;

      const mat = proj.mesh.material as THREE.MeshStandardMaterial;
      const tMat = proj.trailMesh.material as THREE.MeshBasicMaterial;
      if (eraIdx >= 5) {
        mat.color.set('#38bdf8');
        tMat.color.set('#7dd3fc');
        proj.mesh.scale.set(0.9, 0.9, 2.2);
      } else if (eraIdx === 4) {
        mat.color.set('#fef08a');
        tMat.color.set('#fb923c');
        proj.mesh.scale.set(0.55, 0.55, 1.3);
      } else if (eraIdx >= 2) {
        mat.color.set('#d97706');
        tMat.color.set('#fde68a');
        proj.mesh.scale.set(0.45, 0.45, 2.4);
      } else if (eraIdx === 1) {
        mat.color.set('#92400e');
        tMat.color.set('#f59e0b');
        proj.mesh.scale.set(0.5, 0.5, 2.6);
      } else {
        mat.color.set('#94a3b8');
        tMat.color.set('#cbd5e1');
        proj.mesh.scale.set(1.0, 0.8, 1.0);
      }
    };

    // Subscribe to Serverless MQTT Co-op Room (2-4 players over WebSockets)
    if (activeMqtt) {
      // Seed peers who joined while local player was in the 3D Editor
      for (const existingPeerMeta of activeMqtt.getPeers()) {
        upsertMqttRemotePlayer(existingPeerMeta, null);
      }

      mqttUnsub = activeMqtt.subscribe({
        onPeerMeta: (meta) => {
          upsertMqttRemotePlayer(meta, null);
        },
        onPeerState: (st) => {
          const existing = remotePlayers.get(st.playerId);
          if (existing) {
            existing.state.x = st.x;
            existing.state.y = st.y;
            existing.state.z = st.z;
            existing.state.yaw = st.rotY;
            existing.state.hp = st.hp;
            existing.state.maxHp = st.maxHp;
            existing.state.eraIndex = st.era;
            existing.state.vehicleId = st.vehicleId;
            existing.state.isSwimming = st.mode === 'swim';
            existing.state.isFlying = st.mode === 'fly';
            existing.state.moveSpeed = st.anim === 'move' ? 6.2 : 0;
            existing.state.isAimingRanged = st.anim === 'range';
            existing.inEditor = st.inEditor;
            existing.targetYaw = st.rotY;
            if (st.inEditor) {
              existing.targetPos.copy(computeNestSpotForPeer(st.playerId));
            } else {
              existing.targetPos.set(st.x, st.y, st.z);
            }
            if (existing.isGhost !== st.inEditor) {
              applyRigGhostMode(existing.rig, st.inEditor);
              existing.isGhost = st.inEditor;
            }
          } else {
            // Peer state arrived before meta — build a temporary stand-in until meta arrives
            upsertMqttRemotePlayer(
              {
                playerId: st.playerId,
                name: 'Напарник',
                joinedAt: Date.now(),
                preferHost: false,
                diet: 'omnivore',
                palette: saveRef.current.palette,
                posture: saveRef.current.posture ?? 'aquatic',
                bodyPose: normalizeBodyPose(undefined),
                parts: saveRef.current.parts,
                meleeWeaponId: 'melee_claws',
                rangedWeaponId: 'ranged_stone',
                eraIndex: st.era,
                inEditor: st.inEditor,
                settlementId: 'player',
                updatedAt: Date.now(),
              },
              st
            );
          }
        },
        onPeerLeft: (pid, name) => {
          const existing = remotePlayers.get(pid);
          if (existing) {
            scene.remove(existing.rig.root);
            existing.rig.dispose();
            remotePlayers.delete(pid);
          }
          if (name) showToast(`${name} вышел из комнаты`, 2.6);
        },
        onHostChanged: (_hostId, isLocalHost) => {
          if (isLocalHost) {
            showToast(`Вы стали хостом комнаты #${activeMqtt.roomCode}`, 3.0);
            sendMqttWorldSnapshot();
          }
        },
        onWorldSnapshot: (snap) => {
          applyMqttWorldSnapshot(snap);
        },
        onEvent: (ev) => {
          if (ev.type === 'hello') {
            if (activeMqtt.isHost()) {
              sendMqttWorldSnapshot();
            }
            return;
          }
          if (ev.type === 'attack_melee') {
            const rp = remotePlayers.get(ev.fromId);
            if (rp) {
              rp.attackAnim = 1.0;
              rp.targetYaw = ev.rotY;
            }
            spawnParticles(new THREE.Vector3(ev.x, ev.y + 1.1, ev.z), 8, '#7dd3fc', 3.6, 0.85);
            return;
          }
          if (ev.type === 'throw_projectile') {
            const rp = remotePlayers.get(ev.fromId);
            if (rp) rp.attackAnim = 0.7;
            fireProjectile(
              new THREE.Vector3(ev.ox, ev.oy, ev.oz),
              new THREE.Vector3(ev.vx, ev.vy, ev.vz),
              0,
              'remote_ally',
              ev.era
            );
            return;
          }
          if (ev.type === 'enemy_hit') {
            const killKey = `${ev.targetKind}:${ev.targetId}:${Math.floor(Date.now() / 4000)}`;
            if (ev.targetKind === 'wild') {
              const w = wildActors.find((x) => x.id === ev.targetId);
              if (!w) return;
              if (ev.confirmedByHost) {
                if (typeof ev.confirmedHp === 'number') w.hp = Math.max(0, Math.min(w.maxHp, ev.confirmedHp));
                w.hitFlash = 1.0;
                if (ev.killed || w.hp <= 0) {
                  if (w.state !== 'ko') {
                    w.hp = 0;
                    w.state = 'ko';
                    w.koTimer = 0.45;
                    w.respawnTimer = 32;
                    spawnParticles(w.pos, 20, '#38bdf8', 5.2, 1.2);
                  }
                  const near = Math.hypot(w.pos.x - playerPos.x, w.pos.z - playerPos.z) <= 44;
                  if (near && !seenMqttKills.has(killKey)) {
                    seenMqttKills.add(killKey);
                    const dnaGain = Math.max(1, Math.round(ev.dnaReward ?? w.dnaReward));
                    const xpGain = Math.max(1, Math.round(ev.xpReward ?? w.xpReward));
                    state.dnaPoints += dnaGain;
                    grantPlayerXp(xpGain);
                    soundEngine.play('dna');
                    showToast(`Совместная победа: ${w.name} (+${dnaGain} ДНК, +${xpGain} XP)`, 3.2);
                  }
                }
              } else if (activeMqtt.isHost() && w.state !== 'ko') {
                _v1.set(w.pos.x - ev.fromPosX, 0, w.pos.z - ev.fromPosZ).normalize();
                damageWild(w, Math.max(1, Math.min(250, ev.damage)), _v1, 4.5, 'ally', {
                  fromRemoteMqtt: true,
                });
                activeMqtt.publishEvent({
                  type: 'enemy_hit',
                  fromId: ev.fromId,
                  targetKind: 'wild',
                  targetId: w.id,
                  damage: ev.damage,
                  fromPosX: ev.fromPosX,
                  fromPosZ: ev.fromPosZ,
                  confirmedByHost: true,
                  confirmedHp: Math.max(0, Math.round(w.hp)),
                  killed: w.hp <= 0,
                  dnaReward: w.dnaReward,
                  xpReward: w.xpReward,
                });
              }
            } else if (ev.targetKind === 'boss') {
              const entry = bossEntries.find((b) => b.state.def.id === ev.targetId);
              if (!entry) return;
              if (ev.confirmedByHost) {
                if (typeof ev.confirmedHp === 'number') {
                  entry.state.hp = Math.max(0, Math.min(entry.state.maxHp, ev.confirmedHp));
                }
                entry.rig.hitFlash = 1.0;
                if (ev.killed || entry.state.hp <= 0) {
                  if (entry.state.state !== 'dead') {
                    entry.state.hp = 0;
                    entry.state.state = 'dead';
                    entry.state.provoked = false;
                    entry.state.respawnTimer = 120;
                  }
                  const near = Math.hypot(entry.state.x - playerPos.x, entry.state.z - playerPos.z) <= 65;
                  if (near && !seenMqttKills.has(killKey)) {
                    seenMqttKills.add(killKey);
                    const dnaGain = Math.max(1, Math.round(ev.dnaReward ?? entry.state.def.dnaReward));
                    const xpGain = Math.max(1, Math.round(ev.xpReward ?? entry.state.def.xpReward));
                    state.dnaPoints += dnaGain;
                    grantPlayerXp(xpGain);
                    soundEngine.play('horn');
                    showToast(`Босс повержен вместе: ${entry.state.def.name} (+${dnaGain} ДНК, +${xpGain} XP)`, 4.4);
                  }
                }
              } else if (activeMqtt.isHost() && entry.state.state !== 'dead') {
                damageBoss(entry, Math.max(1, Math.min(250, ev.damage)), 'remote', {
                  fromRemoteMqtt: true,
                });
                activeMqtt.publishEvent({
                  type: 'enemy_hit',
                  fromId: ev.fromId,
                  targetKind: 'boss',
                  targetId: entry.state.def.id,
                  damage: ev.damage,
                  fromPosX: ev.fromPosX,
                  fromPosZ: ev.fromPosZ,
                  confirmedByHost: true,
                  confirmedHp: Math.max(0, Math.round(entry.state.hp)),
                  killed: entry.state.hp <= 0,
                  dnaReward: entry.state.def.dnaReward,
                  xpReward: entry.state.def.xpReward,
                });
              }
            } else if (ev.targetKind === 'faction') {
              const fw = factionWarriors.find((x) => x.id === ev.targetId);
              if (!fw) return;
              if (ev.confirmedByHost) {
                if (typeof ev.confirmedHp === 'number') fw.hp = Math.max(0, Math.min(fw.maxHp, ev.confirmedHp));
                fw.hitFlash = 1.0;
                if (ev.killed || fw.hp <= 0) {
                  if (fw.alive) {
                    fw.hp = 0;
                    fw.alive = false;
                    fw.rig.root.visible = false;
                    fw.respawnTimer = fw.isRaider ? 9999 : 55;
                  }
                  const near = Math.hypot(fw.pos.x - playerPos.x, fw.pos.z - playerPos.z) <= 44;
                  if (near && !seenMqttKills.has(killKey)) {
                    seenMqttKills.add(killKey);
                    state.dnaPoints += 28;
                    grantPlayerXp(36);
                    soundEngine.play('dna');
                    showToast(`Совместная победа: ${fw.name} (+28 ДНК, +36 XP)`, 3.0);
                  }
                }
              } else if (activeMqtt.isHost() && fw.alive) {
                _v1.set(fw.pos.x - ev.fromPosX, 0, fw.pos.z - ev.fromPosZ).normalize();
                damageFactionWarrior(fw, Math.max(1, Math.min(250, ev.damage)), _v1, 4.5, 'ally', {
                  fromRemoteMqtt: true,
                });
                activeMqtt.publishEvent({
                  type: 'enemy_hit',
                  fromId: ev.fromId,
                  targetKind: 'faction',
                  targetId: fw.id,
                  damage: ev.damage,
                  fromPosX: ev.fromPosX,
                  fromPosZ: ev.fromPosZ,
                  confirmedByHost: true,
                  confirmedHp: Math.max(0, Math.round(fw.hp)),
                  killed: !fw.alive || fw.hp <= 0,
                  dnaReward: 28,
                  xpReward: 36,
                });
              }
            }
            return;
          }
          if (ev.type === 'gather') {
            if (ev.kind === 'fruit') {
              const node = worldProps.fruitNodes[ev.index];
              if (node && node.hasFruit) worldProps.markFruitCollected(node);
            } else if (ev.kind === 'stone') {
              const s = worldProps.stoneNodes[ev.index];
              if (s && !s.collected) worldProps.markStoneCollected(s);
            } else if (ev.kind === 'resource') {
              const r = worldProps.resourceNodes[ev.index];
              if (r && !r.collected) worldProps.markResourceCollected(r);
            } else if (ev.kind === 'fish') {
              const f = worldProps.fishAgents[ev.index];
              if (f && f.alive) {
                f.alive = false;
                f.respawnTimer = f.isDeepSea ? 26 : 18;
              }
            }
            return;
          }
          if (ev.type === 'camp_contribute') {
            const wAdd = Math.max(0, Math.min(50, Math.round(ev.wood || 0)));
            const sAdd = Math.max(0, Math.min(50, Math.round(ev.stone || 0)));
            const oAdd = Math.max(0, Math.min(50, Math.round(ev.ore || 0)));
            state.campResources.wood += wAdd;
            state.campResources.stone += sAdd;
            state.campResources.ore += oAdd;
            return;
          }
          if (ev.type === 'era_up') {
            const nextEra = Math.max(0, Math.min(5, Math.round(ev.eraIndex))) as EraIndex;
            const nextSub: EraSubStage = ev.eraSubStage === 1 ? 1 : 0;
            state.eraIndex = nextEra;
            state.eraSubStage = nextSub;
            if (ev.campResources) {
              state.campResources = {
                wood: Math.max(0, Math.round(ev.campResources.wood || 0)),
                stone: Math.max(0, Math.round(ev.campResources.stone || 0)),
                ore: Math.max(0, Math.round(ev.campResources.ore || 0)),
              };
            }
            rebuildPlayerSettlement(nextEra, nextSub);
            refreshAlliesEraGear();
            soundEngine.play('horn');
            showToast(
              `${ev.byName} развил общую базу: ${getEraDefinition(nextEra).name}${nextSub === 1 ? ' (II)' : ''}!`,
              4.0
            );
            return;
          }
          if (ev.type === 'revive') {
            if (ev.targetId === activeMqtt.playerId && (gameStateRef.current === 'gameover' || state.needs.hp <= 0)) {
              reviveLocalPlayerInCoop(ev.x, ev.y, ev.z, `${ev.byName} поднял вас!`);
            }
            return;
          }
          if (ev.type === 'chat') {
            coopChatMessages.push({ name: ev.name, text: ev.text, ts: ev.ts });
            if (coopChatMessages.length > 30) coopChatMessages.shift();
            showToast(`${ev.name}: ${ev.text}`, 3.0);
          }
        },
      });
    }

    const getCurrentVision = () => {
      const nearCampLight = Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) < 26;
      const base = computeVisionProfile({
        parts: saveRef.current.parts,
        intellect: metricsRef.current.core.intellect,
        eraIndex: state.eraIndex,
        timeOfDay: state.timeOfDay,
        isUnderwater: playerPos.y < WATER_LEVEL - 0.55,
        nearCampLight,
        rangedSkillLevel: state.skills.ranged.level,
      });
      // Era 5 Hover Glider boosts recon optics & sight range!
      const veh = state.activeVehicleId ? VEHICLES_BY_ID[state.activeVehicleId] : null;
      if (veh && veh.visionBonusMeters > 0) {
        const bonus = veh.visionBonusMeters + (state.reconCamActive ? 25 : 0);
        return {
          ...base,
          effectiveRangeMeters: Math.round(base.effectiveRangeMeters + bonus),
          fogFar: base.fogFar + bonus * 1.15,
          cameraFar: Math.max(base.cameraFar, base.fogFar + bonus + 120),
          nameplateRange: base.nameplateRange + bonus * 0.7,
        };
      }
      return base;
    };

    const computeAimPoint = (autoLockRange: number, maxRange: number): THREE.Vector3 => {
      camera.getWorldDirection(_v1).normalize();
      const camOrigin = camera.position;
      let bestTarget: THREE.Vector3 | null = null;
      let bestAngle = 0.14;

      const consider = (pos: THREE.Vector3, yOff = 0.95) => {
        const distPlayer = pos.distanceTo(playerPos);
        if (distPlayer > autoLockRange) return;
        _v2.copy(pos).add(new THREE.Vector3(0, yOff, 0)).sub(camOrigin);
        const len = _v2.length();
        if (len < 1.5) return;
        _v2.divideScalar(len);
        const angle = Math.acos(Math.max(-1, Math.min(1, _v1.dot(_v2))));
        if (angle < bestAngle) {
          bestAngle = angle;
          bestTarget = pos.clone().add(new THREE.Vector3(0, yOff, 0));
        }
      };

      for (const w of wildActors) if (w.state !== 'ko') consider(w.pos, 0.95 * w.baseScale);
      for (const fw of factionWarriors) {
        const fac = state.factions.find((f) => f.id === fw.factionId);
        if (fw.alive && (fac?.relation === 'hostile' || fw.isRaider)) consider(fw.pos, 1.0 * fw.baseScale);
      }
      for (const b of bossEntries) {
        if (b.state.state !== 'dead') {
          const by = b.state.def.isAquatic
            ? Math.max(groundHeightAt(b.state.x, b.state.z) + 1.0, WATER_LEVEL - 0.5)
            : groundHeightAt(b.state.x, b.state.z);
          consider(new THREE.Vector3(b.state.x, by, b.state.z), 2.0);
        }
      }

      if (bestTarget) return bestTarget;

      const step = 1.8;
      for (let d = 5; d <= maxRange; d += step) {
        const px = camOrigin.x + _v1.x * d;
        const py = camOrigin.y + _v1.y * d;
        const pz = camOrigin.z + _v1.z * d;
        const gy = groundHeightAt(px, pz);
        if (py <= gy + 0.1) return new THREE.Vector3(px, gy + 0.15, pz);
      }
      const ex = camOrigin.x + _v1.x * maxRange;
      const ez = camOrigin.z + _v1.z * maxRange;
      return new THREE.Vector3(ex, Math.max(groundHeightAt(ex, ez) + 0.3, camOrigin.y + _v1.y * maxRange), ez);
    };

    const performMeleeAttack = () => {
      if (
        gameStateRef.current !== 'playing' ||
        state.sleepTimer > 0 ||
        campModalRef.current ||
        diplomacyRef.current ||
        mapOpenRef.current
      ) {
        return;
      }
      const weapon = WEAPONS_BY_ID[state.skills.melee.equippedWeaponId] ?? WEAPONS_BY_ID['melee_claws'];
      const cost = weapon.staminaCost;
      if (meleeCd > 0 || state.needs.stamina < cost) return;

      // Turn cleanly toward camera look direction for responsive melee aim!
      const lookYaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      playerYaw = lookYaw;

      const stepDef = MELEE_COMBO_STEPS[comboStep - 1];
      const atkSpd = Math.max(0.75, metricsRef.current.derived.attackSpeedMult);
      meleeCd = Math.max(0.24, (weapon.cooldown / atkSpd) * (comboStep === 3 ? 1.12 : 0.92));
      attackAnim = 1.0;
      state.needs.stamina = Math.max(0, state.needs.stamina - cost);
      soundEngine.play('melee');
      if (activeMqtt) {
        activeMqtt.publishEvent({
          type: 'attack_melee',
          fromId: activeMqtt.playerId,
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          rotY: playerYaw,
          weaponId: weapon.id,
        });
      }

      const hitCalc = computeMeleeComboHit({
        comboStep,
        derived: metricsRef.current.derived,
        skills: state.skills,
        targetArmor: 0,
      });

      let hitAny = false;
      for (const w of wildActors) {
        if (w.state === 'ko') continue;
        const reach = hitCalc.range + (w.baseScale - 1) * 1.15;
        const cone = isTargetInMeleeCone(playerPos, playerYaw, w.pos, reach, hitCalc.coneDeg);
        if (cone.hit) {
          const calcForTarget = computeMeleeComboHit({
            comboStep,
            derived: metricsRef.current.derived,
            skills: state.skills,
            targetArmor: w.armor,
          });
          _v1.subVectors(w.pos, playerPos).setY(0).normalize();
          damageWild(w, calcForTarget.damage, _v1, calcForTarget.knockbackForce, 'melee', {
            isCrit: calcForTarget.isCrit,
            appliesBleed: calcForTarget.appliesBleed,
            hitstop: calcForTarget.hitstopSec,
          });
          hitAny = true;
        }
      }

      for (const fw of factionWarriors) {
        if (!fw.alive) continue;
        const cone = isTargetInMeleeCone(playerPos, playerYaw, fw.pos, hitCalc.range + 0.5, hitCalc.coneDeg);
        if (cone.hit) {
          const calcForTarget = computeMeleeComboHit({
            comboStep,
            derived: metricsRef.current.derived,
            skills: state.skills,
            targetArmor: fw.armor,
          });
          _v1.subVectors(fw.pos, playerPos).setY(0).normalize();
          damageFactionWarrior(fw, calcForTarget.damage, _v1, calcForTarget.knockbackForce, 'melee', {
            isCrit: calcForTarget.isCrit,
            appliesBleed: calcForTarget.appliesBleed,
            hitstop: calcForTarget.hitstopSec,
          });
          hitAny = true;
        }
      }

      for (const b of bossEntries) {
        if (b.state.state === 'dead') continue;
        const by = b.state.def.isAquatic
          ? Math.max(groundHeightAt(b.state.x, b.state.z) + 1.0, WATER_LEVEL - 0.5)
          : groundHeightAt(b.state.x, b.state.z);
        const bPos = new THREE.Vector3(b.state.x, by, b.state.z);
        const cone = isTargetInMeleeCone(
          playerPos,
          playerYaw,
          bPos,
          hitCalc.range + b.state.def.scale * 0.95,
          hitCalc.coneDeg + 15
        );
        if (cone.hit) {
          damageBoss(b, hitCalc.damage, 'melee', { isCrit: hitCalc.isCrit });
          hitAny = true;
        }
      }

      // Melee strikes can also smash hostile settlement walls & gates!
      const swingX = playerPos.x + Math.sin(playerYaw) * (hitCalc.range * 0.72);
      const swingZ = playerPos.z + Math.cos(playerYaw) * (hitCalc.range * 0.72);
      if (damageWallNearPoint(swingX, swingZ, 2.8, Math.round(hitCalc.damage * 1.25))) {
        hitAny = true;
      }

      comboStep = comboStep === 1 ? 2 : comboStep === 2 ? 3 : 1;
      comboResetTimer = stepDef.duration + 0.72;

      if (!hitAny && playerPos.y < WATER_LEVEL + 0.8) {
        for (let fi = 0; fi < worldProps.fishAgents.length; fi++) {
          const f = worldProps.fishAgents[fi];
          if (!f.alive) continue;
          const d = Math.hypot(f.x - playerPos.x, f.y - (playerPos.y + 0.4), f.z - playerPos.z);
          if (d < (f.isDeepSea ? 4.8 : 3.4)) {
            f.alive = false;
            f.respawnTimer = 22;
            activeMqtt?.publishEvent({
              type: 'gather',
              fromId: activeMqtt.playerId,
              kind: 'fish',
              index: fi,
            });
            state.gatheredCount += 1;
            const dnaG = f.isDeepSea ? 22 : 8;
            state.dnaPoints += dnaG;
            grantPlayerXp(f.isDeepSea ? 24 : 10);
            const ate = applyFoodEffect(
              state.needs,
              'fish',
              metricsRef.current.derived.diet,
              metricsRef.current.derived.maxHp,
              metricsRef.current.derived.harvestBonus
            );
            state.needs = ate.needs;
            spawnParticles(new THREE.Vector3(f.x, f.y, f.z), 12, '#38bdf8', 4.0, 1.0);
            soundEngine.play('eat');
            showToast(f.isDeepSea ? `Поймана крупная морская рыба! +${dnaG} ДНК` : `Поймана рыба! +${dnaG} ДНК`);
            break;
          }
        }
      }
    };

    const performRangedAttack = () => {
      if (
        gameStateRef.current !== 'playing' ||
        state.sleepTimer > 0 ||
        campModalRef.current ||
        diplomacyRef.current ||
        mapOpenRef.current
      ) {
        return;
      }
      if (rangedCd > 0) return;
      const weapon = WEAPONS_BY_ID[state.skills.ranged.equippedWeaponId] ?? WEAPONS_BY_ID['ranged_stone'];
      const ammoRes = consumeWeaponAmmo(state.ammo, weapon.id);
      if (!ammoRes.ok) {
        showToast(ammoRes.hint ?? 'Боеприпасы закончились!', 3.2);
        return;
      }
      if (state.needs.stamina < weapon.staminaCost) return;

      playerYaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      const vision = getCurrentVision();
      const targetPoint = computeAimPoint(vision.autoLockRange, Math.min(weapon.range, vision.effectiveRangeMeters + 12));
      const shoulderOrigin = new THREE.Vector3(
        playerPos.x + Math.cos(playerYaw) * 0.45,
        playerPos.y + 1.35,
        playerPos.z - Math.sin(playerYaw) * 0.45
      );
      const launchVel = computeAimLaunchVelocity(
        shoulderOrigin,
        targetPoint,
        weapon.projectileSpeed ?? 26,
        14.0,
        vision.spreadAngleRad
      );

      const atkSpdR = Math.max(0.75, metricsRef.current.derived.attackSpeedMult);
      rangedCd = Math.max(0.32, weapon.cooldown / atkSpdR);
      rangedRecoil = 1.0;
      attackAnim = 0.72;
      state.ammo = ammoRes.nextAmmo;
      state.inventory.stones = state.ammo.stones;
      state.needs.stamina = Math.max(0, state.needs.stamina - weapon.staminaCost);
      soundEngine.play('throw');

      const dmg = computeCombatDamage('ranged', metricsRef.current.derived, state.skills);
      fireProjectile(
        shoulderOrigin,
        new THREE.Vector3(launchVel.x, launchVel.y, launchVel.z),
        dmg,
        'player',
        state.eraIndex
      );
      if (activeMqtt) {
        activeMqtt.publishEvent({
          type: 'throw_projectile',
          fromId: activeMqtt.playerId,
          ox: shoulderOrigin.x,
          oy: shoulderOrigin.y,
          oz: shoulderOrigin.z,
          vx: launchVel.x,
          vy: launchVel.y,
          vz: launchVel.z,
          weaponId: weapon.id,
          era: state.eraIndex,
        });
      }
      syncHudQuick();
    };

    const getCargoMultiplier = () => {
      if (!state.activeVehicleId) return 1;
      const vDef = VEHICLES_BY_ID[state.activeVehicleId];
      return vDef ? vDef.cargoMult : 1;
    };

    const performInteract = () => {
      if (gameStateRef.current !== 'playing' || state.sleepTimer > 0) return;
      const cargoMult = getCargoMultiplier();

      // 0. Revive a downed Co-op teammate within reach!
      if (activeMqtt) {
        for (const rp of remotePlayers.values()) {
          if (rp.inEditor || rp.state.hp > 0) continue;
          if (rp.curPos.distanceTo(playerPos) < 4.8) {
            activeMqtt.publishEvent({
              type: 'revive',
              fromId: activeMqtt.playerId,
              targetId: rp.state.playerId,
              x: playerPos.x,
              y: playerPos.y,
              z: playerPos.z,
              byName: activeMqtt.playerName,
            });
            rp.state.hp = Math.round(rp.state.maxHp * 0.65);
            spawnParticles(rp.curPos, 18, '#38bdf8', 4.6, 1.1);
            soundEngine.play('dna');
            showToast(`Вы подняли напарника ${rp.state.name}!`, 3.0);
            return;
          }
        }
      }

      // 1. Catch nearby swimming fish (including giant deep-sea fish from boats!)
      const fishReach = state.activeVehicleId === 'raft_boat' || state.activeVehicleId === 'sail_boat' ? 6.5 : 3.6;
      for (let fi = 0; fi < worldProps.fishAgents.length; fi++) {
        const f = worldProps.fishAgents[fi];
        if (!f.alive) continue;
        const d = Math.hypot(f.x - playerPos.x, f.z - playerPos.z);
        if (d < fishReach && Math.abs(f.y - playerPos.y) < 4.5) {
          f.alive = false;
          f.respawnTimer = f.isDeepSea ? 26 : 18;
          activeMqtt?.publishEvent({
            type: 'gather',
            fromId: activeMqtt.playerId,
            kind: 'fish',
            index: fi,
          });
          state.gatheredCount += 1;
          const dnaG = f.isDeepSea ? 25 : 8;
          state.dnaPoints += dnaG;
          grantPlayerXp(f.isDeepSea ? 26 : 10);
          if (state.needs.hunger < 82 && !f.isDeepSea) {
            const ate = applyFoodEffect(
              state.needs,
              'fish',
              metricsRef.current.derived.diet,
              metricsRef.current.derived.maxHp,
              metricsRef.current.derived.harvestBonus
            );
            state.needs = ate.needs;
            showToast(`Поймана рыба! +${dnaG} ДНК`);
          } else {
            const fishCount = f.isDeepSea ? 2 : 1;
            state.inventory.fish += fishCount;
            showToast(
              f.isDeepSea
                ? `Глубоководный улов! +${fishCount} рыбы, +${dnaG} ДНК`
                : `Рыба в запас (+1, +${dnaG} ДНК)`
            );
          }
          spawnParticles(new THREE.Vector3(f.x, f.y, f.z), 12, '#38bdf8', 4.0, 1.0);
          soundEngine.play('eat');
          return;
        }
      }

      // 2. Harvest wood or ore (using InstancedMesh markResourceCollected!)
      for (let ri = 0; ri < worldProps.resourceNodes.length; ri++) {
        const r = worldProps.resourceNodes[ri];
        if (r.collected) continue;
        if (r.position.distanceTo(playerPos) < (state.activeVehicleId ? 5.2 : 3.8)) {
          worldProps.markResourceCollected(r);
          activeMqtt?.publishEvent({
            type: 'gather',
            fromId: activeMqtt.playerId,
            kind: 'resource',
            index: ri,
          });
          const bonus = Math.max(1, Math.round(r.yieldAmount * (1 + metricsRef.current.derived.harvestBonus) * cargoMult));
          if (r.kind === 'wood') {
            state.campResources.wood += bonus;
            activeMqtt?.publishEvent({
              type: 'camp_contribute',
              fromId: activeMqtt.playerId,
              wood: bonus,
              stone: 0,
              ore: 0,
              byName: activeMqtt.playerName,
            });
            spawnParticles(r.position, 9, '#b45309', 3.4, 0.9);
            showToast(`Древесина +${bonus}${cargoMult > 1 ? ' (повозка ×2)' : ''}`);
          } else {
            const quarriedStone = Math.max(1, Math.round(2 * cargoMult));
            state.campResources.ore += bonus;
            state.campResources.stone += quarriedStone;
            activeMqtt?.publishEvent({
              type: 'camp_contribute',
              fromId: activeMqtt.playerId,
              wood: 0,
              stone: quarriedStone,
              ore: bonus,
              byName: activeMqtt.playerName,
            });
            spawnParticles(r.position, 10, '#f59e0b', 3.8, 0.95);
            showToast(`Руда +${bonus}, Камень +${quarriedStone}${cargoMult > 1 ? ' (повозка ×2)' : ''}`);
          }
          state.dnaPoints += r.kind === 'ore' ? 8 : 5;
          grantPlayerXp(12);
          state.gatheredCount += 1;
          soundEngine.play('pickup');
          return;
        }
      }

      // 3. Pick up stones (abundant building stone + replenishes finite stone projectiles!)
      for (let si = 0; si < worldProps.stoneNodes.length; si++) {
        const s = worldProps.stoneNodes[si];
        if (s.collected) continue;
        if (s.position.distanceTo(playerPos) < (state.activeVehicleId ? 5.0 : 3.9)) {
          worldProps.markStoneCollected(s);
          activeMqtt?.publishEvent({
            type: 'gather',
            fromId: activeMqtt.playerId,
            kind: 'stone',
            index: si,
          });
          const stoneGain = Math.max(3, Math.round(4 * (1 + metricsRef.current.derived.harvestBonus) * cargoMult));
          const picked = addWorldStoneAmmo(state.ammo, 3);
          state.ammo = picked.nextAmmo;
          state.inventory.stones = state.ammo.stones;
          state.campResources.stone += stoneGain;
          activeMqtt?.publishEvent({
            type: 'camp_contribute',
            fromId: activeMqtt.playerId,
            wood: 0,
            stone: stoneGain,
            ore: 0,
            byName: activeMqtt.playerName,
          });
          state.gatheredCount += 1;
          state.dnaPoints += 4;
          grantPlayerXp(7);
          spawnParticles(s.position, 7, '#cbd5e1', 3.2, 0.85);
          soundEngine.play('pickup');
          showToast(`Камень +${stoneGain} (и +${picked.added} снар.)`);
          return;
        }
      }

      // 4. Gather fruit
      for (let ni = 0; ni < worldProps.fruitNodes.length; ni++) {
        const node = worldProps.fruitNodes[ni];
        if (!node.hasFruit) continue;
        if (node.position.distanceTo(playerPos) < (state.activeVehicleId ? 5.5 : 4.4)) {
          worldProps.markFruitCollected(node);
          activeMqtt?.publishEvent({
            type: 'gather',
            fromId: activeMqtt.playerId,
            kind: 'fruit',
            index: ni,
          });
          state.gatheredCount += 1;
          state.dnaPoints += 6;
          grantPlayerXp(8);
          if (state.needs.hunger < 85) {
            const ate = applyFoodEffect(
              state.needs,
              'fruit',
              metricsRef.current.derived.diet,
              metricsRef.current.derived.maxHp,
              metricsRef.current.derived.harvestBonus
            );
            state.needs = ate.needs;
            showToast(`Плоды (+6 ДНК) · ${ate.message}`);
          } else {
            state.inventory.fruits += Math.round(1 * cargoMult);
            showToast(`Плоды в запас (+${Math.round(1 * cargoMult)}, +6 ДНК)`);
          }
          spawnParticles(node.position, 10, '#f472b6', 3.4, 0.95);
          soundEngine.play('eat');
          return;
        }
      }

      // 5. Interact with Neighboring Faction Camp
      for (const f of state.factions) {
        if (Math.hypot(playerPos.x - f.posX, playerPos.z - f.posZ) < 16.5) {
          setDiplomacyFactionId(f.id);
          return;
        }
      }

      // 6. Interact with Own Camp Rack
      if (Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) < 13.5) {
        setCampModalOpen(true);
        return;
      }

      // 7. Drink & refill water near shoreline / in water
      const groundY = groundHeightAt(playerPos.x, playerPos.z);
      if (groundY < 0.85 || playerPos.y <= WATER_LEVEL + 0.6) {
        const res = applyWaterEffect(state.needs, 'shore_drink');
        state.needs = res.needs;
        spawnParticles(playerPos, 10, '#38bdf8', 3.4, 0.85);
        soundEngine.play('drink');
        showToast(res.message);
        return;
      }

      showToast('Подойдите ближе к объекту или поселению');
    };

    const applyPlayerOrVehicleDamage = (
      rawDamage: number,
      opts?: { prefix?: string; trauma?: number; color?: string }
    ) => {
      const m = metricsRef.current;
      const prefix = opts?.prefix ?? '';
      const color = opts?.color ?? '#fb7185';
      if (state.activeVehicleId) {
        const vid = state.activeVehicleId;
        const vDef = VEHICLES_BY_ID[vid];
        const dv = damageVehicleState(state.vehicles, vid, rawDamage);
        state.vehicles = dv.fleet;
        const riderDmg = Math.max(1, Math.round(dv.riderDamage * Math.max(0.35, 1 - m.derived.blockReduction)));
        state.needs.hp = Math.max(0, state.needs.hp - riderDmg);
        playerHitFlash = 0.85;
        state.trauma = Math.min(1, state.trauma + (opts?.trauma ?? 0.28));
        spawnFloatingDamage(playerPos, `${prefix}🚗-${dv.vehicleDamage}`, '#38bdf8');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 8, '#cbd5e1', 4.2, 0.8);
        soundEngine.play('hit');

        if (dv.destroyed) {
          if (activeVehicleRig) {
            scene.remove(activeVehicleRig.root);
            activeVehicleRig.dispose();
            activeVehicleRig = null;
          }
          state.activeVehicleId = null;
          state.reconCamActive = false;
          playerPos.y = Math.max(WATER_LEVEL - 0.1, groundHeightAt(playerPos.x, playerPos.z));
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 26, '#f97316', 6.8, 1.35);
          soundEngine.play('hurt');
          showToast(`💥 Транспорт «${vDef.shortName}» сломан! Почините его ресурсами`, 4.2);
          syncHudQuick();
        }
        return;
      }

      const dmg = Math.max(2, Math.round(rawDamage * Math.max(0.28, 1 - m.derived.blockReduction)));
      state.needs.hp = Math.max(0, state.needs.hp - dmg);
      playerHitFlash = 1.0;
      state.trauma = Math.min(1, state.trauma + (opts?.trauma ?? 0.28));
      spawnFloatingDamage(playerPos, prefix ? `${prefix}-${dmg}!` : `-${dmg}`, color);
      soundEngine.play('hurt');
    };

    const mountOrDismountVehicle = (vehicleId: VehicleId | null) => {
      if (activeVehicleRig) {
        scene.remove(activeVehicleRig.root);
        activeVehicleRig.dispose();
        activeVehicleRig = null;
      }
      if (!vehicleId) {
        state.activeVehicleId = null;
        state.reconCamActive = false;
        playerPos.y = Math.max(WATER_LEVEL - 0.1, groundHeightAt(playerPos.x, playerPos.z));
        showToast('Вы вышли из транспорта');
        syncHudQuick();
        return;
      }
      const access = evaluateVehicleAccess(state.eraIndex, metricsRef.current.core.intellect, state.vehicles);
      const item = access.find((a) => a.def.id === vehicleId);
      if (!item || !item.canDrive) {
        showToast(item?.missingReason ?? 'Транспорт пока недоступен');
        return;
      }

      const vDef = item.def;
      // Validate water proximity BEFORE deducting craft/repair resources!
      let launchX = playerPos.x;
      let launchY = playerPos.y;
      if (vDef.domain === 'water') {
        const gy = groundHeightAt(playerPos.x, playerPos.z);
        if (gy > WATER_LEVEL + 1.2) {
          let foundWater = false;
          for (let r = 4; r <= 32; r += 3) {
            const tx = playerPos.x - r;
            if (groundHeightAt(tx, playerPos.z) < WATER_LEVEL - 0.3) {
              launchX = tx;
              launchY = WATER_LEVEL;
              foundWater = true;
              break;
            }
          }
          if (!foundWater) {
            showToast('Подойдите к берегу или в воду, чтобы спустить судно');
            return;
          }
        } else {
          launchY = WATER_LEVEL;
        }
      }

      // First-time crafting (or repairing a broken vehicle) requires camp resources!
      const craftRes = craftOrRepairVehicle(state.vehicles, vehicleId, state.campResources);
      if (!craftRes.ok) {
        showToast(craftRes.message, 3.6);
        return;
      }
      state.vehicles = craftRes.fleet;
      state.campResources = craftRes.resources;

      playerPos.x = launchX;
      playerPos.y = launchY;

      activeVehicleRig = buildVehicleRig(
        vehicleId,
        saveRef.current.palette.primary,
        saveRef.current.palette.secondary
      );
      activeVehicleRig.root.position.copy(playerPos);
      activeVehicleRig.root.rotation.y = playerYaw;
      scene.add(activeVehicleRig.root);
      state.activeVehicleId = vehicleId;
      state.reconCamActive = false;
      soundEngine.play(craftRes.action === 'crafted' || craftRes.action === 'repaired' ? 'dna' : 'horn');
      spawnParticles(playerPos, 16, '#38bdf8', 5.0, 1.1);
      showToast(craftRes.message, 3.2);
      syncHudQuick();
    };

    // Wire imperative HUD & Dev Panel actions
    actionsRef.current = {
      setSquadCommand: (cmd) => {
        state.squadCommand = cmd;
        if (cmd !== 'gather') {
          state.gatherMenuOpen = false;
        }
        soundEngine.play('horn');
        const names: Record<SquadCommand, string> = {
          follow: 'Отряд: Следовать за вожаком',
          attack: 'Отряд: В атаку!',
          gather: 'Отряд: Добыча ресурсов',
          hold: 'Отряд: Защита лагеря',
          heal: 'Отряд: Лечиться (кусты / лагерь)',
        };
        showToast(names[cmd]);
      },
      pressGatherKey: () => {
        if (state.squadCommand !== 'gather') {
          state.squadCommand = 'gather';
          state.gatherFocus = 'all';
          state.gatherMenuOpen = false;
          soundEngine.play('horn');
          showToast('Отряд: Сбор (Всё) · нажмите 3 ещё раз для акцента');
        } else {
          const order: GatherFocus[] = ['all', 'food', 'stone', 'wood'];
          const nextIdx = (order.indexOf(state.gatherFocus) + 1) % order.length;
          state.gatherFocus = order[nextIdx];
          state.gatherMenuOpen = true;
          soundEngine.play('pickup');
          const opt = GATHER_FOCUS_OPTIONS.find((o) => o.id === state.gatherFocus);
          showToast(`Сбор — акцент: ${opt?.icon ?? ''} ${opt?.label ?? state.gatherFocus}`);
        }
        syncHudQuick();
      },
      selectGatherFocus: (focus) => {
        state.squadCommand = 'gather';
        state.gatherFocus = focus;
        state.gatherMenuOpen = false;
        soundEngine.play('pickup');
        const opt = GATHER_FOCUS_OPTIONS.find((o) => o.id === focus);
        showToast(`Сбор — акцент: ${opt?.icon ?? ''} ${opt?.label ?? focus}`);
        syncHudQuick();
      },
      cycleFormation: () => {
        const order: SquadFormation[] = ['wedge', 'line', 'circle'];
        const nextIdx = (order.indexOf(state.squadFormation) + 1) % order.length;
        state.squadFormation = order[nextIdx];
        soundEngine.play('horn');
        showToast(`Строй: ${FORMATION_LABELS[state.squadFormation]}`);
      },
      craftOrToggleBatteringRam: () => {
        const recruited = allies.filter((a) => a.recruited);
        if (recruited.length === 0) {
          showToast('Сначала наймите хотя бы 1 союзника в отряд (E в лагере)');
          return;
        }
        if (state.hasBatteringRam) {
          // Cycle carrier to next recruited ally if multiple, or remind player!
          const curIdx = recruited.findIndex((a) => a.hasBatteringRam);
          const nextAlly = recruited[(curIdx + 1) % recruited.length];
          attachRamToAlly(nextAlly);
          soundEngine.play('pickup');
          showToast(`Таран для ворот передан: ${nextAlly.name} (2 Атака — штурм ворот!)`, 3.2);
          syncHudQuick();
          return;
        }
        const costWood = 10;
        const costStone = 4;
        if (state.campResources.wood < costWood || state.campResources.stone < costStone) {
          showToast(`Для тарана нужно: 🪵${costWood} и 🪨${costStone}`, 3.0);
          return;
        }
        state.campResources.wood -= costWood;
        state.campResources.stone -= costStone;
        state.hasBatteringRam = true;
        const carrier = ensureBatteringRamCarrier();
        soundEngine.play('horn');
        if (carrier) {
          spawnParticles(carrier.pos, 14, '#fbbf24', 4.2, 1.0);
          showToast(`Таран готов! Несёт ${carrier.name} — ворота падут в разы быстрее!`, 3.6);
        }
        syncHudQuick();
      },
      recruitAlly: (role = 'infantry') => {
        const recruited = allies.filter((a) => a.recruited).length;
        if (recruited >= metricsRef.current.derived.maxSquadSize) {
          showToast(`Лимит отряда (${metricsRef.current.derived.maxSquadSize})`);
          return;
        }
        const cost = getSquadRecruitCost(role, state.eraIndex);
        if (
          state.dnaPoints < cost.dna ||
          state.campResources.wood < cost.wood ||
          state.campResources.stone < cost.stone ||
          state.campResources.ore < cost.ore
        ) {
          showToast(
            `Нужно: ${cost.dna} ДНК, 🪵${cost.wood}${cost.stone > 0 ? `, 🪨${cost.stone}` : ''}${cost.ore > 0 ? `, ⛏️${cost.ore}` : ''}`
          );
          return;
        }
        state.dnaPoints -= cost.dna;
        state.campResources.wood -= cost.wood;
        state.campResources.stone -= cost.stone;
        state.campResources.ore -= cost.ore;

        const cand = allies.find((a) => !a.recruited);
        if (cand) {
          cand.role = role;
          cand.recruited = true;
          refreshAlliesEraGear();
          soundEngine.play('horn');
          showToast(`${cand.name} (${SQUAD_CLASS_LABELS[role]}) принят в отряд!`);
          return;
        }
        const num = allies.length + 1 + Math.floor(Math.random() * 90);
        const newName = `${SQUAD_NAMES_POOL[allies.length % SQUAD_NAMES_POOL.length]} #${allies.length + 1}`;
        const newActor = buildAllyActor(
          {
            id: `ally_${Date.now()}_${num}`,
            name: newName,
            role,
            recruited: true,
            level: 1,
            xp: 0,
            nextXp: 40,
            hp: metricsRef.current.derived.maxHp,
            maxHp: metricsRef.current.derived.maxHp,
          },
          allies.length
        );
        allies.push(newActor);
        soundEngine.play('horn');
        showToast(`${newName} (${SQUAD_CLASS_LABELS[role]}) нанят!`);
      },
      sleepAtNest: () => {
        if (Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) > 16) {
          showToast('Для сна вернитесь в свой лагерь');
          return;
        }
        if (state.sleepTimer > 0) return;
        state.sleepTimer = 1.5;
        soundEngine.play('sleep');
      },
      drinkReserve: () => {
        const res = applyWaterEffect(state.needs, 'drink_reserve');
        state.needs = res.needs;
        if (res.drank) soundEngine.play('drink');
        showToast(res.message);
      },
      eatFromInventory: (kind) => {
        if ((state.needs.eatCooldown ?? 0) > 0.05) {
          showToast('Подождите секунду — еда ещё усваивается', 1.6);
          return;
        }
        if ((state.needs.foodHealBuffer ?? 0) >= 26 && state.needs.hunger >= 92) {
          showToast('Здоровье уже плавно восстанавливается от еды', 1.8);
          return;
        }
        if (kind === 'fruit' && state.inventory.fruits > 0) {
          state.inventory.fruits -= 1;
          const res = applyFoodEffect(
            state.needs,
            'fruit',
            metricsRef.current.derived.diet,
            metricsRef.current.derived.maxHp,
            metricsRef.current.derived.harvestBonus
          );
          state.needs = res.needs;
          soundEngine.play('eat');
          showToast(res.message);
          syncHudQuick();
        } else if (kind === 'fish' && state.inventory.fish > 0) {
          state.inventory.fish -= 1;
          const res = applyFoodEffect(
            state.needs,
            'fish',
            metricsRef.current.derived.diet,
            metricsRef.current.derived.maxHp,
            metricsRef.current.derived.harvestBonus
          );
          state.needs = res.needs;
          soundEngine.play('eat');
          showToast(res.message);
          syncHudQuick();
        }
      },
      eatBestFood: () => {
        const diet = metricsRef.current.derived.diet;
        const hasFruit = state.inventory.fruits > 0;
        const hasFish = state.inventory.fish > 0;
        if (!hasFruit && !hasFish) {
          showToast('Нет еды! Соберите плоды (E) или добудьте рыбу/дичь', 2.6);
          return;
        }
        if ((state.needs.eatCooldown ?? 0) > 0.05) {
          showToast('Еда усваивается — здоровье восстанавливается плавно', 1.6);
          return;
        }
        if ((state.needs.foodHealBuffer ?? 0) >= 26 && state.needs.hunger >= 92) {
          showToast('Вы сыты — здоровье уже плавно восстанавливается', 1.8);
          return;
        }
        let kind: 'fruit' | 'fish' = 'fruit';
        if (hasFruit && hasFish) {
          kind = diet === 'carnivore' ? 'fish' : diet === 'herbivore' ? 'fruit' : state.inventory.fish >= state.inventory.fruits ? 'fish' : 'fruit';
        } else {
          kind = hasFish ? 'fish' : 'fruit';
        }
        if (kind === 'fruit') state.inventory.fruits -= 1;
        else state.inventory.fish -= 1;
        const res = applyFoodEffect(
          state.needs,
          kind,
          diet,
          metricsRef.current.derived.maxHp,
          metricsRef.current.derived.harvestBonus
        );
        state.needs = res.needs;
        soundEngine.play('eat');
        spawnParticles(playerPos, 10, '#34d399', 3.4, 0.9);
        showToast(res.message, 2.6);
        syncHudQuick();
      },
      selectWeapon: (category, weaponId) => {
        const w = WEAPONS_BY_ID[weaponId];
        if (!w || w.category !== category || state.eraIndex < w.eraRequired) return;
        state.skills[category].equippedWeaponId = weaponId;
        rebuildPlayerRig();
        soundEngine.play('pickup');
        showToast(`Оружие: ${w.name}`);
        syncHudQuick();
      },
      cycleMeleeWeapon: () => {
        const unlocked = WEAPONS_CATALOG.filter((w) => w.category === 'melee' && w.eraRequired <= state.eraIndex);
        if (unlocked.length <= 1) {
          showToast('Развивайте эпоху для нового оружия');
          return;
        }
        const curIdx = unlocked.findIndex((w) => w.id === state.skills.melee.equippedWeaponId);
        const nextW = unlocked[(curIdx + 1) % unlocked.length];
        state.skills.melee.equippedWeaponId = nextW.id;
        rebuildPlayerRig();
        soundEngine.play('pickup');
        showToast(`Ближний бой: ${nextW.name}`);
        syncHudQuick();
      },
      selectVehicle: mountOrDismountVehicle,
      repairVehicle: (vehicleId) => {
        const rep = repairDamagedVehicle(state.vehicles, vehicleId, state.campResources);
        if (!rep.ok) {
          showToast(rep.message, 3.0);
          return;
        }
        state.vehicles = rep.fleet;
        state.campResources = rep.resources;
        soundEngine.play('pickup');
        showToast(rep.message, 2.8);
        syncHudQuick();
      },
      toggleReconCam: () => {
        if (state.activeVehicleId !== 'hover_glider') {
          showToast('Камера разведки доступна на Ховер-глайдере (Эпоха 5)');
          return;
        }
        state.reconCamActive = !state.reconCamActive;
        showToast(state.reconCamActive ? 'Камера разведки активна' : 'Обычная камера');
        syncHudQuick();
      },
      toggleCursorMode: () => {
        state.cursorFree = !state.cursorFree;
        lastMouseX = null;
        lastMouseY = null;
        if (state.cursorFree) {
          isAimingRanged = false;
          mouseClientX = null;
          mouseClientY = null;
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          showToast('Режим курсора: выбирайте элементы мышкой (Alt — вернуть обзор)', 3.0);
        } else {
          // Cleanly re-acquire pointer lock if supported; edge-turn also keeps look smooth without lock!
          if (document.pointerLockElement !== canvasEl && canvasEl.requestPointerLock) {
            try {
              const p = canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
              if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch {
              // Edge-turn & mouse-delta look work seamlessly without pointer lock
            }
          }
          showToast('Режим обзора мышью включён', 2.0);
        }
        syncHudQuick();
      },
      craftWoodAmmo: (ammoType) => {
        const res = craftWoodAmmo(state.ammo, ammoType, state.campResources.wood);
        if (!res.ok) {
          showToast(res.message, 2.8);
          return;
        }
        state.ammo = res.nextAmmo;
        state.inventory.stones = state.ammo.stones;
        state.campResources.wood = res.nextWood;
        soundEngine.play('pickup');
        showToast(res.message, 2.6);
        syncHudQuick();
      },
      resupplyAmmoAtBase: (ammoType) => {
        const isAtBase =
          campModalRef.current || Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) < 16;
        const res = resupplyAmmoAtBase(
          state.ammo,
          ammoType,
          {
            wood: state.campResources.wood,
            stone: state.campResources.stone,
            ore: state.campResources.ore,
            pearls: state.inventory.pearls,
          },
          isAtBase
        );
        if (!res.ok) {
          showToast(res.message, 3.0);
          return;
        }
        state.ammo = res.nextAmmo;
        state.inventory.stones = state.ammo.stones;
        state.campResources = {
          wood: res.nextResources.wood,
          stone: res.nextResources.stone,
          ore: res.nextResources.ore,
        };
        state.inventory.pearls = res.nextResources.pearls;
        soundEngine.play('pickup');
        showToast(res.message, 2.8);
        syncHudQuick();
      },
      interact: performInteract,
      respawn: () => {
        const m = metricsRef.current;
        if (state.activeVehicleId) mountOrDismountVehicle(null);
        playerPos.set(NEST_POS.x - 3.5, groundHeightAt(NEST_POS.x - 3.5, NEST_POS.z + 3), NEST_POS.z + 3);
        playerVel.set(0, 0, 0);
        state.needs = {
          hp: m.derived.maxHp,
          stamina: m.derived.maxStamina,
          hunger: 80,
          thirst: 80,
          waterReserve: 55,
          fatigue: 12,
        };
        setGameState('playing');
        showToast('Возрождение в лагере');
      },
      spendStat: (stat) => {
        const next = spendStatPoint(progressionRef.current, stat);
        progressionRef.current = next;
        setProgressionState(next);
        soundEngine.play('dna');
        showToast('Характеристика повышена!');
      },
      advanceEra: () => {
        const check = canAdvanceEra(
          state.eraIndex,
          metricsRef.current.core.intellect,
          progressionRef.current.level,
          state.campResources,
          metricsRef.current.derived.techBonus,
          {
            subStage: state.eraSubStage,
            squadCount: allies.filter((a) => a.recruited).length,
            physique: metricsRef.current.core.physique,
            leadership: metricsRef.current.core.leadership,
            agility: metricsRef.current.core.agility,
          }
        );
        if (!check.canAdvance || check.actionKind === 'max') {
          showToast(`Не выполнены условия: ${check.missingReasons.join(', ')}`);
          return;
        }
        state.campResources.wood -= check.requiredResources.wood;
        state.campResources.stone -= check.requiredResources.stone;
        state.campResources.ore -= check.requiredResources.ore;

        if (check.actionKind === 'substage') {
          state.eraSubStage = 1;
          rebuildPlayerSettlement(state.eraIndex, 1);
          activeMqtt?.publishEvent({
            type: 'era_up',
            fromId: activeMqtt.playerId,
            eraIndex: state.eraIndex,
            eraSubStage: 1,
            campResources: { ...state.campResources },
            byName: activeMqtt.playerName,
          });
          spawnParticles(
            new THREE.Vector3(NEST_POS.x, groundHeightAt(NEST_POS.x, NEST_POS.z) + 2, NEST_POS.z),
            26,
            '#34d399',
            6.2,
            1.4
          );
          soundEngine.play('horn');
          showToast(`Подэтап II: ${check.targetTitle}! Стены и Главное здание усилены!`, 3.8);
          return;
        }
        if (check.nextEra) {
          applyEraUpgrade(
            check.nextEra.index,
            `${check.nextEra.name}: ${check.nextEra.settlementTitle}!`,
            0
          );
          activeMqtt?.publishEvent({
            type: 'era_up',
            fromId: activeMqtt.playerId,
            eraIndex: check.nextEra.index,
            eraSubStage: 0,
            campResources: { ...state.campResources },
            byName: activeMqtt.playerName,
          });
        }
      },
      factionTrade: (offerId) => {
        const offer = NEUTRAL_TRADE_OFFERS.find((o) => o.id === offerId);
        if (!offer) return;
        if (
          (offer.cost.dna && state.dnaPoints < offer.cost.dna) ||
          (offer.cost.fruits && state.inventory.fruits < offer.cost.fruits) ||
          (offer.cost.fish && state.inventory.fish < offer.cost.fish)
        ) {
          showToast('Недостаточно ресурсов');
          return;
        }
        if (offer.cost.dna) state.dnaPoints -= offer.cost.dna;
        if (offer.cost.fruits) state.inventory.fruits -= offer.cost.fruits;
        if (offer.cost.fish) state.inventory.fish -= offer.cost.fish;

        if (offer.reward.dna) state.dnaPoints += offer.reward.dna;
        if (offer.reward.wood) state.campResources.wood += offer.reward.wood;
        if (offer.reward.stone) state.campResources.stone += offer.reward.stone;
        if (offer.reward.ore) state.campResources.ore += offer.reward.ore;
        if (offer.reward.stones) state.inventory.stones += offer.reward.stones;

        const fac = state.factions.find((f) => f.id === diplomacyRef.current);
        if (fac) fac.reputation = Math.min(100, fac.reputation + 8);
        grantPlayerXp(12);
        soundEngine.play('pickup');
        showToast(`Обмен: ${offer.getLabel}`);
      },
      factionAlliance: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (!fac || state.dnaPoints < 35) {
          showToast('Нужно 35 ДНК для союза');
          return;
        }
        state.dnaPoints -= 35;
        fac.relation = 'allied';
        fac.reputation = 85;
        grantPlayerXp(30);
        soundEngine.play('horn');
        showToast(`Союз с «${fac.name}»!`);
      },
      factionTribute: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (!fac) return;
        if (fac.tributeCooldown > 0) {
          showToast(`Дань через ${Math.ceil(fac.tributeCooldown)} с`);
          return;
        }
        fac.tributeCooldown = 45;
        state.campResources.wood += 6;
        state.campResources.stone += 5;
        state.campResources.ore += 4;
        state.dnaPoints += 25;
        soundEngine.play('dna');
        showToast(`Дань от «${fac.name}» (+25 ДНК и ресурсы)`);
      },
      factionHire: (factionId, role) => {
        actionsRef.current.recruitAlly(role);
        const fac = state.factions.find((f) => f.id === factionId);
        if (fac) fac.reputation = Math.min(100, fac.reputation + 5);
      },
      hireTribeMercenary: (factionId) => {
        const recruited = allies.filter((a) => a.recruited).length;
        if (recruited >= metricsRef.current.derived.maxSquadSize) {
          showToast(`Лимит отряда (${metricsRef.current.derived.maxSquadSize})`);
          return;
        }
        const fac = state.factions.find((f) => f.id === factionId);
        const merc = TRIBE_MERCENARY_CATALOG[factionId];
        if (!fac || !merc) return;
        if (
          state.dnaPoints < merc.cost.dna ||
          state.campResources.wood < merc.cost.wood ||
          state.campResources.stone < merc.cost.stone ||
          state.campResources.ore < merc.cost.ore
        ) {
          showToast(`Не хватает ресурсов для найма «${merc.unitName}»`);
          return;
        }
        state.dnaPoints -= merc.cost.dna;
        state.campResources.wood -= merc.cost.wood;
        state.campResources.stone -= merc.cost.stone;
        state.campResources.ore -= merc.cost.ore;
        fac.reputation = Math.min(100, fac.reputation + 6);

        const newActor = buildAllyActor(
          {
            id: `merc_${factionId}_${Date.now()}`,
            name: merc.unitName,
            role: merc.role,
            originFactionId: factionId,
            recruited: true,
            level: Math.max(1, fac.eraIndex),
            xp: 0,
            nextXp: 55,
            hp: Math.round(metricsRef.current.derived.maxHp * merc.hpBonusMult),
            maxHp: Math.round(metricsRef.current.derived.maxHp * merc.hpBonusMult),
          },
          allies.length
        );
        newActor.pos.set(
          playerPos.x + (Math.random() - 0.5) * 3,
          groundHeightAt(playerPos.x, playerPos.z),
          playerPos.z + (Math.random() - 0.5) * 3
        );
        newActor.rig.root.position.copy(newActor.pos);
        allies.push(newActor);
        soundEngine.play('horn');
        showToast(`Нанят наёмник племени: ${merc.unitName}!`, 3.4);
      },
      factionAttack: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (!fac) return;
        fac.relation = 'hostile';
        fac.reputation = -90;
        setDiplomacyFactionId(null);
        soundEngine.play('horn');
        showToast(`Штурм «${fac.name}»! Пробейте стены и Главное здание!`);
      },
      conquestChoice: (factionId, choice) => {
        const idx = state.factions.findIndex((f) => f.id === factionId);
        if (idx < 0) return;
        const fac = state.factions[idx];
        const res = applyConquestDecision(fac, choice);
        state.factions[idx] = res.updated;
        state.dnaPoints += res.reward.dna;
        state.campResources.wood += res.reward.wood;
        state.campResources.stone += res.reward.stone;
        state.campResources.ore += res.reward.ore;
        grantPlayerXp(55);
        setConquestFaction(null);

        rebuildFactionSettlement(res.updated);
        if (choice === 'vassal') {
          // Immediately dispatch 2 loyal vassal warriors to help the player!
          spawnFactionWarrior(res.updated, 'guardian', 0, 2, false, undefined, true);
          spawnFactionWarrior(res.updated, 'archer', 1, 2, false, undefined, true);
        }
        spawnParticles(
          new THREE.Vector3(fac.posX, groundHeightAt(fac.posX, fac.posZ) + 2, fac.posZ),
          32,
          choice === 'vassal' ? '#34d399' : '#fbbf24',
          7.5,
          1.5
        );
        soundEngine.play('horn');
        showToast(res.summary, 4.4);
      },
      devAddDna: () => {
        state.dnaPoints += 300;
        soundEngine.play('dna');
        showToast('Dev: +300 ДНК');
      },
      devAddResourcesXp: () => {
        state.campResources.wood += 30;
        state.campResources.stone += 30;
        state.campResources.ore += 25;
        state.inventory.pearls += 10;
        const picked = addWorldStoneAmmo(state.ammo, 15);
        state.ammo = picked.nextAmmo;
        state.inventory.stones = state.ammo.stones;
        // Also boost Intellect directly for quick testing of Era 2-5 vehicles!
        const nextProg = {
          ...progressionRef.current,
          bonusStats: {
            ...progressionRef.current.bonusStats,
            intellect: progressionRef.current.bonusStats.intellect + 5,
          },
        };
        progressionRef.current = nextProg;
        setProgressionState(nextProg);
        grantPlayerXp(120);
        soundEngine.play('pickup');
        showToast('Dev: +ресурсы, +10 🦪, +5 Инт, +120 опыта');
      },
      devSetEra: (eraIdx) => {
        applyEraUpgrade(eraIdx, `Dev: ${getEraDefinition(eraIdx).name} (${getEraDefinition(eraIdx).settlementTitle})`);
        activeMqtt?.publishEvent({
          type: 'era_up',
          fromId: activeMqtt.playerId,
          eraIndex: eraIdx,
          eraSubStage: 0,
          campResources: { ...state.campResources },
          byName: activeMqtt.playerName,
        });
      },
      devToggleDayNight: () => {
        const currentlyNight = state.timeOfDay < 0.23 || state.timeOfDay > 0.78;
        state.timeOfDay = currentlyNight ? 0.45 : 0.94;
        showToast(currentlyNight ? 'Dev: День' : 'Dev: Ночь');
      },
      devToggleVisionRing: () => {
        state.showVisionRing = !state.showVisionRing;
        visionRingMesh.visible = state.showVisionRing;
        showToast(state.showVisionRing ? 'Dev: Радиус обзора вкл.' : 'Dev: Радиус обзора выкл.');
      },
      sendCoopChat: (text: string) => {
        if (activeMqtt) {
          activeMqtt.sendChat(text);
          coopChatMessages.push({ name: activeMqtt.playerName, text: text.trim().slice(0, 140), ts: Date.now() });
          if (coopChatMessages.length > 30) coopChatMessages.shift();
          return;
        }
        if (!mpClient) return;
        mpClient.sendChat(text);
      },
      shareSaveToRoom: () => {
        if (activeMqtt) {
          activeMqtt.publishEvent({
            type: 'era_up',
            fromId: activeMqtt.playerId,
            eraIndex: state.eraIndex,
            eraSubStage: state.eraSubStage,
            campResources: { ...state.campResources },
            byName: activeMqtt.playerName,
          });
          sendMqttWorldSnapshot();
          showToast('Состояние базы и мира отправлено в комнату!', 3.0);
          return;
        }
        if (!mpClient) return;
        const json = exportSaveAsJson(buildCurrentSave());
        mpClient.sendLoadSave(json);
        showToast('Сохранение мира отправлено всем в комнате!', 3.0);
      },
      flushSave: buildCurrentSave,
    };

    // Input Handling: Natural Free-Look Mouse + Direct LMB Melee / RMB Ranged + M Map / H Focus / V Vehicle
    const keys = new Set<string>();
    const hasOpenModal = () =>
      campModalRef.current ||
      Boolean(diplomacyRef.current) ||
      Boolean(conquestRef.current) ||
      mapOpenRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'Escape') {
        if (conquestRef.current) {
          setConquestFaction(null);
          return;
        }
        if (mapOpenRef.current) {
          setMapOpen(false);
          return;
        }
        if (campModalRef.current) {
          setCampModalOpen(false);
          return;
        }
        if (diplomacyRef.current) {
          setDiplomacyFactionId(null);
          return;
        }
        setGameState((g) => (g === 'playing' ? 'paused' : g === 'paused' ? 'playing' : g));
        return;
      }
      if (code === 'KeyP') {
        setGameState((g) => (g === 'playing' ? 'paused' : g === 'paused' ? 'playing' : g));
        return;
      }
      if (code === 'KeyM' && gameStateRef.current === 'playing') {
        setMapOpen((prev) => !prev);
        return;
      }
      if (code === 'KeyN') {
        setMuted(soundEngine.toggleMute());
        return;
      }
      if (code === 'KeyH' && gameStateRef.current === 'playing' && !hasOpenModal()) {
        setFocusMode((f) => !f);
        return;
      }
      if ((code === 'AltLeft' || code === 'AltRight') && gameStateRef.current === 'playing' && !hasOpenModal()) {
        e.preventDefault();
        if (!e.repeat) actionsRef.current.toggleCursorMode();
        return;
      }

      if (gameStateRef.current !== 'playing' || hasOpenModal()) return;

      const isNewPress = !keys.has(code);
      keys.add(code);

      if (code === 'Space' && isNewPress) jumpBuffer = 0.14;
      if (code === 'KeyE' && isNewPress) performInteract();
      if (code === 'KeyX' && isNewPress) actionsRef.current.eatBestFood();
      if (code === 'KeyR' && isNewPress) actionsRef.current.sleepAtNest();
      if (code === 'KeyQ' && isNewPress) performRangedAttack();
      if (code === 'KeyF' && isNewPress) performMeleeAttack();
      if (code === 'KeyC' && isNewPress && state.activeVehicleId === 'hover_glider') {
        actionsRef.current.toggleReconCam();
      }
      if (code === 'KeyV' && isNewPress) {
        if (state.activeVehicleId) {
          mountOrDismountVehicle(null);
        } else {
          const access = evaluateVehicleAccess(state.eraIndex, metricsRef.current.core.intellect, state.vehicles);
          const unlocked = access.filter((a) => a.canDrive);
          if (unlocked.length === 0) {
            showToast('Транспорт открывается со 2-й эпохи (нужен Интеллект)');
          } else {
            const inWaterNow = groundHeightAt(playerPos.x, playerPos.z) < WATER_LEVEL + 0.3;
            const ready = unlocked.filter((u) => u.crafted && !u.broken);
            const pool = ready.length > 0 ? ready : unlocked;
            const picked =
              (inWaterNow
                ? pool.slice().reverse().find((u) => u.def.domain !== 'land')
                : pool.slice().reverse().find((u) => u.def.domain !== 'water')) ??
              pool[pool.length - 1];
            mountOrDismountVehicle(picked.def.id);
          }
        }
      }
      if (code === 'Tab' && isNewPress) {
        e.preventDefault();
        actionsRef.current.cycleMeleeWeapon();
      }
      if (code === 'Digit1' && isNewPress) actionsRef.current.setSquadCommand('follow');
      if (code === 'Digit2' && isNewPress) actionsRef.current.setSquadCommand('attack');
      if (code === 'Digit3' && isNewPress) actionsRef.current.pressGatherKey();
      if (code === 'Digit4' && isNewPress) actionsRef.current.setSquadCommand('hold');
      if (code === 'Digit5' && isNewPress) actionsRef.current.setSquadCommand('heal');
      if (code === 'Digit6' && isNewPress) actionsRef.current.cycleFormation();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === 'AltLeft' || e.code === 'AltRight') && gameStateRef.current === 'playing' && !hasOpenModal()) {
        // Prevent browser menu bar from stealing focus after pressing Alt!
        e.preventDefault();
      }
      keys.delete(e.code);
      if (
        e.code === 'Space' &&
        playerVel.y > 2.2 &&
        playerPos.y > WATER_LEVEL + 0.25 &&
        metricsRef.current.derived.wingType === 'none'
      ) {
        playerVel.y *= 0.55;
      }
    };

    const clearInputs = () => {
      keys.clear();
      isAimingRanged = false;
      lastMouseX = null;
      lastMouseY = null;
      mouseClientX = null;
      mouseClientY = null;
    };

    const canvasEl = renderer.domElement;

    const onPointerLockChange = () => {
      state.pointerLocked = document.pointerLockElement === canvasEl;
      lastMouseX = null;
      lastMouseY = null;
      syncHudQuick();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (gameStateRef.current !== 'playing' || hasOpenModal() || state.cursorFree) return;
      // Request Pointer Lock seamlessly on canvas interaction for crisp FPS/TPS mouse-look
      if (document.pointerLockElement !== canvasEl && canvasEl.requestPointerLock) {
        try {
          const p = canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Ignore if sandboxed iframe blocks pointer lock; smooth hover-look & edge-turn still work!
        }
      }
      if (e.button === 0) {
        performMeleeAttack();
      } else if (e.button === 2) {
        isAimingRanged = true;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (gameStateRef.current !== 'playing' || hasOpenModal() || state.cursorFree) {
        lastMouseX = null;
        lastMouseY = null;
        mouseClientX = null;
        mouseClientY = null;
        return;
      }
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
      if (document.pointerLockElement === canvasEl) {
        camYaw -= e.movementX * 0.0028;
        camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0023, -0.35, 1.05);
        lastMouseX = null;
        lastMouseY = null;
      } else {
        // Direct mouse-move camera rotation without getting stuck after Alt or when PointerLock is unavailable!
        if (lastMouseX !== null && lastMouseY !== null) {
          const rawDx = e.clientX - lastMouseX;
          const rawDy = e.clientY - lastMouseY;
          const dx = rawDx !== 0 ? rawDx : e.movementX || 0;
          const dy = rawDy !== 0 ? rawDy : e.movementY || 0;
          if (Math.abs(dx) < 260 && Math.abs(dy) < 260) {
            camYaw -= dx * 0.0044;
            camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0034, -0.35, 1.05);
          }
        }
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (state.cursorFree) {
        isAimingRanged = false;
        return;
      }
      if (e.button === 2 && isAimingRanged) {
        isAimingRanged = false;
        performRangedAttack();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (gameStateRef.current !== 'playing' || hasOpenModal()) return;
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.005, 4.4, 17.5);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvasEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: true });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let autoSaveTimer = 0;

    const daySky = new THREE.Color('#80cbf5');
    const duskSky = new THREE.Color('#e89968');
    const nightSky = new THREE.Color('#0c1728');
    const underwaterColor = new THREE.Color('#136c78');
    const curSky = new THREE.Color();

    const loop = startPacedLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const m = metricsRef.current;

      if (state.toastTimer > 0) {
        state.toastTimer -= dt;
        if (state.toastTimer <= 0) state.toast = null;
      }
      state.hitmarkerTimer = Math.max(0, state.hitmarkerTimer - dt);
      state.trauma = Math.max(0, state.trauma - dt * 1.9);
      airDashCd = Math.max(0, airDashCd - dt);
      vehicleRamCd = Math.max(0, vehicleRamCd - dt);

      for (const f of state.factions) {
        if (f.tributeCooldown > 0) f.tributeCooldown = Math.max(0, f.tributeCooldown - dt);
      }

      if (state.hitstop > 0) {
        state.hitstop -= dt;
        renderer.render(scene, camera);
        return;
      }

      if (gameStateRef.current !== 'playing') {
        if (gameStateRef.current === 'gameover' && activeMqtt && coopAutoReviveTimer !== null) {
          coopAutoReviveTimer -= dt;
          coopReviveHudTimer += dt;
          activeMqtt.publishState({
            x: playerPos.x,
            y: playerPos.y,
            z: playerPos.z,
            rotY: playerYaw,
            hp: 0,
            maxHp: m.derived.maxHp,
            mode: 'sleep',
            anim: 'idle',
            era: state.eraIndex,
            vehicleId: state.activeVehicleId,
            inEditor: false,
          });
          if (coopAutoReviveTimer <= 0) {
            // Auto-respawn next to an active teammate or at the nest!
            let respawnX = NEST_POS.x + 2.5;
            let respawnZ = NEST_POS.z + 2.5;
            for (const rp of remotePlayers.values()) {
              if (!rp.inEditor && rp.state.hp > 0) {
                respawnX = rp.curPos.x + 2.0;
                respawnZ = rp.curPos.z + 2.0;
                break;
              }
            }
            reviveLocalPlayerInCoop(
              respawnX,
              groundHeightAt(respawnX, respawnZ),
              respawnZ,
              'Возрождение рядом с командой!'
            );
          } else if (coopReviveHudTimer >= 0.25) {
            coopReviveHudTimer = 0;
            const rem = Math.max(0, coopAutoReviveTimer);
            setHud((prev) =>
              prev.coopRoom
                ? { ...prev, coopRoom: { ...prev.coopRoom, autoReviveSec: rem } }
                : prev
            );
          }
        }
        water.update(elapsed, 0.85);
        renderer.render(scene, camera);
        return;
      }

      // Smooth continuous edge-of-screen yaw turning when PointerLock isn't active so camera NEVER gets stuck at viewport edges!
      if (
        !hasOpenModal() &&
        !state.cursorFree &&
        document.pointerLockElement !== canvasEl &&
        mouseClientX !== null
      ) {
        const viewW = window.innerWidth || 1280;
        const edgeZone = 58;
        if (mouseClientX >= viewW - edgeZone) {
          const factor = Math.min(1, (mouseClientX - (viewW - edgeZone)) / edgeZone);
          camYaw -= (1.15 + factor * 1.95) * dt;
        } else if (mouseClientX <= edgeZone) {
          const factor = Math.min(1, (edgeZone - mouseClientX) / edgeZone);
          camYaw += (1.15 + factor * 1.95) * dt;
        }
      }

      // Day/Night progression
      if (state.sleepTimer > 0) {
        state.sleepTimer -= dt;
        state.timeOfDay = (state.timeOfDay + dt * 0.28) % 1;
        if (state.sleepTimer <= 0) {
          state.timeOfDay = 0.32;
          state.dayCount += 1;
          state.needs = applySleepRecovery(state.needs, m.derived.maxHp, m.derived.maxStamina);
          for (const a of allies) a.hp = a.maxHp;
          showToast(`День ${state.dayCount}! Силы восстановлены`);
        }
      } else {
        // Slower, calmer day/night progression (~7 minutes full day)
        state.timeOfDay += dt / 420;
        if (state.timeOfDay >= 1) {
          state.timeOfDay -= 1;
          state.dayCount += 1;
        }
      }

      // Dynamic Vision System
      const vision = getCurrentVision();
      const sunAngle = (state.timeOfDay - 0.25) * Math.PI * 2;
      const sunHeight = Math.sin(sunAngle);
      const sunFactor = THREE.MathUtils.clamp((sunHeight + 0.18) / 1.18, 0, 1);

      sunLight.position.set(
        playerPos.x + Math.cos(sunAngle) * 65,
        Math.max(8, sunHeight * 68 + 10),
        playerPos.z + 28
      );
      sunLight.target.position.copy(playerPos);
      const nightVisBoost = (vision.nightVisionPct / 100) * 0.35;
      sunLight.intensity = THREE.MathUtils.lerp(0.24 + nightVisBoost, 1.65, sunFactor);
      sunLight.color.setHSL(
        THREE.MathUtils.lerp(0.06, 0.11, sunFactor),
        THREE.MathUtils.lerp(0.55, 0.28, sunFactor),
        THREE.MathUtils.lerp(0.55, 0.92, sunFactor)
      );
      hemiLight.intensity = THREE.MathUtils.lerp(0.18 + nightVisBoost * 0.7, 0.68, sunFactor);

      if (sunFactor > 0.38) {
        curSky.copy(duskSky).lerp(daySky, THREE.MathUtils.clamp((sunFactor - 0.38) / 0.42, 0, 1));
      } else {
        curSky.copy(nightSky).lerp(duskSky, THREE.MathUtils.clamp(sunFactor / 0.38, 0, 1));
      }

      const isUnderwater = playerPos.y < WATER_LEVEL - 0.55;
      if (isUnderwater) {
        scene.background = underwaterColor;
        fog.color.copy(underwaterColor);
      } else {
        scene.background = curSky;
        fog.color.copy(curSky);
      }
      fog.near = vision.fogNear;
      fog.far = vision.fogFar;
      if (Math.abs(camera.far - vision.cameraFar) > 2.5) {
        camera.far = vision.cameraFar;
        camera.updateProjectionMatrix();
      }

      // Open/close friendly settlement gates automatically when player OR any ally approaches!
      if (playerSettlement) {
        const playerNearOwn = Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) < 24;
        const allyNearOwn = allies.some(
          (al) => al.recruited && Math.hypot(al.pos.x - NEST_POS.x, al.pos.z - NEST_POS.z) < 20
        );
        playerSettlement.setGateOpen(playerNearOwn || allyNearOwn);
        playerSettlement.update(elapsed, vision.isNight, dt);
      }
      for (const f of state.factions) {
        const fs = factionSettlements.get(f.id);
        if (!fs) continue;
        const fWallR = getSettlementRingSpec(f.eraIndex, 0).wallRadius;
        const fGateX = f.posX - fWallR;
        const fGateZ = f.posZ;
        const friendly = f.relation === 'allied' || f.relation === 'captured';
        const nearFriendlyPlayer = friendly && Math.hypot(playerPos.x - f.posX, playerPos.z - f.posZ) < 22;
        const ownDefenderNearGate = factionWarriors.some(
          (w) =>
            w.alive &&
            w.factionId === f.id &&
            !w.isVassalHelper &&
            Math.hypot(w.pos.x - fGateX, w.pos.z - fGateZ) < 7.5
        );
        // Gate lifts visually for friendly visitors OR own garrison defenders (enemies stay blocked by collision!)
        fs.setGateOpen(nearFriendlyPlayer || ownDefenderNearGate);
        fs.update(elapsed, vision.isNight, dt);
      }

      // 1. PLAYER & VEHICLE MOVEMENT + SOLID WALL COLLISIONS
      const groundY = groundHeightAt(playerPos.x, playerPos.z);
      const activeVehDef = state.activeVehicleId ? VEHICLES_BY_ID[state.activeVehicleId] : null;
      const inWater = !activeVehDef && (playerPos.y < WATER_LEVEL - 0.18 || groundY < WATER_LEVEL - 0.45);
      const isSwimming = !activeVehDef && inWater && playerPos.y <= WATER_LEVEL - 0.08;

      let moveF = 0;
      let moveR = 0;
      if (!hasOpenModal()) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;
      }

      const wantSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && state.needs.stamina > 6;
      const wantDive = keys.has('ControlLeft') || keys.has('ControlRight') || (keys.has('KeyC') && !activeVehDef);
      const wantRise = keys.has('Space');

      const forwardX = -Math.sin(camYaw);
      const forwardZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);

      _v1.set(forwardX * moveF + rightX * moveR, 0, forwardZ * moveF + rightZ * moveR);
      const hasMoveInput = _v1.lengthSq() > 0.001;
      if (hasMoveInput) _v1.normalize();

      const wingType = m.derived.wingType;
      let isFlyingActive = false;
      let isGlidingActive = false;
      let isHoveringActive = false;

      if (activeVehDef && activeVehicleRig) {
        // Era-based Vehicle Driving / Sailing / Hovering Physics!
        const perf = computeVehiclePerformance(activeVehDef, m.core.intellect);
        const speedTarget = perf.topSpeed * (wantSprint ? 1.28 : 1.0);
        const blend = 1 - Math.exp(-perf.turnRate * 2.2 * dt);
        playerVel.x = THREE.MathUtils.lerp(playerVel.x, hasMoveInput ? _v1.x * speedTarget : 0, blend);
        playerVel.z = THREE.MathUtils.lerp(playerVel.z, hasMoveInput ? _v1.z * speedTarget : 0, blend);
        playerVel.y = 0;

        if (hasMoveInput) {
          const desiredYaw = Math.atan2(_v1.x, _v1.z);
          let diff = desiredYaw - playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerYaw += diff * (1 - Math.exp(-perf.turnRate * 2.6 * dt));
        }

        const nextX = playerPos.x + playerVel.x * dt;
        const nextZ = playerPos.z + playerVel.z * dt;
        const nextGY = groundHeightAt(nextX, nextZ);

        // Domain enforcement (water boats stay on water; land carts stay on land; hover glides over both!)
        if (activeVehDef.domain === 'water' && nextGY > WATER_LEVEL + 0.1) {
          playerVel.x *= -0.35;
          playerVel.z *= -0.35;
        } else if (activeVehDef.domain === 'land' && nextGY < WATER_LEVEL - 0.55) {
          playerVel.x *= -0.35;
          playerVel.z *= -0.35;
        } else {
          playerPos.x = nextX;
          playerPos.z = nextZ;
        }

        // Clamp within expanded island / ocean bounds
        const maxR = activeVehDef.domain === 'water' || activeVehDef.domain === 'hover' ? WORLD_PLAY_RADIUS + 42 : WORLD_PLAY_RADIUS;
        const dOrig = Math.hypot(playerPos.x, playerPos.z);
        if (dOrig > maxR) {
          playerPos.x *= maxR / dOrig;
          playerPos.z *= maxR / dOrig;
        }

        // Solid wall collision + Armored Transport Siege Ramming!
        const wallRes = resolveWallsCollision(playerPos.x, playerPos.z, 1.75, cachedWalls, canPlayerPassGate);
        if (wallRes.collided) {
          playerPos.x = wallRes.x;
          playerPos.z = wallRes.z;
          const vSpd = Math.hypot(playerVel.x, playerVel.z);
          const hitWall = wallRes.hitWallId ? cachedWalls.find((cw) => cw.id === wallRes.hitWallId) : null;
          if (perf.ramDamage > 0 && vSpd > 5.0 && vehicleRamCd <= 0 && hitWall) {
            vehicleRamCd = 0.65;
            damageWallNearPoint(hitWall.centerX, hitWall.centerZ, 3.0, perf.ramDamage);
          }
          playerVel.x *= 0.25;
          playerVel.z *= 0.25;
        }

        // Armored transport also rams hostile enemies on high-speed impact!
        if (perf.ramDamage > 0 && vehicleRamCd <= 0 && Math.hypot(playerVel.x, playerVel.z) > 6.5) {
          for (const w of wildActors) {
            if (w.state !== 'ko' && w.pos.distanceTo(playerPos) < 2.5) {
              vehicleRamCd = 0.55;
              _v2.subVectors(w.pos, playerPos).setY(0).normalize();
              damageWild(w, Math.round(perf.ramDamage * 0.7), _v2, 9.5, 'melee');
              break;
            }
          }
        }

        const gyNow = groundHeightAt(playerPos.x, playerPos.z);
        if (activeVehDef.domain === 'water') {
          playerPos.y = WATER_LEVEL + Math.sin(elapsed * 2.4) * 0.08;
        } else if (activeVehDef.domain === 'hover') {
          playerPos.y = Math.max(gyNow, WATER_LEVEL) + 0.85 + Math.sin(elapsed * 3.6) * 0.12;
        } else {
          playerPos.y = gyNow;
        }

        const vSpeed = Math.hypot(playerVel.x, playerVel.z);
        activeVehicleRig.root.position.copy(playerPos);
        activeVehicleRig.root.rotation.y = playerYaw;
        activeVehicleRig.update(dt, elapsed, vSpeed, moveR);

        // Seat creature visibly inside the vehicle
        const seatLocal = activeVehicleRig.seatAnchor.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), playerYaw);
        playerRig.root.position.copy(playerPos).add(seatLocal);
        playerRig.root.rotation.y = playerYaw;
        isGrounded = true;
      } else {
        // On-foot / Swimming / 5-Type Wing Flight Movement
        const aheadY = groundHeightAt(playerPos.x + _v1.x * 0.85, playerPos.z + _v1.z * 0.85);
        const slopeRise = Math.max(0, aheadY - groundY);
        const slopeMult =
          isGrounded && slopeRise > 0.25
            ? Math.max(0.58, 1 - slopeRise * 0.35 * (1 - m.derived.slopeStability))
            : 1.0;

        const targetSpeed = isSwimming
          ? m.derived.swimSpeed * (wantSprint ? 1.45 : 1.0)
          : (wantSprint ? m.derived.sprintSpeed : m.derived.walkSpeed) * slopeMult;

        const accel = isSwimming ? 7.5 : isGrounded ? 15.0 : wingType !== 'none' ? 8.2 : 5.5;
        const blend = 1 - Math.exp(-accel * dt);
        playerVel.x = THREE.MathUtils.lerp(playerVel.x, hasMoveInput ? _v1.x * targetSpeed : 0, blend);
        playerVel.z = THREE.MathUtils.lerp(playerVel.z, hasMoveInput ? _v1.z * targetSpeed : 0, blend);

        if (isAimingRanged) {
          const aimYaw = Math.atan2(forwardX, forwardZ);
          let diff = aimYaw - playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerYaw += diff * (1 - Math.exp(-16 * dt));
        } else if (hasMoveInput) {
          const desiredYaw = Math.atan2(_v1.x, _v1.z);
          let diff = desiredYaw - playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerYaw += diff * (1 - Math.exp(-12 * dt));
        }

        if (isSwimming) {
          let targetVy = -0.25;
          if (wantRise) targetVy = 4.6;
          else if (wantDive) targetVy = -4.2;
          else if (playerPos.y > WATER_LEVEL - 0.45) targetVy = (WATER_LEVEL - 0.35 - playerPos.y) * 2.5;
          playerVel.y = THREE.MathUtils.lerp(playerVel.y, targetVy, 1 - Math.exp(-7 * dt));

          if (jumpBuffer > 0 && playerPos.y > WATER_LEVEL - 0.55) {
            playerVel.y = m.derived.jumpForce * 0.85;
            jumpBuffer = 0;
            doubleJumpAvailable = m.derived.canDoubleJump;
            soundEngine.play('splash');
            spawnParticles(playerPos, 8, '#a5f3fc', 3.5, 0.85);
          }
        } else {
          if (isGrounded) {
            coyoteTimer = 0.12;
            doubleJumpAvailable = m.derived.canDoubleJump;
          } else {
            coyoteTimer = Math.max(0, coyoteTimer - dt);
          }
          if (jumpBuffer > 0) jumpBuffer = Math.max(0, jumpBuffer - dt);

          if (jumpBuffer > 0 && coyoteTimer > 0 && state.needs.stamina >= 6) {
            playerVel.y = m.derived.jumpForce;
            isGrounded = false;
            coyoteTimer = 0;
            jumpBuffer = 0;
            playerSquashY = 1.22;
            state.needs.stamina = Math.max(0, state.needs.stamina - 6);
            soundEngine.play('jump');
          } else if (jumpBuffer > 0 && !isGrounded && doubleJumpAvailable && state.needs.stamina >= 9) {
            playerVel.y = m.derived.jumpForce * 0.92;
            doubleJumpAvailable = false;
            jumpBuffer = 0;
            state.needs.stamina = Math.max(0, state.needs.stamina - 9);
            soundEngine.play('jump');
            spawnParticles(playerPos, 8, '#fef08a', 3.5, 0.85);
          }

          if (!isGrounded && wingType !== 'none' && state.needs.stamina > 3) {
            const cap = m.derived.flightCapability;
            if (cap === 'glide_only' && wantRise && playerVel.y < 0) {
              // Too heavy for active lift, or membrane/feathered wings -> smooth glide!
              isGlidingActive = true;
              playerVel.y = Math.max(playerVel.y - 4.2 * dt, -2.8);
            } else if ((cap === 'flight' || cap === 'heavy_flight') && wantRise) {
              isFlyingActive = true;
              const liftPower =
                (cap === 'heavy_flight' ? 27.5 : 25.0) *
                Math.min(1.28, Math.max(0.75, m.derived.flightLiftRatio));
              playerVel.y = Math.min(7.2, playerVel.y + (liftPower - 21.5) * dt);
              if (playerPos.y > groundY + 22) playerVel.y = Math.min(0, playerVel.y);
            } else if (cap === 'hover' && wantRise) {
              isHoveringActive = true;
              isFlyingActive = true;
              const hoverTargetVy = wantDive ? -3.4 : 1.1;
              playerVel.y = THREE.MathUtils.lerp(playerVel.y, hoverTargetVy, 1 - Math.exp(-8 * dt));
              if (playerPos.y > groundY + 18) playerVel.y = Math.min(0, playerVel.y);
              if (wantSprint && airDashCd <= 0 && hasMoveInput && state.needs.stamina >= 14) {
                airDashCd = 1.25;
                playerVel.x = _v1.x * (m.derived.sprintSpeed * 1.65);
                playerVel.z = _v1.z * (m.derived.sprintSpeed * 1.65);
                state.needs.stamina -= 14;
                spawnParticles(playerPos, 12, '#7dd3fc', 5.0, 0.9);
                soundEngine.play('jump');
              }
            } else {
              playerVel.y -= 21.5 * dt;
            }
          } else {
            playerVel.y -= 21.5 * dt;
          }
        }

        playerPos.addScaledVector(playerVel, dt);
        const distFromOrigin = Math.hypot(playerPos.x, playerPos.z);
        if (distFromOrigin > WORLD_PLAY_RADIUS + 20) {
          const pull = (WORLD_PLAY_RADIUS + 20) / distFromOrigin;
          playerPos.x *= pull;
          playerPos.z *= pull;
        }

        // Solid Settlement Wall, Gate, Interior Stair & Walkable Era 2+ Rampart Physics!
        const newGroundPre = groundHeightAt(playerPos.x, playerPos.z);
        const surfPre = getWalkableSurfaceHeightAt(playerPos.x, playerPos.z, newGroundPre, playerPos.y, cachedWalls, 1.15);
        const playerAltitude = Math.max(0, Math.max(playerPos.y, surfPre.surfaceY) - newGroundPre);
        if (playerAltitude < 5.2) {
          const wRes = resolveWallsCollision(
            playerPos.x,
            playerPos.z,
            0.85,
            cachedWalls,
            canPlayerPassGate,
            playerAltitude
          );
          if (wRes.collided) {
            playerPos.x = wRes.x;
            playerPos.z = wRes.z;
          }
        }

        const rawGroundAfter = groundHeightAt(playerPos.x, playerPos.z);
        const surfAfter = getWalkableSurfaceHeightAt(playerPos.x, playerPos.z, rawGroundAfter, playerPos.y, cachedWalls, 1.15);
        const newGroundY = surfAfter.surfaceY;
        const wasGrounded = isGrounded;
        if (playerPos.y <= newGroundY) {
          playerPos.y = newGroundY;
          if (!wasGrounded && playerVel.y < -4.5) {
            playerSquashY = 0.78;
            soundEngine.play(newGroundY < WATER_LEVEL ? 'splash' : 'footstep');
          }
          playerVel.y = Math.max(0, playerVel.y);
          isGrounded = !isSwimming;
        } else if (
          wasGrounded &&
          surfAfter.onRampart &&
          playerVel.y <= 0.2 &&
          playerPos.y - newGroundY > 0 &&
          playerPos.y - newGroundY < 0.85
        ) {
          // Smoothly hug steps when walking down interior stairs
          playerPos.y = newGroundY;
          playerVel.y = 0;
          isGrounded = true;
        } else {
          isGrounded = false;
        }
        state.onRampart = surfAfter.onRampart && playerPos.y <= newGroundY + 0.35;

        if (isSwimming && playerPos.y > WATER_LEVEL - 0.05 && playerVel.y > 0 && !wantRise) {
          playerPos.y = WATER_LEVEL - 0.05;
        }

        playerRig.root.position.copy(playerPos);
        playerRig.root.rotation.y = playerYaw;
      }

      const newGroundY = groundHeightAt(playerPos.x, playerPos.z);

      // Auto-pickup ground stones when walking/driving right over them
      for (const s of worldProps.stoneNodes) {
        if (!s.collected && s.position.distanceTo(playerPos) < 2.35) {
          worldProps.markStoneCollected(s);
          const picked = addWorldStoneAmmo(state.ammo, 3);
          state.ammo = picked.nextAmmo;
          state.inventory.stones = state.ammo.stones;
          const autoStone = Math.max(2, Math.round(2 * getCargoMultiplier()));
          state.campResources.stone += autoStone;
          state.dnaPoints += 2;
          soundEngine.play('pickup');
          showToast(`Камень +${autoStone} (+${picked.added} снар.)`);
        }
      }

      if (state.showVisionRing) {
        visionRingMesh.position.set(playerPos.x, newGroundY + 0.18, playerPos.z);
        visionRingMesh.scale.setScalar(vision.effectiveRangeMeters);
      }

      // Ranged Parabolic Trajectory Preview while holding RMB
      if (isAimingRanged && !hasOpenModal()) {
        const weapon = WEAPONS_BY_ID[state.skills.ranged.equippedWeaponId] ?? WEAPONS_BY_ID['ranged_stone'];
        const targetPt = computeAimPoint(
          vision.autoLockRange,
          Math.min(weapon.range, vision.effectiveRangeMeters + 12)
        );
        const shoulder = new THREE.Vector3(
          playerPos.x + Math.cos(playerYaw) * 0.45,
          playerPos.y + 1.35,
          playerPos.z - Math.sin(playerYaw) * 0.45
        );
        const vel = computeAimLaunchVelocity(shoulder, targetPt, weapon.projectileSpeed ?? 26, 14.0, 0);
        const arc = sampleBallisticArc(
          shoulder,
          vel,
          14.0,
          vision.trajectoryRatio,
          groundHeightAt,
          MAX_ARC_PTS - 1,
          0.06
        );

        const posAttr = arcGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < arc.points.length; i++) {
          posAttr.setXYZ(i, arc.points[i].x, arc.points[i].y, arc.points[i].z);
        }
        arcGeo.setDrawRange(0, arc.points.length);
        posAttr.needsUpdate = true;
        trajectoryLine.visible = true;

        if (arc.impactPoint) {
          landingRing.position.set(arc.impactPoint.x, arc.impactPoint.y + 0.08, arc.impactPoint.z);
          landingRing.visible = true;
        } else {
          landingRing.visible = false;
        }
      } else {
        trajectoryLine.visible = false;
        landingRing.visible = false;
      }

      const horizSpeed = Math.hypot(playerVel.x, playerVel.z);
      if (!activeVehDef && !isSwimming && isGrounded && horizSpeed > 0.4) {
        playerWalkPhase += horizSpeed * dt * 2.1;
        stepTimer -= dt;
        if (stepTimer <= 0) {
          stepTimer = wantSprint ? 0.28 : 0.42;
          soundEngine.play(newGroundY < 0.25 ? 'splash' : 'footstep');
        }
      }

      playerSquashY = THREE.MathUtils.lerp(playerSquashY, 1.0, 1 - Math.exp(-12 * dt));
      playerHitFlash = Math.max(0, playerHitFlash - dt * 5);
      meleeCd = Math.max(0, meleeCd - dt);
      rangedCd = Math.max(0, rangedCd - dt);
      rangedRecoil = Math.max(0, rangedRecoil - dt * 3.4);
      attackAnim = Math.max(0, attackAnim - dt * 2.2);
      if (comboResetTimer > 0) {
        comboResetTimer -= dt;
        if (comboResetTimer <= 0) comboStep = 1;
      }

      playerRig.update({
        moveSpeed: activeVehDef ? 0.1 : horizSpeed,
        walkPhase: playerWalkPhase,
        isSwimming,
        isGrounded,
        isGliding: isGlidingActive,
        isFlying: isFlyingActive,
        isHovering: isHoveringActive,
        attackProgress: attackAnim > 0 ? 1 - attackAnim : 0,
        comboStep,
        hitFlash: playerHitFlash,
        squashY: playerSquashY,
        time: elapsed,
        equippedMeleeWeapon: state.skills.melee.equippedWeaponId,
        equippedRangedWeapon: state.skills.ranged.equippedWeaponId,
        isAimingRanged,
        rangedRecoil,
      });

      // Emit co-op player state (~12-15Hz throttled) & smoothly interpolate remote players
      if (activeMqtt) {
        const moveMode: MqttMoveMode =
          state.sleepTimer > 0
            ? 'sleep'
            : isFlyingActive || isGlidingActive
              ? 'fly'
              : isSwimming
                ? 'swim'
                : 'walk';
        const animMode: MqttAnimMode =
          attackAnim > 0.1
            ? 'melee'
            : isAimingRanged || rangedRecoil > 0.15
              ? 'range'
              : horizSpeed > 0.4
                ? 'move'
                : 'idle';
        activeMqtt.publishState({
          x: Math.round(playerPos.x * 100) / 100,
          y: Math.round(playerPos.y * 100) / 100,
          z: Math.round(playerPos.z * 100) / 100,
          rotY: Math.round(playerYaw * 1000) / 1000,
          hp: Math.round(state.needs.hp),
          maxHp: m.derived.maxHp,
          mode: moveMode,
          anim: animMode,
          era: state.eraIndex,
          vehicleId: state.activeVehicleId,
          inEditor: false,
        });
        if (activeMqtt.isHost()) {
          mqttSnapshotTimer += dt;
          if (mqttSnapshotTimer >= 1.75) {
            mqttSnapshotTimer = 0;
            sendMqttWorldSnapshot();
          }
        }
      } else if (mpClient) {
        mpClient.sendPlayerState({
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          yaw: playerYaw,
          hp: Math.round(state.needs.hp),
          maxHp: m.derived.maxHp,
          eraIndex: state.eraIndex,
          meleeWeaponId: state.skills.melee.equippedWeaponId,
          rangedWeaponId: state.skills.ranged.equippedWeaponId,
          posture: saveRef.current.posture ?? 'aquatic',
          bodyPose: playerBodyPose,
          palette: saveRef.current.palette,
          parts: saveRef.current.parts,
          vehicleId: state.activeVehicleId,
          moveSpeed: horizSpeed,
          isSwimming,
          isFlying: isFlyingActive || isGlidingActive,
          attackProgress: attackAnim > 0 ? 1 - attackAnim : 0,
          isAimingRanged,
        });
      }
      for (const rp of remotePlayers.values()) {
        const prevX = rp.curPos.x;
        const prevZ = rp.curPos.z;
        const lerpK = 1 - Math.exp(-12 * dt);
        rp.curPos.lerp(rp.targetPos, lerpK);
        const stepDist = Math.hypot(rp.curPos.x - prevX, rp.curPos.z - prevZ);
        rp.walkPhase += stepDist * 2.1;
        if (rp.attackAnim && rp.attackAnim > 0) {
          rp.attackAnim = Math.max(0, rp.attackAnim - dt * 2.6);
        }
        const goalYaw = rp.targetYaw ?? rp.state.yaw;
        rp.curYaw = lerpAngle(rp.curYaw ?? goalYaw, goalYaw, lerpK);
        const ghostBob = rp.inEditor ? Math.sin(elapsed * 2.2) * 0.16 : 0;
        rp.rig.root.position.set(rp.curPos.x, rp.curPos.y + ghostBob, rp.curPos.z);
        rp.rig.root.rotation.y = rp.curYaw;
        const computedAtk = rp.attackAnim && rp.attackAnim > 0 ? 1 - rp.attackAnim : rp.state.attackProgress;
        rp.rig.update({
          moveSpeed: rp.inEditor ? 0 : Math.max(rp.state.moveSpeed, stepDist / Math.max(0.016, dt)),
          walkPhase: rp.walkPhase,
          isSwimming: !rp.inEditor && rp.state.isSwimming,
          isGrounded: rp.inEditor || (!rp.state.isSwimming && !rp.state.isFlying),
          isGliding: false,
          isFlying: !rp.inEditor && rp.state.isFlying,
          attackProgress: rp.inEditor ? 0 : computedAtk,
          hitFlash: 0,
          squashY: rp.state.hp <= 0 && !rp.inEditor ? 0.55 : 1,
          time: elapsed,
          equippedMeleeWeapon: rp.state.meleeWeaponId,
          equippedRangedWeapon: rp.state.rangedWeaponId,
          isAimingRanged: !rp.inEditor && rp.state.isAimingRanged,
        });
      }

      // 2. NEEDS TICKING
      if (state.sleepTimer <= 0) {
        state.needs = tickNeeds(state.needs, dt, m.derived, {
          isSprinting: !activeVehDef && wantSprint && hasMoveInput && !isFlyingActive,
          isSwimming,
          isUnderwater,
          isFlying: isFlyingActive || isGlidingActive,
        });
        if (state.needs.hp <= 0) {
          state.needs.hp = 0;
          if (activeMqtt) {
            coopAutoReviveTimer = 5.0;
            coopReviveHudTimer = 0;
            activeMqtt.publishState(
              {
                x: playerPos.x,
                y: playerPos.y,
                z: playerPos.z,
                rotY: playerYaw,
                hp: 0,
                maxHp: m.derived.maxHp,
                mode: 'sleep',
                anim: 'idle',
                era: state.eraIndex,
                vehicleId: state.activeVehicleId,
                inEditor: false,
              },
              true
            );
          }
          setGameState('gameover');
          soundEngine.play('hurt');
        }
      }

      // 3. UPDATE PROJECTILES (hits wild fauna, faction warriors, AND destructible walls/gates! Friendly fire OFF)
      for (const p of projectiles) {
        if (!p.active) continue;
        p.life -= dt;
        p.vel.y -= 14.0 * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);

        _v2.copy(p.vel).normalize();
        p.trailMesh.position.copy(p.pos).addScaledVector(_v2, -0.5);
        p.trailMesh.lookAt(p.pos);

        let hit = false;
        if (p.owner === 'remote_ally') {
          // Visual-only teammate projectile (friendly fire OFF; damage confirmed via enemy_hit!)
          if (p.pos.y < groundHeightAt(p.pos.x, p.pos.z) + 0.1) {
            hit = true;
          }
        } else if (p.owner === 'player' || p.owner === 'ally') {
          for (const w of wildActors) {
            if (w.state === 'ko') continue;
            if (p.pos.distanceTo(w.pos) < 1.35 * Math.max(0.8, w.baseScale)) {
              _v1.copy(p.vel).setY(0).normalize();
              damageWild(w, p.damage, _v1, 5.5, p.owner === 'player' ? 'ranged' : 'ally');
              hit = true;
              break;
            }
          }
          if (!hit) {
            for (const fw of factionWarriors) {
              if (!fw.alive) continue;
              if (p.pos.distanceTo(fw.pos) < 1.35 * Math.max(0.85, fw.baseScale)) {
                _v1.copy(p.vel).setY(0).normalize();
                damageFactionWarrior(fw, p.damage, _v1, 5.5, p.owner === 'player' ? 'ranged' : 'ally');
                hit = true;
                break;
              }
            }
          }
          if (!hit) {
            for (const b of bossEntries) {
              if (b.state.state === 'dead') continue;
              const by = b.state.def.isAquatic
                ? Math.max(groundHeightAt(b.state.x, b.state.z) + 1.0, WATER_LEVEL - 0.5)
                : groundHeightAt(b.state.x, b.state.z);
              const bCenter = _v2.set(b.state.x, by + 1.8, b.state.z);
              if (p.pos.distanceTo(bCenter) < 1.35 * b.state.def.scale) {
                damageBoss(b, p.damage, p.owner === 'player' ? 'ranged' : 'ally');
                hit = true;
                break;
              }
            }
          }
          if (!hit && p.pos.y < groundHeightAt(p.pos.x, p.pos.z) + 5.2) {
            if (damageWallNearPoint(p.pos.x, p.pos.z, 1.35, Math.round(p.damage * 1.15))) {
              hit = true;
            }
          }
        } else {
          if (p.pos.distanceTo(playerPos) < (activeVehDef ? 2.0 : 1.25)) {
            applyPlayerOrVehicleDamage(p.damage, { trauma: 0.28 });
            hit = true;
          } else {
            // Enemy projectiles can also wound/kill recruited squad allies!
            for (let ai = allies.length - 1; ai >= 0; ai--) {
              const al = allies[ai];
              if (!al.recruited) continue;
              if (p.pos.distanceTo(al.pos) < 1.25) {
                damageAlly(al, Math.max(3, Math.round(p.damage * 0.85)));
                hit = true;
                break;
              }
            }
          }
        }

        if (hit || p.life <= 0 || p.pos.y <= groundHeightAt(p.pos.x, p.pos.z)) {
          if (!hit && p.pos.y <= groundHeightAt(p.pos.x, p.pos.z)) {
            spawnParticles(p.pos, 6, '#e2e8f0', 2.8, 0.7);
          }
          p.active = false;
          p.mesh.visible = false;
          p.trailMesh.visible = false;
        }
      }

      // 4. UPDATE ALLIED SQUAD (includes Command 6 «Лечиться» — bushes/camp regen, interrupted immediately on Command 1!)
      const recruitedList = allies.filter((a) => a.recruited);
      const eraDef = getEraDefinition(state.eraIndex);

      for (let idx = allies.length - 1; idx >= 0; idx--) {
        const ally = allies[idx];
        ally.attackCd = Math.max(0, ally.attackCd - dt);
        ally.attackAnim = Math.max(0, ally.attackAnim - dt * 2.5);
        ally.hitFlash = Math.max(0, ally.hitFlash - dt * 4.0);
        if (ally.healRegenTimer > 0) {
          ally.healRegenTimer = Math.max(0, ally.healRegenTimer - dt);
          if (ally.hp < ally.maxHp) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 8.5 * dt);
            if (Math.random() < dt * 2.4) {
              spawnParticles(ally.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 2, '#4ade80', 1.8, 0.55);
            }
          }
        }
        const mult = getSquadClassMultipliers(ally.role);

        let goalX = homeCampPos.x + ally.homeOffset.x;
        let goalZ = homeCampPos.z + ally.homeOffset.z;
        let chaseWild: WildActor | null = null;
        let chaseFactionW: FactionWarrior | null = null;
        let chaseBoss: BossEntry | null = null;

        if (ally.recruited) {
          const slotIndex = recruitedList.indexOf(ally);
          const formOffset = computeFormationOffset(
            state.squadFormation,
            slotIndex,
            recruitedList.length,
            playerYaw
          );

          if (state.squadCommand === 'follow') {
            goalX = playerPos.x + formOffset.dx;
            goalZ = playerPos.z + formOffset.dz;
          } else if (state.squadCommand === 'heal') {
            // Injured squad members go eat from a nearby ripe fruit bush or rest back at home camp!
            const needsHeal = ally.hp < ally.maxHp * 0.92;
            if (needsHeal) {
              let bestBush: (typeof worldProps.fruitNodes)[number] | null = null;
              let bestBushD = 45;
              for (const fn of worldProps.fruitNodes) {
                if (!fn.hasFruit) continue;
                const d = fn.position.distanceTo(ally.pos);
                if (d < bestBushD) {
                  bestBushD = d;
                  bestBush = fn;
                }
              }
              if (bestBush && ally.healRegenTimer <= 0.5) {
                goalX = bestBush.position.x;
                goalZ = bestBush.position.z;
                if (Math.hypot(ally.pos.x - goalX, ally.pos.z - goalZ) < 2.6) {
                  worldProps.markFruitCollected(bestBush);
                  ally.healRegenTimer = 8.5;
                  spawnParticles(ally.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 8, '#4ade80', 3.0, 0.7);
                  soundEngine.play('eat');
                  showToast(`${ally.name} поел плодов и восстанавливает здоровье`);
                }
              } else {
                goalX = homeCampPos.x + ally.homeOffset.x * 0.85;
                goalZ = homeCampPos.z + ally.homeOffset.z * 0.85;
                if (Math.hypot(ally.pos.x - homeCampPos.x, ally.pos.z - homeCampPos.z) < 10.5) {
                  ally.hp = Math.min(ally.maxHp, ally.hp + 6.5 * dt);
                  if (Math.random() < dt * 1.8) {
                    spawnParticles(ally.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 2, '#4ade80', 1.6, 0.5);
                  }
                }
              }
            } else {
              goalX = playerPos.x + formOffset.dx;
              goalZ = playerPos.z + formOffset.dz;
            }
          } else if (state.squadCommand === 'hold') {
            // Defend home settlement against raiders!
            const nearRaider = factionWarriors.find(
              (fw) =>
                fw.alive &&
                fw.isRaider &&
                !fw.isVassalHelper &&
                fw.raidTargetId === 'player' &&
                Math.hypot(fw.pos.x - homeCampPos.x, fw.pos.z - homeCampPos.z) < 34
            );
            if (nearRaider) {
              chaseFactionW = nearRaider;
              goalX = nearRaider.pos.x;
              goalZ = nearRaider.pos.z;
            } else {
              const holdOff = computeFormationOffset(state.squadFormation, slotIndex, recruitedList.length, 0);
              goalX = homeCampPos.x + holdOff.dx * 1.3;
              goalZ = homeCampPos.z + holdOff.dz * 1.3;
            }
          } else if (state.squadCommand === 'attack') {
            // If this ally carries the Siege Battering Ram, prioritize the nearest intact enemy Gate!
            let ramTargetGate: SolidWallCollider | null = null;
            if (ally.hasBatteringRam) {
              let bestGateD = 82;
              for (const cw of cachedWalls) {
                if (cw.destroyed || !cw.isGate || cw.ownerId === homeSettlementId || cw.ownerId === 'player') continue;
                const d = Math.hypot(cw.centerX - playerPos.x, cw.centerZ - playerPos.z);
                if (d < bestGateD) {
                  bestGateD = d;
                  ramTargetGate = cw;
                }
              }
            }

            if (ramTargetGate) {
              goalX = ramTargetGate.centerX;
              goalZ = ramTargetGate.centerZ;
              const dGate = Math.hypot(ally.pos.x - goalX, ally.pos.z - goalZ);
              if (dGate < Math.max(2.9, ramTargetGate.halfDepth + 1.85) && ally.attackCd <= 0) {
                ally.attackCd = 1.65;
                ally.attackAnim = 1.0;
                ally.yaw = Math.atan2(goalX - ally.pos.x, goalZ - ally.pos.z);
                const ramBase = 18 + state.eraIndex * 4 + ally.level * 2;
                damageWallNearPoint(ramTargetGate.centerX, ramTargetGate.centerZ, 3.2, ramBase, false, false, undefined, true);
              }
            } else {
              chaseBoss =
                bossEntries.find(
                  (b) =>
                    b.state.state !== 'dead' &&
                    b.state.provoked &&
                    Math.hypot(b.state.x - playerPos.x, b.state.z - playerPos.z) < 48
                ) ?? null;

              if (!chaseBoss) {
                chaseFactionW =
                  factionWarriors
                    .filter((fw) => {
                      if (!fw.alive || fw.isVassalHelper) return false;
                      const fac = state.factions.find((f) => f.id === fw.factionId);
                      return (
                        (fac?.relation === 'hostile' || (fw.isRaider && fw.raidTargetId === 'player')) &&
                        fw.pos.distanceTo(playerPos) < 55
                      );
                    })
                    .sort((a, b) => a.pos.distanceToSquared(ally.pos) - b.pos.distanceToSquared(ally.pos))[0] ?? null;
              }

              if (!chaseBoss && !chaseFactionW) {
                chaseWild =
                  wildActors.find((w) => w.id === state.lastTargetId && w.state !== 'ko') ??
                  wildActors
                    .filter((w) => w.state !== 'ko' && w.pos.distanceTo(playerPos) < 58)
                    .sort((a, b) => a.pos.distanceToSquared(playerPos) - b.pos.distanceToSquared(playerPos))[0] ??
                  null;
              }
              const targetPos = chaseBoss
                ? new THREE.Vector3(chaseBoss.state.x, groundHeightAt(chaseBoss.state.x, chaseBoss.state.z), chaseBoss.state.z)
                : chaseFactionW?.pos ?? chaseWild?.pos;
              if (targetPos) {
                goalX = targetPos.x;
                goalZ = targetPos.z;
              } else {
                goalX = playerPos.x + formOffset.dx;
                goalZ = playerPos.z + formOffset.dz;
              }
            }
          } else if (state.squadCommand === 'gather') {
            const focus = state.gatherFocus;
            type GatherCandidate =
              | { kind: 'wood' | 'ore'; dist: number; node: (typeof worldProps.resourceNodes)[number] }
              | { kind: 'stone'; dist: number; node: (typeof worldProps.stoneNodes)[number] }
              | { kind: 'fruit'; dist: number; node: (typeof worldProps.fruitNodes)[number] };
            let bestCand: GatherCandidate | null = null;
            const consider = (cand: GatherCandidate) => {
              if (!bestCand || cand.dist < bestCand.dist) bestCand = cand;
            };

            if (focus === 'all' || focus === 'wood') {
              for (const r of worldProps.resourceNodes) {
                if (r.collected) continue;
                if (focus === 'wood' && r.kind !== 'wood') continue;
                const d = r.position.distanceTo(playerPos);
                if (d < 85) consider({ kind: r.kind, dist: d, node: r });
              }
            }
            if (focus === 'all' || focus === 'stone') {
              for (const s of worldProps.stoneNodes) {
                if (s.collected) continue;
                const d = s.position.distanceTo(playerPos);
                if (d < 95) consider({ kind: 'stone', dist: focus === 'stone' ? d * 0.55 : d * 0.82, node: s });
              }
              if (focus === 'stone' && !bestCand) {
                for (const r of worldProps.resourceNodes) {
                  if (r.collected || r.kind !== 'ore') continue;
                  const d = r.position.distanceTo(playerPos);
                  if (d < 85) consider({ kind: 'ore', dist: d, node: r });
                }
              }
            }
            if (focus === 'all' || focus === 'food') {
              for (const n of worldProps.fruitNodes) {
                if (!n.hasFruit) continue;
                const d = n.position.distanceTo(playerPos);
                if (d < 90) consider({ kind: 'fruit', dist: d, node: n });
              }
            }

            if (bestCand) {
              const chosen = bestCand as GatherCandidate;
              goalX = chosen.node.position.x;
              goalZ = chosen.node.position.z;
              if (Math.hypot(ally.pos.x - goalX, ally.pos.z - goalZ) < 2.9) {
                if (chosen.kind === 'wood' || chosen.kind === 'ore') {
                  worldProps.markResourceCollected(chosen.node);
                  const amt = Math.max(1, Math.round(chosen.node.yieldAmount * mult.gatherMult));
                  if (chosen.kind === 'wood') {
                    state.campResources.wood += amt;
                    showToast(`${ally.name}: +${amt} 🪵 дерева`);
                  } else {
                    state.campResources.ore += amt;
                    state.campResources.stone += 2;
                    showToast(`${ally.name}: +${amt} ⛏ руды, +2 🪨 камня`);
                  }
                  state.dnaPoints += 5;
                  state.gatheredCount += 1;
                  grantAllyXp(ally, 12);
                } else if (chosen.kind === 'stone') {
                  worldProps.markStoneCollected(chosen.node);
                  const amt = Math.max(4, Math.round(4 * mult.gatherMult));
                  state.campResources.stone += amt;
                  const added = addWorldStoneAmmo(state.ammo, 2);
                  state.ammo = added.nextAmmo;
                  state.inventory.stones = state.ammo.stones;
                  state.dnaPoints += 4;
                  state.gatheredCount += 1;
                  grantAllyXp(ally, 10);
                  showToast(`${ally.name}: +${amt} 🪨 камня`);
                } else if (chosen.kind === 'fruit') {
                  worldProps.markFruitCollected(chosen.node);
                  state.inventory.fruits += 1;
                  state.dnaPoints += 5;
                  state.gatheredCount += 1;
                  grantAllyXp(ally, 10);
                  showToast(`${ally.name}: +1 🍎 плод`);
                }
              }
            } else {
              // Periodic focused foraging fallback when local nodes are temporarily depleted
              ally.gatherTimer -= dt;
              if (ally.gatherTimer <= 0) {
                ally.gatherTimer = 7.5;
                if (focus === 'food') {
                  state.inventory.fruits += 1;
                  showToast(`${ally.name} нашёл: +1 🍎 плод`);
                } else if (focus === 'stone') {
                  state.campResources.stone += 3;
                  showToast(`${ally.name} собрал: +3 🪨 камня`);
                } else if (focus === 'wood') {
                  state.campResources.wood += 2;
                  showToast(`${ally.name} нарубил: +2 🪵 дерева`);
                }
              }
            }
          }
        } else {
          goalX = homeCampPos.x + ally.homeOffset.x + Math.sin(elapsed * 0.4 + idx) * 1.4;
          goalZ = homeCampPos.z + ally.homeOffset.z + Math.cos(elapsed * 0.35 + idx) * 1.4;
        }

        // Smart home-camp West Gate waypoint routing so allies NEVER jam against their own circular wall!
        const homeWallR = getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius;
        const allyHomeDist = Math.hypot(ally.pos.x - homeCampPos.x, ally.pos.z - homeCampPos.z);
        const goalHomeDist = Math.hypot(goalX - homeCampPos.x, goalZ - homeCampPos.z);
        const gateWorldX = homeCampPos.x - homeWallR;
        const gateWorldZ = homeCampPos.z;
        const allyNearGateLane = Math.abs(ally.pos.z - gateWorldZ) < 2.6 && ally.pos.x < homeCampPos.x - 1.5;
        if (!allyNearGateLane && allyHomeDist < homeWallR - 0.5 && goalHomeDist > homeWallR + 0.8) {
          // Exiting camp -> route cleanly through open West Gate
          goalX = gateWorldX - 2.2;
          goalZ = gateWorldZ;
        } else if (!allyNearGateLane && allyHomeDist > homeWallR + 0.8 && goalHomeDist < homeWallR - 0.5) {
          // Entering camp -> route cleanly through open West Gate
          goalX = gateWorldX + 2.2;
          goalZ = gateWorldZ;
        }

        const dx = goalX - ally.pos.x;
        const dz = goalZ - ally.pos.z;
        const dist = Math.hypot(dx, dz);
        const combatTargetPos = chaseBoss
          ? new THREE.Vector3(chaseBoss.state.x, groundHeightAt(chaseBoss.state.x, chaseBoss.state.z), chaseBoss.state.z)
          : chaseFactionW?.pos ?? chaseWild?.pos ?? null;
        const stopDist = combatTargetPos
          ? mult.prefersRanged
            ? 12.5
            : chaseBoss
              ? 4.2
              : 2.2
          : 1.3;

        let allySpeed = 0;
        if (dist > stopDist) {
          const spd = ally.recruited ? m.derived.walkSpeed * (activeVehDef ? 1.35 : 0.94) * mult.speedMult : 1.9;
          const prevX = ally.pos.x;
          const prevZ = ally.pos.z;
          let moveDirX = dx / dist;
          let moveDirZ = dz / dist;

          // Gentle ally-to-ally separation so squadmates never clump into a stuck pile!
          for (let j = 0; j < allies.length; j++) {
            if (j === idx) continue;
            const other = allies[j];
            const sx = ally.pos.x - other.pos.x;
            const sz = ally.pos.z - other.pos.z;
            const sd = Math.hypot(sx, sz);
            if (sd > 0.01 && sd < 1.45) {
              const push = (1.45 - sd) * 0.9;
              moveDirX += (sx / sd) * push;
              moveDirZ += (sz / sd) * push;
            }
          }
          const dirLen = Math.hypot(moveDirX, moveDirZ) || 1;
          moveDirX /= dirLen;
          moveDirZ /= dirLen;

          ally.vel.x = moveDirX * spd;
          ally.vel.z = moveDirZ * spd;
          ally.pos.x += ally.vel.x * dt;
          ally.pos.z += ally.vel.z * dt;
          const aWall = resolveWallsCollision(ally.pos.x, ally.pos.z, 0.78, cachedWalls, canPlayerPassGate);
          if (aWall.collided) {
            const pushX = aWall.x - ally.pos.x;
            const pushZ = aWall.z - ally.pos.z;
            ally.pos.x = aWall.x;
            ally.pos.z = aWall.z;
            const hitW = aWall.hitWallId ? cachedWalls.find((cw) => cw.id === aWall.hitWallId) : null;
            const attackingEnemyWall =
              state.squadCommand === 'attack' && hitW && !hitW.isStructure && hitW.ownerId !== homeSettlementId;
            if (attackingEnemyWall && ally.attackCd <= 0 && hitW) {
              ally.attackCd = 1.65;
              ally.attackAnim = 1.0;
              const siegeBase = ally.hasBatteringRam ? 18 + state.eraIndex * 4 : 11;
              damageWallNearPoint(hitW.centerX, hitW.centerZ, 2.8, siegeBase, false, false, undefined, Boolean(ally.hasBatteringRam));
              if (hitW.hasSpikes && !ally.hasBatteringRam) {
                damageAlly(ally, 5 + (hitW.eraIndex ?? 0) * 2);
              }
            } else {
              // Smooth tangential wall/house slide so ally glides around obstacles instead of sticking!
              const pLen = Math.hypot(pushX, pushZ) || 1;
              const side = ally.slideDir ?? (idx % 2 === 0 ? 1 : -1);
              ally.slideDir = side;
              const tangX = (-pushZ / pLen) * side;
              const tangZ = (pushX / pLen) * side;
              ally.pos.x += tangX * spd * dt * 0.92;
              ally.pos.z += tangZ * spd * dt * 0.92;
              const slideWall = resolveWallsCollision(ally.pos.x, ally.pos.z, 0.78, cachedWalls, canPlayerPassGate);
              ally.pos.x = slideWall.x;
              ally.pos.z = slideWall.z;
            }
          }
          // Detect prolonged immobility while trying to move & flip slide direction to unstick cleanly
          const moved = Math.hypot(ally.pos.x - prevX, ally.pos.z - prevZ);
          if (moved < spd * dt * 0.18) {
            ally.stuckTimer = (ally.stuckTimer ?? 0) + dt;
            if (ally.stuckTimer > 0.85) {
              ally.stuckTimer = 0;
              ally.slideDir = -(ally.slideDir ?? 1);
            }
          } else {
            ally.stuckTimer = 0;
          }
          ally.yaw = Math.atan2(ally.pos.x - prevX || dx, ally.pos.z - prevZ || dz);
          allySpeed = spd;
          ally.walkPhase += spd * dt * 2.0;
        } else {
          ally.vel.set(0, 0, 0);
          if (combatTargetPos && ally.attackCd <= 0) {
            ally.yaw = Math.atan2(dx, dz);
            const lvlMult = 1 + (ally.level - 1) * 0.12;
            const paceScale = Math.max(0.75, m.derived.attackSpeedMult);
            if (mult.prefersRanged) {
              ally.attackCd = 2.0 / paceScale;
              ally.attackAnim = 0.8;
              const origin = ally.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
              const aim = computeAimLaunchVelocity(
                origin,
                combatTargetPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
                22,
                14,
                0.035
              );
              const dmg = Math.max(
                4,
                Math.round(m.derived.rangedBaseDamage * 0.56 * mult.rangedMult * eraDef.squadDamageMult * lvlMult)
              );
              fireProjectile(origin, new THREE.Vector3(aim.x, aim.y, aim.z), dmg, 'ally', state.eraIndex);
            } else {
              ally.attackCd = 1.55 / paceScale;
              ally.attackAnim = 1.0;
              const dmg = Math.max(
                4,
                Math.round(m.derived.meleeBaseDamage * 0.56 * mult.meleeMult * eraDef.squadDamageMult * lvlMult)
              );
              _v1.subVectors(combatTargetPos, ally.pos).setY(0).normalize();
              if (chaseBoss) {
                damageBoss(chaseBoss, dmg, 'ally', { sourceAlly: ally });
              } else if (chaseFactionW) {
                damageFactionWarrior(chaseFactionW, dmg, _v1, 4.0, 'ally', { sourceAlly: ally });
              } else if (chaseWild) {
                damageWild(chaseWild, dmg, _v1, 4.0, 'ally', { sourceAlly: ally });
              }
            }
          }
        }

        const allyGround = groundHeightAt(ally.pos.x, ally.pos.z);
        const allySwim = allyGround < WATER_LEVEL - 0.3;
        ally.pos.y = allySwim ? WATER_LEVEL - 0.3 : allyGround;
        ally.rig.root.position.copy(ally.pos);
        ally.rig.root.rotation.y = ally.yaw;
        if (ally.ramMesh) {
          // Visible forward battering ram thrust animation on gate impacts!
          const thrust = ally.attackAnim > 0 ? Math.sin(ally.attackAnim * Math.PI) * 0.55 : Math.sin(ally.walkPhase) * 0.06;
          ally.ramMesh.position.z = 0.48 + thrust;
        }
        ally.rig.update({
          moveSpeed: allySpeed,
          walkPhase: ally.walkPhase,
          isSwimming: allySwim,
          isGrounded: !allySwim,
          isGliding: false,
          attackProgress: ally.attackAnim > 0 ? 1 - ally.attackAnim : 0,
          hitFlash: ally.hitFlash,
          squashY: 1,
          time: elapsed + idx * 0.9,
          equippedRangedWeapon: ally.role === 'archer' ? eraDef.unlockedRangedWeaponId : undefined,
          isAimingRanged: ally.role === 'archer' && Boolean(combatTargetPos),
        });
      }

      // 5. LIVING AI FACTIONS (Bot-vs-Bot Wars, Fast Peaceful Growth, Automatic Tribute & Vassal Patrols!)
      const factionTick = tickFactionsAI(state.factions, dt, state.eraIndex, {
        playerControlledFactionId: homeSettlementId,
      });
      state.factions = factionTick.updated;
      for (const ev of factionTick.events) {
        const fac = state.factions.find((f) => f.id === ev.factionId);
        if (!fac) continue;
        if (ev.type === 'garrison_grew') {
          const curCount = factionWarriors.filter((w) => w.factionId === fac.id && !w.isRaider && !w.isVassalHelper).length;
          if (curCount < fac.garrisonSize) {
            const nextRole: SquadClass = curCount % 2 === 0 ? 'archer' : 'infantry';
            spawnFactionWarrior(fac, nextRole, curCount, fac.garrisonSize, false);
          }
        } else if (ev.type === 'era_upgraded') {
          rebuildFactionSettlement(fac);
          showToast(
            fac.eraSubStage === 1
              ? `Племя «${fac.name}» укрепило стены (Эп.${fac.eraIndex}★)!`
              : `Племя «${fac.name}» перешло в Эпоху ${fac.eraIndex}!`,
            3.4
          );
        } else if (ev.type === 'tribute_delivered') {
          const rew = ev.tributeReward ?? { dna: 20, wood: 4, stone: 4, ore: 3 };
          state.dnaPoints += rew.dna;
          state.campResources.wood += rew.wood;
          state.campResources.stone += rew.stone;
          state.campResources.ore += rew.ore;
          soundEngine.play('dna');
          showToast(`💰 Дань от «${fac.name}»: +${rew.dna} ДНК и ресурсы!`, 3.6);
        } else if (ev.type === 'vassal_patrol') {
          const existingHelpers = factionWarriors.filter((w) => w.factionId === fac.id && w.isVassalHelper && w.alive).length;
          if (existingHelpers < 2) {
            spawnFactionWarrior(fac, 'guardian', 0, 2, false, undefined, true);
            spawnFactionWarrior(fac, 'archer', 1, 2, false, undefined, true);
            showToast(`🛡️ Вассал «${fac.name}» прислал отряд на помощь!`, 3.8);
          }
        } else if (ev.type === 'raid_launched') {
          const targetId = ev.targetId ?? 'player';
          const existingTargetRaiders = factionWarriors.filter(
            (w) => w.isRaider && w.alive && w.raidTargetId === targetId
          ).length;
          if (existingTargetRaiders < 4) {
            const count = ev.raidersCount ?? 3;
            if (targetId === 'player') {
              activeRaidFactionName = fac.name;
            }
            for (let ri = 0; ri < count; ri++) {
              const rRole: SquadClass = ri === 0 ? 'guardian' : ri % 2 === 1 ? 'archer' : 'infantry';
              spawnFactionWarrior(fac, rRole, ri, count, true, targetId, false);
            }
            if (targetId === 'player') {
              soundEngine.play('horn');
              showToast(`⚔ Набег! Племя «${fac.name}» (${count} бойц.) идёт на ваш лагерь!`, 5.0);
            } else {
              const targetFac = state.factions.find((tf) => tf.id === targetId);
              showToast(`⚔ Война племён: «${fac.name}» напало на «${targetFac?.name ?? 'соседей'}»!`, 4.2);
            }
          }
        }
      }

      // UPDATE 4 NEIGHBORING FACTION WARRIORS + BOT-VS-BOT RAIDERS + VASSAL HELPERS
      let rearDanger = false;
      const playerForwardX = Math.sin(playerYaw);
      const playerForwardZ = Math.cos(playerYaw);
      const cullRange = vision.effectiveRangeMeters + 45;

      for (const fw of factionWarriors) {
        const fac = state.factions.find((f) => f.id === fw.factionId);
        if (!fac || (fac.relation === 'captured' && !fw.isVassalHelper)) continue;

        if (!fw.alive) {
          fw.respawnTimer -= dt;
          if (fw.respawnTimer <= 0 && !fw.isRaider && !fw.isVassalHelper) {
            fw.alive = true;
            fw.hp = fw.maxHp;
            fw.pos.copy(fw.homePos);
            fw.rig.root.visible = true;
          }
          continue;
        }

        const distPlayer = fw.pos.distanceTo(playerPos);
        if (distPlayer < 36) fac.discovered = true;

        // Keep active raiders & vassal helpers ticking even from afar so bot-vs-bot wars truly happen!
        if (!fw.isRaider && !fw.isVassalHelper && distPlayer > cullRange) {
          fw.rig.root.visible = false;
          continue;
        }
        fw.rig.root.visible = distPlayer <= cullRange + 25;

        fw.attackCd = Math.max(0, fw.attackCd - dt);
        fw.attackAnim = Math.max(0, fw.attackAnim - dt * 2.2);
        fw.hitFlash = Math.max(0, fw.hitFlash - dt * 4);

        if (fw.bleedTimer > 0) {
          fw.bleedTimer -= dt;
          fw.bleedTickCd -= dt;
          if (fw.bleedTickCd <= 0) {
            fw.bleedTickCd = 1.0;
            damageFactionWarrior(fw, 4, new THREE.Vector3(0, 0, 0), 0, 'ally');
          }
        }

        // Calm early-game AI pace that scales smoothly with faction Era!
        const eraPace = 0.78 + fac.eraIndex * 0.075;
        let speed = 0;

        // Smart West-Gate waypoint helper so NPCs smoothly enter/exit their own town walls to defend their castle!
        const routeOwnGate = (
          tx: number,
          tz: number,
          campX: number,
          campZ: number,
          wallR: number
        ): { x: number; z: number } => {
          const curDist = Math.hypot(fw.pos.x - campX, fw.pos.z - campZ);
          const goalDist = Math.hypot(tx - campX, tz - campZ);
          const gateX = campX - wallR;
          const gateZ = campZ;
          const inGateLane = Math.abs(fw.pos.z - gateZ) < 2.6 && fw.pos.x < campX - wallR * 0.25;
          if (!inGateLane && curDist < wallR - 0.5 && goalDist > wallR + 0.8) {
            // Exiting own settlement -> aim cleanly through West Gate
            return { x: gateX - 2.4, z: gateZ };
          }
          if (!inGateLane && curDist > wallR + 0.8 && goalDist < wallR - 0.5) {
            // Returning inside own castle to defend -> aim cleanly through West Gate
            return { x: gateX + 2.4, z: gateZ };
          }
          return { x: tx, z: tz };
        };

        const ownCampX = fw.isVassalHelper ? homeCampPos.x : fac.posX;
        const ownCampZ = fw.isVassalHelper ? homeCampPos.z : fac.posZ;
        const ownWallR = fw.isVassalHelper
          ? getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius
          : getSettlementRingSpec(fac.eraIndex, 0).wallRadius;

        // 1) Vassal Helper Warrior: defends player's home camp & fights hostile raiders/enemies
        if (fw.isVassalHelper) {
          const enemyThreat =
            factionWarriors
              .filter((other) => {
                if (!other.alive || other.isVassalHelper || other.factionId === fw.factionId) return false;
                const ofac = state.factions.find((f) => f.id === other.factionId);
                return (
                  (ofac?.relation === 'hostile' || (other.isRaider && other.raidTargetId === 'player')) &&
                  other.pos.distanceTo(fw.pos) < 42
                );
              })
              .sort((a, b) => a.pos.distanceToSquared(fw.pos) - b.pos.distanceToSquared(fw.pos))[0] ?? null;
          const targetPt = enemyThreat ? enemyThreat.pos : homeCampPos;
          const routed = routeOwnGate(targetPt.x, targetPt.z, ownCampX, ownCampZ, ownWallR);
          const dx = routed.x - fw.pos.x;
          const dz = routed.z - fw.pos.z;
          const distTarget = Math.hypot(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
          const distStep = Math.hypot(dx, dz);
          fw.yaw = Math.atan2(dx, dz);
          const stop = enemyThreat ? (fw.role === 'archer' ? 12 : 2.3) : 6.0;
          if (distTarget > stop) {
            speed = 3.0 * fw.speedMult * eraPace;
            fw.pos.x += (dx / Math.max(0.01, distStep)) * speed * dt;
            fw.pos.z += (dz / Math.max(0.01, distStep)) * speed * dt;
            fw.walkPhase += speed * dt * 1.9;
          } else if (enemyThreat && fw.attackCd <= 0) {
            fw.attackCd = fw.role === 'archer' ? 2.2 : 1.65;
            fw.attackAnim = 1.0;
            _v1.subVectors(enemyThreat.pos, fw.pos).setY(0).normalize();
            damageFactionWarrior(enemyThreat, 9 + fac.eraIndex * 3, _v1, 3.5, 'ally');
          }
        } else if (fw.isRaider && fw.raidTargetId && fw.raidTargetId !== 'player') {
          // 2) Bot-vs-Bot Raider attacking another AI tribe!
          const targetFac = state.factions.find((f) => f.id === fw.raidTargetId);
          const enemyBot =
            factionWarriors
              .filter(
                (other) =>
                  other.alive &&
                  other.factionId === fw.raidTargetId &&
                  other.pos.distanceTo(fw.pos) < 30
              )
              .sort((a, b) => a.pos.distanceToSquared(fw.pos) - b.pos.distanceToSquared(fw.pos))[0] ?? null;
          const tx = enemyBot ? enemyBot.pos.x : targetFac ? targetFac.posX : fw.homePos.x;
          const tz = enemyBot ? enemyBot.pos.z : targetFac ? targetFac.posZ : fw.homePos.z;
          const routed = routeOwnGate(tx, tz, ownCampX, ownCampZ, ownWallR);
          const dx = routed.x - fw.pos.x;
          const dz = routed.z - fw.pos.z;
          const distTarget = Math.hypot(tx - fw.pos.x, tz - fw.pos.z);
          const distStep = Math.hypot(dx, dz);
          fw.yaw = Math.atan2(dx, dz);
          const stop = fw.role === 'archer' ? 12.5 : 2.3;
          if (distTarget > stop) {
            speed = 2.85 * fw.speedMult * eraPace;
            fw.pos.x += (dx / Math.max(0.01, distStep)) * speed * dt;
            fw.pos.z += (dz / Math.max(0.01, distStep)) * speed * dt;
            fw.walkPhase += speed * dt * 1.9;
          } else if (enemyBot && fw.attackCd <= 0) {
            fw.attackCd = fw.role === 'archer' ? 2.4 : 1.85;
            fw.attackAnim = 1.0;
            enemyBot.hp -= 8 + fac.eraIndex * 2;
            enemyBot.hitFlash = 1.0;
            if (enemyBot.hp <= 0) {
              enemyBot.alive = false;
              enemyBot.respawnTimer = 28;
              enemyBot.rig.root.visible = false;
            }
          }
        } else {
          // 3) Check if another AI tribe's raider is attacking THIS garrison!
          const invadingBot =
            factionWarriors
              .filter(
                (other) =>
                  other.alive &&
                  other.isRaider &&
                  other.raidTargetId === fw.factionId &&
                  other.pos.distanceTo(fw.pos) < 28
              )
              .sort((a, b) => a.pos.distanceToSquared(fw.pos) - b.pos.distanceToSquared(fw.pos))[0] ?? null;

          const isHostileToPlayer =
            fac.relation === 'hostile' || (fw.isRaider && fw.raidTargetId === 'player');

          if (invadingBot) {
            const routed = routeOwnGate(invadingBot.pos.x, invadingBot.pos.z, ownCampX, ownCampZ, ownWallR);
            const dx = routed.x - fw.pos.x;
            const dz = routed.z - fw.pos.z;
            const distT = Math.hypot(invadingBot.pos.x - fw.pos.x, invadingBot.pos.z - fw.pos.z);
            const distStep = Math.hypot(dx, dz);
            fw.yaw = Math.atan2(dx, dz);
            const stop = fw.role === 'archer' ? 12.5 : 2.3;
            if (distT > stop) {
              speed = 2.85 * fw.speedMult * eraPace;
              fw.pos.x += (dx / Math.max(0.01, distStep)) * speed * dt;
              fw.pos.z += (dz / Math.max(0.01, distStep)) * speed * dt;
              fw.walkPhase += speed * dt * 1.9;
            } else if (fw.attackCd <= 0) {
              fw.attackCd = fw.role === 'archer' ? 2.4 : 1.8;
              fw.attackAnim = 1.0;
              invadingBot.hp -= 9 + fac.eraIndex * 2;
              invadingBot.hitFlash = 1.0;
              if (invadingBot.hp <= 0) {
                invadingBot.alive = false;
                invadingBot.rig.root.visible = false;
              }
            }
          } else if (isHostileToPlayer && (distPlayer < 25 || fw.isRaider)) {
            if (vision.hasRearDangerSense && distPlayer < 15) {
              const toEnemyX = (fw.pos.x - playerPos.x) / Math.max(0.1, distPlayer);
              const toEnemyZ = (fw.pos.z - playerPos.z) / Math.max(0.1, distPlayer);
              if (toEnemyX * playerForwardX + toEnemyZ * playerForwardZ < -0.2) rearDanger = true;
            }

            // Pick closest target between player & nearby recruited squad ally
            const nearAlly =
              allies
                .filter((a) => a.recruited && a.pos.distanceTo(fw.pos) < Math.min(distPlayer, 18))
                .sort((a, b) => a.pos.distanceToSquared(fw.pos) - b.pos.distanceToSquared(fw.pos))[0] ?? null;
            const targetPt = nearAlly ? nearAlly.pos : distPlayer < 24 ? playerPos : homeCampPos;
            const routed = routeOwnGate(targetPt.x, targetPt.z, ownCampX, ownCampZ, ownWallR);
            const dx = routed.x - fw.pos.x;
            const dz = routed.z - fw.pos.z;
            const distTarget = Math.hypot(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
            const distStep = Math.hypot(dx, dz);
            fw.yaw = Math.atan2(dx, dz);
            const stop = fw.role === 'archer' ? 13.5 : 2.3 * Math.max(1, fw.baseScale * 0.85);
            if (distTarget > stop) {
              speed = 2.75 * fw.speedMult * eraPace;
              fw.pos.x += (dx / Math.max(0.01, distStep)) * speed * dt;
              fw.pos.z += (dz / Math.max(0.01, distStep)) * speed * dt;
              fw.walkPhase += speed * dt * 1.9;
            } else if (fw.attackCd <= 0 && (nearAlly || distPlayer <= stop + 2.5)) {
              fw.attackCd = (fw.role === 'archer' ? 2.65 : 1.95) / Math.max(0.85, eraPace);
              fw.attackAnim = 1.0;
              if (fw.role === 'archer') {
                const origin = fw.pos.clone().add(new THREE.Vector3(0, 1.2 * fw.baseScale, 0));
                const aim = computeAimLaunchVelocity(
                  origin,
                  targetPt.clone().add(new THREE.Vector3(0, 0.9, 0)),
                  20,
                  14,
                  0.06
                );
                fireProjectile(origin, new THREE.Vector3(aim.x, aim.y, aim.z), 11 + fac.eraIndex * 3, 'enemy', fac.eraIndex);
              } else if (nearAlly) {
                damageAlly(nearAlly, Math.max(6, Math.round((11 + fac.eraIndex * 3) * fw.baseScale)));
              } else {
                applyPlayerOrVehicleDamage((11 + fac.eraIndex * 3) * fw.baseScale, { trauma: 0.28 });
              }
            }
          } else {
            const patX = fw.homePos.x + Math.sin(elapsed * 0.35 + fw.walkPhase) * 2.6;
            const patZ = fw.homePos.z + Math.cos(elapsed * 0.3 + fw.walkPhase) * 2.6;
            const routed = routeOwnGate(patX, patZ, ownCampX, ownCampZ, ownWallR);
            const dx = routed.x - fw.pos.x;
            const dz = routed.z - fw.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.35) {
              speed = 1.35 * fw.speedMult;
              fw.pos.x += (dx / d) * speed * dt;
              fw.pos.z += (dz / d) * speed * dt;
              fw.yaw = Math.atan2(dx, dz);
              fw.walkPhase += speed * dt * 1.9;
            }
          }
        }

        fw.pos.addScaledVector(fw.vel, dt);
        fw.vel.multiplyScalar(Math.exp(-8 * dt));
        const fwWall = resolveWallsCollision(
          fw.pos.x,
          fw.pos.z,
          0.8 * fw.baseScale,
          cachedWalls,
          (ownerId) =>
            ownerId === fw.factionId ||
            (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player'))
        );
        if (fwWall.collided) {
          const pushX = fwWall.x - fw.pos.x;
          const pushZ = fwWall.z - fw.pos.z;
          fw.pos.x = fwWall.x;
          fw.pos.z = fwWall.z;
          // Raiders siege their target settlement's walls (player OR another AI tribe!)
          const hitW = fwWall.hitWallId ? cachedWalls.find((cw) => cw.id === fwWall.hitWallId) : null;
          const targetOwner = fw.raidTargetId === 'player' ? homeSettlementId : fw.raidTargetId;
          if (fw.isRaider && fw.attackCd <= 0 && hitW && !hitW.isStructure && hitW.ownerId === targetOwner) {
            fw.attackCd = 2.1;
            fw.attackAnim = 1.0;
            damageWallNearPoint(hitW.centerX, hitW.centerZ, 2.5, 10, true, false, fw.factionId);
            // Spiked fortified walls deal thorny recoil damage back to melee raiders!
            if (hitW.hasSpikes) {
              const spikeDmg = 8 + (hitW.eraIndex ?? 0) * 3;
              fw.hp = Math.max(0, fw.hp - spikeDmg);
              fw.hitFlash = 0.25;
              spawnParticles(fw.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 6, '#e2e8f0', 3.4, 0.7);
              if (fw.hp <= 0) {
                fw.alive = false;
                fw.rig.root.visible = false;
                fw.respawnTimer = 45;
              }
            }
          } else if (speed > 0.1) {
            // Smooth tangential wall/house slide so garrison & patrol warriors never wedge in structures
            const pLen = Math.hypot(pushX, pushZ) || 1;
            const tangX = -pushZ / pLen;
            const tangZ = pushX / pLen;
            fw.pos.x += tangX * speed * dt * 0.85;
            fw.pos.z += tangZ * speed * dt * 0.85;
            const slideFw = resolveWallsCollision(
              fw.pos.x,
              fw.pos.z,
              0.8 * fw.baseScale,
              cachedWalls,
              (ownerId) =>
                ownerId === fw.factionId ||
                (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player'))
            );
            fw.pos.x = slideFw.x;
            fw.pos.z = slideFw.z;
          }
        }
        fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z);
        fw.rig.root.position.copy(fw.pos);
        fw.rig.root.rotation.y = fw.yaw;
        fw.rig.update({
          moveSpeed: speed,
          walkPhase: fw.walkPhase,
          isSwimming: false,
          isGrounded: true,
          isGliding: false,
          attackProgress: fw.attackAnim > 0 ? 1 - fw.attackAnim : 0,
          hitFlash: fw.hitFlash,
          squashY: 1,
          time: elapsed,
          equippedRangedWeapon: fw.rangedWeaponId,
          isAimingRanged: fw.role === 'archer' && speed < 0.2 && distPlayer < 26,
        });
      }

      // Sync faction isRaiding flag when all raiders from that faction are dead (including bot-vs-bot deaths!)
      for (const f of state.factions) {
        if (f.isRaiding && !factionWarriors.some((w) => w.alive && w.isRaider && w.factionId === f.id)) {
          f.isRaiding = false;
        }
      }

      // 5A. SOLID ACTOR-TO-ACTOR HITBOX SEPARATION (Allies, Faction Warriors & Player NEVER stack into one spot!)
      const sepEntries: SeparableActor2D[] = [
        { x: playerPos.x, z: playerPos.z, radius: activeVehDef ? 1.15 : 0.72, immovable: true },
      ];
      const sepRefs: ({ kind: 'ally'; idx: number } | { kind: 'fw'; idx: number })[] = [];
      for (let ai = 0; ai < allies.length; ai++) {
        const al = allies[ai];
        const allyScale = Math.max(0.85, al.rig.root.scale.x || 1);
        sepEntries.push({ x: al.pos.x, z: al.pos.z, radius: 0.78 * allyScale });
        sepRefs.push({ kind: 'ally', idx: ai });
      }
      for (let fi = 0; fi < factionWarriors.length; fi++) {
        const fw = factionWarriors[fi];
        if (!fw.alive) continue;
        sepEntries.push({ x: fw.pos.x, z: fw.pos.z, radius: 0.8 * Math.max(0.85, fw.baseScale) });
        sepRefs.push({ kind: 'fw', idx: fi });
      }
      if (separateActors2D(sepEntries, 2) > 0) {
        for (let si = 0; si < sepRefs.length; si++) {
          const entry = sepEntries[si + 1];
          const ref = sepRefs[si];
          if (ref.kind === 'ally') {
            const al = allies[ref.idx];
            if (Math.hypot(entry.x - al.pos.x, entry.z - al.pos.z) > 0.005) {
              const allyScale = Math.max(0.85, al.rig.root.scale.x || 1);
              const clamped = resolveWallsCollision(
                entry.x,
                entry.z,
                0.78 * allyScale,
                cachedWalls,
                (ownerId) => {
                  if (ownerId === homeSettlementId || ownerId === 'player') return true;
                  const f = state.factions.find((x) => x.id === ownerId);
                  return Boolean(f && (f.relation === 'allied' || f.relation === 'captured'));
                }
              );
              al.pos.x = clamped.x;
              al.pos.z = clamped.z;
              al.pos.y = groundHeightAt(al.pos.x, al.pos.z);
              al.rig.root.position.copy(al.pos);
            }
          } else {
            const fw = factionWarriors[ref.idx];
            if (Math.hypot(entry.x - fw.pos.x, entry.z - fw.pos.z) > 0.005) {
              const clamped = resolveWallsCollision(
                entry.x,
                entry.z,
                0.8 * fw.baseScale,
                cachedWalls,
                (ownerId) =>
                  ownerId === fw.factionId ||
                  (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player'))
              );
              fw.pos.x = clamped.x;
              fw.pos.z = clamped.z;
              fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z);
              fw.rig.root.position.copy(fw.pos);
            }
          }
        }
      }

      // 5B. UPDATE 3 COLOSSAL SLOW WORLD BOSSES (Passive until provoked, Dodgeable Telegraph Skills!)
      for (const b of bossEntries) {
        const res = stepBossAI(
          b.state,
          dt,
          playerPos.x,
          playerPos.z,
          gameStateRef.current === 'playing' && state.needs.hp > 0
        );

        if (res.telegraphStarted === 'boulder') {
          soundEngine.play('horn');
          showToast(`⚠ ${b.state.def.name}: валун! Выбегите из красного круга!`, 2.2);
        } else if (res.telegraphStarted === 'charge') {
          soundEngine.play('horn');
          showToast(`⚠ ${b.state.def.name}: таран! Шагните в сторону из полосы!`, 2.2);
        } else if (res.staggeredStarted) {
          showToast(`★ ${b.state.def.name} оглушён! Наносите повышенный урон!`, 2.4);
        }

        // Keep aquatic bosses strictly inside the western sea!
        if (b.state.def.isAquatic && groundHeightAt(b.state.x, b.state.z) > -1.0) {
          b.state.x = Math.min(b.state.x - 0.75, -52);
        }

        if (res.boulderImpact) {
          const imp = res.boulderImpact;
          const impY = b.state.def.isAquatic
            ? Math.max(groundHeightAt(imp.x, imp.z), WATER_LEVEL) + 0.45
            : groundHeightAt(imp.x, imp.z) + 0.5;
          const impPos = new THREE.Vector3(imp.x, impY, imp.z);
          spawnParticles(impPos, 28, b.state.def.isAquatic ? '#38bdf8' : '#f97316', 7.2, 1.55);
          soundEngine.play('hit');
          state.trauma = Math.min(1, state.trauma + 0.48);

          const distP = Math.hypot(playerPos.x - imp.x, playerPos.z - imp.z);
          if (distP <= imp.radius) {
            applyPlayerOrVehicleDamage(imp.damage, { prefix: 'ВАЛУН ', trauma: 0.48, color: '#ef4444' });
          } else if (distP <= imp.radius + 10) {
            showToast('✓ Уклонение от валуна!', 1.8);
          }
        }

        if (res.chargeHitCheck && !b.state.chargeHitDone) {
          const distP = Math.hypot(playerPos.x - res.chargeHitCheck.x, playerPos.z - res.chargeHitCheck.z);
          if (distP <= res.chargeHitCheck.radius + 0.6) {
            b.state.chargeHitDone = true;
            applyPlayerOrVehicleDamage(res.chargeHitCheck.damage, { prefix: 'ТАРАН ', trauma: 0.6, color: '#ef4444' });
            playerVel.x += b.state.chargeDirX * 9.5;
            playerVel.z += b.state.chargeDirZ * 9.5;
          }
        }

        if (res.meleeStrike) {
          const distP = Math.hypot(playerPos.x - res.meleeStrike.x, playerPos.z - res.meleeStrike.z);
          if (distP <= res.meleeStrike.range) {
            applyPlayerOrVehicleDamage(res.meleeStrike.damage, { trauma: 0.4 });
          }
        }

        b.rig.update(b.state, elapsed, dt);
      }

      // 6. UPDATE 20 DIVERSE WILD FAUNA (Size-Dependent Speed, Vision Culling, Solid Walls)
      for (const w of wildActors) {
        w.hitFlash = Math.max(0, w.hitFlash - dt * 4.5);
        w.bodyMat.emissive.setRGB(w.hitFlash * 0.9, w.hitFlash * 0.4, w.hitFlash * 0.3);

        if (w.state === 'ko') {
          if (w.koTimer > 0) {
            w.koTimer -= dt;
            w.root.scale.setScalar(Math.max(0.01, (w.koTimer / 0.45) * w.baseScale));
            w.root.rotation.z = (1 - w.koTimer / 0.45) * 1.4;
          } else {
            w.root.visible = false;
            w.respawnTimer -= dt;
            if (w.respawnTimer <= 0) {
              w.hp = w.maxHp;
              w.state = 'wander';
              w.pos.copy(w.homePos);
              w.root.scale.setScalar(w.baseScale);
              w.root.rotation.z = 0;
              w.root.visible = true;
            }
          }
          continue;
        }

        const distPlayer = w.pos.distanceTo(playerPos);
        if (distPlayer > cullRange) {
          w.root.visible = false;
          continue;
        }
        w.root.visible = true;

        if (w.bleedTimer > 0) {
          w.bleedTimer -= dt;
          w.bleedTickCd -= dt;
          if (w.bleedTickCd <= 0) {
            w.bleedTickCd = 1.0;
            spawnFloatingDamage(w.pos, 'КРОВЬ -5', '#f43f5e');
            damageWild(w, 5, new THREE.Vector3(0, 0, 0), 0, 'ally');
            if (w.hp <= 0) continue;
          }
        }

        const isPredator =
          w.archetype === 'predator' ||
          w.archetype === 'colossus_predator' ||
          w.archetype === 'reef_shark' ||
          w.archetype === 'abyssal_eel' ||
          w.archetype === 'sea_ray';
        const playerInWater = playerPos.y <= WATER_LEVEL + 0.9 || groundHeightAt(playerPos.x, playerPos.z) < 0.25;
        if (
          isPredator &&
          (!w.isAquatic || playerInWater) &&
          distPlayer < 14 + w.baseScale * 3 &&
          w.state === 'wander'
        ) {
          w.state = 'chase';
          w.timer = 7.0;
        }

        if (
          vision.hasRearDangerSense &&
          (w.state === 'chase' || w.state === 'windup' || w.state === 'lunge') &&
          distPlayer < 15
        ) {
          const toWX = (w.pos.x - playerPos.x) / Math.max(0.1, distPlayer);
          const toWZ = (w.pos.z - playerPos.z) / Math.max(0.1, distPlayer);
          if (toWX * playerForwardX + toWZ * playerForwardZ < -0.2) rearDanger = true;
        }

        w.timer -= dt;
        let moveSpd = 0;
        const hitRange = 2.1 + w.baseScale * 0.95;

        if (w.state === 'wander') {
          if (w.timer <= 0) {
            w.timer = 3.0 + Math.random() * 4.0;
            w.yaw += (Math.random() - 0.5) * 2.0;
          }
          if (w.pos.distanceTo(w.homePos) > 22) {
            w.yaw = Math.atan2(w.homePos.x - w.pos.x, w.homePos.z - w.pos.z);
          }
          moveSpd = (w.archetype === 'scuttler' ? 1.15 : 1.5) * w.speedMult;
          w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
          w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
        } else if (w.state === 'flee') {
          w.yaw = Math.atan2(w.pos.x - playerPos.x, w.pos.z - playerPos.z);
          moveSpd = 3.15 * w.speedMult;
          w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
          w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
          if (w.timer <= 0 || distPlayer > 24) {
            w.state = 'wander';
            w.timer = 2.4;
          }
        } else if (w.state === 'chase') {
          w.yaw = Math.atan2(playerPos.x - w.pos.x, playerPos.z - w.pos.z);
          if (distPlayer < hitRange) {
            w.state = 'windup';
            w.timer = 0.85 + (w.baseScale > 1.5 ? 0.25 : 0);
          } else if (distPlayer > 30 || w.timer <= 0) {
            w.state = 'wander';
            w.timer = 2.8;
          } else {
            moveSpd = (isPredator ? 2.75 : 2.3) * w.speedMult;
            w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
            w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
          }
        } else if (w.state === 'windup') {
          w.yaw = Math.atan2(playerPos.x - w.pos.x, playerPos.z - w.pos.z);
          w.root.scale.set(w.baseScale * 1.12, w.baseScale * 0.86, w.baseScale * 1.12);
          if (w.timer <= 0) {
            w.root.scale.setScalar(w.baseScale);
            w.state = 'lunge';
            w.timer = 0.65;
            if (distPlayer < hitRange + 0.8) {
              applyPlayerOrVehicleDamage(w.attackDmg, { trauma: w.baseScale > 1.5 ? 0.42 : 0.26 });
              spawnParticles(playerPos, 10, '#fb7185', 4.5, 1.0);
            } else {
              // Predators can also bite a nearby recruited ally!
              const closeAlly = allies.find((al) => al.recruited && al.pos.distanceTo(w.pos) < hitRange + 0.9);
              if (closeAlly) {
                damageAlly(closeAlly, Math.max(4, Math.round(w.attackDmg * 0.85)));
              }
            }
          }
        } else if (w.state === 'lunge') {
          if (w.timer <= 0) {
            w.state = 'chase';
            w.timer = 4.5;
          }
        }

        w.pos.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(Math.exp(-8 * dt));
        const wWall = resolveWallsCollision(w.pos.x, w.pos.z, 0.85 * w.baseScale, cachedWalls, () => false);
        if (wWall.collided) {
          const pushX = wWall.x - w.pos.x;
          const pushZ = wWall.z - w.pos.z;
          w.pos.x = wWall.x;
          w.pos.z = wWall.z;
          const pLen = Math.hypot(pushX, pushZ) || 1;
          w.pos.x += (-pushZ / pLen) * Math.max(1.2, moveSpd) * dt * 0.8;
          w.pos.z += (pushX / pLen) * Math.max(1.2, moveSpd) * dt * 0.8;
          const wWall2 = resolveWallsCollision(w.pos.x, w.pos.z, 0.85 * w.baseScale, cachedWalls, () => false);
          w.pos.x = wWall2.x;
          w.pos.z = wWall2.z;
          w.yaw += Math.PI * 0.45;
        }
        const wgY = groundHeightAt(w.pos.x, w.pos.z);
        if (w.isAquatic) {
          if (wgY > -0.75) {
            w.yaw += Math.PI * 0.72;
            w.pos.x -= 0.65;
          }
          const seabed = groundHeightAt(w.pos.x, w.pos.z);
          const bob = Math.sin(elapsed * 2.4 + w.walkPhase) * 0.24;
          w.pos.y = Math.max(seabed + 0.75, Math.min(WATER_LEVEL - 0.5, w.swimDepth + bob));
        } else {
          if (wgY < 0.15) {
            w.yaw += Math.PI * 0.7;
            w.pos.x += 0.4;
          }
          w.pos.y = Math.max(0.15, groundHeightAt(w.pos.x, w.pos.z));
        }
        w.root.position.copy(w.pos);
        w.root.rotation.y = w.yaw;
        if (moveSpd > 0.15 || w.isAquatic) {
          w.walkPhase += Math.max(1.2, moveSpd) * dt * (2.5 / Math.sqrt(w.baseScale));
          for (let li = 0; li < w.limbs.length; li++) {
            if (w.isAquatic) {
              if (w.archetype === 'sea_ray') {
                w.limbs[li].rotation.z = Math.sin(w.walkPhase + li * 1.4) * 0.34;
              } else {
                w.limbs[li].rotation.y = Math.sin(w.walkPhase + li * 1.2) * 0.42;
              }
            } else {
              w.limbs[li].rotation.x = Math.sin(w.walkPhase + li * 1.6) * 0.42;
            }
          }
        }
      }

      // 7. UPDATE WATER, INSTANCED FISH (VISION-CULLED), RENEWABLE FLORA & PARTICLES
      water.update(elapsed, sunFactor);
      worldProps.updateFish(dt, elapsed, playerPos, vision.effectiveRangeMeters);
      worldProps.updateFlora(dt);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          _pDummy.position.set(0, -80, 0);
          _pDummy.scale.setScalar(0.001);
          _pDummy.updateMatrix();
          particleInst.setMatrixAt(i, _pDummy.matrix);
          continue;
        }
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const lifeFrac = p.life / p.maxLife;
        _pDummy.position.set(p.x, p.y, p.z);
        _pDummy.scale.setScalar(p.scale * lifeFrac);
        _pDummy.updateMatrix();
        particleInst.setMatrixAt(i, _pDummy.matrix);
        particleInst.setColorAt(i, p.color);
      }
      particleInst.instanceMatrix.needsUpdate = true;
      if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;

      for (let i = floatingDmgs.length - 1; i >= 0; i--) {
        floatingDmgs[i].life -= dt;
        floatingDmgs[i].worldPos.y += dt * 1.4;
        if (floatingDmgs[i].life <= 0) floatingDmgs.splice(i, 1);
      }

      // 8. THIRD-PERSON / VEHICLE / RECON CAMERA FOLLOW
      const reconBoost = state.reconCamActive && state.activeVehicleId === 'hover_glider';
      const baseDist = reconBoost ? 24 : activeVehDef ? Math.max(9.5, camDist + 2.2) : camDist;
      const activeCamDist = isAimingRanged ? Math.max(4.6, baseDist - 2.2) : baseDist;
      const effPitch = reconBoost ? Math.max(0.62, camPitch + 0.38) : camPitch;
      const horizDist = Math.cos(effPitch) * activeCamDist;
      const vertDist = Math.sin(effPitch) * activeCamDist + (reconBoost ? 10.5 : isAimingRanged ? 2.2 : 2.0);
      const desiredCamX = playerPos.x + Math.sin(camYaw) * horizDist;
      const desiredCamZ = playerPos.z + Math.cos(camYaw) * horizDist;
      const desiredCamY = Math.max(
        groundHeightAt(desiredCamX, desiredCamZ) + 1.0,
        playerPos.y + vertDist
      );
      _camGoal.set(desiredCamX, desiredCamY, desiredCamZ);
      camera.position.lerp(_camGoal, 1 - Math.exp(-10 * dt));

      const shake = state.trauma * state.trauma * 0.24;
      _lookTarget.set(
        playerPos.x + (shake > 0 ? Math.sin(elapsed * 55) * shake : 0),
        playerPos.y + (reconBoost ? 2.0 : 1.35) + (shake > 0 ? Math.cos(elapsed * 47) * shake : 0),
        playerPos.z
      );
      camera.lookAt(_lookTarget);

      renderer.render(scene, camera);

      // 9. THROTTLED HUD + LOOK-AT TARGET INSPECTION + COMPACT COMPASS + MAP ENTITIES (~12 Hz)
      hudSyncTimer += dt;
      if (hudSyncTimer >= (isSoftwareGl ? 0.04 : 0.085)) {
        hudSyncTimer = 0;

        const wPx = container.clientWidth || window.innerWidth;
        const hPx = container.clientHeight || window.innerHeight;

        const projectToScreen = (worldPt: THREE.Vector3): { x: number; y: number } | null => {
          _proj.copy(worldPt).project(camera);
          if (_proj.z < -1 || _proj.z > 1) return null;
          const sx = (_proj.x * 0.5 + 0.5) * wPx;
          const sy = (-_proj.y * 0.5 + 0.5) * hPx;
          if (sx < -40 || sx > wPx + 40 || sy < -40 || sy > hPx + 40) return null;
          return { x: sx, y: sy };
        };

        // HOVER / LOOK-AT-ONLY TARGET INSPECTOR (ZERO permanent labels over resources or enemies!)
        camera.getWorldDirection(_camDir).normalize();
        const camPos = camera.position;
        let bestLooked: LookedTargetInfo | null = null;
        let bestScore = Infinity;

        const considerLook = (
          wx: number,
          wy: number,
          wz: number,
          maxDist: number,
          maxAngle: number,
          info: LookedTargetInfo
        ) => {
          const distP = Math.hypot(wx - playerPos.x, wz - playerPos.z);
          if (distP > maxDist) return;
          _v2.set(wx - camPos.x, wy - camPos.y, wz - camPos.z);
          const len = _v2.length();
          if (len < 0.8) return;
          _v2.divideScalar(len);
          const angle = Math.acos(Math.max(-1, Math.min(1, _camDir.dot(_v2))));
          if (angle <= maxAngle) {
            const score = angle * 45 + distP * 0.12;
            if (score < bestScore) {
              bestScore = score;
              bestLooked = info;
            }
          }
        };

        // Inspect Wild Fauna under reticle
        for (const w of wildActors) {
          if (w.state === 'ko' || !w.root.visible) continue;
          const isPred =
            w.archetype === 'predator' ||
            w.archetype === 'colossus_predator' ||
            w.isAquatic;
          considerLook(
            w.pos.x,
            w.pos.y + 1.0 * w.baseScale,
            w.pos.z,
            vision.nameplateRange + 10,
            0.16,
            {
              title: w.name,
              subtitle: `${w.sizeTag} · ${Math.round(w.hp)}/${w.maxHp} HP${w.pearlReward > 0 ? ` · 🦪+${w.pearlReward}` : ''}`,
              hpPct: Math.round((w.hp / w.maxHp) * 100),
              color: w.isAquatic ? '#67e8f9' : isPred ? '#fca5a5' : '#fde68a',
            }
          );
        }

        // Inspect Faction Warriors under reticle
        for (const fw of factionWarriors) {
          if (!fw.alive || !fw.rig.root.visible) continue;
          const fac = state.factions.find((f) => f.id === fw.factionId);
          considerLook(
            fw.pos.x,
            fw.pos.y + 1.15 * fw.baseScale,
            fw.pos.z,
            vision.nameplateRange + 12,
            0.16,
            {
              title: fw.name,
              subtitle: fac?.relation === 'hostile' ? 'Враг' : fac?.relation === 'allied' ? 'Союзник' : 'Нейтральный',
              hpPct: Math.round((fw.hp / fw.maxHp) * 100),
              color: fac?.relation === 'hostile' ? '#fb7185' : '#fcd34d',
            }
          );
        }

        // Inspect Squad Allies under reticle
        for (const a of allies) {
          if (!a.recruited) continue;
          considerLook(a.pos.x, a.pos.y + 1.1, a.pos.z, 26, 0.15, {
            title: `${a.name} · ур.${a.level}`,
            subtitle: `${SQUAD_CLASS_LABELS[a.role]} · ${getSquadRankTitle(a.level)}`,
            hpPct: Math.round((a.hp / a.maxHp) * 100),
            color: '#86efac',
          });
        }

        // Inspect Colossal Bosses (Land + Aquatic) under reticle
        for (const b of bossEntries) {
          if (b.state.state === 'dead') continue;
          const by = b.state.def.isAquatic
            ? Math.max(groundHeightAt(b.state.x, b.state.z) + 1.0, WATER_LEVEL - 0.5)
            : groundHeightAt(b.state.x, b.state.z);
          considerLook(b.state.x, by + 2.6, b.state.z, vision.nameplateRange + 36, 0.2, {
            title: `☠ ${b.state.def.name}`,
            subtitle: b.state.provoked
              ? `${b.state.def.title} · ${Math.round(b.state.hp)}/${b.state.maxHp} HP`
              : `${b.state.def.title} · Пассивен (не атакует первым)`,
            hpPct: Math.round((b.state.hp / b.state.maxHp) * 100),
            color: b.state.def.isAquatic ? '#22d3ee' : '#fbbf24',
          });
        }

        // Inspect Online Co-op Teammates under reticle
        for (const rp of remotePlayers.values()) {
          considerLook(rp.curPos.x, rp.curPos.y + 1.3, rp.curPos.z, 65, 0.18, {
            title: `★ ${rp.state.name}`,
            subtitle: `${getSettlementSlot(rp.state.settlementId).name} · Эп.${rp.state.eraIndex}`,
            hpPct: Math.round((rp.state.hp / Math.max(1, rp.state.maxHp)) * 100),
            color: '#38bdf8',
          });
        }

        // Inspect Destructible Walls / Gates / Main Halls under reticle (within 18m)
        for (const wall of cachedWalls) {
          if (wall.destroyed || wall.isOpen || wall.ownerId === 'player') continue;
          considerLook(
            wall.centerX,
            groundHeightAt(wall.centerX, wall.centerZ) + (wall.isMainHall ? 2.4 : 1.6),
            wall.centerZ,
            20,
            0.22,
            {
              title: wall.isMainHall
                ? 'Главное здание'
                : wall.isGate
                  ? 'Ворота города'
                  : wall.jumpable
                    ? 'Низкий частокол (можно перепрыгнуть)'
                    : 'Крепостная стена',
              subtitle: `${Math.round(wall.hp)}/${wall.maxHp} прочн.`,
              hpPct: Math.round((wall.hp / wall.maxHp) * 100),
              interactKey: 'ЛКМ',
              color: wall.isMainHall ? '#fbbf24' : '#fdba74',
            }
          );
        }

        // Inspect Nearby Resources, Fruits, Stones, Fish ONLY when looking at or standing right next to them!
        for (const r of worldProps.resourceNodes) {
          if (r.collected) continue;
          considerLook(r.position.x, r.position.y + 0.65, r.position.z, 12, 0.24, {
            title: r.kind === 'wood' ? 'Древесина' : 'Горная руда',
            subtitle: r.kind === 'wood' ? 'Ресурс леса' : 'Ресурс гор',
            interactKey: 'E',
            color: r.kind === 'wood' ? '#fcd34d' : '#fdba74',
          });
        }
        for (const n of worldProps.fruitNodes) {
          if (!n.hasFruit) continue;
          considerLook(n.position.x, n.position.y + 0.8, n.position.z, 11, 0.24, {
            title: 'Фруктовый куст',
            subtitle: 'Еда и ДНК',
            interactKey: 'E',
            color: '#f472b6',
          });
        }
        for (const s of worldProps.stoneNodes) {
          if (s.collected) continue;
          considerLook(s.position.x, s.position.y + 0.35, s.position.z, 10, 0.25, {
            title: 'Камни',
            subtitle: 'Снаряды и стройка',
            interactKey: 'E',
            color: '#cbd5e1',
          });
        }
        for (const f of worldProps.fishAgents) {
          if (!f.alive) continue;
          considerLook(f.x, f.y, f.z, 13, 0.22, {
            title: f.isDeepSea ? 'Крупная морская рыба' : 'Рыба',
            subtitle: f.isDeepSea ? '+25 ДНК' : '+8 ДНК',
            interactKey: 'E',
            color: '#38bdf8',
          });
        }

        // Floating Damage numbers
        const projectedDamages: FloatingDamage[] = [];
        for (const fd of floatingDmgs) {
          const pt = projectToScreen(fd.worldPos);
          if (pt) {
            projectedDamages.push({
              id: fd.id,
              x: pt.x,
              y: pt.y,
              text: fd.text,
              color: fd.color,
              alpha: Math.max(0, Math.min(1, fd.life / fd.maxLife)),
            });
          }
        }

        // Compact Top-Center Compass Markers
        const { campDetectRange, enemyDetectRange } = computeCompassDetectionRange(
          vision.effectiveRangeMeters,
          m.core.intellect
        );
        const camForwardYaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
        const addCompassMarker = (
          list: CompassMarker[],
          id: string,
          label: string,
          kind: CompassMarker['kind'],
          tx: number,
          tz: number,
          color: string,
          maxDist: number
        ) => {
          const dist = Math.hypot(tx - playerPos.x, tz - playerPos.z);
          if (dist > maxDist || dist < 4.0) return;
          const bearing = Math.atan2(tx - playerPos.x, tz - playerPos.z);
          let rel = bearing - camForwardYaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          const norm = THREE.MathUtils.clamp(-rel / (Math.PI * 0.55), -1, 1);
          list.push({ id, label, kind, offsetPct: 50 + norm * 44, distance: Math.round(dist), color });
        };

        const compassMarkers: CompassMarker[] = [];
        addCompassMarker(compassMarkers, 'own_camp', 'Лагерь', 'own_camp', NEST_POS.x, NEST_POS.z, '#2dd4bf', 500);
        for (const f of state.factions) {
          const range = f.discovered ? 500 : campDetectRange;
          const col =
            f.relation === 'captured'
              ? '#4ade80'
              : f.relation === 'allied'
                ? '#38bdf8'
                : f.relation === 'hostile'
                  ? '#fb7185'
                  : f.primaryColor;
          addCompassMarker(
            compassMarkers,
            f.id,
            f.name,
            f.relation === 'captured' ? 'captured_camp' : f.relation === 'hostile' ? 'hostile_camp' : 'neutral_camp',
            f.posX,
            f.posZ,
            col,
            range
          );
        }
        for (const b of bossEntries) {
          if (b.state.state === 'dead') continue;
          addCompassMarker(
            compassMarkers,
            b.state.def.id,
            b.state.def.name,
            'boss',
            b.state.x,
            b.state.z,
            b.state.def.isAquatic ? '#22d3ee' : '#ef4444',
            500
          );
        }
        const nearPred = wildActors
          .filter(
            (w) =>
              w.state !== 'ko' &&
              (w.archetype === 'predator' || w.archetype === 'colossus_predator' || w.isAquatic)
          )
          .sort((a, b) => a.pos.distanceToSquared(playerPos) - b.pos.distanceToSquared(playerPos))[0];
        if (nearPred) {
          addCompassMarker(
            compassMarkers,
            nearPred.id,
            nearPred.name,
            'enemy',
            nearPred.pos.x,
            nearPred.pos.z,
            nearPred.isAquatic ? '#38bdf8' : '#f97316',
            enemyDetectRange
          );
        }

        // Map Entities for M World Map (Squad, Fauna, ALL 5 Bosses [3 land + 2 aquatic], Online Co-op Players)
        const mapEntities: MapMarkerEntity[] = [];
        for (const a of allies) {
          if (!a.recruited) continue;
          mapEntities.push({ x: a.pos.x, z: a.pos.z, kind: 'ally', label: a.name, color: '#4ade80' });
        }
        for (const b of bossEntries) {
          mapEntities.push({
            x: b.state.x,
            z: b.state.z,
            kind: 'boss',
            label: b.state.def.name,
            color: b.state.def.isAquatic ? '#06b6d4' : '#dc2626',
            isAquatic: Boolean(b.state.def.isAquatic),
            defeated: b.state.state === 'dead',
          });
        }
        for (const rp of remotePlayers.values()) {
          mapEntities.push({
            x: rp.curPos.x,
            z: rp.curPos.z,
            kind: 'coop_player',
            label: rp.state.name,
            color: '#38bdf8',
          });
        }
        for (const w of wildActors) {
          if (w.state === 'ko') continue;
          const d = w.pos.distanceTo(playerPos);
          if (d <= vision.effectiveRangeMeters + 25) {
            const isPred = w.archetype === 'predator' || w.archetype === 'colossus_predator' || w.isAquatic;
            mapEntities.push({
              x: w.pos.x,
              z: w.pos.z,
              kind: 'enemy',
              label: w.name,
              color: w.isAquatic ? '#38bdf8' : isPred ? '#fb7185' : '#fde047',
            });
          }
        }

        // Closest engaged or nearby Colossal Boss for Boss Health Bar + Telegraph Warning
        let activeBossHud: WorldHudSnapshot['activeBoss'] = null;
        let bestBossDist = Infinity;
        for (const b of bossEntries) {
          if (b.state.state === 'dead') continue;
          const bd = Math.hypot(b.state.x - playerPos.x, b.state.z - playerPos.z);
          if ((b.state.provoked || bd < 26) && bd < bestBossDist) {
            bestBossDist = bd;
            let warn: string | null = null;
            if (b.state.state === 'telegraph_boulder') {
              warn = '⚠ ВАЛУН! Выбегите из красного круга!';
            } else if (b.state.state === 'telegraph_charge') {
              warn = '⚠ ТАРАН! Отступите в сторону из красной полосы!';
            } else if (b.state.state === 'staggered') {
              warn = '★ БОСС ОГЛУШЁН! Наносите повышенный урон (+35%)!';
            }
            activeBossHud = {
              id: b.state.def.id,
              name: b.state.def.name,
              title: b.state.def.title,
              hp: b.state.hp,
              maxHp: b.state.maxHp,
              state: b.state.state,
              telegraphWarning: warn,
            };
          }
        }

        const aliveRaidersCount = factionWarriors.filter((w) => w.isRaider && w.alive).length;
        const activeRaidHud =
          aliveRaidersCount > 0 && activeRaidFactionName
            ? { factionName: activeRaidFactionName, remainingRaiders: aliveRaidersCount }
            : null;

        // Context prompt ONLY when right next to interactable!
        let contextHint: string | null = null;
        const nearNest = Math.hypot(playerPos.x - NEST_POS.x, playerPos.z - NEST_POS.z) < 13.5;
        let nearFactionId: FactionId | null = null;
        for (const f of state.factions) {
          if (Math.hypot(playerPos.x - f.posX, playerPos.z - f.posZ) < 16.5) {
            nearFactionId = f.id;
            break;
          }
        }

        // Project Co-op Teammate Overhead Nameplates + Off-Screen Directional Edge Beacons
        const coopMarkers: CoopPlayerMarker[] = [];
        let downedTeammateNearbyName: string | null = null;
        for (const rp of remotePlayers.values()) {
          const dist = rp.curPos.distanceTo(playerPos);
          const isDowned = !rp.inEditor && rp.state.hp <= 0;
          if (isDowned && dist < 4.8 && !downedTeammateNearbyName) {
            downedTeammateNearbyName = rp.state.name;
          }
          const headWorld = _v1.set(rp.curPos.x, rp.curPos.y + 2.35, rp.curPos.z);
          _proj.copy(headWorld).project(camera);
          const inFront = _proj.z >= -1 && _proj.z <= 1;
          const sx = (_proj.x * 0.5 + 0.5) * wPx;
          const sy = (-_proj.y * 0.5 + 0.5) * hPx;
          const insideViewport = inFront && sx >= 40 && sx <= wPx - 40 && sy >= 54 && sy <= hPx - 54;
          const withinFog = dist <= vision.effectiveRangeMeters + 14;

          if (insideViewport && withinFog) {
            coopMarkers.push({
              playerId: rp.state.playerId,
              name: rp.state.name,
              hp: rp.state.hp,
              maxHp: rp.state.maxHp,
              inEditor: Boolean(rp.inEditor),
              isDowned,
              distance: dist,
              onScreen: true,
              x: sx,
              y: sy,
              angleDeg: 0,
            });
          } else {
            // Edge-of-screen directional arrow beacon when teammate leaves screen or fog!
            let dx = sx - wPx * 0.5;
            let dy = sy - hPx * 0.5;
            if (!inFront) {
              dx = -dx;
              dy = -dy;
            }
            if (Math.hypot(dx, dy) < 1) {
              dx = 0;
              dy = -1;
            }
            const angleRad = Math.atan2(dy, dx);
            const padX = 76;
            const padY = 68;
            const halfW = Math.max(80, wPx * 0.5 - padX);
            const halfH = Math.max(80, hPx * 0.5 - padY);
            const cosA = Math.cos(angleRad);
            const sinA = Math.sin(angleRad);
            const tx = Math.abs(cosA) > 1e-4 ? halfW / Math.abs(cosA) : Infinity;
            const ty = Math.abs(sinA) > 1e-4 ? halfH / Math.abs(sinA) : Infinity;
            const scaleEdge = Math.min(tx, ty);
            const bx = wPx * 0.5 + cosA * scaleEdge;
            const by = hPx * 0.5 + sinA * scaleEdge;
            coopMarkers.push({
              playerId: rp.state.playerId,
              name: rp.state.name,
              hp: rp.state.hp,
              maxHp: rp.state.maxHp,
              inEditor: Boolean(rp.inEditor),
              isDowned,
              distance: dist,
              onScreen: false,
              x: Math.max(padX, Math.min(wPx - padX, bx)),
              y: Math.max(padY, Math.min(hPx - padY, by)),
              angleDeg: (angleRad * 180) / Math.PI,
            });
          }
        }

        if (downedTeammateNearbyName) {
          contextHint = `E — Поднять напарника (${downedTeammateNearbyName})`;
        } else if (nearFactionId) {
          const f = state.factions.find((x) => x.id === nearFactionId);
          contextHint = `E — ${f?.name}`;
        } else if (nearNest) {
          contextHint = 'E — Лагерь и эпохи';
        } else if (
          worldProps.fishAgents.some(
            (f) => f.alive && Math.hypot(f.x - playerPos.x, f.z - playerPos.z) < (activeVehDef?.domain === 'water' ? 6.5 : 3.6)
          )
        ) {
          contextHint = 'E — Поймать рыбу';
        } else if (worldProps.resourceNodes.some((r) => !r.collected && r.position.distanceTo(playerPos) < 3.8)) {
          const rn = worldProps.resourceNodes.find((r) => !r.collected && r.position.distanceTo(playerPos) < 3.8);
          contextHint = rn?.kind === 'ore' ? 'E — Добыть руду' : 'E — Собрать дерево';
        } else if (worldProps.fruitNodes.some((n) => n.hasFruit && n.position.distanceTo(playerPos) < 4.4)) {
          contextHint = 'E — Собрать плоды';
        } else if (worldProps.stoneNodes.some((s) => !s.collected && s.position.distanceTo(playerPos) < 3.6)) {
          contextHint = 'E — Подобрать камни';
        } else if (newGroundY < 0.75 || playerPos.y <= WATER_LEVEL + 0.5) {
          contextHint = 'E — Попить воды';
        }

        const mqttSnap = activeMqtt ? mqttStatusRef.current ?? activeMqtt.getStatusSnapshot() : null;
        const mqttStatusRu =
          mqttSnap?.status === 'connected'
            ? 'Онлайн'
            : mqttSnap?.status === 'reconnecting'
              ? 'Переподкл...'
              : mqttSnap?.status === 'connecting'
                ? 'Подключение...'
                : 'Оффлайн';

        setHud({
          hp: state.needs.hp,
          maxHp: m.derived.maxHp,
          foodHealBuffer: state.needs.foodHealBuffer ?? 0,
          stamina: state.needs.stamina,
          maxStamina: m.derived.maxStamina,
          hunger: state.needs.hunger,
          thirst: state.needs.thirst,
          waterReserve: state.needs.waterReserve,
          fatigue: state.needs.fatigue,
          dnaPoints: state.dnaPoints,
          stones: state.ammo.stones,
          fruits: state.inventory.fruits,
          fish: state.inventory.fish,
          pearls: state.inventory.pearls,
          ammo: { ...state.ammo },
          campResources: { ...state.campResources },
          eraIndex: state.eraIndex,
          eraSubStage: state.eraSubStage,
          playerLevel: progressionRef.current.level,
          playerXp: progressionRef.current.xp,
          playerNextXp: progressionRef.current.nextXp,
          unspentStatPoints: progressionRef.current.unspentStatPoints,
          timeOfDay: state.timeOfDay,
          dayCount: state.dayCount,
          currentBiome: getBiomeAt(playerPos.x, playerPos.z),
          playerX: playerPos.x,
          playerZ: playerPos.z,
          isSwimming,
          isUnderwater,
          isFlying: isFlyingActive || isGlidingActive,
          onRampart: state.onRampart,
          activeVehicleId: state.activeVehicleId,
          vehicles: { ...state.vehicles },
          reconCamActive: state.reconCamActive,
          pointerLocked: state.pointerLocked,
          cursorFree: state.cursorFree,
          nearNest,
          nearFactionId,
          lookedTarget: bestLooked,
          contextHint,
          toast: state.toast,
          squadCommand: state.squadCommand,
          gatherFocus: state.gatherFocus,
          gatherMenuOpen: state.gatherMenuOpen,
          squadFormation: state.squadFormation,
          squadMembers: allies.map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            originFactionId: a.originFactionId,
            recruited: a.recruited,
            level: a.level,
            xp: a.xp,
            nextXp: a.nextXp,
            hp: Math.round(a.hp),
            maxHp: a.maxHp,
          })),
          recruitedCount: allies.filter((a) => a.recruited).length,
          maxSquadSize: m.derived.maxSquadSize,
          recruitableNearby: nearNest && allies.filter((a) => a.recruited).length < m.derived.maxSquadSize,
          hasBatteringRam: state.hasBatteringRam,
          batteringRamCarrierName: allies.find((a) => a.recruited && a.hasBatteringRam)?.name ?? null,
          meleeLevel: state.skills.melee.level,
          rangedLevel: state.skills.ranged.level,
          equippedMeleeId: state.skills.melee.equippedWeaponId,
          equippedRangedId: state.skills.ranged.equippedWeaponId,
          comboStep,
          isAiming: isAimingRanged,
          hitmarkerActive: state.hitmarkerTimer > 0,
          rearDanger,
          vision,
          showVisionRing: state.showVisionRing,
          cameraYawDeg: (-camForwardYaw * 180) / Math.PI,
          compassMarkers,
          mapEntities,
          floatingDamages: projectedDamages,
          factions: state.factions.map((f) => ({ ...f })),
          killsCount: state.killsCount,
          gatheredCount: state.gatheredCount,
          sleeping: state.sleepTimer > 0,
          activeBoss: activeBossHud,
          activeRaid: activeRaidHud,
          coopRoom: mqttSnap
            ? {
                code: mqttSnap.roomCode,
                settlementName: homeSlot.name,
                playerCount: mqttSnap.playerCount,
                maxPlayers: mqttSnap.maxPlayers ?? MQTT_MAX_PLAYERS,
                brokerLabel: mqttSnap.brokerLabel,
                pingMs: mqttSnap.pingMs,
                isHost: mqttSnap.isHost,
                editingPeers: mqttSnap.editingPeers,
                autoReviveSec: coopAutoReviveTimer,
                status: mqttStatusRu,
                chatMessages: [...coopChatMessages],
              }
            : activeCoop
              ? {
                  code: activeCoop.roomCode,
                  settlementName: homeSlot.name,
                  playerCount: coopPlayerCount,
                  maxPlayers: 4,
                  brokerLabel: 'WS',
                  pingMs: null,
                  isHost: Boolean(activeCoop.isHost),
                  editingPeers: [],
                  autoReviveSec: null,
                  status: coopStatusLabel,
                  chatMessages: [...coopChatMessages],
                }
              : null,
          coopMarkers,
        });
      }

      autoSaveTimer += dt;
      if (autoSaveTimer >= 5.0) {
        autoSaveTimer = 0;
        saveCreatureToStorage(buildCurrentSave());
      }
    });

    // Subtle biome welcome toast once on enter
    const startBiome = BIOME_LABELS[getBiomeAt(playerPos.x, playerPos.z)];
    showToast(`${startBiome} · Мышь — обзор · ЛКМ удар · ПКМ выстрел · M карта`, 4.0);

    return () => {
      loop.stop();
      saveCreatureToStorage(buildCurrentSave());

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvasEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);

      mqttUnsub?.();
      mpClient?.disconnect();
      for (const rp of remotePlayers.values()) {
        scene.remove(rp.rig.root);
        rp.rig.dispose();
      }
      remotePlayers.clear();
      for (const b of bossEntries) {
        scene.remove(b.rig.root);
        scene.remove(b.rig.telegraphGroup);
        b.rig.dispose();
      }

      playerSettlement?.dispose();
      for (const fs of factionSettlements.values()) fs.dispose();
      activeVehicleRig?.dispose();
      playerRig.dispose();
      for (const a of allies) a.rig.dispose();
      for (const fw of factionWarriors) fw.rig.dispose();
      worldProps.dispose();
      water.mesh.geometry.dispose();
      water.material.dispose();
      water.rippleTex.dispose();
      terrain.geometry.dispose();
      projGeo.dispose();
      trailGeo.dispose();
      pGeo.dispose();
      pMat.dispose();
      visionRingGeo.dispose();
      visionRingMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      landingRingGeo.dispose();
      landingRingMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [coopSession?.roomCode, coopSession?.settlementId, mqttClient]);

  const handleOpenEditor = useCallback(() => {
    const snap = actionsRef.current.flushSave();
    saveCreatureToStorage(snap);
    onSyncSave(snap);
    onOpenEditor(snap);
  }, [onOpenEditor, onSyncSave]);

  const handleBackToMenu = useCallback(() => {
    const snap = actionsRef.current.flushSave();
    saveCreatureToStorage(snap);
    onSyncSave(snap);
    onBackToMenu(snap);
  }, [onBackToMenu, onSyncSave]);

  const handleExportJson = useCallback(() => {
    const snap = actionsRef.current.flushSave();
    const json = exportSaveAsJson(snap);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snap.species.replace(/\s+/g, '_').toLowerCase()}_save.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} data-testid="world-canvas" className="absolute inset-0 z-0" />
      <GameHUD
        save={save}
        metrics={metrics}
        hud={hud}
        gameState={gameState}
        campModalOpen={campModalOpen}
        diplomacyFactionId={diplomacyFactionId}
        conquestFaction={conquestFaction}
        mapOpen={mapOpen}
        focusMode={focusMode}
        isFullscreen={isFullscreen}
        muted={muted}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
        onTogglePause={() =>
          setGameState((g) => (g === 'playing' ? 'paused' : g === 'paused' ? 'playing' : g))
        }
        onToggleMap={() => setMapOpen((prev) => !prev)}
        onToggleFocusMode={() => setFocusMode((f) => !f)}
        onToggleFullscreen={handleToggleFullscreen}
        onResume={() => setGameState('playing')}
        onRespawn={() => actionsRef.current.respawn()}
        onOpenEditor={handleOpenEditor}
        onBackToMenu={handleBackToMenu}
        onExportJson={handleExportJson}
        onSquadCommand={(cmd) => actionsRef.current.setSquadCommand(cmd)}
        onPressGather={() => actionsRef.current.pressGatherKey()}
        onSelectGatherFocus={(f) => actionsRef.current.selectGatherFocus(f)}
        onCycleFormation={() => actionsRef.current.cycleFormation()}
        onCraftOrToggleBatteringRam={() => actionsRef.current.craftOrToggleBatteringRam()}
        onRecruitAlly={(role) => actionsRef.current.recruitAlly(role)}
        onSleep={() => actionsRef.current.sleepAtNest()}
        onDrinkReserve={() => actionsRef.current.drinkReserve()}
        onEatInventory={(kind) => actionsRef.current.eatFromInventory(kind)}
        onEatBestFood={() => actionsRef.current.eatBestFood()}
        onSelectWeapon={(cat, id) => actionsRef.current.selectWeapon(cat, id)}
        onCycleMeleeWeapon={() => actionsRef.current.cycleMeleeWeapon()}
        onTriggerInteract={() => actionsRef.current.interact()}
        onSpendStatPoint={(st) => actionsRef.current.spendStat(st)}
        onOpenCampModal={setCampModalOpen}
        onAdvanceEra={() => actionsRef.current.advanceEra()}
        onSelectVehicle={(vid) => actionsRef.current.selectVehicle(vid)}
        onRepairVehicle={(vid) => actionsRef.current.repairVehicle(vid)}
        onToggleReconCam={() => actionsRef.current.toggleReconCam()}
        onToggleCursorMode={() => actionsRef.current.toggleCursorMode()}
        onCraftWoodAmmo={(t) => actionsRef.current.craftWoodAmmo(t)}
        onResupplyAmmoAtBase={(t) => actionsRef.current.resupplyAmmoAtBase(t)}
        onOpenDiplomacy={setDiplomacyFactionId}
        onFactionTrade={(id) => actionsRef.current.factionTrade(id)}
        onFactionAlliance={(id) => actionsRef.current.factionAlliance(id)}
        onFactionTribute={(id) => actionsRef.current.factionTribute(id)}
        onFactionHire={(id, role) => actionsRef.current.factionHire(id, role)}
        onHireTribeMercenary={(id) => actionsRef.current.hireTribeMercenary(id)}
        onFactionAttack={(id) => actionsRef.current.factionAttack(id)}
        onConquestChoice={(id, choice) => actionsRef.current.conquestChoice(id, choice)}
        onCloseConquest={() => setConquestFaction(null)}
        onDevAddDna={() => actionsRef.current.devAddDna()}
        onDevAddResourcesXp={() => actionsRef.current.devAddResourcesXp()}
        onDevSetEra={(ei) => actionsRef.current.devSetEra(ei)}
        onDevToggleDayNight={() => actionsRef.current.devToggleDayNight()}
        onDevToggleVisionRing={() => actionsRef.current.devToggleVisionRing()}
        onOpenCoopModal={onOpenCoopModal}
        onLeaveCoop={onLeaveCoop}
        onSendCoopChat={(txt) => actionsRef.current.sendCoopChat(txt)}
        onShareSaveToRoom={() => actionsRef.current.shareSaveToRoom()}
      />
    </div>
  );
};
