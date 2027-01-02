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
  applyBossEscalation,
  computeBossHitVolume,
  computeWorldEscalation,
  createInitialBossState,
  getBossWorldBaseY,
  hitTestBossBody,
  isJumpDodgingShockwave,
  rayHitBossBody,
  stepBossAI,
} from '../core/bossSystem';
import {
  AllyCarrySatchel,
  addToAllyCarrySatchel,
  computeAimLaunchVelocity,
  computeGuardedIncomingDamage,
  GuardShieldState,
  createGuardShieldState,
  activateGuardShield,
  tickGuardShield,
  isGuardShieldActive,
  computeAllyWallSpikeBacklash,
  computeManualBallisticVelocity,
  computeMeleeComboHit,
  computeNpcProjectileShot,
  computeWildHitbox,
  computeWildKillFoodDrop,
  formatAllyCarrySummary,
  getAllyOverheadAlert,
  getProjectileGravityForWeapon,
  hitTestWildBody,
  isAllyCarrySatchelFull,
  isTargetInMeleeCone,
  MELEE_COMBO_STEPS,
  nextGatherFocus,
  POISON_DEFAULT_DURATION_SEC,
  POISON_TICK_DAMAGE,
  sampleBallisticArc,
  stepAllyHungerNeed,
  STUN_DEFAULT_DURATION_SEC,
  STUN_IMMUNITY_SEC,
} from '../core/combatSystem';
import {
  RESOURCE_PICKUP_RADIUS_M,
  RESOURCE_PICKUP_RADIUS_VEHICLE_M,
  ResourceInteractCandidate,
  formatTreeRegrowStatus,
  pickBestResourceCandidate,
  resolveInteractPriority,
} from '../core/interactPriority';
import {
  PLAYER_RESPAWN_DURATION_SEC,
  PlayerRespawnState,
  adjustSpectatorCameraSpeed,
  computeFreeCameraLookPoint,
  computeRestoredFollowCamera,
  createInactiveRespawnState,
  enterPlayerRespawnMode,
  jumpFreeCameraToTarget,
  stepSpectatorFreeCamera,
  tickPlayerRespawn,
} from '../core/respawnSystem';
import {
  CreatureSaveData,
  SkinPattern,
  SquadCommand,
  exportSaveAsJson,
  normalizeAppearance,
  parseSporeAnalogDna,
  saveCreatureToStorage,
  syncPaletteWithAppearance,
} from '../core/dnaContract';
import {
  SpaceToAdventureMission,
  clampShipCrewCapacity,
  computeDefaultBoardedSquadSelection,
  launchToSpace,
  loadBoardedSquadIds,
  loadShipCrewCapacity,
} from '../core/spaceBridge';
import {
  EraIndex,
  EraResearchState,
  EraSubStage,
  canAdvanceEra,
  formatDurationMMSS,
  getEraDefinition,
  getEraTransitionDurationSeconds,
} from '../core/erasCatalog';
import {
  COMBAT_STANCE_LABELS,
  COMMANDER_COLOR_SWATCHES,
  COMMANDER_REVIVE_SECONDS,
  ConquestChoice,
  FACTION_COMMANDER_NAMES,
  FORMATION_LABELS,
  FactionCampState,
  FactionId,
  MAX_ALLY_LEVEL,
  NEUTRAL_TRADE_OFFERS,
  PlayableSettlementId,
  SQUAD_CLASS_LABELS,
  SquadClass,
  SquadCombatStance,
  SquadFormation,
  BatteringRamState,
  RecruitQueueItem,
  TRIBE_MERCENARY_CATALOG,
  TacticalOrderState,
  TacticalPingKind,
  applyConquestDecision,
  canSummonVassalLevy,
  collectFactionTribute,
  computeAllyArmorMitigation,
  computeAllyAttackCooldownMult,
  computeAllyDamageBonusMult,
  computeAllyMaxHp,
  computeAllyNextXp,
  computeAllyStats,
  computeCityGuardMaxHp,
  computeCommanderAttackDamage,
  computeCompassDetectionRange,
  computeEffectiveAllyXpGain,
  computeEffectiveMaxSquadSize,
  computeEraSquadProgression,
  computeFormationOffset,
  computeVassalBonusSquadSlots,
  createInitialBatteringRamState,
  getAllyCarryCapacity,
  getAllyLevelUpgradeCost,
  getAllyMaxLevel,
  getAllyVisualTier,
  getSettlementSlot,
  getSquadClassMultipliers,
  getSquadClassScale,
  getSquadRankTitle,
  getSquadRecruitCost,
  getUnitTrainingDurationSeconds,
  handleBatteringRamToggle,
  tickBatteringRamCraft,
  tickFactionsAI,
  tickRecruitQueue,
  toggleSquadCombatStance,
} from '../core/factionsSystem';
import {
  ARCHETYPE_LABELS,
  EnemyBodyArchetype,
  EnemyDefenderCandidate,
  GatherNodeCandidate,
  NpcUnstuckState,
  computeSafeFactionSpawnPos,
  generateFactionSpeciesBlueprint,
  hashSeedString,
  pickFactionGatherTarget,
  resolveEnemyCombatPriority,
  resolveTargetSettlementBreachWaypoint,
  stepNpcUnstuck,
} from '../core/factionSpecies';
import {
  GraphicsSettings,
  computeDrawDistanceCaps,
  computeParticleCount,
  computeShadowMapSize,
  readGraphicsSettings,
} from '../core/graphicsSettings';
import { MultiplayerClient } from '../core/multiplayerClient';
import {
  PlayerCityExclusionZone,
  WILD_CITY_PERIMETER_BUFFER_M,
  clampWildSpawnOutsidePlayerCities,
  isPointInsidePlayerCity,
  pushWildOutOfPlayerCities,
} from '../core/wildPerimeterGuard';
import { CoopSessionConfig, RemotePlayerState } from '../core/multiplayerTypes';
import {
  PARTS_BY_ID,
  WEAPONS_BY_ID,
  WEAPONS_CATALOG,
  isPartEraLocked,
  normalizeBodyPose,
} from '../core/partsCatalog';
import {
  CoreStats,
  FLIGHT_FALL_STAMINA_THRESHOLD,
  applyFoodEffect,
  applySleepRecovery,
  applyWaterEffect,
  awardPlayerXp,
  awardSkillXp,
  computeCombatDamage,
  computeCreatureStats,
  normalizeProgression,
  spendStatPoint,
  stepFlightExhaustion,
  tickNeeds,
} from '../core/stats';
import {
  VEHICLE_BUILD_DURATION_SEC,
  VEHICLES_BY_ID,
  VehicleFleetState,
  VehicleId,
  computeVehiclePerformance,
  damageVehicleState,
  evaluateVehicleAccess,
  normalizeVehicleFleet,
  repairDamagedVehicle,
  resolveVehicleKeyAction,
  startVehicleBuild,
  tickVehicleBuilds,
} from '../core/vehiclesSystem';
import { computeVisionProfile } from '../core/visionSystem';
import {
  CITY_DEFENSE_TRIGGER_COOLDOWN_SEC,
  SeparableActor2D,
  SettlementPerimeterZone,
  SolidWallCollider,
  computeSettlementGateWaypoint,
  computeWallSiegeDamage,
  distancePointToWallSurface2D,
  enforceUnbreachedSettlementPerimeter,
  findClosestWallAtPoint,
  getWalkableSurfaceHeightAt,
  isSettlementPerimeterBreached,
  resolveSiegePriorityTarget,
  resolveWallsCollision,
  separateActors2D,
  tickWallRepairState,
  tryTriggerCityDefense,
} from '../core/wallCollision';
import {
  FlierMoveOutput2D,
  FlierWatchdogState,
  computeFlierCombatMove2D,
  computeFlierCombatRangeSpec,
  createFlierWatchdogState,
  stepFlierWatchdog,
} from '../core/flierCombat';
import { soundEngine } from '../three/audio';
import { BossRig, buildBossRig } from '../three/bossMesh';
import {
  CreatureRig,
  WildArchetype,
  animateWildCreatureRig,
  buildBatteringRamMesh,
  buildCreatureRig,
  buildWildCreatureMesh,
} from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  isMobileOrTouchDevice,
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
  findMiniLakeAt,
  getBiomeAt,
  groundHeightAt,
} from '../three/terrain';
import { VehicleRig, buildVehicleRig } from '../three/vehicleMesh';
import { WorldEventRig, buildWorldEventRig } from '../three/worldEventMesh';
import { buildWorldProps } from '../three/worldProps';
import {
  RAID_TACTICS_CATALOG,
  RaidTacticKind,
  WORLD_EVENT_INITIAL_GRACE_SECONDS,
  WORLD_EVENT_SPAWN_INTERVAL_SEC,
  WorldEventKind,
  WorldEventState,
  computeAlphaBeastStats,
  createWorldEvent,
  getRaiderRoleForTactic,
  pickNextWorldEventKind,
  shouldAutoSpawnWorldEvent,
  selectRaidTactic,
  stepCaravanMovement,
  tickWorldEvent,
} from '../core/worldEventsSystem';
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
  DEFAULT_MQTT_COOP_SETTINGS,
  MQTT_MAX_PLAYERS,
  MqttAnimMode,
  MqttCoopSettings,
  MqttMoveMode,
  MqttPlayerMeta,
  MqttPlayerState,
  MqttRoomClient,
  MqttRoomStatusSnapshot,
  MqttSquadUnitState,
  MqttSettlementRecord,
  MqttWorldSnapshot,
  buildMqttPlayerMeta,
  saveCoopReconnectCheckpoint,
} from '../net/mqttRoom';

export interface CoopReconnectRestoreTarget {
  roomCode: string;
  settlementId: PlayableSettlementId;
  playerPos: { x: number; y: number; z: number; yaw: number };
  activeVehicleId: string | null;
}

interface WorldSceneProps {
  save: CreatureSaveData;
  coopSession: CoopSessionConfig | null;
  mqttClient?: MqttRoomClient | null;
  mqttStatus?: MqttRoomStatusSnapshot | null;
  mqttSettlementId?: PlayableSettlementId | null;
  reconnectRestore?: CoopReconnectRestoreTarget | null;
  onReconnectRestored?: () => void;
  settlementPickerOpen?: boolean;
  roomSettlements?: MqttSettlementRecord[];
  coopSettings?: MqttCoopSettings;
  onOpenSettlementPicker?: () => void;
  onUpdateCoopSettings?: (partial: Partial<MqttCoopSettings>) => void;
  onSyncSave: (next: CreatureSaveData) => void;
  onOpenEditor: (currentSave: CreatureSaveData) => void;
  onBackToMenu: (currentSave: CreatureSaveData) => void;
  onOpenCoopModal: () => void;
  onLeaveCoop: () => void;
  homeVisitMission?: SpaceToAdventureMission | null;
  onReturnFromHomeVisit?: (
    currentSave: CreatureSaveData,
    selectedSquadIds?: string[],
    liveDnaPoints?: number
  ) => void;
  initialToast?: string | null;
  onConsumeInitialToast?: () => void;
}

interface WildActor {
  id: string;
  archetype: WildArchetype;
  name: string;
  sizeTag: string;
  baseScale: number;
  origScale: number;
  speedMult: number;
  attackDmg: number;
  origAttackDmg: number;
  root: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  limbs: THREE.Object3D[];
  wings?: THREE.Object3D[];
  pincers?: THREE.Object3D[];
  tail?: THREE.Object3D;
  head?: THREE.Object3D;
  jaw?: THREE.Object3D;
  throatSac?: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  origMaxHp: number;
  armor: number;
  dnaReward: number;
  origDnaReward: number;
  xpReward: number;
  origXpReward: number;
  escalationTier: number;
  isAquatic: boolean;
  isFlying: boolean;
  flightAltitude: number;
  isSpitter: boolean;
  spitCd: number;
  appliesPoison: boolean;
  appliesStun: boolean;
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
  syncTargetPos?: THREE.Vector3;
  worldEventId?: string;
  isAlphaEventBoss?: boolean;
  noRespawn?: boolean;
  flierWatchdog?: FlierWatchdogState;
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
  raidTactic?: RaidTacticKind;
  isRaidCaptain?: boolean;
  flankSign?: -1 | 1;
  isVassalHelper?: boolean;
  isCommander?: boolean;
  level?: number;
  rangedWeaponId?: string;
  archetype: EnemyBodyArchetype;
  speciesPartIds: string[];
  hasWings: boolean;
  flightAlt: number;
  targetFlightAlt: number;
  unstuck: NpcUnstuckState;
  isGatherer?: boolean;
  gatherPhase?: 'idle' | 'to_node' | 'harvesting' | 'returning';
  gatherTargetKind?: 'wood' | 'ore' | 'stone' | 'fruit';
  gatherTargetIdx?: number;
  gatherTargetPos?: THREE.Vector3;
  gatherTimer?: number;
  carryingLootKind?: 'wood' | 'ore' | 'stone' | 'fruit' | null;
  gatherCooldown?: number;
  provokedTimer: number;
  provokedTargetKind: 'player' | 'ally' | null;
  provokedAllyId: string | null;
  perimeterStuckSec?: number;
  perimeterCheckX?: number;
  perimeterCheckZ?: number;
  flierWatchdog?: FlierWatchdogState;
  syncTargetPos?: THREE.Vector3;
  syncTargetYaw?: number;
}

interface BossEntry {
  state: BossRuntimeState;
  rig: BossRig;
  syncTargetX?: number;
  syncTargetZ?: number;
  syncTargetYaw?: number;
}

interface RemoteSquadUnitVisual {
  id: string;
  role: SquadClass;
  rig: CreatureRig;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  walkPhase: number;
  alive: boolean;
  visualHash: string;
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
  vehicleRig?: VehicleRig | null;
  vehicleRigId?: VehicleId | null;
  commanderRig?: CreatureRig | null;
  commanderHash?: string;
  commanderPos?: THREE.Vector3;
  commanderTargetPos?: THREE.Vector3;
  commanderYaw?: number;
  commanderWalkPhase?: number;
  commanderAlive?: boolean;
  squadRigs?: Map<string, RemoteSquadUnitVisual>;
}

interface AllyActor {
  id: string;
  name: string;
  role: SquadClass;
  originFactionId?: FactionId;
  vassalFactionId?: FactionId;
  recruited: boolean;
  isCommander?: boolean;
  customColor?: string;
  upgradeTier: number;
  reviveTimer: number;
  carrying: AllyCarrySatchel | null;
  carryMesh?: THREE.Group | null;
  rankMesh?: THREE.Group | null;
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
  hunger: number;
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
  flierWatchdog?: FlierWatchdogState;
}

interface Projectile {
  mesh: THREE.Mesh;
  trailMesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  life: number;
  damage: number;
  owner: 'player' | 'ally' | 'enemy' | 'remote_ally';
  active: boolean;
  appliesPoison?: boolean;
  appliesStun?: boolean;
  isCrit?: boolean;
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
const _allyBossPos = new THREE.Vector3();
const _allyAnchorPos = new THREE.Vector3();
const _flierMoveOut: FlierMoveOutput2D = {
  vx: 0,
  vz: 0,
  dist2D: 0,
  inAttackRange: false,
  isOrbiting: false,
};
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
  if (eraIndex >= 6) return 'melee_energy_blade';
  if (eraIndex >= 5) return 'melee_tactical_knife';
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
  if (eraIndex >= 6) return 'ranged_plasma';
  if (eraIndex >= 5) return 'ranged_sniper';
  if (weaponStyle === 'musket_saber' && eraIndex >= 4) return 'ranged_musket';
  if (eraIndex >= 3) return 'ranged_crossbow';
  if (eraIndex >= 2 || weaponStyle === 'forest_bow') return 'ranged_bow';
  return 'ranged_javelin';
}

export const WorldScene: React.FC<WorldSceneProps> = ({
  save,
  coopSession,
  mqttClient = null,
  mqttStatus = null,
  mqttSettlementId = null,
  reconnectRestore = null,
  onReconnectRestored,
  settlementPickerOpen = false,
  roomSettlements = [],
  coopSettings = DEFAULT_MQTT_COOP_SETTINGS,
  onOpenSettlementPicker,
  onUpdateCoopSettings,
  onSyncSave,
  onOpenEditor,
  onBackToMenu,
  onOpenCoopModal,
  onLeaveCoop,
  homeVisitMission = null,
  onReturnFromHomeVisit,
  initialToast = null,
  onConsumeInitialToast,
}) => {
  const isHomeVisit = Boolean(homeVisitMission);
  const initialToastRef = useRef<string | null>(initialToast);
  initialToastRef.current = initialToast;
  const onConsumeInitialToastRef = useRef(onConsumeInitialToast);
  onConsumeInitialToastRef.current = onConsumeInitialToast;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const launchSpaceRef = useRef<() => void>(() => {});
  const returnFromHomeVisitRef = useRef<() => void>(() => {});
  const [boardingModal, setBoardingModal] = useState<{
    mode: 'launch' | 'home_resupply';
    saveSnapshot: CreatureSaveData;
    capacity: number;
    selectedIds: string[];
  } | null>(null);
  const saveRef = useRef<CreatureSaveData>(save);
  saveRef.current = save;
  const liveDnaRef = useRef<number>(Math.max(0, Math.round(save.dnaPoints ?? 0)));
  const coopSessionRef = useRef<CoopSessionConfig | null>(coopSession);
  coopSessionRef.current = coopSession;
  const mqttStatusRef = useRef<MqttRoomStatusSnapshot | null>(mqttStatus);
  mqttStatusRef.current = mqttStatus;
  const mqttSettlementIdRef = useRef<PlayableSettlementId | null>(mqttSettlementId);
  mqttSettlementIdRef.current = mqttSettlementId;
  const reconnectRestoreRef = useRef<CoopReconnectRestoreTarget | null>(reconnectRestore);
  reconnectRestoreRef.current = reconnectRestore;
  const onReconnectRestoredRef = useRef(onReconnectRestored);
  onReconnectRestoredRef.current = onReconnectRestored;
  const onSyncSaveRef = useRef(onSyncSave);
  onSyncSaveRef.current = onSyncSave;
  const settlementPickerOpenRef = useRef<boolean>(settlementPickerOpen);
  settlementPickerOpenRef.current = settlementPickerOpen;
  const coopSettingsRef = useRef<MqttCoopSettings>(coopSettings);
  coopSettingsRef.current = coopSettings;
  const roomSettlementsRef = useRef<MqttSettlementRecord[]>(roomSettlements);
  roomSettlementsRef.current = roomSettlements;

  const [progressionState, setProgressionState] = useState(() =>
    normalizeProgression(save.progression)
  );
  const progressionRef = useRef(progressionState);
  progressionRef.current = progressionState;

  useEffect(() => {
    if (!isHomeVisit) return;
    const normalized = normalizeProgression(save.progression);
    progressionRef.current = normalized;
    setProgressionState(normalized);
  }, [
    isHomeVisit,
    homeVisitMission?.missionInstanceId,
    save.progression.level,
    save.progression.xp,
    save.progression.nextXp,
  ]);

  const metrics = useMemo(
    () =>
      computeCreatureStats(
        save.parts,
        save.diet,
        progressionState.bonusStats,
        save.posture ?? 'aquatic',
        save.internalOrgans ?? []
      ),
    [save.parts, save.diet, progressionState, save.posture, save.internalOrgans]
  );
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;

  const [gameState, setGameState] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const gameStateRef = useRef<'playing' | 'paused' | 'gameover'>('playing');
  gameStateRef.current = gameState;

  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() => readGraphicsSettings());
  const graphicsSettingsRef = useRef<GraphicsSettings>(graphicsSettings);
  graphicsSettingsRef.current = graphicsSettings;
  const applyLiveGraphicsRef = useRef<((gfx: GraphicsSettings) => void) | null>(null);

  useEffect(() => {
    applyLiveGraphicsRef.current?.(graphicsSettings);
  }, [graphicsSettings]);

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

  const [vehicleMenuOpen, setVehicleMenuOpen] = useState(false);
  const vehicleMenuOpenRef = useRef(false);
  vehicleMenuOpenRef.current = vehicleMenuOpen;

  const [focusMode, setFocusMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [autoAimEnabled, setAutoAimEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('evo_auto_aim_v1');
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const autoAimEnabledRef = useRef<boolean>(autoAimEnabled);
  autoAimEnabledRef.current = autoAimEnabled;
  const handleToggleAutoAim = useCallback(() => {
    setAutoAimEnabled((prev) => {
      const next = !prev;
      autoAimEnabledRef.current = next;
      try {
        window.localStorage.setItem('evo_auto_aim_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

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
    isGuarding: false,
    guardActiveSec: 0,
    guardCooldownSec: 0,
    onRampart: false,
    activeVehicleId: null,
    selectedVehicleId: null,
    vehicles: normalizeVehicleFleet(save.vehicles),
    reconCamActive: false,
    pointerLocked: false,
    cursorFree: false,
    nearNest: false,
    nearFactionId: null,
    lookedTarget: null,
    contextHint: null,
    toast: initialToast ?? null,
    squadCommand: save.squad.command,
    gatherFocus: 'all',
    gatherMenuOpen: false,
    squadFormation: save.squad.formation,
    squadCombatStance: save.squad.combatStance ?? 'melee',
    tacticalOrder: null,
    eraResearch: save.eraResearch ?? null,
    squadMembers: save.squad.members,
    recruitedCount: save.squad.members.filter((m) => m.recruited).length,
    maxSquadSize: computeEffectiveMaxSquadSize(
      computeEraSquadProgression(save.eraIndex, save.eraSubStage ?? 0, metrics.core.leadership).maxSquadSize,
      save.factions
    ),
    hasCityGuard: computeEraSquadProgression(save.eraIndex, save.eraSubStage ?? 0, metrics.core.leadership).hasCityGuard,
    cityGuardLevel: save.cityGuardLevel ?? 1,
    cityGuardHp: computeCityGuardMaxHp(save.cityGuardLevel ?? 1, save.eraIndex, metrics.derived.squadHpMult),
    cityGuardMaxHp: computeCityGuardMaxHp(save.cityGuardLevel ?? 1, save.eraIndex, metrics.derived.squadHpMult),
    squadUnlockHint: computeEraSquadProgression(save.eraIndex, save.eraSubStage ?? 0, metrics.core.leadership).nextUnlockHint,
    recruitableNearby: false,
    recruitQueue: [],
    hasBatteringRam: false,
    batteringRamEquipped: false,
    batteringRamCraftRemaining: 0,
    batteringRamCarrierName: null,
    pendingConquestFactionId: null,
    meleeLevel: save.skills.melee.level,
    rangedLevel: save.skills.ranged.level,
    equippedMeleeId: save.skills.melee.equippedWeaponId,
    equippedRangedId: save.skills.ranged.equippedWeaponId,
    comboStep: 1,
    isAiming: false,
    hitmarkerActive: false,
    rearDanger: false,
    isRespawning: false,
    respawnRemainingSec: 0,
    respawnTotalSec: PLAYER_RESPAWN_DURATION_SEC,
    vision: initialVision,
    showVisionRing: false,
    cameraYawDeg: 0,
    compassMarkers: [],
    mapEntities: [],
    floatingDamages: [],
    allyAlerts: [],
    factions: save.factions,
    killsCount: 0,
    gatheredCount: 0,
    sleeping: false,
    coopResting: false,
    activeBoss: null,
    activeRaid: null,
    coopRoom: null,
    coopMarkers: [],
  }));

  const touchInputRef = useRef({
    joyX: 0,
    joyY: 0,
    guardHeld: false,
    riseHeld: false,
  });

  const actionsRef = useRef<{
    setSquadCommand: (cmd: SquadCommand) => void;
    pressGatherKey: () => void;
    selectGatherFocus: (focus: GatherFocus) => void;
    cycleFormation: () => void;
    toggleCombatStance: () => void;
    issueTacticalOrder: (kind: TacticalPingKind) => void;
    craftOrToggleBatteringRam: () => void;
    recruitAlly: (role?: SquadClass, costDna?: number) => void;
    upgradeAlly: (allyId: string) => void;
    upgradeCityGuard: () => void;
    setCommanderColor: (hex: string) => void;
    sleepAtNest: () => void;
    drinkReserve: () => void;
    eatFromInventory: (kind: 'fruit' | 'fish') => void;
    eatBestFood: () => void;
    selectWeapon: (category: 'melee' | 'ranged', weaponId: string) => void;
    cycleMeleeWeapon: () => void;
    selectVehicle: (vehicleId: VehicleId | null) => boolean;
    repairVehicle: (vehicleId: VehicleId) => void;
    toggleReconCam: () => void;
    toggleCursorMode: () => void;
    lockMouseAfterUi: () => void;
    jumpFreeCamToBase: () => void;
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
    summonVassalLevy: (factionId: FactionId) => void;
    factionAttack: (factionId: FactionId) => void;
    conquestChoice: (factionId: FactionId, choice: ConquestChoice) => void;
    devAddDna: () => void;
    devAddResourcesXp: () => void;
    devSetEra: (era: EraIndex) => void;
    devToggleDayNight: () => void;
    devToggleVisionRing: () => void;
    devFinishQueues: () => void;
    devAdvanceEscalation: () => void;
    devTriggerDeath: () => void;
    devSpawnWorldEvent: (forcedKind?: WorldEventKind) => void;
    openPendingConquest: (factionId: FactionId) => void;
    sendCoopChat: (text: string) => void;
    shareSaveToRoom: () => void;
    applyClaimedSettlement: (
      slotId: PlayableSettlementId,
      resetToEra0: boolean,
      restoreOpts?: { playerPos?: { x: number; y: number; z: number; yaw: number }; activeVehicleId?: string | null }
    ) => void;
    touchLookDelta: (dx: number, dy: number) => void;
    touchAttack: () => void;
    touchToggleAim: () => void;
    touchShoot: () => void;
    touchJump: () => void;
    triggerGuard: () => void;
    flushSave: () => CreatureSaveData;
    getLiveDnaPoints: () => number;
  }>({
    setSquadCommand: () => {},
    pressGatherKey: () => {},
    selectGatherFocus: () => {},
    cycleFormation: () => {},
    toggleCombatStance: () => {},
    issueTacticalOrder: () => {},
    craftOrToggleBatteringRam: () => {},
    recruitAlly: () => {},
    upgradeAlly: () => {},
    upgradeCityGuard: () => {},
    setCommanderColor: () => {},
    sleepAtNest: () => {},
    drinkReserve: () => {},
    eatFromInventory: () => {},
    eatBestFood: () => {},
    selectWeapon: () => {},
    cycleMeleeWeapon: () => {},
    selectVehicle: () => false,
    repairVehicle: () => {},
    toggleReconCam: () => {},
    toggleCursorMode: () => {},
    lockMouseAfterUi: () => {},
    jumpFreeCamToBase: () => {},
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
    summonVassalLevy: () => {},
    factionAttack: () => {},
    conquestChoice: () => {},
    devAddDna: () => {},
    devAddResourcesXp: () => {},
    devSetEra: () => {},
    devToggleDayNight: () => {},
    devToggleVisionRing: () => {},
    devFinishQueues: () => {},
    devAdvanceEscalation: () => {},
    devTriggerDeath: () => {},
    devSpawnWorldEvent: () => {},
    openPendingConquest: () => {},
    sendCoopChat: () => {},
    shareSaveToRoom: () => {},
    applyClaimedSettlement: () => {},
    touchLookDelta: () => {},
    touchAttack: () => {},
    touchToggleAim: () => {},
    touchShoot: () => {},
    touchJump: () => {},
    triggerGuard: () => {},
    flushSave: () => saveRef.current,
    getLiveDnaPoints: () => liveDnaRef.current,
  });
  const openEditorRef = useRef<() => void>(() => {});

  // Track which settlement has already been applied in the active 3D scene
  const prevClaimedRef = useRef<PlayableSettlementId | null>(null);
  const sceneReadyRef = useRef<boolean>(false);
  useEffect(() => {
    if (!mqttClient || !mqttSettlementId) {
      prevClaimedRef.current = null;
      return;
    }
    if (!sceneReadyRef.current) return;
    if (prevClaimedRef.current !== mqttSettlementId) {
      prevClaimedRef.current = mqttSettlementId;
      const pending = reconnectRestoreRef.current;
      if (pending && pending.roomCode === mqttClient.roomCode && pending.settlementId === mqttSettlementId) {
        actionsRef.current.applyClaimedSettlement(mqttSettlementId, false, {
          playerPos: pending.playerPos,
          activeVehicleId: pending.activeVehicleId,
        });
        onReconnectRestoredRef.current?.();
      } else {
        actionsRef.current.applyClaimedSettlement(mqttSettlementId, true);
      }
    }
  }, [mqttClient, mqttSettlementId]);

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
    document.body.dataset.mode = isHomeVisit ? 'home_visit' : 'campaign';
    if (
      (gameState !== 'playing' ||
        campModalOpen ||
        Boolean(diplomacyFactionId) ||
        Boolean(conquestFaction) ||
        mapOpen ||
        vehicleMenuOpen) &&
      document.pointerLockElement
    ) {
      document.exitPointerLock?.();
    }
  }, [gameState, isHomeVisit, campModalOpen, diplomacyFactionId, conquestFaction, mapOpen, vehicleMenuOpen]);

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
    const isMobileDevice = isMobileOrTouchDevice();
    if (!isSoftwareGl) {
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
    const sampleGroundY = (x: number, z: number, _refY?: number) => groundHeightAt(x, z);
    const activeWaterLevel = WATER_LEVEL;

    const terrain = buildTerrainMesh();
    const water = buildWaterMesh(isSoftwareGl);
    const worldProps = buildWorldProps({ compact: false, includeStaticNest: false });
    scene.add(terrain);
    scene.add(water.mesh);
    scene.add(worldProps.group);

    const applyLiveGraphics = (gfx: GraphicsSettings) => {
      if (!isSoftwareGl) {
        const dpr = Math.max(0.55, Math.min(window.devicePixelRatio || 1, gfx.resolutionScale));
        renderer.setPixelRatio(dpr);
        renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
      }
      const shadowSize = isSoftwareGl
        ? 0
        : isMobileDevice && gfx.shadows === 'high'
          ? 1024
          : computeShadowMapSize(gfx.shadows);
      renderer.shadowMap.enabled = shadowSize > 0;
      sunLight.castShadow = shadowSize > 0;
      if (shadowSize > 0 && sunLight.shadow.mapSize.x !== shadowSize) {
        sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
      scene.environment = gfx.effectsDetail === 'minimal' ? null : envTex;
      worldProps.setDecorVisible(gfx.showFoliageDecor);
    };
    applyLiveGraphicsRef.current = applyLiveGraphics;
    applyLiveGraphics(graphicsSettingsRef.current);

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
      eraResearch: (saveRef.current.eraResearch ?? null) as EraResearchState | null,
      skills: {
        melee: { ...saveRef.current.skills.melee },
        ranged: { ...saveRef.current.skills.ranged },
      },
      timeOfDay: saveRef.current.timeOfDay,
      dayCount: saveRef.current.dayCount,
      squadCommand: saveRef.current.squad.command as SquadCommand,
      gatherFocus: 'all' as GatherFocus,
      gatherMenuOpen: false,
      gatherMenuTimer: 0,
      isGuarding: false,
      guardShield: createGuardShieldState() as GuardShieldState,
      unlockedParts: [...saveRef.current.unlockedParts],
      onRampart: false,
      batteringRam: createInitialBatteringRamState(false, false) as BatteringRamState,
      recruitQueue: [] as RecruitQueueItem[],
      squadFormation: saveRef.current.squad.formation as SquadFormation,
      squadCombatStance: (saveRef.current.squad.combatStance ?? 'melee') as SquadCombatStance,
      tacticalOrder: null as TacticalOrderState | null,
      factions: saveRef.current.factions.map((f) => ({ ...f })) as FactionCampState[],
      activeVehicleId: null as VehicleId | null,
      selectedVehicleId: null as VehicleId | null,
      vehicles: normalizeVehicleFleet(saveRef.current.vehicles) as VehicleFleetState,
      reconCamActive: false,
      pointerLocked: false,
      cursorFree: false,
      killsCount: 0,
      gatheredCount: 0,
      worldEscalationSec: (() => {
        try {
          const raw = window.sessionStorage.getItem('evo_shore_world_escalation_sec_v1');
          const n = raw ? Number(raw) : 0;
          return Number.isFinite(n) && n > 0 ? n : 0;
        } catch {
          return 0;
        }
      })(),
      worldEscalationTier: 0,
      toast: initialToastRef.current ?? null,
      toastTimer: initialToastRef.current ? 6.5 : 0,
      sleepTimer: 0,
      coopResting: false,
      hitstop: 0,
      trauma: 0,
      hitmarkerTimer: 0,
      showVisionRing: false,
      lastTargetId: null as string | null,
      playerPoisonTimer: 0,
      playerPoisonTickCd: 0,
      playerStunTimer: 0,
      playerStunImmunityTimer: 0,
      respawn: createInactiveRespawnState() as PlayerRespawnState,
    };

    let initialToastPendingConsume = Boolean(initialToastRef.current);

    let activeVehicleRig: VehicleRig | null = null;
    let vehicleRamCd = 0;

    const getSquadProg = () => {
      const base = computeEraSquadProgression(state.eraIndex, state.eraSubStage, metricsRef.current.core.leadership);
      const vassalBonus = computeVassalBonusSquadSlots(state.factions);
      return {
        ...base,
        baseMaxSquadSize: base.maxSquadSize,
        vassalBonusSlots: vassalBonus,
        maxSquadSize: base.maxSquadSize + vassalBonus,
      };
    };

    let hudSyncTimer = 1;
    const syncHudQuick = () => {
      hudSyncTimer = 1;
      const ramCarrier = allies.find((a) => a.recruited && a.hasBatteringRam) ?? null;
      const sqProg = getSquadProg();
      liveDnaRef.current = Math.max(0, Math.round(state.dnaPoints));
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
        eraResearch: state.eraResearch ? { ...state.eraResearch } : null,
        playerLevel: progressionRef.current.level,
        playerXp: progressionRef.current.xp,
        playerNextXp: progressionRef.current.nextXp,
        unspentStatPoints: progressionRef.current.unspentStatPoints,
        timeOfDay: state.timeOfDay,
        dayCount: state.dayCount,
        onRampart: state.onRampart,
        activeVehicleId: state.activeVehicleId,
        selectedVehicleId: state.selectedVehicleId,
        vehicles: { ...state.vehicles },
        reconCamActive: state.reconCamActive,
        pointerLocked: state.pointerLocked,
        cursorFree: state.cursorFree,
        toast: state.toast,
        isGuarding: state.isGuarding,
        guardActiveSec: state.guardShield.activeRemainingSec,
        guardCooldownSec: state.guardShield.cooldownRemainingSec,
        squadCommand: state.squadCommand,
        gatherFocus: state.gatherFocus,
        gatherMenuOpen: false,
        squadFormation: state.squadFormation,
        squadCombatStance: state.squadCombatStance,
        worldEscalationTier: state.worldEscalationTier,
        tacticalOrder: state.tacticalOrder ? { ...state.tacticalOrder } : null,
        squadMembers: allies.map((a) => ({
          id: a.id,
          name: a.name,
          role: a.role,
          originFactionId: a.originFactionId,
          vassalFactionId: a.vassalFactionId,
          recruited: a.recruited,
          isCommander: a.isCommander,
          customColor: a.customColor,
          upgradeTier: a.upgradeTier,
          reviveTimer: a.reviveTimer > 0 ? Math.ceil(a.reviveTimer) : 0,
          carryingKind: a.carrying?.lastKind ?? null,
          carryingCount: a.carrying?.totalUnits ?? 0,
          level: a.level,
          xp: a.xp,
          nextXp: a.nextXp,
          hp: Math.round(a.hp),
          maxHp: a.maxHp,
        })),
        recruitedCount: allies.filter((a) => a.recruited).length,
        maxSquadSize: sqProg.maxSquadSize,
        hasCityGuard: sqProg.hasCityGuard,
        cityGuardLevel,
        cityGuardHp: Math.round(cityGuardActor?.hp ?? computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult)),
        cityGuardMaxHp: cityGuardActor?.maxHp ?? computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult),
        squadUnlockHint: sqProg.nextUnlockHint,
        recruitQueue: state.recruitQueue.map((q) => ({ ...q })),
        hasBatteringRam: state.batteringRam.crafted,
        batteringRamEquipped: state.batteringRam.equippedOnCommander,
        batteringRamCraftRemaining: Math.ceil(state.batteringRam.craftingRemaining),
        batteringRamCarrierName: ramCarrier?.name ?? null,
        pendingConquestFactionId:
          state.factions.find((f) => {
            if (f.relation === 'destroyed' || f.id === homeSettlementId) return false;
            const fs = factionSettlements.get(f.id);
            return Boolean(fs?.walls.find((w) => w.isMainHall)?.destroyed);
          })?.id ?? null,
        equippedMeleeId: state.skills.melee.equippedWeaponId,
        equippedRangedId: state.skills.ranged.equippedWeaponId,
        autoAimEnabled: autoAimEnabledRef.current,
        playerPoisonTimer: state.playerPoisonTimer,
        playerStunTimer: state.playerStunTimer,
        isRespawning: state.respawn.active,
        respawnRemainingSec: state.respawn.remainingSec,
        respawnTotalSec: state.respawn.totalSec,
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

    const rebuildPlayerSettlement = (
      eraIdx: EraIndex,
      subStage: EraSubStage = state.eraSubStage,
      colors?: { primary: string; secondary: string }
    ) => {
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
        primaryColor: colors?.primary ?? saveRef.current.palette.primary,
        secondaryColor: colors?.secondary ?? saveRef.current.palette.secondary,
        includeShorePier: true,
        isSoftwareGl,
      });
      scene.add(playerSettlement.group);
      refreshWallCache();
    };
    rebuildPlayerSettlement(state.eraIndex, state.eraSubStage);

    const rebuildFactionSettlement = (
      faction: FactionCampState,
      override?: { eraIndex?: EraIndex; subStage?: EraSubStage; primaryColor?: string; secondaryColor?: string }
    ) => {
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
        eraIndex: override?.eraIndex ?? faction.eraIndex,
        subStage: override?.subStage ?? faction.eraSubStage ?? 0,
        primaryColor:
          override?.primaryColor ?? (isPlayerFlag ? saveRef.current.palette.primary : faction.primaryColor),
        secondaryColor:
          override?.secondaryColor ?? (isPlayerFlag ? saveRef.current.palette.secondary : faction.secondaryColor),
        includeShorePier: faction.id === 'neutral_trade',
        isSoftwareGl,
        scale: faction.settlementScale ?? 0.95,
      });
      scene.add(built.group);
      if (faction.relation === 'destroyed') {
        const hallWall = built.walls.find((w) => w.isMainHall);
        if (hallWall) {
          built.damageWall(hallWall.id, hallWall.maxHp + 100);
        }
      }
      factionSettlements.set(faction.id, built);
      refreshWallCache();
    };

    const rebuildSettlementVisualById = (
      sid: PlayableSettlementId,
      eraIdx: EraIndex,
      subStage: EraSubStage,
      primaryColor: string,
      secondaryColor: string
    ) => {
      if (sid === 'player') {
        rebuildPlayerSettlement(eraIdx, subStage, { primary: primaryColor, secondary: secondaryColor });
        return;
      }
      const fac = state.factions.find((f) => f.id === sid);
      if (!fac) return;
      fac.eraIndex = eraIdx;
      fac.eraSubStage = subStage;
      rebuildFactionSettlement(fac, {
        eraIndex: eraIdx,
        subStage,
        primaryColor,
        secondaryColor,
      });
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

    // Active home settlement (supports dynamically claiming ANY of the 5 island settlements in Co-op!)
    const activeCoop = coopSessionRef.current;
    let homeSettlementId: PlayableSettlementId =
      mqttSettlementIdRef.current ?? activeCoop?.settlementId ?? 'player';
    let homeSlot = getSettlementSlot(homeSettlementId);
    const homeCampPos = new THREE.Vector3(
      homeSettlementId === 'player' ? NEST_POS.x : homeSlot.posX,
      0,
      homeSettlementId === 'player' ? NEST_POS.z : homeSlot.posZ
    );
    homeCampPos.y = sampleGroundY(homeCampPos.x, homeCampPos.z, homeCampPos.y);

    // If playing as one of the 4 biome settlements in Co-op, make that tribe allied/owned by this player!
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
    const createPlayerRigInstance = () => {
      const resolvedPal = syncPaletteWithAppearance(
        saveRef.current.palette,
        normalizeAppearance(saveRef.current.appearance, saveRef.current.palette)
      );
      return buildCreatureRig(resolvedPal, saveRef.current.parts, {
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
        meleeWeaponId: state.skills.melee.equippedWeaponId,
        rangedWeaponId: state.skills.ranged.equippedWeaponId,
        eraGearIndex: state.eraIndex,
        posture: saveRef.current.posture ?? 'aquatic',
        bodyPose: playerBodyPose,
      });
    };
    let playerRig = createPlayerRigInstance();
    const rebuildPlayerRig = () => {
      scene.remove(playerRig.root);
      playerRig.dispose();
      playerRig = createPlayerRigInstance();
      playerRig.root.position.copy(playerPos);
      playerRig.root.rotation.y = playerYaw;
      scene.add(playerRig.root);
    };
    const spawnX = homeSettlementId !== 'player' ? homeSlot.posX - 11 : PLAYER_SPAWN_POS.x;
    const spawnZ = homeSettlementId !== 'player' ? homeSlot.posZ + 11 : PLAYER_SPAWN_POS.z;
    const playerPos = new THREE.Vector3(spawnX, sampleGroundY(spawnX, spawnZ), spawnZ);
    const playerVel = new THREE.Vector3();
    let playerYaw = -1.12 + Math.PI;
    let camYaw = -1.12;
    let prevPlayerYawForBank = playerYaw;
    let playerTurnBank = 0;
    let playerWalkPhase = 0;
    let isGrounded = true;
    let coyoteTimer = 0;
    let jumpBuffer = 0;
    let doubleJumpAvailable = false;
    let flightExhausted = false;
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
    let aimBlend = 0;
    const AIM_RETICLE_NDC_Y = 0.16; // Matches elevated crosshair at top: 42% (right above character's head)
    let stepTimer = 0;

    playerRig.root.position.copy(playerPos);
    playerRig.root.rotation.y = playerYaw;
    scene.add(playerRig.root);

    // 3D Tactical Order Beacon (F1 Focus / F2 Hold & Guard / F3 Assault)
    const tacticalMarkerGroup = new THREE.Group();
    const tacRingGeo = new THREE.RingGeometry(1.15, 1.55, 28);
    const tacRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tacRingMesh = new THREE.Mesh(tacRingGeo, tacRingMat);
    tacRingMesh.rotation.x = -Math.PI / 2;
    tacRingMesh.position.y = 0.14;
    tacticalMarkerGroup.add(tacRingMesh);

    const tacBeamGeo = new THREE.CylinderGeometry(0.12, 0.42, 7.5, 10, 1, true);
    const tacBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tacBeamMesh = new THREE.Mesh(tacBeamGeo, tacBeamMat);
    tacBeamMesh.position.y = 3.8;
    tacticalMarkerGroup.add(tacBeamMesh);

    const tacDiamondGeo = new THREE.OctahedronGeometry(0.45, 0);
    const tacDiamondMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.5,
    });
    const tacDiamondMesh = new THREE.Mesh(tacDiamondGeo, tacDiamondMat);
    tacDiamondMesh.position.y = 2.4;
    tacticalMarkerGroup.add(tacDiamondMesh);
    tacticalMarkerGroup.visible = false;
    scene.add(tacticalMarkerGroup);

    // 3D Active Guard Shield Aura (visible while holding X)
    const guardShieldGroup = new THREE.Group();
    const shieldDomeMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.28,
      roughness: 0.15,
      metalness: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shieldDomeMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), shieldDomeMat);
    shieldDomeMesh.position.y = 1.05;
    guardShieldGroup.add(shieldDomeMesh);
    const shieldRingMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shieldRingMesh = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.56, 24), shieldRingMat);
    shieldRingMesh.rotation.x = -Math.PI / 2;
    shieldRingMesh.position.y = 0.18;
    guardShieldGroup.add(shieldRingMesh);
    guardShieldGroup.visible = false;
    scene.add(guardShieldGroup);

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

    // 5 Colossal World Bosses + Ancient POI Shrines (guarding rare epic body-part trophies!)
    interface PoiShrineVisual {
      bossId: string;
      group: THREE.Group;
      crystal: THREE.Mesh;
      beacon: THREE.Mesh;
      beaconMat: THREE.MeshBasicMaterial;
      baseY: number;
    }
    interface BossLootDrop {
      id: string;
      bossId: string;
      bossName: string;
      partId: string;
      partLabel: string;
      pos: THREE.Vector3;
      group: THREE.Group;
      orb: THREE.Mesh;
      ring: THREE.Mesh;
      collected: boolean;
    }
    const poiShrines: PoiShrineVisual[] = [];
    const bossLootDrops: BossLootDrop[] = [];

    const bossEntries: BossEntry[] = BOSS_DEFINITIONS.map((def) => {
      const bState = createInitialBossState(def);
      const rig = buildBossRig(def);
      scene.add(rig.root);
      scene.add(rig.telegraphGroup);
      rig.update(bState, 0, 0.016);

      // Build distinctive Point of Interest Shrine + Sky Beacon at each boss's lair
      const shrineGroup = new THREE.Group();
      const baseGround = groundHeightAt(def.homeX, def.homeZ);
      const shrineY = def.isAquatic ? WATER_LEVEL - 0.15 : baseGround;
      shrineGroup.position.set(def.homeX, shrineY, def.homeZ);

      const stoneMat = new THREE.MeshStandardMaterial({
        color: def.isAquatic ? '#1e3a5f' : '#475569',
        roughness: 0.85,
        metalness: 0.15,
      });
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.1, 0.7, 8), stoneMat);
      dais.position.y = 0.3;
      shrineGroup.add(dais);

      for (let pi = 0; pi < 4; pi++) {
        const ang = (pi / 4) * Math.PI * 2 + Math.PI / 4;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 0.65), stoneMat);
        pillar.position.set(Math.cos(ang) * 3.1, 1.75, Math.sin(ang) * 3.1);
        pillar.rotation.y = ang;
        shrineGroup.add(pillar);
      }

      const crystalMat = new THREE.MeshStandardMaterial({
        color: def.accentColor,
        emissive: def.accentColor,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.4,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), crystalMat);
      crystal.position.y = 2.6;
      shrineGroup.add(crystal);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: def.accentColor,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, 34, 12, 1, true), beaconMat);
      beacon.position.y = 17.2;
      shrineGroup.add(beacon);

      scene.add(shrineGroup);
      poiShrines.push({
        bossId: def.id,
        group: shrineGroup,
        crystal,
        beacon,
        beaconMat,
        baseY: shrineY,
      });

      return { state: bState, rig };
    });

    const spawnBossTrophyDrop = (def: (typeof BOSS_DEFINITIONS)[number], x: number, z: number) => {
      const dropGroup = new THREE.Group();
      const gy = def.isAquatic ? WATER_LEVEL + 0.65 : groundHeightAt(x, z) + 0.25;
      dropGroup.position.set(x, gy, z);

      const orbMat = new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: def.accentColor,
        emissiveIntensity: 1.25,
        roughness: 0.15,
        metalness: 0.65,
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), orbMat);
      orb.position.y = 1.15;
      dropGroup.add(orb);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.45, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25;
      dropGroup.add(ring);

      const pillarMat = new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.85, 22, 10, 1, true), pillarMat);
      pillar.position.y = 11.2;
      dropGroup.add(pillar);

      scene.add(dropGroup);
      bossLootDrops.push({
        id: `drop_${def.id}_${Date.now()}`,
        bossId: def.id,
        bossName: def.name,
        partId: def.dropPartId,
        partLabel: def.dropPartLabel,
        pos: new THREE.Vector3(x, gy, z),
        group: dropGroup,
        orb,
        ring,
        collected: false,
      });
    };

    const collectBossTrophyDrop = (drop: BossLootDrop) => {
      if (drop.collected) return;
      drop.collected = true;
      drop.group.visible = false;
      scene.remove(drop.group);
      const alreadyOwned = state.unlockedParts.includes(drop.partId);
      if (!alreadyOwned) {
        state.unlockedParts = Array.from(new Set([...state.unlockedParts, drop.partId]));
        saveRef.current = {
          ...saveRef.current,
          unlockedParts: [...state.unlockedParts],
        };
        saveCreatureToStorage(buildCurrentSave());
        soundEngine.play('dna');
        soundEngine.play('horn');
        spawnParticles(drop.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 34, '#fde047', 6.8, 1.5);
        const droppedDef = PARTS_BY_ID[drop.partId];
        if (droppedDef && isPartEraLocked(droppedDef, state.eraIndex)) {
          showToast(
            `🏆 Трофей босса! Чертёж «${drop.partLabel}» получен бесплатно — надеть можно с Эпохи ${droppedDef.eraRequired}.`,
            6.2
          );
        } else {
          showToast(
            `🏆 Трофей босса! Открыта редкая деталь «${drop.partLabel}» (бесплатно в редакторе)!`,
            5.6
          );
        }
      } else {
        state.dnaPoints += 120;
        soundEngine.play('dna');
        spawnParticles(drop.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 24, '#38bdf8', 5.8, 1.2);
        showToast(`🏆 Повторный трофей «${drop.partLabel}» переработан: +120 ДНК!`, 4.4);
      }
      syncHudQuick();
    };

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
    let activeRaidTactic: RaidTacticKind | null = null;
    let raidSeqCounter = 0;
    let activeWorldEvent: WorldEventState | null = null;
    let activeWorldEventRig: WorldEventRig | null = null;
    let worldEventTimer = 0;
    let worldEventSeq = 0;
    let lastWorldEventKind: WorldEventKind | null = null;

    // Lightweight 3D visual badges for Upgrade Tiers (0..3) and Commander Crown/Aura
    const buildRankVisualsMesh = (
      visualTier: 0 | 1 | 2 | 3,
      isCommander: boolean,
      accentHex: string
    ): THREE.Group | null => {
      if (visualTier <= 0 && !isCommander) return null;
      const g = new THREE.Group();
      const armorColor =
        visualTier >= 3 ? '#facc15' : visualTier === 2 ? '#cbd5e1' : '#b45309';
      const armorMat = new THREE.MeshStandardMaterial({
        color: armorColor,
        metalness: visualTier >= 2 ? 0.65 : 0.4,
        roughness: 0.35,
      });

      if (visualTier >= 1) {
        // Visible shoulder pauldrons
        const pauldronGeo = new THREE.BoxGeometry(0.24, 0.14, 0.28);
        const leftP = new THREE.Mesh(pauldronGeo, armorMat);
        leftP.position.set(-0.44, 1.05, 0.08);
        leftP.rotation.z = 0.28;
        const rightP = new THREE.Mesh(pauldronGeo, armorMat);
        rightP.position.set(0.44, 1.05, 0.08);
        rightP.rotation.z = -0.28;
        g.add(leftP, rightP);
      }
      if (visualTier >= 2) {
        // Spiked shoulder crests + back medallion
        const spikeGeo = new THREE.ConeGeometry(0.06, 0.24, 5);
        const sL = new THREE.Mesh(spikeGeo, armorMat);
        sL.position.set(-0.48, 1.22, 0.08);
        sL.rotation.z = 0.35;
        const sR = new THREE.Mesh(spikeGeo, armorMat);
        sR.position.set(0.48, 1.22, 0.08);
        sR.rotation.z = -0.35;
        const backPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), armorMat);
        backPlate.position.set(0, 1.12, -0.36);
        g.add(sL, sR, backPlate);
      }
      if (visualTier >= 3) {
        // Golden crest horns
        const crownMat = new THREE.MeshStandardMaterial({
          color: '#fde047',
          emissive: '#ca8a04',
          emissiveIntensity: 0.35,
          metalness: 0.75,
          roughness: 0.25,
        });
        const hornGeo = new THREE.ConeGeometry(0.055, 0.26, 6);
        for (const ox of [-0.14, 0, 0.14]) {
          const h = new THREE.Mesh(hornGeo, crownMat);
          h.position.set(ox, 1.72 + (ox === 0 ? 0.06 : 0), 0.18);
          h.rotation.z = -ox * 1.4;
          g.add(h);
        }
      }
      if (isCommander) {
        // Distinctive Commander Crown Plume + Colored Ground Ring
        const accentMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.38,
          roughness: 0.35,
          metalness: 0.35,
        });
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), accentMat);
        plume.position.set(0, 1.88, 0.1);
        plume.rotation.x = -0.25;
        const diadem = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.04, 6, 14),
          new THREE.MeshStandardMaterial({ color: '#fde047', metalness: 0.8, roughness: 0.2 })
        );
        diadem.position.set(0, 1.66, 0.14);
        diadem.rotation.x = Math.PI / 2;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.72, 0.88, 24),
          new THREE.MeshBasicMaterial({
            color: accentHex,
            transparent: true,
            opacity: 0.62,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        g.add(plume, diadem, ring);
      }
      return g;
    };

    const buildCarriedResourceMesh = (kind: 'wood' | 'stone' | 'ore' | 'fruit' | 'pearl'): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(0, 0.92, 0.56);
      if (kind === 'wood') {
        const logMat = new THREE.MeshStandardMaterial({ color: '#7c4a21', roughness: 0.88 });
        const logGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.68, 7);
        logGeo.rotateZ(Math.PI / 2);
        const l1 = new THREE.Mesh(logGeo, logMat);
        const l2 = new THREE.Mesh(logGeo, logMat);
        l2.position.set(0, 0.12, -0.05);
        g.add(l1, l2);
      } else if (kind === 'stone') {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
        );
        g.add(rock);
      } else if (kind === 'ore') {
        const chunk = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.23, 0),
          new THREE.MeshStandardMaterial({ color: '#232934', roughness: 0.68, metalness: 0.3 })
        );
        const rustVein = new THREE.Mesh(
          new THREE.ConeGeometry(0.09, 0.24, 5),
          new THREE.MeshStandardMaterial({ color: '#cf5c24', emissive: '#6e2508', emissiveIntensity: 0.25, metalness: 0.82, roughness: 0.26 })
        );
        rustVein.position.set(0.12, 0.08, 0.08);
        const steelVein = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshStandardMaterial({ color: '#e2eaf5', metalness: 0.92, roughness: 0.18 })
        );
        steelVein.position.set(-0.1, 0.1, -0.06);
        g.add(chunk, rustVein, steelVein);
      } else if (kind === 'pearl') {
        const pearl = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          new THREE.MeshStandardMaterial({
            color: '#fff5ff',
            emissive: '#e9d5ff',
            emissiveIntensity: 0.7,
            roughness: 0.14,
            metalness: 0.3,
          })
        );
        g.add(pearl);
      } else {
        const berryMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
        for (const [bx, by, bz] of [[-0.1, 0, 0], [0.1, 0.04, 0.03], [0, 0.12, -0.04]] as const) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), berryMat);
          b.position.set(bx, by, bz);
          g.add(b);
        }
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.04, 0.12),
          new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 })
        );
        leaf.position.set(0, 0.22, 0);
        g.add(leaf);
      }
      return g;
    };

    const setAllyCarryVisual = (ally: AllyActor, payload: AllyCarrySatchel | null) => {
      if (ally.carryMesh) {
        ally.rig.root.remove(ally.carryMesh);
        ally.carryMesh = null;
      }
      ally.carrying = payload;
      if (payload && payload.totalUnits > 0) {
        const mesh = buildCarriedResourceMesh(payload.lastKind);
        ally.rig.root.add(mesh);
        ally.carryMesh = mesh;
      }
    };

    const applyAllyRankVisuals = (ally: AllyActor) => {
      if (ally.rankMesh) {
        ally.rig.root.remove(ally.rankMesh);
        ally.rankMesh = null;
      }
      const vTier = getAllyVisualTier(ally.level, ally.upgradeTier);
      const accent = ally.customColor || saveRef.current.palette.primary;
      const mesh = buildRankVisualsMesh(vTier, Boolean(ally.isCommander), accent);
      if (mesh) {
        ally.rig.root.add(mesh);
        ally.rankMesh = mesh;
      }
      const originFac = ally.originFactionId
        ? state.factions.find((f) => f.id === ally.originFactionId) ?? null
        : null;
      const classScale = getSquadClassScale(ally.role, Boolean(ally.isCommander));
      const baseScale = originFac
        ? classScale * (0.94 + Math.min(0.12, Math.max(-0.08, (originFac.warriorScale - 1) * 0.45)))
        : classScale;
      const tierScale = 1 + vTier * 0.035;
      ally.rig.root.scale.setScalar(baseScale * tierScale);
    };

    // Build Allied Squad (supports Commander, regular allies, AND neighboring tribe mercenaries!)
    const buildAllyActor = (m: CreatureSaveData['squad']['members'][number], idx: number): AllyActor => {
      const eraDef = getEraDefinition(state.eraIndex);
      const originFac = m.originFactionId
        ? state.factions.find((f) => f.id === m.originFactionId) ?? null
        : null;
      const customAccent = m.customColor;
      const paletteForAlly = originFac
        ? {
            primary: originFac.primaryColor,
            secondary: originFac.secondaryColor,
            patternColor: originFac.secondaryColor,
            belly: '#f3dec0',
            limbs: originFac.secondaryColor,
            eyeIris: '#38bdf8',
            pattern: factionPatternForStyle(originFac.weaponStyle),
            eyeStyle: originFac.disposition === 'aggressive' ? ('slit' as const) : ('round' as const),
          }
        : customAccent
          ? {
              ...saveRef.current.palette,
              primary: customAccent,
              limbs: customAccent,
            }
          : saveRef.current.palette;
      const meleeW = originFac
        ? factionWeaponForStyle(originFac.weaponStyle, Math.max(state.eraIndex, originFac.eraIndex) as EraIndex)
        : eraDef.unlockedMeleeWeaponId;
      const rangedW = originFac
        ? factionRangedForStyle(originFac.weaponStyle, Math.max(state.eraIndex, originFac.eraIndex) as EraIndex)
        : eraDef.unlockedRangedWeaponId;

      const initialRanged = m.role === 'archer' || m.role === 'flier' || state.squadCombatStance === 'ranged';
      const rig = buildCreatureRig(paletteForAlly, saveRef.current.parts, {
        maxAnisotropy: 2,
        meleeWeaponId: initialRanged ? 'melee_claws' : meleeW,
        rangedWeaponId: initialRanged ? rangedW : undefined,
        eraGearIndex: state.eraIndex,
        squadRole: m.role,
        factionBannerColor: m.isCommander ? customAccent || '#f59e0b' : originFac?.primaryColor,
        posture: saveRef.current.posture ?? 'aquatic',
        bodyPose: playerBodyPose,
      });
      const angle = (idx / 6) * Math.PI * 2 + 0.5;
      const offset = new THREE.Vector3(Math.cos(angle) * 4.5, 0, Math.sin(angle) * 4.5);
      const ax = homeCampPos.x + offset.x;
      const az = homeCampPos.z + offset.z;
      const classMult = getSquadClassMultipliers(m.role);
      const allyStartFloor = sampleGroundY(ax, az, playerPos.y);
      const startY = classMult.isFlying
        ? Math.max(allyStartFloor, activeWaterLevel) + classMult.flightAltitude
        : allyStartFloor;
      const pos = new THREE.Vector3(ax, startY, az);
      rig.root.position.copy(pos);
      scene.add(rig.root);

      const maxLvlCap = getAllyMaxLevel(Boolean(m.isCommander));
      const clampedLvl = Math.max(1, Math.min(maxLvlCap, Math.floor(m.level || 1)));
      const upgradeTier = Math.max(0, Math.min(3, Math.floor(m.upgradeTier ?? getAllyVisualTier(clampedLvl, 0))));
      const calcMaxHp = computeAllyMaxHp(clampedLvl, state.eraIndex, m.role, {
        isCommander: Boolean(m.isCommander),
        upgradeTier,
        isMercenary: Boolean(originFac),
        leadershipHpMult: metricsRef.current.derived.squadHpMult,
      });
      const reviveTimer = m.isCommander && (m.reviveTimer ?? 0) > 0 ? m.reviveTimer ?? 0 : 0;
      const actor: AllyActor = {
        id: m.id,
        name: m.name,
        role: m.role,
        originFactionId: m.originFactionId,
        vassalFactionId: m.vassalFactionId,
        recruited: m.recruited,
        isCommander: Boolean(m.isCommander),
        customColor: customAccent,
        upgradeTier,
        reviveTimer,
        carrying: null,
        carryMesh: null,
        rankMesh: null,
        level: clampedLvl,
        xp: m.xp,
        nextXp: Math.max(computeAllyNextXp(clampedLvl), m.nextXp || 90),
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: -1.4,
        walkPhase: idx * 1.3,
        hp: reviveTimer > 0 ? 0 : Math.min(calcMaxHp, Math.max(15, m.hp || calcMaxHp)),
        maxHp: calcMaxHp,
        hunger: 100,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        healRegenTimer: 0,
        gatherTimer: 3 + idx * 1.5,
        homeOffset: offset,
      };
      applyAllyRankVisuals(actor);
      if (reviveTimer > 0) actor.rig.root.visible = false;
      return actor;
    };

    const allies: AllyActor[] = saveRef.current.squad.members.map((m, idx) => buildAllyActor(m, idx));

    let simElapsedSec = 0;
    let playerCityDefenseLastTrigger = -999;
    let cityGuardLevel = Math.max(1, Math.min(MAX_ALLY_LEVEL, Math.floor(saveRef.current.cityGuardLevel ?? 1)));

    // Autonomous City Guard («Страж города») — unlocks at Era 0★ (first progression) and scales up to Lv 20!
    let cityGuardActor: {
      rig: CreatureRig;
      pos: THREE.Vector3;
      yaw: number;
      walkPhase: number;
      level: number;
      xp: number;
      nextXp: number;
      hp: number;
      maxHp: number;
      alive: boolean;
      respawnTimer: number;
      attackCd: number;
      attackAnim: number;
      hitFlash: number;
      eraBuilt: EraIndex;
    } | null = null;

    const syncCityGuard = () => {
      const shouldHaveGuard = getSquadProg().hasCityGuard;
      if (!shouldHaveGuard) {
        if (cityGuardActor) {
          scene.remove(cityGuardActor.rig.root);
          cityGuardActor.rig.dispose();
          cityGuardActor = null;
        }
        return;
      }
      if (cityGuardActor && cityGuardActor.eraBuilt === state.eraIndex) {
        const nextMax = computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult);
        cityGuardActor.level = cityGuardLevel;
        if (cityGuardActor.maxHp !== nextMax) {
          const ratio = cityGuardActor.maxHp > 0 ? cityGuardActor.hp / cityGuardActor.maxHp : 1;
          cityGuardActor.maxHp = nextMax;
          cityGuardActor.hp = Math.max(25, Math.round(nextMax * ratio));
        }
        return;
      }
      const prevHpRatio = cityGuardActor && cityGuardActor.maxHp > 0 ? cityGuardActor.hp / cityGuardActor.maxHp : 1;
      const prevXp = cityGuardActor?.xp ?? 0;
      if (cityGuardActor) {
        scene.remove(cityGuardActor.rig.root);
        cityGuardActor.rig.dispose();
      }
      const eraDef = getEraDefinition(state.eraIndex);
      const guardRig = buildCreatureRig(
        {
          ...saveRef.current.palette,
          secondary: '#fbbf24',
        },
        saveRef.current.parts,
        {
          maxAnisotropy: 2,
          meleeWeaponId: eraDef.unlockedMeleeWeaponId,
          eraGearIndex: state.eraIndex,
          squadRole: 'guardian',
          factionBannerColor: saveRef.current.palette.primary,
          posture: saveRef.current.posture ?? 'aquatic',
          bodyPose: playerBodyPose,
        }
      );
      const guardTier = getAllyVisualTier(cityGuardLevel, 0);
      const badge = buildRankVisualsMesh(Math.max(1, guardTier) as 0 | 1 | 2 | 3, false, '#38bdf8');
      if (badge) guardRig.root.add(badge);
      guardRig.root.scale.setScalar(1.02 + Math.min(0.28, (cityGuardLevel - 1) * 0.015));
      const gx = homeCampPos.x - 4.2;
      const gz = homeCampPos.z + 2.4;
      const gPos = new THREE.Vector3(gx, groundHeightAt(gx, gz), gz);
      guardRig.root.position.copy(gPos);
      scene.add(guardRig.root);
      const maxHp = computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult);
      cityGuardActor = {
        rig: guardRig,
        pos: gPos,
        yaw: -Math.PI / 2,
        walkPhase: 0,
        level: cityGuardLevel,
        xp: prevXp,
        nextXp: computeAllyNextXp(cityGuardLevel),
        hp: Math.max(25, Math.round(maxHp * prevHpRatio)),
        maxHp,
        alive: true,
        respawnTimer: 0,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        eraBuilt: state.eraIndex,
      };
    };
    syncCityGuard();

    let droppedRamProp: THREE.Group | null = null;
    const clearDroppedRamProp = () => {
      if (droppedRamProp) {
        scene.remove(droppedRamProp);
        droppedRamProp = null;
      }
    };

    const dropRamPropAt = (pos: THREE.Vector3, yaw: number) => {
      clearDroppedRamProp();
      const prop = buildBatteringRamMesh();
      prop.position.set(pos.x, groundHeightAt(pos.x, pos.z) + 0.34, pos.z);
      prop.rotation.set(0, yaw, 0.08);
      scene.add(prop);
      droppedRamProp = prop;
    };

    const getAliveCommander = (): AllyActor | null =>
      allies.find((a) => a.recruited && a.isCommander && a.reviveTimer <= 0) ?? null;

    // Battering Ram can ONLY be carried by the player's Commander («Полководец»)!
    const syncCommanderBatteringRamMesh = (dropAtCommander = false) => {
      const cmd = getAliveCommander();
      for (const a of allies) {
        if (a.ramMesh) {
          a.rig.root.remove(a.ramMesh);
          a.ramMesh = null;
        }
        a.hasBatteringRam = false;
      }
      if (state.batteringRam.crafted && state.batteringRam.equippedOnCommander && cmd) {
        clearDroppedRamProp();
        const ram = buildBatteringRamMesh();
        cmd.rig.root.add(ram);
        cmd.ramMesh = ram;
        cmd.hasBatteringRam = true;
      } else if (dropAtCommander && cmd && state.batteringRam.crafted) {
        dropRamPropAt(cmd.pos, cmd.yaw);
      }
    };

    // Timed bot training queue so enemy bot settlements ALSO train warriors (60s guard, 45s infantry/archer, 30s gatherer)
    const botTrainingQueue: {
      factionId: FactionId;
      role: SquadClass;
      remainingSeconds: number;
      isRaider: boolean;
      raidTargetId?: 'player' | FactionId;
      raidTactic?: RaidTacticKind;
      isRaidCaptain?: boolean;
      flankSign?: -1 | 1;
      isVassalHelper?: boolean;
    }[] = [];

    const queueBotWarriorTraining = (
      factionId: FactionId,
      role: SquadClass,
      opts?: {
        isRaider?: boolean;
        raidTargetId?: 'player' | FactionId;
        raidTactic?: RaidTacticKind;
        isRaidCaptain?: boolean;
        flankSign?: -1 | 1;
        isVassalHelper?: boolean;
      }
    ) => {
      const activeQueuedForFaction = botTrainingQueue.filter((q) => q.factionId === factionId).length;
      if (activeQueuedForFaction >= 5) return;
      botTrainingQueue.push({
        factionId,
        role,
        remainingSeconds: getUnitTrainingDurationSeconds(role),
        isRaider: Boolean(opts?.isRaider),
        raidTargetId: opts?.raidTargetId,
        raidTactic: opts?.raidTactic,
        isRaidCaptain: Boolean(opts?.isRaidCaptain),
        flankSign: opts?.flankSign,
        isVassalHelper: Boolean(opts?.isVassalHelper),
      });
    };

    const getSettlementPerimeterZones = (): SettlementPerimeterZone[] => {
      const zones: SettlementPerimeterZone[] = [];
      for (const f of state.factions) {
        if (f.relation === 'destroyed') continue;
        const spec = getSettlementRingSpec(f.eraIndex, f.eraSubStage ?? 0);
        const sc = f.settlementScale ?? 0.95;
        zones.push({
          ownerId: f.id,
          centerX: f.posX,
          centerZ: f.posZ,
          wallRadius: spec.wallRadius * sc,
          wallHeight: spec.wallHeight * sc,
        });
      }
      return zones;
    };

    const getHumanCityExclusionZones = (): PlayerCityExclusionZone[] => {
      const zones: PlayerCityExclusionZone[] = [];
      const seen = new Set<PlayableSettlementId>();

      const ownSpec = getSettlementRingSpec(state.eraIndex, state.eraSubStage ?? 0);
      const ownFac =
        homeSettlementId !== 'player'
          ? state.factions.find((f) => f.id === homeSettlementId) ?? null
          : null;
      const ownScale = ownFac ? ownFac.settlementScale ?? 0.95 : 1.0;
      zones.push({
        centerX: homeCampPos.x,
        centerZ: homeCampPos.z,
        radius: (ownSpec.wallRadius + ownSpec.wallDepth * 0.5) * ownScale + WILD_CITY_PERIMETER_BUFFER_M,
      });
      seen.add(homeSettlementId);

      if (activeMqtt) {
        for (const rec of activeMqtt.getSettlements()) {
          if (!rec.ownerId || seen.has(rec.id)) continue;
          seen.add(rec.id);
          const sub: EraSubStage = rec.eraSubStage === 1 ? 1 : 0;
          const spec = getSettlementRingSpec(rec.eraIndex, sub);
          if (rec.id === 'player') {
            zones.push({
              centerX: NEST_POS.x,
              centerZ: NEST_POS.z,
              radius: spec.wallRadius + spec.wallDepth * 0.5 + WILD_CITY_PERIMETER_BUFFER_M,
            });
          } else {
            const fac = state.factions.find((f) => f.id === rec.id);
            const slot = getSettlementSlot(rec.id);
            const sc = fac?.settlementScale ?? 0.95;
            zones.push({
              centerX: fac ? fac.posX : slot.posX,
              centerZ: fac ? fac.posZ : slot.posZ,
              radius: (spec.wallRadius + spec.wallDepth * 0.5) * sc + WILD_CITY_PERIMETER_BUFFER_M,
            });
          }
        }
      }

      return zones;
    };

    const isFactionMainHallDestroyed = (factionId: FactionId): boolean => {
      const fs = factionSettlements.get(factionId);
      return Boolean(fs?.walls.find((w) => w.isMainHall)?.destroyed);
    };
    let gateBlockedToastCd = 0;
    const settlementLastAttackedSec = new Map<string, number>();

    const rebuildSingleAllyRig = (a: AllyActor) => {
      const eraDef = getEraDefinition(state.eraIndex);
      const oldPos = a.pos.clone();
      const wasRamCarrier = Boolean(a.hasBatteringRam);
      const prevCarry = a.carrying;
      scene.remove(a.rig.root);
      a.rig.dispose();
      a.ramMesh = null;
      a.carryMesh = null;
      a.rankMesh = null;
      const originFac = a.originFactionId
        ? state.factions.find((f) => f.id === a.originFactionId) ?? null
        : null;
      const paletteForAlly = originFac
        ? {
            primary: originFac.primaryColor,
            secondary: originFac.secondaryColor,
            patternColor: originFac.secondaryColor,
            belly: '#f3dec0',
            limbs: originFac.secondaryColor,
            eyeIris: '#38bdf8',
            pattern: factionPatternForStyle(originFac.weaponStyle),
            eyeStyle: originFac.disposition === 'aggressive' ? ('slit' as const) : ('round' as const),
          }
        : a.customColor
          ? {
              ...saveRef.current.palette,
              primary: a.customColor,
              limbs: a.customColor,
            }
          : saveRef.current.palette;
      const allyWantsRanged = a.role === 'flier' || a.role === 'archer' || state.squadCombatStance === 'ranged';
      a.rig = buildCreatureRig(paletteForAlly, saveRef.current.parts, {
        maxAnisotropy: 2,
        meleeWeaponId: allyWantsRanged ? 'melee_claws' : eraDef.unlockedMeleeWeaponId,
        rangedWeaponId: allyWantsRanged ? eraDef.unlockedRangedWeaponId : undefined,
        eraGearIndex: state.eraIndex,
        squadRole: a.role,
        factionBannerColor: a.isCommander ? a.customColor || '#f59e0b' : originFac?.primaryColor,
        posture: saveRef.current.posture ?? 'aquatic',
        bodyPose: playerBodyPose,
      });
      a.rig.root.position.copy(oldPos);
      a.rig.root.visible = a.reviveTimer <= 0;
      scene.add(a.rig.root);
      applyAllyRankVisuals(a);
      if (prevCarry) setAllyCarryVisual(a, prevCarry);
      if (wasRamCarrier && a.isCommander && state.batteringRam.crafted && state.batteringRam.equippedOnCommander && a.recruited) {
        const ram = buildBatteringRamMesh();
        a.rig.root.add(ram);
        a.ramMesh = ram;
        a.hasBatteringRam = true;
      }
      a.maxHp = computeAllyMaxHp(a.level, state.eraIndex, a.role, {
        isCommander: Boolean(a.isCommander),
        upgradeTier: a.upgradeTier,
        isMercenary: Boolean(originFac),
        leadershipHpMult: metricsRef.current.derived.squadHpMult,
      });
      if (a.reviveTimer <= 0) {
        a.hp = Math.min(a.maxHp, Math.max(a.hp, Math.round(a.maxHp * 0.75)));
      }
    };

    const refreshAlliesEraGear = () => {
      for (const a of allies) {
        rebuildSingleAllyRig(a);
      }
    };

    const broadcastLocalMetaToMqtt = () => {
      if (!activeMqtt) return;
      const curSave = buildCurrentSave();
      activeMqtt.publishMeta(
        buildMqttPlayerMeta(
          activeMqtt.playerId,
          activeMqtt.playerName,
          activeMqtt.joinedAt,
          activeMqtt.preferHost,
          curSave,
          false,
          homeSettlementId,
          true
        )
      );
    };

    // Squad Damage: Regular allies suffer permadeath; Commander enters 60s self-revive!
    const damageAlly = (ally: AllyActor, dmg: number) => {
      if (!ally.recruited || ally.hp <= 0 || ally.reviveTimer > 0) return;
      const allyStats = computeAllyStats(ally.role, ally.level, state.eraIndex, {
        isCommander: Boolean(ally.isCommander),
        upgradeTier: ally.upgradeTier,
      });
      const finalDmg = Math.max(1, Math.round(dmg * computeAllyArmorMitigation(allyStats.armor)));
      ally.hp -= finalDmg;
      ally.hitFlash = 1.0;
      spawnFloatingDamage(ally.pos, `-${finalDmg}`, '#fb7185');
      if (ally.hp <= 0) {
        const fallenName = ally.name;
        spawnParticles(ally.pos, 18, ally.isCommander ? '#fbbf24' : '#fb7185', 5.2, 1.1);
        soundEngine.playAt('hurt', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 26);
        setAllyCarryVisual(ally, null);
        if (ally.isCommander) {
          ally.hp = 0;
          ally.reviveTimer = COMMANDER_REVIVE_SECONDS;
          ally.rig.root.visible = false;
          showToast(
            `${fallenName} пал! Воскреснет в лагере через ${COMMANDER_REVIVE_SECONDS} сек.`,
            4.2
          );
          syncHudQuick();
          return;
        }
        scene.remove(ally.rig.root);
        ally.rig.dispose();
        const idx = allies.indexOf(ally);
        if (idx >= 0) allies.splice(idx, 1);
        showToast(`Боец ${fallenName} пал в бою! Наймите нового в лагере.`, 4.0);
        syncHudQuick();
      }
    };

    // Build 4 Distinct Faction Garrisons (Each tribe has its own Hero Commander + garrison!)
    const factionWarriors: FactionWarrior[] = [];
    let nextFactionWarriorSeq = 1;

    // Independent random species seed per world (shared by roomCode in co-op so all peers see identical random enemy tribes!)
    const worldSpeciesSeed = coopSessionRef.current?.roomCode
      ? hashSeedString(`room:${coopSessionRef.current.roomCode}`)
      : (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;

    const spawnFactionWarrior = (
      f: FactionCampState,
      role: SquadClass,
      wi: number,
      totalSlots: number,
      isRaider = false,
      raidTargetId?: 'player' | FactionId,
      isVassalHelper = false,
      isCommander = false,
      veteranLevel = 1,
      forcedId?: string,
      raidMeta?: { raidTactic?: RaidTacticKind; isRaidCaptain?: boolean; flankSign?: -1 | 1 }
    ): FactionWarrior => {
      const clampedVetLvl = Math.max(1, Math.min(10, Math.floor(veteranLevel)));
      const warriorSeedIdx = wi + (isRaider ? 37 : 0) + (isVassalHelper ? 73 : 0) + (forcedId ? hashSeedString(forcedId) % 97 : nextFactionWarriorSeq);
      const speciesBp = generateFactionSpeciesBlueprint({
        worldSeed: worldSpeciesSeed,
        factionId: f.id,
        eraIndex: f.eraIndex,
        role,
        warriorIndex: warriorSeedIdx,
        isCommander,
        isRaider,
        fallbackPrimary: f.primaryColor,
        fallbackSecondary: f.secondaryColor,
      });

      const isRaidCaptain = Boolean(isRaider && raidMeta?.isRaidCaptain);
      const tacticDef = raidMeta?.raidTactic ? RAID_TACTICS_CATALOG[raidMeta.raidTactic] : null;
      const wScale =
        (f.warriorScale ?? 1.0) *
        speciesBp.scaleMult *
        (isCommander ? 1.12 : 1.0) *
        (isRaidCaptain && tacticDef ? tacticDef.captainScale : 1.0) *
        (1 + (clampedVetLvl - 1) * 0.02);
      const wSpeedMult = Math.max(0.62, Math.min(1.28, (1 / Math.sqrt(Math.max(0.75, wScale))) * speciesBp.speedMult));
      const meleeW = factionWeaponForStyle(f.weaponStyle, f.eraIndex);
      const rangedW = role === 'archer' ? factionRangedForStyle(f.weaponStyle, f.eraIndex) : undefined;

      const facWallR = getSettlementRingSpec(f.eraIndex, f.eraSubStage).wallRadius;
      const safeSpawn = computeSafeFactionSpawnPos(
        f.posX,
        f.posZ,
        facWallR,
        wi,
        totalSlots,
        isRaider || isVassalHelper
      );
      const wx = safeSpawn.x;
      const wz = safeSpawn.z;
      const baseGroundY = Math.max(0.2, groundHeightAt(wx, wz));
      const initFlightAlt = speciesBp.hasWings ? speciesBp.flightAltitude : 0;
      const wy = baseGroundY + initFlightAlt;

      const rig = buildCreatureRig(
        {
          ...speciesBp.palette,
          eyeIris: isVassalHelper ? '#34d399' : isRaidCaptain ? '#fde047' : speciesBp.palette.eyeIris,
        },
        speciesBp.parts,
        {
          maxAnisotropy: 2,
          meleeWeaponId: role === 'archer' ? 'melee_claws' : meleeW,
          rangedWeaponId: rangedW,
          eraGearIndex: f.eraIndex,
          squadRole: role,
          factionBannerColor: isVassalHelper ? saveRef.current.palette.primary : isRaidCaptain ? '#fbbf24' : f.primaryColor,
          posture: speciesBp.posture,
        }
      );
      if (isCommander || isRaidCaptain || clampedVetLvl >= 3) {
        const cmdVisual = buildRankVisualsMesh(
          (isRaidCaptain ? 3 : isCommander ? 2 : Math.max(1, getAllyVisualTier(clampedVetLvl, 0))) as 0 | 1 | 2 | 3,
          isCommander || isRaidCaptain,
          isRaidCaptain ? '#fbbf24' : f.primaryColor
        );
        if (cmdVisual) rig.root.add(cmdVisual);
      }
      rig.root.scale.setScalar(wScale);
      const pos = new THREE.Vector3(wx, wy, wz);
      rig.root.position.copy(pos);
      scene.add(rig.root);

      const vetGained = clampedVetLvl - 1;
      const vetHpBonus = vetGained * 28 + ((vetGained * (vetGained - 1)) / 2) * 6;
      const baseHp = Math.round(
        ((f.disposition === 'aggressive' ? 165 : 128) *
          (0.75 + wScale * 0.36) *
          speciesBp.hpMult *
          (1 + f.eraIndex * 0.14) *
          (isCommander ? 1.32 : 1.0) *
          (isRaidCaptain && tacticDef ? tacticDef.captainHpMult : 1.0)) +
          vetHpBonus
      );
      const archTag =
        speciesBp.archetype !== 'standard' ? ARCHETYPE_LABELS[speciesBp.archetype] : SQUAD_CLASS_LABELS[role];
      const isGatherer = !isCommander && !isRaider && !isVassalHelper && wi > 0;
      const fw: FactionWarrior = {
        id: forcedId ?? `${f.id}_w${nextFactionWarriorSeq++}`,
        factionId: f.id,
        name: isCommander
          ? FACTION_COMMANDER_NAMES[f.id]
          : isRaidCaptain
            ? `${f.name} · Вожак набега`
            : isVassalHelper
              ? `${f.name} · Вассал`
              : clampedVetLvl > 1
                ? `${f.name} · Ветеран ур.${clampedVetLvl}`
                : `${f.name} · ${isRaider ? `Налётчик (${archTag})` : archTag}`,
        role,
        baseScale: wScale,
        speedMult: wSpeedMult,
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: Math.PI,
        homePos: new THREE.Vector3(wx, baseGroundY, wz),
        hp: baseHp,
        maxHp: baseHp,
        armor:
          f.eraIndex * 3 +
          Math.round(wScale * 4) +
          (speciesBp.archetype === 'armored_beast' ? 4 : 0) +
          (isCommander || isRaidCaptain ? 4 : 0) +
          Math.floor(vetGained * 0.8),
        alive: (f.relation !== 'captured' && f.relation !== 'destroyed') || isVassalHelper,
        respawnTimer: 0,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        bleedTimer: 0,
        bleedTickCd: 0,
        walkPhase: wi,
        isRaider,
        raidTargetId,
        raidTactic: raidMeta?.raidTactic,
        isRaidCaptain,
        flankSign: raidMeta?.flankSign,
        isVassalHelper,
        isCommander,
        level: clampedVetLvl,
        rangedWeaponId: rangedW,
        archetype: speciesBp.archetype,
        speciesPartIds: speciesBp.parts.map((p) => p.partId),
        hasWings: speciesBp.hasWings,
        flightAlt: initFlightAlt,
        targetFlightAlt: speciesBp.flightAltitude,
        unstuck: {
          stuckTimer: 0,
          lastCheckX: wx,
          lastCheckZ: wz,
          unstuckTimer: 0,
          unstuckDirX: -1,
          unstuckDirZ: 0,
          consecutiveStucks: 0,
        },
        isGatherer,
        gatherPhase: 'idle',
        carryingLootKind: null,
        gatherCooldown: isGatherer ? 2.5 + wi * 3.0 : 999,
        provokedTimer: 0,
        provokedTargetKind: null,
        provokedAllyId: null,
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
        spawnFactionWarrior(f, role, wi, roles.length, false, undefined, false, wi === 0);
      });
    }

    // Lightweight read-only diagnostic handle for automated testing (invisible to users)
    (window as unknown as Record<string, unknown>).__evoDiag = () => ({
      playerPartIds: saveRef.current.parts.map((p) => p.partId),
      worldSpeciesSeed,
      enemySummary: factionWarriors.map((fw) => ({
        id: fw.id,
        factionId: fw.factionId,
        name: fw.name,
        archetype: fw.archetype,
        hasWings: fw.hasWings,
        alive: fw.alive,
        visible: fw.rig.root.visible,
        isRaider: Boolean(fw.isRaider),
        isGatherer: Boolean(fw.isGatherer),
        gatherPhase: fw.gatherPhase ?? 'idle',
        partIds: fw.speciesPartIds,
        x: Math.round(fw.pos.x * 10) / 10,
        y: Math.round(fw.pos.y * 10) / 10,
        z: Math.round(fw.pos.z * 10) / 10,
      })),
      deadVisibleGhosts: factionWarriors.filter((fw) => !fw.alive && fw.rig.root.visible).length,
      activeGatherers: factionWarriors.filter((fw) => fw.alive && fw.gatherPhase && fw.gatherPhase !== 'idle').length,
      alliesSummary: allies.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        isCommander: Boolean(a.isCommander),
        scale: Math.round(a.rig.root.scale.x * 100) / 100,
        carryCapacity: getAllyCarryCapacity(a.role),
        isFlying: getSquadClassMultipliers(a.role).isFlying,
        y: Math.round(a.pos.y * 10) / 10,
      })),
      playerPos: { x: Math.round(playerPos.x * 10) / 10, z: Math.round(playerPos.z * 10) / 10 },
      factions: state.factions.map((f) => ({
        id: f.id,
        name: f.name,
        x: f.posX,
        z: f.posZ,
        relation: f.relation,
      })),
      activeVehicleId: state.activeVehicleId,
      selectedVehicleId: state.selectedVehicleId,
      vehicles: state.vehicles,
      vehicleMenuOpen: vehicleMenuOpenRef.current,
      cursorFree: state.cursorFree,
      activeRaidTactic,
      activeWorldEvent: activeWorldEvent
        ? {
            id: activeWorldEvent.id,
            kind: activeWorldEvent.kind,
            title: activeWorldEvent.title,
            description: activeWorldEvent.description,
            x: Math.round(activeWorldEvent.x * 10) / 10,
            z: Math.round(activeWorldEvent.z * 10) / 10,
            yaw: Math.round(activeWorldEvent.yaw * 100) / 100,
            channelSec: activeWorldEvent.channelSec,
            interactRadius: activeWorldEvent.interactRadius,
            progress: Math.round(activeWorldEvent.progress * 100),
            remainingSec: Math.round(activeWorldEvent.remainingSec),
            dnaReward: activeWorldEvent.dnaReward,
          }
        : null,
      spawnWorldEvent: (forcedKind?: WorldEventKind) => actionsRef.current.devSpawnWorldEvent(forcedKind),
      alphaEventBoss: (() => {
        const ab = wildActors.find((w) => w.isAlphaEventBoss && w.state !== 'ko');
        return ab
          ? { hp: Math.round(ab.hp), maxHp: Math.round(ab.maxHp), damage: ab.attackDmg, armor: ab.armor, scale: ab.baseScale }
          : null;
      })(),
      bossPhases: bossEntries.map((b) => ({
        id: b.state.def.id,
        phase: b.state.phase,
        state: b.state.state,
        hp: Math.round(b.state.hp),
      })),
    });

    // 38 Diverse Wild Fauna Across Land, Air & Deep Sea (including flying hunters, ranged spitters, venomous predators & stunning green giants!)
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
      isFlying?: boolean;
      flightAltitude?: number;
      isSpitter?: boolean;
      appliesPoison?: boolean;
      appliesStun?: boolean;
      pearlReward?: number;
      primary?: string;
      secondary?: string;
      limbs?: string;
      pattern?: SkinPattern;
    }[] = [
      // Beach & Shoreline (tiny nimble critters kept small for contrast; medium/large crabs & predators enlarged!)
      { archetype: 'scuttler', name: 'Песчаный крабик', x: -12, z: -26, scale: 0.48, hp: 28, armor: 3, dmg: 6, dna: 10, xp: 12, primary: '#f59e0b', secondary: '#fef08a', pattern: 'spots' },
      { archetype: 'grazer', name: 'Пляжный прыгун', x: -24, z: 32, scale: 0.56, hp: 32, armor: 1, dmg: 5, dna: 12, xp: 14, primary: '#38bdf8', secondary: '#fde047', pattern: 'biolum' },
      { archetype: 'scuttler', name: 'Панцирный краб', x: 8, z: -55, scale: 1.28, hp: 66, armor: 9, dmg: 11, dna: 20, xp: 24 },
      { archetype: 'scuttler', name: 'Коралловый краб', x: -42, z: 66, scale: 1.48, hp: 82, armor: 11, dmg: 13, dna: 24, xp: 26, primary: '#fb7185', secondary: '#2dd4bf', pattern: 'scales' },
      { archetype: 'predator', name: 'Береговой охотник', x: 26, z: -48, scale: 1.42, hp: 96, armor: 5, dmg: 16, dna: 32, xp: 34, primary: '#b91c1c', secondary: '#fbbf24', pattern: 'stripes' },

      // Aerial Flying Neutrals (enlarged wingspan & body for crisp sky combat!)
      { archetype: 'sky_hunter', name: 'Береговой крылан', x: 28, z: -24, scale: 1.28, hp: 64, armor: 2, dmg: 13, dna: 26, xp: 28, isFlying: true, flightAltitude: 4.8, primary: '#0284c7', secondary: '#fbbf24', pattern: 'stripes' },
      { archetype: 'sky_hunter', name: 'Изумрудная гарпия', x: 72, z: -88, scale: 1.46, hp: 86, armor: 3, dmg: 16, dna: 34, xp: 36, isFlying: true, flightAltitude: 5.6, primary: '#059669', secondary: '#fde047', pattern: 'biolum' },
      { archetype: 'sky_hunter', name: 'Степной сокол-ящер', x: 118, z: 28, scale: 1.42, hp: 78, armor: 3, dmg: 15, dna: 32, xp: 34, isFlying: true, flightAltitude: 5.4, primary: '#d97706', secondary: '#fef08a', pattern: 'stripes' },
      { archetype: 'sky_hunter', name: 'Горный буревестник', x: 124, z: 82, scale: 1.68, hp: 118, armor: 5, dmg: 20, dna: 46, xp: 48, isFlying: true, flightAltitude: 6.4, primary: '#4338ca', secondary: '#38bdf8', pattern: 'tribal' },

      // Ranged Spitting Neutrals (enlarged silhouettes & hitboxes!)
      { archetype: 'spitter', name: 'Плевун-ящер', x: 54, z: 24, scale: 1.32, hp: 72, armor: 3, dmg: 13, dna: 28, xp: 30, isSpitter: true, primary: '#65a30d', secondary: '#bef264', pattern: 'spots' },
      { archetype: 'spitter', name: 'Болотный плевун', x: 64, z: -56, scale: 1.48, hp: 88, armor: 4, dmg: 15, dna: 34, xp: 36, isSpitter: true, primary: '#4d7c0f', secondary: '#a3e635', pattern: 'camo' },
      { archetype: 'spitter', name: 'Скальный плевун', x: 98, z: 72, scale: 1.62, hp: 108, armor: 6, dmg: 18, dna: 42, xp: 44, isSpitter: true, primary: '#84cc16', secondary: '#fde047', pattern: 'scales' },

      // Venomous Poison Neutrals (enlarged predators!)
      { archetype: 'venom_stalker', name: 'Ядовитый шипоспин', x: 84, z: 34, scale: 1.42, hp: 92, armor: 4, dmg: 14, dna: 36, xp: 38, appliesPoison: true, primary: '#581c87', secondary: '#22c55e', pattern: 'biolum' },
      { archetype: 'venom_stalker', name: 'Изумрудная гадюка', x: 102, z: -62, scale: 1.54, hp: 104, armor: 5, dmg: 16, dna: 40, xp: 42, appliesPoison: true, primary: '#14532d', secondary: '#4ade80', pattern: 'stripes' },
      { archetype: 'venom_stalker', name: 'Токсичный ползун', x: 86, z: 128, scale: 1.68, hp: 126, armor: 6, dmg: 19, dna: 48, xp: 52, appliesPoison: true, primary: '#3b0764', secondary: '#86efac', pattern: 'tribal' },

      // Shallow & Deep Sea Aquatic Enemies (enlarged marine silhouettes!)
      { archetype: 'reef_shark', name: 'Рифовая акула', x: -58, z: -18, scale: 1.38, hp: 82, armor: 4, dmg: 14, dna: 26, xp: 28, isAquatic: true, pearlReward: 1, primary: '#3b82f6', secondary: '#cbd5e1', pattern: 'stripes' },
      { archetype: 'sea_ray', name: 'Электрический скат', x: -64, z: 26, scale: 1.32, hp: 68, armor: 3, dmg: 12, dna: 22, xp: 24, isAquatic: true, pearlReward: 1, primary: '#1e3a8a', secondary: '#38bdf8', pattern: 'biolum' },
      { archetype: 'abyssal_eel', name: 'Глубинный угорь', x: -78, z: -54, scale: 1.5, hp: 92, armor: 4, dmg: 16, dna: 30, xp: 32, isAquatic: true, pearlReward: 2, primary: '#0f766e', secondary: '#5eead4', pattern: 'biolum' },
      { archetype: 'reef_shark', name: 'Тигровая акула', x: -96, z: 8, scale: 1.78, hp: 135, armor: 7, dmg: 20, dna: 42, xp: 45, isAquatic: true, pearlReward: 2, primary: '#1d4ed8', secondary: '#fbbf24', pattern: 'stripes' },
      { archetype: 'sea_ray', name: 'Гигантский манта-охотник', x: -88, z: 88, scale: 1.88, hp: 128, armor: 6, dmg: 18, dna: 38, xp: 42, isAquatic: true, pearlReward: 2, primary: '#312e81', secondary: '#67e8f9', pattern: 'spots' },
      { archetype: 'abyssal_eel', name: 'Мурена бездны', x: -118, z: -12, scale: 1.84, hp: 142, armor: 6, dmg: 21, dna: 46, xp: 48, isAquatic: true, pearlReward: 3, primary: '#115e59', secondary: '#2dd4bf', pattern: 'scales' },
      { archetype: 'reef_shark', name: 'Океанская белая акула', x: -148, z: -88, scale: 2.08, hp: 175, armor: 9, dmg: 24, dna: 54, xp: 58, isAquatic: true, pearlReward: 3, primary: '#334155', secondary: '#e2e8f0', pattern: 'camo' },
      { archetype: 'sea_ray', name: 'Жемчужный скат', x: -140, z: 46, scale: 1.62, hp: 112, armor: 5, dmg: 16, dna: 36, xp: 40, isAquatic: true, pearlReward: 3, primary: '#4c1d95', secondary: '#f472b6', pattern: 'biolum' },

      // Forest (tiny runner kept small for contrast; gliders, stalkers & stunning green giant enlarged!)
      { archetype: 'grazer', name: 'Лесной шмыгун', x: 52, z: -74, scale: 0.46, hp: 26, armor: 0, dmg: 4, dna: 11, xp: 12, primary: '#a3e635', secondary: '#facc15', pattern: 'spots' },
      { archetype: 'forest_flyer', name: 'Изумрудный летун', x: 84, z: -108, scale: 1.18, hp: 58, armor: 2, dmg: 12, dna: 22, xp: 24, primary: '#10b981', secondary: '#fde047', pattern: 'biolum' },
      { archetype: 'forest_flyer', name: 'Лазурный планировщик', x: 46, z: -124, scale: 1.38, hp: 72, armor: 3, dmg: 14, dna: 26, xp: 28, primary: '#06b6d4', secondary: '#f472b6', pattern: 'stripes' },
      { archetype: 'predator', name: 'Лесной сталкер', x: 112, z: -84, scale: 1.62, hp: 118, armor: 6, dmg: 19, dna: 38, xp: 40, primary: '#3f6212', secondary: '#f97316', pattern: 'camo' },
      { archetype: 'titan_grazer', name: 'Древний Лесной Титан', x: 96, z: -136, scale: 2.45, hp: 260, armor: 10, dmg: 22, dna: 68, xp: 70, appliesStun: true, primary: '#2d6a4f', secondary: '#d4a373', limbs: '#1b4332', pattern: 'camo' },

      // Plains (tiny rodent kept small for contrast; herds, predators & stunning titan enlarged!)
      { archetype: 'grazer', name: 'Степной грызун', x: 42, z: -12, scale: 0.45, hp: 24, armor: 0, dmg: 4, dna: 10, xp: 11, primary: '#eab308', secondary: '#fef9c3', pattern: 'spots' },
      { archetype: 'grazer', name: 'Луговой травоед', x: 64, z: 14, scale: 1.24, hp: 56, armor: 1, dmg: 8, dna: 18, xp: 18 },
      { archetype: 'grazer', name: 'Золотой пастух', x: 125, z: 18, scale: 1.54, hp: 82, armor: 3, dmg: 10, dna: 24, xp: 24, primary: '#d97706', secondary: '#fde68a', pattern: 'stripes' },
      { archetype: 'predator', name: 'Степной хищник', x: 96, z: -24, scale: 1.6, hp: 112, armor: 5, dmg: 18, dna: 36, xp: 38, primary: '#9a3412', secondary: '#fef08a', pattern: 'tribal' },
      { archetype: 'titan_grazer', name: 'Степной Бегемот-Титан', x: 148, z: 12, scale: 2.68, hp: 310, armor: 12, dmg: 26, dna: 82, xp: 85, appliesStun: true, primary: '#84a98c', secondary: '#e9c46a', limbs: '#52796f', pattern: 'spots' },

      // Mountains & Rocks (tiny hopper kept small for contrast; armored crabs & apex colossi enlarged!)
      { archetype: 'scuttler', name: 'Скальный панцирник', x: 92, z: 86, scale: 1.82, hp: 138, armor: 16, dmg: 17, dna: 40, xp: 42, primary: '#64748b', secondary: '#f59e0b', pattern: 'scales' },
      { archetype: 'predator', name: 'Горный шипоспин', x: 74, z: 115, scale: 1.9, hp: 145, armor: 9, dmg: 22, dna: 46, xp: 48, primary: '#581c87', secondary: '#f43f5e', pattern: 'tribal' },
      { archetype: 'grazer', name: 'Горный прыгун-кроха', x: 112, z: 64, scale: 0.54, hp: 34, armor: 2, dmg: 6, dna: 14, xp: 15, primary: '#94a3b8', secondary: '#38bdf8', pattern: 'camo' },
      { archetype: 'colossus_predator', name: 'Горный Колосс-Хищник', x: 132, z: 98, scale: 2.72, hp: 340, armor: 14, dmg: 32, dna: 95, xp: 100, primary: '#4c1d3d', secondary: '#fb923c', limbs: '#2a1224', pattern: 'tribal' },
      { archetype: 'colossus_predator', name: 'Багровый Бегемот', x: 108, z: 142, scale: 2.52, hp: 290, armor: 12, dmg: 28, dna: 84, xp: 90, primary: '#7f1d1d', secondary: '#fde047', limbs: '#450a0a', pattern: 'stripes' },
    ];

    const initialHumanCityZones = getHumanCityExclusionZones();
    const wildActors: WildActor[] = wildSpawns.map((sp, i) => {
      const built = buildWildCreatureMesh(sp.archetype, {
        primary: sp.primary,
        secondary: sp.secondary,
        limbs: sp.limbs,
        pattern: sp.pattern,
      });
      const isAquatic = Boolean(sp.isAquatic);
      const isFlying = Boolean(sp.isFlying || sp.archetype === 'sky_hunter');
      const flightAltitude = sp.flightAltitude ?? 5.2;
      const isSpitter = Boolean(sp.isSpitter || sp.archetype === 'spitter');
      const appliesPoison = Boolean(sp.appliesPoison || sp.archetype === 'venom_stalker');
      const appliesStun = Boolean(sp.appliesStun || sp.archetype === 'titan_grazer');
      const safeSpawn = clampWildSpawnOutsidePlayerCities(sp.x, sp.z, initialHumanCityZones, 3.0);
      const gy = groundHeightAt(safeSpawn.x, safeSpawn.z);
      const swimDepth = WATER_LEVEL - 0.85 - (i % 3) * 0.25;
      const wy = isAquatic
        ? Math.max(gy + 0.85, swimDepth)
        : isFlying
          ? Math.max(WATER_LEVEL + 2.5, gy + flightAltitude)
          : Math.max(0.25, gy);
      const pos = new THREE.Vector3(safeSpawn.x, wy, safeSpawn.z);
      built.root.position.copy(pos);
      built.root.scale.setScalar(sp.scale);
      scene.add(built.root);

      // Bigger creatures are heavier & noticeably slower; overall calmer & readable combat pacing!
      const speedMult = isFlying
        ? 1.15
        : Math.max(0.38, Math.min(1.18, 0.85 / Math.pow(sp.scale, 0.72)));
      const sizeTag = isFlying
        ? 'Летающий'
        : isSpitter
          ? 'Плюющий · дальний бой'
          : appliesPoison
            ? 'Ядовитый'
            : appliesStun
              ? 'Гигант · оглушает'
              : isAquatic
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
      const scaledHp = Math.round(sp.hp * 2.02);
      // Wild & neutral fauna have +50% tougher base HP and hit noticeably harder so survival, dodging, and eating food to heal matter!
      const scaledDmg = Math.max(7, Math.round(sp.dmg * 1.05));

      return {
        id: `wild_${i}`,
        archetype: sp.archetype,
        name: sp.name,
        sizeTag,
        baseScale: sp.scale,
        origScale: sp.scale,
        speedMult,
        attackDmg: scaledDmg,
        origAttackDmg: scaledDmg,
        root: built.root,
        bodyMat: built.bodyMat,
        limbs: built.limbs,
        wings: built.wings,
        pincers: built.pincers,
        tail: built.tail,
        head: built.head,
        jaw: built.jaw,
        throatSac: built.throatSac,
        pos,
        vel: new THREE.Vector3(),
        yaw: i * 1.1,
        hp: scaledHp,
        maxHp: scaledHp,
        origMaxHp: scaledHp,
        armor: sp.armor,
        dnaReward: sp.dna,
        origDnaReward: sp.dna,
        xpReward: sp.xp,
        origXpReward: sp.xp,
        escalationTier: 0,
        isAquatic,
        isFlying,
        flightAltitude,
        isSpitter,
        spitCd: 1.5,
        appliesPoison,
        appliesStun,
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

    // Dynamic Random World Events (Beacon + Guardians / Golden Alpha Beast + Rare Trophy & DNA)
    const cleanupWorldEventActors = (eventId?: string) => {
      for (let wi = wildActors.length - 1; wi >= 0; wi--) {
        const w = wildActors[wi];
        if (w.worldEventId && (!eventId || w.worldEventId === eventId)) {
          scene.remove(w.root);
          wildActors.splice(wi, 1);
        }
      }
    };

    const disposeActiveWorldEvent = () => {
      if (activeWorldEventRig) {
        scene.remove(activeWorldEventRig.root);
        activeWorldEventRig.dispose();
        activeWorldEventRig = null;
      }
      if (activeWorldEvent) {
        cleanupWorldEventActors(activeWorldEvent.id);
        activeWorldEvent = null;
      }
    };

    const spawnWorldEvent = (forcedKind?: WorldEventKind) => {
      disposeActiveWorldEvent();
      const kind = forcedKind ?? pickNextWorldEventKind(lastWorldEventKind, Math.random());
      const ev = createWorldEvent(kind, state.eraIndex, worldEventSeq++);
      lastWorldEventKind = kind;
      activeWorldEvent = ev;
      activeWorldEventRig = buildWorldEventRig(ev);
      scene.add(activeWorldEventRig.root);

      const eraMult = 1 + state.eraIndex * 0.28;
      const curEsc = computeWorldEscalation(state.worldEscalationSec);
      const eventHumanCityZones = getHumanCityExclusionZones();
      if (ev.kind === 'alpha_hunt') {
        const alphaStats = computeAlphaBeastStats(state.eraIndex);
        const alphaEscScale = Number((alphaStats.baseScale * curEsc.sizeMult).toFixed(3));
        const alphaEscHp = Math.round(alphaStats.maxHp * curEsc.statMult);
        const alphaEscDmg = Math.round(alphaStats.damage * curEsc.statMult);
        const built = buildWildCreatureMesh('predator', {
          primary: '#b45309',
          secondary: '#fef08a',
          limbs: '#451a03',
          pattern: 'tribal',
        });
        const safeAlpha = clampWildSpawnOutsidePlayerCities(ev.x, ev.z, eventHumanCityZones, 2.5);
        const gy = Math.max(0.3, groundHeightAt(safeAlpha.x, safeAlpha.z));
        const alphaPos = new THREE.Vector3(safeAlpha.x, gy, safeAlpha.z);
        built.root.position.copy(alphaPos);
        built.root.scale.setScalar(alphaEscScale);
        scene.add(built.root);
        wildActors.push({
          id: `${ev.id}_alpha`,
          archetype: 'predator',
          name: 'Грозный Альфа-Зверь',
          sizeTag: 'Свирепый Альфа-Хищник',
          baseScale: alphaEscScale,
          origScale: alphaStats.baseScale,
          speedMult: alphaStats.speedMult,
          attackDmg: alphaEscDmg,
          origAttackDmg: alphaStats.damage,
          root: built.root,
          bodyMat: built.bodyMat,
          limbs: built.limbs,
          wings: built.wings,
          pincers: built.pincers,
          tail: built.tail,
          head: built.head,
          jaw: built.jaw,
          throatSac: built.throatSac,
          pos: alphaPos,
          vel: new THREE.Vector3(),
          yaw: 0,
          hp: alphaEscHp,
          maxHp: alphaEscHp,
          origMaxHp: alphaStats.maxHp,
          armor: alphaStats.armor,
          dnaReward: Math.round(65 * curEsc.rewardMult),
          origDnaReward: 65,
          xpReward: Math.round(95 * curEsc.rewardMult),
          origXpReward: 95,
          escalationTier: curEsc.tier,
          isAquatic: false,
          isFlying: false,
          flightAltitude: 0,
          isSpitter: false,
          spitCd: 2.0,
          appliesPoison: alphaStats.appliesPoison,
          appliesStun: false,
          pearlReward: 0,
          swimDepth: 0,
          homePos: alphaPos.clone(),
          state: 'wander',
          timer: 1.2,
          hitFlash: 0,
          bleedTimer: 0,
          bleedTickCd: 0,
          koTimer: 0,
          respawnTimer: 99999,
          walkPhase: 0,
          worldEventId: ev.id,
          isAlphaEventBoss: true,
          noRespawn: true,
        });

        // Spawn 2 fierce pack escorts guarding the Alpha Beast!
        for (let ei = 0; ei < alphaStats.escortCount; ei++) {
          const ang = ei * Math.PI + 0.7;
          const safeEsc = clampWildSpawnOutsidePlayerCities(
            ev.x + Math.cos(ang) * 5.2,
            ev.z + Math.sin(ang) * 5.2,
            eventHumanCityZones,
            2.5
          );
          const ex = safeEsc.x;
          const ez = safeEsc.z;
          const ey = Math.max(0.3, groundHeightAt(ex, ez));
          const escBuilt = buildWildCreatureMesh('predator', {
            primary: '#92400e',
            secondary: '#fde047',
            limbs: '#292524',
            pattern: 'stripes',
          });
          const escPos = new THREE.Vector3(ex, ey, ez);
          const escScale = 1.32;
          const escScaledSize = Number((escScale * curEsc.sizeMult).toFixed(3));
          escBuilt.root.position.copy(escPos);
          escBuilt.root.scale.setScalar(escScaledSize);
          scene.add(escBuilt.root);
          const escOrigHp = Math.round(alphaStats.maxHp * 0.28);
          const escOrigDmg = Math.round(alphaStats.damage * 0.58);
          const escHp = Math.round(escOrigHp * curEsc.statMult);
          const escDmg = Math.round(escOrigDmg * curEsc.statMult);
          wildActors.push({
            id: `${ev.id}_pack_${ei}`,
            archetype: 'predator',
            name: 'Вожак стаи Альфы',
            sizeTag: 'Стая Альфы',
            baseScale: escScaledSize,
            origScale: escScale,
            speedMult: 1.08,
            attackDmg: escDmg,
            origAttackDmg: escOrigDmg,
            root: escBuilt.root,
            bodyMat: escBuilt.bodyMat,
            limbs: escBuilt.limbs,
            wings: escBuilt.wings,
            pincers: escBuilt.pincers,
            tail: escBuilt.tail,
            head: escBuilt.head,
            jaw: escBuilt.jaw,
            throatSac: escBuilt.throatSac,
            pos: escPos,
            vel: new THREE.Vector3(),
            yaw: ang,
            hp: escHp,
            maxHp: escHp,
            origMaxHp: escOrigHp,
            armor: Math.round(alphaStats.armor * 0.6),
            dnaReward: Math.round(26 * curEsc.rewardMult),
            origDnaReward: 26,
            xpReward: Math.round(40 * curEsc.rewardMult),
            origXpReward: 40,
            escalationTier: curEsc.tier,
            isAquatic: false,
            isFlying: false,
            flightAltitude: 0,
            isSpitter: false,
            spitCd: 2.0,
            appliesPoison: false,
            appliesStun: false,
            pearlReward: 0,
            swimDepth: 0,
            homePos: escPos.clone(),
            state: 'wander',
            timer: 1.4,
            hitFlash: 0,
            bleedTimer: 0,
            bleedTickCd: 0,
            koTimer: 0,
            respawnTimer: 99999,
            walkPhase: ei * 1.3,
            worldEventId: ev.id,
            noRespawn: true,
          });
        }
      } else {
        const gCount = ev.kind === 'golden_caravan' ? 3 : 2;
        for (let gi = 0; gi < gCount; gi++) {
          const ang = (gi / gCount) * Math.PI * 2 + 0.5;
          const distR = ev.kind === 'golden_caravan' ? 5.8 : 4.4;
          const safeGuard = clampWildSpawnOutsidePlayerCities(
            ev.x + Math.cos(ang) * distR,
            ev.z + Math.sin(ang) * distR,
            eventHumanCityZones,
            2.5
          );
          const gx = safeGuard.x;
          const gz = safeGuard.z;
          const gy = Math.max(0.3, groundHeightAt(gx, gz));
          const arch: WildArchetype = ev.kind === 'meteor_relic' && gi === 1 ? 'spitter' : 'predator';
          const built = buildWildCreatureMesh(arch, {
            primary: ev.color,
            secondary: '#fde047',
            limbs: '#1e293b',
            pattern: 'stripes',
          });
          const gPos = new THREE.Vector3(gx, gy, gz);
          const gScale = ev.kind === 'golden_caravan' ? 1.2 : 1.12;
          const gScaledSize = Number((gScale * curEsc.sizeMult).toFixed(3));
          built.root.position.copy(gPos);
          built.root.scale.setScalar(gScaledSize);
          scene.add(built.root);
          const gOrigHp = Math.round((ev.kind === 'golden_caravan' ? 165 : 130) * eraMult);
          const gOrigDmg = Math.round((ev.kind === 'golden_caravan' ? 16 : 13) * (1 + state.eraIndex * 0.16));
          const gHp = Math.round(gOrigHp * curEsc.statMult);
          const gDmg = Math.round(gOrigDmg * curEsc.statMult);
          wildActors.push({
            id: `${ev.id}_guard_${gi}`,
            archetype: arch,
            name: ev.kind === 'golden_caravan' ? 'Охранник каравана' : 'Страж события',
            sizeTag: 'Страж события',
            baseScale: gScaledSize,
            origScale: gScale,
            speedMult: ev.kind === 'golden_caravan' ? 1.04 : 0.94,
            attackDmg: gDmg,
            origAttackDmg: gOrigDmg,
            root: built.root,
            bodyMat: built.bodyMat,
            limbs: built.limbs,
            wings: built.wings,
            pincers: built.pincers,
            tail: built.tail,
            head: built.head,
            jaw: built.jaw,
            throatSac: built.throatSac,
            pos: gPos,
            vel: new THREE.Vector3(),
            yaw: ang,
            hp: gHp,
            maxHp: gHp,
            origMaxHp: gOrigHp,
            armor: 5 + state.eraIndex * 2,
            dnaReward: Math.round(24 * curEsc.rewardMult),
            origDnaReward: 24,
            xpReward: Math.round(34 * curEsc.rewardMult),
            origXpReward: 34,
            escalationTier: curEsc.tier,
            isAquatic: false,
            isFlying: false,
            flightAltitude: 0,
            isSpitter: arch === 'spitter',
            spitCd: 1.8,
            appliesPoison: false,
            appliesStun: false,
            pearlReward: 0,
            swimDepth: 0,
            homePos: gPos.clone(),
            state: 'wander',
            timer: 1.4,
            hitFlash: 0,
            bleedTimer: 0,
            bleedTickCd: 0,
            koTimer: 0,
            respawnTimer: 99999,
            walkPhase: gi * 1.4,
            worldEventId: ev.id,
            noRespawn: true,
          });
        }
      }

      soundEngine.play('horn');
      spawnParticles(new THREE.Vector3(ev.x, groundHeightAt(ev.x, ev.z) + 1.8, ev.z), 28, ev.color, 6.5, 1.4);
      showToast(`★ ${ev.title}: ${ev.description}`, 6.2);
      syncHudQuick();
    };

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
        gravity: 10.5,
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
      const scaledCount = computeParticleCount(count, graphicsSettingsRef.current.effectsDetail);
      for (let i = 0; i < scaledCount; i++) {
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
      const scaledAmount = Math.max(1, Math.round(amount * (metricsRef.current.derived.heroXpMult ?? 1)));
      const res = awardPlayerXp(progressionRef.current, scaledAmount);
      progressionRef.current = res.updated;
      setProgressionState(res.updated);
      if (res.leveledUp) {
        soundEngine.play('dna');
        spawnParticles(playerPos, 24, '#fde047', 5.5, 1.3);
        showToast(`Уровень ${res.updated.level}! +2 очка характеристик`, 3.4);
      }
    };

    const grantAllyXp = (ally: AllyActor, amount: number) => {
      const maxLvl = getAllyMaxLevel(Boolean(ally.isCommander));
      if (ally.level >= maxLvl) {
        ally.xp = 0;
        return;
      }
      const effGain = computeEffectiveAllyXpGain(
        amount,
        ally.level,
        progressionRef.current.level,
        Boolean(ally.isCommander),
        metricsRef.current.derived.squadXpMult
      );
      ally.xp += effGain;
      let leveled = false;
      while (ally.level < maxLvl && ally.xp >= ally.nextXp) {
        ally.xp -= ally.nextXp;
        ally.level += 1;
        ally.upgradeTier = Math.max(ally.upgradeTier, getAllyVisualTier(ally.level, 0));
        ally.nextXp = computeAllyNextXp(ally.level);
        ally.maxHp = computeAllyMaxHp(ally.level, state.eraIndex, ally.role, {
          isCommander: Boolean(ally.isCommander),
          upgradeTier: ally.upgradeTier,
          isMercenary: Boolean(ally.originFactionId),
          leadershipHpMult: metricsRef.current.derived.squadHpMult,
        });
        ally.hp = ally.maxHp;
        leveled = true;
        spawnParticles(ally.pos, 14, '#c084fc', 4.5, 1.1);
        showToast(`${ally.name}: ${getSquadRankTitle(ally.level)} (ур.${ally.level}/${maxLvl}, HP ${ally.maxHp})!`);
      }
      if (ally.level >= maxLvl) ally.xp = 0;
      if (leveled) {
        applyAllyRankVisuals(ally);
        if (ally.isCommander) broadcastLocalMetaToMqtt();
      }
    };

    const recallVassalLevy = (factionId: FactionId, reasonText?: string) => {
      const fac = state.factions.find((f) => f.id === factionId);
      let recalled = false;
      for (let i = allies.length - 1; i >= 0; i--) {
        const ally = allies[i];
        if (ally.vassalFactionId !== factionId) continue;
        const earnedLevel = Math.max(1, Math.min(MAX_ALLY_LEVEL, ally.level));
        scene.remove(ally.rig.root);
        ally.rig.dispose();
        allies.splice(i, 1);
        recalled = true;
        if (fac) {
          fac.vassalLevyLoaned = false;
          fac.garrisonSize = Math.min(6, fac.garrisonSize + 1);
          fac.returnedVeteranLevels = [...(fac.returnedVeteranLevels ?? []), earnedLevel].slice(-6);
          if (fac.relation !== 'destroyed') {
            spawnFactionWarrior(
              fac,
              ally.role,
              fac.garrisonSize,
              Math.max(1, fac.garrisonSize),
              false,
              undefined,
              false,
              false,
              earnedLevel
            );
          }
        }
        showToast(
          `${ally.name} (ур.${earnedLevel}) вернулся в «${fac?.name ?? factionId}»${reasonText ? ` — ${reasonText}` : ''}, сохранив прокачку!`,
          4.4
        );
      }
      if (fac && !recalled) {
        fac.vassalLevyLoaned = false;
      }
      if (recalled) syncHudQuick();
    };

    // Strict gate passage rule: Player and player allies can ONLY pass through their OWN settlement's intact gate!
    // Foreign/bot cities ALWAYS block entry until a wall or the gate itself is destroyed!
    const canPlayerPassGate = (ownerId: string): boolean => {
      return ownerId === homeSettlementId || ownerId === 'player';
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

      // Main Hall protection rules:
      // 1) Permanently destroyed settlements cannot be attacked again.
      // 2) 3-minute loot immunity shield prevents back-to-back kills.
      // 3) Main Hall CANNOT take damage until at least one wall OR the gate is breached!
      if (targetWall.isMainHall && !fromNetwork) {
        const targetFac =
          targetWall.ownerId !== 'player' && targetWall.ownerId !== homeSettlementId
            ? state.factions.find((f) => f.id === targetWall.ownerId)
            : null;
        if (targetFac?.relation === 'destroyed') {
          if (!attackerFactionId) {
            showToast(`Поселение «${targetFac.name}» уже окончательно уничтожено!`, 2.6);
          }
          return false;
        }
        if (targetFac && (targetFac.conquestShieldTimer ?? 0) > 0) {
          if (!attackerFactionId) {
            showToast(
              `Защита после грабежа: нельзя атаковать ещё ${formatDurationMMSS(targetFac.conquestShieldTimer ?? 0)}`,
              2.8
            );
          }
          return false;
        }
        if (!isSettlementPerimeterBreached(targetWall.ownerId, cachedWalls)) {
          const wallPos = new THREE.Vector3(
            targetWall.centerX,
            groundHeightAt(targetWall.centerX, targetWall.centerZ) + 1.8,
            targetWall.centerZ
          );
          if (!attackerFactionId) {
            spawnFloatingDamage(wallPos, 'Сломайте стену/ворота!', '#fbbf24');
            showToast('Сначала сломайте ворота или стену, чтобы атаковать Главное здание!', 3.0);
          }
          return false;
        }
      }

      const effectiveDmg = fromNetwork
        ? damage
        : computeWallSiegeDamage(damage, targetWall, isBatteringRam);
      const res = settlement.damageWall(targetWall.id, effectiveDmg);
      if (!res) return false;

      if (activeMqtt && !fromNetwork) {
        activeMqtt.publishEvent({
          type: 'wall_damage',
          fromId: activeMqtt.playerId,
          ownerId: targetWall.ownerId,
          wallId: targetWall.id,
          damage: effectiveDmg,
          confirmedByHost: activeMqtt.isHost(),
          hpLeft: Math.max(0, Math.round(res.hpLeft)),
          destroyed: res.destroyed,
        });
      }

      // Mark entire settlement as under active attack so NO wall/gate/hall heals or rebuilds during siege!
      settlementLastAttackedSec.set(targetWall.ownerId, simElapsedSec);
      for (const sw of settlement.walls) {
        if (!sw.destroyed) {
          sw.timeSinceDamaged = 0;
        }
      }

      // City Defense Trigger (max once per 2 min, immediately overridable by player commands!)
      if (targetWall.ownerId === homeSettlementId && attackerFactionId) {
        const trig = tryTriggerCityDefense(
          playerCityDefenseLastTrigger,
          simElapsedSec,
          CITY_DEFENSE_TRIGGER_COOLDOWN_SEC
        );
        if (trig.triggered) {
          playerCityDefenseLastTrigger = trig.nextLastTriggerElapsed;
          state.squadCommand = 'follow';
          state.tacticalOrder = {
            kind: 'guard',
            x: homeCampPos.x,
            z: homeCampPos.z,
            targetLabel: 'Оборона города',
          };
          soundEngine.play('horn');
          showToast('Тревога! Город под ударом — отряд перешёл к обороне (можно сразу переключить)', 4.2);
          syncHudQuick();
        }
      } else if (targetWall.ownerId !== homeSettlementId && targetWall.ownerId !== 'player') {
        const defFac = state.factions.find((f) => f.id === targetWall.ownerId);
        if (defFac && defFac.relation !== 'destroyed' && (defFac.cityDefenseCooldown ?? 0) <= 0) {
          defFac.cityDefenseTimer = 45;
          defFac.cityDefenseCooldown = CITY_DEFENSE_TRIGGER_COOLDOWN_SEC;
        }
      }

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
            ? `-${effectiveDmg} ТАРАН!`
            : `-${effectiveDmg}`,
        res.destroyed || isBatteringRam ? '#fbbf24' : '#e2e8f0'
      );
      soundEngine.playAt('hit', targetWall.centerX, targetWall.centerZ, playerPos.x, playerPos.z, 32);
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
            if (fac.relation !== 'destroyed') {
              soundEngine.playAt('horn', targetWall.centerX, targetWall.centerZ, playerPos.x, playerPos.z, 52);
              setCampModalOpen(false);
              setDiplomacyFactionId(null);
              setMapOpen(false);
              if (document.pointerLockElement) {
                document.exitPointerLock?.();
              }
              setConquestFaction({ ...fac });
              showToast(`Главное здание «${fac.name}» разрушено! Выберите судьбу поселения!`, 5.0);
              syncHudQuick();
            }
          } else if (!attackerFactionId && fac.relation !== 'hostile' && fac.relation !== 'destroyed') {
            const wasAllyOrVassal = fac.relation === 'vassal' || fac.relation === 'allied';
            fac.relation = 'hostile';
            fac.reputation = -85;
            fac.treatyTimer = 0;
            if (wasAllyOrVassal) {
              recallVassalLevy(fac.id, 'из-за нападения на их укрепления');
            }
            showToast(`Атака на укрепления! «${fac.name}» объявило войну!`, 3.4);
          } else if (res.destroyed && !attackerFactionId) {
            showToast(
              targetWall.isGate
                ? 'Ворота пробиты! Теперь можно войти и атаковать Главное здание!'
                : 'Стена разрушена! Проход в город и к Главному зданию открыт!',
              3.4
            );
          }
        }
      }
      return true;
    };

    const buildCurrentSave = (): CreatureSaveData => {
      try {
        window.sessionStorage.setItem('evo_shore_world_escalation_sec_v1', String(Math.round(state.worldEscalationSec)));
      } catch {
        // ignore storage errors
      }
      const m = metricsRef.current;
      const liveDna = Math.max(0, Math.round(state.dnaPoints));
      liveDnaRef.current = liveDna;
      return {
        ...saveRef.current,
        version: 3,
        diet: m.derived.diet,
        stats: m.core,
        needs: { ...state.needs },
        dnaPoints: liveDna,
        unlockedParts: [...state.unlockedParts],
        eraIndex: state.eraIndex,
        eraSubStage: state.eraSubStage,
        eraResearch: state.eraResearch ? { ...state.eraResearch } : null,
        era: getEraDefinition(state.eraIndex).legacyId,
        bodyPose: playerBodyPose,
        inventory: { ...state.inventory, stones: state.ammo.stones },
        ammo: { ...state.ammo },
        campResources: { ...state.campResources },
        vehicles: normalizeVehicleFleet(state.vehicles),
        factions: state.factions.map((f) => ({ ...f })),
        progression: normalizeProgression(progressionRef.current),
        skills: {
          melee: { ...state.skills.melee },
          ranged: { ...state.skills.ranged },
        },
        timeOfDay: state.timeOfDay,
        dayCount: state.dayCount,
        cityGuardLevel,
        squad: {
          command: state.squadCommand,
          formation: state.squadFormation,
          combatStance: state.squadCombatStance,
          members: allies.map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            originFactionId: a.originFactionId,
            vassalFactionId: a.vassalFactionId,
            recruited: a.recruited,
            isCommander: a.isCommander,
            customColor: a.customColor,
            upgradeTier: a.upgradeTier,
            reviveTimer: a.reviveTimer > 0 ? Math.ceil(a.reviveTimer) : 0,
            level: a.level,
            xp: a.xp,
            nextXp: a.nextXp,
            hp: Math.round(a.hp),
            maxHp: a.maxHp,
          })),
        },
      };
    };

    const persistCoopCheckpoint = () => {
      if (!activeMqtt || !mqttSettlementIdRef.current) return;
      const snap = buildCurrentSave();
      saveCoopReconnectCheckpoint({
        roomCode: activeMqtt.roomCode,
        playerId: activeMqtt.playerId,
        playerName: activeMqtt.playerName,
        preferHost: activeMqtt.preferHost,
        settlementId: homeSettlementId,
        playerPos: {
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          yaw: playerYaw,
        },
        activeVehicleId: state.activeVehicleId,
        save: snap,
      });
    };

    const broadcastLocalSettlementStage = () => {
      const snap = buildCurrentSave();
      saveRef.current = snap;
      onSyncSaveRef.current(snap);
      if (activeMqtt) {
        activeMqtt.updateSettlementProgress({
          settlementId: homeSettlementId,
          eraIndex: state.eraIndex,
          eraSubStage: state.eraSubStage,
          primaryColor: snap.palette.primary,
          secondaryColor: snap.palette.secondary,
        });
        activeMqtt.publishMeta(
          buildMqttPlayerMeta(
            activeMqtt.playerId,
            activeMqtt.playerName,
            activeMqtt.joinedAt,
            activeMqtt.preferHost,
            snap,
            false,
            homeSettlementId,
            Boolean(mqttSettlementIdRef.current)
          )
        );
        persistCoopCheckpoint();
      }
    };

    const applyWorldEscalationToEntities = (
      esc: ReturnType<typeof computeWorldEscalation>,
      showNotice: boolean
    ) => {
      state.worldEscalationTier = esc.tier;
      try {
        window.sessionStorage.setItem('evo_shore_world_escalation_sec_v1', String(Math.round(state.worldEscalationSec)));
      } catch {
        // ignore storage errors
      }
      for (const w of wildActors) {
        const hpFrac = w.maxHp > 0 ? w.hp / w.maxHp : 1;
        w.escalationTier = esc.tier;
        w.baseScale = Number((w.origScale * esc.sizeMult).toFixed(3));
        w.maxHp = Math.round(w.origMaxHp * esc.statMult);
        w.attackDmg = Math.round(w.origAttackDmg * esc.statMult);
        w.dnaReward = Math.round(w.origDnaReward * esc.rewardMult);
        w.xpReward = Math.round(w.origXpReward * esc.rewardMult);
        if (w.state !== 'ko') {
          w.hp = Math.max(1, Math.round(w.maxHp * hpFrac));
          w.root.scale.setScalar(w.baseScale);
        }
      }
      for (const b of bossEntries) {
        applyBossEscalation(b.state, esc);
      }
      if (showNotice && esc.tier > 0) {
        soundEngine.play('horn');
        showToast(
          `Остров стал опаснее (${esc.tier}/8): дикие существа и боссы выросли и усилились на +${esc.tier * 20}% (больше опыта и ДНК)!`,
          5.0
        );
        syncHudQuick();
      }
    };

    if (state.worldEscalationSec > 0) {
      const initEsc = computeWorldEscalation(state.worldEscalationSec);
      if (initEsc.tier > 0) {
        applyWorldEscalationToEntities(initEsc, false);
      }
    }

    const applyEraUpgrade = (newEra: EraIndex, toastText: string, subStage: EraSubStage = 0) => {
      state.eraIndex = newEra;
      state.eraSubStage = subStage;
      const eraDef = getEraDefinition(newEra);
      state.skills.melee.equippedWeaponId = eraDef.unlockedMeleeWeaponId;
      state.skills.ranged.equippedWeaponId = eraDef.unlockedRangedWeaponId;
      rebuildPlayerRig();
      rebuildSettlementVisualById(
        homeSettlementId,
        newEra,
        subStage,
        saveRef.current.palette.primary,
        saveRef.current.palette.secondary
      );
      refreshAlliesEraGear();
      syncCityGuard();
      const humanClaimed = getAllHumanClaimedSettlementIds();
      for (const f of state.factions) {
        if (humanClaimed.has(f.id)) continue;
        const targetFEra = Math.min(5, Math.max(f.eraIndex, Math.max(1, newEra - 1))) as EraIndex;
        if (targetFEra !== f.eraIndex) {
          f.eraIndex = targetFEra;
          rebuildFactionSettlement(f);
        }
      }
      broadcastLocalSettlementStage();
      spawnParticles(
        new THREE.Vector3(homeCampPos.x, groundHeightAt(homeCampPos.x, homeCampPos.z) + 2, homeCampPos.z),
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
      soundEngine.playAt('hit', target.pos.x, target.pos.z, playerPos.x, playerPos.z, 30);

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
        grantAllyXp(opts.sourceAlly, target.hp <= 0 ? 15 : 4);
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
        const foodDrop = computeWildKillFoodDrop(target.baseScale, target.isAquatic);
        if (!opts?.fromRemoteMqtt) {
          const ate = applyFoodEffect(
            state.needs,
            target.isAquatic ? 'fish' : 'meat',
            metricsRef.current.derived.diet,
            metricsRef.current.derived.maxHp,
            metricsRef.current.derived.harvestBonus,
            metricsRef.current.derived.foodBenefitMult
          );
          state.needs = ate.needs;
          // Guaranteed extra collectible food from EVERY killed neutral (usable with [C] and camp meals)!
          if (target.isAquatic) {
            state.inventory.fish += foodDrop.foodUnits;
          } else {
            state.inventory.fruits += foodDrop.foodUnits;
          }
        }
        if (target.isAquatic) {
          if (!opts?.fromRemoteMqtt) {
            state.inventory.pearls += target.pearlReward;
          }
          spawnParticles(target.pos, 24, '#38bdf8', 5.8, 1.35);
          soundEngine.playAt('dna', target.pos.x, target.pos.z, playerPos.x, playerPos.z, 36);
          showToast(
            `Победа в воде: ${target.name} (+${target.dnaReward} ДНК${!opts?.fromRemoteMqtt ? `, +${target.pearlReward} жемч., +${foodDrop.foodUnits} еды` : ''})`,
            3.6
          );
        } else {
          spawnParticles(target.pos, 22, '#2dd4bf', 5.8, 1.3);
          soundEngine.playAt('dna', target.pos.x, target.pos.z, playerPos.x, playerPos.z, 36);
          showToast(
            `Победа: ${target.name} (+${target.dnaReward} ДНК${!opts?.fromRemoteMqtt ? `, +${foodDrop.foodUnits} еды` : ''})`
          );
        }
      } else {
        const isPassive = target.archetype === 'grazer' || target.archetype === 'forest_flyer';
        target.state = isPassive ? 'flee' : 'chase';
        target.timer = 6.0;
      }

      if (activeMqtt && !opts?.fromRemoteMqtt) {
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
        if (isHost && wasKilled) {
          scheduleImmediateMqttSnapshot();
        }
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
        sourceGuard?: boolean;
        fromRemoteMqtt?: boolean;
      }
    ) => {
      if (!target.alive) return;
      const faction = state.factions.find((f) => f.id === target.factionId);
      if (faction && faction.relation !== 'hostile' && faction.relation !== 'captured' && faction.relation !== 'destroyed') {
        const wasAllyOrVassal = faction.relation === 'vassal' || faction.relation === 'allied';
        faction.relation = 'hostile';
        faction.reputation = -80;
        faction.treatyTimer = 0;
        if (wasAllyOrVassal) {
          recallVassalLevy(faction.id, 'из-за нападения');
        }
        showToast(`«${faction.name}» вступило в бой!`, 3.2);
      }

      // Immediately provoke the struck enemy AND alert nearby comrades so enemies NEVER ignore hits from player or squad!
      let attackerKind: 'player' | 'ally' = 'player';
      let attackerAllyId: string | null = null;
      if (opts?.sourceAlly) {
        attackerKind = 'ally';
        attackerAllyId = opts.sourceAlly.id;
      } else if (opts?.sourceGuard) {
        attackerKind = 'ally';
        attackerAllyId = '__city_guard__';
      } else if (fromSkill === 'ally') {
        let bestAllyId: string | null = null;
        let bestDistSq = Infinity;
        for (const a of allies) {
          if (!a.recruited || a.reviveTimer > 0) continue;
          const dSq = a.pos.distanceToSquared(target.pos);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestAllyId = a.id;
          }
        }
        if (bestAllyId && bestDistSq <= 45 * 45) {
          attackerKind = 'ally';
          attackerAllyId = bestAllyId;
        }
      }
      target.provokedTimer = Math.max(target.provokedTimer, 12.0);
      target.provokedTargetKind = attackerKind;
      target.provokedAllyId = attackerAllyId;
      target.gatherPhase = 'idle';
      for (const comrade of factionWarriors) {
        if (!comrade.alive || comrade.id === target.id || comrade.factionId !== target.factionId || comrade.isVassalHelper) {
          continue;
        }
        if (comrade.pos.distanceToSquared(target.pos) <= 16.5 * 16.5) {
          comrade.provokedTimer = Math.max(comrade.provokedTimer, 8.5);
          if (!comrade.provokedTargetKind) {
            comrade.provokedTargetKind = attackerKind;
            comrade.provokedAllyId = attackerAllyId;
          }
          comrade.gatherPhase = 'idle';
        }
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
      soundEngine.playAt('hit', target.pos.x, target.pos.z, playerPos.x, playerPos.z, 32);

      if (!opts?.fromRemoteMqtt && (fromSkill === 'melee' || fromSkill === 'ranged')) {
        state.hitstop = opts?.hitstop ?? 0.035;
        state.hitmarkerTimer = 0.22;
        state.trauma = Math.min(1, state.trauma + 0.26);
        const res = awardSkillXp(state.skills[fromSkill], target.hp <= 0 ? 24 : 9);
        state.skills[fromSkill] = res.updated;
      } else if (opts?.sourceAlly) {
        grantAllyXp(opts.sourceAlly, target.hp <= 0 ? 18 : 5);
      }

      const finalizeFactionWarriorDeath = (target: FactionWarrior, killedByPlayerOrAlly: boolean) => {
        target.hp = 0;
        target.alive = false;
        target.rig.root.visible = false;
        target.gatherPhase = 'idle';
        const droppedLoot = target.carryingLootKind;
        target.carryingLootKind = null;
        target.respawnTimer = target.isCommander
          ? COMMANDER_REVIVE_SECONDS
          : target.isRaider
            ? 9999
            : getUnitTrainingDurationSeconds(target.role);

        if (killedByPlayerOrAlly) {
          seenMqttKills.add(`faction:${target.id}:${Math.floor(Date.now() / 4000)}`);
          state.killsCount += 1;
          state.dnaPoints += target.isCommander ? 42 : 28;
          grantPlayerXp(target.isCommander ? 52 : 36);
          if (droppedLoot) {
            if (droppedLoot === 'wood') state.campResources.wood += 4;
            else if (droppedLoot === 'stone') state.campResources.stone += 4;
            else if (droppedLoot === 'ore') state.campResources.ore += 3;
            else if (droppedLoot === 'fruit') state.inventory.fruits += 4;
            state.dnaPoints += 12;
            const lootNames: Record<'wood' | 'ore' | 'stone' | 'fruit', string> = {
              wood: '+4 дерева',
              stone: '+4 камня',
              ore: '+3 руды',
              fruit: '+4 плодов',
            };
            showToast(`Перехвачен добытчик врага: ${lootNames[droppedLoot]} и +12 ДНК!`, 3.5);
          }
          if (target.isRaidCaptain) {
            state.dnaPoints += 65;
            state.campResources.ore += 5;
            grantPlayerXp(55);
            soundEngine.play('dna');
            showToast('★ Вожак набега повержен! Трофей: +65 ДНК и +5 руды!', 4.2);
          }
        }
        spawnParticles(target.pos, 20, '#f43f5e', 5.8, 1.3);
        if (target.isRaider) {
          const leftRaiders = factionWarriors.filter((w) => w.isRaider && w.alive).length;
          if (leftRaiders === 0) {
            activeRaidFactionName = null;
            activeRaidTactic = null;
            for (const f of state.factions) f.isRaiding = false;
            state.dnaPoints += 45;
            grantPlayerXp(40);
            soundEngine.play('horn');
            showToast('Набег отбит! Поселение в безопасности (+45 ДНК)', 4.0);
          }
        } else {
          checkFactionCampCapture(target.factionId);
        }
      };

      const wasKilled = target.hp <= 0;
      if (wasKilled) {
        finalizeFactionWarriorDeath(target, true);
      }

      if (activeMqtt && !opts?.fromRemoteMqtt) {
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
        if (isHost && wasKilled) {
          scheduleImmediateMqttSnapshot();
        }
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
        soundEngine.playAt('horn', boss.x, boss.z, playerPos.x, playerPos.z, 46);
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
      soundEngine.playAt('hit', boss.x, boss.z, playerPos.x, playerPos.z, 38);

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
      const bossDnaReward = Math.round(boss.def.dnaReward * (boss.rewardMult || 1));
      const bossXpReward = Math.round(boss.def.xpReward * (boss.rewardMult || 1));
      if (wasKilled) {
        boss.hp = 0;
        boss.state = 'dead';
        boss.provoked = false;
        boss.respawnTimer = 120;
        seenMqttKills.add(`boss:${boss.def.id}:${Math.floor(Date.now() / 4000)}`);
        state.killsCount += 1;
        state.dnaPoints += bossDnaReward;
        grantPlayerXp(bossXpReward);
        const pearlGain = boss.def.pearlReward ?? 0;
        const fishGain = boss.def.fishReward ?? 0;
        if (pearlGain > 0) state.inventory.pearls += pearlGain;
        if (fishGain > 0) state.inventory.fish += fishGain;
        spawnParticles(bPos, 32, boss.def.isAquatic ? '#38bdf8' : '#fde047', 7.5, 1.6);
        soundEngine.playAt('horn', boss.x, boss.z, playerPos.x, playerPos.z, 54);
        spawnBossTrophyDrop(boss.def, boss.x, boss.z);
        const extraLoot =
          pearlGain > 0 || fishGain > 0 ? `, +${pearlGain} жемч., +${fishGain} рыба` : '';
        showToast(
          `Босс повержен: ${boss.def.name}! Выпал трофей «${boss.def.dropPartLabel}» (+${bossDnaReward} ДНК${extraLoot})`,
          5.8
        );
      }

      if (activeMqtt && !opts?.fromRemoteMqtt && fromSkill !== 'remote') {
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
          dnaReward: bossDnaReward,
          xpReward: bossXpReward,
        });
        if (isHost && wasKilled) {
          scheduleImmediateMqttSnapshot();
        }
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
              const newWsRp: RemotePlayerVisual = {
                state: rpState,
                rig,
                curPos: p.clone(),
                targetPos: p.clone(),
                walkPhase: 0,
              };
              syncRemoteVehicleRig(newWsRp);
              remotePlayers.set(rpState.playerId, newWsRp);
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
              syncRemoteVehicleRig(existing);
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
              const newWsRp: RemotePlayerVisual = {
                state: rpState,
                rig,
                curPos: p.clone(),
                targetPos: p.clone(),
                walkPhase: 0,
              };
              syncRemoteVehicleRig(newWsRp);
              remotePlayers.set(rpState.playerId, newWsRp);
            }
          },
          onPlayerLeft: (pid, name) => {
            const existing = remotePlayers.get(pid);
            if (existing) {
              scene.remove(existing.rig.root);
              existing.rig.dispose();
              if (existing.vehicleRig) {
                scene.remove(existing.vehicleRig.root);
                existing.vehicleRig.dispose();
                existing.vehicleRig = null;
              }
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

    // Helpers for MQTT Remote 3D Creatures & Vehicles (no dynamic shadows for 60 FPS + translucent editor ghost mode)
    const disableObjectShadows = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        obj.castShadow = false;
        obj.receiveShadow = false;
      });
    };
    const disableRigShadows = (rig: CreatureRig) => {
      disableObjectShadows(rig.root);
    };
    const disposeRemoteVehicleRig = (rp: RemotePlayerVisual) => {
      if (rp.vehicleRig) {
        scene.remove(rp.vehicleRig.root);
        rp.vehicleRig.dispose();
        rp.vehicleRig = null;
        rp.vehicleRigId = null;
      }
    };
    const syncRemoteVehicleRig = (rp: RemotePlayerVisual) => {
      const rawId = rp.state.vehicleId;
      const validId =
        !rp.inEditor && rawId && VEHICLES_BY_ID[rawId as VehicleId] ? (rawId as VehicleId) : null;
      if (!validId) {
        disposeRemoteVehicleRig(rp);
        return;
      }
      if (rp.vehicleRig && rp.vehicleRigId === validId) return;
      disposeRemoteVehicleRig(rp);
      const vRig = buildVehicleRig(validId, rp.state.palette.primary, rp.state.palette.secondary);
      disableObjectShadows(vRig.root);
      vRig.root.position.copy(rp.curPos);
      vRig.root.rotation.y = rp.curYaw ?? rp.state.yaw;
      scene.add(vRig.root);
      rp.vehicleRig = vRig;
      rp.vehicleRigId = validId;
    };
    let mqttImmediateSnapPending = false;
    const scheduleImmediateMqttSnapshot = () => {
      mqttImmediateSnapPending = true;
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

    const completePlayerRespawn = (rx: number, ry: number, rz: number, notice: string, hpRatio = 1.0) => {
      const mNow = metricsRef.current;
      const safeY = Math.max(groundHeightAt(rx, rz), ry);
      playerPos.set(rx, safeY, rz);
      playerVel.set(0, 0, 0);
      state.needs = {
        ...state.needs,
        hp: Math.max(1, Math.round(mNow.derived.maxHp * hpRatio)),
        stamina: mNow.derived.maxStamina,
        hunger: Math.max(80, state.needs.hunger),
        thirst: Math.max(80, state.needs.thirst),
        waterReserve: Math.max(55, state.needs.waterReserve),
        fatigue: Math.min(12, state.needs.fatigue),
      };
      state.playerPoisonTimer = 0;
      state.playerStunTimer = 0;
      state.playerStunImmunityTimer = 0;
      const wasRespawning = state.respawn.active;
      const savedCam = state.respawn.savedCamera;
      state.respawn = createInactiveRespawnState();
      coopAutoReviveTimer = null;
      playerRig.root.position.copy(playerPos);
      playerRig.root.visible = true;
      if (wasRespawning) {
        const restored = computeRestoredFollowCamera(playerPos, savedCam, groundHeightAt);
        camYaw = restored.camYaw;
        camPitch = restored.camPitch;
        camDist = restored.camDist;
        state.reconCamActive = restored.reconCamActive;
        camera.fov = 56;
        camera.updateProjectionMatrix();
        camera.position.set(restored.cameraPos.x, restored.cameraPos.y, restored.cameraPos.z);
        camera.lookAt(restored.lookTarget.x, restored.lookTarget.y, restored.lookTarget.z);
      }
      setGameState('playing');
      spawnParticles(playerPos, 24, '#38bdf8', 5.4, 1.25);
      soundEngine.play('dna');
      showToast(notice, 3.6);
      syncHudQuick();
    };

    const beginPlayerRespawn = (durationSec = PLAYER_RESPAWN_DURATION_SEC) => {
      if (state.respawn.active) return;
      const mNow = metricsRef.current;
      if (state.activeVehicleId) mountOrDismountVehicle(null);
      state.needs.hp = 0;
      isAimingRanged = false;
      state.isGuarding = false;
      state.guardShield = createGuardShieldState();
      state.sleepTimer = 0;
      state.coopResting = false;
      state.playerPoisonTimer = 0;
      state.playerStunTimer = 0;
      state.playerStunImmunityTimer = 0;
      trajectoryLine.visible = false;
      landingRing.visible = false;
      playerRig.root.visible = false;

      state.respawn = enterPlayerRespawnMode({
        deathPos: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
        camPos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        camYaw,
        camPitch,
        camDist,
        reconCamActive: state.reconCamActive,
        groundYAtCam: groundHeightAt(camera.position.x, camera.position.z),
        waterLevel: WATER_LEVEL,
        durationSec,
      });

      if (activeMqtt) {
        coopAutoReviveTimer = durationSec;
        coopReviveHudTimer = 0;
        activeMqtt.publishState(
          {
            x: playerPos.x,
            y: playerPos.y,
            z: playerPos.z,
            rotY: playerYaw,
            hp: 0,
            maxHp: mNow.derived.maxHp,
            mode: 'sleep',
            anim: 'idle',
            era: state.eraIndex,
            vehicleId: null,
            inEditor: false,
          },
          true
        );
      }
      setGameState('playing');
      soundEngine.play('hurt');
      showToast(
        activeMqtt
          ? `Вожак пал! Воскрешение через ${durationSec} сек (напарник может поднять раньше [E])`
          : `Вожак пал! Воскрешение через ${durationSec} сек — свободная камера (WASD + мышь)`,
        4.2
      );
      syncHudQuick();
    };

    const reviveLocalPlayerInCoop = (rx: number, ry: number, rz: number, notice: string) => {
      completePlayerRespawn(rx, ry, rz, notice, 0.65);
    };

    const getAllHumanClaimedSettlementIds = (): Set<PlayableSettlementId> => {
      const ids = new Set<PlayableSettlementId>();
      if (homeSettlementId) ids.add(homeSettlementId);
      if (activeMqtt) {
        for (const rec of activeMqtt.getSettlements()) {
          if (rec.ownerId) ids.add(rec.id);
        }
      }
      return ids;
    };

    const despawnBotWarriorsForSettlement = (sid: PlayableSettlementId) => {
      if (sid === 'player') return;
      for (const fw of factionWarriors) {
        if (fw.factionId === sid && !fw.isVassalHelper) {
          fw.alive = false;
          fw.hp = 0;
          fw.rig.root.visible = false;
          fw.respawnTimer = 999999;
        }
      }
      const fac = state.factions.find((f) => f.id === sid);
      if (fac) {
        fac.isRaiding = false;
        fac.garrisonSize = 0;
        fac.relation = 'allied';
        fac.reputation = 100;
        fac.discovered = true;
      }
    };

    // Diff cache so co-op snapshots NEVER rebuild unchanged 3D settlements every few seconds!
    const syncedSettlementSig = new Map<string, string>();
    const syncAllRoomSettlementsToScene = (records: MqttSettlementRecord[] | undefined) => {
      if (!Array.isArray(records) || records.length === 0) return;
      for (const rec of records) {
        if (!rec.ownerId) continue;
        // Skip overwriting local player's own settlement from stale snapshots
        if (activeMqtt && rec.ownerId === activeMqtt.playerId && rec.id === homeSettlementId) continue;
        const subStage: EraSubStage = rec.eraSubStage === 1 ? 1 : 0;
        const fac = state.factions.find((f) => f.id === rec.id);
        if (fac) {
          fac.eraIndex = rec.eraIndex;
          fac.eraSubStage = subStage;
        }
        const sig = `${rec.ownerId}|${rec.eraIndex}|${subStage}|${rec.primaryColor}|${rec.secondaryColor}`;
        if (syncedSettlementSig.get(rec.id) === sig) continue;
        syncedSettlementSig.set(rec.id, sig);
        despawnBotWarriorsForSettlement(rec.id);
        rebuildSettlementVisualById(
          rec.id,
          rec.eraIndex,
          subStage,
          rec.primaryColor,
          rec.secondaryColor
        );
      }
    };

    const sendMqttWorldSnapshot = () => {
      if (!activeMqtt || !activeMqtt.isHost()) return;
      activeMqtt.publishWorldSnapshot({
        timeOfDay: Number(state.timeOfDay.toFixed(4)),
        dayCount: state.dayCount,
        worldEscalationSec: Math.round(state.worldEscalationSec),
        worldEscalationTier: state.worldEscalationTier,
        eraIndex: state.eraIndex,
        eraSubStage: state.eraSubStage,
        campResources: { ...state.campResources },
        settlements: activeMqtt.getSettlements(),
        coopSettings: activeMqtt.getCoopSettings(),
        factions: state.factions.map((f) => {
          const fs = factionSettlements.get(f.id);
          const damagedWalls = fs
            ? fs.walls
                .filter((w) => !w.isStructure && !w.isRamp && !w.isGateBridge && (w.destroyed || w.hp < w.maxHp))
                .slice(0, 24)
                .map((w) => ({
                  id: w.id,
                  hp: Math.max(0, Math.round(w.hp)),
                  destroyed: w.destroyed,
                }))
            : [];
          return {
            id: f.id,
            eraIndex: f.eraIndex,
            eraSubStage: f.eraSubStage ?? 0,
            relation: f.relation,
            lootCount: f.lootCount ?? 0,
            conquestShieldTimer: Math.round(f.conquestShieldTimer ?? 0),
            tributeRemainingTimer: Math.round(f.treatyTimer ?? 0),
            vassalTimer: Math.round(f.vassalTimer ?? 0),
            damagedWalls,
          };
        }),
        factionWarriors: [
          ...factionWarriors.filter((fw) => fw.alive),
          ...factionWarriors.filter((fw) => !fw.alive && !fw.isRaider && !fw.isVassalHelper),
        ]
          .slice(0, 64)
          .map((fw) => ({
            id: fw.id,
            fid: fw.factionId,
            role: fw.role,
            x: Math.round(fw.pos.x * 10) / 10,
            z: Math.round(fw.pos.z * 10) / 10,
            yaw: Math.round(fw.yaw * 100) / 100,
            hp: Math.max(0, Math.round(fw.hp)),
            maxHp: Math.max(1, Math.round(fw.maxHp)),
            alive: fw.alive,
            raider: fw.isRaider || undefined,
            vassal: fw.isVassalHelper || undefined,
            cmd: fw.isCommander || undefined,
            lvl: fw.level && fw.level > 1 ? fw.level : undefined,
          })),
        bosses: bossEntries.map((b) => ({
          id: b.state.def.id,
          x: Math.round(b.state.x * 10) / 10,
          z: Math.round(b.state.z * 10) / 10,
          yaw: Math.round(b.state.yaw * 100) / 100,
          hp: Math.max(0, Math.round(b.state.hp)),
          maxHp: Math.max(1, Math.round(b.state.maxHp)),
          state: b.state.state,
          provoked: b.state.provoked,
          respawnTimer: Math.round(b.state.respawnTimer * 10) / 10,
          stateTimer: Math.round(b.state.stateTimer * 100) / 100,
          stateDuration: Math.round(b.state.stateDuration * 100) / 100,
          telegraphX: Math.round(b.state.telegraphX * 10) / 10,
          telegraphZ: Math.round(b.state.telegraphZ * 10) / 10,
          chargeDirX: Math.round(b.state.chargeDirX * 100) / 100,
          chargeDirZ: Math.round(b.state.chargeDirZ * 100) / 100,
          chargeStartX: Math.round(b.state.chargeStartX * 10) / 10,
          chargeStartZ: Math.round(b.state.chargeStartZ * 10) / 10,
          tier: b.state.escalationTier,
        })),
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
      if (snap.coopSettings) {
        coopSettingsRef.current = { ...snap.coopSettings };
      }
      const settingsNow = coopSettingsRef.current;
      if (typeof snap.timeOfDay === 'number' && Number.isFinite(snap.timeOfDay)) {
        state.timeOfDay = Math.max(0, Math.min(1, snap.timeOfDay));
      }
      if (typeof snap.dayCount === 'number' && snap.dayCount >= 1) {
        state.dayCount = Math.round(snap.dayCount);
      }
      if (typeof snap.worldEscalationSec === 'number' && Number.isFinite(snap.worldEscalationSec)) {
        state.worldEscalationSec = Math.max(state.worldEscalationSec, snap.worldEscalationSec);
        const esc = computeWorldEscalation(state.worldEscalationSec);
        if (esc.tier > state.worldEscalationTier) {
          applyWorldEscalationToEntities(esc, false);
        }
      }
      // Build complete human-claimed set BEFORE syncing bot factions so we NEVER revert a friend's city!
      const humanClaimed = getAllHumanClaimedSettlementIds();
      if (Array.isArray(snap.settlements)) {
        for (const rec of snap.settlements) {
          if (rec.ownerId) humanClaimed.add(rec.id);
        }
      }
      if (Array.isArray(snap.factions)) {
        for (const sf of snap.factions) {
          const fac = state.factions.find((f) => f.id === sf.id);
          if (!fac || fac.id === homeSettlementId || humanClaimed.has(fac.id)) continue;
          const eraChanged = fac.eraIndex !== sf.eraIndex || (fac.eraSubStage ?? 0) !== sf.eraSubStage;
          const relChangedToDestroyed = fac.relation !== 'destroyed' && sf.relation === 'destroyed';
          fac.eraIndex = sf.eraIndex;
          fac.eraSubStage = sf.eraSubStage;
          if (
            sf.relation === 'neutral' ||
            sf.relation === 'allied' ||
            sf.relation === 'hostile' ||
            sf.relation === 'vassal' ||
            sf.relation === 'tributary' ||
            sf.relation === 'captured' ||
            sf.relation === 'destroyed'
          ) {
            fac.relation = sf.relation;
          }
          fac.lootCount = sf.lootCount;
          fac.conquestShieldTimer = sf.conquestShieldTimer;
          fac.treatyTimer = sf.tributeRemainingTimer;
          fac.vassalTimer = sf.vassalTimer;
          if (eraChanged || relChangedToDestroyed) {
            rebuildFactionSettlement(fac);
          }
          const fs = factionSettlements.get(fac.id);
          if (fs && Array.isArray(sf.damagedWalls)) {
            const byWallId = new Map(sf.damagedWalls.map((dw) => [dw.id, dw]));
            for (const w of fs.walls) {
              if (w.isStructure || w.isRamp || w.isGateBridge) continue;
              const delta = byWallId.get(w.id);
              if (delta) {
                const changed = w.destroyed !== delta.destroyed || Math.abs(w.hp - delta.hp) > 1;
                w.hp = Math.min(w.maxHp, Math.max(0, delta.hp));
                w.destroyed = delta.destroyed;
                if (changed) fs.syncWallVisual(w.id);
              } else if (w.destroyed || w.hp < w.maxHp) {
                w.hp = w.maxHp;
                w.destroyed = false;
                fs.syncWallVisual(w.id);
              }
            }
          }
        }
      }
      // Always sync all claimed player settlements visually on the shared map!
      if (Array.isArray(snap.settlements)) {
        syncAllRoomSettlementsToScene(snap.settlements);
      }
      // Authoritative reconciliation of AI Faction Warriors, Raiders & Vassal Helpers from Host
      if (Array.isArray(snap.factionWarriors)) {
        const localById = new Map<string, FactionWarrior>();
        for (const fw of factionWarriors) localById.set(fw.id, fw);
        const snapIds = new Set<string>();
        for (const item of snap.factionWarriors) {
          snapIds.add(item.id);
          if (!item.raider && !item.vassal && item.fid === homeSettlementId) continue;
          const wy = Math.max(0.2, groundHeightAt(item.x, item.z));
          let fw = localById.get(item.id);
          if (!fw) {
            if (!item.alive) continue;
            const fac = state.factions.find((f) => f.id === item.fid);
            if (!fac) continue;
            fw = spawnFactionWarrior(
              fac,
              item.role,
              0,
              1,
              Boolean(item.raider),
              undefined,
              Boolean(item.vassal),
              Boolean(item.cmd),
              item.lvl ?? 1,
              item.id
            );
            fw.pos.set(item.x, wy, item.z);
            fw.yaw = item.yaw;
            fw.maxHp = Math.max(1, item.maxHp);
            fw.hp = Math.min(fw.maxHp, Math.max(1, item.hp));
            fw.alive = true;
            fw.syncTargetPos = new THREE.Vector3(item.x, wy, item.z);
            fw.syncTargetYaw = item.yaw;
            fw.rig.root.position.copy(fw.pos);
            fw.rig.root.rotation.y = fw.yaw;
            fw.rig.root.visible = true;
            localById.set(fw.id, fw);
          } else {
            fw.maxHp = Math.max(1, item.maxHp);
            fw.hp = Math.min(fw.maxHp, Math.max(0, item.hp));
            fw.alive = item.alive && item.hp > 0;
            fw.syncTargetYaw = item.yaw;
            if (!fw.syncTargetPos) {
              fw.syncTargetPos = new THREE.Vector3(item.x, wy, item.z);
            } else {
              fw.syncTargetPos.set(item.x, wy, item.z);
            }
            if (!fw.alive) {
              fw.rig.root.visible = false;
            } else {
              const distErr = Math.hypot(fw.pos.x - item.x, fw.pos.z - item.z);
              if (distErr > 10) {
                fw.pos.set(item.x, wy, item.z);
                fw.yaw = item.yaw;
              } else if (distErr > 1.2) {
                fw.pos.lerp(_v1.set(item.x, wy, item.z), 0.5);
              }
              fw.rig.root.position.copy(fw.pos);
              fw.rig.root.rotation.y = fw.yaw;
              fw.rig.root.visible = true;
            }
          }
        }
        // Clean up any local faction warriors that no longer exist on the Host
        for (let fi = factionWarriors.length - 1; fi >= 0; fi--) {
          const fw = factionWarriors[fi];
          if (snapIds.has(fw.id)) continue;
          if (fw.isRaider || fw.isVassalHelper) {
            scene.remove(fw.rig.root);
            fw.rig.dispose();
            factionWarriors.splice(fi, 1);
          } else {
            fw.alive = false;
            fw.hp = 0;
            fw.rig.root.visible = false;
          }
        }
      }
      // Only share one global camp/era when separateSettlements is explicitly turned OFF
      if (!settingsNow.separateSettlements) {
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
          rebuildSettlementVisualById(
            homeSettlementId,
            state.eraIndex,
            state.eraSubStage,
            saveRef.current.palette.primary,
            saveRef.current.palette.secondary
          );
          refreshAlliesEraGear();
        }
      }
      if (Array.isArray(snap.bosses)) {
        for (const bs of snap.bosses) {
          const entry = bossEntries.find((b) => b.state.def.id === bs.id);
          if (!entry) continue;
          const prevState = entry.state.state;
          const prevTelegraphX = entry.state.telegraphX;
          const prevTelegraphZ = entry.state.telegraphZ;
          if (typeof bs.tier === 'number' && bs.tier !== entry.state.escalationTier) {
            applyBossEscalation(entry.state, computeWorldEscalation(bs.tier * 600));
          }
          if (typeof bs.maxHp === 'number' && bs.maxHp > 0) {
            entry.state.maxHp = bs.maxHp;
          }
          if (bs.state === 'dead' || bs.hp <= 0) {
            entry.state.hp = 0;
            entry.state.state = 'dead';
            entry.state.provoked = false;
            entry.state.respawnTimer = Math.max(1, bs.respawnTimer ?? 120);
            entry.rig.root.visible = false;
            entry.rig.telegraphGroup.visible = false;
          } else {
            const nextState = bs.state as BossRuntimeState['state'];
            entry.state.state = nextState;
            entry.state.hp = Math.min(entry.state.maxHp, Math.max(1, bs.hp));
            if (typeof bs.provoked === 'boolean') entry.state.provoked = bs.provoked;
            entry.state.respawnTimer = 0;
            if (typeof bs.stateTimer === 'number') entry.state.stateTimer = bs.stateTimer;
            if (typeof bs.stateDuration === 'number') entry.state.stateDuration = bs.stateDuration;
            if (typeof bs.telegraphX === 'number') entry.state.telegraphX = bs.telegraphX;
            if (typeof bs.telegraphZ === 'number') entry.state.telegraphZ = bs.telegraphZ;
            if (typeof bs.chargeDirX === 'number') entry.state.chargeDirX = bs.chargeDirX;
            if (typeof bs.chargeDirZ === 'number') entry.state.chargeDirZ = bs.chargeDirZ;
            if (typeof bs.chargeStartX === 'number') entry.state.chargeStartX = bs.chargeStartX;
            if (typeof bs.chargeStartZ === 'number') entry.state.chargeStartZ = bs.chargeStartZ;
            entry.syncTargetX = bs.x;
            entry.syncTargetZ = bs.z;
            entry.syncTargetYaw = typeof bs.yaw === 'number' ? bs.yaw : entry.state.yaw;
            const distErr = Math.hypot(entry.state.x - bs.x, entry.state.z - bs.z);
            if (prevState === 'dead' || distErr > 12) {
              entry.state.x = bs.x;
              entry.state.z = bs.z;
              if (typeof bs.yaw === 'number') entry.state.yaw = bs.yaw;
            }
            if (nextState !== 'charging') {
              entry.state.chargeHitDone = false;
            }
            // Local telegraph alerts & impact checks on Non-host when Host transitions boss attack phases
            if (prevState !== 'telegraph_boulder' && nextState === 'telegraph_boulder') {
              if (Math.hypot(playerPos.x - entry.state.x, playerPos.z - entry.state.z) < 55) {
                soundEngine.playAt('horn', entry.state.x, entry.state.z, playerPos.x, playerPos.z, 44);
                showToast(`${entry.state.def.name}: валун! Выбегите из красного круга!`, 2.2);
              }
            } else if (prevState !== 'telegraph_charge' && nextState === 'telegraph_charge') {
              if (Math.hypot(playerPos.x - entry.state.x, playerPos.z - entry.state.z) < 55) {
                soundEngine.playAt('horn', entry.state.x, entry.state.z, playerPos.x, playerPos.z, 44);
                showToast(`${entry.state.def.name}: таран! Шагните в сторону из полосы!`, 2.2);
              }
            } else if (prevState === 'telegraph_boulder' && nextState !== 'telegraph_boulder') {
              const impY = entry.state.def.isAquatic
                ? Math.max(groundHeightAt(prevTelegraphX, prevTelegraphZ), WATER_LEVEL) + 0.45
                : groundHeightAt(prevTelegraphX, prevTelegraphZ) + 0.5;
              spawnParticles(
                new THREE.Vector3(prevTelegraphX, impY, prevTelegraphZ),
                24,
                entry.state.def.isAquatic ? '#38bdf8' : '#f97316',
                7.0,
                1.5
              );
              soundEngine.playAt('hit', prevTelegraphX, prevTelegraphZ, playerPos.x, playerPos.z, 44);
              const distP = Math.hypot(playerPos.x - prevTelegraphX, playerPos.z - prevTelegraphZ);
              if (distP <= entry.state.def.boulderRadius) {
                applyPlayerOrVehicleDamage(Math.round(entry.state.def.boulderDamage * (entry.state.damageMult ?? 1)), {
                  prefix: 'ВАЛУН ',
                  trauma: 0.48,
                  color: '#ef4444',
                  attackKind: 'boss',
                });
              }
            } else if (prevState === 'melee_windup' && nextState !== 'melee_windup') {
              const distP = Math.hypot(playerPos.x - entry.state.x, playerPos.z - entry.state.z);
              if (distP <= 5.4 * (entry.state.sizeMult ?? 1)) {
                applyPlayerOrVehicleDamage(Math.round(entry.state.def.meleeDamage * (entry.state.damageMult ?? 1)), {
                  trauma: 0.4,
                  attackKind: 'boss',
                });
              }
            }
          }
        }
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
            const wasKo = w.state === 'ko';
            w.koTimer = 0;
            w.respawnTimer = 0;
            w.root.scale.setScalar(w.baseScale);
            w.root.rotation.z = 0;
            if (wasKo) {
              w.state = 'wander';
              w.pos.set(item.x, item.y, item.z);
            } else if (item.state === 'wander' || item.state === 'chase' || item.state === 'flee' || item.state === 'windup' || item.state === 'lunge') {
              w.state = item.state;
            }
            w.hp = Math.min(w.maxHp, Math.max(1, item.hp));
            if (!w.syncTargetPos) {
              w.syncTargetPos = new THREE.Vector3(item.x, item.y, item.z);
            } else {
              w.syncTargetPos.set(item.x, item.y, item.z);
            }
            const distErr = Math.hypot(w.pos.x - item.x, w.pos.z - item.z);
            if (wasKo || distErr > 10) {
              w.pos.set(item.x, item.y, item.z);
            } else if (distErr > 1.2) {
              w.pos.lerp(_v1.set(item.x, item.y, item.z), 0.5);
            }
            w.root.position.copy(w.pos);
            w.root.visible = true;
          }
        }
      }
      if (settingsNow.sharedWorldResources) {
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
      }
    };

    const upsertMqttRemotePlayer = (meta: MqttPlayerMeta, liveState?: MqttPlayerState | null) => {
      const resolvedPalette = syncPaletteWithAppearance(
        meta.palette,
        normalizeAppearance(meta.appearance, meta.palette)
      );
      const metaHash = JSON.stringify([
        resolvedPalette,
        meta.appearance,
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
        palette: resolvedPalette,
        parts: meta.parts,
        vehicleId: liveState?.vehicleId ?? null,
        moveSpeed: liveState?.anim === 'move' ? 6.0 : 0,
        isSwimming: liveState?.mode === 'swim',
        isFlying: liveState?.mode === 'fly',
        attackProgress: liveState?.anim === 'melee' ? 0.5 : 0,
        isAimingRanged: liveState?.anim === 'range',
        updatedAt: meta.updatedAt,
      };

      const syncRemoteCommanderRig = (rp: RemotePlayerVisual, cmdMeta: MqttPlayerMeta['commander']) => {
        if (!cmdMeta) {
          if (rp.commanderRig) {
            scene.remove(rp.commanderRig.root);
            rp.commanderRig.dispose();
            rp.commanderRig = null;
            rp.commanderHash = undefined;
          }
          return;
        }
        const cHash = `${cmdMeta.color}_${cmdMeta.role}_${cmdMeta.level}_${cmdMeta.upgradeTier}_${meta.eraIndex}`;
        if (rp.commanderRig && rp.commanderHash === cHash) return;
        if (rp.commanderRig) {
          scene.remove(rp.commanderRig.root);
          rp.commanderRig.dispose();
        }
        const cmdRig = buildCreatureRig(
          {
            ...resolvedPalette,
            primary: cmdMeta.color,
            limbs: cmdMeta.color,
          },
          meta.parts,
          {
            maxAnisotropy: 2,
            meleeWeaponId: cmdMeta.role === 'archer' || cmdMeta.role === 'flier' ? 'melee_claws' : meta.meleeWeaponId,
            rangedWeaponId: cmdMeta.role === 'archer' || cmdMeta.role === 'flier' ? meta.rangedWeaponId : undefined,
            eraGearIndex: meta.eraIndex,
            squadRole: cmdMeta.role,
            factionBannerColor: cmdMeta.color,
            posture: meta.posture,
            bodyPose: meta.bodyPose,
          }
        );
        const vTier = getAllyVisualTier(cmdMeta.level, cmdMeta.upgradeTier);
        const cmdVisual = buildRankVisualsMesh(vTier, true, cmdMeta.color);
        if (cmdVisual) cmdRig.root.add(cmdVisual);
        cmdRig.root.scale.setScalar(getSquadClassScale(cmdMeta.role, true) * (1 + vTier * 0.035));
        disableRigShadows(cmdRig);
        const cmdMult = getSquadClassMultipliers(cmdMeta.role);
        const startCmdPos =
          rp.commanderPos?.clone() ??
          new THREE.Vector3(
            rp.curPos.x + 2.4,
            groundHeightAt(rp.curPos.x + 2.4, rp.curPos.z + 2.4) + (cmdMult.isFlying ? cmdMult.flightAltitude : 0),
            rp.curPos.z + 2.4
          );
        cmdRig.root.position.copy(startCmdPos);
        scene.add(cmdRig.root);
        rp.commanderRig = cmdRig;
        rp.commanderHash = cHash;
        rp.commanderPos = startCmdPos;
        rp.commanderTargetPos = rp.commanderTargetPos ?? startCmdPos.clone();
        rp.commanderYaw = rp.commanderYaw ?? 0;
        rp.commanderWalkPhase = rp.commanderWalkPhase ?? 0;
        rp.commanderAlive = rp.commanderAlive ?? true;
      };

      const disposeRemoteSquadRigs = (rp: RemotePlayerVisual) => {
        if (!rp.squadRigs) return;
        for (const su of rp.squadRigs.values()) {
          scene.remove(su.rig.root);
          su.rig.dispose();
        }
        rp.squadRigs.clear();
      };

      const syncRemoteSquadFromState = (rp: RemotePlayerVisual, units: MqttSquadUnitState[] | undefined) => {
        if (!Array.isArray(units)) return;
        if (!rp.squadRigs) rp.squadRigs = new Map<string, RemoteSquadUnitVisual>();
        const activeIds = new Set<string>();
        const eraDef = getEraDefinition(rp.state.eraIndex);
        for (const u of units) {
          // Avoid duplicate rendering when the peer's dedicated commanderRig already renders their Commander
          if (u.isCmd && rp.commanderRig) continue;
          activeIds.add(u.id);
          const uMult = getSquadClassMultipliers(u.role);
          const uy = Math.max(WATER_LEVEL - 0.3, groundHeightAt(u.x, u.z)) + (uMult.isFlying ? uMult.flightAltitude : 0);
          const vTier = Math.max(0, Math.min(3, Math.floor(u.tier ?? 0))) as 0 | 1 | 2 | 3;
          const vHash = `${u.role}|${u.color ?? ''}|${u.isCmd ? 1 : 0}|${u.isGuard ? 1 : 0}|${vTier}|${rp.state.eraIndex}|${rp.state.posture}`;
          let entry = rp.squadRigs.get(u.id);
          if (!entry || entry.visualHash !== vHash) {
            const prevPos = entry?.pos.clone() ?? new THREE.Vector3(u.x, uy, u.z);
            if (entry) {
              scene.remove(entry.rig.root);
              entry.rig.dispose();
            }
            const unitPalette = u.color
              ? { ...rp.state.palette, primary: u.color, limbs: u.color }
              : rp.state.palette;
            const unitRig = buildCreatureRig(unitPalette, rp.state.parts, {
              maxAnisotropy: 2,
              meleeWeaponId: u.role === 'archer' || u.role === 'flier' ? 'melee_claws' : eraDef.unlockedMeleeWeaponId,
              rangedWeaponId: u.role === 'archer' || u.role === 'flier' ? eraDef.unlockedRangedWeaponId : undefined,
              eraGearIndex: rp.state.eraIndex,
              squadRole: u.role,
              factionBannerColor: u.color || (u.isGuard ? '#38bdf8' : rp.state.palette.primary),
              posture: rp.state.posture,
              bodyPose: rp.state.bodyPose,
            });
            if (u.isCmd || u.isGuard || vTier >= 1) {
              const rankMesh = buildRankVisualsMesh(
                u.isGuard ? (Math.max(1, vTier) as 0 | 1 | 2 | 3) : vTier,
                Boolean(u.isCmd),
                u.color || (u.isGuard ? '#38bdf8' : rp.state.palette.primary)
              );
              if (rankMesh) unitRig.root.add(rankMesh);
            }
            const unitScale = u.isGuard
              ? 1.12
              : getSquadClassScale(u.role, Boolean(u.isCmd)) * (1 + vTier * 0.035);
            unitRig.root.scale.setScalar(unitScale);
            disableRigShadows(unitRig);
            unitRig.root.position.copy(prevPos);
            unitRig.root.rotation.y = u.yaw;
            unitRig.root.visible = u.alive && !rp.inEditor;
            scene.add(unitRig.root);
            entry = {
              id: u.id,
              role: u.role,
              rig: unitRig,
              pos: prevPos,
              targetPos: new THREE.Vector3(u.x, uy, u.z),
              yaw: u.yaw,
              walkPhase: entry?.walkPhase ?? 0,
              alive: u.alive,
              visualHash: vHash,
            };
            rp.squadRigs.set(u.id, entry);
          } else {
            entry.targetPos.set(u.x, uy, u.z);
            entry.yaw = u.yaw;
            entry.alive = u.alive;
            if (entry.pos.distanceTo(entry.targetPos) > 18) {
              entry.pos.copy(entry.targetPos);
              entry.rig.root.position.copy(entry.pos);
            }
          }
        }
        for (const [id, su] of rp.squadRigs.entries()) {
          if (!activeIds.has(id)) {
            scene.remove(su.rig.root);
            su.rig.dispose();
            rp.squadRigs.delete(id);
          }
        }
      };

      if (existing && existing.metaHash === metaHash) {
        const wasInEditor = Boolean(existing.inEditor);
        const preservedVehicle = liveState ? liveState.vehicleId : existing.state.vehicleId;
        existing.state = { ...nextRpState, vehicleId: preservedVehicle };
        existing.inEditor = meta.inEditor;
        if (meta.inEditor) existing.targetPos.copy(nestSpot);
        if (existing.isGhost !== meta.inEditor) {
          applyRigGhostMode(existing.rig, meta.inEditor);
          existing.isGhost = meta.inEditor;
        }
        syncRemoteVehicleRig(existing);
        syncRemoteCommanderRig(existing, meta.commander);
        if (liveState?.squad) syncRemoteSquadFromState(existing, liveState.squad);
        if (!wasInEditor && meta.inEditor) {
          showToast(`${meta.name} настраивает существо в редакторе…`, 2.6);
        } else if (wasInEditor && !meta.inEditor) {
          showToast(`${meta.name} вернулся из редактора!`, 2.6);
        }
        return;
      }

      const prevVehicleId = liveState ? liveState.vehicleId : existing?.state.vehicleId ?? null;
      if (existing) {
        scene.remove(existing.rig.root);
        existing.rig.dispose();
        disposeRemoteVehicleRig(existing);
        if (existing.commanderRig) {
          scene.remove(existing.commanderRig.root);
          existing.commanderRig.dispose();
        }
        disposeRemoteSquadRigs(existing);
      }
      const rig = buildCreatureRig(resolvedPalette, meta.parts, {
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
      const nextRp: RemotePlayerVisual = {
        state: { ...nextRpState, vehicleId: prevVehicleId },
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
        squadRigs: new Map<string, RemoteSquadUnitVisual>(),
      };
      syncRemoteVehicleRig(nextRp);
      syncRemoteCommanderRig(nextRp, meta.commander);
      if (liveState?.squad) syncRemoteSquadFromState(nextRp, liveState.squad);
      remotePlayers.set(meta.playerId, nextRp);
      if (!existing) {
        showToast(`${meta.name} присоединился к комнате #${activeMqtt?.roomCode ?? ''}!`, 3.0);
      }
    };

    const syncRemotePeerSquadOnState = (rp: RemotePlayerVisual, units: MqttSquadUnitState[] | undefined) => {
      if (!Array.isArray(units)) return;
      if (!rp.squadRigs) rp.squadRigs = new Map<string, RemoteSquadUnitVisual>();
      const activeIds = new Set<string>();
      const eraDef = getEraDefinition(rp.state.eraIndex);
      for (const u of units) {
        if (u.isCmd && rp.commanderRig) continue;
        activeIds.add(u.id);
        const uMult = getSquadClassMultipliers(u.role);
        const uy = Math.max(WATER_LEVEL - 0.3, groundHeightAt(u.x, u.z)) + (uMult.isFlying ? uMult.flightAltitude : 0);
        const vTier = Math.max(0, Math.min(3, Math.floor(u.tier ?? 0))) as 0 | 1 | 2 | 3;
        const vHash = `${u.role}|${u.color ?? ''}|${u.isCmd ? 1 : 0}|${u.isGuard ? 1 : 0}|${vTier}|${rp.state.eraIndex}|${rp.state.posture}`;
        let entry = rp.squadRigs.get(u.id);
        if (!entry || entry.visualHash !== vHash) {
          const prevPos = entry?.pos.clone() ?? new THREE.Vector3(u.x, uy, u.z);
          if (entry) {
            scene.remove(entry.rig.root);
            entry.rig.dispose();
          }
          const unitPalette = u.color
            ? { ...rp.state.palette, primary: u.color, limbs: u.color }
            : rp.state.palette;
          const unitRig = buildCreatureRig(unitPalette, rp.state.parts, {
            maxAnisotropy: 2,
            meleeWeaponId: u.role === 'archer' || u.role === 'flier' ? 'melee_claws' : eraDef.unlockedMeleeWeaponId,
            rangedWeaponId: u.role === 'archer' || u.role === 'flier' ? eraDef.unlockedRangedWeaponId : undefined,
            eraGearIndex: rp.state.eraIndex,
            squadRole: u.role,
            factionBannerColor: u.color || (u.isGuard ? '#38bdf8' : rp.state.palette.primary),
            posture: rp.state.posture,
            bodyPose: rp.state.bodyPose,
          });
          if (u.isCmd || u.isGuard || vTier >= 1) {
            const rankMesh = buildRankVisualsMesh(
              u.isGuard ? (Math.max(1, vTier) as 0 | 1 | 2 | 3) : vTier,
              Boolean(u.isCmd),
              u.color || (u.isGuard ? '#38bdf8' : rp.state.palette.primary)
            );
            if (rankMesh) unitRig.root.add(rankMesh);
          }
          const unitScale = u.isGuard
            ? 1.12
            : getSquadClassScale(u.role, Boolean(u.isCmd)) * (1 + vTier * 0.035);
          unitRig.root.scale.setScalar(unitScale);
          disableRigShadows(unitRig);
          unitRig.root.position.copy(prevPos);
          unitRig.root.rotation.y = u.yaw;
          unitRig.root.visible = u.alive && !rp.inEditor;
          scene.add(unitRig.root);
          entry = {
            id: u.id,
            role: u.role,
            rig: unitRig,
            pos: prevPos,
            targetPos: new THREE.Vector3(u.x, uy, u.z),
            yaw: u.yaw,
            walkPhase: entry?.walkPhase ?? 0,
            alive: u.alive,
            visualHash: vHash,
          };
          rp.squadRigs.set(u.id, entry);
        } else {
          entry.targetPos.set(u.x, uy, u.z);
          entry.yaw = u.yaw;
          entry.alive = u.alive;
          if (entry.pos.distanceTo(entry.targetPos) > 18) {
            entry.pos.copy(entry.targetPos);
            entry.rig.root.position.copy(entry.pos);
          }
        }
      }
      for (const [id, su] of rp.squadRigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(su.rig.root);
          su.rig.dispose();
          rp.squadRigs.delete(id);
        }
      }
    };

    const fireProjectile = (
      origin: THREE.Vector3,
      velocity: THREE.Vector3,
      damage: number,
      owner: 'player' | 'ally' | 'enemy' | 'remote_ally',
      eraIdx: EraIndex,
      gravity = getProjectileGravityForWeapon(undefined, eraIdx),
      extra?: { appliesPoison?: boolean; appliesStun?: boolean; customColor?: string; isCrit?: boolean }
    ) => {
      const proj = projectiles.find((p) => !p.active);
      if (!proj) return;
      proj.active = true;
      proj.owner = owner;
      proj.life = gravity <= 0.01 ? 2.4 : 3.0;
      proj.damage = damage;
      proj.gravity = Math.max(0, gravity);
      proj.appliesPoison = Boolean(extra?.appliesPoison);
      proj.appliesStun = Boolean(extra?.appliesStun);
      proj.isCrit = Boolean(extra?.isCrit);
      proj.pos.copy(origin);
      proj.vel.copy(velocity);
      proj.mesh.position.copy(origin);
      proj.mesh.visible = true;
      proj.trailMesh.visible = true;

      const mat = proj.mesh.material as THREE.MeshStandardMaterial;
      const tMat = proj.trailMesh.material as THREE.MeshBasicMaterial;
      if (extra?.customColor) {
        mat.color.set(extra.customColor);
        tMat.color.set(extra.customColor);
        proj.mesh.scale.set(1.15, 1.0, 1.35);
      } else if (eraIdx >= 5) {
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
        onSettlementsChanged: (records) => {
          syncAllRoomSettlementsToScene(records);
        },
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
            syncRemoteVehicleRig(existing);
            if (st.commander) {
              existing.commanderAlive = st.commander.alive;
              const cy = Math.max(WATER_LEVEL - 0.3, groundHeightAt(st.commander.x, st.commander.z));
              if (!existing.commanderTargetPos) {
                existing.commanderTargetPos = new THREE.Vector3(st.commander.x, cy, st.commander.z);
              } else {
                existing.commanderTargetPos.set(st.commander.x, cy, st.commander.z);
              }
              existing.commanderYaw = st.commander.yaw;
            }
            if (st.squad) {
              syncRemotePeerSquadOnState(existing, st.squad);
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
                appearance: normalizeAppearance(saveRef.current.appearance, saveRef.current.palette),
                posture: saveRef.current.posture ?? 'aquatic',
                bodyPose: normalizeBodyPose(undefined),
                parts: saveRef.current.parts,
                meleeWeaponId: 'melee_claws',
                rangedWeaponId: 'ranged_stone',
                eraIndex: st.era,
                eraSubStage: st.eraSubStage ?? 0,
                inEditor: st.inEditor,
                settlementId: st.settlementId ?? 'player',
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
            disposeRemoteVehicleRig(existing);
            if (existing.commanderRig) {
              scene.remove(existing.commanderRig.root);
              existing.commanderRig.dispose();
            }
            if (existing.squadRigs) {
              for (const su of existing.squadRigs.values()) {
                scene.remove(su.rig.root);
                su.rig.dispose();
              }
              existing.squadRigs.clear();
            }
            remotePlayers.delete(pid);
          }
          if (name) showToast(`${name} вышел из комнаты (город сохранён на 10 мин)`, 3.2);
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
              ev.era,
              typeof ev.gravity === 'number' ? ev.gravity : getProjectileGravityForWeapon(ev.weaponId, ev.era)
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
                    fw.respawnTimer = fw.isRaider ? 9999 : getUnitTrainingDurationSeconds(fw.role);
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
            if (!coopSettingsRef.current.sharedWorldResources) return;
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
          if (ev.type === 'settlement_claim') {
            despawnBotWarriorsForSettlement(ev.settlementId);
            const targetEra = (ev.resetToEra0 ? 0 : ev.eraIndex) as EraIndex;
            const targetSub = (ev.resetToEra0 ? 0 : ev.eraSubStage) as EraSubStage;
            rebuildSettlementVisualById(
              ev.settlementId,
              targetEra,
              targetSub,
              ev.primaryColor,
              ev.secondaryColor
            );
            const slotInfo = getSettlementSlot(ev.settlementId);
            showToast(`${ev.ownerName} занял «${slotInfo.name}» (Эп.${targetEra})!`, 3.4);
            if (activeMqtt.isHost()) {
              sendMqttWorldSnapshot();
            }
            return;
          }
          if (ev.type === 'settlement_update') {
            despawnBotWarriorsForSettlement(ev.settlementId);
            rebuildSettlementVisualById(
              ev.settlementId,
              ev.eraIndex,
              ev.eraSubStage,
              ev.primaryColor,
              ev.secondaryColor
            );
            const slotInfo = getSettlementSlot(ev.settlementId);
            showToast(
              `${ev.byName} развил «${slotInfo.name}»: ${getEraDefinition(ev.eraIndex).name}${ev.eraSubStage === 1 ? ' (II)' : ''}!`,
              3.6
            );
            return;
          }
          if (ev.type === 'coop_settings') {
            coopSettingsRef.current = { ...ev.settings };
            showToast(`${ev.byName} обновил настройки кооператива`, 2.4);
            return;
          }
          if (ev.type === 'wall_damage') {
            const settlement =
              ev.ownerId === 'player'
                ? playerSettlement
                : factionSettlements.get(ev.ownerId as FactionId);
            if (settlement) {
              if (ev.confirmedByHost) {
                const entry = settlement.walls.find((w) => w.id === ev.wallId);
                if (entry) {
                  if (typeof ev.hpLeft === 'number') entry.hp = Math.max(0, Math.min(entry.maxHp, ev.hpLeft));
                  if (typeof ev.destroyed === 'boolean') entry.destroyed = ev.destroyed;
                  entry.timeSinceDamaged = 0;
                  settlementLastAttackedSec.set(ev.ownerId, simElapsedSec);
                  settlement.syncWallVisual(entry.id);
                }
              } else if (activeMqtt.isHost()) {
                const res = settlement.damageWall(ev.wallId, Math.max(1, Math.min(500, ev.damage)));
                if (res) {
                  settlementLastAttackedSec.set(ev.ownerId, simElapsedSec);
                  activeMqtt.publishEvent({
                    type: 'wall_damage',
                    fromId: ev.fromId,
                    ownerId: ev.ownerId,
                    wallId: ev.wallId,
                    damage: ev.damage,
                    confirmedByHost: true,
                    hpLeft: Math.max(0, Math.round(res.hpLeft)),
                    destroyed: res.destroyed,
                  });
                }
              }
            }
            return;
          }
          if (ev.type === 'conquest_choice') {
            const fIdx = state.factions.findIndex((f) => f.id === ev.factionId);
            if (fIdx >= 0) {
              const res = applyConquestDecision(state.factions[fIdx], ev.action);
              state.factions[fIdx] = res.updated;
              if (res.updated.relation === 'destroyed') {
                for (let i = factionWarriors.length - 1; i >= 0; i--) {
                  if (factionWarriors[i].factionId === res.updated.id) {
                    scene.remove(factionWarriors[i].rig.root);
                    factionWarriors[i].rig.dispose();
                    factionWarriors.splice(i, 1);
                  }
                }
              }
              rebuildFactionSettlement(res.updated);
              showToast(`${ev.byName}: ${res.summary}`, 3.8);
              syncHudQuick();
            }
            return;
          }
          if (ev.type === 'pvp_hit') {
            if (
              coopSettingsRef.current.friendlyFire &&
              ev.targetPlayerId === activeMqtt.playerId &&
              gameStateRef.current === 'playing'
            ) {
              const dmg = Math.max(1, Math.min(200, Math.round(ev.damage)));
              applyPlayerOrVehicleDamage(dmg, {
                prefix: `${ev.fromName} `,
                trauma: 0.45,
                color: '#f43f5e',
                attackKind: 'melee',
              });
            }
            return;
          }
          if (ev.type === 'camp_contribute') {
            if (coopSettingsRef.current.separateSettlements) return;
            const wAdd = Math.max(0, Math.min(50, Math.round(ev.wood || 0)));
            const sAdd = Math.max(0, Math.min(50, Math.round(ev.stone || 0)));
            const oAdd = Math.max(0, Math.min(50, Math.round(ev.ore || 0)));
            state.campResources.wood += wAdd;
            state.campResources.stone += sAdd;
            state.campResources.ore += oAdd;
            return;
          }
          if (ev.type === 'era_up') {
            if (coopSettingsRef.current.separateSettlements) return;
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
            rebuildSettlementVisualById(
              homeSettlementId,
              nextEra,
              nextSub,
              saveRef.current.palette.primary,
              saveRef.current.palette.secondary
            );
            refreshAlliesEraGear();
            soundEngine.play('horn');
            showToast(
              `${ev.byName} развил общую базу: ${getEraDefinition(nextEra).name}${nextSub === 1 ? ' (II)' : ''}!`,
              4.0
            );
            return;
          }
          if (ev.type === 'revive') {
            if (
              ev.targetId === activeMqtt.playerId &&
              (state.respawn.active || gameStateRef.current === 'gameover' || state.needs.hp <= 0)
            ) {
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
      const nearCampLight = Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) < 26;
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

    const _ndcVec = new THREE.Vector3();
    const getCrosshairRayDir = (out: THREE.Vector3): THREE.Vector3 => {
      // Smoothly match reticle position: center (0) during near-FPS aiming, elevated (AIM_RETICLE_NDC_Y) in hip-fire!
      const activeNdcY = THREE.MathUtils.lerp(AIM_RETICLE_NDC_Y, 0, aimBlend);
      _ndcVec.set(0, activeNdcY, 0.5).unproject(camera);
      return out.copy(_ndcVec).sub(camera.position).normalize();
    };

    const computeAimPoint = (autoLockRange: number, maxRange: number): THREE.Vector3 => {
      getCrosshairRayDir(_v1);
      const camOrigin = camera.position;

      // Only apply soft target lock when Auto-Aim is enabled in settings!
      if (autoAimEnabledRef.current) {
        let bestTarget: THREE.Vector3 | null = null;
        let bestAngle = 0.12;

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
            const by = getBossWorldBaseY(b.state.def, groundHeightAt(b.state.x, b.state.z), WATER_LEVEL, b.state.sizeMult || 1);
            // Direct ray hit against full boss body (head, torso, flanks) takes priority so aiming at head hits head!
            const rayT = rayHitBossBody(
              b.state,
              by,
              camOrigin.x,
              camOrigin.y,
              camOrigin.z,
              _v1.x,
              _v1.y,
              _v1.z,
              autoLockRange + 18
            );
            if (rayT !== null) {
              return new THREE.Vector3(
                camOrigin.x + _v1.x * rayT,
                camOrigin.y + _v1.y * rayT,
                camOrigin.z + _v1.z * rayT
              );
            }
            const vol = computeBossHitVolume(b.state, by);
            consider(new THREE.Vector3(b.state.x, vol.centerY, b.state.z), 0);
          }
        }

        if (bestTarget) return bestTarget;
      }

      const step = 1.15;
      for (let d = 3.2; d <= maxRange; d += step) {
        const px = camOrigin.x + _v1.x * d;
        const py = camOrigin.y + _v1.y * d;
        const pz = camOrigin.z + _v1.z * d;
        const gy = sampleGroundY(px, pz, py);
        if (py <= gy + 0.12) return new THREE.Vector3(px, gy + 0.15, pz);
        if (py <= gy + 7.2) {
          const hitWall = findClosestWallAtPoint(px, pz, 0.95, cachedWalls, homeSettlementId);
          if (hitWall && !hitWall.destroyed && py <= gy + (hitWall.wallHeight ?? 4.5) + 0.4) {
            return new THREE.Vector3(px, py, pz);
          }
        }
      }
      const ex = camOrigin.x + _v1.x * maxRange;
      const ez = camOrigin.z + _v1.z * maxRange;
      return new THREE.Vector3(ex, Math.max(sampleGroundY(ex, ez, playerPos.y) + 0.3, camOrigin.y + _v1.y * maxRange), ez);
    };

    const resolveAimOrderTarget = (): {
      point: THREE.Vector3;
      targetId: string | null;
      targetSettlementId: string | null;
      targetWallId: string | null;
      label: string;
      isHomeCamp: boolean;
    } => {
      getCrosshairRayDir(_v1);
      const camOrigin = camera.position;
      let bestEntity: { point: THREE.Vector3; targetId: string; label: string; angle: number } | null = null;
      const maxAngle = 0.21; // Generous crosshair cone so F1/F2/F3 reliably recognizes aimed targets

      const checkEntity = (pos: THREE.Vector3, yOff: number, id: string, label: string) => {
        const refOrigin = state.respawn.active ? camOrigin : playerPos;
        if (pos.distanceTo(refOrigin) > (state.respawn.active ? 145 : 95)) return;
        _v2.copy(pos).add(new THREE.Vector3(0, yOff, 0)).sub(camOrigin);
        const len = _v2.length();
        if (len < 1.2) return;
        _v2.divideScalar(len);
        const angle = Math.acos(Math.max(-1, Math.min(1, _v1.dot(_v2))));
        if (angle < maxAngle && (!bestEntity || angle < bestEntity.angle)) {
          bestEntity = { point: pos.clone(), targetId: id, label, angle };
        }
      };

      for (const b of bossEntries) {
        if (b.state.state === 'dead') continue;
        const by = groundHeightAt(b.state.x, b.state.z);
        checkEntity(new THREE.Vector3(b.state.x, by, b.state.z), 2.1, b.state.def.id, b.state.def.name);
      }
      for (const fw of factionWarriors) {
        if (!fw.alive || fw.isVassalHelper) continue;
        const fac = state.factions.find((f) => f.id === fw.factionId);
        if (fac?.relation === 'hostile' || fw.isRaider) {
          checkEntity(
            fw.pos,
            1.0 * fw.baseScale,
            fw.id,
            fw.isCommander ? FACTION_COMMANDER_NAMES[fw.factionId] : (fac?.name ?? 'Враг')
          );
        }
      }
      for (const w of wildActors) {
        if (w.state === 'ko') continue;
        checkEntity(w.pos, 0.9 * w.baseScale, w.id, w.name);
      }

      // Also check aimed enemy Main Hall / Gate / Wall directly along the crosshair ray!
      let bestWallAim: { wall: SolidWallCollider; angle: number } | null = null;
      for (const cw of cachedWalls) {
        if (cw.destroyed || cw.isStructure || cw.isRamp || cw.isGateBridge) continue;
        if (cw.ownerId === homeSettlementId || cw.ownerId === 'player') continue;
        const fac = state.factions.find((f) => f.id === cw.ownerId);
        if (fac?.relation === 'destroyed') continue;
        const dist = Math.hypot(cw.centerX - playerPos.x, cw.centerZ - playerPos.z);
        if (dist > 95) continue;
        const wy = groundHeightAt(cw.centerX, cw.centerZ) + (cw.isMainHall ? 2.6 : (cw.wallHeight ?? 2.4) * 0.55);
        _v2.set(cw.centerX - camOrigin.x, wy - camOrigin.y, cw.centerZ - camOrigin.z);
        const len = _v2.length();
        if (len < 1.2) continue;
        _v2.divideScalar(len);
        const angle = Math.acos(Math.max(-1, Math.min(1, _v1.dot(_v2))));
        const thresh = cw.isMainHall ? 0.24 : 0.17;
        if (angle < thresh && (!bestWallAim || (cw.isMainHall && !bestWallAim.wall.isMainHall && angle < 0.22) || angle < bestWallAim.angle)) {
          bestWallAim = { wall: cw, angle };
        }
      }

      // If directly aiming at an enemy wall/gate/Main Hall (closer in angle than any creature), resolve with breach-first priority!
      if (bestWallAim && (!bestEntity || bestWallAim.angle < (bestEntity as { angle: number }).angle + 0.05)) {
        const w = bestWallAim.wall;
        const fac = state.factions.find((f) => f.id === w.ownerId);
        const siege = resolveSiegePriorityTarget(w.ownerId, playerPos.x, playerPos.z, cachedWalls, {
          preferredWallId: w.isMainHall ? null : w.id,
        });
        const chosen = siege.targetWall ?? w;
        const label =
          siege.stage === 'attack_hall'
            ? `Главное здание (${fac?.name ?? 'врага'})`
            : chosen.isGate
              ? `Ворота (${fac?.name ?? 'врага'})`
              : `Стена (${fac?.name ?? 'врага'})`;
        return {
          point: new THREE.Vector3(chosen.centerX, groundHeightAt(chosen.centerX, chosen.centerZ), chosen.centerZ),
          targetId: null,
          targetSettlementId: w.ownerId,
          targetWallId: chosen.isMainHall ? null : chosen.id,
          label,
          isHomeCamp: false,
        };
      }

      if (bestEntity) {
        const be = bestEntity as { point: THREE.Vector3; targetId: string; label: string };
        return {
          point: be.point,
          targetId: be.targetId,
          targetSettlementId: null,
          targetWallId: null,
          label: be.label,
          isHomeCamp: false,
        };
      }

      // Terrain point under elevated crosshair
      const maxRange = 88;
      let hitPoint: THREE.Vector3 | null = null;
      for (let d = 3.5; d <= maxRange; d += 1.2) {
        const px = camOrigin.x + _v1.x * d;
        const py = camOrigin.y + _v1.y * d;
        const pz = camOrigin.z + _v1.z * d;
        const gy = groundHeightAt(px, pz);
        if (py <= gy + 0.15) {
          hitPoint = new THREE.Vector3(px, gy, pz);
          break;
        }
      }
      if (!hitPoint) {
        const ex = camOrigin.x + _v1.x * 38;
        const ez = camOrigin.z + _v1.z * 38;
        hitPoint = new THREE.Vector3(ex, groundHeightAt(ex, ez), ez);
      }

      const nearHome = Math.hypot(hitPoint.x - homeCampPos.x, hitPoint.z - homeCampPos.z) < 16.5;
      if (nearHome) {
        return {
          point: new THREE.Vector3(homeCampPos.x, groundHeightAt(homeCampPos.x, homeCampPos.z), homeCampPos.z),
          targetId: null,
          targetSettlementId: null,
          targetWallId: null,
          label: 'Замок',
          isHomeCamp: true,
        };
      }

      // Check if the aimed ground point falls inside/next to an enemy settlement -> lock siege onto that settlement!
      for (const fac of state.factions) {
        if (fac.id === homeSettlementId || fac.relation === 'destroyed') continue;
        const fRadius = getSettlementRingSpec(fac.eraIndex, fac.eraSubStage ?? 0).wallRadius;
        if (Math.hypot(hitPoint.x - fac.posX, hitPoint.z - fac.posZ) <= fRadius + 6.5) {
          const siege = resolveSiegePriorityTarget(fac.id, hitPoint.x, hitPoint.z, cachedWalls);
          if (siege.targetWall) {
            const chosen = siege.targetWall;
            return {
              point: new THREE.Vector3(chosen.centerX, groundHeightAt(chosen.centerX, chosen.centerZ), chosen.centerZ),
              targetId: null,
              targetSettlementId: fac.id,
              targetWallId: chosen.isMainHall ? null : chosen.id,
              label:
                siege.stage === 'attack_hall'
                  ? `Главное здание (${fac.name})`
                  : chosen.isGate
                    ? `Ворота (${fac.name})`
                    : `Стена (${fac.name})`,
              isHomeCamp: false,
            };
          }
        }
      }

      return {
        point: hitPoint,
        targetId: null,
        targetSettlementId: null,
        targetWallId: null,
        label: 'Точка',
        isHomeCamp: false,
      };
    };

    const performMeleeAttack = () => {
      if (
        gameStateRef.current !== 'playing' ||
        state.respawn.active ||
        state.sleepTimer > 0 ||
        state.playerStunTimer > 0 ||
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
        const wBox = computeWildHitbox({
          posY: w.pos.y,
          baseScale: w.baseScale,
          isFlying: w.isFlying,
          isAquatic: w.isAquatic,
        });
        const reach = hitCalc.range + Math.max(0.45, wBox.radiusXZ * 0.72);
        const cone = isTargetInMeleeCone(playerPos, playerYaw, w.pos, reach, hitCalc.coneDeg + 10);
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
        // Allow melee swings to connect cleanly against swooping winged enemies up to ~2.9m above player
        const verticalGap = Math.abs(fw.pos.y - playerPos.y);
        if (verticalGap > 2.95) continue;
        const coneTarget = verticalGap > 0.4 ? new THREE.Vector3(fw.pos.x, playerPos.y, fw.pos.z) : fw.pos;
        const cone = isTargetInMeleeCone(playerPos, playerYaw, coneTarget, hitCalc.range + 0.55 * Math.max(1, fw.baseScale * 0.85), hitCalc.coneDeg);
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
        const by = getBossWorldBaseY(b.state.def, groundHeightAt(b.state.x, b.state.z), WATER_LEVEL, b.state.sizeMult || 1);
        const vol = computeBossHitVolume(b.state, by);
        const swingPtX = playerPos.x + Math.sin(playerYaw) * (hitCalc.range * 0.72);
        const swingPtY = playerPos.y + 1.1;
        const swingPtZ = playerPos.z + Math.cos(playerYaw) * (hitCalc.range * 0.72);
        const directBodyHit = hitTestBossBody(
          b.state,
          by,
          swingPtX,
          swingPtY,
          swingPtZ,
          hitCalc.range * 0.55
        );
        const bPos = new THREE.Vector3(b.state.x, Math.max(vol.minY, Math.min(vol.maxY, playerPos.y)), b.state.z);
        const cone = isTargetInMeleeCone(
          playerPos,
          playerYaw,
          bPos,
          hitCalc.range + Math.max(vol.halfWidth, vol.halfLength) + 0.9,
          hitCalc.coneDeg + 20
        );
        if (directBodyHit || cone.hit) {
          damageBoss(b, hitCalc.damage, 'melee', { isCrit: hitCalc.isCrit });
          hitAny = true;
        }
      }

      // Optional PvP melee hits when Host enables Friendly Fire in Co-op Settings
      if (activeMqtt && coopSettingsRef.current.friendlyFire) {
        for (const rp of remotePlayers.values()) {
          if (rp.inEditor || rp.state.hp <= 0) continue;
          const cone = isTargetInMeleeCone(playerPos, playerYaw, rp.curPos, hitCalc.range + 0.6, hitCalc.coneDeg);
          if (cone.hit) {
            activeMqtt.publishEvent({
              type: 'pvp_hit',
              fromId: activeMqtt.playerId,
              targetPlayerId: rp.state.playerId,
              damage: hitCalc.damage,
              fromName: activeMqtt.playerName,
            });
            spawnFloatingDamage(rp.curPos, `-${hitCalc.damage}`, '#f43f5e');
            spawnParticles(rp.curPos.clone().add(new THREE.Vector3(0, 1, 0)), 10, '#f43f5e', 4.0, 0.9);
            state.hitmarkerTimer = 0.2;
            hitAny = true;
          }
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

      // Close-range LMB melee also chops standing trees and mines stone/iron ore deposits!
      if (!hitAny) {
        let bestMeleeRes: { kind: 'resource' | 'stone'; index: number; dist: number } | null = null;
        for (let ri = 0; ri < worldProps.resourceNodes.length; ri++) {
          const r = worldProps.resourceNodes[ri];
          if (r.collected) continue;
          if (r.subtype !== 'tree' && r.subtype !== 'ore_deposit') continue;
          const d = Math.hypot(r.position.x - playerPos.x, r.position.z - playerPos.z);
          if (d <= 3.6 && Math.abs(r.position.y - playerPos.y) < 3.6 && (!bestMeleeRes || d < bestMeleeRes.dist)) {
            bestMeleeRes = { kind: 'resource', index: ri, dist: d };
          }
        }
        for (let si = 0; si < worldProps.stoneNodes.length; si++) {
          const s = worldProps.stoneNodes[si];
          if (s.collected || !s.isDeposit) continue;
          const d = Math.hypot(s.position.x - playerPos.x, s.position.z - playerPos.z);
          if (d <= 4.1 && Math.abs(s.position.y - playerPos.y) < 3.4 && (!bestMeleeRes || d < bestMeleeRes.dist)) {
            bestMeleeRes = { kind: 'stone', index: si, dist: d };
          }
        }
        if (bestMeleeRes) {
          if (bestMeleeRes.kind === 'resource') {
            strikeResourceNode(worldProps.resourceNodes[bestMeleeRes.index], bestMeleeRes.index);
          } else {
            strikeStoneNode(worldProps.stoneNodes[bestMeleeRes.index], bestMeleeRes.index);
          }
          hitAny = true;
        }
      }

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
            const dnaG = f.isDeepSea ? 8 : 2;
            state.dnaPoints += dnaG;
            grantPlayerXp(f.isDeepSea ? 24 : 10);
            const ate = applyFoodEffect(
              state.needs,
              'fish',
              metricsRef.current.derived.diet,
              metricsRef.current.derived.maxHp,
              metricsRef.current.derived.harvestBonus,
              metricsRef.current.derived.foodBenefitMult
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
        state.respawn.active ||
        state.sleepTimer > 0 ||
        state.playerStunTimer > 0 ||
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
      const shoulderOrigin = new THREE.Vector3(
        playerPos.x + Math.cos(playerYaw) * 0.42,
        playerPos.y + 1.38,
        playerPos.z - Math.sin(playerYaw) * 0.42
      );
      const projGravity = getProjectileGravityForWeapon(weapon.id, state.eraIndex);
      const effectiveSpread =
        !autoAimEnabledRef.current && isAimingRanged
          ? 0
          : projGravity <= 0.01 && isAimingRanged
            ? 0
            : isAimingRanged
              ? vision.spreadAngleRad * 0.22
              : vision.spreadAngleRad * 0.62;

      let launchVel: { x: number; y: number; z: number };
      if (!autoAimEnabledRef.current) {
        // True manual aiming: zero target snap, zero automatic gravity compensation — player leads & arcs manually!
        getCrosshairRayDir(_v1);
        launchVel = computeManualBallisticVelocity(
          _v1,
          weapon.projectileSpeed ?? 31.2,
          effectiveSpread
        );
      } else {
        const targetPoint = computeAimPoint(vision.autoLockRange, Math.min(weapon.range, vision.effectiveRangeMeters + 16));
        launchVel = computeAimLaunchVelocity(
          shoulderOrigin,
          targetPoint,
          weapon.projectileSpeed ?? 31.2,
          projGravity,
          effectiveSpread
        );
      }

      const atkSpdR = Math.max(0.75, metricsRef.current.derived.attackSpeedMult);
      rangedCd = Math.max(0.32, weapon.cooldown / atkSpdR);
      rangedRecoil = 1.0;
      attackAnim = 0.72;
      state.ammo = ammoRes.nextAmmo;
      state.inventory.stones = state.ammo.stones;
      state.needs.stamina = Math.max(0, state.needs.stamina - weapon.staminaCost);
      soundEngine.play('throw');

      const baseRangedDmg = computeCombatDamage('ranged', metricsRef.current.derived, state.skills);
      const isRangedCrit = Math.random() < (metricsRef.current.derived.critChance ?? 0);
      const dmg = isRangedCrit ? Math.round(baseRangedDmg * 1.5) : baseRangedDmg;
      fireProjectile(
        shoulderOrigin,
        new THREE.Vector3(launchVel.x, launchVel.y, launchVel.z),
        dmg,
        'player',
        state.eraIndex,
        projGravity,
        { isCrit: isRangedCrit }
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
          gravity: projGravity,
        });
      }
      syncHudQuick();
    };

    const getCargoMultiplier = () => {
      if (!state.activeVehicleId) return 1;
      const vDef = VEHICLES_BY_ID[state.activeVehicleId];
      return vDef ? vDef.cargoMult : 1;
    };

    function strikeResourceNode(r: (typeof worldProps.resourceNodes)[number], ri: number) {
      const cargoMult = getCargoMultiplier();
      // Swing & turn toward node when chopping trees or mining iron ore veins!
      if (r.maxHits > 1) {
        playerYaw = Math.atan2(r.position.x - playerPos.x, r.position.z - playerPos.z);
        attackAnim = 1.0;
      }

      const hit = worldProps.hitResourceNode(r);
      const chipColor =
        r.kind === 'pearl'
          ? '#f5d0fe'
          : r.kind === 'ore'
            ? hit.depleted
              ? '#fb923c'
              : '#e2e8f0'
            : '#c28840';
      spawnParticles(
        r.position,
        hit.depleted ? 10 : 5,
        chipColor,
        hit.depleted ? 3.8 : 2.9,
        hit.depleted ? 0.95 : 0.72
      );

      if (!hit.depleted) {
        soundEngine.play('hit');
        showToast(`${r.label} (${hit.hitsTaken}/${hit.maxHits})`, 1.25);
        return;
      }

      activeMqtt?.publishEvent({
        type: 'gather',
        fromId: activeMqtt.playerId,
        kind: 'resource',
        index: ri,
      });

      if (r.kind === 'pearl') {
        state.inventory.pearls += r.yieldAmount;
        state.dnaPoints += 3;
        grantPlayerXp(16);
        state.gatheredCount += 1;
        soundEngine.play('dna');
        showToast(`Жемчуг +${r.yieldAmount} (редкий ресурс, +3 ДНК)`);
        syncHudQuick();
        return;
      }

      if (r.kind === 'wood') {
        // Fallen logs strictly yield 1 wood; standing trees scale by size class (2/3/4) + harvest/cargo bonus
        const bonus =
          r.subtype === 'log'
            ? 1
            : Math.max(
                r.yieldAmount,
                Math.round(r.yieldAmount * (1 + metricsRef.current.derived.harvestBonus) * cargoMult)
              );
        state.campResources.wood += bonus;
        activeMqtt?.publishEvent({
          type: 'camp_contribute',
          fromId: activeMqtt.playerId,
          wood: bonus,
          stone: 0,
          ore: 0,
          byName: activeMqtt.playerName,
        });
        state.dnaPoints += r.subtype === 'tree' && r.yieldAmount >= 4 ? 2 : 1;
        grantPlayerXp(r.subtype === 'tree' ? 12 : 7);
        state.gatheredCount += 1;
        soundEngine.play('pickup');
        showToast(
          r.subtype === 'log'
            ? `Поваленное бревно: Древесина +${bonus}`
            : `Срублено (${r.label}): Древесина +${bonus}${cargoMult > 1 ? ' (повозка ×2)' : ''}`
        );
        syncHudQuick();
        return;
      }

      // Iron ore vein (3–4 ore + 1 stone) or single ore chunk (1 ore)
      const oreGain =
        r.subtype === 'ore_chunk'
          ? Math.max(1, Math.round(1 * cargoMult))
          : Math.max(
              r.yieldAmount,
              Math.round(r.yieldAmount * (1 + metricsRef.current.derived.harvestBonus) * cargoMult)
            );
      const bonusStone = r.subtype === 'ore_deposit' ? Math.max(1, Math.round(1 * cargoMult)) : 0;
      state.campResources.ore += oreGain;
      if (bonusStone > 0) state.campResources.stone += bonusStone;
      activeMqtt?.publishEvent({
        type: 'camp_contribute',
        fromId: activeMqtt.playerId,
        wood: 0,
        stone: bonusStone,
        ore: oreGain,
        byName: activeMqtt.playerName,
      });
      state.dnaPoints += r.subtype === 'ore_deposit' ? 2 : 1;
      grantPlayerXp(r.subtype === 'ore_deposit' ? 14 : 9);
      state.gatheredCount += 1;
      soundEngine.play('pickup');
      showToast(
        bonusStone > 0
          ? `Железная руда +${oreGain}, Камень +${bonusStone}${cargoMult > 1 ? ' (повозка ×2)' : ''}`
          : `Железная руда +${oreGain}`
      );
      syncHudQuick();
    }

    function strikeStoneNode(s: (typeof worldProps.stoneNodes)[number], si: number) {
      const cargoMult = getCargoMultiplier();
      if (s.maxHits > 1) {
        playerYaw = Math.atan2(s.position.x - playerPos.x, s.position.z - playerPos.z);
        attackAnim = 1.0;
      }

      const hit = worldProps.hitStoneNode(s);
      spawnParticles(
        s.position,
        hit.depleted ? 9 : 5,
        '#cbd5e1',
        hit.depleted ? 3.5 : 2.7,
        hit.depleted ? 0.9 : 0.7
      );

      if (!hit.depleted) {
        soundEngine.play('hit');
        showToast(`${s.label} (${hit.hitsTaken}/${hit.maxHits})`, 1.25);
        return;
      }

      activeMqtt?.publishEvent({
        type: 'gather',
        fromId: activeMqtt.playerId,
        kind: 'stone',
        index: si,
      });

      const stoneGain = s.isDeposit
        ? Math.max(
            s.yieldAmount,
            Math.round(s.yieldAmount * (1 + metricsRef.current.derived.harvestBonus) * cargoMult)
          )
        : Math.max(1, Math.round(s.yieldAmount * cargoMult));
      const picked = addWorldStoneAmmo(state.ammo, s.isDeposit ? 3 : 1);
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
      state.dnaPoints += 1;
      grantPlayerXp(s.isDeposit ? 11 : 6);
      soundEngine.play('pickup');
      showToast(
        picked.added > 0
          ? `Камень +${stoneGain} (и +${picked.added} снар.)`
          : `Камень +${stoneGain}`
      );
      syncHudQuick();
    }

    const collectNearbyResourceCandidates = (pickupRadius: number): {
      best: ResourceInteractCandidate | null;
      byId: Map<
        string,
        | { type: 'resource'; index: number; node: (typeof worldProps.resourceNodes)[number] }
        | { type: 'stone'; index: number; node: (typeof worldProps.stoneNodes)[number] }
        | { type: 'fruit'; index: number; node: (typeof worldProps.fruitNodes)[number] }
      >;
    } => {
      const candidates: ResourceInteractCandidate[] = [];
      const byId = new Map<
        string,
        | { type: 'resource'; index: number; node: (typeof worldProps.resourceNodes)[number] }
        | { type: 'stone'; index: number; node: (typeof worldProps.stoneNodes)[number] }
        | { type: 'fruit'; index: number; node: (typeof worldProps.fruitNodes)[number] }
      >();

      for (let ri = 0; ri < worldProps.resourceNodes.length; ri++) {
        const r = worldProps.resourceNodes[ri];
        if (r.collected) continue;
        const horiz = Math.hypot(r.position.x - playerPos.x, r.position.z - playerPos.z);
        const dy = Math.abs(r.position.y - playerPos.y);
        const isOreDeposit = r.subtype === 'ore_deposit';
        if (horiz > pickupRadius + (isOreDeposit ? 1.1 : 0.6) || dy > 4.2) continue;
        const dist =
          r.subtype === 'tree'
            ? horiz
            : isOreDeposit
              ? Math.max(0, horiz - 0.85)
              : Math.min(horiz, r.position.distanceTo(playerPos));
        const kind: ResourceInteractCandidate['kind'] =
          r.kind === 'pearl'
            ? 'pearl'
            : r.kind === 'ore'
              ? 'ore'
              : r.subtype === 'log'
                ? 'log'
                : 'tree';
        const cid = `res_${ri}`;
        candidates.push({ kind, distance: dist, id: cid });
        byId.set(cid, { type: 'resource', index: ri, node: r });
      }

      for (let si = 0; si < worldProps.stoneNodes.length; si++) {
        const s = worldProps.stoneNodes[si];
        if (s.collected) continue;
        const horiz = Math.hypot(s.position.x - playerPos.x, s.position.z - playerPos.z);
        const dy = Math.abs(s.position.y - playerPos.y);
        if (horiz > pickupRadius + (s.isDeposit ? 1.15 : 0.4) || dy > 3.6) continue;
        const dist = s.isDeposit ? Math.max(0, horiz - 0.95) : horiz;
        const cid = `stone_${si}`;
        candidates.push({ kind: 'stone', distance: dist, id: cid });
        byId.set(cid, { type: 'stone', index: si, node: s });
      }

      for (let ni = 0; ni < worldProps.fruitNodes.length; ni++) {
        const fn = worldProps.fruitNodes[ni];
        if (!fn.hasFruit) continue;
        const horiz = Math.hypot(fn.position.x - playerPos.x, fn.position.z - playerPos.z);
        const dy = Math.abs(fn.position.y - playerPos.y);
        if (horiz > pickupRadius + 0.5 || dy > 3.6) continue;
        const cid = `fruit_${ni}`;
        candidates.push({ kind: 'fruit', distance: horiz, id: cid });
        byId.set(cid, { type: 'fruit', index: ni, node: fn });
      }

      return { best: pickBestResourceCandidate(candidates, pickupRadius), byId };
    };

    const performInteract = () => {
      if (gameStateRef.current !== 'playing' || state.respawn.active || state.sleepTimer > 0) return;
      const cargoMult = getCargoMultiplier();
      const pickupRadius = state.activeVehicleId ? RESOURCE_PICKUP_RADIUS_VEHICLE_M : RESOURCE_PICKUP_RADIUS_M;

      // Evaluate candidates across all 4 strict priority tiers
      let reviveTarget: ReturnType<typeof remotePlayers.values> extends IterableIterator<infer T> ? T | null : never = null;
      if (activeMqtt) {
        for (const rp of remotePlayers.values()) {
          if (rp.inEditor || rp.state.hp > 0) continue;
          if (rp.curPos.distanceTo(playerPos) < 4.8) {
            reviveTarget = rp;
            break;
          }
        }
      }

      const bossDropTarget = bossLootDrops.find((d) => !d.collected && d.pos.distanceTo(playerPos) < 7.0) ?? null;

      let nearSpaceport = false;
      if (state.eraIndex === 6) {
        const spWallR = getSettlementRingSpec(6, state.eraSubStage).wallRadius;
        const spWorldX = homeCampPos.x - 1.5;
        const spWorldZ = homeCampPos.z - (spWallR + 5.6);
        nearSpaceport = Math.hypot(playerPos.x - spWorldX, playerPos.z - spWorldZ) < 11.5;
      }

      const nearOwnCamp = Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) < 15.5;

      const humanClaimedNow = getAllHumanClaimedSettlementIds();
      let nearFactionTarget: (typeof state.factions)[number] | null = null;
      for (const f of state.factions) {
        if (humanClaimedNow.has(f.id)) continue;
        if (Math.hypot(playerPos.x - f.posX, playerPos.z - f.posZ) < 16.5) {
          nearFactionTarget = f;
          break;
        }
      }

      const { best: nearestRes, byId: resLookup } = collectNearbyResourceCandidates(pickupRadius);

      const fishReach =
        state.activeVehicleId === 'raft_boat' ||
        state.activeVehicleId === 'sail_boat' ||
        state.activeVehicleId === 'modern_boat'
          ? 6.5
          : 3.6;
      let nearestFishIdx = -1;
      let nearestFishDist = Infinity;
      for (let fi = 0; fi < worldProps.fishAgents.length; fi++) {
        const f = worldProps.fishAgents[fi];
        if (!f.alive) continue;
        const d = Math.hypot(f.x - playerPos.x, f.z - playerPos.z);
        if (d < fishReach && Math.abs(f.y - playerPos.y) < 4.5 && d < nearestFishDist) {
          nearestFishDist = d;
          nearestFishIdx = fi;
        }
      }

      const groundY = groundHeightAt(playerPos.x, playerPos.z);
      const nearLake = findMiniLakeAt(playerPos.x, playerPos.z, 3.6);
      const nearShoreWater = !nearLake && (groundY < 0.85 || playerPos.y <= WATER_LEVEL + 0.6);

      const decision = resolveInteractPriority({
        hasReviveAlly: Boolean(reviveTarget),
        hasBossDrop: Boolean(bossDropTarget),
        hasSpaceport: nearSpaceport,
        hasOwnCamp: nearOwnCamp,
        hasDiplomacyNpc: Boolean(nearFactionTarget),
        nearestResource: nearestRes,
        resourcePickupRadius: pickupRadius,
        hasFish: nearestFishIdx >= 0,
        hasLakeWater: Boolean(nearLake),
        hasShoreWater: nearShoreWater,
      });

      if (decision.category === 'revive' && reviveTarget && activeMqtt) {
        activeMqtt.publishEvent({
          type: 'revive',
          fromId: activeMqtt.playerId,
          targetId: reviveTarget.state.playerId,
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          byName: activeMqtt.playerName,
        });
        reviveTarget.state.hp = Math.round(reviveTarget.state.maxHp * 0.65);
        spawnParticles(reviveTarget.curPos, 18, '#38bdf8', 4.6, 1.1);
        soundEngine.play('dna');
        showToast(`Вы подняли напарника ${reviveTarget.state.name}!`, 3.0);
        return;
      }

      if (decision.category === 'boss_drop' && bossDropTarget) {
        collectBossTrophyDrop(bossDropTarget);
        return;
      }

      if (decision.category === 'spaceport') {
        if (isHomeVisit) {
          returnFromHomeVisitRef.current();
        } else {
          launchSpaceRef.current();
        }
        return;
      }

      if (decision.category === 'camp') {
        setCampModalOpen(true);
        return;
      }

      if (decision.category === 'diplomacy' && nearFactionTarget) {
        if (nearFactionTarget.relation !== 'destroyed' && isFactionMainHallDestroyed(nearFactionTarget.id)) {
          setConquestFaction({ ...nearFactionTarget });
          return;
        }
        setDiplomacyFactionId(nearFactionTarget.id);
        return;
      }

      if (decision.category === 'resource') {
        const entry = resLookup.get(decision.resource.id);
        if (entry) {
          if (entry.type === 'resource') {
            strikeResourceNode(entry.node, entry.index);
            return;
          }
          if (entry.type === 'stone') {
            strikeStoneNode(entry.node, entry.index);
            return;
          }
          if (entry.type === 'fruit') {
            worldProps.markFruitCollected(entry.node);
            activeMqtt?.publishEvent({
              type: 'gather',
              fromId: activeMqtt.playerId,
              kind: 'fruit',
              index: entry.index,
            });
            state.gatheredCount += 1;
            state.dnaPoints += 1;
            grantPlayerXp(8);
            if (state.needs.hunger < 85) {
              const ate = applyFoodEffect(
                state.needs,
                'fruit',
                metricsRef.current.derived.diet,
                metricsRef.current.derived.maxHp,
                metricsRef.current.derived.harvestBonus,
                metricsRef.current.derived.foodBenefitMult
              );
              state.needs = ate.needs;
              showToast(`Плоды (+1 ДНК) · ${ate.message}`);
            } else {
              state.inventory.fruits += Math.round(1 * cargoMult);
              showToast(`Плоды в запас (+${Math.round(1 * cargoMult)}, +1 ДНК)`);
            }
            spawnParticles(entry.node.position, 10, '#f472b6', 3.4, 0.95);
            soundEngine.play('eat');
            return;
          }
        }
      }

      if (decision.category === 'fish' && nearestFishIdx >= 0) {
        const f = worldProps.fishAgents[nearestFishIdx];
        f.alive = false;
        f.respawnTimer = f.isDeepSea ? 26 : 18;
        activeMqtt?.publishEvent({
          type: 'gather',
          fromId: activeMqtt.playerId,
          kind: 'fish',
          index: nearestFishIdx,
        });
        state.gatheredCount += 1;
        const dnaG = f.isDeepSea ? 8 : 2;
        state.dnaPoints += dnaG;
        grantPlayerXp(f.isDeepSea ? 26 : 10);
        if (state.needs.hunger < 82 && !f.isDeepSea) {
          const ate = applyFoodEffect(
            state.needs,
            'fish',
            metricsRef.current.derived.diet,
            metricsRef.current.derived.maxHp,
            metricsRef.current.derived.harvestBonus,
            metricsRef.current.derived.foodBenefitMult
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

      if (decision.category === 'drink_lake' || decision.category === 'drink_shore') {
        const res = applyWaterEffect(state.needs, 'shore_drink');
        state.needs = res.needs;
        spawnParticles(playerPos, 10, '#38bdf8', 3.4, 0.85);
        soundEngine.play('drink');
        showToast(nearLake ? `Вы попили свежей воды из «${nearLake.name}»!` : res.message);
        return;
      }

      showToast('Подойдите ближе к объекту или поселению');
    };

    const triggerGuardShield = () => {
      if (state.respawn.active || hasOpenModal() || state.sleepTimer > 0 || state.coopResting) {
        return;
      }
      const res = activateGuardShield(state.guardShield);
      if (!res.activated) return;
      state.guardShield = res.state;
      state.isGuarding = true;
      spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 16, '#38bdf8', 5.2, 0.9);
      soundEngine.play('hit');
      syncHudQuick();
    };

    const applyPlayerOrVehicleDamage = (
      rawDamage: number,
      opts?: { prefix?: string; trauma?: number; color?: string; attackKind?: 'melee' | 'ranged' | 'boss' }
    ) => {
      if (state.respawn.active) return;
      // 1.0s Full Invulnerability Shield (X): absorbs 100% of incoming melee, ranged, and boss damage!
      if (isGuardShieldActive(state.guardShield)) {
        playerHitFlash = 0.25;
        state.trauma = Math.min(1, state.trauma + (opts?.trauma ?? 0.28) * 0.2);
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 16, '#38bdf8', 5.2, 0.9);
        spawnFloatingDamage(playerPos, 'НЕУЯЗВИМ!', '#38bdf8');
        soundEngine.play('hit');
        return;
      }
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
        spawnFloatingDamage(playerPos, `${prefix}Техника -${dv.vehicleDamage}`, '#38bdf8');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 8, '#cbd5e1', 4.2, 0.8);
        soundEngine.play('hit');

        if (dv.destroyed) {
          if (activeVehicleRig) {
            scene.remove(activeVehicleRig.root);
            activeVehicleRig.dispose();
            activeVehicleRig = null;
          }
          state.activeVehicleId = null;
          playerPos.y = Math.max(WATER_LEVEL - 0.1, groundHeightAt(playerPos.x, playerPos.z));
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 26, '#f97316', 6.8, 1.35);
          soundEngine.play('hurt');
          showToast(`Транспорт «${vDef.shortName}» уничтожен! Постройте его заново в меню [V] (${VEHICLE_BUILD_DURATION_SEC} сек)`, 4.2);
          syncHudQuick();
        }
        return;
      }

      const guardCalc = computeGuardedIncomingDamage(rawDamage, {
        blockReduction: m.derived.blockReduction,
        isGuarding: isGuardShieldActive(state.guardShield),
        attackKind: opts?.attackKind ?? 'melee',
        currentStamina: state.needs.stamina,
      });
      const dmg = guardCalc.finalDamage;
      state.needs.hp = Math.max(0, state.needs.hp - dmg);
      if (guardCalc.blocked) {
        playerHitFlash = 0.25;
        state.trauma = Math.min(1, state.trauma + (opts?.trauma ?? 0.28) * 0.2);
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 14, '#38bdf8', 4.6, 0.85);
        spawnFloatingDamage(playerPos, 'НЕУЯЗВИМ!', '#38bdf8');
        soundEngine.play('hit');
      } else {
        playerHitFlash = 1.0;
        state.trauma = Math.min(1, state.trauma + (opts?.trauma ?? 0.28));
        spawnFloatingDamage(playerPos, prefix ? `${prefix}-${dmg}!` : `-${dmg}`, color);
        soundEngine.play('hurt');
      }
    };

    const mountOrDismountVehicle = (vehicleId: VehicleId | null): boolean => {
      if (!vehicleId) {
        const prevId = state.activeVehicleId;
        if (activeVehicleRig) {
          scene.remove(activeVehicleRig.root);
          activeVehicleRig.dispose();
          activeVehicleRig = null;
        }
        state.activeVehicleId = null;
        playerPos.y = Math.max(WATER_LEVEL - 0.1, groundHeightAt(playerPos.x, playerPos.z));
        if (prevId) {
          const prevDef = VEHICLES_BY_ID[prevId];
          const prevHp = Math.round(state.vehicles[prevId]?.hp ?? prevDef.maxHp);
          showToast(`Транспорт «${prevDef.shortName}» убран (${prevHp}/${prevDef.maxHp} HP) · V — вызвать · Alt — сменить`, 3.0);
        } else {
          showToast('Вы вышли из транспорта');
        }
        persistCoopCheckpoint();
        syncHudQuick();
        return true;
      }
      if (state.respawn.active) {
        showToast('Дождитесь воскрешения, чтобы использовать транспорт');
        return false;
      }
      const access = evaluateVehicleAccess(state.eraIndex, metricsRef.current.core.intellect, state.vehicles);
      const item = access.find((a) => a.def.id === vehicleId);
      if (!item || !item.canDrive) {
        showToast(item?.missingReason ?? 'Транспорт пока недоступен');
        return false;
      }

      const vDef = item.def;

      // Check build/ownership state first:
      // - If unbuilt or destroyed (hp <= 0), deduct resources and start 30-second build anywhere!
      // - If currently building, report remaining seconds.
      // - If already built and alive (hp > 0), summon immediately preserving exact remaining HP!
      const buildRes = startVehicleBuild(
        state.vehicles,
        vehicleId,
        state.campResources,
        VEHICLE_BUILD_DURATION_SEC
      );
      if (!buildRes.ok) {
        showToast(buildRes.message, 3.4);
        return false;
      }
      if (buildRes.action === 'started') {
        state.vehicles = buildRes.fleet;
        state.campResources = buildRes.resources;
        state.selectedVehicleId = vehicleId;
        soundEngine.play('pickup');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, '#fbbf24', 4.4, 0.9);
        showToast(buildRes.message, 3.6);
        persistCoopCheckpoint();
        syncHudQuick();
        return true;
      }

      // Already built & alive -> validate water proximity for boats before switching rig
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
            return false;
          }
        } else {
          launchY = WATER_LEVEL;
        }
      }

      if (activeVehicleRig) {
        scene.remove(activeVehicleRig.root);
        activeVehicleRig.dispose();
        activeVehicleRig = null;
      }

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
      state.selectedVehicleId = vehicleId;
      soundEngine.play('horn');
      spawnParticles(playerPos, 16, '#38bdf8', 5.0, 1.1);
      const preservedHp = Math.round(state.vehicles[vehicleId]?.hp ?? vDef.maxHp);
      showToast(`Транспорт: ${vDef.shortName} (${preservedHp}/${vDef.maxHp} HP) · V — убрать · Alt — сменить`, 2.8);
      persistCoopCheckpoint();
      syncHudQuick();
      return true;
    };

    // Wire imperative HUD & Dev Panel actions
    actionsRef.current = {
      setSquadCommand: (cmd) => {
        state.squadCommand = cmd;
        if (cmd !== 'gather') {
          state.gatherMenuOpen = false;
        }
        if (cmd === 'hold') {
          state.tacticalOrder = {
            kind: 'guard',
            x: homeCampPos.x,
            z: homeCampPos.z,
            targetId: null,
            targetLabel: 'Замок',
          };
        } else if (cmd !== 'follow' && cmd !== 'attack') {
          state.tacticalOrder = null;
        } else if (cmd === 'follow' && state.tacticalOrder?.kind !== 'focus') {
          state.tacticalOrder = null;
        } else if (cmd === 'attack' && state.tacticalOrder?.kind !== 'assault') {
          state.tacticalOrder = null;
        }
        soundEngine.play('horn');
        const names: Record<SquadCommand, string> = {
          follow: 'Отряд: Следовать за вожаком (F1 — указать цель)',
          attack: 'Отряд: В атаку! (F3 — штурм по прицелу)',
          gather: 'Отряд: Добыча ресурсов',
          hold: 'Отряд: Защита замка (F2 — точка обороны по прицелу)',
          heal: 'Отряд: Лечиться (кусты / лагерь)',
        };
        showToast(names[cmd]);
        syncHudQuick();
      },
      pressGatherKey: () => {
        if (state.squadCommand !== 'gather') {
          state.squadCommand = 'gather';
          state.tacticalOrder = null;
          state.gatherMenuOpen = false;
          state.gatherMenuTimer = 0;
          soundEngine.play('horn');
          const opt = GATHER_FOCUS_OPTIONS.find((o) => o.id === state.gatherFocus);
          showToast(`Отряд: Сбор (${opt?.label ?? 'Всё'}) · нажмите 3 ещё раз для смены ресурса`);
        } else {
          state.gatherFocus = nextGatherFocus(state.gatherFocus);
          state.gatherMenuOpen = false;
          state.gatherMenuTimer = 0;
          soundEngine.play('pickup');
          const opt = GATHER_FOCUS_OPTIONS.find((o) => o.id === state.gatherFocus);
          showToast(`Сбор: ${opt?.label ?? state.gatherFocus}`);
        }
        syncHudQuick();
      },
      selectGatherFocus: (focus) => {
        state.squadCommand = 'gather';
        state.tacticalOrder = null;
        state.gatherFocus = focus;
        state.gatherMenuOpen = false;
        state.gatherMenuTimer = 0;
        soundEngine.play('pickup');
        const opt = GATHER_FOCUS_OPTIONS.find((o) => o.id === focus);
        showToast(`Сбор: ${opt?.label ?? focus}`);
        syncHudQuick();
      },
      cycleFormation: () => {
        const order: SquadFormation[] = ['wedge', 'line', 'circle'];
        const nextIdx = (order.indexOf(state.squadFormation) + 1) % order.length;
        state.squadFormation = order[nextIdx];
        soundEngine.play('horn');
        showToast(`Строй: ${FORMATION_LABELS[state.squadFormation]}`);
        syncHudQuick();
      },
      toggleCombatStance: () => {
        state.squadCombatStance = toggleSquadCombatStance(state.squadCombatStance);
        refreshAlliesEraGear();
        soundEngine.play('pickup');
        const info = COMBAT_STANCE_LABELS[state.squadCombatStance];
        showToast(
          `Бой отряда: ${info.label} (${state.squadCombatStance === 'ranged' ? 'дальний бой' : 'ближний бой'})`
        );
        syncHudQuick();
      },
      issueTacticalOrder: (kind) => {
        const aimed = resolveAimOrderTarget();
        state.gatherMenuOpen = false;
        const isBreachedTarget = aimed.targetSettlementId
          ? isSettlementPerimeterBreached(aimed.targetSettlementId, cachedWalls)
          : false;
        if (kind === 'focus') {
          state.squadCommand = 'follow';
          state.tacticalOrder = {
            kind: 'focus',
            x: aimed.point.x,
            z: aimed.point.z,
            targetId: aimed.targetId,
            targetSettlementId: aimed.targetSettlementId,
            targetWallId: aimed.targetWallId,
            targetLabel: aimed.label,
          };
          soundEngine.play('horn');
          spawnParticles(aimed.point.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, '#fbbf24', 4.2, 0.8);
          showToast(
            aimed.targetSettlementId
              ? isBreachedTarget
                ? `F1 · Пролом открыт — добить ${aimed.label}!`
                : `F1 · Приоритет: сначала пробить стену/ворота (${aimed.label}), затем Главное здание!`
              : aimed.targetId
                ? `F1 · За мной + цель: ${aimed.label}!`
                : `F1 · За мной + зачистить точку по прицелу!`,
            3.6
          );
        } else if (kind === 'guard') {
          state.squadCommand = 'hold';
          state.tacticalOrder = {
            kind: 'guard',
            x: aimed.point.x,
            z: aimed.point.z,
            targetId: null,
            targetSettlementId: null,
            targetWallId: null,
            targetLabel: aimed.isHomeCamp ? 'Замок' : 'Точка обороны',
          };
          soundEngine.play('horn');
          spawnParticles(aimed.point.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, '#38bdf8', 4.0, 0.85);
          showToast(
            aimed.isHomeCamp
              ? 'F2 · Отряд: держать оборону у замка!'
              : 'F2 · Отряд: занять и защищать указанную позицию!'
          );
        } else {
          state.squadCommand = 'attack';
          state.tacticalOrder = {
            kind: 'assault',
            x: aimed.point.x,
            z: aimed.point.z,
            targetId: aimed.targetId,
            targetSettlementId: aimed.targetSettlementId,
            targetWallId: aimed.targetWallId,
            targetLabel: aimed.label,
          };
          soundEngine.play('horn');
          spawnParticles(aimed.point.clone().add(new THREE.Vector3(0, 1.0, 0)), 16, '#f43f5e', 4.6, 0.9);
          showToast(
            aimed.targetSettlementId
              ? isBreachedTarget
                ? `F3 · Штурм: пролом открыт — атаковать ${aimed.label}!`
                : `F3 · Штурм: сначала сломать ворота/стену, затем Главное здание!`
              : aimed.targetId
                ? `F3 · Штурм цели: ${aimed.label}!`
                : 'F3 · Войско: атаковать указанную точку!',
            3.6
          );
        }
        syncHudQuick();
      },
      craftOrToggleBatteringRam: () => {
        const cmd = getAliveCommander();
        const res = handleBatteringRamToggle(state.batteringRam, Boolean(cmd), state.campResources.wood);
        if (!res.ok) {
          showToast(res.message, 3.4);
          return;
        }
        state.campResources.wood -= res.woodSpent;
        state.batteringRam = res.nextRam;
        if (res.action === 'started_craft') {
          soundEngine.play('pickup');
        } else if (res.action === 'equipped') {
          syncCommanderBatteringRamMesh(false);
          soundEngine.play('horn');
          if (cmd) spawnParticles(cmd.pos, 14, '#fbbf24', 4.2, 1.0);
        } else if (res.action === 'dropped') {
          syncCommanderBatteringRamMesh(true);
          soundEngine.play('pickup');
          if (cmd) spawnParticles(cmd.pos, 10, '#cbd5e1', 3.0, 0.7);
        }
        showToast(res.message, 3.6);
        syncHudQuick();
      },
      recruitAlly: (role = 'infantry') => {
        const sqProg = getSquadProg();
        const recruited = allies.filter((a) => a.recruited).length;
        const queued = state.recruitQueue.length;
        if (sqProg.maxSquadSize <= 0) {
          showToast(sqProg.nextUnlockHint, 3.6);
          return;
        }
        if (recruited + queued >= sqProg.maxSquadSize) {
          showToast(`Лимит отряда (${sqProg.maxSquadSize}) с учётом очереди обучения. ${sqProg.nextUnlockHint}`, 3.4);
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
            `Нужно: ${cost.dna} ДНК, ${cost.wood} дер.${cost.stone > 0 ? `, ${cost.stone} кам.` : ''}${cost.ore > 0 ? `, ${cost.ore} руды` : ''}`
          );
          return;
        }
        state.dnaPoints -= cost.dna;
        state.campResources.wood -= cost.wood;
        state.campResources.stone -= cost.stone;
        state.campResources.ore -= cost.ore;

        const hasCommander =
          allies.some((a) => a.recruited && a.isCommander) ||
          state.recruitQueue.some((q) => q.isCommander);
        const makeCommander = !hasCommander;
        const totalIdx = allies.length + state.recruitQueue.length;
        const newName = makeCommander
          ? 'Полководец'
          : `${SQUAD_NAMES_POOL[totalIdx % SQUAD_NAMES_POOL.length]} #${totalIdx + 1}`;
        const trainSec = getUnitTrainingDurationSeconds(role);

        state.recruitQueue.push({
          id: `train_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          role,
          name: newName,
          isCommander: makeCommander,
          totalSeconds: trainSec,
          remainingSeconds: trainSec,
        });
        soundEngine.play('pickup');
        showToast(
          `Заказан ${makeCommander ? 'Полководец' : newName} (${SQUAD_CLASS_LABELS[role]}): обучение ${trainSec}с`,
          3.4
        );
        syncHudQuick();
      },
      upgradeAlly: (allyId) => {
        const ally = allies.find((a) => a.id === allyId && a.recruited);
        if (!ally) return;
        const maxLvl = getAllyMaxLevel(Boolean(ally.isCommander));
        const cost = getAllyLevelUpgradeCost(ally.level, Boolean(ally.isCommander));
        if (!cost) {
          showToast(`${ally.name} уже достиг максимального уровня (${maxLvl}/${maxLvl})!`);
          return;
        }
        const pearlCost = cost.pearl ?? 0;
        if (
          state.dnaPoints < cost.dna ||
          state.campResources.wood < cost.wood ||
          state.campResources.stone < cost.stone ||
          state.campResources.ore < cost.ore ||
          state.inventory.pearls < pearlCost
        ) {
          showToast(
            `Для прокачки нужно: ${cost.dna} ДНК, ${cost.wood} дер.${cost.stone > 0 ? `, ${cost.stone} кам.` : ''}${cost.ore > 0 ? `, ${cost.ore} руды` : ''}${pearlCost > 0 ? `, ${pearlCost} жемч.` : ''}`,
            3.2
          );
          return;
        }
        state.dnaPoints -= cost.dna;
        state.campResources.wood -= cost.wood;
        state.campResources.stone -= cost.stone;
        state.campResources.ore -= cost.ore;
        if (pearlCost > 0) state.inventory.pearls -= pearlCost;
        const prevVisualTier = getAllyVisualTier(ally.level, ally.upgradeTier);
        ally.level = Math.min(maxLvl, ally.level + 1);
        ally.xp = 0;
        ally.nextXp = computeAllyNextXp(ally.level);
        ally.upgradeTier = Math.max(ally.upgradeTier, getAllyVisualTier(ally.level, 0));
        ally.maxHp = computeAllyMaxHp(ally.level, state.eraIndex, ally.role, {
          isCommander: Boolean(ally.isCommander),
          upgradeTier: ally.upgradeTier,
          isMercenary: Boolean(ally.originFactionId),
          leadershipHpMult: metricsRef.current.derived.squadHpMult,
        });
        if (ally.reviveTimer <= 0) ally.hp = ally.maxHp;
        if (getAllyVisualTier(ally.level, ally.upgradeTier) > prevVisualTier) {
          rebuildSingleAllyRig(ally);
        } else {
          applyAllyRankVisuals(ally);
        }
        spawnParticles(ally.pos, 20, '#facc15', 5.0, 1.2);
        soundEngine.play('horn');
        showToast(`${ally.name}: Ур.${ally.level}/${maxLvl} (HP ${ally.maxHp})!`, 3.4);
        if (ally.isCommander) broadcastLocalMetaToMqtt();
        syncHudQuick();
      },
      upgradeCityGuard: () => {
        if (!getSquadProg().hasCityGuard) {
          showToast('Страж города открывается с первой прогрессии (Эп.0★)!');
          return;
        }
        const cost = getAllyLevelUpgradeCost(cityGuardLevel, false);
        if (!cost) {
          showToast(`Страж города уже достиг максимального уровня (${MAX_ALLY_LEVEL}/${MAX_ALLY_LEVEL})!`);
          return;
        }
        if (
          state.dnaPoints < cost.dna ||
          state.campResources.wood < cost.wood ||
          state.campResources.stone < cost.stone ||
          state.campResources.ore < cost.ore
        ) {
          showToast(
            `Для прокачки Стража нужно: ${cost.dna} ДНК, ${cost.wood} дер.${cost.stone > 0 ? `, ${cost.stone} кам.` : ''}${cost.ore > 0 ? `, ${cost.ore} руды` : ''}`,
            3.2
          );
          return;
        }
        state.dnaPoints -= cost.dna;
        state.campResources.wood -= cost.wood;
        state.campResources.stone -= cost.stone;
        state.campResources.ore -= cost.ore;
        cityGuardLevel = Math.min(MAX_ALLY_LEVEL, cityGuardLevel + 1);
        const newMaxHp = computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult);
        if (cityGuardActor) {
          cityGuardActor.level = cityGuardLevel;
          cityGuardActor.xp = 0;
          cityGuardActor.nextXp = computeAllyNextXp(cityGuardLevel);
          cityGuardActor.maxHp = newMaxHp;
          if (cityGuardActor.alive) cityGuardActor.hp = newMaxHp;
          cityGuardActor.rig.root.scale.setScalar(1.02 + Math.min(0.28, (cityGuardLevel - 1) * 0.015));
          spawnParticles(cityGuardActor.pos, 20, '#38bdf8', 5.0, 1.2);
        }
        soundEngine.play('horn');
        showToast(`Страж города: Ур.${cityGuardLevel}/${MAX_ALLY_LEVEL} (HP ${newMaxHp})!`, 3.4);
        syncHudQuick();
      },
      setCommanderColor: (hex) => {
        const cleanHex = typeof hex === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim())
          ? hex.trim()
          : null;
        if (!cleanHex) return;
        const cmd = allies.find((a) => a.recruited && a.isCommander);
        if (!cmd) return;
        cmd.customColor = cleanHex;
        rebuildSingleAllyRig(cmd);
        spawnParticles(cmd.pos, 14, cleanHex, 3.8, 0.9);
        soundEngine.play('pickup');
        broadcastLocalMetaToMqtt();
        syncHudQuick();
      },
      sleepAtNest: () => {
        if (state.respawn.active) return;
        if (Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) > 22) {
          showToast('Для отдыха вернитесь в свой лагерь');
          return;
        }
        // In Online Co-op: Real-time rest/sleep WITHOUT skipping world time!
        if (activeMqtt) {
          state.coopResting = !state.coopResting;
          soundEngine.play('sleep');
          showToast(
            state.coopResting
              ? 'Отдых в реальном времени — время мира идёт дальше (R или движение — встать)'
              : 'Вы закончили отдых',
            3.2
          );
          syncHudQuick();
          return;
        }
        if (state.sleepTimer > 0) return;
        state.sleepTimer = 1.5;
        soundEngine.play('sleep');
      },
      drinkReserve: () => {
        if (state.respawn.active) return;
        const res = applyWaterEffect(state.needs, 'drink_reserve');
        state.needs = res.needs;
        if (res.drank) soundEngine.play('drink');
        showToast(res.message);
      },
      eatFromInventory: (kind) => {
        if (state.respawn.active) return;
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
            metricsRef.current.derived.harvestBonus,
            metricsRef.current.derived.foodBenefitMult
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
            metricsRef.current.derived.harvestBonus,
            metricsRef.current.derived.foodBenefitMult
          );
          state.needs = res.needs;
          soundEngine.play('eat');
          showToast(res.message);
          syncHudQuick();
        }
      },
      eatBestFood: () => {
        if (state.respawn.active) return;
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
          metricsRef.current.derived.harvestBonus,
          metricsRef.current.derived.foodBenefitMult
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
        state.reconCamActive = !state.reconCamActive;
        showToast(
          state.reconCamActive
            ? 'Вид сверху активен (B — вернуть обычную камеру)'
            : 'Обычная камера (B — вид сверху)',
          2.6
        );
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
      lockMouseAfterUi: () => {
        state.cursorFree = false;
        isAimingRanged = false;
        lastMouseX = null;
        lastMouseY = null;
        mouseClientX = null;
        mouseClientY = null;
        if (document.pointerLockElement !== canvasEl && canvasEl.requestPointerLock) {
          try {
            const p = canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Smooth mouse-look continues automatically even if iframe blocks pointer lock
          }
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
          campModalRef.current || Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) < 18;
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
        const rx = homeCampPos.x - 4.5;
        const rz = homeCampPos.z + 4.5;
        completePlayerRespawn(rx, groundHeightAt(rx, rz), rz, 'Возрождение в лагере');
      },
      jumpFreeCamToBase: () => {
        if (!state.respawn.active) return;
        state.respawn.freeCam = jumpFreeCameraToTarget(
          state.respawn.freeCam,
          homeCampPos.x,
          homeCampPos.z,
          groundHeightAt,
          WATER_LEVEL
        );
        showToast('Камера перемещена к лагерю', 1.8);
      },
      spendStat: (stat) => {
        const next = spendStatPoint(progressionRef.current, stat);
        progressionRef.current = next;
        setProgressionState(next);
        if (stat === 'leadership') {
          const nextMetrics = computeCreatureStats(
            saveRef.current.parts,
            saveRef.current.diet,
            next.bonusStats,
            saveRef.current.posture ?? 'aquatic',
            saveRef.current.internalOrgans ?? []
          );
          metricsRef.current = nextMetrics;
          const nextSqHpMult = nextMetrics.derived.squadHpMult;
          for (const a of allies) {
            const hpRatio = a.maxHp > 0 ? a.hp / a.maxHp : 1;
            a.maxHp = computeAllyMaxHp(a.level, state.eraIndex, a.role, {
              isCommander: Boolean(a.isCommander),
              upgradeTier: a.upgradeTier,
              isMercenary: Boolean(a.originFactionId),
              leadershipHpMult: nextSqHpMult,
            });
            if (a.reviveTimer <= 0) {
              a.hp = Math.min(a.maxHp, Math.max(1, Math.round(a.maxHp * hpRatio)));
            }
          }
          syncCityGuard();
          syncHudQuick();
        }
        soundEngine.play('dna');
        showToast('Характеристика повышена!');
      },
      advanceEra: () => {
        if (state.eraResearch && state.eraResearch.remainingSeconds > 0) {
          showToast(
            `Уже идёт переход: ${state.eraResearch.targetTitle} (осталось ${formatDurationMMSS(state.eraResearch.remainingSeconds)})`,
            3.2
          );
          return;
        }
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

        const targetEra: EraIndex =
          check.actionKind === 'substage'
            ? state.eraIndex
            : (check.nextEra?.index ?? (Math.min(5, state.eraIndex + 1) as EraIndex));
        const targetSubStage: EraSubStage = check.actionKind === 'substage' ? 1 : 0;
        const durationSec = getEraTransitionDurationSeconds(targetEra, check.actionKind);

        state.eraResearch = {
          actionKind: check.actionKind,
          targetEra,
          targetSubStage,
          targetTitle: check.targetTitle,
          totalSeconds: durationSec,
          remainingSeconds: durationSec,
        };
        soundEngine.play('dna');
        showToast(
          `Начата прокачка: ${check.targetTitle} (${formatDurationMMSS(durationSec)})`,
          4.0
        );
        syncHudQuick();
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
        const idx = state.factions.findIndex((f) => f.id === factionId);
        if (idx < 0) return;
        const res = collectFactionTribute(state.factions[idx]);
        if (!res.ok) {
          showToast(res.message || 'Дань сейчас недоступна', 3.0);
          return;
        }
        state.factions[idx] = res.updated;
        state.campResources.wood += res.reward.wood;
        state.campResources.stone += res.reward.stone;
        state.campResources.ore += res.reward.ore;
        state.dnaPoints += res.reward.dna;
        soundEngine.play('dna');
        showToast(res.message, 4.0);
        syncHudQuick();
      },
      factionHire: (factionId, role) => {
        actionsRef.current.recruitAlly(role);
        const fac = state.factions.find((f) => f.id === factionId);
        if (fac) fac.reputation = Math.min(100, fac.reputation + 5);
      },
      hireTribeMercenary: (factionId) => {
        const sqProg = getSquadProg();
        const recruited = allies.filter((a) => a.recruited).length + state.recruitQueue.length;
        if (recruited >= sqProg.maxSquadSize) {
          showToast(`Лимит отряда (${sqProg.maxSquadSize}). ${sqProg.nextUnlockHint}`, 3.4);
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

        const mercLvl = Math.max(1, Math.min(3, fac.eraIndex));
        const trainSec = getUnitTrainingDurationSeconds(merc.role);
        state.recruitQueue.push({
          id: `train_merc_${factionId}_${Date.now()}`,
          role: merc.role,
          name: merc.unitName,
          isCommander: false,
          totalSeconds: trainSec,
          remainingSeconds: trainSec,
          originFactionId: factionId,
          mercHpBonusMult: merc.hpBonusMult,
          mercLevel: mercLvl,
        });
        soundEngine.play('pickup');
        showToast(`Наёмник «${merc.unitName}» готовится к походу (${trainSec}с)!`, 3.4);
        syncHudQuick();
      },
      summonVassalLevy: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (!fac) return;
        const sqProg = getSquadProg();
        const check = canSummonVassalLevy(fac, allies, sqProg.baseMaxSquadSize, state.factions);
        if (!check.ok) {
          showToast(check.reason ?? 'Невозможно призвать бойца сейчас', 3.4);
          return;
        }
        fac.garrisonSize = Math.max(0, fac.garrisonSize - 1);
        fac.vassalLevyLoaned = true;
        // Despawn 1 idle garrison warrior of that kingdom
        const idleIdx = factionWarriors.findIndex(
          (w) => w.factionId === fac.id && w.alive && !w.isRaider && !w.isVassalHelper && !w.isCommander
        );
        let borrowedRole: SquadClass = fac.weaponStyle === 'forest_bow' ? 'archer' : fac.weaponStyle === 'heavy_axe' ? 'guardian' : 'infantry';
        let borrowedLvl = Math.max(1, Math.min(MAX_ALLY_LEVEL, (fac.returnedVeteranLevels?.pop() ?? Math.max(1, fac.eraIndex + 1))));
        if (idleIdx >= 0) {
          const w = factionWarriors[idleIdx];
          borrowedRole = w.role;
          if ((w.level ?? 1) > borrowedLvl) borrowedLvl = Math.min(MAX_ALLY_LEVEL, w.level ?? 1);
          scene.remove(w.rig.root);
          w.rig.dispose();
          factionWarriors.splice(idleIdx, 1);
        }
        const levyHp = computeAllyMaxHp(borrowedLvl, state.eraIndex, borrowedRole, {
          isMercenary: true,
          upgradeTier: getAllyVisualTier(borrowedLvl, 0),
          leadershipHpMult: metricsRef.current.derived.squadHpMult,
        });
        const levyActor = buildAllyActor(
          {
            id: `vassal_levy_${factionId}_${Date.now()}`,
            name: `Воин «${fac.name}»`,
            role: borrowedRole,
            originFactionId: factionId,
            vassalFactionId: factionId,
            recruited: true,
            upgradeTier: getAllyVisualTier(borrowedLvl, 0),
            level: borrowedLvl,
            xp: 0,
            nextXp: computeAllyNextXp(borrowedLvl),
            hp: levyHp,
            maxHp: levyHp,
          },
          allies.length
        );
        levyActor.pos.set(
          playerPos.x + (Math.random() - 0.5) * 3,
          groundHeightAt(playerPos.x, playerPos.z),
          playerPos.z + (Math.random() - 0.5) * 3
        );
        levyActor.rig.root.position.copy(levyActor.pos);
        allies.push(levyActor);
        soundEngine.play('horn');
        showToast(
          `Призван боец из «${fac.name}» (ур.${borrowedLvl}, HP ${levyHp})! Вернётся домой с прокачкой после окончания вассалитета.`,
          4.4
        );
        syncHudQuick();
      },
      factionAttack: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (!fac) return;
        const wasAllyOrVassal = fac.relation === 'vassal' || fac.relation === 'allied';
        fac.relation = 'hostile';
        fac.reputation = -90;
        fac.treatyTimer = 0;
        if (wasAllyOrVassal) {
          recallVassalLevy(fac.id, 'из-за объявления войны');
        }
        setDiplomacyFactionId(null);
        soundEngine.play('horn');
        showToast(`Штурм «${fac.name}»! Сначала сломайте ворота или стену, затем Главное здание!`);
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

        if (res.updated.relation === 'destroyed') {
          // Permanently despawn all remaining warriors of the destroyed settlement
          for (let i = factionWarriors.length - 1; i >= 0; i--) {
            if (factionWarriors[i].factionId === res.updated.id) {
              scene.remove(factionWarriors[i].rig.root);
              factionWarriors[i].rig.dispose();
              factionWarriors.splice(i, 1);
            }
          }
          rebuildFactionSettlement(res.updated);
        } else {
          rebuildFactionSettlement(res.updated);
          if (choice === 'vassal') {
            // Immediately dispatch 2 loyal vassal warriors to help the player!
            spawnFactionWarrior(res.updated, 'guardian', 0, 2, false, undefined, true);
            spawnFactionWarrior(res.updated, 'archer', 1, 2, false, undefined, true);
          }
        }
        spawnParticles(
          new THREE.Vector3(fac.posX, groundHeightAt(fac.posX, fac.posZ) + 2, fac.posZ),
          32,
          choice === 'vassal' ? '#34d399' : '#fbbf24',
          7.5,
          1.5
        );
        soundEngine.play('horn');
        showToast(res.summary, 4.8);
        if (activeMqtt) {
          activeMqtt.publishEvent({
            type: 'conquest_choice',
            fromId: activeMqtt.playerId,
            factionId,
            action: choice,
            byName: activeMqtt.playerName,
          });
          if (activeMqtt.isHost()) {
            sendMqttWorldSnapshot();
          }
        }
        syncHudQuick();
      },
      touchLookDelta: (dx, dy) => {
        if (state.respawn.active) {
          state.respawn.freeCam.yaw -= dx * 0.0052;
          state.respawn.freeCam.pitch = THREE.MathUtils.clamp(state.respawn.freeCam.pitch + dy * 0.0044, -1.15, 1.32);
          return;
        }
        camYaw -= dx * 0.0052;
        camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0044, -0.58, 0.85);
      },
      touchAttack: () => {
        if (state.respawn.active) return;
        if (state.coopResting) state.coopResting = false;
        if (isAimingRanged) {
          performRangedAttack();
        } else {
          performMeleeAttack();
        }
      },
      touchToggleAim: () => {
        if (state.respawn.active) return;
        if (state.coopResting) state.coopResting = false;
        isAimingRanged = !isAimingRanged;
        syncHudQuick();
      },
      touchShoot: () => {
        if (state.respawn.active) return;
        if (state.coopResting) state.coopResting = false;
        performRangedAttack();
      },
      touchJump: () => {
        if (state.respawn.active) return;
        if (state.coopResting) state.coopResting = false;
        if (isGrounded) {
          playerVel.y = metricsRef.current.derived.jumpForce;
          isGrounded = false;
          playerSquashY = 1.2;
          soundEngine.play('jump');
        }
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
        showToast('Dev: +ресурсы, +10 жемч., +5 Инт, +120 опыта');
      },
      devSetEra: (eraIdx) => {
        state.eraResearch = null;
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
      devFinishQueues: () => {
        for (const q of state.recruitQueue) q.remainingSeconds = 0.01;
        if (state.batteringRam.craftingRemaining > 0) state.batteringRam.craftingRemaining = 0.01;
        if (state.eraResearch && state.eraResearch.remainingSeconds > 0) state.eraResearch.remainingSeconds = 0.01;
        if (state.respawn.active) state.respawn.remainingSec = 0.05;
        const vehDone = tickVehicleBuilds(state.vehicles, VEHICLE_BUILD_DURATION_SEC + 1);
        if (vehDone.changed) {
          state.vehicles = vehDone.fleet;
          if (vehDone.completed.length > 0) {
            if (!state.selectedVehicleId) {
              state.selectedVehicleId = vehDone.completed[0];
            }
            soundEngine.play('horn');
            persistCoopCheckpoint();
          }
        }
        showToast('Dev: Очереди обучения, постройки транспорта, крафта и воскрешения ускорены!');
        syncHudQuick();
      },
      devSpawnWorldEvent: (forcedKind?: WorldEventKind) => {
        spawnWorldEvent(forcedKind);
      },
      devTriggerDeath: () => {
        if (state.respawn.active) {
          showToast('Воскрешение уже идёт');
          return;
        }
        state.needs.hp = 0;
        beginPlayerRespawn(PLAYER_RESPAWN_DURATION_SEC);
      },
      devAdvanceEscalation: () => {
        state.worldEscalationSec += 600;
        const esc = computeWorldEscalation(state.worldEscalationSec);
        applyWorldEscalationToEntities(esc, false);
        showToast(`Dev: +10 мин! Уровень усиления фауны и боссов: ${esc.tier}/8 (+${esc.tier * 20}%, размер ×${esc.sizeMult.toFixed(1)})`, 3.6);
        syncHudQuick();
      },
      openPendingConquest: (factionId) => {
        const fac = state.factions.find((f) => f.id === factionId);
        if (fac && fac.relation !== 'destroyed') {
          setCampModalOpen(false);
          setDiplomacyFactionId(null);
          setMapOpen(false);
          setConquestFaction({ ...fac });
        }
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
      applyClaimedSettlement: (slotId, resetToEra0, restoreOpts) => {
        homeSettlementId = slotId;
        homeSlot = getSettlementSlot(slotId);
        const cx = slotId === 'player' ? NEST_POS.x : homeSlot.posX;
        const cz = slotId === 'player' ? NEST_POS.z : homeSlot.posZ;
        homeCampPos.set(cx, groundHeightAt(cx, cz), cz);

        if (resetToEra0) {
          state.eraIndex = 0;
          state.eraSubStage = 0;
          state.campResources = { wood: 0, stone: 0, ore: 0 };
        }
        despawnBotWarriorsForSettlement(slotId);
        rebuildSettlementVisualById(
          slotId,
          state.eraIndex,
          state.eraSubStage,
          saveRef.current.palette.primary,
          saveRef.current.palette.secondary
        );
        // Also apply any existing peers' claimed settlements onto the shared 3D map
        if (activeMqtt) {
          syncAllRoomSettlementsToScene(activeMqtt.getSettlements());
        }

        if (restoreOpts?.playerPos) {
          const rx = restoreOpts.playerPos.x;
          const rz = restoreOpts.playerPos.z;
          const gy = groundHeightAt(rx, rz);
          const ry = Number.isFinite(restoreOpts.playerPos.y)
            ? Math.max(gy, restoreOpts.playerPos.y)
            : gy;
          playerPos.set(rx, ry, rz);
          playerVel.set(0, 0, 0);
          playerYaw = Number.isFinite(restoreOpts.playerPos.yaw) ? restoreOpts.playerPos.yaw : 0;
          camYaw = playerYaw - Math.PI;
          playerRig.root.position.copy(playerPos);
          playerRig.root.rotation.y = playerYaw;
          for (const a of allies) {
            const ax = playerPos.x + a.homeOffset.x * 0.45;
            const az = playerPos.z + a.homeOffset.z * 0.45;
            a.pos.set(ax, groundHeightAt(ax, az), az);
            a.rig.root.position.copy(a.pos);
          }
          if (restoreOpts.activeVehicleId && VEHICLES_BY_ID[restoreOpts.activeVehicleId as VehicleId]) {
            const vId = restoreOpts.activeVehicleId as VehicleId;
            const vehInst = state.vehicles[vId];
            if (vehInst?.crafted && vehInst.hp > 0) {
              mountOrDismountVehicle(vId);
            }
          }
          broadcastLocalSettlementStage();
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 22, '#38bdf8', 5.2, 1.2);
          soundEngine.play('horn');
          showToast(
            `Вы вернулись в «${homeSlot.name}» (Эпоха ${state.eraIndex}${state.eraSubStage === 1 ? ' II' : ''}) — весь прогресс сохранён!`,
            4.2
          );
        } else {
          // Spawn player & their squad right outside their own newly claimed settlement!
          const nextSpawnX = slotId === 'player' ? PLAYER_SPAWN_POS.x : cx - 11.5;
          const nextSpawnZ = slotId === 'player' ? PLAYER_SPAWN_POS.z : cz + 11.5;
          playerPos.set(nextSpawnX, groundHeightAt(nextSpawnX, nextSpawnZ), nextSpawnZ);
          playerVel.set(0, 0, 0);
          playerRig.root.position.copy(playerPos);
          for (const a of allies) {
            const ax = homeCampPos.x + a.homeOffset.x;
            const az = homeCampPos.z + a.homeOffset.z;
            a.pos.set(ax, groundHeightAt(ax, az), az);
            a.rig.root.position.copy(a.pos);
          }
          camYaw = Math.atan2(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z);
          playerYaw = camYaw + Math.PI;
          playerRig.root.rotation.y = playerYaw;
          broadcastLocalSettlementStage();
          spawnParticles(homeCampPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 22, '#2dd4bf', 5.4, 1.2);
          soundEngine.play('horn');
          showToast(
            resetToEra0
              ? `Вы заняли «${homeSlot.name}» (Эпоха 0)!`
              : `Вы вернулись в «${homeSlot.name}» (Эпоха ${state.eraIndex})!`,
            3.6
          );
        }
        syncHudQuick();
      },
      triggerGuard: triggerGuardShield,
      flushSave: buildCurrentSave,
      getLiveDnaPoints: () => Math.max(0, Math.round(state.dnaPoints)),
    };

    // Scene is ready — immediately apply claimed settlement or 10-min reconnect restore if already present!
    sceneReadyRef.current = true;
    if (activeMqtt && mqttSettlementIdRef.current) {
      const sid = mqttSettlementIdRef.current;
      prevClaimedRef.current = sid;
      const pending = reconnectRestoreRef.current;
      if (pending && pending.roomCode === activeMqtt.roomCode && pending.settlementId === sid) {
        actionsRef.current.applyClaimedSettlement(sid, false, {
          playerPos: pending.playerPos,
          activeVehicleId: pending.activeVehicleId,
        });
        onReconnectRestoredRef.current?.();
      } else {
        actionsRef.current.applyClaimedSettlement(sid, false);
      }
    }

    // Input Handling: Natural Free-Look Mouse + Direct LMB Melee / RMB Ranged + M Map / H Focus / V Vehicle
    const keys = new Set<string>();
    const hasOpenModal = () =>
      settlementPickerOpenRef.current ||
      campModalRef.current ||
      Boolean(diplomacyRef.current) ||
      Boolean(conquestRef.current) ||
      mapOpenRef.current ||
      vehicleMenuOpenRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'Escape') {
        if (vehicleMenuOpenRef.current) {
          vehicleMenuOpenRef.current = false;
          setVehicleMenuOpen(false);
          actionsRef.current.lockMouseAfterUi();
          return;
        }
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
      if (code === 'KeyV' && gameStateRef.current === 'playing' && !e.repeat) {
        const otherModalOpen =
          settlementPickerOpenRef.current ||
          campModalRef.current ||
          Boolean(diplomacyRef.current) ||
          Boolean(conquestRef.current) ||
          mapOpenRef.current;
        if (!otherModalOpen) {
          const decision = resolveVehicleKeyAction({
            modalOpen: vehicleMenuOpenRef.current,
            altHeldOrCursorFree: e.altKey || state.cursorFree,
            activeVehicleId: state.activeVehicleId,
            selectedVehicleId: state.selectedVehicleId,
            fleet: state.vehicles,
            eraIndex: state.eraIndex,
            intellect: metricsRef.current.core.intellect,
          });
          if (decision.action === 'close_modal') {
            vehicleMenuOpenRef.current = false;
            setVehicleMenuOpen(false);
            actionsRef.current.lockMouseAfterUi();
          } else if (decision.action === 'open_modal') {
            vehicleMenuOpenRef.current = true;
            setVehicleMenuOpen(true);
            clearInputs();
            if (document.pointerLockElement) {
              document.exitPointerLock?.();
            }
          } else if (decision.action === 'dismount') {
            mountOrDismountVehicle(null);
          } else if (decision.action === 'summon') {
            mountOrDismountVehicle(decision.vehicleId);
          } else if (decision.action === 'building_notice') {
            const bDef = VEHICLES_BY_ID[decision.vehicleId];
            showToast(
              `«${bDef.shortName}» строится — осталось ${decision.remainingSec}с (Alt — выбрать другой)`,
              2.6
            );
          }
          return;
        }
      }
      if (code === 'KeyN') {
        setMuted(soundEngine.toggleMute());
        return;
      }
      if (code === 'KeyH' && gameStateRef.current === 'playing' && !hasOpenModal()) {
        if (state.respawn.active) {
          actionsRef.current.jumpFreeCamToBase();
        } else {
          setFocusMode((f) => !f);
        }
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

      if (!state.respawn.active) {
        if (code === 'Space' && isNewPress) jumpBuffer = 0.14;
        if (code === 'KeyE' && isNewPress) performInteract();
        if (code === 'KeyT' && isNewPress && !e.repeat) {
          clearInputs();
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          openEditorRef.current();
          return;
        }
        if (code === 'KeyX' && isNewPress) triggerGuardShield();
        if (code === 'KeyC' && isNewPress) actionsRef.current.eatBestFood();
        if (code === 'KeyR' && isNewPress) actionsRef.current.sleepAtNest();
        if (code === 'KeyQ' && isNewPress) performRangedAttack();
        if (code === 'KeyF' && isNewPress) performMeleeAttack();
        if (code === 'KeyB' && isNewPress) {
          actionsRef.current.toggleReconCam();
        }
        if (code === 'Tab' && isNewPress) {
          e.preventDefault();
          actionsRef.current.cycleMeleeWeapon();
        }
      }
      if (code === 'Digit1' && isNewPress) actionsRef.current.setSquadCommand('follow');
      if (code === 'Digit2' && isNewPress) actionsRef.current.setSquadCommand('attack');
      if (code === 'Digit3' && isNewPress) actionsRef.current.pressGatherKey();
      if (code === 'Digit4' && isNewPress) actionsRef.current.setSquadCommand('hold');
      if (code === 'Digit5' && isNewPress) actionsRef.current.setSquadCommand('heal');
      if (code === 'Digit6' && isNewPress) actionsRef.current.cycleFormation();
      if (code === 'Digit7' && isNewPress) actionsRef.current.toggleCombatStance();
      if (code === 'Digit8' && isNewPress) actionsRef.current.craftOrToggleBatteringRam();
      if (code === 'F1' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('focus');
      }
      if (code === 'F2' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('guard');
      }
      if (code === 'F3' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('assault');
      }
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
      if (state.respawn.active) return;
      if (e.button === 0) {
        // Exclusive LMB action: while holding RMB (aiming), LMB shoots ranged ONLY; otherwise LMB performs melee ONLY!
        if (isAimingRanged) {
          performRangedAttack();
        } else {
          performMeleeAttack();
        }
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
        if (state.respawn.active) {
          state.respawn.freeCam.yaw -= e.movementX * 0.0028;
          state.respawn.freeCam.pitch = THREE.MathUtils.clamp(
            state.respawn.freeCam.pitch + e.movementY * 0.0023,
            -1.15,
            1.32
          );
        } else {
          camYaw -= e.movementX * 0.0028;
          camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0023, -0.35, 1.05);
        }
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
            if (state.respawn.active) {
              state.respawn.freeCam.yaw -= dx * 0.0044;
              state.respawn.freeCam.pitch = THREE.MathUtils.clamp(
                state.respawn.freeCam.pitch + dy * 0.0034,
                -1.15,
                1.32
              );
            } else {
              camYaw -= dx * 0.0044;
              camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0034, -0.35, 1.05);
            }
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
      if (e.button === 2) {
        isAimingRanged = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (gameStateRef.current !== 'playing' || hasOpenModal()) return;
      if (state.respawn.active) {
        state.respawn.freeCam.speed = adjustSpectatorCameraSpeed(state.respawn.freeCam.speed, e.deltaY);
        return;
      }
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.005, 4.4, 17.5);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onSaveCheckpointOnLeave = () => {
      persistCoopCheckpoint();
    };
    const onVisibilityCheckpoint = () => {
      clearInputs();
      if (document.visibilityState === 'hidden') {
        persistCoopCheckpoint();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    window.addEventListener('beforeunload', onSaveCheckpointOnLeave);
    window.addEventListener('pagehide', onSaveCheckpointOnLeave);
    document.addEventListener('visibilitychange', onVisibilityCheckpoint);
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
    let coopCheckpointTimer = 0;
    const _upAxis = new THREE.Vector3(0, 1, 0);

    const findNearestAlivePlayerPos = (
      x: number,
      z: number
    ): { x: number; y: number; z: number; isLocal: boolean; dist: number } | null => {
      let best: { x: number; y: number; z: number; isLocal: boolean; dist: number } | null = null;
      if (!state.respawn.active && state.needs.hp > 0) {
        const d = Math.hypot(playerPos.x - x, playerPos.z - z);
        best = { x: playerPos.x, y: playerPos.y, z: playerPos.z, isLocal: true, dist: d };
      }
      for (const rp of remotePlayers.values()) {
        if (rp.inEditor || rp.state.hp <= 0) continue;
        const d = Math.hypot(rp.curPos.x - x, rp.curPos.z - z);
        if (!best || d < best.dist) {
          best = { x: rp.curPos.x, y: rp.curPos.y, z: rp.curPos.z, isLocal: false, dist: d };
        }
      }
      return best;
    };

    const daySky = new THREE.Color('#80cbf5');
    const duskSky = new THREE.Color('#e89968');
    const nightSky = new THREE.Color('#0c1728');
    const underwaterColor = new THREE.Color('#136c78');
    const curSky = new THREE.Color();

    const loop = startPacedLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      simElapsedSec = elapsed;
      const m = metricsRef.current;

      if (state.toastTimer > 0) {
        state.toastTimer -= dt;
        if (state.toastTimer <= 0) {
          state.toast = null;
          if (initialToastPendingConsume) {
            initialToastPendingConsume = false;
            onConsumeInitialToastRef.current?.();
          }
        }
      }
      state.hitmarkerTimer = Math.max(0, state.hitmarkerTimer - dt);
      state.trauma = Math.max(0, state.trauma - dt * 1.9);
      airDashCd = Math.max(0, airDashCd - dt);
      vehicleRamCd = Math.max(0, vehicleRamCd - dt);

      for (const f of state.factions) {
        if (f.tributeCooldown > 0) f.tributeCooldown = Math.max(0, f.tributeCooldown - dt);
      }

      // Era Transition Research Countdown (auto-completes substage or next Era when timer hits 0)
      if (state.eraResearch && gameStateRef.current === 'playing') {
        state.eraResearch.remainingSeconds = Math.max(0, state.eraResearch.remainingSeconds - dt);
        if (state.eraResearch.remainingSeconds <= 0) {
          const done = state.eraResearch;
          state.eraResearch = null;
          if (done.actionKind === 'substage') {
            state.eraSubStage = 1;
            rebuildSettlementVisualById(
              homeSettlementId,
              state.eraIndex,
              1,
              saveRef.current.palette.primary,
              saveRef.current.palette.secondary
            );
            const hadGuardBefore = Boolean(cityGuardActor);
            syncCityGuard();
            broadcastLocalSettlementStage();
            if (activeMqtt && !coopSettingsRef.current.separateSettlements) {
              activeMqtt.publishEvent({
                type: 'era_up',
                fromId: activeMqtt.playerId,
                eraIndex: state.eraIndex,
                eraSubStage: 1,
                campResources: { ...state.campResources },
                byName: activeMqtt.playerName,
              });
            }
            spawnParticles(
              new THREE.Vector3(homeCampPos.x, groundHeightAt(homeCampPos.x, homeCampPos.z) + 2, homeCampPos.z),
              28,
              '#34d399',
              6.5,
              1.4
            );
            soundEngine.play('horn');
            showToast(
              !hadGuardBefore && cityGuardActor
                ? `Подэтап II завершён: ${done.targetTitle}! В городе встал на пост Страж города!`
                : `Подэтап II завершён: ${done.targetTitle}! Стены и Главное здание усилены!`,
              4.2
            );
          } else {
            const nextDef = getEraDefinition(done.targetEra);
            applyEraUpgrade(done.targetEra, `${nextDef.name}: ${nextDef.settlementTitle}!`, 0);
            activeMqtt?.updateSettlementProgress({
              settlementId: homeSettlementId,
              eraIndex: done.targetEra,
              eraSubStage: 0,
              primaryColor: saveRef.current.palette.primary,
              secondaryColor: saveRef.current.palette.secondary,
            });
            if (activeMqtt && !coopSettingsRef.current.separateSettlements) {
              activeMqtt.publishEvent({
                type: 'era_up',
                fromId: activeMqtt.playerId,
                eraIndex: done.targetEra,
                eraSubStage: 0,
                campResources: { ...state.campResources },
                byName: activeMqtt.playerName,
              });
            }
          }
          syncHudQuick();
        }
      }

      // Timed Player Unit Training Queue (Guard 60s, Infantry/Archer 45s, Gatherer 30s)
      if (state.recruitQueue.length > 0) {
        const qRes = tickRecruitQueue(state.recruitQueue, dt);
        state.recruitQueue = qRes.remaining;
        if (qRes.completed.length > 0) {
          for (const doneItem of qRes.completed) {
            const lvl = doneItem.mercLevel ?? 1;
            const initHp = computeAllyMaxHp(lvl, state.eraIndex, doneItem.role, {
              isCommander: doneItem.isCommander,
              upgradeTier: 0,
              isMercenary: Boolean(doneItem.originFactionId),
              hpBonusMult: doneItem.mercHpBonusMult,
              leadershipHpMult: metricsRef.current.derived.squadHpMult,
            });
            const newActor = buildAllyActor(
              {
                id: doneItem.isCommander
                  ? `commander_${Date.now()}`
                  : doneItem.originFactionId
                    ? `merc_${doneItem.originFactionId}_${Date.now()}`
                    : `ally_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                name: doneItem.name,
                role: doneItem.role,
                originFactionId: doneItem.originFactionId,
                recruited: true,
                isCommander: doneItem.isCommander,
                customColor: doneItem.isCommander ? COMMANDER_COLOR_SWATCHES[0] : undefined,
                upgradeTier: 0,
                level: lvl,
                xp: 0,
                nextXp: computeAllyNextXp(lvl),
                hp: initHp,
                maxHp: initHp,
              },
              allies.length
            );
            allies.push(newActor);
            soundEngine.play('horn');
            spawnParticles(newActor.pos, doneItem.isCommander ? 22 : 14, doneItem.isCommander ? '#fbbf24' : '#34d399', 5.0, 1.2);
            if (doneItem.isCommander) {
              showToast(`Полководец (${SQUAD_CLASS_LABELS[doneItem.role]}) обучен и вышел из лагеря!`, 4.0);
              broadcastLocalMetaToMqtt();
            } else {
              showToast(`${doneItem.name} (${SQUAD_CLASS_LABELS[doneItem.role]}) завершил обучение и вступил в отряд!`, 3.4);
            }
          }
          syncHudQuick();
        }
      }

      // Timed Commander Battering Ram Crafting (10 wood, 30s)
      if (state.batteringRam.craftingRemaining > 0) {
        const aliveCmd = getAliveCommander();
        const ramTick = tickBatteringRamCraft(state.batteringRam, dt, Boolean(aliveCmd));
        state.batteringRam = ramTick.nextRam;
        if (ramTick.justCompleted) {
          syncCommanderBatteringRamMesh(false);
          soundEngine.play('horn');
          if (aliveCmd) {
            spawnParticles(aliveCmd.pos, 18, '#fbbf24', 4.8, 1.1);
            showToast('Таран готов! Полководец взял его в руки (урон ×2, [8] — выкинуть/взять)!', 4.2);
          } else {
            showToast('Таран готов! Нажмите [8], когда Полководец будет в строю.', 3.8);
          }
          syncHudQuick();
        }
      }

      // Timed Vehicle Construction Queue (30 seconds per vehicle before first summon / rebuild)
      const vehBuildTick = tickVehicleBuilds(state.vehicles, dt);
      if (vehBuildTick.changed) {
        state.vehicles = vehBuildTick.fleet;
        if (vehBuildTick.completed.length > 0) {
          for (const doneId of vehBuildTick.completed) {
            if (!state.selectedVehicleId) {
              state.selectedVehicleId = doneId;
            }
            const doneDef = VEHICLES_BY_ID[doneId];
            soundEngine.play('horn');
            spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 20, '#38bdf8', 5.2, 1.15);
            showToast(`Транспорт «${doneDef.shortName}» построен! Нажмите [V], чтобы вызвать`, 4.2);
          }
          persistCoopCheckpoint();
          syncHudQuick();
        }
      }

      // Timed Bot Settlement Training Queue (Host-authoritative in MQTT co-op so all players share exact bot spawns!)
      if (!activeMqtt || activeMqtt.isHost()) {
        for (let bi = botTrainingQueue.length - 1; bi >= 0; bi--) {
          const bItem = botTrainingQueue[bi];
          bItem.remainingSeconds -= dt;
          if (bItem.remainingSeconds <= 0) {
            botTrainingQueue.splice(bi, 1);
            const fac = state.factions.find((f) => f.id === bItem.factionId);
            if (!fac || fac.relation === 'destroyed') continue;
            const curCount = factionWarriors.filter((w) => w.factionId === fac.id && !w.isRaider && !w.isVassalHelper).length;
            if (bItem.isRaider || bItem.isVassalHelper || curCount < fac.garrisonSize) {
              spawnFactionWarrior(
                fac,
                bItem.role,
                curCount,
                Math.max(1, fac.garrisonSize),
                bItem.isRaider,
                bItem.raidTargetId,
                Boolean(bItem.isVassalHelper),
                false,
                1,
                undefined,
                bItem.isRaider
                  ? {
                      raidTactic: bItem.raidTactic,
                      isRaidCaptain: bItem.isRaidCaptain,
                      flankSign: bItem.flankSign,
                    }
                  : undefined
              );
            }
          }
        }
      } else if (botTrainingQueue.length > 0) {
        botTrainingQueue.length = 0;
      }
      gateBlockedToastCd = Math.max(0, gateBlockedToastCd - dt);

      // 3D Tactical Order Beacon update (F1 Focus / F2 Hold & Guard / F3 Assault)
      if (state.tacticalOrder) {
        let bx = state.tacticalOrder.x;
        let bz = state.tacticalOrder.z;
        const tid = state.tacticalOrder.targetId;
        const tSetId = state.tacticalOrder.targetSettlementId;
        if (tSetId) {
          const siege = resolveSiegePriorityTarget(tSetId, playerPos.x, playerPos.z, cachedWalls, {
            preferredWallId: state.tacticalOrder.targetWallId,
          });
          if (siege.targetWall) {
            bx = siege.targetWall.centerX;
            bz = siege.targetWall.centerZ;
            state.tacticalOrder.x = bx;
            state.tacticalOrder.z = bz;
            if (siege.stage === 'attack_hall') {
              state.tacticalOrder.targetWallId = null;
              const fac = state.factions.find((f) => f.id === tSetId);
              state.tacticalOrder.targetLabel = `Главное здание (${fac?.name ?? 'врага'})`;
            }
          } else {
            state.tacticalOrder.targetSettlementId = null;
            state.tacticalOrder.targetWallId = null;
          }
        } else if (tid) {
          const liveBoss = bossEntries.find((b) => b.state.def.id === tid && b.state.state !== 'dead');
          const liveFac = factionWarriors.find((fw) => fw.id === tid && fw.alive);
          const liveWild = wildActors.find((w) => w.id === tid && w.state !== 'ko');
          if (liveBoss) {
            bx = liveBoss.state.x;
            bz = liveBoss.state.z;
            state.tacticalOrder.x = bx;
            state.tacticalOrder.z = bz;
          } else if (liveFac) {
            bx = liveFac.pos.x;
            bz = liveFac.pos.z;
            state.tacticalOrder.x = bx;
            state.tacticalOrder.z = bz;
          } else if (liveWild) {
            bx = liveWild.pos.x;
            bz = liveWild.pos.z;
            state.tacticalOrder.x = bx;
            state.tacticalOrder.z = bz;
          } else if (state.tacticalOrder.kind === 'focus') {
            state.tacticalOrder = null;
          } else {
            state.tacticalOrder.targetId = null;
          }
        }
        if (state.tacticalOrder) {
          const colHex =
            state.tacticalOrder.kind === 'focus'
              ? '#fbbf24'
              : state.tacticalOrder.kind === 'guard'
                ? '#38bdf8'
                : '#f43f5e';
          tacRingMat.color.set(colHex);
          tacBeamMat.color.set(colHex);
          tacDiamondMat.color.set(colHex);
          tacDiamondMat.emissive.set(colHex);
          const by = groundHeightAt(bx, bz);
          tacticalMarkerGroup.position.set(bx, Math.max(by, WATER_LEVEL + 0.05), bz);
          const pulse = 1 + Math.sin(elapsed * 5.0) * 0.14;
          tacRingMesh.scale.setScalar(pulse);
          tacDiamondMesh.position.y = 2.3 + Math.sin(elapsed * 3.6) * 0.35;
          tacDiamondMesh.rotation.y = elapsed * 2.2;
          tacticalMarkerGroup.visible = true;
        } else {
          tacticalMarkerGroup.visible = false;
        }
      } else {
        tacticalMarkerGroup.visible = false;
      }

      if (state.hitstop > 0) {
        state.hitstop -= dt;
        renderer.render(scene, camera);
        return;
      }

      // In Online Co-op, pressing Esc/Menu opens an overlay WITHOUT freezing the shared world simulation!
      const isLiveCoopOverlayPause = gameStateRef.current === 'paused' && Boolean(activeMqtt);
      if (gameStateRef.current !== 'playing' && !isLiveCoopOverlayPause) {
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
            let respawnX = homeCampPos.x + 2.5;
            let respawnZ = homeCampPos.z + 2.5;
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
        !isLiveCoopOverlayPause &&
        !hasOpenModal() &&
        !state.cursorFree &&
        document.pointerLockElement !== canvasEl &&
        mouseClientX !== null
      ) {
        const viewW = window.innerWidth || 1280;
        const edgeZone = 58;
        if (mouseClientX >= viewW - edgeZone) {
          const factor = Math.min(1, (mouseClientX - (viewW - edgeZone)) / edgeZone);
          if (state.respawn.active) {
            state.respawn.freeCam.yaw -= (1.15 + factor * 1.95) * dt;
          } else {
            camYaw -= (1.15 + factor * 1.95) * dt;
          }
        } else if (mouseClientX <= edgeZone) {
          const factor = Math.min(1, (edgeZone - mouseClientX) / edgeZone);
          if (state.respawn.active) {
            state.respawn.freeCam.yaw += (1.15 + factor * 1.95) * dt;
          } else {
            camYaw += (1.15 + factor * 1.95) * dt;
          }
        }
      }

      // Day/Night progression (In Co-op: real-time rest NEVER skips/accelerates timeOfDay!)
      if (state.sleepTimer > 0 && !activeMqtt) {
        state.sleepTimer -= dt;
        state.timeOfDay = (state.timeOfDay + dt * 0.28) % 1;
        if (state.sleepTimer <= 0) {
          state.timeOfDay = 0.32;
          state.dayCount += 1;
          state.needs = applySleepRecovery(state.needs, m.derived.maxHp, m.derived.maxStamina);
          for (const a of allies) {
            a.hp = a.maxHp;
            a.hunger = 100;
          }
          showToast(`День ${state.dayCount}! Силы восстановлены`);
        }
      } else {
        if (state.sleepTimer > 0 && activeMqtt) {
          state.sleepTimer = 0;
          state.coopResting = true;
        }
        // Slower, calmer day/night progression (~7 minutes full day)
        state.timeOfDay += dt / 420;
        if (state.timeOfDay >= 1) {
          state.timeOfDay -= 1;
          state.dayCount += 1;
        }
        // Real-time Co-op Rest: recover HP/Stamina/Fatigue & heal allies smoothly while world time ticks normally!
        if (state.coopResting) {
          state.needs.hp = Math.min(m.derived.maxHp, state.needs.hp + Math.max(6, m.derived.maxHp * 0.08) * dt);
          state.needs.stamina = Math.min(m.derived.maxStamina, state.needs.stamina + 20 * dt);
          state.needs.fatigue = Math.max(0, state.needs.fatigue - 16 * dt);
          for (const a of allies) {
            if (a.recruited && a.reviveTimer <= 0) {
              a.hp = Math.min(a.maxHp, a.hp + 8 * dt);
              a.hunger = Math.min(100, a.hunger + 12 * dt);
            }
          }
          if (
            state.needs.hp >= m.derived.maxHp - 0.5 &&
            state.needs.stamina >= m.derived.maxStamina - 0.5 &&
            state.needs.fatigue <= 1
          ) {
            state.coopResting = false;
            showToast('Силы полностью восстановлены!', 2.4);
          }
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
      const activeGfx = graphicsSettingsRef.current;
      const drawCaps = computeDrawDistanceCaps(activeGfx.drawDistance, activeGfx.simplifiedAnimations);
      const gfxFrameTick = Math.floor(elapsed * 60);
      const effFogFar = Math.min(vision.fogFar, drawCaps.maxFogFar);
      const effCameraFar = Math.min(vision.cameraFar, drawCaps.maxCameraFar);
      fog.near = Math.min(vision.fogNear, effFogFar * 0.45);
      fog.far = effFogFar;
      if (Math.abs(camera.far - effCameraFar) > 2.5) {
        camera.far = effCameraFar;
        camera.updateProjectionMatrix();
      }

      // Deterministic Gate Rule: ALWAYS open for the settlement's own owner/units, ALWAYS closed for enemies until broken!
      if (playerSettlement) {
        playerSettlement.setGateOpen(homeSettlementId === 'player');
        playerSettlement.update(elapsed, vision.isNight, dt);
        const playerCityRadius = getSettlementRingSpec(state.eraIndex, state.eraSubStage ?? 0).wallRadius + 4.5;
        const playerCityHitRecently = simElapsedSec - (settlementLastAttackedSec.get('player') ?? -999) < 3.0;
        const enemyInPlayerCity = factionWarriors.some(
          (w) =>
            w.alive &&
            !w.isVassalHelper &&
            Math.hypot(w.pos.x - NEST_POS.x, w.pos.z - NEST_POS.z) <= playerCityRadius
        );
        const playerCityUnderSiege = playerCityHitRecently || enemyInPlayerCity;
        for (const pw of playerSettlement.walls) {
          const rep = tickWallRepairState(pw, dt, true, playerCityUnderSiege);
          if (rep.rebuilt) {
            playerSettlement.syncWallVisual(pw.id);
            const rp = new THREE.Vector3(pw.centerX, groundHeightAt(pw.centerX, pw.centerZ) + 1.4, pw.centerZ);
            spawnParticles(rp, 16, '#38bdf8', 4.2, 1.0);
            if (Math.hypot(pw.centerX - playerPos.x, pw.centerZ - playerPos.z) < 42) {
              showToast(pw.isGate ? 'Ворота вашего города полностью восстановлены!' : 'Укрепление вашего города восстановлено!', 2.6);
            }
          } else if ((rep.healed || (pw.destroyed && rep.rebuildProgress > 0 && !playerCityUnderSiege)) && Math.random() < dt * 2.0) {
            playerSettlement.syncWallVisual(pw.id);
          }
        }
      }
      for (const f of state.factions) {
        const fs = factionSettlements.get(f.id);
        if (!fs) continue;
        const fWallR = getSettlementRingSpec(f.eraIndex, f.eraSubStage ?? 0).wallRadius;
        const fScaledR = fWallR * (f.settlementScale ?? 0.95);
        const isOwnBase = f.id === homeSettlementId;
        // Own city gate is ALWAYS open; enemy gates are ALWAYS closed until destroyed!
        fs.setGateOpen(isOwnBase);
        fs.update(elapsed, vision.isNight, dt);

        // NO wall/gate/hall repair or rebuild while this city is under attack OR hostile attackers / player are inside the city!
        const cityCheckRadius = fScaledR + 4.5;
        const hitRecently = simElapsedSec - (settlementLastAttackedSec.get(f.id) ?? -999) < 3.0;
        const intruderInsideCity = isOwnBase
          ? factionWarriors.some(
              (w) =>
                w.alive &&
                w.factionId !== f.id &&
                !w.isVassalHelper &&
                Math.hypot(w.pos.x - f.posX, w.pos.z - f.posZ) <= cityCheckRadius
            )
          : Math.hypot(playerPos.x - f.posX, playerPos.z - f.posZ) <= cityCheckRadius ||
            allies.some((al) => al.recruited && Math.hypot(al.pos.x - f.posX, al.pos.z - f.posZ) <= cityCheckRadius);
        const cityUnderSiegeOrOccupied = hitRecently || intruderInsideCity;

        // After attacking stops & intruders leave: 1 min idle -> 2 min heal for 99% HP; 3 min gradual rebuild if fully destroyed
        for (const fw of fs.walls) {
          const allowAutoRebuild = !fw.isMainHall || isOwnBase;
          const rep = tickWallRepairState(
            fw,
            dt,
            allowAutoRebuild && f.relation !== 'destroyed',
            cityUnderSiegeOrOccupied
          );
          if (rep.rebuilt) {
            fs.syncWallVisual(fw.id);
            const rp = new THREE.Vector3(fw.centerX, groundHeightAt(fw.centerX, fw.centerZ) + 1.4, fw.centerZ);
            spawnParticles(rp, 16, '#fbbf24', 4.2, 1.0);
          } else if (
            (rep.healed || (fw.destroyed && rep.rebuildProgress > 0 && !cityUnderSiegeOrOccupied)) &&
            Math.random() < dt * 2.0
          ) {
            fs.syncWallVisual(fw.id);
          }
        }
      }

      // World Time Escalation: every 10 minutes (up to 8x max), neutral mobs & bosses grow bigger and +20% stronger (HP/DMG/XP/DNA)!
      if (gameStateRef.current === 'playing') {
        state.worldEscalationSec += dt;
        const esc = computeWorldEscalation(state.worldEscalationSec);
        if (esc.tier !== state.worldEscalationTier) {
          applyWorldEscalationToEntities(esc, true);
        }
      }

      // 1. PLAYER & VEHICLE MOVEMENT + SOLID WALL COLLISIONS
      const groundY = sampleGroundY(playerPos.x, playerPos.z, playerPos.y);
      const activeVehDef = state.activeVehicleId ? VEHICLES_BY_ID[state.activeVehicleId] : null;
      const inWater = !activeVehDef && (playerPos.y < WATER_LEVEL - 0.18 || groundY < WATER_LEVEL - 0.45);
      const isSwimming = !activeVehDef && inWater && playerPos.y <= WATER_LEVEL - 0.08;

      // 0B. LIVE-WORLD 30-SECOND RESPAWN COUNTDOWN (World, era research, training & squad stay alive!)
      if (state.respawn.active) {
        const tickRes = tickPlayerRespawn(state.respawn, dt);
        state.respawn = tickRes.next;
        if (activeMqtt) {
          coopAutoReviveTimer = state.respawn.remainingSec;
          activeMqtt.publishState({
            x: state.respawn.deathPos.x,
            y: state.respawn.deathPos.y,
            z: state.respawn.deathPos.z,
            rotY: playerYaw,
            hp: 0,
            maxHp: m.derived.maxHp,
            mode: 'sleep',
            anim: 'idle',
            era: state.eraIndex,
            vehicleId: null,
            inEditor: false,
          });
        }
        if (tickRes.readyToRespawn) {
          let rx = homeCampPos.x - 4.5;
          let rz = homeCampPos.z + 4.5;
          let msg = 'Воскрешение в лагере!';
          if (activeMqtt) {
            for (const rp of remotePlayers.values()) {
              if (!rp.inEditor && rp.state.hp > 0) {
                rx = rp.curPos.x + 2.2;
                rz = rp.curPos.z + 2.2;
                msg = 'Воскрешение рядом с командой!';
                break;
              }
            }
          }
          completePlayerRespawn(rx, groundHeightAt(rx, rz), rz, msg);
        }
      }

      // Active Poison DoT & Stun status effects on player
      if (!state.respawn.active) {
        if (state.playerStunImmunityTimer > 0) {
          state.playerStunImmunityTimer = Math.max(0, state.playerStunImmunityTimer - dt);
        }
        if (state.playerStunTimer > 0) {
          state.playerStunTimer = Math.max(0, state.playerStunTimer - dt);
        }
        if (state.playerPoisonTimer > 0) {
          state.playerPoisonTimer = Math.max(0, state.playerPoisonTimer - dt);
          state.playerPoisonTickCd -= dt;
          if (state.playerPoisonTickCd <= 0 && gameStateRef.current === 'playing') {
            state.playerPoisonTickCd = 1.0;
            state.needs.hp = Math.max(0, state.needs.hp - POISON_TICK_DAMAGE);
            spawnFloatingDamage(playerPos, `ЯД -${POISON_TICK_DAMAGE}`, '#4ade80');
            spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 7, '#22c55e', 3.0, 0.75);
          }
        }
      }

      let moveF = 0;
      let moveR = 0;
      if (!state.respawn.active && !hasOpenModal() && !isLiveCoopOverlayPause && state.playerStunTimer <= 0) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;
        moveF += touchInputRef.current.joyY;
        moveR += touchInputRef.current.joyX;
      }
      if (state.coopResting && (Math.abs(moveF) > 0.15 || Math.abs(moveR) > 0.15 || keys.has('Space') || touchInputRef.current.riseHeld)) {
        state.coopResting = false;
        showToast('Отдых завершён', 1.8);
      }
      if (state.respawn.active || state.coopResting || state.playerStunTimer > 0) {
        moveF = 0;
        moveR = 0;
      }

      const wantSprint = !state.respawn.active && !isLiveCoopOverlayPause && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && state.needs.stamina > 6;
      const wantDive = !state.respawn.active && !isLiveCoopOverlayPause && (keys.has('ControlLeft') || keys.has('ControlRight'));
      const wantRise = !state.respawn.active && !isLiveCoopOverlayPause && (keys.has('Space') || touchInputRef.current.riseHeld);
      if (touchInputRef.current.guardHeld) {
        triggerGuardShield();
        touchInputRef.current.guardHeld = false;
      }
      state.guardShield = tickGuardShield(state.guardShield, dt);
      state.isGuarding = isGuardShieldActive(state.guardShield);
      if (state.gatherMenuOpen && state.gatherMenuTimer > 0) {
        state.gatherMenuTimer -= dt;
        if (state.gatherMenuTimer <= 0) {
          state.gatherMenuOpen = false;
          state.gatherMenuTimer = 0;
        }
      }

      const forwardX = -Math.sin(camYaw);
      const forwardZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);

      _v1.set(forwardX * moveF + rightX * moveR, 0, forwardZ * moveF + rightZ * moveR);
      const hasMoveInput = _v1.lengthSq() > 0.001;
      if (hasMoveInput) _v1.normalize();

      const prevPlayerX = playerPos.x;
      const prevPlayerZ = playerPos.z;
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

        // Solid wall collision + Strict unbreached enemy settlement perimeter barrier + Armored Transport Siege Ramming!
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
        const vehPerim = enforceUnbreachedSettlementPerimeter(
          playerPos.x,
          playerPos.z,
          1.75,
          0,
          getSettlementPerimeterZones(),
          cachedWalls,
          canPlayerPassGate,
          prevPlayerX,
          prevPlayerZ
        );
        if (vehPerim.blocked) {
          playerPos.x = vehPerim.x;
          playerPos.z = vehPerim.z;
          playerVel.x *= 0.25;
          playerVel.z *= 0.25;
          if (gateBlockedToastCd <= 0) {
            gateBlockedToastCd = 2.8;
            showToast('Сломайте ворота или стену, чтобы зайти в этот город!', 2.6);
          }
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
        const aheadY = sampleGroundY(playerPos.x + _v1.x * 0.85, playerPos.z + _v1.z * 0.85, playerPos.y);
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

          if (jumpBuffer > 0 && coyoteTimer > 0 && state.needs.stamina >= 8) {
            playerVel.y = m.derived.jumpForce;
            isGrounded = false;
            coyoteTimer = 0;
            jumpBuffer = 0;
            playerSquashY = 1.22;
            state.needs.stamina = Math.max(0, state.needs.stamina - 8);
            soundEngine.play('jump');
          } else if (
            jumpBuffer > 0 &&
            !isGrounded &&
            !flightExhausted &&
            doubleJumpAvailable &&
            state.needs.stamina > FLIGHT_FALL_STAMINA_THRESHOLD + 4
          ) {
            playerVel.y = m.derived.jumpForce * 0.92;
            doubleJumpAvailable = false;
            jumpBuffer = 0;
            state.needs.stamina = Math.max(0, state.needs.stamina - 14);
            soundEngine.play('jump');
            spawnParticles(playerPos, 8, '#fef08a', 3.5, 0.85);
          }

          const flightAir = stepFlightExhaustion({
            stamina: state.needs.stamina,
            isGrounded,
            isSwimming,
            wasExhausted: flightExhausted,
            hasWings: wingType !== 'none',
            wantRise,
            capability: m.derived.flightCapability,
          });
          flightExhausted = flightAir.exhausted;
          if (flightAir.triggeredFall) {
            showToast('Силы упали до 10 в воздухе — падение!', 2.3);
            if (playerVel.y > 0) playerVel.y = 0;
          }

          if (!isGrounded && wingType !== 'none' && !flightExhausted && (flightAir.canFly || flightAir.canGlide)) {
            const cap = m.derived.flightCapability;
            if (flightAir.canGlide && playerVel.y < 0) {
              // Expensive glide: slows descent while draining glideStaminaPerSec
              isGlidingActive = true;
              playerVel.y = Math.max(playerVel.y - 4.6 * dt, -2.9);
            } else if ((cap === 'flight' || cap === 'heavy_flight') && flightAir.canFly) {
              isFlyingActive = true;
              const liftPower =
                (cap === 'heavy_flight' ? 27.5 : 25.2) *
                Math.min(1.26, Math.max(0.76, m.derived.flightLiftRatio));
              playerVel.y = Math.min(7.5, playerVel.y + (liftPower - 21.5) * dt);
              if (playerPos.y > groundY + 26) playerVel.y = Math.min(0, playerVel.y);
            } else if (cap === 'jetpack' && flightAir.canFly) {
              // Era 5/6 Jetpack Backpack: longer, smoother flight + hover + plasma burst!
              isFlyingActive = true;
              isHoveringActive = !wantDive;
              const jetTargetVy = wantDive ? -3.6 : wantSprint ? 6.2 : 4.1;
              playerVel.y = THREE.MathUtils.lerp(playerVel.y, jetTargetVy, 1 - Math.exp(-6.5 * dt));
              if (playerPos.y > groundY + 32) playerVel.y = Math.min(0, playerVel.y);
              if (Math.random() < (activeGfx.effectsDetail === 'minimal' ? 0.16 : 0.45)) {
                spawnParticles(
                  playerPos.clone().add(new THREE.Vector3(0, 0.35, 0)),
                  2,
                  Math.random() > 0.35 ? '#38bdf8' : '#fde047',
                  2.6,
                  0.65
                );
              }
              if (wantSprint && airDashCd <= 0 && hasMoveInput && state.needs.stamina >= 16) {
                airDashCd = 1.2;
                playerVel.x = _v1.x * (m.derived.sprintSpeed * 1.65);
                playerVel.z = _v1.z * (m.derived.sprintSpeed * 1.65);
                state.needs.stamina = Math.max(0, state.needs.stamina - 16);
                spawnParticles(playerPos, 12, '#38bdf8', 5.4, 0.95);
                soundEngine.play('jump');
              }
            } else if (cap === 'hover' && flightAir.canFly) {
              isHoveringActive = true;
              isFlyingActive = true;
              const hoverTargetVy = wantDive ? -3.4 : 1.1;
              playerVel.y = THREE.MathUtils.lerp(playerVel.y, hoverTargetVy, 1 - Math.exp(-8 * dt));
              if (playerPos.y > groundY + 22) playerVel.y = Math.min(0, playerVel.y);
              if (wantSprint && airDashCd <= 0 && hasMoveInput && state.needs.stamina >= 22) {
                airDashCd = 1.4;
                playerVel.x = _v1.x * (m.derived.sprintSpeed * 1.6);
                playerVel.z = _v1.z * (m.derived.sprintSpeed * 1.6);
                state.needs.stamina = Math.max(0, state.needs.stamina - 22);
                spawnParticles(playerPos, 12, '#7dd3fc', 5.0, 0.9);
                soundEngine.play('jump');
              }
            } else {
              playerVel.y -= 22.0 * dt;
            }
          } else {
            // Immediate hard gravity drop when exhausted or not actively flapping!
            playerVel.y -= (flightExhausted ? 26.5 : 22.0) * dt;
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
        const surfPre = getWalkableSurfaceHeightAt(playerPos.x, playerPos.z, newGroundPre, playerPos.y, cachedWalls, 1.22);
        const playerAltitude = Math.max(0, Math.max(playerPos.y, surfPre.surfaceY) - newGroundPre);
        if (playerAltitude < 6.8) {
          const wRes = resolveWallsCollision(
            playerPos.x,
            playerPos.z,
            0.82,
            cachedWalls,
            canPlayerPassGate,
            playerAltitude
          );
          if (wRes.collided) {
            playerPos.x = wRes.x;
            playerPos.z = wRes.z;
          }
        }
        // Strict fortress perimeter guard: blocks ground entry into ANY intact foreign city even if enemy gate lifts for bots!
        const perimRes = enforceUnbreachedSettlementPerimeter(
          playerPos.x,
          playerPos.z,
          0.82,
          playerAltitude,
          getSettlementPerimeterZones(),
          cachedWalls,
          canPlayerPassGate,
          prevPlayerX,
          prevPlayerZ
        );
        if (perimRes.blocked) {
          playerPos.x = perimRes.x;
          playerPos.z = perimRes.z;
          if (gateBlockedToastCd <= 0) {
            gateBlockedToastCd = 2.8;
            showToast('В город не пройти, пока не сломаны ворота или стена!', 2.6);
          }
        }

        const rawGroundAfter = groundHeightAt(playerPos.x, playerPos.z);
        const surfAfter = getWalkableSurfaceHeightAt(playerPos.x, playerPos.z, rawGroundAfter, playerPos.y, cachedWalls, 1.22);
        const newGroundY = surfAfter.surfaceY;
        const wasGrounded = isGrounded;
        if (playerPos.y <= newGroundY) {
          playerPos.y = newGroundY;
          if (!wasGrounded && playerVel.y < -4.5) {
            playerSquashY = 0.78;
            if (newGroundY < WATER_LEVEL) {
              soundEngine.play('splash');
            }
          }
          playerVel.y = Math.max(0, playerVel.y);
          isGrounded = !isSwimming;
          if (isGrounded) flightExhausted = false;
        } else if (
          wasGrounded &&
          surfAfter.onRampart &&
          playerVel.y <= 0.25 &&
          playerPos.y - newGroundY > 0 &&
          playerPos.y - newGroundY < 1.15
        ) {
          // Smoothly hug steps when walking down interior stairs
          playerPos.y = newGroundY;
          playerVel.y = 0;
          isGrounded = true;
          flightExhausted = false;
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

      const newGroundY = sampleGroundY(playerPos.x, playerPos.z, playerPos.y);

      // Update 3D Active Guard Shield Aura & Boss POI Shrines / Relic Drops
      guardShieldGroup.visible = state.isGuarding;
      if (state.isGuarding) {
        guardShieldGroup.position.copy(playerPos);
        shieldDomeMesh.rotation.y = elapsed * 1.4;
        shieldDomeMat.opacity = 0.24 + Math.sin(elapsed * 7) * 0.06;
        shieldRingMesh.rotation.z = -elapsed * 1.8;
      }

      for (const sh of poiShrines) {
        const entry = bossEntries.find((b) => b.state.def.id === sh.bossId);
        const bossAlive = entry ? entry.state.state !== 'dead' : false;
        sh.crystal.rotation.y = elapsed * 1.3;
        sh.crystal.position.y = 2.6 + Math.sin(elapsed * 2.4) * 0.28;
        sh.beacon.visible = bossAlive;
        if (bossAlive) {
          sh.beaconMat.opacity = 0.14 + Math.sin(elapsed * 2.2) * 0.05;
        }
      }

      for (const drop of bossLootDrops) {
        if (drop.collected) continue;
        drop.orb.rotation.y = elapsed * 2.4;
        drop.orb.position.y = 1.15 + Math.sin(elapsed * 3.5) * 0.25;
        drop.ring.rotation.z = elapsed * 1.6;
        if (drop.pos.distanceTo(playerPos) < 3.6) {
          collectBossTrophyDrop(drop);
        }
      }

      // Auto-pickup small loose ground stones when walking right over them (large stone deposits require mining!)
      for (let si = 0; si < worldProps.stoneNodes.length; si++) {
        const s = worldProps.stoneNodes[si];
        if (!s.collected && !s.isDeposit && s.position.distanceTo(playerPos) < 1.95) {
          worldProps.markStoneCollected(s);
          activeMqtt?.publishEvent({
            type: 'gather',
            fromId: activeMqtt.playerId,
            kind: 'stone',
            index: si,
          });
          const picked = addWorldStoneAmmo(state.ammo, 1);
          state.ammo = picked.nextAmmo;
          state.inventory.stones = state.ammo.stones;
          const autoStone = Math.max(1, Math.round(s.yieldAmount * getCargoMultiplier()));
          state.campResources.stone += autoStone;
          state.dnaPoints += 1;
          soundEngine.play('pickup');
          showToast(picked.added > 0 ? `Камень +${autoStone} (+${picked.added} снар.)` : `Камень +${autoStone}`);
        }
      }

      if (state.showVisionRing) {
        visionRingMesh.position.set(playerPos.x, newGroundY + 0.18, playerPos.z);
        visionRingMesh.scale.setScalar(vision.effectiveRangeMeters);
      }

      // Ranged Trajectory Preview while aiming (progressively flattens by era -> straight laser at Era 5! Supports Manual Aim mode!)
      if (isAimingRanged && !hasOpenModal()) {
        const weapon = WEAPONS_BY_ID[state.skills.ranged.equippedWeaponId] ?? WEAPONS_BY_ID['ranged_stone'];
        const shoulder = new THREE.Vector3(
          playerPos.x + Math.cos(playerYaw) * 0.42,
          playerPos.y + 1.38,
          playerPos.z - Math.sin(playerYaw) * 0.42
        );
        const projGravity = getProjectileGravityForWeapon(weapon.id, state.eraIndex);
        let vel: { x: number; y: number; z: number };
        if (!autoAimEnabledRef.current) {
          getCrosshairRayDir(_v1);
          vel = computeManualBallisticVelocity(_v1, weapon.projectileSpeed ?? 31.2, 0);
        } else {
          const targetPt = computeAimPoint(
            vision.autoLockRange,
            Math.min(weapon.range, vision.effectiveRangeMeters + 16)
          );
          vel = computeAimLaunchVelocity(shoulder, targetPt, weapon.projectileSpeed ?? 31.2, projGravity, 0);
        }
        const arc = sampleBallisticArc(
          shoulder,
          vel,
          projGravity,
          !autoAimEnabledRef.current ? Math.max(0.88, vision.trajectoryRatio) : vision.trajectoryRatio,
          (ax, az) => sampleGroundY(ax, az, playerPos.y),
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
        stepTimer = Math.max(0, stepTimer - dt);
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

      let yawDeltaBank = playerYaw - prevPlayerYawForBank;
      while (yawDeltaBank > Math.PI) yawDeltaBank -= Math.PI * 2;
      while (yawDeltaBank < -Math.PI) yawDeltaBank += Math.PI * 2;
      prevPlayerYawForBank = playerYaw;
      const targetTurnBank = THREE.MathUtils.clamp((yawDeltaBank / Math.max(0.016, dt)) * 0.24, -1, 1);
      playerTurnBank = THREE.MathUtils.lerp(playerTurnBank, targetTurnBank, 1 - Math.exp(-10 * dt));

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
        isGuarding: state.isGuarding,
        turnBank: playerTurnBank,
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
        const localCmd = allies.find((a) => a.recruited && a.isCommander) ?? null;
        const squadPayload: MqttSquadUnitState[] = [];
        for (const a of allies) {
          if (!a.recruited || a.reviveTimer > 0 || a.hp <= 0) continue;
          const originFac = a.originFactionId
            ? state.factions.find((f) => f.id === a.originFactionId) ?? null
            : null;
          squadPayload.push({
            id: a.id,
            role: a.role,
            x: Math.round(a.pos.x * 10) / 10,
            z: Math.round(a.pos.z * 10) / 10,
            yaw: Math.round(a.yaw * 100) / 100,
            hp: Math.max(0, Math.round(a.hp)),
            maxHp: Math.max(1, Math.round(a.maxHp)),
            alive: true,
            isCmd: a.isCommander || undefined,
            color: a.customColor || originFac?.primaryColor || undefined,
            tier: getAllyVisualTier(a.level, a.upgradeTier),
          });
          if (squadPayload.length >= 15) break;
        }
        if (cityGuardActor && cityGuardActor.alive && cityGuardActor.hp > 0 && squadPayload.length < 16) {
          squadPayload.push({
            id: 'city_guard',
            role: 'guardian',
            x: Math.round(cityGuardActor.pos.x * 10) / 10,
            z: Math.round(cityGuardActor.pos.z * 10) / 10,
            yaw: Math.round(cityGuardActor.yaw * 100) / 100,
            hp: Math.max(0, Math.round(cityGuardActor.hp)),
            maxHp: Math.max(1, Math.round(cityGuardActor.maxHp)),
            alive: true,
            isGuard: true,
            color: '#38bdf8',
            tier: Math.min(3, Math.floor(cityGuardActor.level / 3)),
          });
        }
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
          eraSubStage: state.eraSubStage,
          settlementId: homeSettlementId,
          vehicleId: state.activeVehicleId,
          inEditor: false,
          commander: localCmd
            ? {
                x: Math.round(localCmd.pos.x * 100) / 100,
                z: Math.round(localCmd.pos.z * 100) / 100,
                yaw: Math.round(localCmd.yaw * 1000) / 1000,
                alive: localCmd.reviveTimer <= 0 && localCmd.hp > 0,
              }
            : null,
          squad: squadPayload,
        });
        coopCheckpointTimer += dt;
        if (coopCheckpointTimer >= 3.0) {
          coopCheckpointTimer = 0;
          persistCoopCheckpoint();
        }
        if (activeMqtt.isHost()) {
          mqttSnapshotTimer += dt;
          if ((mqttImmediateSnapPending && mqttSnapshotTimer >= 0.14) || mqttSnapshotTimer >= 0.4) {
            mqttSnapshotTimer = 0;
            mqttImmediateSnapPending = false;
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
        const rpSpeed = stepDist / Math.max(0.016, dt);
        if (rp.vehicleRig && !rp.inEditor) {
          rp.vehicleRig.root.visible = true;
          rp.vehicleRig.root.position.copy(rp.curPos);
          rp.vehicleRig.root.rotation.y = rp.curYaw;
          rp.vehicleRig.update(dt, elapsed, rpSpeed, 0);
          _v2.copy(rp.vehicleRig.seatAnchor).applyAxisAngle(_upAxis, rp.curYaw);
          rp.rig.root.position.set(
            rp.curPos.x + _v2.x,
            rp.curPos.y + _v2.y,
            rp.curPos.z + _v2.z
          );
        } else {
          if (rp.vehicleRig) rp.vehicleRig.root.visible = false;
          rp.rig.root.position.set(rp.curPos.x, rp.curPos.y + ghostBob, rp.curPos.z);
        }
        rp.rig.root.rotation.y = rp.curYaw;
        const remoteDistSq =
          (rp.curPos.x - playerPos.x) * (rp.curPos.x - playerPos.x) +
          (rp.curPos.z - playerPos.z) * (rp.curPos.z - playerPos.z);
        const remoteNear =
          remoteDistSq < Math.min(120, drawCaps.entityCullDist + 18) ** 2 &&
          (!activeGfx.simplifiedAnimations || remoteDistSq < drawCaps.animThrottleDist ** 2 || (gfxFrameTick & 1) === 0);
        if (remoteNear) {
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

        // Animate remote co-op player's Hero Commander companion
        if (rp.commanderRig && rp.commanderPos) {
          const cmdAlive = rp.commanderAlive !== false && !rp.inEditor;
          rp.commanderRig.root.visible = cmdAlive;
          if (cmdAlive) {
            if (rp.commanderTargetPos) {
              _v1.copy(rp.commanderTargetPos);
            } else {
              _v1.set(rp.curPos.x + 2.3, groundHeightAt(rp.curPos.x + 2.3, rp.curPos.z + 2.3), rp.curPos.z + 2.3);
            }
            const prevCx = rp.commanderPos.x;
            const prevCz = rp.commanderPos.z;
            rp.commanderPos.lerp(_v1, lerpK);
            const cStep = Math.hypot(rp.commanderPos.x - prevCx, rp.commanderPos.z - prevCz);
            rp.commanderWalkPhase = (rp.commanderWalkPhase ?? 0) + cStep * 2.1;
            rp.commanderRig.root.position.copy(rp.commanderPos);
            rp.commanderRig.root.rotation.y = rp.commanderYaw ?? rp.curYaw;
            if (remoteNear) {
              rp.commanderRig.update({
                moveSpeed: cStep / Math.max(0.016, dt),
                walkPhase: rp.commanderWalkPhase,
                isSwimming: rp.commanderPos.y < WATER_LEVEL - 0.1,
                isGrounded: rp.commanderPos.y >= WATER_LEVEL - 0.1,
                isGliding: false,
                attackProgress: 0,
                hitFlash: 0,
                squashY: 1,
                time: elapsed + 0.6,
              });
            }
          }
        }

        // Animate all of the remote co-op player's recruited squad bots & city guard!
        if (rp.squadRigs && rp.squadRigs.size > 0) {
          const viewX = state.respawn.active ? state.respawn.freeCam.x : playerPos.x;
          const viewZ = state.respawn.active ? state.respawn.freeCam.z : playerPos.z;
          let suIdx = 0;
          for (const su of rp.squadRigs.values()) {
            suIdx++;
            const suDist = Math.hypot(su.pos.x - viewX, su.pos.z - viewZ);
            const suVis = su.alive && !rp.inEditor && suDist <= Math.min(185, drawCaps.entityCullDist + 24);
            su.rig.root.visible = suVis;
            if (!su.alive || rp.inEditor) continue;
            const prevSx = su.pos.x;
            const prevSz = su.pos.z;
            su.pos.lerp(su.targetPos, lerpK);
            const sStep = Math.hypot(su.pos.x - prevSx, su.pos.z - prevSz);
            su.walkPhase += sStep * 2.1;
            su.rig.root.position.copy(su.pos);
            su.rig.root.rotation.y = lerpAngle(su.rig.root.rotation.y, su.yaw, lerpK);
            const animateSu =
              suVis &&
              suDist < Math.min(120, drawCaps.entityCullDist) &&
              (!activeGfx.simplifiedAnimations || suDist < drawCaps.animThrottleDist || ((gfxFrameTick + suIdx) % 3) === 0);
            if (animateSu) {
              su.rig.update({
                moveSpeed: sStep / Math.max(0.016, dt),
                walkPhase: su.walkPhase,
                isSwimming: su.pos.y < WATER_LEVEL - 0.1,
                isGrounded: su.pos.y >= WATER_LEVEL - 0.1,
                isGliding: false,
                attackProgress: 0,
                hitFlash: 0,
                squashY: 1,
                time: elapsed + suIdx * 0.35,
              });
            }
          }
        }
      }

      // 2. NEEDS TICKING
      if (state.sleepTimer <= 0 && !state.respawn.active) {
        state.needs = tickNeeds(state.needs, dt, m.derived, {
          isSprinting: !activeVehDef && wantSprint && hasMoveInput && !isFlyingActive && !isGlidingActive,
          isSwimming,
          isUnderwater,
          isFlying: isFlyingActive,
          isGliding: isGlidingActive,
          isAirborne: !isGrounded && !isSwimming && !activeVehDef,
          isDaytime: state.timeOfDay >= 0.24 && state.timeOfDay <= 0.76,
        });
        // Returning to your own city automatically refills water (thirst) to 100%!
        const homeRefillR = Math.max(14.5, getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius + 1.6);
        if (Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) <= homeRefillR) {
          if (state.needs.thirst < 99.5) {
            const wasLow = state.needs.thirst < 94;
            state.needs.thirst = 100;
            if (wasLow) {
              soundEngine.play('drink');
              spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 8, '#38bdf8', 2.8, 0.7);
              showToast('Вода в городе автоматически пополнена до 100%!', 2.6);
            }
          }
        }
        if (state.needs.hp <= 0) {
          state.needs.hp = 0;
          beginPlayerRespawn(PLAYER_RESPAWN_DURATION_SEC);
        }
      }

      // 3. UPDATE PROJECTILES (hits wild fauna, faction warriors, AND destructible walls/gates! Friendly fire OFF)
      for (const p of projectiles) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.gravity > 0.001) {
          p.vel.y -= p.gravity * dt;
        }
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);

        _v2.copy(p.vel).normalize();
        p.trailMesh.position.copy(p.pos).addScaledVector(_v2, -0.5);
        p.trailMesh.lookAt(p.pos);

        let hit = false;
        if (p.owner === 'remote_ally') {
          // Visual-only teammate projectile (friendly fire OFF; damage confirmed via enemy_hit!)
          if (p.pos.y < sampleGroundY(p.pos.x, p.pos.z, p.pos.y) + 0.1) {
            hit = true;
          }
        } else if (p.owner === 'player' || p.owner === 'ally') {
          for (const w of wildActors) {
            if (w.state === 'ko') continue;
            if (
              hitTestWildBody(w.pos, w.baseScale, p.pos.x, p.pos.y, p.pos.z, {
                isFlying: w.isFlying,
                isAquatic: w.isAquatic,
                extraRadius: 0.45,
              })
            ) {
              _v1.copy(p.vel).setY(0).normalize();
              damageWild(w, p.damage, _v1, 5.5, p.owner === 'player' ? 'ranged' : 'ally', {
                isCrit: p.owner === 'player' && Boolean(p.isCrit),
              });
              hit = true;
              break;
            }
          }
          if (!hit) {
            for (const fw of factionWarriors) {
              if (!fw.alive) continue;
              const fwCenterY = fw.pos.y + 0.95 * fw.baseScale;
              const hitDist = Math.hypot(p.pos.x - fw.pos.x, p.pos.y - fwCenterY, p.pos.z - fw.pos.z);
              if (hitDist < 1.55 * Math.max(0.9, fw.baseScale)) {
                _v1.copy(p.vel).setY(0).normalize();
                damageFactionWarrior(fw, p.damage, _v1, 5.5, p.owner === 'player' ? 'ranged' : 'ally', {
                  isCrit: p.owner === 'player' && Boolean(p.isCrit),
                });
                hit = true;
                break;
              }
            }
          }
          if (!hit) {
            for (const b of bossEntries) {
              if (b.state.state === 'dead') continue;
              const by = getBossWorldBaseY(b.state.def, groundHeightAt(b.state.x, b.state.z), WATER_LEVEL, b.state.sizeMult || 1);
              // Full-body multi-zone boss hitbox: hits head, chest, shoulders, flanks, back, tail & legs!
              if (hitTestBossBody(b.state, by, p.pos.x, p.pos.y, p.pos.z, 0.95)) {
                damageBoss(b, p.damage, p.owner === 'player' ? 'ranged' : 'ally', {
                  isCrit: p.owner === 'player' && Boolean(p.isCrit),
                });
                hit = true;
                break;
              }
            }
          }
          if (!hit && p.pos.y < groundHeightAt(p.pos.x, p.pos.z) + 7.2) {
            if (damageWallNearPoint(p.pos.x, p.pos.z, 1.35, Math.round(p.damage * 1.15))) {
              hit = true;
            }
          }
        } else {
          if (!state.respawn.active && p.pos.distanceTo(playerPos) < (activeVehDef ? 2.0 : 1.35)) {
            applyPlayerOrVehicleDamage(p.damage, {
              trauma: 0.28,
              attackKind: 'ranged',
              color: p.appliesPoison ? '#4ade80' : '#fb7185',
            });
            if (p.appliesPoison) {
              state.playerPoisonTimer = Math.max(state.playerPoisonTimer, POISON_DEFAULT_DURATION_SEC);
              state.playerPoisonTickCd = Math.min(state.playerPoisonTickCd > 0 ? state.playerPoisonTickCd : 0.85, 0.85);
              spawnFloatingDamage(playerPos, 'ОТРАВЛЕНИЕ!', '#4ade80');
              spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 10, '#22c55e', 4.0, 0.9);
            }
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

        const projGroundY = sampleGroundY(p.pos.x, p.pos.z, p.pos.y);
        if (hit || p.life <= 0 || p.pos.y <= projGroundY) {
          if (!hit && p.pos.y <= projGroundY) {
            spawnParticles(p.pos, 6, '#e2e8f0', 2.8, 0.7);
          }
          p.active = false;
          p.mesh.visible = false;
          p.trailMesh.visible = false;
        }
      }

      // 4. UPDATE ALLIED SQUAD (includes Commander 60s self-revive & carry-home gathering!)
      const recruitedList = allies.filter((a) => a.recruited && a.reviveTimer <= 0);
      const eraDef = getEraDefinition(state.eraIndex);

      for (let idx = allies.length - 1; idx >= 0; idx--) {
        const ally = allies[idx];
        if (ally.reviveTimer > 0) {
          ally.reviveTimer = Math.max(0, ally.reviveTimer - dt);
          if (ally.reviveTimer <= 0) {
            ally.hp = ally.maxHp;
            ally.hunger = 100;
            const rx = homeCampPos.x + ally.homeOffset.x;
            const rz = homeCampPos.z + ally.homeOffset.z;
            ally.pos.set(rx, groundHeightAt(rx, rz), rz);
            ally.rig.root.position.copy(ally.pos);
            ally.rig.root.visible = true;
            if (ally.isCommander && state.batteringRam.crafted && state.batteringRam.equippedOnCommander) {
              syncCommanderBatteringRamMesh(false);
            }
            spawnParticles(ally.pos, 22, '#fbbf24', 5.2, 1.3);
            soundEngine.playAt('horn', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 36);
            showToast(`${ally.name} воскрес в лагере!`, 3.6);
            syncHudQuick();
          }
          continue;
        }
        ally.attackCd = Math.max(0, ally.attackCd - dt);
        ally.attackAnim = Math.max(0, ally.attackAnim - dt * 2.5);
        ally.hitFlash = Math.max(0, ally.hitFlash - dt * 4.0);
        // Food-only ally need (NO thirst/sleep for allies!): auto-eats near camp or under Heal order
        if (ally.recruited) {
          const nearHomeCampForFood =
            Math.hypot(ally.pos.x - homeCampPos.x, ally.pos.z - homeCampPos.z) < 22;
          const campHasFood = state.inventory.fruits > 0 || state.inventory.fish > 0;
          const needRes = stepAllyHungerNeed({
            hunger: ally.hunger,
            hp: ally.hp,
            maxHp: ally.maxHp,
            dt,
            nearCamp: nearHomeCampForFood,
            campFoodAvailable: campHasFood,
            healingOrder: state.squadCommand === 'heal',
          });
          ally.hunger = needRes.hunger;
          if (needRes.consumedCampFood) {
            if (state.inventory.fruits > 0) state.inventory.fruits -= 1;
            else if (state.inventory.fish > 0) state.inventory.fish -= 1;
          }
          if (needRes.hpDelta < 0) {
            ally.hp = Math.max(1, ally.hp + needRes.hpDelta);
          }
        }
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
        const isFlier = mult.isFlying;
        const allyCarryCap = getAllyCarryCapacity(ally.role);
        const allyUsesRanged = state.squadCombatStance === 'ranged' || ally.role === 'archer';
        const allyCdMult = computeAllyAttackCooldownMult(ally.role, ally.level, Boolean(ally.isCommander));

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

          const tac = state.tacticalOrder;
          const isHostileFactionWarrior = (fw: FactionWarrior): boolean => {
            if (!fw.alive || fw.isVassalHelper) return false;
            const fac = state.factions.find((f) => f.id === fw.factionId);
            if (fac && (fac.relation === 'captured' || fac.relation === 'destroyed' || fac.relation === 'allied' || fac.relation === 'vassal')) {
              return false;
            }
            return fac?.relation === 'hostile' || (Boolean(fw.isRaider) && fw.raidTargetId === 'player');
          };
          const resolveTargetById = (tid: string | null | undefined) => {
            if (!tid) return { b: null as BossEntry | null, f: null as FactionWarrior | null, w: null as WildActor | null };
            const b = bossEntries.find((be) => be.state.def.id === tid && be.state.state !== 'dead') ?? null;
            const f = factionWarriors.find((fw) => fw.id === tid && isHostileFactionWarrior(fw)) ?? null;
            const w = wildActors.find((wa) => wa.id === tid && wa.state !== 'ko') ?? null;
            return { b, f, w };
          };

          let siegeTargetWall: SolidWallCollider | null = null;
          let siegeGoalX = goalX;
          let siegeGoalZ = goalZ;
          const strikeSiegeWall = (targetW: SolidWallCollider) => {
            const wallSurf = distancePointToWallSurface2D(ally.pos.x, ally.pos.z, targetW);
            siegeGoalX = wallSurf.nearestX;
            siegeGoalZ = wallSurf.nearestZ;
            const dW = wallSurf.dist;
            const hitReach = 2.45;
            const useRangedOnWall = allyUsesRanged && !(ally.isCommander && ally.hasBatteringRam);
            if (useRangedOnWall && dW <= 16.5 && ally.attackCd <= 0) {
              ally.attackCd = (ally.role === 'archer' || isFlier ? 1.15 : 1.5) * allyCdMult;
              ally.attackAnim = 1.0;
              ally.yaw = Math.atan2(wallSurf.nearestX - ally.pos.x, wallSurf.nearestZ - ally.pos.z);
              const lvlMult = computeAllyDamageBonusMult(ally.level, ally.upgradeTier, Boolean(ally.isCommander), ally.role, 'ranged');
              const dmg = Math.max(
                6,
                Math.round(m.derived.rangedBaseDamage * 0.45 * mult.rangedMult * eraDef.squadDamageMult * lvlMult)
              );
              damageWallNearPoint(wallSurf.nearestX, wallSurf.nearestZ, 2.8, dmg, false, false, undefined, false);
            } else if (dW <= hitReach && ally.attackCd <= 0) {
              ally.attackCd = 1.55 * allyCdMult;
              ally.attackAnim = 1.0;
              ally.yaw = Math.atan2(wallSurf.nearestX - ally.pos.x, wallSurf.nearestZ - ally.pos.z);
              const lvlMult = computeAllyDamageBonusMult(ally.level, ally.upgradeTier, Boolean(ally.isCommander), ally.role, 'melee');
              const normalAllyDmg = Math.max(
                8,
                Math.round(m.derived.meleeBaseDamage * 0.54 * mult.meleeMult * eraDef.squadDamageMult * lvlMult)
              );
              const holdingRam = Boolean(ally.isCommander && ally.hasBatteringRam);
              const siegeBase = computeCommanderAttackDamage(normalAllyDmg, holdingRam);
              damageWallNearPoint(wallSurf.nearestX, wallSurf.nearestZ, 2.8, siegeBase, false, false, undefined, holdingRam);
              const spikeDmg = computeAllyWallSpikeBacklash();
              if (targetW.hasSpikes && !holdingRam && !targetW.isMainHall && spikeDmg > 0) {
                damageAlly(ally, spikeDmg);
              }
            }
          };

          if (state.squadCommand === 'follow') {
            // Enhanced 1 / F1: Follow the player AND attack marked focus target (including breach-wall-first -> main-hall siege!)
            if (tac && tac.kind === 'focus') {
              if (tac.targetSettlementId) {
                const siege = resolveSiegePriorityTarget(
                  tac.targetSettlementId,
                  ally.pos.x,
                  ally.pos.z,
                  cachedWalls,
                  {
                    preferGate: Boolean(ally.isCommander && ally.hasBatteringRam),
                    preferredWallId: tac.targetWallId,
                  }
                );
                if (siege.targetWall && Math.hypot(siege.targetWall.centerX - playerPos.x, siege.targetWall.centerZ - playerPos.z) < 68) {
                  siegeTargetWall = siege.targetWall;
                }
              }
              if (!siegeTargetWall) {
                const marked = resolveTargetById(tac.targetId);
                if (marked.b && Math.hypot(marked.b.state.x - playerPos.x, marked.b.state.z - playerPos.z) < 58) {
                  chaseBoss = marked.b;
                } else if (marked.f && Math.hypot(marked.f.pos.x - playerPos.x, marked.f.pos.z - playerPos.z) < 58) {
                  chaseFactionW = marked.f;
                } else if (marked.w && Math.hypot(marked.w.pos.x - playerPos.x, marked.w.pos.z - playerPos.z) < 58) {
                  chaseWild = marked.w;
                } else if (!tac.targetId) {
                  // F1 pointed at a ground spot: engage enemies near that spot while staying tethered to player!
                  if (Math.hypot(tac.x - playerPos.x, tac.z - playerPos.z) < 55) {
                    chaseBoss =
                      bossEntries.find(
                        (b) => b.state.state !== 'dead' && Math.hypot(b.state.x - tac.x, b.state.z - tac.z) < 20
                      ) ?? null;
                    if (!chaseBoss) {
                      let bestFDist = 20;
                      for (const fw of factionWarriors) {
                        if (!isHostileFactionWarrior(fw)) continue;
                        const d2 = Math.hypot(fw.pos.x - tac.x, fw.pos.z - tac.z);
                        if (d2 < bestFDist) {
                          bestFDist = d2;
                          chaseFactionW = fw;
                        }
                      }
                    }
                    if (!chaseBoss && !chaseFactionW) {
                      let bestWDist = 18;
                      for (const w of wildActors) {
                        if (w.state === 'ko') continue;
                        const d2 = Math.hypot(w.pos.x - tac.x, w.pos.z - tac.z);
                        if (d2 < bestWDist) {
                          bestWDist = d2;
                          chaseWild = w;
                        }
                      }
                    }
                  }
                }
              }
            }
            if (siegeTargetWall) {
              strikeSiegeWall(siegeTargetWall);
              goalX = siegeGoalX;
              goalZ = siegeGoalZ;
            } else {
              const focusPos = chaseBoss
                ? _allyBossPos.set(chaseBoss.state.x, groundHeightAt(chaseBoss.state.x, chaseBoss.state.z), chaseBoss.state.z)
                : chaseFactionW?.pos ?? chaseWild?.pos ?? null;
              if (focusPos) {
                goalX = focusPos.x;
                goalZ = focusPos.z;
              } else {
                goalX = playerPos.x + formOffset.dx;
                goalZ = playerPos.z + formOffset.dz;
              }
            }
          } else if (state.squadCommand === 'heal') {
            // Injured squad members go eat from a nearby ripe fruit bush or rest back at home camp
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
                  soundEngine.playAt('eat', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 20);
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
            // Enhanced 4 / F2: Defend pointed position OR home castle!
            const guardX = tac && tac.kind === 'guard' ? tac.x : homeCampPos.x;
            const guardZ = tac && tac.kind === 'guard' ? tac.z : homeCampPos.z;
            const isDefendingHome = Math.hypot(guardX - homeCampPos.x, guardZ - homeCampPos.z) < 14;
            const guardRadius = isDefendingHome ? 34 : 24;

            chaseFactionW =
              factionWarriors
                .filter((fw) => {
                  if (!fw.alive || fw.isVassalHelper) return false;
                  const fac = state.factions.find((f) => f.id === fw.factionId);
                  const isThreat = fac?.relation === 'hostile' || (fw.isRaider && fw.raidTargetId === 'player');
                  return isThreat && Math.hypot(fw.pos.x - guardX, fw.pos.z - guardZ) < guardRadius;
                })
                .sort(
                  (a, b) =>
                    Math.hypot(a.pos.x - guardX, a.pos.z - guardZ) - Math.hypot(b.pos.x - guardX, b.pos.z - guardZ)
                )[0] ?? null;

            if (!chaseFactionW) {
              chaseWild =
                wildActors
                  .filter(
                    (w) =>
                      w.state !== 'ko' &&
                      (w.archetype === 'predator' || w.archetype === 'colossus_predator' || w.state === 'chase') &&
                      Math.hypot(w.pos.x - guardX, w.pos.z - guardZ) < Math.min(22, guardRadius)
                  )
                  .sort(
                    (a, b) =>
                      Math.hypot(a.pos.x - guardX, a.pos.z - guardZ) - Math.hypot(b.pos.x - guardX, b.pos.z - guardZ)
                  )[0] ?? null;
            }
            if (!chaseFactionW && !chaseWild) {
              chaseBoss =
                bossEntries.find(
                  (b) =>
                    b.state.state !== 'dead' &&
                    b.state.provoked &&
                    Math.hypot(b.state.x - guardX, b.state.z - guardZ) < guardRadius
                ) ?? null;
            }

            if (chaseFactionW) {
              goalX = chaseFactionW.pos.x;
              goalZ = chaseFactionW.pos.z;
            } else if (chaseWild) {
              goalX = chaseWild.pos.x;
              goalZ = chaseWild.pos.z;
            } else if (chaseBoss) {
              goalX = chaseBoss.state.x;
              goalZ = chaseBoss.state.z;
            } else {
              const holdOff = computeFormationOffset(state.squadFormation, slotIndex, recruitedList.length, 0);
              goalX = guardX + holdOff.dx * (isDefendingHome ? 1.3 : 0.95);
              goalZ = guardZ + holdOff.dz * (isDefendingHome ? 1.3 : 0.95);
            }
          } else if (state.squadCommand === 'attack') {
            // Enhanced 2 / F3: Assault pointed target/settlement (ALWAYS Wall/Gate FIRST -> Main Hall IMMEDIATELY after breach!)
            const hasAssaultOrder = Boolean(tac && tac.kind === 'assault');
            const anchorX = hasAssaultOrder && tac ? tac.x : playerPos.x;
            const anchorZ = hasAssaultOrder && tac ? tac.z : playerPos.z;
            _allyAnchorPos.set(anchorX, groundHeightAt(anchorX, anchorZ), anchorZ);

            // Resolve siege target settlement: either explicit F3 targetSettlementId OR nearest hostile settlement to assault anchor!
            let activeSiegeOwnerId: string | null = hasAssaultOrder ? (tac?.targetSettlementId ?? null) : null;
            if (!activeSiegeOwnerId) {
              for (const fac of state.factions) {
                if (fac.id === homeSettlementId || fac.relation === 'destroyed') continue;
                if (fac.relation !== 'hostile' && !hasAssaultOrder) continue;
                const fr = getSettlementRingSpec(fac.eraIndex, fac.eraSubStage ?? 0).wallRadius;
                if (Math.hypot(anchorX - fac.posX, anchorZ - fac.posZ) <= fr + (ally.isCommander && ally.hasBatteringRam ? 38 : 16)) {
                  activeSiegeOwnerId = fac.id;
                  break;
                }
              }
            }

            if (activeSiegeOwnerId) {
              const siege = resolveSiegePriorityTarget(
                activeSiegeOwnerId,
                ally.pos.x,
                ally.pos.z,
                cachedWalls,
                {
                  preferGate: Boolean(ally.isCommander && ally.hasBatteringRam),
                  preferredWallId: hasAssaultOrder ? tac?.targetWallId : null,
                }
              );
              siegeTargetWall = siege.targetWall;
            }

            if (siegeTargetWall) {
              strikeSiegeWall(siegeTargetWall);
              goalX = siegeGoalX;
              goalZ = siegeGoalZ;
            } else {
              if (hasAssaultOrder && tac?.targetId) {
                const marked = resolveTargetById(tac.targetId);
                chaseBoss = marked.b;
                chaseFactionW = marked.f;
                chaseWild = marked.w;
              }

              if (!chaseBoss && !chaseFactionW && !chaseWild) {
                chaseBoss =
                  bossEntries.find(
                    (b) =>
                      b.state.state !== 'dead' &&
                      (b.state.provoked || hasAssaultOrder) &&
                      Math.hypot(b.state.x - anchorX, b.state.z - anchorZ) < (hasAssaultOrder ? 32 : 48)
                  ) ?? null;
              }

              if (!chaseBoss && !chaseFactionW && !chaseWild) {
                const maxSearchR = hasAssaultOrder ? 34 : 55;
                let bestFwD = Infinity;
                for (const fw of factionWarriors) {
                  if (!isHostileFactionWarrior(fw)) continue;
                  if (Math.hypot(fw.pos.x - anchorX, fw.pos.z - anchorZ) >= maxSearchR) continue;
                  const dAlly = Math.hypot(fw.pos.x - ally.pos.x, fw.pos.z - ally.pos.z);
                  if (dAlly < bestFwD) {
                    bestFwD = dAlly;
                    chaseFactionW = fw;
                  }
                }
              }

              if (!chaseBoss && !chaseFactionW && !chaseWild) {
                const lastWild = !hasAssaultOrder
                  ? wildActors.find(
                      (w) =>
                        w.id === state.lastTargetId &&
                        w.state !== 'ko' &&
                        Math.hypot(w.pos.x - anchorX, w.pos.z - anchorZ) < 62
                    ) ?? null
                  : null;
                if (lastWild) {
                  chaseWild = lastWild;
                } else {
                  const maxWildR = hasAssaultOrder ? 28 : 58;
                  let bestWD = maxWildR;
                  for (const w of wildActors) {
                    if (w.state === 'ko') continue;
                    const dA = Math.hypot(w.pos.x - anchorX, w.pos.z - anchorZ);
                    if (dA < bestWD) {
                      bestWD = dA;
                      chaseWild = w;
                    }
                  }
                }
              }
              const targetPos = chaseBoss
                ? _allyBossPos.set(chaseBoss.state.x, groundHeightAt(chaseBoss.state.x, chaseBoss.state.z), chaseBoss.state.z)
                : chaseFactionW?.pos ?? chaseWild?.pos;
              if (targetPos) {
                goalX = targetPos.x;
                goalZ = targetPos.z;
              } else if (hasAssaultOrder) {
                const assaultOff = computeFormationOffset(state.squadFormation, slotIndex, recruitedList.length, playerYaw);
                goalX = anchorX + assaultOff.dx * 0.8;
                goalZ = anchorZ + assaultOff.dz * 0.8;
              } else {
                goalX = playerPos.x + formOffset.dx;
                goalZ = playerPos.z + formOffset.dz;
              }
            }
          } else if (state.squadCommand === 'gather') {
            if (isAllyCarrySatchelFull(ally.carrying, allyCarryCap)) {
              // Gatherers carry up to 10 items per trip; all other warrior classes carry 5 items!
              goalX = homeCampPos.x;
              goalZ = homeCampPos.z;
              const dHome = Math.hypot(ally.pos.x - homeCampPos.x, ally.pos.z - homeCampPos.z);
              if (dHome < 8.6 && ally.carrying) {
                const load = ally.carrying;
                setAllyCarryVisual(ally, null);
                if (load.wood > 0) state.campResources.wood += load.wood;
                if (load.ore > 0) state.campResources.ore += load.ore;
                if (load.stone > 0) state.campResources.stone += load.stone;
                if (load.fruit > 0) state.inventory.fruits += load.fruit;
                if (load.pearl > 0) state.inventory.pearls += load.pearl;
                if (load.ammoAdd > 0) {
                  const added = addWorldStoneAmmo(state.ammo, load.ammoAdd);
                  state.ammo = added.nextAmmo;
                  state.inventory.stones = state.ammo.stones;
                }
                const summary = formatAllyCarrySummary(load);
                if (summary) {
                  showToast(`${ally.name} принёс в лагерь: ${summary}`);
                }
                state.dnaPoints += 1;
                state.gatheredCount += 1;
                grantAllyXp(ally, 6);
                soundEngine.playAt('pickup', homeCampPos.x, homeCampPos.z, playerPos.x, playerPos.z, 24);
                spawnParticles(
                  new THREE.Vector3(homeCampPos.x, groundHeightAt(homeCampPos.x, homeCampPos.z) + 1.1, homeCampPos.z),
                  8,
                  '#fbbf24',
                  2.6,
                  0.65
                );
                syncHudQuick();
              }
            } else {
              const focus = state.gatherFocus;
              type GatherCandidate =
                | { kind: 'wood' | 'ore' | 'pearl'; dist: number; index: number; node: (typeof worldProps.resourceNodes)[number] }
                | { kind: 'stone'; dist: number; index: number; node: (typeof worldProps.stoneNodes)[number] }
                | { kind: 'fruit'; dist: number; index: number; node: (typeof worldProps.fruitNodes)[number] };
              let bestCand: GatherCandidate | null = null;
              const consider = (cand: GatherCandidate) => {
                if (!bestCand || cand.dist < bestCand.dist) bestCand = cand;
              };

              if (focus === 'all' || focus === 'wood' || focus === 'ore') {
                const maxSearch = focus === 'ore' ? 145 : 105;
                for (let ri = 0; ri < worldProps.resourceNodes.length; ri++) {
                  const r = worldProps.resourceNodes[ri];
                  if (r.collected) continue;
                  if (focus === 'wood' && r.kind !== 'wood') continue;
                  if (focus === 'ore' && r.kind !== 'ore') continue;
                  // Squad gatherers in 'all' mode can also pick shallow/lakeside pearl oysters without drowning in deep ocean
                  if (r.kind === 'pearl' && (focus !== 'all' || r.position.y < WATER_LEVEL - 1.25)) continue;
                  const d = Math.min(r.position.distanceTo(playerPos), r.position.distanceTo(ally.pos));
                  if (d < maxSearch) consider({ kind: r.kind, dist: d, index: ri, node: r });
                }
              }
              if (focus === 'all' || focus === 'stone') {
                for (let si = 0; si < worldProps.stoneNodes.length; si++) {
                  const s = worldProps.stoneNodes[si];
                  if (s.collected) continue;
                  const d = Math.min(s.position.distanceTo(playerPos), s.position.distanceTo(ally.pos));
                  if (d < 105) consider({ kind: 'stone', dist: focus === 'stone' ? d * 0.55 : d * 0.95, index: si, node: s });
                }
              }
              if (focus === 'all' || focus === 'food') {
                for (let ni = 0; ni < worldProps.fruitNodes.length; ni++) {
                  const n = worldProps.fruitNodes[ni];
                  if (!n.hasFruit) continue;
                  const d = Math.min(n.position.distanceTo(playerPos), n.position.distanceTo(ally.pos));
                  if (d < 98) consider({ kind: 'fruit', dist: d, index: ni, node: n });
                }
              }

              if (bestCand) {
                const chosen = bestCand as GatherCandidate;
                goalX = chosen.node.position.x;
                goalZ = chosen.node.position.z;
                if (Math.hypot(ally.pos.x - goalX, ally.pos.z - goalZ) < 3.1) {
                  if (chosen.kind === 'wood' || chosen.kind === 'ore' || chosen.kind === 'pearl') {
                    worldProps.markResourceCollected(chosen.node);
                    activeMqtt?.publishEvent({
                      type: 'gather',
                      fromId: activeMqtt.playerId,
                      kind: 'resource',
                      index: chosen.index,
                    });
                    const amt =
                      chosen.kind === 'pearl'
                        ? 1
                        : Math.max(1, Math.min(4, Math.round(chosen.node.yieldAmount * mult.gatherMult * 0.7)));
                    const nextSatchel = addToAllyCarrySatchel(ally.carrying, chosen.kind, amt);
                    setAllyCarryVisual(ally, nextSatchel);
                    soundEngine.playAt('pickup', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 22);
                  } else if (chosen.kind === 'stone') {
                    worldProps.markStoneCollected(chosen.node);
                    activeMqtt?.publishEvent({
                      type: 'gather',
                      fromId: activeMqtt.playerId,
                      kind: 'stone',
                      index: chosen.index,
                    });
                    const amt = Math.max(1, Math.min(4, Math.round(chosen.node.yieldAmount * mult.gatherMult)));
                    const nextSatchel = addToAllyCarrySatchel(ally.carrying, 'stone', amt, 1);
                    setAllyCarryVisual(ally, nextSatchel);
                    soundEngine.playAt('pickup', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 22);
                  } else if (chosen.kind === 'fruit') {
                    worldProps.markFruitCollected(chosen.node);
                    activeMqtt?.publishEvent({
                      type: 'gather',
                      fromId: activeMqtt.playerId,
                      kind: 'fruit',
                      index: chosen.index,
                    });
                    const nextSatchel = addToAllyCarrySatchel(ally.carrying, 'fruit', 1);
                    setAllyCarryVisual(ally, nextSatchel);
                    soundEngine.playAt('pickup', ally.pos.x, ally.pos.z, playerPos.x, playerPos.z, 22);
                  }
                }
              } else {
                // Periodic focused foraging fallback -> accumulates toward class backpack capacity before heading home!
                ally.gatherTimer -= dt;
                if (ally.gatherTimer <= 0) {
                  ally.gatherTimer = 5.8;
                  const kind =
                    focus === 'food'
                      ? 'fruit'
                      : focus === 'stone'
                        ? 'stone'
                        : focus === 'ore'
                          ? 'ore'
                          : 'wood';
                  const amt = kind === 'fruit' ? Math.max(1, Math.round(mult.gatherMult * 0.8)) : Math.max(1, Math.round(1.6 * mult.gatherMult));
                  const nextSatchel = addToAllyCarrySatchel(ally.carrying, kind, amt);
                  setAllyCarryVisual(ally, nextSatchel);
                }
              }
            }
          }
        } else {
          goalX = homeCampPos.x + ally.homeOffset.x + Math.sin(elapsed * 0.4 + idx) * 1.4;
          goalZ = homeCampPos.z + ally.homeOffset.z + Math.cos(elapsed * 0.35 + idx) * 1.4;
        }

        // Smart 2-stage home-camp West Gate waypoint routing (Fliers soar directly over walls!)
        const homeWallR = getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius;
        const allyGateRoute = isFlier
          ? { x: goalX, z: goalZ, routing: false }
          : computeSettlementGateWaypoint(
              ally.pos.x,
              ally.pos.z,
              goalX,
              goalZ,
              homeCampPos.x,
              homeCampPos.z,
              homeWallR
            );
        goalX = allyGateRoute.x;
        goalZ = allyGateRoute.z;

        const dx = goalX - ally.pos.x;
        const dz = goalZ - ally.pos.z;
        const dist = Math.hypot(dx, dz);
        const combatTargetPos = chaseBoss
          ? _allyBossPos.set(chaseBoss.state.x, groundHeightAt(chaseBoss.state.x, chaseBoss.state.z), chaseBoss.state.z)
          : chaseFactionW?.pos ?? chaseWild?.pos ?? null;

        const flierMode: 'ranged' | 'melee' = allyUsesRanged ? 'ranged' : 'melee';
        const flierAttackRange = allyUsesRanged ? 17.5 : chaseBoss ? 4.8 : 3.2;
        const flierSpec = isFlier ? computeFlierCombatRangeSpec(flierMode, flierAttackRange) : null;
        if (isFlier && !ally.flierWatchdog) {
          ally.flierWatchdog = createFlierWatchdogState(ally.pos.x, ally.pos.z, idx);
        }

        const stopDist = allyGateRoute.routing
          ? 0.45
          : combatTargetPos
            ? isFlier && flierSpec
              ? flierSpec.stopDistance
              : allyUsesRanged
                ? ally.role === 'archer'
                  ? 14.0
                  : 11.5
                : chaseBoss
                  ? 4.2
                  : 2.2
            : 1.3;

        let allySpeed = 0;
        let allyAttackedThisTick = false;
        const spd = ally.recruited ? m.derived.walkSpeed * (activeVehDef ? 1.35 : 0.94) * mult.speedMult : 1.9;

        const executeAllyAttack = () => {
          if (!combatTargetPos || ally.attackCd > 0) return;
          allyAttackedThisTick = true;
          ally.yaw = Math.atan2(combatTargetPos.x - ally.pos.x, combatTargetPos.z - ally.pos.z);
          const paceScale = Math.max(0.75, m.derived.attackSpeedMult);
          if (allyUsesRanged) {
            const lvlMult = computeAllyDamageBonusMult(ally.level, ally.upgradeTier, Boolean(ally.isCommander), ally.role, 'ranged');
            ally.attackCd = ((ally.role === 'archer' || isFlier ? 1.8 : 2.15) * allyCdMult) / paceScale;
            ally.attackAnim = 0.8;
            const origin = new THREE.Vector3(ally.pos.x, ally.pos.y + 1.25, ally.pos.z);
            let aimY = combatTargetPos.y + 1.15;
            if (chaseBoss) {
              const by = getBossWorldBaseY(
                chaseBoss.state.def,
                groundHeightAt(chaseBoss.state.x, chaseBoss.state.z),
                WATER_LEVEL,
                chaseBoss.state.sizeMult || 1
              );
              aimY = computeBossHitVolume(chaseBoss.state, by).centerY;
            } else if (chaseWild) {
              aimY = computeWildHitbox({
                posY: chaseWild.pos.y,
                baseScale: chaseWild.baseScale,
                isFlying: chaseWild.isFlying,
                isAquatic: chaseWild.isAquatic,
              }).centerY;
            } else if (chaseFactionW) {
              aimY = chaseFactionW.pos.y + 1.0 * chaseFactionW.baseScale;
            }
            const aimTarget = { x: combatTargetPos.x, y: aimY, z: combatTargetPos.z };
            const shot = computeNpcProjectileShot({
              origin,
              target: aimTarget,
              eraIndex: state.eraIndex,
              weaponId: eraDef.unlockedRangedWeaponId,
              spreadRad: 0.018,
              randA: Math.random(),
              randB: Math.random(),
            });
            const dmg = Math.max(
              4,
              Math.round(m.derived.rangedBaseDamage * 0.54 * mult.rangedMult * eraDef.squadDamageMult * lvlMult)
            );
            fireProjectile(
              origin,
              new THREE.Vector3(shot.velocity.x, shot.velocity.y, shot.velocity.z),
              dmg,
              'ally',
              state.eraIndex,
              shot.gravity
            );
          } else {
            const lvlMult = computeAllyDamageBonusMult(ally.level, ally.upgradeTier, Boolean(ally.isCommander), ally.role, 'melee');
            ally.attackCd = (1.55 * allyCdMult) / paceScale;
            ally.attackAnim = 1.0;
            const baseMeleeDmg = Math.max(
              4,
              Math.round(m.derived.meleeBaseDamage * 0.54 * mult.meleeMult * eraDef.squadDamageMult * lvlMult)
            );
            // Commander holding Battering Ram deals 2x normal Commander attack damage!
            const dmg = computeCommanderAttackDamage(baseMeleeDmg, Boolean(ally.isCommander && ally.hasBatteringRam));
            _v1.subVectors(combatTargetPos, ally.pos).setY(0).normalize();
            if (chaseBoss) {
              damageBoss(chaseBoss, dmg, 'ally', { sourceAlly: ally });
            } else if (chaseFactionW) {
              damageFactionWarrior(chaseFactionW, dmg, _v1, 4.0, 'ally', { sourceAlly: ally });
            } else if (chaseWild) {
              damageWild(chaseWild, dmg, _v1, 4.0, 'ally', { sourceAlly: ally });
            }
          }
        };

        if (isFlier && combatTargetPos && flierSpec && ally.flierWatchdog) {
          // Dedicated 2D XZ aerial combat: smoothly circle/strafe (ranged) or swoop (melee), attack anytime inside attackRange!
          computeFlierCombatMove2D(_flierMoveOut, {
            posX: ally.pos.x,
            posZ: ally.pos.z,
            targetX: combatTargetPos.x,
            targetZ: combatTargetPos.z,
            spec: flierSpec,
            speed: spd,
            strafeSign: ally.flierWatchdog.strafeSign,
            nudgeActive: ally.flierWatchdog.nudgeTimer > 0,
            mode: flierMode,
          });
          // Gentle separation from other fliers/allies
          let sepX = 0;
          let sepZ = 0;
          for (let j = 0; j < allies.length; j++) {
            if (j === idx) continue;
            const other = allies[j];
            const sx = ally.pos.x - other.pos.x;
            const sz = ally.pos.z - other.pos.z;
            const sd = Math.hypot(sx, sz);
            if (sd > 0.01 && sd < 1.8) {
              const push = ((1.8 - sd) / 1.8) * spd * 0.45;
              sepX += (sx / sd) * push;
              sepZ += (sz / sd) * push;
            }
          }
          ally.vel.x = _flierMoveOut.vx + sepX;
          ally.vel.z = _flierMoveOut.vz + sepZ;
          ally.pos.x += ally.vel.x * dt;
          ally.pos.z += ally.vel.z * dt;
          allySpeed = Math.hypot(ally.vel.x, ally.vel.z);
          ally.walkPhase += Math.max(1.2, allySpeed) * dt * 2.0;
          if (_flierMoveOut.inAttackRange) {
            executeAllyAttack();
          }
          if (!allyAttackedThisTick) {
            ally.yaw = _flierMoveOut.isOrbiting
              ? Math.atan2(combatTargetPos.x - ally.pos.x, combatTargetPos.z - ally.pos.z)
              : Math.atan2(ally.vel.x || dx, ally.vel.z || dz);
          }
          const wd = stepFlierWatchdog(ally.flierWatchdog, {
            posX: ally.pos.x,
            posZ: ally.pos.z,
            hasTarget: true,
            attackedThisTick: allyAttackedThisTick,
            dt,
          });
          if (wd.resetAttackCd) {
            ally.attackCd = 0;
          }
        } else if (dist > stopDist) {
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
            if (sd > 0.01 && sd < 1.35) {
              const push = (1.35 - sd) * 0.85;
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
          if (!isFlier) {
            const aWall = resolveWallsCollision(ally.pos.x, ally.pos.z, 0.72, cachedWalls, canPlayerPassGate);
            if (aWall.collided) {
              const pushX = aWall.x - ally.pos.x;
              const pushZ = aWall.z - ally.pos.z;
              ally.pos.x = aWall.x;
              ally.pos.z = aWall.z;
              const hitW = aWall.hitWallId ? cachedWalls.find((cw) => cw.id === aWall.hitWallId) : null;
              const attackingEnemyWall =
                state.squadCommand === 'attack' && hitW && !hitW.isStructure && hitW.ownerId !== homeSettlementId;
              if (attackingEnemyWall && ally.attackCd <= 0 && hitW) {
                ally.attackCd = 1.65 * allyCdMult;
                ally.attackAnim = 1.0;
                const lvlMultWall = computeAllyDamageBonusMult(ally.level, ally.upgradeTier, Boolean(ally.isCommander), ally.role, 'melee');
                const normalAllyDmg = Math.max(
                  8,
                  Math.round(m.derived.meleeBaseDamage * 0.54 * mult.meleeMult * eraDef.squadDamageMult * lvlMultWall)
                );
                const holdingRam = Boolean(ally.isCommander && ally.hasBatteringRam);
                const siegeBase = computeCommanderAttackDamage(normalAllyDmg, holdingRam);
                const hitSurf = distancePointToWallSurface2D(ally.pos.x, ally.pos.z, hitW);
                damageWallNearPoint(hitSurf.nearestX, hitSurf.nearestZ, 2.8, siegeBase, false, false, undefined, holdingRam);
                const spikeDmg = computeAllyWallSpikeBacklash();
                if (hitW.hasSpikes && !holdingRam && spikeDmg > 0) {
                  damageAlly(ally, spikeDmg);
                }
              } else {
                // Goal-aligned tangential wall/house slide so ally glides smoothly around city structures toward target!
                const pLen = Math.hypot(pushX, pushZ) || 1;
                const baseTangX = -pushZ / pLen;
                const baseTangZ = pushX / pLen;
                const dotGoal = baseTangX * moveDirX + baseTangZ * moveDirZ;
                const side =
                  Math.abs(dotGoal) > 0.14
                    ? dotGoal >= 0
                      ? 1
                      : -1
                    : (ally.slideDir ?? (idx % 2 === 0 ? 1 : -1));
                ally.slideDir = side;
                const tangX = baseTangX * side;
                const tangZ = baseTangZ * side;
                ally.pos.x += tangX * spd * dt * 1.05;
                ally.pos.z += tangZ * spd * dt * 1.05;
                const slideWall = resolveWallsCollision(ally.pos.x, ally.pos.z, 0.72, cachedWalls, canPlayerPassGate);
                ally.pos.x = slideWall.x;
                ally.pos.z = slideWall.z;
              }
            }
          }
          // Strictly keep ground player allies outside intact foreign settlements until a wall or gate is destroyed (fliers soar over walls)!
          const allyPerim = enforceUnbreachedSettlementPerimeter(
            ally.pos.x,
            ally.pos.z,
            0.72,
            isFlier ? Math.max(mult.flightAltitude, 8.0) : 0,
            getSettlementPerimeterZones(),
            cachedWalls,
            canPlayerPassGate,
            prevX,
            prevZ
          );
          if (allyPerim.blocked) {
            ally.pos.x = allyPerim.x;
            ally.pos.z = allyPerim.z;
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
          if (isFlier && ally.flierWatchdog) {
            stepFlierWatchdog(ally.flierWatchdog, {
              posX: ally.pos.x,
              posZ: ally.pos.z,
              hasTarget: false,
              attackedThisTick: false,
              dt,
            });
          }
        } else {
          ally.vel.set(0, 0, 0);
          executeAllyAttack();
          if (isFlier && ally.flierWatchdog) {
            stepFlierWatchdog(ally.flierWatchdog, {
              posX: ally.pos.x,
              posZ: ally.pos.z,
              hasTarget: false,
              attackedThisTick: false,
              dt,
            });
          }
        }

        const allyGround = sampleGroundY(ally.pos.x, ally.pos.z, ally.pos.y);
        const allySwim = !isFlier && allyGround < WATER_LEVEL - 0.3;
        if (isFlier) {
          const swoopingToGather =
            state.squadCommand === 'gather' &&
            !isAllyCarrySatchelFull(ally.carrying, allyCarryCap) &&
            dist < 4.4;
          const swoopingForMelee =
            !allyUsesRanged &&
            Boolean(combatTargetPos) &&
            _flierMoveOut.dist2D < 8.5;
          const hoverOffset = swoopingForMelee
            ? 0.95 + Math.sin(elapsed * 4.0 + idx * 1.35) * 0.14
            : swoopingToGather
              ? 1.15
              : mult.flightAltitude + Math.sin(elapsed * 2.8 + idx * 1.35) * 0.28;
          const targetAirY = Math.max(allyGround, activeWaterLevel) + hoverOffset;
          ally.pos.y = THREE.MathUtils.lerp(ally.pos.y, targetAirY, 1 - Math.exp(-5.5 * dt));
        } else {
          ally.pos.y = allySwim ? WATER_LEVEL - 0.3 : allyGround;
        }
        ally.rig.root.position.copy(ally.pos);
        ally.rig.root.rotation.y = ally.yaw;
        if (ally.ramMesh) {
          // Visible forward battering ram thrust animation on gate impacts!
          const thrust = ally.attackAnim > 0 ? Math.sin(ally.attackAnim * Math.PI) * 0.55 : Math.sin(ally.walkPhase) * 0.06;
          ally.ramMesh.position.z = 0.48 + thrust;
        }
        const allyViewDist = Math.hypot(ally.pos.x - playerPos.x, ally.pos.z - playerPos.z);
        ally.rig.root.visible = allyViewDist <= drawCaps.entityCullDist + 16;
        const animateAlly =
          ally.rig.root.visible &&
          (!activeGfx.simplifiedAnimations ||
            allyViewDist < drawCaps.animThrottleDist ||
            ((gfxFrameTick + idx) % 3) === 0);
        if (animateAlly) {
          ally.rig.update({
            moveSpeed: allySpeed,
            walkPhase: ally.walkPhase,
            isSwimming: allySwim,
            isGrounded: !isFlier && !allySwim,
            isGliding: false,
            isFlying: isFlier,
            isHovering: isFlier && allySpeed < 0.45,
            attackProgress: ally.attackAnim > 0 ? 1 - ally.attackAnim : 0,
            hitFlash: ally.hitFlash,
            squashY: 1,
            time: elapsed + idx * 0.9,
            equippedRangedWeapon: allyUsesRanged ? eraDef.unlockedRangedWeaponId : undefined,
            isAimingRanged: allyUsesRanged && Boolean(combatTargetPos),
          });
        }
      }

      // 4B. AUTONOMOUS CITY GUARD («Страж города» — defends our settlement from Era 0★+)
      if (cityGuardActor) {
        const cg = cityGuardActor;
        cg.attackCd = Math.max(0, cg.attackCd - dt);
        cg.attackAnim = Math.max(0, cg.attackAnim - dt * 2.5);
        cg.hitFlash = Math.max(0, cg.hitFlash - dt * 4.0);
        if (!cg.alive) {
          cg.respawnTimer -= dt;
          if (cg.respawnTimer <= 0) {
            cg.alive = true;
            cg.hp = cg.maxHp;
            cg.pos.set(homeCampPos.x - 4.2, groundHeightAt(homeCampPos.x - 4.2, homeCampPos.z + 2.4), homeCampPos.z + 2.4);
            cg.rig.root.visible = true;
          }
        } else {
          // Look for raiders or hostile wildlife threatening our town!
          const threatFw =
            factionWarriors.find(
              (fw) =>
                fw.alive &&
                !fw.isVassalHelper &&
                ((fw.isRaider && fw.raidTargetId === 'player') ||
                  state.factions.find((f) => f.id === fw.factionId)?.relation === 'hostile') &&
                Math.hypot(fw.pos.x - homeCampPos.x, fw.pos.z - homeCampPos.z) < 28
            ) ?? null;
          const threatWild = !threatFw
            ? wildActors.find(
                (w) =>
                  w.state !== 'ko' &&
                  w.archetype !== 'grazer' &&
                  w.archetype !== 'forest_flyer' &&
                  Math.hypot(w.pos.x - homeCampPos.x, w.pos.z - homeCampPos.z) < 22
              ) ?? null
            : null;
          const guardHomeWallR = getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius;
          const patrolX = homeCampPos.x - Math.max(3.5, guardHomeWallR - 3.2) + Math.cos(elapsed * 0.45) * 1.8;
          const patrolZ = homeCampPos.z + Math.sin(elapsed * 0.45) * 2.6;
          const rawTx = threatFw ? threatFw.pos.x : threatWild ? threatWild.pos.x : patrolX;
          const rawTz = threatFw ? threatFw.pos.z : threatWild ? threatWild.pos.z : patrolZ;
          const cgRoute = computeSettlementGateWaypoint(
            cg.pos.x,
            cg.pos.z,
            rawTx,
            rawTz,
            homeCampPos.x,
            homeCampPos.z,
            guardHomeWallR
          );
          const gdx = cgRoute.x - cg.pos.x;
          const gdz = cgRoute.z - cg.pos.z;
          const gDist = Math.hypot(gdx, gdz);
          const realTargetDist = Math.hypot(rawTx - cg.pos.x, rawTz - cg.pos.z);
          let gSpd = 0;
          if (cgRoute.routing ? gDist > 0.45 : realTargetDist > (threatFw || threatWild ? 2.3 : 0.8)) {
            const spd = threatFw || threatWild ? 6.2 : 2.2;
            const stepDirX = gdx / Math.max(0.01, gDist);
            const stepDirZ = gdz / Math.max(0.01, gDist);
            cg.pos.x += stepDirX * spd * dt;
            cg.pos.z += stepDirZ * spd * dt;
            const cgWall = resolveWallsCollision(cg.pos.x, cg.pos.z, 0.72, cachedWalls, canPlayerPassGate);
            if (cgWall.collided) {
              const px = cgWall.x - cg.pos.x;
              const pz = cgWall.z - cg.pos.z;
              cg.pos.x = cgWall.x;
              cg.pos.z = cgWall.z;
              const pLen = Math.hypot(px, pz) || 1;
              const tx = -pz / pLen;
              const tz = px / pLen;
              const side = tx * stepDirX + tz * stepDirZ >= 0 ? 1 : -1;
              cg.pos.x += tx * side * spd * dt * 0.95;
              cg.pos.z += tz * side * spd * dt * 0.95;
              const cgSlide = resolveWallsCollision(cg.pos.x, cg.pos.z, 0.72, cachedWalls, canPlayerPassGate);
              cg.pos.x = cgSlide.x;
              cg.pos.z = cgSlide.z;
            }
            cg.yaw = Math.atan2(gdx, gdz);
            cg.walkPhase += spd * dt * 2.0;
            gSpd = spd;
          } else if ((threatFw || threatWild) && cg.attackCd <= 0) {
            cg.attackCd = 1.45;
            cg.attackAnim = 1.0;
            cg.yaw = Math.atan2(rawTx - cg.pos.x, rawTz - cg.pos.z);
            const gDmg = 10 + state.eraIndex * 4 + (cg.level - 1) * 3;
            _v1.set(rawTx - cg.pos.x, 0, rawTz - cg.pos.z).normalize();
            if (threatFw) {
              damageFactionWarrior(threatFw, gDmg, _v1, 3.8, 'ally', { sourceGuard: true });
            } else if (threatWild) {
              damageWild(threatWild, gDmg, _v1, 3.8, 'ally');
            }
            if (cityGuardLevel < MAX_ALLY_LEVEL) {
              cg.xp += Math.max(1, Math.round(14 * (metricsRef.current.derived.squadXpMult ?? 1)));
              if (cg.xp >= cg.nextXp) {
                cg.xp -= cg.nextXp;
                cityGuardLevel = Math.min(MAX_ALLY_LEVEL, cityGuardLevel + 1);
                cg.level = cityGuardLevel;
                cg.nextXp = computeAllyNextXp(cityGuardLevel);
                cg.maxHp = computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult);
                cg.hp = cg.maxHp;
                cg.rig.root.scale.setScalar(1.02 + Math.min(0.28, (cityGuardLevel - 1) * 0.015));
                spawnParticles(cg.pos, 16, '#38bdf8', 4.5, 1.1);
                showToast(`Страж города повысил уровень: Ур.${cityGuardLevel}/${MAX_ALLY_LEVEL} (HP ${cg.maxHp})!`, 3.4);
              }
            }
          }
          cg.pos.y = groundHeightAt(cg.pos.x, cg.pos.z);
          cg.rig.root.position.copy(cg.pos);
          cg.rig.root.rotation.y = cg.yaw;
          cg.rig.update({
            moveSpeed: gSpd,
            walkPhase: cg.walkPhase,
            isSwimming: false,
            isGrounded: true,
            isGliding: false,
            attackProgress: cg.attackAnim > 0 ? 1 - cg.attackAnim : 0,
            hitFlash: cg.hitFlash,
            squashY: 1,
            time: elapsed + 0.4,
          });
        }
      }

      // 5. LIVING AI FACTIONS (Host-authoritative in MQTT co-op so all players share identical raids, eras & bots!)
      const isMqttNonHost = Boolean(activeMqtt && !activeMqtt.isHost());
      if (!isMqttNonHost) {
        const factionTick = tickFactionsAI(state.factions, dt, state.eraIndex, {
          playerControlledFactionId: homeSettlementId,
          playerControlledFactionIds: getAllHumanClaimedSettlementIds(),
          worldElapsedSec: state.worldEscalationSec,
        });
        state.factions = factionTick.updated;
        for (const ev of factionTick.events) {
          const fac = state.factions.find((f) => f.id === ev.factionId);
          if (!fac) continue;
          if (ev.type === 'garrison_grew') {
            const curCount = factionWarriors.filter((w) => w.factionId === fac.id && !w.isRaider && !w.isVassalHelper).length;
            if (curCount < fac.garrisonSize) {
              const nextRole: SquadClass = curCount % 3 === 0 ? 'guardian' : curCount % 3 === 1 ? 'archer' : 'infantry';
              queueBotWarriorTraining(fac.id, nextRole, { isRaider: false });
            }
          } else if (ev.type === 'era_upgraded') {
            // Never rebuild a settlement whose Main Hall is currently destroyed awaiting conquest choice!
            if (!isFactionMainHallDestroyed(fac.id) && conquestRef.current?.id !== fac.id) {
              rebuildFactionSettlement(fac);
              showToast(
                fac.eraSubStage === 1
                  ? `Племя «${fac.name}» укрепило стены (Эп.${fac.eraIndex}★)!`
                  : `Племя «${fac.name}» перешло в Эпоху ${fac.eraIndex}!`,
                3.4
              );
            }
          } else if (ev.type === 'tribute_delivered') {
            const rew = ev.tributeReward ?? { dna: 20, wood: 4, stone: 4, ore: 3 };
            state.dnaPoints += rew.dna;
            state.campResources.wood += rew.wood;
            state.campResources.stone += rew.stone;
            state.campResources.ore += rew.ore;
            soundEngine.play('dna');
            showToast(`Дань от «${fac.name}»: +${rew.dna} ДНК и ресурсы!`, 3.6);
          } else if (ev.type === 'vassal_patrol') {
            const existingHelpers = factionWarriors.filter((w) => w.factionId === fac.id && w.isVassalHelper && w.alive).length;
            if (existingHelpers < 2) {
              queueBotWarriorTraining(fac.id, 'guardian', { isVassalHelper: true });
              queueBotWarriorTraining(fac.id, 'archer', { isVassalHelper: true });
              showToast(`Вассал «${fac.name}» готовит отряд помощи (45–60с)!`, 3.8);
            }
          } else if (ev.type === 'treaty_expired') {
            if (ev.expiredKind === 'vassal') {
              recallVassalLevy(fac.id, 'срок вассалитета (8 мин) истёк');
              for (let wi = factionWarriors.length - 1; wi >= 0; wi--) {
                if (factionWarriors[wi].factionId === fac.id && factionWarriors[wi].isVassalHelper) {
                  scene.remove(factionWarriors[wi].rig.root);
                  factionWarriors[wi].rig.dispose();
                  factionWarriors.splice(wi, 1);
                }
              }
              rebuildFactionSettlement(fac);
              showToast(`Вассалитет «${fac.name}» (8 мин) завершён — королевство снова независимо!`, 4.4);
            } else {
              showToast(`Срок дани «${fac.name}» (8 мин) истёк — королевство снова независимо!`, 4.4);
            }
          } else if (ev.type === 'raid_launched') {
            const targetId = ev.targetId ?? 'player';
            const existingTargetRaiders = factionWarriors.filter(
              (w) => w.isRaider && w.alive && w.raidTargetId === targetId
            ).length;
            const maxActiveRaiders =
              targetId === 'player'
                ? state.eraIndex >= 6
                  ? 6
                  : state.eraIndex >= 4
                    ? 5
                    : 4
                : 4;
            if (existingTargetRaiders < maxActiveRaiders) {
              const count = Math.min(maxActiveRaiders - existingTargetRaiders, ev.raidersCount ?? 3);
              const raidSeq = raidSeqCounter++;
              const tactic =
                targetId === 'player' && state.eraIndex >= 4 && raidSeq % 2 === 0
                  ? RAID_TACTICS_CATALOG.siege_breach
                  : selectRaidTactic(fac.id, fac.eraIndex, raidSeq);
              if (targetId === 'player') {
                activeRaidFactionName = fac.name;
                activeRaidTactic = tactic.kind;
              }
              for (let ri = 0; ri < count; ri++) {
                const rRole: SquadClass = getRaiderRoleForTactic(tactic, ri);
                queueBotWarriorTraining(fac.id, rRole, {
                  isRaider: true,
                  raidTargetId: targetId,
                  raidTactic: tactic.kind,
                  isRaidCaptain: tactic.hasCaptain && ri === 0,
                  flankSign: ri % 2 === 0 ? 1 : -1,
                });
              }
              if (targetId === 'player') {
                soundEngine.play('horn');
                showToast(
                  `Тревога! ${tactic.label} племени «${fac.name}» (${count} бойц.) — ${tactic.shortHint}!`,
                  5.4
                );
              } else {
                const targetFac = state.factions.find((tf) => tf.id === targetId);
                showToast(`Война племён: «${fac.name}» готовит поход на «${targetFac?.name ?? 'соседей'}»!`, 4.2);
              }
            }
          }
        }
      }

      // UPDATE 4 NEIGHBORING FACTION WARRIORS + BOT-VS-BOT RAIDERS + VASSAL HELPERS
      let rearDanger = false;
      const playerForwardX = Math.sin(playerYaw);
      const playerForwardZ = Math.cos(playerYaw);
      const cullRange = vision.effectiveRangeMeters + 45;
      // Unified co-op visibility floor so lower vision on one player never hides bots visible to teammates!
      const coopVisibleRange = activeMqtt ? Math.max(cullRange, 165) : cullRange;
      const minDistToAnyPlayer = (x: number, z: number): number => {
        let best = Math.hypot(x - playerPos.x, z - playerPos.z);
        if (state.respawn.active) {
          const dCam = Math.hypot(x - state.respawn.freeCam.x, z - state.respawn.freeCam.z);
          if (dCam < best) best = dCam;
        }
        if (activeMqtt) {
          for (const rp of remotePlayers.values()) {
            if (rp.inEditor) continue;
            const dPeer = Math.hypot(x - rp.curPos.x, z - rp.curPos.z);
            if (dPeer < best) best = dPeer;
          }
        }
        return best;
      };

      // Build reusable resource candidates list once per frame only if any enemy gatherer needs a new node
      let gatherCandidatesCache: GatherNodeCandidate[] | null = null;
      const getGatherCandidates = (): GatherNodeCandidate[] => {
        if (gatherCandidatesCache) return gatherCandidatesCache;
        const list: GatherNodeCandidate[] = [];
        for (let i = 0; i < worldProps.resourceNodes.length; i++) {
          const r = worldProps.resourceNodes[i];
          if (!r.collected && r.kind !== 'pearl') {
            list.push({ index: i, kind: r.kind, x: r.position.x, z: r.position.z, available: true });
          }
        }
        for (let i = 0; i < worldProps.stoneNodes.length; i++) {
          const s = worldProps.stoneNodes[i];
          if (!s.collected) list.push({ index: i, kind: 'stone', x: s.position.x, z: s.position.z, available: true });
        }
        for (let i = 0; i < worldProps.fruitNodes.length; i++) {
          const fn = worldProps.fruitNodes[i];
          if (fn.hasFruit) list.push({ index: i, kind: 'fruit', x: fn.position.x, z: fn.position.z, available: true });
        }
        gatherCandidatesCache = list;
        return list;
      };

      const playerCityWallR = getSettlementRingSpec(state.eraIndex, state.eraSubStage).wallRadius;
      const playerAliveNow = !state.respawn.active && state.needs.hp > 0;
      const liveEnemyDefenders: EnemyDefenderCandidate[] = [];
      if (playerAliveNow) {
        liveEnemyDefenders.push({
          id: 'player',
          kind: 'player',
          x: playerPos.x,
          z: playerPos.z,
          alive: true,
        });
      }
      for (const a of allies) {
        if (a.recruited && a.reviveTimer <= 0) {
          liveEnemyDefenders.push({
            id: a.id,
            kind: 'ally',
            x: a.pos.x,
            z: a.pos.z,
            alive: true,
          });
        }
      }
      if (cityGuardActor && cityGuardActor.alive) {
        liveEnemyDefenders.push({
          id: '__city_guard__',
          kind: 'ally',
          x: cityGuardActor.pos.x,
          z: cityGuardActor.pos.z,
          alive: true,
        });
      }

      for (const fw of factionWarriors) {
        const fac = state.factions.find((f) => f.id === fw.factionId);
        if (!fac || ((fac.relation === 'captured' || fac.relation === 'destroyed') && !fw.isVassalHelper)) {
          // Always hide dead/leftover units of captured or destroyed factions so zero ghost silhouettes linger!
          fw.rig.root.visible = false;
          continue;
        }

        if (!fw.alive) {
          // Strictly enforce hidden mesh for ALL dead warriors across Solo, Host & Client (eliminates ghost corpses!)
          fw.rig.root.visible = false;
          if (isMqttNonHost) {
            continue;
          }
          fw.respawnTimer -= dt;
          if (fw.respawnTimer <= 0 && !fw.isRaider && !fw.isVassalHelper) {
            fw.alive = true;
            fw.hp = fw.maxHp;
            fw.bleedTimer = 0;
            fw.provokedTimer = 0;
            fw.provokedTargetKind = null;
            fw.provokedAllyId = null;
            fw.pos.copy(fw.homePos);
            fw.flightAlt = fw.hasWings ? fw.targetFlightAlt : 0;
            fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z) + fw.flightAlt;
            fw.gatherPhase = 'idle';
            fw.carryingLootKind = null;
            fw.unstuck.stuckTimer = 0;
            fw.unstuck.unstuckTimer = 0;
            fw.unstuck.consecutiveStucks = 0;
            fw.unstuck.lastCheckX = fw.pos.x;
            fw.unstuck.lastCheckZ = fw.pos.z;
            fw.rig.root.position.copy(fw.pos);
            fw.rig.root.visible = true;
            if (fw.isCommander && fw.pos.distanceTo(playerPos) < 60) {
              spawnParticles(fw.pos, 16, fac.primaryColor, 4.5, 1.0);
              showToast(`${fw.name} вернулся в строй племени «${fac.name}»!`, 3.2);
            }
          }
          continue;
        }

        const distPlayer = Math.hypot(fw.pos.x - playerPos.x, fw.pos.z - playerPos.z);
        const distView = state.respawn.active
          ? Math.hypot(fw.pos.x - state.respawn.freeCam.x, fw.pos.z - state.respawn.freeCam.z)
          : distPlayer;
        if (distPlayer < 36) fac.discovered = true;

        // Non-host MQTT clients smoothly follow Host's authoritative warrior positions & never diverge!
        if (isMqttNonHost) {
          fw.hitFlash = Math.max(0, fw.hitFlash - dt * 4);
          fw.attackAnim = Math.max(0, fw.attackAnim - dt * 2.2);
          let syncSpeed = 0;
          if (fw.syncTargetPos) {
            const prevX = fw.pos.x;
            const prevZ = fw.pos.z;
            fw.pos.lerp(fw.syncTargetPos, 1 - Math.exp(-7.5 * dt));
            const moved = Math.hypot(fw.pos.x - prevX, fw.pos.z - prevZ);
            syncSpeed = moved / Math.max(0.016, dt);
            fw.walkPhase += moved * 1.9;
          }
          if (typeof fw.syncTargetYaw === 'number') {
            fw.yaw = lerpAngle(fw.yaw, fw.syncTargetYaw, 1 - Math.exp(-9 * dt));
          }
          const clientHover = fw.hasWings ? fw.targetFlightAlt + Math.sin(elapsed * 3.1 + fw.walkPhase) * 0.3 : 0;
          fw.flightAlt = clientHover;
          fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z) + clientHover;
          fw.rig.root.position.copy(fw.pos);
          fw.rig.root.rotation.y = fw.yaw;
          fw.rig.root.visible = fw.alive && distView <= coopVisibleRange + 25;
          if (fw.rig.root.visible) {
            fw.rig.update({
              moveSpeed: syncSpeed,
              walkPhase: fw.walkPhase,
              isSwimming: false,
              isGrounded: !fw.hasWings,
              isFlying: fw.hasWings,
              isGliding: false,
              attackProgress: fw.attackAnim > 0 ? 1 - fw.attackAnim : 0,
              hitFlash: fw.hitFlash,
              squashY: 1,
              time: elapsed,
              equippedRangedWeapon: fw.rangedWeaponId,
              isAimingRanged: fw.role === 'archer' && syncSpeed < 0.25 && distPlayer < 26,
            });
          }
          continue;
        }

        // Host/Solo: keep warriors active near ANY co-op player so distant teammates see living bots too!
        const distAnyPlayer = minDistToAnyPlayer(fw.pos.x, fw.pos.z);
        if (!fw.isRaider && !fw.isVassalHelper && distAnyPlayer > coopVisibleRange) {
          fw.rig.root.visible = false;
          continue;
        }

        fw.attackCd = Math.max(0, fw.attackCd - dt);
        fw.attackAnim = Math.max(0, fw.attackAnim - dt * 2.2);
        fw.hitFlash = Math.max(0, fw.hitFlash - dt * 4);
        if (fw.provokedTimer > 0) {
          fw.provokedTimer = Math.max(0, fw.provokedTimer - dt);
          if (fw.provokedTimer === 0) {
            fw.provokedTargetKind = null;
            fw.provokedAllyId = null;
          }
        }

        if (fw.bleedTimer > 0) {
          fw.bleedTimer -= dt;
          fw.bleedTickCd -= dt;
          if (fw.bleedTickCd <= 0) {
            fw.bleedTickCd = 1.0;
            damageFactionWarrior(fw, 4, new THREE.Vector3(0, 0, 0), 0, 'ally');
            if (!fw.alive) {
              fw.rig.root.visible = false;
              continue;
            }
          }
        }

        // Calm early-game AI pace that scales smoothly with faction Era!
        const eraPace = 0.78 + fac.eraIndex * 0.075;
        let speed = 0;
        let desiredGoalX = fw.homePos.x;
        let desiredGoalZ = fw.homePos.z;
        let swoopDownForCombat = false;
        let engagingLiveDefender = false;

        const ownCampX = fw.isVassalHelper ? homeCampPos.x : fac.posX;
        const ownCampZ = fw.isVassalHelper ? homeCampPos.z : fac.posZ;
        const ownWallR = fw.isVassalHelper
          ? playerCityWallR
          : getSettlementRingSpec(fac.eraIndex, fac.eraSubStage).wallRadius;

        // Smart dual-city router: handles exiting/entering OWN city gate AND breaching/entering TARGET city (while winged fliers fly over walls!)
        const routeWarriorStep = (
          tx: number,
          tz: number,
          targetSettlement?: { campX: number; campZ: number; wallR: number; ownerId: string }
        ): { x: number; z: number } => {
          desiredGoalX = tx;
          desiredGoalZ = tz;
          if (fw.hasWings) {
            return { x: tx, z: tz };
          }
          const ownStep = computeSettlementGateWaypoint(fw.pos.x, fw.pos.z, tx, tz, ownCampX, ownCampZ, ownWallR);
          if (ownStep.routing) return ownStep;
          if (targetSettlement) {
            const tgtStep = resolveTargetSettlementBreachWaypoint(
              fw.pos.x,
              fw.pos.z,
              tx,
              tz,
              targetSettlement.campX,
              targetSettlement.campZ,
              targetSettlement.wallR,
              cachedWalls,
              targetSettlement.ownerId,
              false
            );
            if (tgtStep.routing) return tgtStep;
          }
          return { x: tx, z: tz };
        };

        const advanceWarriorTowards = (stepX: number, stepZ: number, moveSpd: number) => {
          const dx = stepX - fw.pos.x;
          const dz = stepZ - fw.pos.z;
          const distStep = Math.hypot(dx, dz);
          if (distStep <= 0.01) return;
          let dirX = dx / distStep;
          let dirZ = dz / distStep;

          // Ground anti-stuck detector prevents warriors from ever wedging inside their own city or the player's city!
          if (!fw.hasWings) {
            const unstuckRes = stepNpcUnstuck(fw.unstuck, {
              posX: fw.pos.x,
              posZ: fw.pos.z,
              goalX: desiredGoalX,
              goalZ: desiredGoalZ,
              intendedSpeed: moveSpd,
              dt,
              ownCampX,
              ownCampZ,
              ownWallRadius: ownWallR,
              seedFlip: Math.floor(fw.walkPhase),
            });
            if (unstuckRes.teleportToOwnGateExit) {
              fw.pos.x = unstuckRes.teleportX;
              fw.pos.z = unstuckRes.teleportZ;
            } else if (unstuckRes.overrideDirX !== null && unstuckRes.overrideDirZ !== null) {
              dirX = unstuckRes.overrideDirX;
              dirZ = unstuckRes.overrideDirZ;
            }
          }

          speed = moveSpd;
          fw.yaw = Math.atan2(dirX, dirZ);
          fw.pos.x += dirX * moveSpd * dt;
          fw.pos.z += dirZ * moveSpd * dt;
          fw.walkPhase += moveSpd * dt * 1.9;
        };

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
          const routed = routeWarriorStep(targetPt.x, targetPt.z);
          const distTarget = Math.hypot(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
          const stop = enemyThreat ? (fw.role === 'archer' ? 12 : 2.3) : 6.0;
          if (enemyThreat && distTarget < 6.5) swoopDownForCombat = true;
          if (distTarget > stop) {
            advanceWarriorTowards(routed.x, routed.z, 3.0 * fw.speedMult * eraPace);
          } else if (enemyThreat && fw.attackCd <= 0) {
            fw.yaw = Math.atan2(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
            fw.attackCd = fw.role === 'archer' ? 2.2 : 1.65;
            fw.attackAnim = 1.0;
            _v1.subVectors(enemyThreat.pos, fw.pos).setY(0).normalize();
            damageFactionWarrior(enemyThreat, 9 + fac.eraIndex * 3, _v1, 3.5, 'ally');
          }
        } else if (fw.isRaider && fw.raidTargetId && fw.raidTargetId !== 'player') {
          // 2) Bot-vs-Bot Raider attacking another AI tribe!
          const targetFac = state.factions.find((f) => f.id === fw.raidTargetId);
          const targetWallR = targetFac
            ? getSettlementRingSpec(targetFac.eraIndex, targetFac.eraSubStage).wallRadius
            : 14;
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
          const routed = routeWarriorStep(
            tx,
            tz,
            targetFac ? { campX: targetFac.posX, campZ: targetFac.posZ, wallR: targetWallR, ownerId: targetFac.id } : undefined
          );
          const distTarget = Math.hypot(tx - fw.pos.x, tz - fw.pos.z);
          const stop = fw.role === 'archer' ? 12.5 : 2.3;
          if (enemyBot && distTarget < 6.5) swoopDownForCombat = true;
          if (distTarget > stop) {
            advanceWarriorTowards(routed.x, routed.z, 2.85 * fw.speedMult * eraPace);
          } else if (enemyBot && fw.attackCd <= 0) {
            fw.yaw = Math.atan2(tx - fw.pos.x, tz - fw.pos.z);
            fw.attackCd = fw.role === 'archer' ? 2.4 : 1.85;
            fw.attackAnim = 1.0;
            enemyBot.hp -= 8 + fac.eraIndex * 2;
            enemyBot.hitFlash = 1.0;
            if (enemyBot.hp <= 0) {
              enemyBot.hp = 0;
              enemyBot.alive = false;
              enemyBot.respawnTimer = getUnitTrainingDurationSeconds(enemyBot.role);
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

          const isDefendingHomeCity = (fac.cityDefenseTimer ?? 0) > 0 && !fw.isVassalHelper;
          const isHostileToPlayer =
            fac.relation === 'hostile' || (fw.isRaider && fw.raidTargetId === 'player');
          const playerAliveForFaction = !state.respawn.active && state.needs.hp > 0;
          const hasNearbyDefender = liveEnemyDefenders.some(
            (d) => Math.hypot(d.x - fw.pos.x, d.z - fw.pos.z) < (fw.isRaider ? 28 : 26)
          );
          const isProvoked = fw.provokedTimer > 0;

          if (invadingBot) {
            fw.gatherPhase = 'idle';
            const routed = routeWarriorStep(invadingBot.pos.x, invadingBot.pos.z);
            const distT = Math.hypot(invadingBot.pos.x - fw.pos.x, invadingBot.pos.z - fw.pos.z);
            const stop = fw.role === 'archer' ? 12.5 : 2.3;
            if (distT < 6.5) swoopDownForCombat = true;
            if (distT > stop) {
              advanceWarriorTowards(routed.x, routed.z, 2.85 * fw.speedMult * eraPace);
            } else if (fw.attackCd <= 0) {
              fw.yaw = Math.atan2(invadingBot.pos.x - fw.pos.x, invadingBot.pos.z - fw.pos.z);
              fw.attackCd = fw.role === 'archer' ? 2.4 : 1.8;
              fw.attackAnim = 1.0;
              invadingBot.hp -= 9 + fac.eraIndex * 2;
              invadingBot.hitFlash = 1.0;
              if (invadingBot.hp <= 0) {
                invadingBot.hp = 0;
                invadingBot.alive = false;
                invadingBot.respawnTimer = 9999;
                invadingBot.rig.root.visible = false;
              }
            }
          } else if (
            isProvoked ||
            isDefendingHomeCity ||
            (isHostileToPlayer && (fw.isRaider || hasNearbyDefender))
          ) {
            // Interrupt resource gathering immediately if under attack or hostile combat!
            fw.gatherPhase = 'idle';
            if (playerAliveForFaction && vision.hasRearDangerSense && distPlayer < 15) {
              const toEnemyX = (fw.pos.x - playerPos.x) / Math.max(0.1, distPlayer);
              const toEnemyZ = (fw.pos.z - playerPos.z) / Math.max(0.1, distPlayer);
              if (toEnemyX * playerForwardX + toEnemyZ * playerForwardZ < -0.2) rearDanger = true;
            }

            // Strict Priority AI:
            // 1) Immediate retaliation & engagement of Player / Squad / City Guard FIRST
            // 2) City Gate SECOND while sealed
            // 3) Main Hall THIRD once Gate/wall is breached!
            const raidTacticDef = fw.isRaider && fw.raidTactic ? RAID_TACTICS_CATALOG[fw.raidTactic] : null;
            const raidSpeedMult = raidTacticDef ? raidTacticDef.speedMult : 1.0;
            const targetCitySpec =
              fw.isRaider && fw.raidTargetId === 'player'
                ? { campX: homeCampPos.x, campZ: homeCampPos.z, wallR: playerCityWallR, ownerId: homeSettlementId }
                : undefined;

            // Track ground raider stall (< 0.3m over 1.0s) against a closed perimeter so raiders ALWAYS switch to smashing Gate/Wall!
            if (!fw.hasWings && fw.isRaider && fw.raidTargetId === 'player') {
              if (fw.perimeterCheckX === undefined || fw.perimeterCheckZ === undefined) {
                fw.perimeterCheckX = fw.pos.x;
                fw.perimeterCheckZ = fw.pos.z;
                fw.perimeterStuckSec = 0;
              } else {
                const movedSinceCheck = Math.hypot(fw.pos.x - fw.perimeterCheckX, fw.pos.z - fw.perimeterCheckZ);
                if (movedSinceCheck >= 0.3) {
                  fw.perimeterCheckX = fw.pos.x;
                  fw.perimeterCheckZ = fw.pos.z;
                  fw.perimeterStuckSec = 0;
                } else {
                  fw.perimeterStuckSec = Math.min(4.0, (fw.perimeterStuckSec ?? 0) + dt);
                }
              }
            }

            const decision = resolveEnemyCombatPriority({
              posX: fw.pos.x,
              posZ: fw.pos.z,
              provokedTimer: fw.provokedTimer,
              provokedTargetKind: fw.provokedTargetKind,
              provokedAllyId: fw.provokedAllyId,
              defenders: liveEnemyDefenders,
              engageRadius: isDefendingHomeCity ? 40 : fw.isRaider ? 28 : 26,
              provokedMaxRange: 72,
              siegeTargetOwnerId: fw.isRaider && fw.raidTargetId === 'player' ? homeSettlementId : null,
              walls: cachedWalls,
              canFly: fw.hasWings,
              isRanged: fw.role === 'archer',
              respectIntactWallBlocking: !fw.hasWings && fw.role !== 'archer',
              stuckAgainstPerimeter: !fw.hasWings && (fw.perimeterStuckSec ?? 0) >= 1.0,
            });

            if (decision.kind === 'player' || decision.kind === 'ally') {
              engagingLiveDefender = true;
              const targetAlly =
                decision.kind === 'ally' && decision.targetId !== '__city_guard__'
                  ? allies.find((a) => a.id === decision.targetId && a.recruited && a.reviveTimer <= 0) ?? null
                  : null;
              const targetIsGuard =
                decision.kind === 'ally' &&
                decision.targetId === '__city_guard__' &&
                Boolean(cityGuardActor && cityGuardActor.alive);
              const targetPt =
                targetAlly
                  ? targetAlly.pos
                  : targetIsGuard && cityGuardActor
                    ? cityGuardActor.pos
                    : playerPos;

              let fwAttackedThisTick = false;
              const executeFwDefenderAttack = () => {
                if (fw.attackCd > 0) return;
                fwAttackedThisTick = true;
                fw.yaw = Math.atan2(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
                fw.attackCd = (fw.role === 'archer' ? 2.55 : 1.9) / Math.max(0.85, eraPace);
                fw.attackAnim = 1.0;
                const hitDmg = Math.max(6, Math.round((11 + fac.eraIndex * 3) * fw.baseScale));
                if (fw.role === 'archer') {
                  const origin = new THREE.Vector3(fw.pos.x, fw.pos.y + 1.2 * fw.baseScale, fw.pos.z);
                  const shot = computeNpcProjectileShot({
                    origin,
                    target: { x: targetPt.x, y: targetPt.y + 1.0, z: targetPt.z },
                    eraIndex: fac.eraIndex,
                    weaponId: fw.rangedWeaponId,
                    spreadRad: 0.045,
                    randA: Math.random(),
                    randB: Math.random(),
                  });
                  fireProjectile(
                    origin,
                    new THREE.Vector3(shot.velocity.x, shot.velocity.y, shot.velocity.z),
                    11 + fac.eraIndex * 3,
                    'enemy',
                    fac.eraIndex,
                    shot.gravity
                  );
                } else if (targetAlly) {
                  damageAlly(targetAlly, hitDmg);
                } else if (targetIsGuard && cityGuardActor) {
                  cityGuardActor.hp = Math.max(0, cityGuardActor.hp - hitDmg);
                  cityGuardActor.hitFlash = 1.0;
                  spawnFloatingDamage(cityGuardActor.pos, `-${hitDmg}`, '#fb923c');
                  spawnParticles(cityGuardActor.pos, 8, '#f97316', 3.6, 0.8);
                  if (cityGuardActor.hp <= 0) {
                    cityGuardActor.alive = false;
                    cityGuardActor.respawnTimer = 45;
                    cityGuardActor.rig.root.visible = false;
                    showToast('Страж города пал! Восстановится через 45с.', 3.4);
                  }
                } else if (playerAliveForFaction) {
                  applyPlayerOrVehicleDamage(hitDmg, { trauma: 0.28, attackKind: 'melee' });
                }
              };

              if (fw.hasWings) {
                // Winged enemy warrior: 2D XZ range spec (stopDist <= attackRange * 0.85), smooth orbit/swoop, and 1.5s anti-freeze watchdog!
                if (!fw.flierWatchdog) {
                  fw.flierWatchdog = createFlierWatchdogState(fw.pos.x, fw.pos.z, fw.id.length);
                }
                const fwMode: 'ranged' | 'melee' = fw.role === 'archer' ? 'ranged' : 'melee';
                const fwAttackRange = fwMode === 'ranged' ? 16.5 : 2.9 * Math.max(1, fw.baseScale * 0.85);
                const fwSpec = computeFlierCombatRangeSpec(fwMode, fwAttackRange);
                const flySpd = 3.05 * fw.speedMult * raidSpeedMult * eraPace;
                computeFlierCombatMove2D(_flierMoveOut, {
                  posX: fw.pos.x,
                  posZ: fw.pos.z,
                  targetX: targetPt.x,
                  targetZ: targetPt.z,
                  spec: fwSpec,
                  speed: flySpd,
                  strafeSign: fw.flierWatchdog.strafeSign,
                  nudgeActive: fw.flierWatchdog.nudgeTimer > 0,
                  mode: fwMode,
                });
                fw.pos.x += _flierMoveOut.vx * dt;
                fw.pos.z += _flierMoveOut.vz * dt;
                speed = Math.hypot(_flierMoveOut.vx, _flierMoveOut.vz);
                fw.walkPhase += Math.max(1.2, speed) * dt * 1.9;
                if (fwMode === 'melee' && _flierMoveOut.dist2D < 7.5) {
                  swoopDownForCombat = true;
                }
                if (_flierMoveOut.inAttackRange) {
                  executeFwDefenderAttack();
                }
                if (!fwAttackedThisTick) {
                  fw.yaw = _flierMoveOut.isOrbiting
                    ? Math.atan2(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z)
                    : Math.atan2(_flierMoveOut.vx || (targetPt.x - fw.pos.x), _flierMoveOut.vz || (targetPt.z - fw.pos.z));
                }
                const wd = stepFlierWatchdog(fw.flierWatchdog, {
                  posX: fw.pos.x,
                  posZ: fw.pos.z,
                  hasTarget: true,
                  attackedThisTick: fwAttackedThisTick,
                  dt,
                });
                if (wd.resetAttackCd) {
                  fw.attackCd = 0;
                }
              } else {
                let approachX = targetPt.x;
                let approachZ = targetPt.z;
                const rawDistTarget = Math.hypot(targetPt.x - fw.pos.x, targetPt.z - fw.pos.z);
                if (raidTacticDef?.kind === 'flank_ambush' && rawDistTarget > 15 && fw.flankSign && !isProvoked) {
                  const invD = 1 / Math.max(0.1, rawDistTarget);
                  const perpX = -(targetPt.z - fw.pos.z) * invD;
                  const perpZ = (targetPt.x - fw.pos.x) * invD;
                  approachX += perpX * fw.flankSign * 9.5;
                  approachZ += perpZ * fw.flankSign * 9.5;
                }
                const routed = routeWarriorStep(approachX, approachZ, targetCitySpec);
                const stop = fw.role === 'archer' ? 13.5 : 2.35 * Math.max(1, fw.baseScale * 0.85);
                if (rawDistTarget > stop) {
                  advanceWarriorTowards(routed.x, routed.z, 2.8 * fw.speedMult * raidSpeedMult * eraPace);
                } else {
                  executeFwDefenderAttack();
                }
              }
            } else if (
              (decision.kind === 'gate' || decision.kind === 'breach_wall' || decision.kind === 'main_hall') &&
              decision.wall
            ) {
              // Priority 2 (City Gate / nearest Wall surface!) & Priority 3 (March through breach into Main Hall!)
              const siegeWall = decision.wall;
              const wallSurf = distancePointToWallSurface2D(fw.pos.x, fw.pos.z, siegeWall);
              const distWall = wallSurf.dist;
              const hitReach = fw.role === 'archer' ? 12.5 : 2.35 * Math.max(1, fw.baseScale * 0.85);
              const routed = routeWarriorStep(
                wallSurf.nearestX,
                wallSurf.nearestZ,
                decision.kind === 'main_hall' ? targetCitySpec : undefined
              );
              if (distWall < hitReach + 3.0) swoopDownForCombat = true;
              if (distWall > hitReach) {
                advanceWarriorTowards(routed.x, routed.z, 2.8 * fw.speedMult * raidSpeedMult * eraPace);
              } else if (fw.attackCd <= 0) {
                fw.yaw = Math.atan2(wallSurf.nearestX - fw.pos.x, wallSurf.nearestZ - fw.pos.z);
                fw.attackCd = (fw.role === 'archer' ? 2.4 : 1.95) / Math.max(0.85, eraPace);
                fw.attackAnim = 1.0;
                fw.perimeterStuckSec = 0;
                const wallMult = raidTacticDef ? raidTacticDef.wallDamageMult : 1.0;
                const siegeDmg = Math.round((11 + fac.eraIndex * 2.5) * wallMult * Math.max(0.9, fw.baseScale));
                if (fw.role === 'archer') {
                  const origin = new THREE.Vector3(fw.pos.x, fw.pos.y + 1.2 * fw.baseScale, fw.pos.z);
                  const shot = computeNpcProjectileShot({
                    origin,
                    target: {
                      x: wallSurf.nearestX,
                      y: groundHeightAt(wallSurf.nearestX, wallSurf.nearestZ) + 1.8,
                      z: wallSurf.nearestZ,
                    },
                    eraIndex: fac.eraIndex,
                    weaponId: fw.rangedWeaponId,
                    spreadRad: 0.04,
                    randA: Math.random(),
                    randB: Math.random(),
                  });
                  fireProjectile(
                    origin,
                    new THREE.Vector3(shot.velocity.x, shot.velocity.y, shot.velocity.z),
                    Math.max(8, Math.round(siegeDmg * 0.7)),
                    'enemy',
                    fac.eraIndex,
                    shot.gravity
                  );
                }
                damageWallNearPoint(
                  wallSurf.nearestX,
                  wallSurf.nearestZ,
                  2.6,
                  siegeDmg,
                  true,
                  false,
                  fw.factionId
                );
                if (siegeWall.hasSpikes && !siegeWall.isMainHall && fw.role !== 'archer') {
                  const spikeDmg = 8 + (siegeWall.eraIndex ?? 0) * 3;
                  fw.hp = Math.max(0, fw.hp - spikeDmg);
                  fw.hitFlash = 0.25;
                  spawnParticles(fw.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 6, '#e2e8f0', 3.4, 0.7);
                  if (fw.hp <= 0) {
                    fw.hp = 0;
                    fw.alive = false;
                    fw.rig.root.visible = false;
                    fw.respawnTimer = fw.isRaider ? 9999 : getUnitTrainingDurationSeconds(fw.role);
                    spawnParticles(fw.pos, 18, '#f43f5e', 5.2, 1.2);
                    if (fw.isRaider) {
                      const leftRaiders = factionWarriors.filter((w) => w.isRaider && w.alive).length;
                      if (leftRaiders === 0) {
                        activeRaidFactionName = null;
                        activeRaidTactic = null;
                        for (const f of state.factions) f.isRaiding = false;
                        state.dnaPoints += 45;
                        grantPlayerXp(40);
                        soundEngine.play('horn');
                        showToast('Набег отбит! Поселение в безопасности (+45 ДНК)', 4.0);
                      }
                    }
                    continue;
                  }
                }
              }
            } else {
              // No active live defender or remaining wall target: rally back to home camp or march into player camp center
              const fallbackPt = isDefendingHomeCity ? fw.homePos : homeCampPos;
              const routed = routeWarriorStep(fallbackPt.x, fallbackPt.z, targetCitySpec);
              if (Math.hypot(fallbackPt.x - fw.pos.x, fallbackPt.z - fw.pos.z) > 2.8) {
                advanceWarriorTowards(routed.x, routed.z, 2.55 * fw.speedMult * raidSpeedMult * eraPace);
              }
            }
          } else if (fw.isGatherer) {
            // 4) Enemy Faction Resource Gathering Patrol outside their city walls (ambushable by the player!)
            const phase = fw.gatherPhase ?? 'idle';
            if (phase === 'idle') {
              fw.gatherCooldown = Math.max(0, (fw.gatherCooldown ?? 0) - dt);
              if (fw.gatherCooldown <= 0) {
                const chosen = pickFactionGatherTarget(
                  fac.posX,
                  fac.posZ,
                  ownWallR,
                  getGatherCandidates(),
                  Math.floor(elapsed * 7 + fw.walkPhase * 13 + worldSpeciesSeed)
                );
                if (chosen) {
                  fw.gatherTargetKind = chosen.kind;
                  fw.gatherTargetIdx = chosen.index;
                  fw.gatherTargetPos = new THREE.Vector3(chosen.x, groundHeightAt(chosen.x, chosen.z), chosen.z);
                  fw.gatherPhase = 'to_node';
                  fw.gatherTimer = 0;
                } else {
                  fw.gatherCooldown = 8;
                }
              }
              // Gentle courtyard patrol while waiting between gathering runs
              if (fw.gatherPhase === 'idle') {
                const patX = fw.homePos.x + Math.sin(elapsed * 0.35 + fw.walkPhase) * 2.4;
                const patZ = fw.homePos.z + Math.cos(elapsed * 0.3 + fw.walkPhase) * 2.4;
                const routed = routeWarriorStep(patX, patZ);
                if (Math.hypot(routed.x - fw.pos.x, routed.z - fw.pos.z) > 0.4) {
                  advanceWarriorTowards(routed.x, routed.z, 1.35 * fw.speedMult);
                }
              }
            } else if (phase === 'to_node' && fw.gatherTargetPos) {
              // Check node is still available
              const stillAvail =
                (fw.gatherTargetKind === 'wood' || fw.gatherTargetKind === 'ore')
                  ? Boolean(worldProps.resourceNodes[fw.gatherTargetIdx ?? -1] && !worldProps.resourceNodes[fw.gatherTargetIdx ?? -1].collected)
                  : fw.gatherTargetKind === 'stone'
                    ? Boolean(worldProps.stoneNodes[fw.gatherTargetIdx ?? -1] && !worldProps.stoneNodes[fw.gatherTargetIdx ?? -1].collected)
                    : Boolean(worldProps.fruitNodes[fw.gatherTargetIdx ?? -1]?.hasFruit);
              if (!stillAvail) {
                fw.gatherPhase = 'idle';
                fw.gatherCooldown = 5;
              } else {
                const routed = routeWarriorStep(fw.gatherTargetPos.x, fw.gatherTargetPos.z);
                const dNode = Math.hypot(fw.gatherTargetPos.x - fw.pos.x, fw.gatherTargetPos.z - fw.pos.z);
                if (dNode < 4.5) swoopDownForCombat = true;
                if (dNode > 2.4) {
                  advanceWarriorTowards(routed.x, routed.z, 2.25 * fw.speedMult * eraPace);
                } else {
                  fw.gatherPhase = 'harvesting';
                  fw.gatherTimer = 3.6;
                  fw.yaw = Math.atan2(fw.gatherTargetPos.x - fw.pos.x, fw.gatherTargetPos.z - fw.pos.z);
                }
              }
            } else if (phase === 'harvesting' && fw.gatherTargetPos) {
              swoopDownForCombat = true;
              fw.gatherTimer = (fw.gatherTimer ?? 0) - dt;
              fw.yaw = Math.atan2(fw.gatherTargetPos.x - fw.pos.x, fw.gatherTargetPos.z - fw.pos.z);
              if (fw.attackCd <= 0) {
                fw.attackCd = 1.05;
                fw.attackAnim = 0.85;
                if (distPlayer < 65) {
                  const pCol =
                    fw.gatherTargetKind === 'wood'
                      ? '#a16207'
                      : fw.gatherTargetKind === 'ore'
                        ? '#f59e0b'
                        : fw.gatherTargetKind === 'fruit'
                          ? '#84cc16'
                          : '#94a3b8';
                  spawnParticles(fw.gatherTargetPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 5, pCol, 2.8, 0.65);
                }
              }
              if ((fw.gatherTimer ?? 0) <= 0) {
                // Collect the real world resource node and carry it back home!
                if ((fw.gatherTargetKind === 'wood' || fw.gatherTargetKind === 'ore') && fw.gatherTargetIdx !== undefined) {
                  const rn = worldProps.resourceNodes[fw.gatherTargetIdx];
                  if (rn && !rn.collected) worldProps.markResourceCollected(rn);
                } else if (fw.gatherTargetKind === 'stone' && fw.gatherTargetIdx !== undefined) {
                  const sn = worldProps.stoneNodes[fw.gatherTargetIdx];
                  if (sn && !sn.collected) worldProps.markStoneCollected(sn);
                } else if (fw.gatherTargetKind === 'fruit' && fw.gatherTargetIdx !== undefined) {
                  const fn = worldProps.fruitNodes[fw.gatherTargetIdx];
                  if (fn && fn.hasFruit) worldProps.markFruitCollected(fn);
                }
                fw.carryingLootKind = fw.gatherTargetKind ?? 'wood';
                fw.gatherPhase = 'returning';
              }
            } else if (phase === 'returning') {
              const routed = routeWarriorStep(fw.homePos.x, fw.homePos.z);
              const dHome = Math.hypot(fw.homePos.x - fw.pos.x, fw.homePos.z - fw.pos.z);
              if (dHome > 3.6) {
                advanceWarriorTowards(routed.x, routed.z, 2.05 * fw.speedMult * eraPace);
                if (fw.carryingLootKind && distPlayer < 55 && Math.random() < dt * 2.2) {
                  spawnParticles(fw.pos.clone().add(new THREE.Vector3(0, 1.3 * fw.baseScale, 0)), 1, '#fde047', 1.2, 0.5);
                }
              } else {
                // Delivered resources back into their city!
                fw.carryingLootKind = null;
                fw.gatherPhase = 'idle';
                fw.gatherCooldown = 14 + Math.random() * 10;
              }
            }
          } else {
            const patX = fw.homePos.x + Math.sin(elapsed * 0.35 + fw.walkPhase) * 2.6;
            const patZ = fw.homePos.z + Math.cos(elapsed * 0.3 + fw.walkPhase) * 2.6;
            const routed = routeWarriorStep(patX, patZ);
            if (Math.hypot(routed.x - fw.pos.x, routed.z - fw.pos.z) > 0.35) {
              advanceWarriorTowards(routed.x, routed.z, 1.35 * fw.speedMult);
            }
          }
        }

        fw.pos.addScaledVector(fw.vel, dt);
        fw.vel.multiplyScalar(Math.exp(-8 * dt));

        // Update winged enemy flight altitude (hover over terrain & swoop down for melee/harvesting!)
        if (fw.hasWings) {
          const desiredAlt = swoopDownForCombat
            ? 0.75 + Math.sin(elapsed * 4.2 + fw.walkPhase) * 0.16
            : fw.targetFlightAlt + Math.sin(elapsed * 2.9 + fw.walkPhase) * 0.35;
          fw.flightAlt += (desiredAlt - fw.flightAlt) * (1 - Math.exp(-4.5 * dt));
        } else {
          fw.flightAlt = 0;
        }

        // Ground enemies resolve solid walls; high-flying winged enemies pass smoothly over walls!
        const fwWall = fw.hasWings && fw.flightAlt > 1.85
          ? { x: fw.pos.x, z: fw.pos.z, collided: false, hitWallId: null }
          : resolveWallsCollision(
              fw.pos.x,
              fw.pos.z,
              0.8 * fw.baseScale,
              cachedWalls,
              (ownerId) =>
                ownerId === fw.factionId ||
                (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player')),
              fw.flightAlt
            );
        if (fwWall.collided) {
          const pushX = fwWall.x - fw.pos.x;
          const pushZ = fwWall.z - fw.pos.z;
          fw.pos.x = fwWall.x;
          fw.pos.z = fwWall.z;
          // Raiders siege their target settlement's walls/gates immediately on contact (even if chasing a defender behind the wall!)
          const hitW = fwWall.hitWallId ? cachedWalls.find((cw) => cw.id === fwWall.hitWallId) : null;
          const targetOwner = fw.raidTargetId === 'player' ? homeSettlementId : fw.raidTargetId;
          if (
            fw.isRaider &&
            hitW &&
            !hitW.isStructure &&
            hitW.ownerId === targetOwner
          ) {
            if (!fw.hasWings) {
              fw.perimeterStuckSec = Math.max(fw.perimeterStuckSec ?? 0, 1.05);
            }
          }
          if (
            fw.isRaider &&
            fw.attackCd <= 0 &&
            hitW &&
            !hitW.isStructure &&
            hitW.ownerId === targetOwner &&
            (!engagingLiveDefender || !fw.hasWings)
          ) {
            fw.attackCd = 2.1;
            fw.attackAnim = 1.0;
            const hitSurf = distancePointToWallSurface2D(fw.pos.x, fw.pos.z, hitW);
            fw.yaw = Math.atan2(hitSurf.nearestX - fw.pos.x, hitSurf.nearestZ - fw.pos.z);
            const wallMult = fw.raidTactic ? RAID_TACTICS_CATALOG[fw.raidTactic].wallDamageMult : 1.0;
            damageWallNearPoint(hitSurf.nearestX, hitSurf.nearestZ, 2.6, Math.round(10 * wallMult), true, false, fw.factionId);
            // Spiked fortified walls deal thorny recoil damage back to melee raiders!
            if (hitW.hasSpikes) {
              const spikeDmg = 8 + (hitW.eraIndex ?? 0) * 3;
              fw.hp = Math.max(0, fw.hp - spikeDmg);
              fw.hitFlash = 0.25;
              spawnParticles(fw.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 6, '#e2e8f0', 3.4, 0.7);
              if (fw.hp <= 0) {
                fw.hp = 0;
                fw.alive = false;
                fw.rig.root.visible = false;
                fw.respawnTimer = fw.isRaider ? 9999 : getUnitTrainingDurationSeconds(fw.role);
                spawnParticles(fw.pos, 18, '#f43f5e', 5.2, 1.2);
                if (fw.isRaider) {
                  const leftRaiders = factionWarriors.filter((w) => w.isRaider && w.alive).length;
                  if (leftRaiders === 0) {
                    activeRaidFactionName = null;
                    activeRaidTactic = null;
                    for (const f of state.factions) f.isRaiding = false;
                    state.dnaPoints += 45;
                    grantPlayerXp(40);
                    soundEngine.play('horn');
                    showToast('Набег отбит! Поселение в безопасности (+45 ДНК)', 4.0);
                  }
                }
                // CRITICAL: immediately stop updating so the dead raider is NEVER re-shown as a ghost at the wall!
                continue;
              }
            }
          } else if (speed > 0.1) {
            // Goal-aligned tangential wall/house slide so garrison & patrol warriors never wedge in structures
            const pLen = Math.hypot(pushX, pushZ) || 1;
            const baseTangX = -pushZ / pLen;
            const baseTangZ = pushX / pLen;
            const fwdX = Math.sin(fw.yaw);
            const fwdZ = Math.cos(fw.yaw);
            const side = baseTangX * fwdX + baseTangZ * fwdZ >= 0 ? 1 : -1;
            fw.pos.x += baseTangX * side * speed * dt * 0.98;
            fw.pos.z += baseTangZ * side * speed * dt * 0.98;
            const slideFw = resolveWallsCollision(
              fw.pos.x,
              fw.pos.z,
              0.74 * fw.baseScale,
              cachedWalls,
              (ownerId) =>
                ownerId === fw.factionId ||
                (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player')),
              fw.flightAlt
            );
            fw.pos.x = slideFw.x;
            fw.pos.z = slideFw.z;
          }
        }
        fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z) + fw.flightAlt;
        fw.rig.root.position.copy(fw.pos);
        fw.rig.root.rotation.y = fw.yaw;
        fw.rig.root.visible = fw.alive && distView <= Math.max(drawCaps.entityCullDist + 12, activeMqtt ? coopVisibleRange + 25 : 0);
        const animateFw =
          fw.rig.root.visible &&
          (!activeGfx.simplifiedAnimations ||
            distPlayer < drawCaps.animThrottleDist ||
            ((gfxFrameTick + Math.floor(fw.walkPhase)) % 3) === 0);
        if (animateFw) {
          fw.rig.update({
            moveSpeed: speed,
            walkPhase: fw.walkPhase,
            isSwimming: false,
            isGrounded: fw.flightAlt < 0.35,
            isFlying: fw.hasWings && fw.flightAlt >= 0.35,
            isGliding: false,
            attackProgress: fw.attackAnim > 0 ? 1 - fw.attackAnim : 0,
            hitFlash: fw.hitFlash,
            squashY: 1,
            time: elapsed,
            equippedRangedWeapon: fw.rangedWeaponId,
            isAimingRanged: fw.role === 'archer' && speed < 0.2 && distPlayer < 26,
          });
        }
      }

      // Immediately dispose & splice dead non-respawning raiders so zero dead meshes can ever linger in the scene!
      for (let ri = factionWarriors.length - 1; ri >= 0; ri--) {
        const fw = factionWarriors[ri];
        if (!fw.alive && fw.isRaider) {
          fw.rig.root.visible = false;
          scene.remove(fw.rig.root);
          fw.rig.dispose();
          factionWarriors.splice(ri, 1);
        }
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
        if (!fw.alive || fw.flightAlt > 1.8) continue;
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
                  (Boolean(fw.isVassalHelper) && (ownerId === homeSettlementId || ownerId === 'player')),
                fw.flightAlt
              );
              fw.pos.x = clamped.x;
              fw.pos.z = clamped.z;
              fw.pos.y = groundHeightAt(fw.pos.x, fw.pos.z) + fw.flightAlt;
              fw.rig.root.position.copy(fw.pos);
            }
          }
        }
      }

      // 5B. UPDATE 3 COLOSSAL SLOW WORLD BOSSES (Host-Authoritative in Co-op so Spawns, Respawns & Attacks Match!)
      for (const b of bossEntries) {
        if (isMqttNonHost) {
          if (b.state.state !== 'dead') {
            const lerpB = 1 - Math.exp(-8.5 * dt);
            if (typeof b.syncTargetX === 'number' && typeof b.syncTargetZ === 'number') {
              b.state.x = THREE.MathUtils.lerp(b.state.x, b.syncTargetX, lerpB);
              b.state.z = THREE.MathUtils.lerp(b.state.z, b.syncTargetZ, lerpB);
            }
            if (typeof b.syncTargetYaw === 'number') {
              b.state.yaw = lerpAngle(b.state.yaw, b.syncTargetYaw, lerpB);
            }
            if (b.state.stateTimer > 0) {
              b.state.stateTimer = Math.max(0, b.state.stateTimer - dt);
            }
            if (b.state.state === 'charging' && !b.state.chargeHitDone) {
              const distP = Math.hypot(playerPos.x - b.state.x, playerPos.z - b.state.z);
              if (distP <= b.state.def.chargeWidth * 0.58 + 0.6) {
                b.state.chargeHitDone = true;
                applyPlayerOrVehicleDamage(Math.round(b.state.def.chargeDamage * (b.state.damageMult ?? 1)), {
                  prefix: 'ТАРАН ',
                  trauma: 0.6,
                  color: '#ef4444',
                  attackKind: 'boss',
                });
                playerVel.x += b.state.chargeDirX * 9.5;
                playerVel.z += b.state.chargeDirZ * 9.5;
              }
            }
          }
          b.rig.update(b.state, elapsed, dt);
          continue;
        }

        const prevBossState = b.state.state;
        const bossTarget = findNearestAlivePlayerPos(b.state.x, b.state.z);
        const res = stepBossAI(
          b.state,
          dt,
          bossTarget ? bossTarget.x : playerPos.x,
          bossTarget ? bossTarget.z : playerPos.z,
          gameStateRef.current === 'playing' && Boolean(bossTarget)
        );
        if (
          activeMqtt &&
          (prevBossState !== b.state.state ||
            res.telegraphStarted ||
            res.staggeredStarted ||
            res.boulderImpact ||
            res.shockwaveImpact ||
            res.barrageImpact ||
            res.phaseChanged)
        ) {
          scheduleImmediateMqttSnapshot();
        }

        if (res.phaseChanged === 2) {
          soundEngine.playAt('horn', b.state.x, b.state.z, playerPos.x, playerPos.z, 62);
          spawnParticles(
            new THREE.Vector3(b.state.x, groundHeightAt(b.state.x, b.state.z) + 2.2, b.state.z),
            42,
            b.state.def.isAquatic ? '#22d3ee' : '#f97316',
            9.5,
            1.8
          );
          if (Math.hypot(playerPos.x - b.state.x, playerPos.z - b.state.z) < 48) {
            state.trauma = Math.min(1, state.trauma + 0.52);
          }
          showToast(`⚡ «${b.state.def.name}» впадает в Ярость (Фаза II)! Атаки ускорены!`, 3.4);
        }

        if (res.telegraphStarted === 'boulder') {
          soundEngine.playAt('horn', b.state.x, b.state.z, playerPos.x, playerPos.z, 44);
          showToast(`${b.state.def.name}: валун! Выбегите из красного круга!`, 2.2);
        } else if (res.telegraphStarted === 'charge') {
          soundEngine.playAt('horn', b.state.x, b.state.z, playerPos.x, playerPos.z, 44);
          showToast(`${b.state.def.name}: таран! Шагните в сторону из полосы!`, 2.2);
        } else if (res.telegraphStarted === 'shockwave') {
          soundEngine.playAt('horn', b.state.x, b.state.z, playerPos.x, playerPos.z, 48);
          showToast(`${b.state.def.name}: ударная волна! Прыгните [Пробел] или выйдите из круга!`, 2.5);
        } else if (res.telegraphStarted === 'barrage') {
          soundEngine.playAt('horn', b.state.x, b.state.z, playerPos.x, playerPos.z, 48);
          showToast(`${b.state.def.name}: тройной залп! Выбегите из красных зон!`, 2.5);
        } else if (res.staggeredStarted) {
          showToast(`${b.state.def.name} оглушён! Наносите повышенный урон!`, 2.4);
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
          soundEngine.playAt('hit', imp.x, imp.z, playerPos.x, playerPos.z, 44);
          const distP = Math.hypot(playerPos.x - imp.x, playerPos.z - imp.z);
          if (distP < 38) {
            state.trauma = Math.min(1, state.trauma + 0.48 * Math.max(0.15, 1 - distP / 38));
          }
          if (distP <= imp.radius) {
            applyPlayerOrVehicleDamage(imp.damage, {
              prefix: 'ВАЛУН ',
              trauma: 0.48,
              color: '#ef4444',
              attackKind: 'boss',
            });
          } else if (distP <= imp.radius + 10) {
            showToast('✓ Уклонение от валуна!', 1.8);
          }
        }

        if (res.shockwaveImpact) {
          const imp = res.shockwaveImpact;
          const baseY = b.state.def.isAquatic
            ? Math.max(groundHeightAt(imp.x, imp.z), WATER_LEVEL) + 0.4
            : groundHeightAt(imp.x, imp.z) + 0.45;
          for (let ri = 0; ri < 8; ri++) {
            const ang = (ri / 8) * Math.PI * 2;
            const px = imp.x + Math.cos(ang) * imp.radius * 0.62;
            const pz = imp.z + Math.sin(ang) * imp.radius * 0.62;
            spawnParticles(
              new THREE.Vector3(px, baseY, pz),
              5,
              b.state.def.isAquatic ? '#38bdf8' : '#a855f7',
              6.2,
              1.1
            );
          }
          soundEngine.playAt('hit', imp.x, imp.z, playerPos.x, playerPos.z, 52);
          const distP = Math.hypot(playerPos.x - imp.x, playerPos.z - imp.z);
          if (distP < 42) {
            state.trauma = Math.min(1, state.trauma + 0.56 * Math.max(0.18, 1 - distP / 42));
          }
          if (distP <= imp.radius) {
            const altAboveGround = playerPos.y - groundHeightAt(playerPos.x, playerPos.z);
            if (!isJumpDodgingShockwave(altAboveGround)) {
              applyPlayerOrVehicleDamage(imp.damage, {
                prefix: 'ВОЛНА ',
                trauma: 0.52,
                color: '#c084fc',
                attackKind: 'boss',
              });
              const nx = (playerPos.x - imp.x) / Math.max(0.2, distP);
              const nz = (playerPos.z - imp.z) / Math.max(0.2, distP);
              playerVel.x += nx * 8.5;
              playerVel.z += nz * 8.5;
            } else {
              showToast('✓ Прыжок через ударную волну!', 1.8);
            }
          }
        }

        if (res.barrageImpact) {
          const imp = res.barrageImpact;
          let hitPlayer = false;
          let nearAny = false;
          for (const pt of imp.points) {
            const py = b.state.def.isAquatic
              ? Math.max(groundHeightAt(pt.x, pt.z), WATER_LEVEL) + 0.45
              : groundHeightAt(pt.x, pt.z) + 0.5;
            spawnParticles(new THREE.Vector3(pt.x, py, pt.z), 18, b.state.def.isAquatic ? '#38bdf8' : '#fb923c', 6.4, 1.35);
            const dPt = Math.hypot(playerPos.x - pt.x, playerPos.z - pt.z);
            if (dPt <= pt.radius) hitPlayer = true;
            else if (dPt <= pt.radius + 7) nearAny = true;
          }
          soundEngine.playAt('hit', b.state.x, b.state.z, playerPos.x, playerPos.z, 50);
          if (Math.hypot(playerPos.x - b.state.x, playerPos.z - b.state.z) < 46) {
            state.trauma = Math.min(1, state.trauma + 0.45);
          }
          if (hitPlayer) {
            applyPlayerOrVehicleDamage(imp.damage, {
              prefix: 'ЗАЛП ',
              trauma: 0.5,
              color: '#f97316',
              attackKind: 'boss',
            });
          } else if (nearAny) {
            showToast('✓ Уклонение от тройного залпа!', 1.8);
          }
        }

        if (res.chargeHitCheck && !b.state.chargeHitDone) {
          const distP = Math.hypot(playerPos.x - res.chargeHitCheck.x, playerPos.z - res.chargeHitCheck.z);
          if (distP <= res.chargeHitCheck.radius + 0.6) {
            b.state.chargeHitDone = true;
            applyPlayerOrVehicleDamage(res.chargeHitCheck.damage, {
              prefix: 'ТАРАН ',
              trauma: 0.6,
              color: '#ef4444',
              attackKind: 'boss',
            });
            playerVel.x += b.state.chargeDirX * 9.5;
            playerVel.z += b.state.chargeDirZ * 9.5;
          }
        }

        if (res.meleeStrike) {
          const distP = Math.hypot(playerPos.x - res.meleeStrike.x, playerPos.z - res.meleeStrike.z);
          if (distP <= res.meleeStrike.range) {
            applyPlayerOrVehicleDamage(res.meleeStrike.damage, { trauma: 0.4, attackKind: 'boss' });
          }
        }

        b.rig.update(b.state, elapsed, dt);
      }

      // 5.5 DYNAMIC RANDOM WORLD EVENTS (Sky Beacon + Capture / Alpha Hunt + Rare Trophy & DNA)
      if (!isMqttNonHost && gameStateRef.current === 'playing') {
        if (!activeWorldEvent) {
          if (state.worldEscalationSec >= WORLD_EVENT_INITIAL_GRACE_SECONDS) {
            worldEventTimer = Math.max(0, worldEventTimer - dt);
          }
          if (
            shouldAutoSpawnWorldEvent({
              worldElapsedSec: state.worldEscalationSec,
              hasActiveEvent: false,
              cooldownTimer: worldEventTimer,
            })
          ) {
            spawnWorldEvent();
          }
        } else {
          const playerAliveForEv = !state.respawn.active && state.needs.hp > 0;
          if (activeWorldEvent.kind === 'alpha_hunt') {
            const alpha = wildActors.find((w) => w.worldEventId === activeWorldEvent?.id && w.isAlphaEventBoss && w.state !== 'ko');
            if (alpha) {
              activeWorldEvent.x = alpha.pos.x;
              activeWorldEvent.z = alpha.pos.z;
            }
          } else if (activeWorldEvent.kind === 'golden_caravan') {
            const preDist = playerAliveForEv
              ? Math.hypot(activeWorldEvent.x - playerPos.x, activeWorldEvent.z - playerPos.z)
              : 9999;
            stepCaravanMovement(activeWorldEvent, dt, preDist <= activeWorldEvent.interactRadius);
            // Keep living caravan escort guards marching cleanly alongside the moving convoy!
            let escortIdx = 0;
            for (const g of wildActors) {
              if (g.worldEventId === activeWorldEvent.id && g.state !== 'ko') {
                const ang = activeWorldEvent.yaw + (escortIdx - 1) * 1.85 + Math.PI * 0.5;
                const tx = activeWorldEvent.x + Math.cos(ang) * 5.6;
                const tz = activeWorldEvent.z + Math.sin(ang) * 5.6;
                g.homePos.set(tx, Math.max(0.3, groundHeightAt(tx, tz)), tz);
                // If guard fell far behind while wandering, smoothly nudge it toward the convoy
                if (g.state !== 'chase') {
                  const gdx = tx - g.pos.x;
                  const gdz = tz - g.pos.z;
                  const gd = Math.hypot(gdx, gdz);
                  if (gd > 2.2) {
                    const catchSpd = Math.min(gd, 5.2 * dt);
                    g.pos.x += (gdx / gd) * catchSpd;
                    g.pos.z += (gdz / gd) * catchSpd;
                    g.pos.y = Math.max(0.3, groundHeightAt(g.pos.x, g.pos.z));
                    g.yaw = Math.atan2(gdx, gdz);
                  }
                }
                escortIdx++;
              }
            }
          }
          const guardiansAlive = wildActors.filter(
            (w) => w.worldEventId === activeWorldEvent?.id && w.state !== 'ko'
          ).length;
          const alphaAlive = wildActors.some(
            (w) => w.worldEventId === activeWorldEvent?.id && w.isAlphaEventBoss && w.state !== 'ko'
          );
          const alphaDefeated = activeWorldEvent.kind === 'alpha_hunt' && !alphaAlive;
          const playerDistToEv = playerAliveForEv
            ? Math.hypot(activeWorldEvent.x - playerPos.x, activeWorldEvent.z - playerPos.z)
            : 9999;
          const evTick = tickWorldEvent(activeWorldEvent, dt, playerDistToEv, guardiansAlive, alphaDefeated);
          activeWorldEventRig?.update(activeWorldEvent, elapsed, dt);

          if (evTick.completedNow) {
            const doneEv = activeWorldEvent;
            state.dnaPoints += doneEv.dnaReward;
            grantPlayerXp(doneEv.xpReward);
            state.campResources.wood += doneEv.resourceReward.wood;
            state.campResources.stone += doneEv.resourceReward.stone;
            state.campResources.ore += doneEv.resourceReward.ore;
            if (doneEv.kind === 'ancient_obelisk') {
              state.needs.hp = m.derived.maxHp;
              state.needs.stamina = m.derived.maxStamina;
            }
            spawnParticles(
              new THREE.Vector3(doneEv.x, groundHeightAt(doneEv.x, doneEv.z) + 1.6, doneEv.z),
              40,
              '#fde047',
              7.5,
              1.6
            );
            soundEngine.play('dna');
            soundEngine.play('horn');
            showToast(
              `🏆 Событие «${doneEv.title}» завершено! +${doneEv.dnaReward} ДНК · Трофей: ${doneEv.trophyLabel}`,
              5.6
            );
            disposeActiveWorldEvent();
            worldEventTimer = WORLD_EVENT_SPAWN_INTERVAL_SEC;
            syncHudQuick();
          } else if (evTick.expiredNow) {
            const expTitle = activeWorldEvent.title;
            disposeActiveWorldEvent();
            worldEventTimer = WORLD_EVENT_SPAWN_INTERVAL_SEC;
            showToast(`Событие «${expTitle}» завершилось`, 3.4);
            syncHudQuick();
          }
        }
      }

      // 6. UPDATE DIVERSE WILD FAUNA (Size-Dependent Speed, Vision Culling, Solid Walls, Player-City Exclusion)
      const humanCityZones = getHumanCityExclusionZones();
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
            if (!isMqttNonHost && !w.noRespawn) {
              w.respawnTimer -= dt;
              if (w.respawnTimer <= 0) {
                w.hp = w.maxHp;
                w.state = 'wander';
                const safeRespawn = clampWildSpawnOutsidePlayerCities(
                  w.homePos.x,
                  w.homePos.z,
                  humanCityZones,
                  2.5
                );
                w.homePos.x = safeRespawn.x;
                w.homePos.z = safeRespawn.z;
                w.pos.copy(w.homePos);
                w.root.scale.setScalar(w.baseScale);
                w.root.rotation.z = 0;
                w.root.visible = true;
                if (activeMqtt) scheduleImmediateMqttSnapshot();
              }
            }
          }
          continue;
        }

        const distPlayer = w.pos.distanceTo(playerPos);
        const distView = state.respawn.active
          ? Math.hypot(w.pos.x - state.respawn.freeCam.x, w.pos.z - state.respawn.freeCam.z)
          : distPlayer;

        // Non-host MQTT clients smoothly follow Host's authoritative wild positions & unified co-op visibility!
        if (isMqttNonHost) {
          w.root.visible = distView <= coopVisibleRange;
          if (w.syncTargetPos) {
            const prevX = w.pos.x;
            const prevZ = w.pos.z;
            w.pos.lerp(w.syncTargetPos, 1 - Math.exp(-6.5 * dt));
            const dx = w.pos.x - prevX;
            const dz = w.pos.z - prevZ;
            const stepLen = Math.hypot(dx, dz);
            if (stepLen > 0.01) {
              w.yaw = lerpAngle(w.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
            }
            const syncSpd = stepLen / Math.max(0.016, dt);
            w.root.position.copy(w.pos);
            w.root.rotation.y = w.yaw;
            if (w.root.visible) {
              if (syncSpd > 0.15 || w.isAquatic || w.isFlying) {
                w.walkPhase += Math.max(1.2, syncSpd) * dt * (w.isFlying ? 3.8 : 2.5 / Math.sqrt(w.baseScale));
              }
              const camDistSq = w.pos.distanceToSquared(camera.position);
              if (camDistSq <= 70 * 70 || (gfxFrameTick % 3) === 0) {
                animateWildCreatureRig(w, {
                  archetype: w.archetype,
                  phase: w.walkPhase,
                  moveSpeed: syncSpd,
                  isFlying: w.isFlying,
                  isAquatic: w.isAquatic,
                  state: w.state,
                  elapsed,
                });
              }
            }
          }
          continue;
        }

        // Host/Solo: simulate wilds near ANY co-op player so teammates far from Host still have living wild fauna!
        const distAnyPlayerWild = minDistToAnyPlayer(w.pos.x, w.pos.z);
        if (distAnyPlayerWild > coopVisibleRange) {
          w.root.visible = false;
          continue;
        }
        w.root.visible = distView <= coopVisibleRange;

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
          w.archetype === 'sky_hunter' ||
          w.archetype === 'spitter' ||
          w.archetype === 'venom_stalker' ||
          w.archetype === 'reef_shark' ||
          w.archetype === 'abyssal_eel' ||
          w.archetype === 'sea_ray';
        const nearestWildTarget = findNearestAlivePlayerPos(w.pos.x, w.pos.z);
        const wildTargetX = nearestWildTarget ? nearestWildTarget.x : playerPos.x;
        const wildTargetY = nearestWildTarget ? nearestWildTarget.y : playerPos.y;
        const wildTargetZ = nearestWildTarget ? nearestWildTarget.z : playerPos.z;
        const distWildTarget = nearestWildTarget ? nearestWildTarget.dist : distPlayer;
        const wildTargetInsidePlayerCity = nearestWildTarget
          ? isPointInsidePlayerCity(wildTargetX, wildTargetZ, humanCityZones)
          : false;
        if (
          (!nearestWildTarget || wildTargetInsidePlayerCity) &&
          (w.state === 'chase' || w.state === 'windup' || w.state === 'lunge')
        ) {
          w.state = 'wander';
          w.timer = 2.8;
          w.root.scale.setScalar(w.baseScale);
          if (wildTargetInsidePlayerCity) {
            w.yaw = Math.atan2(w.pos.x - wildTargetX, w.pos.z - wildTargetZ);
          }
        }
        const targetInWater = wildTargetY <= WATER_LEVEL + 0.9 || groundHeightAt(wildTargetX, wildTargetZ) < 0.25;
        const aggroDist = w.isFlying ? 22 : w.isSpitter ? 19 : 14 + w.baseScale * 3;
        const horizDistTarget = Math.hypot(wildTargetX - w.pos.x, wildTargetZ - w.pos.z);
        const effDetectDist = w.isFlying ? horizDistTarget : distWildTarget;
        if (
          nearestWildTarget &&
          !wildTargetInsidePlayerCity &&
          isPredator &&
          (!w.isAquatic || targetInWater) &&
          effDetectDist < aggroDist &&
          w.state === 'wander'
        ) {
          w.state = 'chase';
          w.timer = 7.0;
        }

        if (
          !state.respawn.active &&
          vision.hasRearDangerSense &&
          (w.state === 'chase' || w.state === 'windup' || w.state === 'lunge') &&
          distPlayer < 15
        ) {
          const toWX = (w.pos.x - playerPos.x) / Math.max(0.1, distPlayer);
          const toWZ = (w.pos.z - playerPos.z) / Math.max(0.1, distPlayer);
          if (toWX * playerForwardX + toWZ * playerForwardZ < -0.2) rearDanger = true;
        }

        w.timer -= dt;
        w.spitCd = Math.max(0, w.spitCd - dt);
        let moveSpd = 0;
        const hitRange = w.isFlying ? 3.1 + w.baseScale * 0.9 : 2.1 + w.baseScale * 0.95;
        let wildAttackedThisTick = false;

        if (w.isFlying && !w.flierWatchdog) {
          w.flierWatchdog = createFlierWatchdogState(w.pos.x, w.pos.z, w.id.length);
        }

        if (w.state === 'wander') {
          if (w.timer <= 0) {
            w.timer = 3.0 + Math.random() * 4.0;
            w.yaw += (Math.random() - 0.5) * 2.0;
          }
          if (Math.hypot(w.pos.x - w.homePos.x, w.pos.z - w.homePos.z) > (w.isFlying ? 32 : 22)) {
            w.yaw = Math.atan2(w.homePos.x - w.pos.x, w.homePos.z - w.pos.z);
          }
          moveSpd = (w.isFlying ? 3.2 : w.archetype === 'scuttler' ? 1.15 : 1.5) * w.speedMult;
          w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
          w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
        } else if (w.state === 'flee') {
          w.yaw = Math.atan2(w.pos.x - wildTargetX, w.pos.z - wildTargetZ);
          moveSpd = 3.15 * w.speedMult;
          w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
          w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
          if (w.timer <= 0 || effDetectDist > 24) {
            w.state = 'wander';
            w.timer = 2.4;
          }
        } else if (w.state === 'chase') {
          w.yaw = Math.atan2(wildTargetX - w.pos.x, wildTargetZ - w.pos.z);
          if (w.isSpitter && distWildTarget <= 18.5 && distWildTarget >= 4.2 && w.spitCd <= 0) {
            // Ranged spitter winds up and spits an acid projectile!
            w.state = 'windup';
            w.timer = 0.65;
          } else if (w.isSpitter && distWildTarget < 6.0) {
            // Spitter backs off gently to keep standoff range
            moveSpd = 1.65 * w.speedMult;
            w.pos.x -= Math.sin(w.yaw) * moveSpd * dt;
            w.pos.z -= Math.cos(w.yaw) * moveSpd * dt;
          } else if (w.isFlying && w.flierWatchdog) {
            // Wild flying predator: 2D XZ range spec (stopDistance <= hitRange * 0.85) + smooth aerial swoop & circle!
            const wfSpec = computeFlierCombatRangeSpec('melee', hitRange);
            if (horizDistTarget <= wfSpec.attackRange) {
              w.state = 'windup';
              w.timer = 0.72;
            } else if (horizDistTarget > 34 || w.timer <= 0) {
              w.state = 'wander';
              w.timer = 2.8;
            } else {
              const flySpd = 4.6 * w.speedMult;
              computeFlierCombatMove2D(_flierMoveOut, {
                posX: w.pos.x,
                posZ: w.pos.z,
                targetX: wildTargetX,
                targetZ: wildTargetZ,
                spec: wfSpec,
                speed: flySpd,
                strafeSign: w.flierWatchdog.strafeSign,
                nudgeActive: w.flierWatchdog.nudgeTimer > 0,
                mode: 'melee',
              });
              w.pos.x += _flierMoveOut.vx * dt;
              w.pos.z += _flierMoveOut.vz * dt;
              moveSpd = Math.hypot(_flierMoveOut.vx, _flierMoveOut.vz);
              w.yaw = Math.atan2(_flierMoveOut.vx || (wildTargetX - w.pos.x), _flierMoveOut.vz || (wildTargetZ - w.pos.z));
            }
          } else if (distWildTarget < hitRange) {
            w.state = 'windup';
            w.timer = 0.85 + (w.baseScale > 1.5 ? 0.25 : 0);
          } else if (distWildTarget > 34 || w.timer <= 0) {
            w.state = 'wander';
            w.timer = 2.8;
          } else {
            moveSpd = (isPredator ? 2.75 : 2.3) * w.speedMult;
            w.pos.x += Math.sin(w.yaw) * moveSpd * dt;
            w.pos.z += Math.cos(w.yaw) * moveSpd * dt;
          }
        } else if (w.state === 'windup') {
          w.yaw = Math.atan2(wildTargetX - w.pos.x, wildTargetZ - w.pos.z);
          if (w.isFlying && w.flierWatchdog) {
            // Keep swooping slightly forward/laterally during dive windup so sky hunters never freeze mid-air!
            const strafe = w.flierWatchdog.strafeSign;
            const fwdX = Math.sin(w.yaw);
            const fwdZ = Math.cos(w.yaw);
            const swoopSpd = 2.2 * w.speedMult;
            w.pos.x += (fwdX * 0.65 - fwdZ * strafe * 0.35) * swoopSpd * dt;
            w.pos.z += (fwdZ * 0.65 + fwdX * strafe * 0.35) * swoopSpd * dt;
            moveSpd = swoopSpd;
          }
          w.root.scale.set(w.baseScale * 1.12, w.baseScale * 0.86, w.baseScale * 1.12);
          if (w.timer <= 0) {
            w.root.scale.setScalar(w.baseScale);
            w.state = 'lunge';
            w.timer = w.isSpitter ? 0.55 : 0.65;
            wildAttackedThisTick = true;
            const horizDistPlayer = Math.hypot(playerPos.x - w.pos.x, playerPos.z - w.pos.z);
            if (w.isSpitter && distWildTarget > hitRange) {
              // Launch visible acid spit projectile at nearest target!
              w.spitCd = 2.6;
              const spitOrigin = w.pos.clone().add(new THREE.Vector3(0, 1.05 * w.baseScale, 0));
              const aimTarget = new THREE.Vector3(wildTargetX, wildTargetY + 0.9, wildTargetZ);
              const spitVel = computeAimLaunchVelocity(spitOrigin, aimTarget, 22, 5.5, 0.04);
              fireProjectile(
                spitOrigin,
                new THREE.Vector3(spitVel.x, spitVel.y, spitVel.z),
                w.attackDmg,
                'enemy',
                1,
                5.5,
                { appliesPoison: w.appliesPoison, customColor: '#a3e635' }
              );
              spawnParticles(spitOrigin, 6, '#bef264', 2.8, 0.65);
              soundEngine.playAt('throw', w.pos.x, w.pos.z, playerPos.x, playerPos.z, 26);
            } else if ((w.isFlying ? horizDistPlayer < hitRange + 1.25 : distPlayer < hitRange + 0.8)) {
              applyPlayerOrVehicleDamage(w.attackDmg, {
                trauma: w.baseScale > 1.5 ? 0.42 : 0.26,
                attackKind: 'melee',
                color: w.appliesPoison ? '#4ade80' : w.appliesStun ? '#fbbf24' : '#fb7185',
              });
              spawnParticles(
                playerPos,
                10,
                w.appliesPoison ? '#22c55e' : w.appliesStun ? '#facc15' : '#fb7185',
                4.5,
                1.0
              );
              if (w.appliesPoison) {
                state.playerPoisonTimer = Math.max(state.playerPoisonTimer, POISON_DEFAULT_DURATION_SEC);
                state.playerPoisonTickCd = Math.min(state.playerPoisonTickCd > 0 ? state.playerPoisonTickCd : 0.85, 0.85);
                spawnFloatingDamage(playerPos, 'ОТРАВЛЕНИЕ!', '#4ade80');
              }
              if (w.appliesStun && state.playerStunImmunityTimer <= 0 && !state.isGuarding) {
                state.playerStunTimer = STUN_DEFAULT_DURATION_SEC;
                state.playerStunImmunityTimer = STUN_DEFAULT_DURATION_SEC + STUN_IMMUNITY_SEC;
                spawnFloatingDamage(playerPos, 'ОГЛУШЕНИЕ!', '#fde047');
                spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 14, '#fde047', 4.8, 1.0);
              }
            } else {
              // Predators (including sky hunters via 2D XZ check) can also bite a nearby recruited ally!
              const closeAlly = allies.find(
                (al) =>
                  al.recruited &&
                  (w.isFlying
                    ? Math.hypot(al.pos.x - w.pos.x, al.pos.z - w.pos.z) < hitRange + 1.15
                    : al.pos.distanceTo(w.pos) < hitRange + 0.9)
              );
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

        if (w.isFlying && w.flierWatchdog) {
          const hasCombatTarget = w.state === 'chase' || w.state === 'windup' || w.state === 'lunge';
          const wd = stepFlierWatchdog(w.flierWatchdog, {
            posX: w.pos.x,
            posZ: w.pos.z,
            hasTarget: hasCombatTarget,
            attackedThisTick: wildAttackedThisTick,
            dt,
          });
          if (wd.unstuckTriggered && hasCombatTarget) {
            w.state = 'chase';
            w.timer = 4.5;
          }
        }

        w.pos.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(Math.exp(-8 * dt));
        if (!w.isFlying) {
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
        }
        // Strict 2D perimeter barrier for ALL wild/neutral fauna (both ground AND flying) around human cities
        const wildCityPush = pushWildOutOfPlayerCities(
          w.pos.x,
          w.pos.z,
          w.vel.x,
          w.vel.z,
          w.yaw,
          humanCityZones,
          Math.min(1.5, 0.55 * w.baseScale)
        );
        if (wildCityPush.pushed) {
          w.pos.x = wildCityPush.x;
          w.pos.z = wildCityPush.z;
          w.vel.x = wildCityPush.vx;
          w.vel.z = wildCityPush.vz;
          w.yaw = wildCityPush.yaw;
          if (w.state === 'chase' || w.state === 'windup' || w.state === 'lunge') {
            w.state = 'wander';
            w.timer = 3.2;
            w.root.scale.setScalar(w.baseScale);
          }
          if (isPointInsidePlayerCity(w.homePos.x, w.homePos.z, humanCityZones, 2.0)) {
            const safeHome = clampWildSpawnOutsidePlayerCities(w.homePos.x, w.homePos.z, humanCityZones, 4.0);
            w.homePos.x = safeHome.x;
            w.homePos.z = safeHome.z;
          }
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
        } else if (w.isFlying) {
          // True aerial flight: cruises smoothly in the sky, swoops down when diving/attacking!
          const swoopY =
            w.state === 'windup' || w.state === 'lunge'
              ? Math.max(Math.max(WATER_LEVEL + 0.8, wgY + 1.2), playerPos.y + 0.7)
              : w.state === 'chase' && distPlayer < 12
                ? Math.max(Math.max(WATER_LEVEL + 1.4, wgY + 2.2), playerPos.y + 1.9)
                : Math.max(WATER_LEVEL + 2.6, wgY + w.flightAltitude) + Math.sin(elapsed * 2.2 + w.walkPhase) * 0.55;
          w.pos.y = THREE.MathUtils.lerp(w.pos.y, swoopY, 1 - Math.exp(-3.4 * dt));
        } else {
          if (wgY < 0.15) {
            w.yaw += Math.PI * 0.7;
            w.pos.x += 0.4;
          }
          w.pos.y = Math.max(0.15, groundHeightAt(w.pos.x, w.pos.z));
        }
        w.root.position.copy(w.pos);
        w.root.rotation.y = w.yaw;
        if (w.state !== 'windup' && Math.abs(w.root.scale.x - w.baseScale) > 0.005) {
          w.root.scale.setScalar(w.baseScale);
        }
        if (moveSpd > 0.15 || w.isAquatic || w.isFlying) {
          w.walkPhase += Math.max(1.2, moveSpd) * dt * (w.isFlying ? 3.8 : 2.5 / Math.sqrt(w.baseScale));
        }
        if (w.root.visible) {
          const camDistSq = w.pos.distanceToSquared(camera.position);
          if (camDistSq <= 70 * 70 || (gfxFrameTick % 3) === 0) {
            animateWildCreatureRig(w, {
              archetype: w.archetype,
              phase: w.walkPhase,
              moveSpeed: moveSpd,
              isFlying: w.isFlying,
              isAquatic: w.isAquatic,
              state: w.state,
              elapsed,
            });
          }
        }
      }

      // 7. UPDATE WATER, INSTANCED FISH (VISION-CULLED), RENEWABLE FLORA & PARTICLES
      const shouldUpdateWater =
        activeGfx.effectsDetail === 'minimal'
          ? (gfxFrameTick % 3) === 0
          : activeGfx.effectsDetail === 'low'
            ? (gfxFrameTick % 2) === 0
            : true;
      if (shouldUpdateWater) {
        water.update(elapsed, sunFactor);
      }
      worldProps.updateFish(dt, elapsed, playerPos, Math.min(vision.effectiveRangeMeters, drawCaps.entityCullDist));
      worldProps.updateFlora(dt, { animateTreeGrowth: activeGfx.animateTreeGrowth });

      let anyParticleUpdated = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) continue;
        anyParticleUpdated = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          _pDummy.position.set(0, -80, 0);
          _pDummy.scale.setScalar(0.001);
          _pDummy.updateMatrix();
          particleInst.setMatrixAt(i, _pDummy.matrix);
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
      if (anyParticleUpdated) {
        particleInst.instanceMatrix.needsUpdate = true;
        if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
      }

      for (let i = floatingDmgs.length - 1; i >= 0; i--) {
        floatingDmgs[i].life -= dt;
        floatingDmgs[i].worldPos.y += dt * 1.4;
        if (floatingDmgs[i].life <= 0) floatingDmgs.splice(i, 1);
      }

      // 8. FREE SPECTATOR CAMERA (30s RESPAWN) OR THIRD-PERSON / ADS / TOP-DOWN CAMERA
      if (state.respawn.active) {
        let specF = 0;
        let specR = 0;
        let specU = 0;
        if (!hasOpenModal() && !isLiveCoopOverlayPause) {
          if (keys.has('KeyW') || keys.has('ArrowUp')) specF += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) specF -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) specR += 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) specR -= 1;
          if (keys.has('Space') || touchInputRef.current.riseHeld) specU += 1;
          if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('ControlLeft') || keys.has('ControlRight')) {
            specU -= 1;
          }
          specF += touchInputRef.current.joyY;
          specR += touchInputRef.current.joyX;
        }
        state.respawn.freeCam = stepSpectatorFreeCamera(state.respawn.freeCam, {
          moveForward: specF,
          moveRight: specR,
          moveUp: specU,
          dt,
          worldRadius: WORLD_PLAY_RADIUS + 46,
          sampleGroundY: groundHeightAt,
          waterLevel: WATER_LEVEL,
        });
        if (Math.abs(camera.fov - 58) > 0.05) {
          camera.fov = 58;
          camera.updateProjectionMatrix();
        }
        playerRig.root.visible = false;
        const fc = state.respawn.freeCam;
        camera.position.set(fc.x, fc.y, fc.z);
        const lookPt = computeFreeCameraLookPoint(fc, 32);
        _lookTarget.set(lookPt.x, lookPt.y, lookPt.z);
        camera.lookAt(_lookTarget);
      } else {
        const reconBoost = state.reconCamActive;
        const wantAim = isAimingRanged && !hasOpenModal() && !reconBoost;
        aimBlend += ((wantAim ? 1 : 0) - aimBlend) * (1 - Math.exp(-15 * dt));
        const targetFov = THREE.MathUtils.lerp(56, 40, aimBlend);
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }

        // Hide player body/wings while zoomed into near-first-person ADS so sightline is 100% unobstructed!
        playerRig.root.visible = !(aimBlend > 0.52 && !activeVehDef);

        const baseDist = reconBoost
          ? Math.max(16.5, camDist * 2.1)
          : activeVehDef
            ? Math.max(9.5, camDist + 2.2)
            : camDist;
        const effPitch = reconBoost ? Math.max(0.78, camPitch + 0.42) : camPitch;
        const horizDist = Math.cos(effPitch) * baseDist;
        const vertDist = Math.sin(effPitch) * baseDist + (reconBoost ? 8.5 : 2.25);

        const thirdCamX = playerPos.x + Math.sin(camYaw) * horizDist;
        const thirdCamZ = playerPos.z + Math.cos(camYaw) * horizDist;
        const camFloorThird = sampleGroundY(thirdCamX, thirdCamZ, playerPos.y);
        const thirdCamY = Math.max(camFloorThird + 1.0, playerPos.y + vertDist);

        // Near-first-person eye-level aim camera positioned right ahead/above head with zero body obstruction
        const fwdX = -Math.sin(camYaw);
        const fwdZ = -Math.cos(camYaw);
        const camRightX = Math.cos(camYaw);
        const camRightZ = -Math.sin(camYaw);
        const fpsCamX = playerPos.x + fwdX * 0.48 + camRightX * 0.16;
        const fpsCamZ = playerPos.z + fwdZ * 0.48 + camRightZ * 0.16;
        const camFloorFps = sampleGroundY(fpsCamX, fpsCamZ, playerPos.y);
        const fpsCamY = Math.max(camFloorFps + 0.85, playerPos.y + (activeVehDef ? 2.55 : 1.92));

        const desiredCamX = THREE.MathUtils.lerp(thirdCamX, fpsCamX, aimBlend);
        const desiredCamY = THREE.MathUtils.lerp(thirdCamY, fpsCamY, aimBlend);
        const desiredCamZ = THREE.MathUtils.lerp(thirdCamZ, fpsCamZ, aimBlend);

        _camGoal.set(desiredCamX, desiredCamY, desiredCamZ);
        camera.position.lerp(_camGoal, 1 - Math.exp(-(12 + aimBlend * 14) * dt));

        const shake = state.trauma * state.trauma * 0.24;
        const thirdLookX = playerPos.x;
        const thirdLookY = playerPos.y + (reconBoost ? 2.0 : 1.55);
        const thirdLookZ = playerPos.z;

        const aimLookDist = 34;
        const aimPitch = THREE.MathUtils.clamp((effPitch - 0.16) * 0.85, -0.42, 0.72);
        const cosP = Math.cos(aimPitch);
        const fpsLookX = fpsCamX + fwdX * cosP * aimLookDist;
        const fpsLookY = fpsCamY - Math.sin(aimPitch) * aimLookDist;
        const fpsLookZ = fpsCamZ + fwdZ * cosP * aimLookDist;

        _lookTarget.set(
          THREE.MathUtils.lerp(thirdLookX, fpsLookX, aimBlend) + (shake > 0 ? Math.sin(elapsed * 55) * shake : 0),
          THREE.MathUtils.lerp(thirdLookY, fpsLookY, aimBlend) + (shake > 0 ? Math.cos(elapsed * 47) * shake : 0),
          THREE.MathUtils.lerp(thirdLookZ, fpsLookZ, aimBlend)
        );
        camera.lookAt(_lookTarget);
      }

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

        // HOVER / LOOK-AT-ONLY TARGET INSPECTOR (aligned with elevated crosshair above head!)
        getCrosshairRayDir(_camDir);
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
          const refX = state.respawn.active ? camPos.x : playerPos.x;
          const refZ = state.respawn.active ? camPos.z : playerPos.z;
          const distP = Math.hypot(wx - refX, wz - refZ);
          if (distP > (state.respawn.active ? maxDist * 1.9 : maxDist)) return;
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
          const wBox = computeWildHitbox({
            posY: w.pos.y,
            baseScale: w.baseScale,
            isFlying: w.isFlying,
            isAquatic: w.isAquatic,
          });
          considerLook(
            w.pos.x,
            wBox.centerY,
            w.pos.z,
            vision.nameplateRange + 12,
            0.18,
            {
              title: w.name,
              subtitle: `${w.sizeTag} · ${Math.round(w.hp)}/${w.maxHp} HP${w.pearlReward > 0 ? ` · +${w.pearlReward} жемч.` : ''}`,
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

        // Inspect Colossal Bosses (Land + Aquatic) under reticle using full-body vertical center & raycast!
        for (const b of bossEntries) {
          if (b.state.state === 'dead') continue;
          const by = getBossWorldBaseY(b.state.def, groundHeightAt(b.state.x, b.state.z), WATER_LEVEL, b.state.sizeMult || 1);
          const vol = computeBossHitVolume(b.state, by);
          considerLook(b.state.x, vol.centerY, b.state.z, vision.nameplateRange + 46, 0.26, {
            title: `Босс: ${b.state.def.name}`,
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

        // Inspect Nearby Resources (10 Tree Species, Logs, Iron Ore Veins, Pearl Shells), Fruits, Stones, Fish
        for (const r of worldProps.resourceNodes) {
          if (r.collected) {
            if (r.subtype === 'tree' && r.respawnTimer > 0) {
              considerLook(r.position.x, r.position.y + 0.85, r.position.z, 12, 0.24, {
                title: r.label,
                subtitle: formatTreeRegrowStatus(r.respawnTimer),
                color: '#86efac',
              });
            }
            continue;
          }
          const sub =
            r.subtype === 'tree'
              ? `Рубка (${r.hitsTaken}/${r.maxHits}) · +${r.yieldAmount} дер.`
              : r.subtype === 'log'
                ? 'Быстрый сбор · +1 дер.'
                : r.subtype === 'ore_deposit'
                  ? `Добыча (${r.hitsTaken}/${r.maxHits}) · +${r.yieldAmount} руды`
                  : r.subtype === 'ore_chunk'
                    ? 'Железная руда · +1'
                    : 'Редкий ресурс · +1 жемчуг';
          const col =
            r.kind === 'pearl'
              ? '#f0abfc'
              : r.kind === 'ore'
                ? '#fb923c'
                : r.speciesId === 'sakura'
                  ? '#f9a8d4'
                  : r.speciesId === 'maple'
                    ? '#fb923c'
                    : '#fcd34d';
          considerLook(r.position.x, r.position.y + (r.subtype === 'tree' ? 1.4 : 0.65), r.position.z, 13, 0.24, {
            title: r.label,
            subtitle: sub,
            interactKey: r.maxHits > 1 ? 'E / ЛКМ' : 'E',
            color: col,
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
          considerLook(s.position.x, s.position.y + (s.isDeposit ? 0.65 : 0.35), s.position.z, 11, 0.25, {
            title: s.label,
            subtitle: s.isDeposit
              ? `Добыча (${s.hitsTaken}/${s.maxHits}) · +${s.yieldAmount} камня`
              : 'Быстрый сбор · +1 камень',
            interactKey: s.isDeposit ? 'E / ЛКМ' : 'E',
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

        // Compact Top-Center Compass Markers (Home Island only — disabled on quest planets)
        const { campDetectRange, enemyDetectRange } = computeCompassDetectionRange(
          vision.effectiveRangeMeters,
          m.core.intellect
        );
        const activeYawForCompass = state.respawn.active ? state.respawn.freeCam.yaw : camYaw;
        const compassRefX = state.respawn.active ? state.respawn.freeCam.x : playerPos.x;
        const compassRefZ = state.respawn.active ? state.respawn.freeCam.z : playerPos.z;
        const camForwardYaw = Math.atan2(-Math.sin(activeYawForCompass), -Math.cos(activeYawForCompass));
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
          const dist = Math.hypot(tx - compassRefX, tz - compassRefZ);
          if (dist > maxDist || dist < 4.0) return;
          const bearing = Math.atan2(tx - compassRefX, tz - compassRefZ);
          let rel = bearing - camForwardYaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          const norm = THREE.MathUtils.clamp(-rel / (Math.PI * 0.55), -1, 1);
          list.push({ id, label, kind, offsetPct: 50 + norm * 44, distance: Math.round(dist), color });
        };

        const compassMarkers: CompassMarker[] = [];
        const humanClaimedMap = getAllHumanClaimedSettlementIds();
        const mapEntities: MapMarkerEntity[] = [];
        addCompassMarker(
          compassMarkers,
          'own_camp',
          homeSlot.name,
          'own_camp',
          homeCampPos.x,
          homeCampPos.z,
          '#2dd4bf',
          500
        );
        for (const f of state.factions) {
          if (f.id === homeSettlementId) continue;
          const range = f.discovered || humanClaimedMap.has(f.id) ? 500 : campDetectRange;
          const col = humanClaimedMap.has(f.id)
            ? '#38bdf8'
            : f.relation === 'captured'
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
        for (const a of allies) {
          if (!a.recruited) continue;
          mapEntities.push({ x: a.pos.x, z: a.pos.z, kind: 'ally', label: a.name, color: '#4ade80' });
        }
        for (const b of bossEntries) {
          const shortBossName =
            b.state.def.id === 'kraken_crab'
              ? 'Краб'
              : b.state.def.id === 'forest_golem'
                ? 'Голем'
                : b.state.def.id === 'volcanic_colossus'
                  ? 'Колосс'
                  : b.state.def.id === 'abyssal_leviathan'
                    ? 'Левиафан'
                    : b.state.def.id === 'reef_megalodon'
                      ? 'Мегалодон'
                      : b.state.def.name;
          mapEntities.push({
            x: b.state.x,
            z: b.state.z,
            kind: 'boss',
            label: shortBossName,
            color: b.state.def.isAquatic ? '#06b6d4' : '#dc2626',
            isAquatic: Boolean(b.state.def.isAquatic),
            defeated: b.state.state === 'dead',
          });
        }
        if (coopSettingsRef.current.showTeammatesOnMap) {
          for (const rp of remotePlayers.values()) {
            mapEntities.push({
              x: rp.curPos.x,
              z: rp.curPos.z,
              kind: 'coop_player',
              label: rp.state.name,
              color: '#38bdf8',
            });
          }
        }

        if (activeWorldEvent && !activeWorldEvent.completed) {
          mapEntities.push({
            x: activeWorldEvent.x,
            z: activeWorldEvent.z,
            kind: 'event',
            label: activeWorldEvent.shortLabel,
            color: activeWorldEvent.color,
          });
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
            } else if (b.state.state === 'telegraph_shockwave') {
              warn = '⚠ УДАРНАЯ ВОЛНА! Прыгните [Пробел] или выйдите из круга!';
            } else if (b.state.state === 'telegraph_barrage') {
              warn = '⚠ ТРОЙНОЙ ЗАЛП! Выбегите из 3 красных зон!';
            } else if (b.state.state === 'staggered') {
              warn = '★ БОСС ОГЛУШЁН! Наносите повышенный урон (+35%)!';
            }
            activeBossHud = {
              id: b.state.def.id,
              name: b.state.def.name,
              title: b.state.def.title,
              poiName: b.state.def.poiName,
              dropPartLabel: b.state.def.dropPartLabel,
              hp: b.state.hp,
              maxHp: b.state.maxHp,
              state: b.state.state,
              phase: b.state.phase,
              telegraphWarning: warn,
            };
          }
        }

        const aliveRaidersCount = factionWarriors.filter((w) => w.isRaider && w.alive).length;
        const activeRaidTacticDef = activeRaidTactic ? RAID_TACTICS_CATALOG[activeRaidTactic] : null;
        const activeRaidHud =
          aliveRaidersCount > 0 && activeRaidFactionName
            ? {
                factionName: activeRaidFactionName,
                remainingRaiders: aliveRaidersCount,
                tacticLabel: activeRaidTacticDef?.label,
                tacticColor: activeRaidTacticDef?.color,
              }
            : null;
        const activeWorldEventHud: WorldHudSnapshot['activeWorldEvent'] = activeWorldEvent
          ? (() => {
              const distToEv = Math.hypot(activeWorldEvent.x - playerPos.x, activeWorldEvent.z - playerPos.z);
              return {
                id: activeWorldEvent.id,
                kind: activeWorldEvent.kind,
                title: activeWorldEvent.title,
                shortLabel: activeWorldEvent.shortLabel,
                objectiveHint: activeWorldEvent.objectiveHint,
                description: activeWorldEvent.description,
                distanceMeters: Math.round(distToEv),
                remainingSec: Math.max(0, Math.ceil(activeWorldEvent.remainingSec)),
                progress: activeWorldEvent.progress,
                channelSec: activeWorldEvent.channelSec,
                inZone: distToEv <= activeWorldEvent.interactRadius,
                dnaReward: activeWorldEvent.dnaReward,
                trophyLabel: activeWorldEvent.trophyLabel,
                color: activeWorldEvent.color,
                guardiansAlive: wildActors.filter(
                  (w) => w.worldEventId === activeWorldEvent?.id && w.state !== 'ko'
                ).length,
              };
            })()
          : null;

        // Context prompt ONLY when right next to interactable!
        let contextHint: string | null = null;
        const nearNest = Math.hypot(playerPos.x - homeCampPos.x, playerPos.z - homeCampPos.z) < 15.5;
        let nearSpaceport = false;
        if (state.eraIndex === 6) {
          const spWallR = getSettlementRingSpec(6, state.eraSubStage).wallRadius;
          const spWorldX = homeCampPos.x - 1.5;
          const spWorldZ = homeCampPos.z - (spWallR + 5.6);
          nearSpaceport = Math.hypot(playerPos.x - spWorldX, playerPos.z - spWorldZ) < 11.5;
        }
        let nearFactionId: FactionId | null = null;
        for (const f of state.factions) {
          if (humanClaimedMap.has(f.id)) continue;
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

        const nearbyDrop = bossLootDrops.find((d) => !d.collected && d.pos.distanceTo(playerPos) < 7.0);
        if (state.respawn.active) {
          contextHint = null;
        } else {
          const hintPickupRadius = state.activeVehicleId ? RESOURCE_PICKUP_RADIUS_VEHICLE_M : RESOURCE_PICKUP_RADIUS_M;
          const { best: hintRes, byId: hintResLookup } = collectNearbyResourceCandidates(hintPickupRadius);
          const nearFish = worldProps.fishAgents.some(
            (f) =>
              f.alive &&
              Math.hypot(f.x - playerPos.x, f.z - playerPos.z) < (activeVehDef?.domain === 'water' ? 6.5 : 3.6) &&
              Math.abs(f.y - playerPos.y) < 4.5
          );
          const nearLakeHint = Boolean(findMiniLakeAt(playerPos.x, playerPos.z, 3.6));
          const nearShoreHint = !nearLakeHint && (newGroundY < 0.85 || playerPos.y <= WATER_LEVEL + 0.6);

          const hintDecision = resolveInteractPriority({
            hasReviveAlly: Boolean(downedTeammateNearbyName),
            hasBossDrop: Boolean(nearbyDrop),
            hasSpaceport: nearSpaceport,
            hasOwnCamp: nearNest,
            hasDiplomacyNpc: Boolean(nearFactionId),
            nearestResource: hintRes,
            resourcePickupRadius: hintPickupRadius,
            hasFish: nearFish,
            hasLakeWater: nearLakeHint,
            hasShoreWater: nearShoreHint,
          });

          if (hintDecision.category === 'revive' && downedTeammateNearbyName) {
            contextHint = `E — Поднять напарника (${downedTeammateNearbyName})`;
          } else if (hintDecision.category === 'boss_drop' && nearbyDrop) {
            contextHint = `E — Подобрать трофей: ${nearbyDrop.partLabel}`;
          } else if (hintDecision.category === 'spaceport') {
            contextHint = isHomeVisit ? 'E — Вернуться на орбиту (Этап 3)' : 'E — Взлететь в космос (Этап 3)';
          } else if (hintDecision.category === 'camp') {
            contextHint = 'E — Лагерь эпохи · T — Редактор';
          } else if (hintDecision.category === 'diplomacy' && nearFactionId) {
            const f = state.factions.find((x) => x.id === nearFactionId);
            contextHint = `E — ${f?.name}`;
          } else if (hintDecision.category === 'resource') {
            const entry = hintResLookup.get(hintDecision.resource.id);
            if (entry?.type === 'resource') {
              const rn = entry.node;
              if (rn.kind === 'pearl') {
                contextHint = 'E — Собрать жемчуг (+1)';
              } else if (rn.subtype === 'tree') {
                contextHint = `E / ЛКМ — Рубить: ${rn.label} (${rn.hitsTaken}/${rn.maxHits})`;
              } else if (rn.subtype === 'log') {
                contextHint = 'E — Подобрать бревно (+1 дер.)';
              } else if (rn.subtype === 'ore_deposit') {
                contextHint = `E / ЛКМ — Добыть железную руду (${rn.hitsTaken}/${rn.maxHits})`;
              } else {
                contextHint = 'E — Подобрать железную руду';
              }
            } else if (entry?.type === 'stone') {
              const sn = entry.node;
              contextHint = sn.isDeposit
                ? `E / ЛКМ — Добыть камень (${sn.hitsTaken}/${sn.maxHits})`
                : 'E — Подобрать камень';
            } else if (entry?.type === 'fruit') {
              contextHint = 'E — Собрать плоды';
            }
          } else if (hintDecision.category === 'fish') {
            contextHint = 'E — Поймать рыбу';
          } else if (hintDecision.category === 'drink_lake') {
            contextHint = 'E — Попить воды (озеро)';
          } else if (hintDecision.category === 'drink_shore') {
            contextHint = 'E — Попить воды';
          }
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
          dnaPoints: (liveDnaRef.current = Math.max(0, Math.round(state.dnaPoints))),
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
          isGuarding: state.isGuarding,
          guardActiveSec: state.guardShield.activeRemainingSec,
          guardCooldownSec: state.guardShield.cooldownRemainingSec,
          onRampart: state.onRampart,
          activeVehicleId: state.activeVehicleId,
          selectedVehicleId: state.selectedVehicleId,
          vehicles: { ...state.vehicles },
          reconCamActive: state.reconCamActive,
          pointerLocked: state.pointerLocked,
          cursorFree: state.cursorFree,
          nearNest,
          nearSpaceport,
          nearFactionId,
          lookedTarget: bestLooked,
          contextHint,
          toast: state.toast,
          eraResearch: state.eraResearch ? { ...state.eraResearch } : null,
          squadCommand: state.squadCommand,
          gatherFocus: state.gatherFocus,
          gatherMenuOpen: false,
          squadFormation: state.squadFormation,
          squadCombatStance: state.squadCombatStance,
          tacticalOrder: state.tacticalOrder ? { ...state.tacticalOrder } : null,
          squadMembers: allies.map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            originFactionId: a.originFactionId,
            vassalFactionId: a.vassalFactionId,
            recruited: a.recruited,
            isCommander: a.isCommander,
            customColor: a.customColor,
            upgradeTier: a.upgradeTier,
            reviveTimer: a.reviveTimer > 0 ? Math.ceil(a.reviveTimer) : 0,
            carryingKind: a.carrying?.lastKind ?? null,
            carryingCount: a.carrying?.totalUnits ?? 0,
            level: a.level,
            xp: a.xp,
            nextXp: a.nextXp,
            hp: Math.round(a.hp),
            maxHp: a.maxHp,
          })),
          recruitedCount: allies.filter((a) => a.recruited).length,
          maxSquadSize: getSquadProg().maxSquadSize,
          hasCityGuard: getSquadProg().hasCityGuard,
          cityGuardLevel,
          cityGuardHp: Math.round(cityGuardActor?.hp ?? computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult)),
          cityGuardMaxHp: cityGuardActor?.maxHp ?? computeCityGuardMaxHp(cityGuardLevel, state.eraIndex, metricsRef.current.derived.squadHpMult),
          squadUnlockHint: getSquadProg().nextUnlockHint,
          recruitableNearby: nearNest && allies.filter((a) => a.recruited).length + state.recruitQueue.length < getSquadProg().maxSquadSize,
          recruitQueue: state.recruitQueue.map((q) => ({ ...q })),
          hasBatteringRam: state.batteringRam.crafted,
          batteringRamEquipped: state.batteringRam.equippedOnCommander,
          batteringRamCraftRemaining: Math.ceil(state.batteringRam.craftingRemaining),
          batteringRamCarrierName: allies.find((a) => a.recruited && a.hasBatteringRam)?.name ?? null,
          pendingConquestFactionId:
            state.factions.find((f) => {
              if (f.relation === 'destroyed' || f.id === homeSettlementId) return false;
              return isFactionMainHallDestroyed(f.id);
            })?.id ?? null,
          meleeLevel: state.skills.melee.level,
          rangedLevel: state.skills.ranged.level,
          equippedMeleeId: state.skills.melee.equippedWeaponId,
          equippedRangedId: state.skills.ranged.equippedWeaponId,
          autoAimEnabled: autoAimEnabledRef.current,
          playerPoisonTimer: state.playerPoisonTimer,
          playerStunTimer: state.playerStunTimer,
          comboStep,
          isAiming: isAimingRanged,
          hitmarkerActive: state.hitmarkerTimer > 0,
          rearDanger,
          isRespawning: state.respawn.active,
          respawnRemainingSec: state.respawn.remainingSec,
          respawnTotalSec: state.respawn.totalSec,
          vision,
          showVisionRing: state.showVisionRing,
          cameraYawDeg: (-camForwardYaw * 180) / Math.PI,
          compassMarkers,
          mapEntities,
          floatingDamages: projectedDamages,
          allyAlerts: (() => {
            const out: {
              id: string;
              name: string;
              kind: 'low_hp' | 'starving' | 'hungry';
              hpPct: number;
              hunger: number;
              x: number;
              y: number;
            }[] = [];
            const wPx = window.innerWidth || 1280;
            const hPx = window.innerHeight || 720;
            for (const al of allies) {
              if (!al.recruited || al.reviveTimer > 0) continue;
              const alertKind = getAllyOverheadAlert(al.hp, al.maxHp, al.hunger);
              if (!alertKind) continue;
              const dist = Math.hypot(al.pos.x - playerPos.x, al.pos.z - playerPos.z);
              if (dist > 65) continue;
              _v1.set(al.pos.x, al.pos.y + 2.35, al.pos.z).project(camera);
              if (_v1.z < -1 || _v1.z > 1) continue;
              const sx = (_v1.x * 0.5 + 0.5) * wPx;
              const sy = (-_v1.y * 0.5 + 0.5) * hPx;
              if (sx < 24 || sx > wPx - 24 || sy < 24 || sy > hPx - 24) continue;
              out.push({
                id: al.id,
                name: al.name,
                kind: alertKind,
                hpPct: Math.round((al.hp / Math.max(1, al.maxHp)) * 100),
                hunger: Math.round(al.hunger),
                x: sx,
                y: sy,
              });
            }
            return out;
          })(),
          factions: state.factions.map((f) => ({ ...f })),
          killsCount: state.killsCount,
          gatheredCount: state.gatheredCount,
          worldEscalationTier: state.worldEscalationTier,
          sleeping: state.sleepTimer > 0,
          coopResting: state.coopResting,
          activeBoss: activeBossHud,
          activeRaid: activeRaidHud,
          activeWorldEvent: activeWorldEventHud,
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
    }, { getFpsCap: () => graphicsSettingsRef.current.fpsCap });

    // Subtle welcome toast once on enter
    if (isHomeVisit) {
      showToast('Вы на родной планете · Пополните отряд и вернитесь на орбиту (Этап 3)!', 5.0);
    } else if (initialToastRef.current) {
      showToast(initialToastRef.current, 6.5);
    } else {
      const startBiome = BIOME_LABELS[getBiomeAt(playerPos.x, playerPos.z)];
      showToast(`${startBiome} · ЛКМ удар · ПКМ прицел + ЛКМ выстрел · F1/F2/F3 приказы · M карта`, 4.2);
    }

    return () => {
      applyLiveGraphicsRef.current = null;
      loop.stop();
      saveCreatureToStorage(buildCurrentSave());

      sceneReadyRef.current = false;
      persistCoopCheckpoint();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      window.removeEventListener('beforeunload', onSaveCheckpointOnLeave);
      window.removeEventListener('pagehide', onSaveCheckpointOnLeave);
      document.removeEventListener('visibilitychange', onVisibilityCheckpoint);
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
        disposeRemoteVehicleRig(rp);
        if (rp.commanderRig) {
          scene.remove(rp.commanderRig.root);
          rp.commanderRig.dispose();
        }
        if (rp.squadRigs) {
          for (const su of rp.squadRigs.values()) {
            scene.remove(su.rig.root);
            su.rig.dispose();
          }
          rp.squadRigs.clear();
        }
      }
      remotePlayers.clear();
      if (cityGuardActor) {
        scene.remove(cityGuardActor.rig.root);
        cityGuardActor.rig.dispose();
        cityGuardActor = null;
      }
      clearDroppedRamProp();
      for (const b of bossEntries) {
        scene.remove(b.rig.root);
        scene.remove(b.rig.telegraphGroup);
        b.rig.dispose();
      }
      disposeActiveWorldEvent();

      playerSettlement?.dispose();
      for (const fs of factionSettlements.values()) fs.dispose();
      activeVehicleRig?.dispose();
      playerRig.dispose();
      for (const a of allies) a.rig.dispose();
      for (const fw of factionWarriors) fw.rig.dispose();
      delete (window as unknown as Record<string, unknown>).__evoDiag;
      worldProps.dispose();
      water.mesh.geometry.dispose();
      water.material.dispose();
      water.rippleTex.dispose();
      terrain.geometry.dispose();
      projGeo.dispose();
      trailGeo.dispose();
      pGeo.dispose();
      pMat.dispose();
      tacRingGeo.dispose();
      tacRingMat.dispose();
      tacBeamGeo.dispose();
      tacBeamMat.dispose();
      tacDiamondGeo.dispose();
      tacDiamondMat.dispose();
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
  }, [
    coopSession?.roomCode,
    coopSession?.settlementId,
    mqttClient,
    homeVisitMission?.missionInstanceId,
  ]);

  const handleOpenEditor = useCallback(() => {
    const snap = actionsRef.current.flushSave();
    saveCreatureToStorage(snap);
    onSyncSave(snap);
    onOpenEditor(snap);
  }, [onOpenEditor, onSyncSave]);
  openEditorRef.current = handleOpenEditor;

  const handleBackToMenu = useCallback(() => {
    const snap = actionsRef.current.flushSave();
    saveCreatureToStorage(snap);
    onSyncSave(snap);
    onBackToMenu(snap);
  }, [onBackToMenu, onSyncSave]);

  const captureFreshLaunchSave = useCallback((): { save: CreatureSaveData; liveDna: number } => {
    const rawLiveDna = actionsRef.current.getLiveDnaPoints();
    const liveDna = Math.max(
      0,
      Math.round(Number.isFinite(rawLiveDna) ? rawLiveDna : liveDnaRef.current)
    );
    liveDnaRef.current = liveDna;
    const baseSnap = actionsRef.current.flushSave();
    const freshSave: CreatureSaveData = {
      ...baseSnap,
      dnaPoints: liveDna,
    };
    saveRef.current = freshSave;
    saveCreatureToStorage(freshSave);
    onSyncSave(freshSave);
    return { save: freshSave, liveDna };
  }, [onSyncSave]);

  const openShipBoardingModal = useCallback(
    (mode: 'launch' | 'home_resupply') => {
      const { save: snap, liveDna } = captureFreshLaunchSave();
      console.log('[DNA-SYNC Stage2]', {
        event: 'boarding_modal_open',
        mode,
        liveDna,
        hudDna: hud.dnaPoints,
      });
      const capacity =
        typeof homeVisitMission?.shipCrewCapacity === 'number'
          ? clampShipCrewCapacity(homeVisitMission.shipCrewCapacity)
          : loadShipCrewCapacity();
      const preferredIds =
        isHomeVisit && homeVisitMission?.squad?.length
          ? homeVisitMission.squad.map((m) => m.id)
          : loadBoardedSquadIds();
      const defaultSelected = computeDefaultBoardedSquadSelection(
        snap.squad?.members ?? [],
        capacity,
        preferredIds
      );
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      setBoardingModal({
        mode,
        saveSnapshot: snap,
        capacity,
        selectedIds: defaultSelected,
      });
    },
    [captureFreshLaunchSave, homeVisitMission, hud.dnaPoints, isHomeVisit]
  );

  const handleToggleBoardingMember = useCallback((memberId: string) => {
    setBoardingModal((prev) => {
      if (!prev) return prev;
      const alreadySelected = prev.selectedIds.includes(memberId);
      if (alreadySelected) {
        return {
          ...prev,
          selectedIds: prev.selectedIds.filter((id) => id !== memberId),
        };
      }
      if (prev.selectedIds.length >= prev.capacity) {
        return prev;
      }
      return {
        ...prev,
        selectedIds: [...prev.selectedIds, memberId],
      };
    });
  }, []);

  const handleConfirmBoardingLaunch = useCallback(() => {
    if (!boardingModal) return;
    const { mode, selectedIds } = boardingModal;
    setBoardingModal(null);
    const { save: freshSave, liveDna } = captureFreshLaunchSave();
    const activeCoop = mqttClient
      ? {
          room: mqttClient.roomCode,
          isHost: Boolean(mqttStatusRef.current?.isHost ?? mqttClient.isHost()),
          playerName: mqttClient.playerName,
        }
      : coopSessionRef.current
        ? {
            room: coopSessionRef.current.roomCode,
            isHost: Boolean(coopSessionRef.current.isHost),
            playerName: coopSessionRef.current.playerName,
          }
        : undefined;
    if (mode === 'home_resupply') {
      if (onReturnFromHomeVisit) {
        onReturnFromHomeVisit(freshSave, selectedIds, liveDna);
        return;
      }
      if (homeVisitMission) {
        launchToSpace({
          mode: 'home_resupply',
          save: freshSave,
          liveDna,
          selectedSquadIds: selectedIds,
          activeCoop,
          homeVisitMission,
        });
        return;
      }
    }
    launchToSpace({
      mode: 'launch',
      save: freshSave,
      liveDna,
      selectedSquadIds: selectedIds,
      activeCoop,
    });
  }, [boardingModal, captureFreshLaunchSave, homeVisitMission, mqttClient, onReturnFromHomeVisit]);

  const handleReturnFromHomeVisit = useCallback(() => {
    openShipBoardingModal('home_resupply');
  }, [openShipBoardingModal]);
  returnFromHomeVisitRef.current = handleReturnFromHomeVisit;

  const handleLaunchToStage3 = useCallback(() => {
    if (isHomeVisit) {
      openShipBoardingModal('home_resupply');
      return;
    }
    openShipBoardingModal('launch');
  }, [isHomeVisit, openShipBoardingModal]);
  launchSpaceRef.current = handleLaunchToStage3;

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
        vehicleMenuOpen={vehicleMenuOpen}
        onSetVehicleMenuOpen={(open) => {
          vehicleMenuOpenRef.current = open;
          setVehicleMenuOpen(open);
          if (open) {
            if (document.pointerLockElement) {
              document.exitPointerLock?.();
            }
          } else {
            actionsRef.current.lockMouseAfterUi();
          }
        }}
        focusMode={focusMode}
        isFullscreen={isFullscreen}
        muted={muted}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
        onTogglePause={() =>
          setGameState((g) => (g === 'playing' ? 'paused' : g === 'paused' ? 'playing' : g))
        }
        onToggleMap={() => {
          setMapOpen((prev) => !prev);
        }}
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
        onToggleCombatStance={() => actionsRef.current.toggleCombatStance()}
        onIssueTacticalOrder={(kind) => actionsRef.current.issueTacticalOrder(kind)}
        onCraftOrToggleBatteringRam={() => actionsRef.current.craftOrToggleBatteringRam()}
        onRecruitAlly={(role) => actionsRef.current.recruitAlly(role)}
        onUpgradeAlly={(id) => actionsRef.current.upgradeAlly(id)}
        onUpgradeCityGuard={() => actionsRef.current.upgradeCityGuard()}
        onSetCommanderColor={(hex) => actionsRef.current.setCommanderColor(hex)}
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
        onSelectVehicle={(vid) => {
          const ok = actionsRef.current.selectVehicle(vid);
          if (ok) {
            vehicleMenuOpenRef.current = false;
            setVehicleMenuOpen(false);
            actionsRef.current.lockMouseAfterUi();
          }
        }}
        onRepairVehicle={(vid) => actionsRef.current.repairVehicle(vid)}
        onToggleReconCam={() => actionsRef.current.toggleReconCam()}
        onToggleCursorMode={() => actionsRef.current.toggleCursorMode()}
        autoAimEnabled={autoAimEnabled}
        onToggleAutoAim={handleToggleAutoAim}
        onCraftWoodAmmo={(t) => actionsRef.current.craftWoodAmmo(t)}
        onResupplyAmmoAtBase={(t) => actionsRef.current.resupplyAmmoAtBase(t)}
        onOpenDiplomacy={setDiplomacyFactionId}
        onFactionTrade={(id) => actionsRef.current.factionTrade(id)}
        onFactionAlliance={(id) => actionsRef.current.factionAlliance(id)}
        onFactionTribute={(id) => actionsRef.current.factionTribute(id)}
        onFactionHire={(id, role) => actionsRef.current.factionHire(id, role)}
        onHireTribeMercenary={(id) => actionsRef.current.hireTribeMercenary(id)}
        onSummonVassalLevy={(id) => actionsRef.current.summonVassalLevy(id)}
        onFactionAttack={(id) => actionsRef.current.factionAttack(id)}
        onConquestChoice={(id, choice) => actionsRef.current.conquestChoice(id, choice)}
        onOpenConquest={(id) => {
          actionsRef.current.openPendingConquest(id);
        }}
        onCloseConquest={() => setConquestFaction(null)}
        onDevAddDna={() => actionsRef.current.devAddDna()}
        onDevAddResourcesXp={() => actionsRef.current.devAddResourcesXp()}
        onDevSetEra={(ei) => actionsRef.current.devSetEra(ei)}
        onDevToggleDayNight={() => actionsRef.current.devToggleDayNight()}
        onDevToggleVisionRing={() => actionsRef.current.devToggleVisionRing()}
        onDevFinishQueues={() => actionsRef.current.devFinishQueues()}
        onDevTriggerDeath={() => actionsRef.current.devTriggerDeath()}
        onDevSpawnWorldEvent={() => actionsRef.current.devSpawnWorldEvent()}
        onJumpFreeCamToBase={() => actionsRef.current.jumpFreeCamToBase()}
        onDevAdvanceEscalation={() => actionsRef.current.devAdvanceEscalation()}
        onLaunchToStage3={handleLaunchToStage3}
        onOpenCoopModal={onOpenCoopModal}
        onLeaveCoop={onLeaveCoop}
        onSendCoopChat={(txt) => actionsRef.current.sendCoopChat(txt)}
        onShareSaveToRoom={() => actionsRef.current.shareSaveToRoom()}
        homeSettlementId={mqttSettlementId ?? coopSession?.settlementId ?? 'player'}
        roomSettlements={roomSettlements}
        localPlayerId={mqttClient?.playerId ?? null}
        coopSettings={coopSettings}
        onOpenSettlementPicker={onOpenSettlementPicker}
        onUpdateCoopSettings={onUpdateCoopSettings}
        onTouchJoystick={(x, y) => {
          touchInputRef.current.joyX = x;
          touchInputRef.current.joyY = y;
        }}
        onTouchLook={(dx, dy) => actionsRef.current.touchLookDelta(dx, dy)}
        onTouchAttack={() => actionsRef.current.touchAttack()}
        onTouchToggleAim={() => actionsRef.current.touchToggleAim()}
        onTouchShoot={() => actionsRef.current.touchShoot()}
        onTouchJump={() => actionsRef.current.touchJump()}
        onTriggerGuard={() => actionsRef.current.triggerGuard()}
        onTouchGuard={(held) => {
          touchInputRef.current.guardHeld = held;
          if (held) actionsRef.current.triggerGuard();
        }}
        onTouchRise={(held) => {
          touchInputRef.current.riseHeld = held;
        }}
        graphicsSettings={graphicsSettings}
        onChangeGraphicsSettings={setGraphicsSettings}
        homeVisitActive={isHomeVisit}
        onReturnFromHomeVisit={isHomeVisit ? handleReturnFromHomeVisit : undefined}
      />

      {/* SHIP CREW BOARDING SELECTOR MODAL (1..6 slots based on shipCrewCapacity) */}
      {boardingModal && (() => {
        const recruitedMembers = (boardingModal.saveSnapshot.squad?.members ?? []).filter(
          (m) => m.recruited
        );
        const roleLabels: Record<string, string> = {
          infantry: 'Пехотинец',
          archer: 'Лучник',
          gatherer: 'Добытчик',
          guardian: 'Защитник',
          flier: 'Летун',
        };
        const selectedCount = boardingModal.selectedIds.length;
        const limitReached = selectedCount >= boardingModal.capacity;
        const stayingHomeCount = Math.max(0, recruitedMembers.length - selectedCount);

        return (
          <div
            data-testid="ship-boarding-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#040d14]/82 p-4 text-slate-100"
          >
            <div className="w-full max-w-md rounded-2xl border border-sky-400/45 bg-[#091822] p-5 shadow-2xl space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    {boardingModal.mode === 'home_resupply'
                      ? 'Возврат на орбиту · Этап 3'
                      : 'Посадка на звездолёт · Этап 3'}
                  </div>
                  <h2
                    data-testid="boarding-modal-title"
                    className="mt-0.5 text-base font-extrabold leading-snug text-white"
                  >
                    Выбор отряда на корабль{' '}
                    <span className="whitespace-nowrap">
                      (Выбрано {selectedCount} / {boardingModal.capacity})
                    </span>
                  </h2>
                </div>
                <span className="shrink-0 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 font-mono-num text-xs font-extrabold text-sky-200">
                  {selectedCount}/{boardingModal.capacity}
                </span>
              </div>

              {recruitedMembers.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-slate-300">
                  На домашнем острове пока нет нанятых бойцов. Вы можете взлететь в космос в одиночку.
                </div>
              ) : (
                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {recruitedMembers.map((member) => {
                    const checked = boardingModal.selectedIds.includes(member.id);
                    const disabled = !checked && limitReached;
                    return (
                      <label
                        key={member.id}
                        data-testid={`boarding-member-${member.id}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                          checked
                            ? 'border-sky-400/60 bg-sky-500/15 text-white cursor-pointer'
                            : disabled
                              ? 'border-white/8 bg-white/[0.02] text-slate-500 cursor-not-allowed opacity-60'
                              : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleToggleBoardingMember(member.id)}
                            className="h-4 w-4 accent-sky-400 cursor-pointer disabled:cursor-not-allowed"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-bold truncate">
                              <span className="truncate">{member.name}</span>
                              {member.isCommander && (
                                <span className="shrink-0 rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                                  ★ Полководец
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {roleLabels[member.role] ?? member.role} · Ур. {member.level} · HP{' '}
                              {Math.round(member.maxHp)}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold ${
                            checked ? 'text-sky-300' : 'text-slate-500'
                          }`}
                        >
                          {checked ? 'На борту' : 'Дома'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {boardingModal.capacity < 6 && (
                <div
                  data-testid="boarding-capacity-hint"
                  className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-100"
                >
                  Увеличьте десантный отсек корабля в космосе, чтобы брать до 6 бойцов
                </div>
              )}

              {stayingHomeCount > 0 && (
                <div className="text-[11px] text-slate-400">
                  На домашней планете останется бойцов: {stayingHomeCount} — они сохранятся в вашем городе.
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="boarding-cancel-btn"
                  onClick={() => setBoardingModal(null)}
                  className="flex-1 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  data-testid="boarding-confirm-btn"
                  onClick={handleConfirmBoardingLaunch}
                  className="flex-[1.6] rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg cursor-pointer"
                >
                  Взлететь ({selectedCount}/{boardingModal.capacity})
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
