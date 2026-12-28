import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Car,
  Check,
  Copy,
  Crosshair,
  Crown,
  Dna,
  Download,
  Eye,
  EyeOff,
  Flame,
  Handshake,
  HelpCircle,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer,
  Pause,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Skull,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Swords,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { readTouchControlsEnabled, writeTouchControlsEnabled } from '../core/touchControlsPref';
import {
  GRAPHICS_PRESETS,
  GraphicsSettings,
  readGraphicsSettings,
  writeGraphicsSettings,
} from '../core/graphicsSettings';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { TouchControlsOverlay } from './TouchControlsOverlay';
import {
  AMMO_RULES,
  AMMO_TYPES,
  AmmoInventory,
  AmmoType,
  getAmmoCountForWeapon,
  getAmmoRuleForWeapon,
  getAmmoTypeForWeapon,
} from '../core/ammoSystem';
import { BossAiState } from '../core/bossSystem';
import { CreatureSaveData, SquadCommand, SquadMemberRecord } from '../core/dnaContract';
import {
  CampResources,
  ERAS_CATALOG,
  EraIndex,
  EraResearchState,
  EraSubStage,
  canAdvanceEra,
  formatDurationMMSS,
  getEraDefinition,
  getEraTransitionDurationSeconds,
} from '../core/erasCatalog';
import {
  ALL_SQUAD_CLASSES,
  BATTERING_RAM_CRAFT_SECONDS,
  BATTERING_RAM_WOOD_COST,
  COMBAT_STANCE_LABELS,
  COMMANDER_COLOR_SWATCHES,
  ConquestChoice,
  FORMATION_LABELS,
  FactionCampState,
  FactionId,
  MAX_ALLY_LEVEL,
  MAX_COMMANDER_LEVEL,
  NEUTRAL_TRADE_OFFERS,
  PLAYABLE_SETTLEMENTS,
  PlayableSettlementId,
  RecruitQueueItem,
  SQUAD_CLASS_LABELS,
  SquadClass,
  SquadCombatStance,
  SquadFormation,
  TRIBE_MERCENARY_CATALOG,
  TacticalOrderState,
  TacticalPingKind,
  canSummonVassalLevy,
  computeAllyStats,
  computeTributePayout,
  computeVassalBonusSquadSlots,
  evaluateDiplomacyAccess,
  getAllyCarryCapacity,
  getAllyLevelUpgradeCost,
  getAllyMaxLevel,
  getAllyVisualTier,
  getSquadClassProfile,
  getSquadRankTitle,
  getSquadRecruitCost,
  getUnitTrainingDurationSeconds,
} from '../core/factionsSystem';
import { WEAPONS_BY_ID, WEAPONS_CATALOG } from '../core/partsCatalog';
import {
  ComputedCreatureMetrics,
  CoreStats,
  getEffectiveMaxStamina,
} from '../core/stats';
import {
  VEHICLE_BUILD_DURATION_SEC,
  VEHICLES_BY_ID,
  VehicleFleetState,
  VehicleId,
  canAffordCampCost,
  computeVehiclePerformance,
  evaluateVehicleAccess,
  formatResourceCostLabel,
} from '../core/vehiclesSystem';
import { VisionProfile } from '../core/visionSystem';
import { BiomeType } from '../three/terrain';
import {
  DEFAULT_MQTT_COOP_SETTINGS,
  MqttCoopSettings,
  MqttSettlementRecord,
} from '../net/mqttRoom';
import { MapMarkerEntity, WorldMapModal } from './WorldMapModal';
import { HudActionIcon, HudActionIconKind, ResourceIcon, ResourceIconKind } from './GameIcons';
import type { AdventureHudSnapshot } from '../three/adventureWorldLayer';
import type { AdventureResultStatus } from '../core/spaceBridge';

export interface CompassMarker {
  id: string;
  label: string;
  kind: 'own_camp' | 'neutral_camp' | 'hostile_camp' | 'captured_camp' | 'enemy' | 'boss';
  offsetPct: number;
  distance: number;
  color: string;
}

export interface LookedTargetInfo {
  title: string;
  subtitle?: string;
  hpPct?: number;
  interactKey?: string;
  color: string;
}

export interface FloatingDamage {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

export type GatherFocus = 'all' | 'food' | 'stone' | 'ore' | 'wood';

export const GATHER_FOCUS_OPTIONS: { id: GatherFocus; label: string; icon: ResourceIconKind }[] = [
  { id: 'all', label: 'Всё', icon: 'all' },
  { id: 'wood', label: 'Дерево', icon: 'wood' },
  { id: 'stone', label: 'Камень', icon: 'stone' },
  { id: 'ore', label: 'Руда', icon: 'ore' },
  { id: 'food', label: 'Еда', icon: 'food' },
];

export interface WorldHudSnapshot {
  hp: number;
  maxHp: number;
  foodHealBuffer?: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  thirst: number;
  waterReserve: number;
  fatigue: number;
  dnaPoints: number;
  stones: number;
  fruits: number;
  fish: number;
  pearls: number;
  ammo: AmmoInventory;
  campResources: CampResources;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  eraResearch?: EraResearchState | null;
  playerLevel: number;
  playerXp: number;
  playerNextXp: number;
  unspentStatPoints: number;
  timeOfDay: number;
  dayCount: number;
  currentBiome: BiomeType;
  playerX: number;
  playerZ: number;
  isSwimming: boolean;
  isUnderwater: boolean;
  isFlying: boolean;
  isGuarding: boolean;
  guardActiveSec?: number;
  guardCooldownSec?: number;
  onRampart: boolean;
  activeVehicleId: VehicleId | null;
  selectedVehicleId?: VehicleId | null;
  vehicles: VehicleFleetState;
  reconCamActive: boolean;
  pointerLocked: boolean;
  cursorFree: boolean;
  nearNest: boolean;
  nearSpaceport?: boolean;
  nearFactionId: FactionId | null;
  lookedTarget: LookedTargetInfo | null;
  contextHint: string | null;
  toast: string | null;
  squadCommand: SquadCommand;
  gatherFocus: GatherFocus;
  gatherMenuOpen: boolean;
  squadFormation: SquadFormation;
  squadCombatStance: SquadCombatStance;
  tacticalOrder?: TacticalOrderState | null;
  squadMembers: SquadMemberRecord[];
  recruitedCount: number;
  maxSquadSize: number;
  hasCityGuard?: boolean;
  cityGuardLevel?: number;
  cityGuardHp?: number;
  cityGuardMaxHp?: number;
  squadUnlockHint?: string;
  recruitableNearby: boolean;
  recruitQueue?: RecruitQueueItem[];
  hasBatteringRam: boolean;
  batteringRamEquipped?: boolean;
  batteringRamCraftRemaining?: number;
  batteringRamCarrierName: string | null;
  pendingConquestFactionId?: FactionId | null;
  meleeLevel: number;
  rangedLevel: number;
  equippedMeleeId: string;
  equippedRangedId: string;
  autoAimEnabled?: boolean;
  playerPoisonTimer?: number;
  playerStunTimer?: number;
  comboStep: 1 | 2 | 3;
  isAiming: boolean;
  hitmarkerActive: boolean;
  rearDanger: boolean;
  isRespawning?: boolean;
  respawnRemainingSec?: number;
  respawnTotalSec?: number;
  vision: VisionProfile;
  showVisionRing: boolean;
  cameraYawDeg: number;
  compassMarkers: CompassMarker[];
  mapEntities: MapMarkerEntity[];
  floatingDamages: FloatingDamage[];
  allyAlerts?: AllyOverheadAlertMarker[];
  factions: FactionCampState[];
  killsCount: number;
  gatheredCount: number;
  worldEscalationTier?: number;
  sleeping: boolean;
  coopResting?: boolean;
  activeBoss: {
    id: string;
    name: string;
    title: string;
    poiName?: string;
    dropPartLabel?: string;
    hp: number;
    maxHp: number;
    state: BossAiState;
    phase?: 1 | 2;
    telegraphWarning: string | null;
  } | null;
  activeRaid: {
    factionName: string;
    remainingRaiders: number;
    tacticLabel?: string;
    tacticColor?: string;
  } | null;
  activeWorldEvent?: {
    id: string;
    kind: string;
    title: string;
    shortLabel: string;
    objectiveHint: string;
    description: string;
    distanceMeters: number;
    remainingSec: number;
    progress: number;
    channelSec: number;
    inZone: boolean;
    dnaReward: number;
    trophyLabel: string;
    color: string;
    guardiansAlive: number;
  } | null;
  coopRoom: {
    code: string;
    settlementName: string;
    playerCount: number;
    maxPlayers?: number;
    brokerLabel?: string;
    pingMs?: number | null;
    isHost?: boolean;
    editingPeers?: string[];
    autoReviveSec?: number | null;
    status: string;
    chatMessages: { name: string; text: string; ts: number }[];
  } | null;
  coopMarkers?: CoopPlayerMarker[];
}

export interface CoopPlayerMarker {
  playerId: string;
  name: string;
  hp: number;
  maxHp: number;
  inEditor: boolean;
  isDowned: boolean;
  distance: number;
  onScreen: boolean;
  x: number;
  y: number;
  angleDeg: number;
}

export interface AllyOverheadAlertMarker {
  id: string;
  name: string;
  kind: 'low_hp' | 'starving' | 'hungry';
  hpPct: number;
  hunger: number;
  x: number;
  y: number;
}

interface GameHUDProps {
  save: CreatureSaveData;
  metrics: ComputedCreatureMetrics;
  hud: WorldHudSnapshot;
  gameState: 'playing' | 'paused' | 'gameover';
  campModalOpen: boolean;
  diplomacyFactionId: FactionId | null;
  conquestFaction: FactionCampState | null;
  mapOpen: boolean;
  vehicleMenuOpen: boolean;
  onSetVehicleMenuOpen: (open: boolean) => void;
  focusMode: boolean;
  isFullscreen: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleMap: () => void;
  onToggleFocusMode: () => void;
  onToggleFullscreen: () => void;
  onToggleCursorMode: () => void;
  autoAimEnabled?: boolean;
  onToggleAutoAim?: () => void;
  onCraftWoodAmmo: (ammoType: AmmoType) => void;
  onResupplyAmmoAtBase: (ammoType: AmmoType) => void;
  onResume: () => void;
  onRespawn: () => void;
  onOpenEditor: () => void;
  onBackToMenu: () => void;
  onExportJson: () => void;
  onSquadCommand: (cmd: SquadCommand) => void;
  onPressGather: () => void;
  onSelectGatherFocus: (focus: GatherFocus) => void;
  onCycleFormation: () => void;
  onToggleCombatStance: () => void;
  onIssueTacticalOrder: (kind: TacticalPingKind) => void;
  onCraftOrToggleBatteringRam: () => void;
  onRecruitAlly: (role?: SquadClass) => void;
  onUpgradeAlly: (allyId: string) => void;
  onUpgradeCityGuard: () => void;
  onSetCommanderColor: (hex: string) => void;
  onSleep: () => void;
  onDrinkReserve: () => void;
  onEatInventory: (kind: 'fruit' | 'fish') => void;
  onEatBestFood: () => void;
  onSelectWeapon: (category: 'melee' | 'ranged', weaponId: string) => void;
  onCycleMeleeWeapon: () => void;
  onTriggerInteract: () => void;
  onSpendStatPoint: (stat: keyof CoreStats) => void;
  onOpenCampModal: (open: boolean) => void;
  onAdvanceEra: () => void;
  onSelectVehicle: (vehicleId: VehicleId | null) => void;
  onRepairVehicle: (vehicleId: VehicleId) => void;
  onToggleReconCam: () => void;
  onOpenDiplomacy: (factionId: FactionId | null) => void;
  onFactionTrade: (offerId: string) => void;
  onFactionAlliance: (factionId: FactionId) => void;
  onFactionTribute: (factionId: FactionId) => void;
  onFactionHire: (factionId: FactionId, role: SquadClass) => void;
  onHireTribeMercenary: (factionId: FactionId) => void;
  onSummonVassalLevy: (factionId: FactionId) => void;
  onFactionAttack: (factionId: FactionId) => void;
  onConquestChoice: (factionId: FactionId, choice: ConquestChoice) => void;
  onOpenConquest?: (factionId: FactionId) => void;
  onCloseConquest: () => void;
  onDevAddDna: () => void;
  onDevAddResourcesXp: () => void;
  onDevSetEra: (era: EraIndex) => void;
  onDevToggleDayNight: () => void;
  onDevToggleVisionRing: () => void;
  onDevFinishQueues?: () => void;
  onDevTriggerDeath?: () => void;
  onDevSpawnWorldEvent?: () => void;
  onJumpFreeCamToBase?: () => void;
  onDevAdvanceEscalation?: () => void;
  onLaunchToStage3?: () => void;
  onDevTestAdventure?: () => void;
  onDevTestAdventureMode?: (
    mode: 'boss' | 'boss5' | 'fortress' | 'labyrinth' | 'ruins' | 'safari' | 'sky'
  ) => void;
  onOpenCoopModal: () => void;
  onLeaveCoop: () => void;
  onSendCoopChat: (text: string) => void;
  onShareSaveToRoom: () => void;
  homeSettlementId?: PlayableSettlementId;
  roomSettlements?: MqttSettlementRecord[];
  localPlayerId?: string | null;
  coopSettings?: MqttCoopSettings;
  onOpenSettlementPicker?: () => void;
  onUpdateCoopSettings?: (partial: Partial<MqttCoopSettings>) => void;
  onTouchJoystick?: (x: number, y: number) => void;
  onTouchLook?: (dx: number, dy: number) => void;
  onTouchAttack?: () => void;
  onTouchToggleAim?: () => void;
  onTouchShoot?: () => void;
  onTouchJump?: () => void;
  onTriggerGuard?: () => void;
  onTouchGuard?: (held: boolean) => void;
  onTouchRise?: (held: boolean) => void;
  graphicsSettings?: GraphicsSettings;
  onChangeGraphicsSettings?: (next: GraphicsSettings) => void;
  adventureHud?: AdventureHudSnapshot | null;
  isAdventureMode?: boolean;
  isLocalDevAdventure?: boolean;
  homeVisitActive?: boolean;
  onEvacuateAdventure?: (status?: AdventureResultStatus) => void;
  onExitLocalDevTest?: () => void;
  onReturnFromHomeVisit?: () => void;
}

function formatClock(timeOfDay: number): string {
  const totalMinutes = Math.floor((((timeOfDay % 1) + 1) % 1) * 24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  save,
  metrics,
  hud,
  gameState,
  campModalOpen,
  diplomacyFactionId,
  conquestFaction,
  mapOpen,
  vehicleMenuOpen,
  onSetVehicleMenuOpen,
  focusMode,
  isFullscreen,
  muted,
  onToggleMute,
  onTogglePause,
  onToggleMap,
  onToggleFocusMode,
  onToggleFullscreen,
  onToggleCursorMode,
  autoAimEnabled = true,
  onToggleAutoAim,
  onCraftWoodAmmo,
  onResupplyAmmoAtBase,
  onResume,
  onRespawn,
  onOpenEditor,
  onBackToMenu,
  onExportJson,
  onSquadCommand,
  onPressGather,
  onSelectGatherFocus: _onSelectGatherFocus,
  onCycleFormation,
  onToggleCombatStance,
  onIssueTacticalOrder,
  onCraftOrToggleBatteringRam,
  onRecruitAlly,
  onUpgradeAlly,
  onUpgradeCityGuard,
  onSetCommanderColor,
  onSleep,
  onDrinkReserve,
  onEatInventory,
  onEatBestFood,
  onSelectWeapon,
  onCycleMeleeWeapon,
  onTriggerInteract,
  onSpendStatPoint,
  onOpenCampModal,
  onAdvanceEra,
  onSelectVehicle,
  onRepairVehicle,
  onToggleReconCam,
  onOpenDiplomacy,
  onFactionTrade,
  onFactionAlliance,
  onFactionTribute,
  onFactionHire,
  onHireTribeMercenary,
  onSummonVassalLevy,
  onFactionAttack,
  onConquestChoice,
  onOpenConquest,
  onCloseConquest,
  onDevAddDna,
  onDevAddResourcesXp,
  onDevSetEra,
  onDevToggleDayNight,
  onDevToggleVisionRing,
  onDevFinishQueues,
  onDevTriggerDeath,
  onDevSpawnWorldEvent,
  onJumpFreeCamToBase,
  onDevAdvanceEscalation,
  onLaunchToStage3,
  onDevTestAdventure,
  onDevTestAdventureMode,
  onOpenCoopModal,
  onLeaveCoop,
  onSendCoopChat,
  onShareSaveToRoom,
  homeSettlementId = 'player',
  roomSettlements,
  localPlayerId = null,
  coopSettings = DEFAULT_MQTT_COOP_SETTINGS,
  onOpenSettlementPicker,
  onUpdateCoopSettings,
  onTouchJoystick,
  onTouchLook,
  onTouchAttack,
  onTouchToggleAim,
  onTouchJump,
  onTriggerGuard,
  onTouchGuard,
  onTouchRise,
  graphicsSettings: externalGraphicsSettings,
  onChangeGraphicsSettings,
  adventureHud = null,
  isAdventureMode = false,
  isLocalDevAdventure = false,
  homeVisitActive = false,
  onEvacuateAdventure,
  onExitLocalDevTest,
  onReturnFromHomeVisit,
}) => {
  const isAdventureUi = Boolean(isAdventureMode || adventureHud);
  const [devOpen, setDevOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [campTab, setCampTab] = useState<'era' | 'weapons' | 'squad'>('era');
  const [pauseHelpOpen, setPauseHelpOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [localGraphicsSettings, setLocalGraphicsSettings] = useState<GraphicsSettings>(() => readGraphicsSettings());
  const activeGraphicsSettings = externalGraphicsSettings ?? localGraphicsSettings;
  const handleGraphicsChange = (next: GraphicsSettings) => {
    const saved = writeGraphicsSettings(next);
    setLocalGraphicsSettings(saved);
    onChangeGraphicsSettings?.(saved);
  };
  const graphicsPresetShortLabel =
    activeGraphicsSettings.preset === 'custom'
      ? 'Свой'
      : GRAPHICS_PRESETS[activeGraphicsSettings.preset].label.split(' · ')[0];
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coopPanelOpen, setCoopPanelOpen] = useState(false);
  const [coopSettingsOpen, setCoopSettingsOpen] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);
  const [hireRole, setHireRole] = useState<SquadClass>('infantry');
  const [pendingConquestChoice, setPendingConquestChoice] = useState<ConquestChoice | null>(null);
  const [conquestClickShield, setConquestClickShield] = useState(false);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => readTouchControlsEnabled());
  const toggleTouchControls = () => {
    setTouchControlsEnabled((prev) => writeTouchControlsEnabled(!prev));
  };

  useEffect(() => {
    setPendingConquestChoice(null);
    if (!conquestFaction) {
      setConquestClickShield(false);
      return;
    }
    setConquestClickShield(true);
    const timer = window.setTimeout(() => setConquestClickShield(false), 650);
    return () => window.clearTimeout(timer);
  }, [conquestFaction?.id]);

  useEffect(() => {
    if (gameState !== 'paused') {
      setPauseHelpOpen(false);
    }
  }, [gameState]);

  const toggleDetailsPopover = () => {
    setDetailsOpen((prev) => {
      const next = !prev;
      if (next) {
        setCoopPanelOpen(false);
        setToolsOpen(false);
      }
      return next;
    });
  };

  const toggleCoopPopover = () => {
    setCoopPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setDetailsOpen(false);
        setToolsOpen(false);
      }
      return next;
    });
  };

  const toggleToolsPopover = () => {
    setToolsOpen((prev) => {
      const next = !prev;
      if (next) {
        setDetailsOpen(false);
        setCoopPanelOpen(false);
      }
      return next;
    });
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const effMaxStam = getEffectiveMaxStamina(hud.maxStamina, hud.fatigue);
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, effMaxStam)) * 100));
  const isNight = hud.timeOfDay < 0.23 || hud.timeOfDay > 0.78;
  const eraDef = getEraDefinition(hud.eraIndex);
  const eraCheck = canAdvanceEra(
    hud.eraIndex,
    metrics.core.intellect,
    hud.playerLevel,
    hud.campResources,
    metrics.derived.techBonus,
    {
      subStage: hud.eraSubStage,
      squadCount: hud.recruitedCount,
      physique: metrics.core.physique,
      leadership: metrics.core.leadership,
      agility: metrics.core.agility,
    }
  );
  const allEraResourcesMet = eraCheck.resourceChecks.every((rc) => rc.met);
  const recruitCost = getSquadRecruitCost(hireRole, hud.eraIndex);
  const queuedSquadCount = hud.recruitQueue?.length ?? 0;
  const canAffordRecruit =
    hud.recruitedCount + queuedSquadCount < hud.maxSquadSize &&
    hud.dnaPoints >= recruitCost.dna &&
    hud.campResources.wood >= recruitCost.wood &&
    hud.campResources.stone >= recruitCost.stone &&
    hud.campResources.ore >= recruitCost.ore;
  const vehicleStatuses = evaluateVehicleAccess(hud.eraIndex, metrics.core.intellect, hud.vehicles);
  const activeVehicleDef = hud.activeVehicleId ? VEHICLES_BY_ID[hud.activeVehicleId] : null;
  const activeVehicleState = hud.activeVehicleId ? hud.vehicles[hud.activeVehicleId] ?? null : null;
  const selectedVehicleDef = hud.selectedVehicleId ? VEHICLES_BY_ID[hud.selectedVehicleId] : null;
  const selectedVehicleStatus = hud.selectedVehicleId
    ? vehicleStatuses.find((vs) => vs.def.id === hud.selectedVehicleId) ?? null
    : null;
  const buildingVehicle = vehicleStatuses.find((vs) => vs.building) ?? null;

  const rangedWeapon = WEAPONS_BY_ID[hud.equippedRangedId] ?? WEAPONS_BY_ID['ranged_stone'];
  const currentAmmoType = getAmmoTypeForWeapon(rangedWeapon.id);
  const currentAmmoRule = getAmmoRuleForWeapon(rangedWeapon.id);
  const currentAmmoCount = getAmmoCountForWeapon(hud.ammo, rangedWeapon.id);
  const totalFoodCount = hud.fruits + hud.fish;
  const activeGatherOption =
    GATHER_FOCUS_OPTIONS.find((opt) => opt.id === hud.gatherFocus) ?? GATHER_FOCUS_OPTIONS[0];

  const activeDiplomacyFaction = diplomacyFactionId
    ? hud.factions.find((f) => f.id === diplomacyFactionId) ?? null
    : null;
  const hasSpeechMouth = save.parts.some((p) => p.partId === 'mouth_sapient');

  const commands: { id: SquadCommand; key: string; label: string }[] = [
    { id: 'follow', key: '1', label: 'За мной' },
    { id: 'attack', key: '2', label: 'Атака' },
    { id: 'gather', key: '3', label: 'Сбор' },
    { id: 'hold', key: '4', label: 'Стоп' },
    { id: 'heal', key: '5', label: 'Лечиться' },
  ];

  const statButtons: { key: keyof CoreStats; short: string }[] = [
    { key: 'physique', short: 'Тело' },
    { key: 'agility', short: 'Ловк' },
    { key: 'stamina', short: 'Вын' },
    { key: 'health', short: 'Здор' },
    { key: 'intellect', short: 'Инт' },
    { key: 'leadership', short: 'Лид' },
  ];

  const modalOpen =
    campModalOpen ||
    Boolean(activeDiplomacyFaction) ||
    Boolean(conquestFaction) ||
    mapOpen ||
    vehicleMenuOpen ||
    gameState !== 'playing';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Dynamic Vision Edge Vignette */}
      {hud.vision.vignetteIntensity > 0.02 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at 50% 50%, transparent 46%, rgba(4, 14, 22, ${hud.vision.vignetteIntensity}) 100%)`,
          }}
        />
      )}

      {/* Underwater Cyan Wash */}
      {hud.isUnderwater && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(16, 165, 175, ${0.18 - hud.vision.waterVisionPct * 0.001}) 28%, rgba(7, 68, 86, ${0.52 - hud.vision.waterVisionPct * 0.0025}) 100%)`,
          }}
        />
      )}

      {/* Low HP Vignette */}
      {hpPct < 30 && gameState === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 50% 50%, transparent 55%, rgba(185, 28, 28, 0.42) 100%)',
          }}
        />
      )}

      {/* Floating Damage Numbers + Overhead Ally Low-HP / Hunger Alert Badges */}
      {gameState === 'playing' && !modalOpen && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-15">
          {hud.floatingDamages.map((fd) => (
            <div
              key={fd.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 font-display text-sm font-extrabold drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
              style={{
                left: `${fd.x}px`,
                top: `${fd.y}px`,
                color: fd.color,
                opacity: fd.alpha,
              }}
            >
              {fd.text}
            </div>
          ))}
          {(hud.allyAlerts ?? []).map((al) => {
            const isLowHp = al.kind === 'low_hp';
            const isStarving = al.kind === 'starving';
            return (
              <div
                key={al.id}
                data-testid="ally-alert-badge"
                className={`absolute -translate-x-1/2 -translate-y-full flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-lg border whitespace-nowrap ${
                  isLowHp
                    ? 'bg-rose-950/92 text-rose-100 border-rose-400/70 animate-pulse'
                    : isStarving
                      ? 'bg-orange-950/92 text-orange-100 border-orange-400/75 animate-pulse'
                      : 'bg-amber-950/88 text-amber-100 border-amber-400/60'
                }`}
                style={{ left: `${al.x}px`, top: `${al.y}px` }}
              >
                {isLowHp ? (
                  <AlertTriangle className="w-3 h-3 text-rose-300 shrink-0" />
                ) : (
                  <ResourceIcon kind="food" size={11} />
                )}
                <span>
                  {al.name}: {isLowHp ? `Мало HP (${al.hpPct}%)` : isStarving ? 'Голодает!' : `Голоден (${al.hunger}%)`}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* CO-OP TEAMMATE OVERHEAD NAMEPLATES + MINI HP BARS + OFF-SCREEN DIRECTIONAL BEACONS */}
      {gameState === 'playing' && !modalOpen && hud.coopMarkers && hud.coopMarkers.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-15">
          {hud.coopMarkers.map((m) => {
            const hpPctAlly = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
            if (m.onScreen) {
              return (
                <div
                  key={m.playerId}
                  data-testid={`coop-ally-tag-${m.playerId}`}
                  className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
                  style={{ left: `${m.x}px`, top: `${m.y}px` }}
                >
                  <div
                    className={`rounded-lg px-2 py-0.5 border shadow-md backdrop-blur-[2px] flex items-center gap-1.5 ${
                      m.isDowned
                        ? 'bg-rose-950/90 border-rose-400/75 text-rose-100'
                        : m.inEditor
                          ? 'bg-slate-900/75 border-amber-300/60 text-amber-100'
                          : 'bg-[#071c23]/86 border-sky-400/55 text-sky-100'
                    }`}
                  >
                    <span className="text-[10px] font-bold whitespace-nowrap">{m.name}</span>
                    {m.inEditor && (
                      <span className="rounded bg-amber-400/25 border border-amber-300/40 px-1 text-[8px] font-bold text-amber-200 whitespace-nowrap">
                        В редакторе
                      </span>
                    )}
                    {m.isDowned && !m.inEditor && (
                      <span className="rounded bg-rose-500/35 px-1 text-[8px] font-bold text-rose-100 whitespace-nowrap">
                        Поднять [E]
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 w-16 h-1.5 rounded-full bg-black/65 border border-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        m.isDowned ? 'bg-rose-500' : m.inEditor ? 'bg-amber-300/70' : 'bg-sky-400'
                      }`}
                      style={{ width: `${hpPctAlly}%` }}
                    />
                  </div>
                </div>
              );
            }
            return (
              <div
                key={m.playerId}
                data-testid="coop-ally-beacon"
                className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-lg bg-[#071c23]/92 border border-sky-400/65 px-1.5 py-0.5 text-[10px] font-bold text-sky-100 shadow-lg"
                style={{ left: `${m.x}px`, top: `${m.y}px` }}
              >
                <span
                  className="inline-block text-sky-300 font-black leading-none"
                  style={{ transform: `rotate(${m.angleDeg}deg)` }}
                >
                  ➤
                </span>
                <span className="max-w-[72px] truncate">{m.name}</span>
                <span className="font-mono-num text-[9px] text-sky-300/90">{Math.round(m.distance)}м</span>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTLE NOTICE WHEN TEAMMATE IS IN 3D EDITOR */}
      {!focusMode && gameState === 'playing' && hud.coopRoom?.editingPeers && hud.coopRoom.editingPeers.length > 0 && (
        <div
          data-testid="coop-editing-notice"
          className="fixed top-[58px] left-1/2 -translate-x-1/2 z-20 rounded-xl bg-amber-950/85 border border-amber-300/45 px-3 py-1 text-[10px] font-semibold text-amber-100 shadow-lg flex items-center gap-1.5"
        >
          <Sparkles className="w-3 h-3 text-amber-300" />
          <span>
            {hud.coopRoom.editingPeers.length === 1
              ? `${hud.coopRoom.editingPeers[0]} настраивает существо…`
              : `${hud.coopRoom.editingPeers.join(', ')} настраивают существ…`}
          </span>
        </div>
      )}

      {/* ACTIVE ERA TRANSITION RESEARCH COUNTDOWN (compact top-center banner) */}
      {hud.eraResearch && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="era-research-hud"
          className="fixed top-[54px] left-1/2 -translate-x-1/2 z-20 rounded-xl bg-[#0a1e24]/92 border border-amber-400/55 px-3 py-1.5 text-[10px] text-amber-100 shadow-xl min-w-[210px] space-y-1"
        >
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="truncate max-w-[165px] inline-flex items-center gap-1">
              <HudActionIcon kind="clock" size={12} className="text-amber-300" />
              <span className="truncate">{hud.eraResearch.targetTitle}</span>
            </span>
            <span className="font-mono-num text-amber-300 shrink-0">
              {formatDurationMMSS(hud.eraResearch.remainingSeconds)}
            </span>
          </div>
          <div className="h-1 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    2,
                    ((hud.eraResearch.totalSeconds - hud.eraResearch.remainingSeconds) /
                      Math.max(1, hud.eraResearch.totalSeconds)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* RETICLE: dead-center (50%) during near-FPS aiming (RMB), elevated (42%) in hip-fire */}
      {gameState === 'playing' && !modalOpen && !hud.cursorFree && (
        <div
          data-testid="aim-reticle"
          className={`fixed left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center transition-[top] duration-150 ${
            hud.isAiming ? 'top-1/2' : 'top-[42%]'
          }`}
        >
          <div
            className={`relative flex items-center justify-center transition-all duration-150 ${
              hud.isAiming ? 'w-11 h-11' : 'w-4 h-4'
            }`}
          >
            {hud.isAiming ? (
              <div className="relative w-10 h-10 rounded-full border-2 border-amber-300/95 flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.55)]">
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-amber-200" />
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-amber-200" />
                <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 h-0.5 w-2 bg-amber-200" />
                <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 h-0.5 w-2 bg-amber-200" />
                <div className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_#fde047]" />
              </div>
            ) : (
              <div className="w-2 h-2 rounded-full border border-white/80 bg-white/40 shadow-[0_0_5px_rgba(0,0,0,0.9)]" />
            )}
            {hud.hitmarkerActive && (
              <div className="absolute inset-0 flex items-center justify-center text-rose-400 font-black text-base drop-shadow">
                ✕
              </div>
            )}
          </div>
          {hud.isAiming && (
            <div className="mt-1 rounded bg-black/65 border border-amber-300/40 px-1.5 py-0.2 text-[9px] font-bold text-amber-200 tracking-wide">
              ЛКМ · выстрел
            </div>
          )}

          {hud.lookedTarget && (
            <div
              data-testid="look-target-badge"
              className="absolute bottom-full mb-3 rounded-lg bg-[#08191e]/88 border border-white/15 px-2.5 py-1 text-center shadow-lg"
            >
              <div className="text-[11px] font-bold whitespace-nowrap" style={{ color: hud.lookedTarget.color }}>
                {hud.lookedTarget.title}
                {hud.lookedTarget.interactKey && (
                  <span className="ml-1.5 rounded bg-amber-400 px-1 py-0.2 text-[9px] text-slate-950 font-extrabold">
                    {hud.lookedTarget.interactKey}
                  </span>
                )}
              </div>
              {hud.lookedTarget.subtitle && (
                <div className="text-[9px] text-stone-300 whitespace-nowrap">{hud.lookedTarget.subtitle}</div>
              )}
              {hud.lookedTarget.hpPct !== undefined && (
                <div className="mt-1 h-1 w-24 mx-auto rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-rose-400"
                    style={{ width: `${Math.max(0, Math.min(100, hud.lookedTarget.hpPct))}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rear Attack Warning */}
      {hud.rearDanger && gameState === 'playing' && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 rounded-lg bg-rose-900/90 border border-rose-400/60 px-2.5 py-1 text-[11px] font-bold text-rose-100 flex items-center gap-1.5 shadow-lg">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
          <span>Со спины!</span>
        </div>
      )}

      {/* FREE MOUSE CURSOR MODE INDICATOR BANNER */}
      {hud.cursorFree && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="cursor-mode-banner"
          className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl bg-sky-950/92 border border-sky-400/55 px-3 py-1 text-[11px] font-semibold text-sky-100 shadow-lg"
        >
          <MousePointer className="w-3.5 h-3.5 text-sky-300" />
          <span>Режим курсора — можно выбирать мышью</span>
          <button
            type="button"
            onClick={onToggleCursorMode}
            className="rounded-md bg-sky-400 hover:bg-sky-300 px-2 py-0.5 text-[10px] font-bold text-slate-950 cursor-pointer"
          >
            Вернуть обзор [Alt]
          </button>
        </div>
      )}

      {/* NON-BLOCKING 30s LIVE-WORLD RESPAWN BANNER (FREE CAMERA + ERA/CAMP + SQUAD ORDERS) */}
      {hud.isRespawning && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="respawn-countdown-banner"
          className={`pointer-events-auto fixed ${
            hud.cursorFree ? 'top-24' : 'top-14'
          } left-1/2 -translate-x-1/2 z-30 w-[360px] sm:w-[456px] rounded-2xl bg-slate-950/86 backdrop-blur-md border border-rose-400/45 px-3.5 py-2.5 shadow-2xl space-y-2`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Skull className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-display font-bold text-xs sm:text-sm text-rose-100 truncate">
                Воскрешение вожака
              </span>
            </div>
            <span
              data-testid="respawn-countdown-timer"
              className="font-mono-num text-sm sm:text-base font-extrabold text-amber-300 shrink-0"
            >
              {formatDurationMMSS(Math.max(0, Math.ceil(hud.respawnRemainingSec ?? 0)))}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-150"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    (1 - (hud.respawnRemainingSec ?? 0) / Math.max(1, hud.respawnTotalSec ?? 30)) * 100
                  )
                )}%`,
              }}
            />
          </div>

          <div className="flex items-center gap-1.5">
            {onJumpFreeCamToBase && (
              <button
                type="button"
                data-testid="respawn-jump-base-btn"
                onClick={onJumpFreeCamToBase}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/15 px-2.5 py-1.5 text-[11px] font-bold text-stone-100 whitespace-nowrap cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                К базе [H]
              </button>
            )}
            <button
              type="button"
              data-testid="respawn-open-camp-btn"
              onClick={() => onOpenCampModal(true)}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 whitespace-nowrap cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              Эпоха и лагерь
            </button>
            <button
              type="button"
              data-testid="respawn-open-editor-btn"
              onClick={onOpenEditor}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/40 px-2.5 py-1.5 text-[11px] font-bold text-teal-100 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              Редактор
            </button>
          </div>

          <div className="text-[10px] text-stone-300/90 leading-snug text-center whitespace-nowrap">
            WASD полёт · Мышь обзор · Space/Shift высота · 1–8 / F1–F3 приказы
          </div>

          {hud.coopRoom && (
            <div className="text-[10px] font-semibold text-sky-300 text-center">
              Напарник может поднять вас раньше рядом с местом гибели [E]
            </div>
          )}
        </div>
      )}

      {/* PLANETARY ADVENTURE QUEST TRACKER, 3-PHASE SUPER-BOSS BAR & VICTORY BANNER */}
      {adventureHud && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="adventure-quest-hud"
          className="fixed top-2.5 left-1/2 -translate-x-1/2 z-20 w-[330px] sm:w-[440px] space-y-1.5 pointer-events-none"
        >
          <div className="rounded-xl bg-[#071822]/94 border border-sky-400/45 px-3 py-2 shadow-2xl">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-display font-extrabold text-sky-200 truncate">
                {adventureHud.planetTitle}
              </span>
              <span className="shrink-0 font-mono-num text-[10px] font-bold text-amber-200">
                {adventureHud.gravity.toFixed(2)}g · Ур.{adventureHud.difficulty}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-200">
              <span className="truncate font-semibold">{adventureHud.objectiveLabel}</span>
              <span className="shrink-0 font-mono-num text-[10px] text-sky-300">
                {adventureHud.objectiveProgress}/{adventureHud.objectiveTarget} · До корабля: {Math.round(adventureHud.distToDropship)}м
              </span>
            </div>
            {adventureHud.mechanicsTag && (
              <div className="mt-0.5 text-[9px] font-semibold text-sky-300/80 truncate">
                {adventureHud.mechanicsTag}
              </div>
            )}
          </div>

          {adventureHud.bossHud && (
            <div
              data-testid="adventure-boss-bar"
              className={`rounded-xl bg-[#180a0d]/95 border px-3 py-2 shadow-2xl ${
                adventureHud.bossHud.phase === 3
                  ? 'border-rose-400/95'
                  : adventureHud.bossHud.phase === 2
                    ? 'border-amber-400/85'
                    : 'border-rose-500/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] mb-0.5">
                <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200 truncate">
                  <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="truncate">{adventureHud.bossHud.name}</span>
                  <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-slate-950">
                    ФАЗА {adventureHud.bossHud.phase}/{adventureHud.bossHud.maxPhases}
                  </span>
                </span>
                <span className="shrink-0 font-mono-num tabular-nums text-[10px] font-bold text-rose-200">
                  {adventureHud.bossHud.hp} / {adventureHud.bossHud.maxHp}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1.5 text-[9px] text-rose-200/90 mb-1">
                <span className="truncate">{adventureHud.bossHud.roleBadgeRu}</span>
                {adventureHud.bossHud.meleeShieldActive && (
                  <span className="shrink-0 rounded bg-cyan-500/25 border border-cyan-300/60 px-1.5 py-0.5 text-[9px] font-extrabold text-cyan-100">
                    🛡 ЩИТ -40%
                  </span>
                )}
              </div>
              <div className="relative h-2.5 w-full rounded-full bg-black/65 overflow-hidden border border-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    adventureHud.bossHud.phase === 3
                      ? 'bg-rose-500'
                      : adventureHud.bossHud.phase === 2
                        ? 'bg-amber-500'
                        : 'bg-rose-600'
                  }`}
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        (adventureHud.bossHud.hp / Math.max(1, adventureHud.bossHud.maxHp)) * 100
                      )
                    )}%`,
                  }}
                />
                {adventureHud.bossHud.maxPhases === 2 && (
                  <span
                    aria-hidden="true"
                    data-testid="boss-phase-tick-50"
                    className="absolute top-0 bottom-0 left-[50%] w-[2px] bg-white/80"
                  />
                )}
                {adventureHud.bossHud.maxPhases >= 3 && (
                  <>
                    <span
                      aria-hidden="true"
                      data-testid="boss-phase-tick-33"
                      className="absolute top-0 bottom-0 left-[33.33%] w-[2px] bg-white/80"
                    />
                    <span
                      aria-hidden="true"
                      data-testid="boss-phase-tick-66"
                      className="absolute top-0 bottom-0 left-[66.66%] w-[2px] bg-white/80"
                    />
                  </>
                )}
              </div>
              {adventureHud.bossHud.warning && (
                <div
                  data-testid="adventure-boss-warning"
                  className="mt-1.5 rounded-lg bg-rose-600/95 border border-amber-300/70 px-2.5 py-1 text-center text-[11px] font-extrabold text-white shadow-md"
                >
                  {adventureHud.bossHud.warning}
                </div>
              )}
            </div>
          )}

          {adventureHud.safariWaveHud && (
            <div
              data-testid="adventure-safari-wave-hud"
              className="rounded-xl bg-[#1a1207]/94 border border-amber-400/55 px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="font-extrabold text-amber-200">
                Волна врагов #{adventureHud.safariWaveHud.waveNumber} · Осталось:{' '}
                <span className="font-mono-num text-rose-300">
                  {adventureHud.safariWaveHud.aliveCount}
                </span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-100/90 shrink-0">
                След. волна: {Math.max(0, Math.ceil(adventureHud.safariWaveHud.nextWaveInSec))}с
              </span>
            </div>
          )}

          {(hud.playerStunTimer ?? 0) > 0.05 && (
            <div
              data-testid="adventure-stun-badge"
              className="rounded-xl bg-amber-500/95 border border-yellow-200 px-3 py-1.5 text-center text-xs font-extrabold text-slate-950 shadow-2xl animate-pulse"
            >
              ⚡ ОГЛУШЁН · {(hud.playerStunTimer ?? 0).toFixed(1)}с
            </div>
          )}

          {adventureHud.objectiveCompleted && onEvacuateAdventure && (
            <div
              data-testid="adventure-victory-banner"
              className="pointer-events-auto rounded-xl bg-emerald-950/95 border border-emerald-400/75 px-3 py-2 shadow-2xl flex items-center justify-between gap-2"
            >
              <span className="text-[11px] font-extrabold text-emerald-200">
                Миссия выполнена! Вернитесь к кораблю [E]
              </span>
              <button
                type="button"
                data-testid="adventure-instant-orbit-btn"
                onClick={() => onEvacuateAdventure('victory')}
                className="rounded-lg bg-emerald-400 hover:bg-emerald-300 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer shrink-0"
              >
                На орбиту сейчас
              </button>
            </div>
          )}
        </div>
      )}

      {/* LABYRINTH FOG-OF-WAR MINIMAP (Adventure Labyrinth Only) */}
      {adventureHud?.labyrinthMinimap && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="adventure-labyrinth-minimap"
          className="fixed bottom-16 right-3 z-20 rounded-xl bg-[#07131c]/94 border border-sky-400/45 p-2 shadow-2xl pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2 text-[9px] font-bold text-sky-200 mb-1">
            <span>Карта лабиринта</span>
            <span className="font-mono-num text-amber-200">
              {adventureHud.labyrinthMinimap.exploredCount}/{adventureHud.labyrinthMinimap.totalOpenCells}
            </span>
          </div>
          <div
            className="grid gap-[1px] bg-slate-950 p-[2px] rounded-md border border-white/10"
            style={{
              gridTemplateColumns: `repeat(${adventureHud.labyrinthMinimap.gridSize}, 8px)`,
              gridTemplateRows: `repeat(${adventureHud.labyrinthMinimap.gridSize}, 8px)`,
            }}
          >
            {Array.from(adventureHud.labyrinthMinimap.cells).map((cell, idx) => {
              const gSize = adventureHud.labyrinthMinimap!.gridSize;
              const cx = idx % gSize;
              const rz = Math.floor(idx / gSize);
              const isPlayer =
                cx === adventureHud.labyrinthMinimap!.playerCol &&
                rz === adventureHud.labyrinthMinimap!.playerRow;
              let bg = 'bg-slate-950/90';
              if (cell === '#') bg = 'bg-slate-600/90';
              else if (cell === '.') bg = 'bg-sky-900/80';
              else if (cell === 'K') bg = 'bg-amber-400';
              else if (cell === 'V') bg = 'bg-cyan-400';
              else if (cell === 'D') bg = 'bg-emerald-400';
              return (
                <div
                  key={`${cx}_${rz}`}
                  className={`w-[8px] h-[8px] rounded-[1px] ${isPlayer ? 'bg-white ring-1 ring-rose-400' : bg}`}
                />
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between text-[8px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />Вы
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-sm bg-amber-400 inline-block" />Ключ
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-sm bg-cyan-400 inline-block" />Зал
            </span>
          </div>
        </div>
      )}

      {/* ACTIVE BOSS HEALTH BAR & DODGEABLE TELEGRAPH WARNING */}
      {hud.activeBoss && !hud.isRespawning && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="boss-health-bar"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-20 w-[330px] sm:w-[400px] space-y-1.5"
        >
          <div
            className={`rounded-xl bg-[#180a0d]/92 border px-3 py-2 shadow-2xl ${
              hud.activeBoss.phase === 2 ? 'border-amber-400/80' : 'border-rose-500/55'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200">
                <Skull className="w-3.5 h-3.5 text-rose-400" />
                {hud.activeBoss.name}
                {hud.activeBoss.phase === 2 && (
                  <span
                    data-testid="boss-phase-badge"
                    className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-slate-950"
                  >
                    ЯРОСТЬ II
                  </span>
                )}
              </span>
              <span className="font-mono-num tabular-nums text-[10px] text-rose-200">
                {Math.round(hud.activeBoss.hp)} / {hud.activeBoss.maxHp}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/60 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  hud.activeBoss.state === 'staggered'
                    ? 'bg-amber-400'
                    : hud.activeBoss.phase === 2
                      ? 'bg-orange-500'
                      : 'bg-rose-500'
                }`}
                style={{
                  width: `${Math.max(0, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                }}
              />
            </div>
            {hud.activeBoss.dropPartLabel && (
              <div className="mt-1 flex items-center justify-between text-[10px] text-amber-200/90">
                <span className="truncate">{hud.activeBoss.poiName ?? hud.activeBoss.title}</span>
                <span className="shrink-0 font-bold text-yellow-300">
                  ★ Трофей: {hud.activeBoss.dropPartLabel}
                </span>
              </div>
            )}
          </div>

          {hud.activeBoss.telegraphWarning && (
            <div
              data-testid="boss-telegraph-warning"
              className={`rounded-xl border px-3 py-1.5 text-center text-xs font-extrabold shadow-xl ${
                hud.activeBoss.state === 'staggered'
                  ? 'bg-amber-500/95 border-amber-200 text-slate-950'
                  : hud.activeBoss.state === 'telegraph_shockwave'
                    ? 'bg-purple-600/95 border-fuchsia-200 text-white animate-pulse'
                    : 'bg-rose-600/95 border-amber-300 text-white animate-pulse'
              }`}
            >
              {hud.activeBoss.telegraphWarning}
            </div>
          )}
        </div>
      )}

      {/* ACTIVE AI TRIBE RAID WARNING BANNER */}
      {!isAdventureUi && hud.activeRaid && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="raid-alert-banner"
          className="fixed top-28 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-rose-950/92 border px-3.5 py-1.5 text-xs font-bold text-rose-100 shadow-xl flex items-center gap-2"
          style={{ borderColor: hud.activeRaid.tacticColor ?? 'rgba(251, 113, 133, 0.6)' }}
        >
          <Flame className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {hud.activeRaid.tacticLabel ?? 'Набег'} «{hud.activeRaid.factionName}» · Врагов:{' '}
            <span className="font-mono-num tabular-nums">{hud.activeRaid.remainingRaiders}</span>
          </span>
        </div>
      )}

      {/* ACTIVE DYNAMIC WORLD EVENT BANNER (with clear description & live capture countdown) */}
      {!isAdventureUi && hud.activeWorldEvent && !hud.activeBoss && !hud.isRespawning && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="world-event-banner"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-20 w-[330px] sm:w-[400px] rounded-xl bg-[#07181d]/94 border px-3.5 py-2 shadow-xl"
          style={{ borderColor: `${hud.activeWorldEvent.color}aa` }}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200 truncate">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: hud.activeWorldEvent.color }} />
              <span className="truncate">{hud.activeWorldEvent.title}</span>
            </span>
            <span className="shrink-0 font-mono-num tabular-nums text-[11px] font-bold text-stone-100">
              {hud.activeWorldEvent.distanceMeters}м · {formatDurationMMSS(hud.activeWorldEvent.remainingSec)}
            </span>
          </div>
          <p
            data-testid="world-event-description"
            className="mt-1 text-[10.5px] leading-snug text-stone-200/95"
          >
            {hud.activeWorldEvent.description}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px]">
            <span className={hud.activeWorldEvent.inZone ? 'font-bold text-emerald-300' : 'text-stone-300'}>
              {hud.activeWorldEvent.channelSec > 0 ? (
                <>
                  {hud.activeWorldEvent.inZone ? 'В зоне · ' : ''}
                  Удержание:{' '}
                  <span className="font-mono-num tabular-nums font-bold text-white">
                    {Math.min(
                      hud.activeWorldEvent.channelSec,
                      hud.activeWorldEvent.progress * hud.activeWorldEvent.channelSec
                    ).toFixed(1)}
                    /{hud.activeWorldEvent.channelSec}с
                  </span>
                  {hud.activeWorldEvent.guardiansAlive > 0 ? ` · Охрана: ${hud.activeWorldEvent.guardiansAlive}` : ''}
                </>
              ) : (
                hud.activeWorldEvent.objectiveHint
              )}
            </span>
            <span className="shrink-0 font-mono-num tabular-nums font-bold text-amber-300">
              +{hud.activeWorldEvent.dnaReward} ДНК
            </span>
          </div>
          {(hud.activeWorldEvent.channelSec > 0 || hud.activeWorldEvent.progress > 0.01) && (
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-black/60 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${Math.min(100, Math.round(hud.activeWorldEvent.progress * 100))}%`,
                  backgroundColor: hud.activeWorldEvent.inZone ? '#34d399' : hud.activeWorldEvent.color,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* FALLEN MAIN HALL PENDING CONQUEST RECOVERY BANNER */}
      {!isAdventureUi && hud.pendingConquestFactionId && !conquestFaction && gameState === 'playing' && !modalOpen && (() => {
        const pendingFac = hud.factions.find((f) => f.id === hud.pendingConquestFactionId);
        if (!pendingFac) return null;
        return (
          <button
            type="button"
            data-testid="pending-conquest-banner"
            onClick={() => onOpenConquest?.(pendingFac.id)}
            className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-100 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-2xl flex items-center gap-2 cursor-pointer animate-pulse"
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>Главное здание «{pendingFac.name}» разрушено — выбрать судьбу поселения!</span>
          </button>
        );
      })()}

      {/* Sleep dusk veil (Solo time-skip) OR Non-blocking Real-Time Co-op Rest Banner */}
      {hud.sleeping && (
        <div className="fixed inset-0 bg-[#07141b]/70 flex items-center justify-center">
          <div className="rounded-xl bg-[#0e242a] border border-teal-400/35 px-5 py-2.5 text-teal-100 font-display text-base">
            Отдых...
          </div>
        </div>
      )}
      {hud.coopResting && !hud.sleeping && gameState === 'playing' && (
        <div
          data-testid="coop-rest-banner"
          className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-25 flex items-center gap-2.5 rounded-xl bg-[#0b2329]/92 border border-teal-400/45 px-3.5 py-2 text-xs text-teal-100 shadow-xl"
        >
          <Moon className="w-4 h-4 text-teal-300 shrink-0 animate-pulse" />
          <span>Отдых в реальном времени (время мира идёт дальше)</span>
          <button
            type="button"
            onClick={onSleep}
            className="rounded-lg bg-teal-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-teal-300 cursor-pointer"
          >
            Встать [R]
          </button>
        </div>
      )}

      {/* SLIM TOP-LEFT VITALS PANEL (Responsive width for Android Phone & Tablet) */}
      <div className="pointer-events-auto fixed top-2.5 left-2.5 sm:top-3 sm:left-3 w-[144px] sm:w-[186px] rounded-xl bg-[#0a1e24]/85 border border-white/15 p-1.5 sm:p-2 text-stone-100 shadow-lg">
        <div className="space-y-1.5">
          <div>
            <div className="flex justify-between text-[10px] font-semibold">
              <span className="text-emerald-300 flex items-center gap-1">
                HP
                {(hud.foodHealBuffer ?? 0) > 0.5 && hud.hp < hud.maxHp - 0.5 && (
                  <span
                    data-testid="hud-food-regen-badge"
                    className="text-[9px] font-mono-num text-lime-300 animate-pulse"
                    title="Плавное восстановление здоровья от еды"
                  >
                    +{Math.ceil(hud.foodHealBuffer ?? 0)}
                  </span>
                )}
              </span>
              <span className="font-mono-num text-stone-200">{Math.round(hud.hp)}/{Math.round(hud.maxHp)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5 relative">
              <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${hpPct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[10px] font-semibold">
              <span className="text-amber-300">Сил</span>
              <span className="font-mono-num text-stone-200">{Math.round(hud.stamina)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
              <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${stamPct}%` }} />
            </div>
          </div>
          {/* Slim Level & XP bar directly under Stamina */}
          <div data-testid="hud-xp-bar">
            <div className="flex justify-between text-[9px] font-semibold leading-tight">
              <span className="text-sky-300">Лвл {hud.playerLevel}</span>
              <span className="font-mono-num text-stone-400">
                {Math.round(hud.playerXp)}/{Math.round(hud.playerNextXp)}
              </span>
            </div>
            <div className="h-1 rounded-full bg-white/10 overflow-hidden mt-0.5">
              <div
                className="h-full rounded-full bg-sky-400 transition-all"
                style={{
                  width: `${Math.max(0, Math.min(100, (hud.playerXp / Math.max(1, hud.playerNextXp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {!focusMode && (
          <>
            {!isAdventureUi && (
              <div
                data-testid="hud-survival-needs-row"
                className="mt-2 grid grid-cols-3 gap-1 text-[9px] font-mono-num text-center"
              >
                <button
                  type="button"
                  onClick={onEatBestFood}
                  title="Голод — поесть (C)"
                  className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-orange-300 cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <ResourceIcon kind="food" size={11} />
                  <span>{Math.round(hud.hunger)}%</span>
                </button>
                <button
                  type="button"
                  onClick={onDrinkReserve}
                  title="Жажда — попить"
                  className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-sky-300 cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                  <span>{Math.round(hud.thirst)}%</span>
                </button>
                <button
                  type="button"
                  onClick={onSleep}
                  title="Бодрость — сон (R)"
                  className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-violet-300 cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <HudActionIcon kind="star" size={10} className="text-violet-300" />
                  <span>{Math.round(100 - hud.fatigue)}%</span>
                </button>
              </div>
            )}

            {/* Quick Action Row: Eat [C] + Sleep [R] (Sleep hidden in Adventure Mode) */}
            <div className={`mt-1.5 grid ${isAdventureUi ? 'grid-cols-1' : 'grid-cols-2'} gap-1`}>
              <button
                type="button"
                data-testid="hud-eat-heal-btn"
                onClick={onEatBestFood}
                title="Поесть / лечение (C)"
                className={`rounded-lg border px-1.5 py-1 text-[10px] font-bold flex items-center justify-between transition cursor-pointer ${
                  totalFoodCount <= 0
                    ? 'bg-white/5 border-white/10 text-stone-400 hover:bg-white/10'
                    : (hud.foodHealBuffer ?? 0) > 0.5
                      ? 'bg-lime-500/24 border-lime-300/55 text-lime-100 hover:bg-lime-500/35'
                      : hpPct < 85 || hud.hunger < 65
                        ? 'bg-emerald-500/28 border-emerald-300/60 text-emerald-100 hover:bg-emerald-500/40'
                        : 'bg-emerald-500/16 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/28'
                }`}
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <ResourceIcon kind="food" size={11} />
                  <span>[C]</span>
                </span>
                <span className="font-mono-num text-[9px]">{totalFoodCount}</span>
              </button>

              {!isAdventureUi && (
                <button
                  type="button"
                  data-testid="hud-sleep-btn"
                  onClick={onSleep}
                  title="Сон / отдых (R)"
                  className={`rounded-lg border px-1.5 py-1 text-[10px] font-bold flex items-center justify-between transition cursor-pointer ${
                    hud.fatigue > 60
                      ? 'bg-indigo-500/30 border-indigo-300/60 text-indigo-100 hover:bg-indigo-500/40'
                      : 'bg-indigo-500/16 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/28'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    <Moon className="w-3 h-3 text-indigo-300 shrink-0" />
                    <span>Сон</span>
                  </span>
                  <span className="font-mono-num text-[9px] text-indigo-200">[R]</span>
                </button>
              )}
            </div>

            {/* 1s Full Invulnerability Shield [X] with 6s Cooldown */}
            {(() => {
              const gActive = hud.guardActiveSec ?? (hud.isGuarding ? 1 : 0);
              const gCd = hud.guardCooldownSec ?? 0;
              const isInvuln = gActive > 0.02 || hud.isGuarding;
              const isCooling = !isInvuln && gCd > 0.05;
              return (
                <button
                  type="button"
                  data-testid="hud-guard-badge"
                  data-active={isInvuln ? 'true' : 'false'}
                  data-cooldown={isCooling ? 'true' : 'false'}
                  disabled={isCooling || isInvuln}
                  onClick={() => onTriggerGuard?.()}
                  title="Защита (X): полная неуязвимость 1 сек · перезарядка 6 сек"
                  className={`mt-1 w-full rounded-lg border px-2 py-0.5 text-[10px] font-bold flex items-center justify-between transition ${
                    isInvuln
                      ? 'bg-sky-500/40 border-sky-300 text-sky-50 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                      : isCooling
                        ? 'bg-white/5 border-white/10 text-stone-400 cursor-not-allowed'
                        : 'bg-sky-500/14 border-sky-400/35 text-sky-100 hover:bg-sky-500/25 cursor-pointer'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <HudActionIcon
                      kind="shield"
                      size={12}
                      className={isInvuln ? 'text-white' : isCooling ? 'text-stone-500' : 'text-sky-300'}
                    />
                    {isInvuln ? 'НЕУЯЗВИМ!' : 'Защита [X]'}
                  </span>
                  <span className="font-mono-num text-[9px] text-sky-300">
                    {isInvuln ? `${gActive.toFixed(1)}с` : isCooling ? `КД ${gCd.toFixed(1)}с` : '1с'}
                  </span>
                </button>
              );
            })()}

            {((hud.playerPoisonTimer ?? 0) > 0.05 || (hud.playerStunTimer ?? 0) > 0.05) && (
              <div className="mt-1 flex flex-col gap-1">
                {(hud.playerStunTimer ?? 0) > 0.05 && (
                  <div
                    data-testid="player-stun-badge"
                    className="w-full rounded-lg bg-amber-500/30 border border-amber-300/70 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 flex items-center justify-between animate-pulse"
                  >
                    <span>Оглушение!</span>
                    <span className="font-mono-num">{(hud.playerStunTimer ?? 0).toFixed(1)}с</span>
                  </div>
                )}
                {(hud.playerPoisonTimer ?? 0) > 0.05 && (
                  <div
                    data-testid="player-poison-badge"
                    className="w-full rounded-lg bg-emerald-600/35 border border-emerald-400/70 px-2 py-0.5 text-[10px] font-extrabold text-emerald-100 flex items-center justify-between"
                  >
                    <span>Отравление</span>
                    <span className="font-mono-num">{Math.ceil(hud.playerPoisonTimer ?? 0)}с</span>
                  </div>
                )}
              </div>
            )}

            {hud.unspentStatPoints > 0 && (
              <div className="mt-1.5 rounded-lg bg-amber-500/15 border border-amber-400/35 px-1.5 py-1">
                <div className="flex items-center justify-between text-[9px] font-bold text-amber-300 mb-1">
                  <span>Ур.{hud.playerLevel} · +{hud.unspentStatPoints} очк.</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {statButtons.map((sb) => (
                    <button
                      key={sb.key}
                      type="button"
                      onClick={() => onSpendStatPoint(sb.key)}
                      className="rounded bg-amber-400/20 hover:bg-amber-400/35 px-1 py-0.5 text-[9px] font-semibold text-amber-100 cursor-pointer"
                    >
                      +{sb.short}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* MINIMAL SINGLE-ROW TOP-RIGHT BAR: DNA chip + Co-op micro-chip + Map + Cursor + Tools + Pause */}
      <div
        data-testid="hud-top-right-bar"
        className="pointer-events-auto fixed top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 flex items-center gap-0.5 sm:gap-1 flex-wrap justify-end max-w-[calc(100vw-164px)] sm:max-w-none"
      >
        {/* Home Planet Visit: compact return-to-orbit action */}
        {homeVisitActive && onReturnFromHomeVisit && (
          <button
            type="button"
            data-testid="home-visit-orbit-btn"
            onClick={onReturnFromHomeVisit}
            className="flex items-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 border border-white/40 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 shadow-lg cursor-pointer transition"
          >
            <Rocket className="w-3.5 h-3.5 shrink-0" />
            <span>Вернуться на орбиту (Этап 3)</span>
          </button>
        )}

        {/* Planetary Adventure: quick orbital evacuation */}
        {adventureHud && onEvacuateAdventure && (
          <button
            type="button"
            data-testid="adventure-evac-btn"
            onClick={() => onEvacuateAdventure(adventureHud.objectiveCompleted ? 'victory' : 'evacuated')}
            className="flex items-center gap-1 rounded-xl bg-sky-950/92 hover:bg-sky-900 border border-sky-400/60 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-100 shadow-lg cursor-pointer transition"
          >
            <Rocket className="w-3.5 h-3.5 shrink-0 text-sky-300" />
            <span>{adventureHud.objectiveCompleted ? 'На орбиту (Победа)' : 'Эвакуация'}</span>
          </button>
        )}

        {adventureHud && isLocalDevAdventure && onExitLocalDevTest && (
          <button
            type="button"
            data-testid="adventure-dev-exit-btn"
            onClick={onExitLocalDevTest}
            className="rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/50 px-2 py-1.5 text-[11px] font-bold text-amber-100 shadow-lg cursor-pointer transition"
          >
            Домой (Тест)
          </button>
        )}

        {/* Compact DNA chip -> Click to expand Time, Biome, Era, Vision & Resources */}
        {!focusMode && !isAdventureUi && (
          <button
            type="button"
            data-testid="hud-details-toggle"
            onClick={toggleDetailsPopover}
            aria-label="Сводка: ДНК, время, эпоха и ресурсы"
            title="Сводка (время, эпоха, ресурсы, биом, обзор)"
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 shadow-lg cursor-pointer transition ${
              detailsOpen
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#0a1e24]/88 border-white/15 hover:border-amber-300/50 text-amber-300'
            }`}
          >
            <Dna className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono-num text-[11px] font-bold">{hud.dnaPoints}</span>
          </button>
        )}

        {/* Co-op Micro-Chip (when in a room) OR Compact Co-op Icon (when solo) */}
        {!focusMode && !isAdventureUi && hud.coopRoom ? (
          <button
            type="button"
            data-testid="coop-hud-pill"
            onClick={toggleCoopPopover}
            aria-label={`Комната кооператива #${hud.coopRoom.code}`}
            title={`Комната #${hud.coopRoom.code} · Настройки, поселения, ссылка и чат`}
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold shadow-lg cursor-pointer transition ${
              coopPanelOpen
                ? 'bg-sky-400 text-slate-950 border-sky-200'
                : 'bg-sky-950/92 border-sky-400/50 hover:border-sky-300 text-sky-100'
            }`}
          >
            {hud.coopRoom.isHost ? (
              <Crown className={`w-3.5 h-3.5 shrink-0 ${coopPanelOpen ? 'text-slate-950' : 'text-amber-300'}`} />
            ) : (
              <Users className={`w-3.5 h-3.5 shrink-0 ${coopPanelOpen ? 'text-slate-950' : 'text-sky-300'}`} />
            )}
            <span className={`font-mono-num ${coopPanelOpen ? 'text-slate-950' : 'text-amber-300'}`}>
              #{hud.coopRoom.code}
            </span>
            <span className={coopPanelOpen ? 'text-slate-900/50' : 'text-white/30'}>·</span>
            <span className="font-mono-num">{hud.coopRoom.playerCount}</span>
          </button>
        ) : (
          !focusMode && !isAdventureUi && (
            <button
              type="button"
              data-testid="hud-open-coop-btn"
              onClick={onOpenCoopModal}
              aria-label="Онлайн кооператив"
              title="Онлайн кооператив (создать или войти в комнату)"
              className="rounded-xl bg-[#0a1e24]/88 border border-sky-400/35 hover:bg-sky-950/90 p-1.5 text-sky-200 shadow-lg cursor-pointer transition"
            >
              <Users className="w-3.5 h-3.5" />
            </button>
          )
        )}

        {/* Map Icon Button (M) */}
        {!focusMode && !isAdventureUi && (
          <button
            type="button"
            data-testid="map-toggle-btn"
            onClick={onToggleMap}
            aria-label="Карта острова (M)"
            title="Карта острова (M)"
            className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
              mapOpen
                ? 'bg-teal-400 text-slate-950 border-teal-200'
                : 'bg-[#0a1e24]/88 border-white/15 text-teal-200 hover:bg-[#13323b]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Mouse Cursor Icon Toggle (Alt) */}
        <button
          type="button"
          data-testid="cursor-mode-btn"
          onClick={onToggleCursorMode}
          aria-label={hud.cursorFree ? 'Вернуть обзор камерой (Alt)' : 'Вызвать курсор мыши (Alt)'}
          title={hud.cursorFree ? 'Курсор ВКЛ — нажмите Alt для камеры' : 'Курсор мыши (Alt)'}
          className={`hidden sm:inline-flex rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
            hud.cursorFree
              ? 'bg-sky-400 text-slate-950 border-sky-200'
              : 'bg-[#0a1e24]/88 border-white/15 text-sky-200 hover:bg-[#13323b]'
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
        </button>

        {/* Direct In-Game Fullscreen Shortcut Icon Button */}
        <button
          type="button"
          data-testid="hud-fullscreen-btn"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'Полный экран'}
          title={isFullscreen ? 'Свернуть из полного экрана' : 'Полный экран'}
          className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
            isFullscreen
              ? 'bg-sky-400 text-slate-950 border-sky-200'
              : 'bg-[#0a1e24]/88 border-white/15 text-sky-200 hover:bg-[#13323b]'
          }`}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        {/* Restore HUD button when Focus Mode is active, otherwise compact Tools Menu icon */}
        {focusMode ? (
          <button
            type="button"
            data-testid="focus-mode-btn"
            onClick={onToggleFocusMode}
            aria-label="Показать интерфейс (H)"
            title="Показать интерфейс (H)"
            className="rounded-xl bg-amber-400 text-slate-950 border border-amber-200 p-1.5 shadow-lg cursor-pointer transition"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            data-testid="hud-tools-toggle"
            onClick={toggleToolsPopover}
            aria-label="Настройки экрана, звук, фокус и инструменты"
            title="Инструменты (Фокус, экран, звук, редактор, Dev)"
            className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
              toolsOpen
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#0a1e24]/88 border-white/15 text-stone-200 hover:bg-[#13323b]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePause}
          aria-label="Пауза"
          title="Пауза (Esc)"
          className="rounded-xl bg-[#0a1e24]/88 border border-white/15 p-1.5 text-stone-100 hover:bg-[#13323b] shadow-lg cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* SLIM DNA POPOVER (opens when clicking DNA chip) */}
      {detailsOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="hud-details-popover"
          className="pointer-events-auto fixed top-12 right-3 z-30 w-[236px] rounded-xl bg-[#0a1e24]/96 border border-white/15 p-2.5 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-bold text-amber-300 truncate">{save.species}</span>
            <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Закрыть" className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-white/5 px-2 py-1 text-[10px]">
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-stone-100">
              {isNight ? <Moon className="w-3 h-3 text-indigo-300" /> : <Sun className="w-3 h-3 text-amber-300" />}
              {formatClock(hud.timeOfDay)} · Д.{hud.dayCount}
            </span>
            <span className="font-bold text-teal-300">Эп.{hud.eraIndex}</span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[10px] font-mono-num">
            <span title="Дерево" className="inline-flex items-center gap-1"><ResourceIcon kind="wood" size={12} /> {hud.campResources.wood}</span>
            <span title="Камень" className="inline-flex items-center gap-1"><ResourceIcon kind="stone" size={12} /> {hud.campResources.stone}</span>
            <span title="Руда" className="inline-flex items-center gap-1"><ResourceIcon kind="ore" size={12} /> {hud.campResources.ore}</span>
            <span title="Жемчуг" className="inline-flex items-center gap-1"><ResourceIcon kind="pearls" size={12} /> {hud.pearls}</span>
            <span title="Плоды" className="inline-flex items-center gap-1"><ResourceIcon kind="food" size={12} /> {hud.fruits}</span>
            <span title="Рыба" className="inline-flex items-center gap-1"><ResourceIcon kind="fish" size={12} /> {hud.fish}</span>
          </div>

          {(hud.worldEscalationTier ?? 0) > 0 && (
            <div
              data-testid="world-escalation-badge"
              className="flex items-center justify-between rounded-lg bg-rose-500/15 border border-rose-400/30 px-2 py-1 text-[10px] font-bold text-rose-200"
            >
              <span>Усиление мира</span>
              <span className="font-mono-num text-amber-300">
                +{(hud.worldEscalationTier ?? 0) * 20}%
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="dna-popover-camp-btn"
              onClick={() => {
                setDetailsOpen(false);
                onOpenCampModal(true);
              }}
              className="flex items-center justify-center gap-1 rounded-lg bg-teal-500/22 hover:bg-teal-500/35 border border-teal-400/40 py-1.5 text-[11px] font-bold text-teal-100 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-300" />
              <span>Лагерь</span>
            </button>
            <button
              type="button"
              data-testid="dna-popover-editor-btn"
              onClick={() => {
                setDetailsOpen(false);
                onOpenEditor();
              }}
              className="flex items-center justify-center gap-1 rounded-lg bg-amber-400/22 hover:bg-amber-400/35 border border-amber-300/45 py-1.5 text-[11px] font-bold text-amber-100 cursor-pointer"
            >
              <Dna className="w-3.5 h-3.5 text-amber-300" />
              <span>Редактор</span>
            </button>
          </div>
        </div>
      )}

      {/* CO-OP ROOM, SETTLEMENTS & SETTINGS POPOVER (opens when clicking compact #XX pill) */}
      {coopPanelOpen && hud.coopRoom && !focusMode && gameState === 'playing' && (
        <div
          data-testid="coop-room-popover"
          className="pointer-events-auto fixed top-12 right-3 z-30 w-[300px] max-h-[calc(100vh-64px)] overflow-y-auto rounded-xl bg-[#0a1e24]/96 border border-sky-400/45 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div>
              <div className="font-bold text-sky-200 flex items-center gap-1.5">
                {hud.coopRoom.isHost ? (
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-sky-300" />
                )}
                Комната <span className="font-mono-num text-amber-300">#{hud.coopRoom.code}</span>
                {hud.coopRoom.isHost && (
                  <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[9px] text-amber-200">Хост</span>
                )}
              </div>
              <div className="text-[10px] text-stone-400">
                {hud.coopRoom.playerCount}/{hud.coopRoom.maxPlayers ?? 4} · {hud.coopRoom.brokerLabel ?? 'MQTT'}
                {hud.coopRoom.pingMs != null ? ` · ${hud.coopRoom.pingMs} мс` : ''} · {hud.coopRoom.status}
              </div>
            </div>
            <button type="button" onClick={() => setCoopPanelOpen(false)} aria-label="Закрыть панель кооператива" className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              data-testid="coop-copy-link-btn"
              onClick={() => {
                const url = `${window.location.origin}${window.location.pathname}?room=${hud.coopRoom?.code}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopiedRoomLink(true);
                window.setTimeout(() => setCopiedRoomLink(false), 1800);
              }}
              className="rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 py-1 text-[10px] font-bold text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              {copiedRoomLink ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              <span>{copiedRoomLink ? 'Готово' : 'Ссылка'}</span>
            </button>
            {onOpenSettlementPicker && (
              <button
                type="button"
                data-testid="coop-change-settlement-btn"
                onClick={() => {
                  setCoopPanelOpen(false);
                  onOpenSettlementPicker();
                }}
                title="Выбрать другое поселение на миникарте (заменить бота)"
                className="rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/35 py-1 text-[10px] font-bold text-teal-200 flex items-center justify-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>База</span>
              </button>
            )}
            <button
              type="button"
              onClick={onShareSaveToRoom}
              title="Отправить текущее состояние мира всем в комнате"
              className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 py-1 text-[10px] font-bold text-amber-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Синхр.</span>
            </button>
          </div>

          {/* Active Settlements & Owners Overview */}
          {roomSettlements && (
            <div className="rounded-lg bg-black/25 border border-white/10 p-2 space-y-1">
              <div className="text-[9px] font-bold uppercase tracking-wide text-stone-400">
                Поселения на карте
              </div>
              <div className="space-y-1">
                {PLAYABLE_SETTLEMENTS.map((slot) => {
                  const rec = roomSettlements.find((r) => r.id === slot.id);
                  const isMine = slot.id === homeSettlementId;
                  const isHuman = Boolean(rec?.ownerId);
                  return (
                    <div
                      key={slot.id}
                      className={`flex items-center justify-between rounded px-1.5 py-0.5 text-[10px] ${
                        isMine
                          ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/30'
                          : isHuman
                            ? 'bg-sky-500/15 text-sky-200 border border-sky-400/25'
                            : 'text-stone-400'
                      }`}
                    >
                      <span className="truncate font-semibold inline-flex items-center gap-1">
                        {isMine ? (
                          <HudActionIcon kind="star" size={11} className="text-emerald-300" />
                        ) : isHuman ? (
                          <HudActionIcon kind="crown" size={11} className="text-sky-300" />
                        ) : (
                          <span>•</span>
                        )}
                        <span className="truncate">{slot.name}</span>
                      </span>
                      <span className="shrink-0 font-mono-num text-[9px] ml-2">
                        {isHuman && rec ? `${rec.ownerName} · Эп.${rec.eraIndex}` : 'Бот'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CO-OP SETTINGS SECTION */}
          <div
            data-testid="hud-coop-settings"
            className="rounded-lg bg-black/25 border border-white/10 p-2 space-y-1.5"
          >
            <button
              type="button"
              onClick={() => setCoopSettingsOpen((o) => !o)}
              className="w-full flex items-center justify-between text-[10px] font-bold text-sky-200 cursor-pointer"
            >
              <span className="flex items-center gap-1">
                <Sliders className="w-3 h-3 text-sky-300" />
                Настройки кооператива
              </span>
              <span className="text-[9px] text-stone-400">
                {hud.coopRoom.isHost ? (coopSettingsOpen ? '▲' : '▼') : 'Хост'}
              </span>
            </button>
            {coopSettingsOpen && (
              <div className="space-y-1 pt-0.5 text-[10px]">
                {(
                  [
                    {
                      key: 'sharedWorldResources',
                      label: 'Общие ресурсы карты',
                    },
                    {
                      key: 'separateSettlements',
                      label: 'Своя база и эпоха у каждого',
                    },
                    {
                      key: 'friendlyFire',
                      label: 'Дружественный огонь (PvP)',
                    },
                    {
                      key: 'showTeammatesOnMap',
                      label: 'Метки напарников',
                    },
                  ] as const
                ).map((item) => {
                  const checked = coopSettings[item.key];
                  const canEdit = Boolean(hud.coopRoom?.isHost && onUpdateCoopSettings);
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center justify-between gap-2 rounded px-1.5 py-1 ${
                        canEdit ? 'hover:bg-white/5 cursor-pointer' : 'opacity-80'
                      }`}
                    >
                      <span className="text-stone-200">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEdit}
                        onChange={(e) => onUpdateCoopSettings?.({ [item.key]: e.target.checked })}
                        className="accent-sky-400 w-3.5 h-3.5 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="max-h-24 overflow-y-auto space-y-1 rounded-lg bg-black/30 p-2 text-[10px]">
            {hud.coopRoom.chatMessages.length === 0 ? (
              <div className="text-stone-500 text-center py-1.5">Чат сессии пуст</div>
            ) : (
              hud.coopRoom.chatMessages.slice(-8).map((m, idx) => (
                <div key={`${m.ts}-${idx}`} className="leading-snug">
                  <span className="font-bold text-sky-300">{m.name}: </span>
                  <span className="text-stone-200">{m.text}</span>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              onSendCoopChat(chatInput.trim());
              setChatInput('');
            }}
            className="flex gap-1"
          >
            <input
              type="text"
              maxLength={140}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Написать в комнату..."
              className="flex-1 rounded-lg bg-black/40 border border-white/15 px-2 py-1 text-[10px] text-white focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Отправить сообщение"
              className="rounded-lg bg-sky-400 hover:bg-sky-300 px-2 py-1 text-slate-950 cursor-pointer"
            >
              <Send className="w-3 h-3" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setCoopPanelOpen(false);
              onLeaveCoop();
            }}
            className="w-full rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 py-1 text-[10px] font-semibold text-rose-200 cursor-pointer"
          >
            Выйти из комнаты (остаться в оффлайне)
          </button>
        </div>
      )}

      {/* EXPANDABLE TOOLS & DEV POPOVER (opens when clicking compact gear icon) */}
      {toolsOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="hud-tools-popover"
          className="pointer-events-auto fixed top-12 right-3 z-30 w-[256px] rounded-xl bg-[#091c22]/96 border border-white/15 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-[11px] font-bold text-stone-200 flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5 text-amber-300" />
              Экран и инструменты
            </span>
            <button type="button" onClick={() => setToolsOpen(false)} aria-label="Закрыть инструменты" className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="focus-mode-btn"
              onClick={() => {
                setToolsOpen(false);
                onToggleFocusMode();
              }}
              className="rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 py-1.5 px-2 text-[10px] font-semibold text-stone-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5 text-amber-300" />
              <span>Фокус [H]</span>
            </button>
            <button
              type="button"
              data-testid="fullscreen-btn"
              onClick={onToggleFullscreen}
              className="rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 py-1.5 px-2 text-[10px] font-semibold text-stone-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-sky-300" /> : <Maximize2 className="w-3.5 h-3.5 text-sky-300" />}
              <span>{isFullscreen ? 'Окно' : 'Экран'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 py-1.5 px-2 text-[10px] font-semibold text-stone-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
              <span>{muted ? 'Звук: ВЫКЛ' : 'Звук: ВКЛ'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                onOpenEditor();
              }}
              className="rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/30 py-1.5 px-2 text-[10px] font-semibold text-teal-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Dna className="w-3.5 h-3.5" />
              <span>Редактор</span>
            </button>
            <button
              type="button"
              data-testid="hud-graphics-btn"
              onClick={() => {
                setToolsOpen(false);
                setGraphicsOpen(true);
              }}
              className="col-span-2 rounded-lg bg-teal-500/20 hover:bg-teal-500/32 border border-teal-400/40 py-1.5 px-2 text-[10px] font-semibold text-teal-100 flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-300" />
              <span>Графика и FPS: {graphicsPresetShortLabel}</span>
            </button>
            <button
              type="button"
              data-testid="touch-controls-toggle-btn"
              onClick={toggleTouchControls}
              className={`col-span-2 rounded-lg border py-1.5 px-2 text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                touchControlsEnabled
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                  : 'bg-white/8 hover:bg-white/15 border-white/10 text-stone-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-amber-300" />
              <span>Сенсорное управление: {touchControlsEnabled ? 'ВКЛ' : 'ВЫКЛ'}</span>
            </button>
            {onToggleAutoAim && (
              <button
                type="button"
                data-testid="auto-aim-toggle-btn"
                onClick={onToggleAutoAim}
                title="При выключении автонаведения вы сами рассчитываете упреждение и баллистическую траекторию"
                className={`col-span-2 rounded-lg border py-1.5 px-2 text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  autoAimEnabled
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                    : 'bg-sky-500/25 border-sky-400/60 text-sky-100'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{autoAimEnabled ? 'Автонаведение: ВКЛ' : 'Автонаведение: ВЫКЛ (ручной)'}</span>
              </button>
            )}
          </div>

          <div className="border-t border-white/10 pt-2">
            <button
              type="button"
              data-testid="dev-toggle"
              onClick={() => setDevOpen((o) => !o)}
              className="w-full flex items-center justify-between text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <span className="flex items-center gap-1">
                <Sliders className="w-3 h-3" />
                Dev · Быстрый тест
              </span>
              <span>{devOpen ? '▲' : '▼'}</span>
            </button>

            {devOpen && (
              <div data-testid="dev-panel" className="mt-2 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onDevAddDna}
                    className="rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 py-1 text-[10px] font-bold text-amber-200 cursor-pointer"
                  >
                    +300 ДНК
                  </button>
                  <button
                    type="button"
                    onClick={onDevAddResourcesXp}
                    className="rounded-lg bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/35 py-1 text-[10px] font-bold text-teal-200 cursor-pointer"
                  >
                    +Ресурсы / Инт
                  </button>
                  <button
                    type="button"
                    onClick={onDevToggleDayNight}
                    className="rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/35 py-1 text-[10px] font-bold text-indigo-100 cursor-pointer"
                  >
                    День / Ночь
                  </button>
                  <button
                    type="button"
                    onClick={onDevToggleVisionRing}
                    className={`rounded-lg border py-1 text-[10px] font-bold cursor-pointer ${
                      hud.showVisionRing
                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                        : 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                    }`}
                  >
                    Обзор ({hud.vision.effectiveRangeMeters}м)
                  </button>
                  {onDevFinishQueues && (
                    <button
                      type="button"
                      data-testid="dev-finish-queues-btn"
                      onClick={onDevFinishQueues}
                      className="col-span-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 py-1 text-[10px] font-bold text-emerald-200 cursor-pointer"
                    >
                      Завершить очереди (обуч. / таран / эпоха / воскр.)
                    </button>
                  )}
                  {onDevTriggerDeath && (
                    <button
                      type="button"
                      data-testid="dev-trigger-death-btn"
                      onClick={onDevTriggerDeath}
                      className="col-span-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 py-1 text-[10px] font-bold text-amber-200 cursor-pointer"
                    >
                      Тест гибели (30с свободная камера)
                    </button>
                  )}
                  {onDevSpawnWorldEvent && (
                    <button
                      type="button"
                      data-testid="dev-spawn-event-btn"
                      onClick={onDevSpawnWorldEvent}
                      className="col-span-2 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 py-1 text-[10px] font-bold text-purple-200 cursor-pointer"
                    >
                      ★ Запустить мировое событие
                    </button>
                  )}
                  {onDevAdvanceEscalation && (
                    <button
                      type="button"
                      data-testid="dev-escalate-btn"
                      onClick={onDevAdvanceEscalation}
                      className="col-span-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 py-1 text-[10px] font-bold text-rose-200 cursor-pointer"
                    >
                      +10 мин (усил. мобов/боссов: {hud.worldEscalationTier ?? 0}/8)
                    </button>
                  )}
                  {onLaunchToStage3 && (
                    <button
                      type="button"
                      data-testid="dev-launch-space-btn"
                      onClick={onLaunchToStage3}
                      className="col-span-2 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/50 py-1.5 text-[10px] font-extrabold text-sky-100 cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Rocket className="w-3 h-3 text-sky-300" />
                      <span>Взлететь в космос (Этап 3)</span>
                    </button>
                  )}
                  {onDevTestAdventure && (
                    <button
                      type="button"
                      data-testid="dev-test-adventure-btn"
                      onClick={onDevTestAdventure}
                      className="col-span-2 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 py-1.5 text-[10px] font-extrabold text-emerald-100 cursor-pointer"
                    >
                      Тест высадки (случайный квест)
                    </button>
                  )}
                  {onDevTestAdventureMode && (
                    <div className="col-span-2 grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        data-testid="dev-test-boss-btn"
                        onClick={() => onDevTestAdventureMode('boss')}
                        className="rounded-lg bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 py-1 text-[9px] font-extrabold text-rose-100 cursor-pointer"
                      >
                        Босс Ур.1
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-boss5-btn"
                        onClick={() => onDevTestAdventureMode('boss5')}
                        className="rounded-lg bg-rose-600/35 hover:bg-rose-600/55 border border-rose-300/60 py-1 text-[9px] font-extrabold text-rose-100 cursor-pointer"
                      >
                        Босс Ур.5
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-fortress-btn"
                        onClick={() => onDevTestAdventureMode('fortress')}
                        className="rounded-lg bg-lime-500/25 hover:bg-lime-500/40 border border-lime-400/50 py-1 text-[9px] font-extrabold text-lime-100 cursor-pointer"
                      >
                        Крепость
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-labyrinth-btn"
                        onClick={() => onDevTestAdventureMode('labyrinth')}
                        className="rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 py-1 text-[9px] font-extrabold text-amber-100 cursor-pointer"
                      >
                        Лабиринт
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-ruins-btn"
                        onClick={() => onDevTestAdventureMode('ruins')}
                        className="rounded-lg bg-purple-500/25 hover:bg-purple-500/40 border border-purple-400/50 py-1 text-[9px] font-extrabold text-purple-100 cursor-pointer"
                      >
                        Руины
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-safari-btn"
                        onClick={() => onDevTestAdventureMode('safari')}
                        className="rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/50 py-1 text-[9px] font-extrabold text-cyan-100 cursor-pointer"
                      >
                        Охота
                      </button>
                      <button
                        type="button"
                        data-testid="dev-test-sky-btn"
                        onClick={() => onDevTestAdventureMode('sky')}
                        className="col-span-3 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/50 py-1 text-[9px] font-extrabold text-sky-100 cursor-pointer"
                      >
                        Парящие острова (11 остр. + потоки ветра)
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[9px] text-stone-400 mb-1">Эпоха (0–6):</div>
                  <div className="grid grid-cols-7 gap-1">
                    {([0, 1, 2, 3, 4, 5, 6] as EraIndex[]).map((ei) => (
                      <button
                        key={ei}
                        type="button"
                        data-testid={`dev-era-${ei}`}
                        onClick={() => onDevSetEra(ei)}
                        className={`rounded py-1 text-[10px] font-mono-num font-bold cursor-pointer ${
                          hud.eraIndex === ei
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 text-stone-200 hover:bg-white/20'
                        }`}
                      >
                        {ei}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOAST & CONTEXT ACTION PROMPT */}
      {hud.toast && (
        <div className="fixed bottom-[216px] sm:bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] sm:max-w-none text-center rounded-xl bg-[#0a1f25]/95 border border-teal-300/40 px-3 sm:px-3.5 py-1.5 text-[10px] sm:text-xs font-semibold text-teal-100 shadow-xl transition-all pointer-events-none">
          {hud.toast}
        </div>
      )}

      {!isAdventureUi && hud.nearSpaceport && hud.eraIndex === 6 && !modalOpen && (onReturnFromHomeVisit || onLaunchToStage3) && (
        <button
          type="button"
          data-testid="spaceport-launch-btn"
          onClick={homeVisitActive && onReturnFromHomeVisit ? onReturnFromHomeVisit : onLaunchToStage3}
          className="pointer-events-auto fixed bottom-[126px] left-1/2 -translate-x-1/2 rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-2xl cursor-pointer inline-flex items-center gap-2 border border-white/40"
        >
          <Rocket className="w-4 h-4" />
          <span>{homeVisitActive ? 'Вернуться на орбиту (Этап 3)' : 'Взлететь в космос (Этап 3)'}</span>
        </button>
      )}

      {hud.contextHint && !modalOpen && (
        <button
          type="button"
          onClick={onTriggerInteract}
          className="pointer-events-auto fixed bottom-[86px] left-1/2 -translate-x-1/2 rounded-xl bg-amber-400/95 hover:bg-amber-300 px-3.5 py-1 text-xs font-bold text-slate-950 shadow-xl cursor-pointer"
        >
          {hud.contextHint}
        </button>
      )}

      {/* CENTERED VEHICLE SELECTION MODAL (V Key — frees mouse immediately, auto re-locks on choice/close) */}
      {!isAdventureUi && vehicleMenuOpen && gameState === 'playing' && (
        <div
          data-testid="vehicle-menu-backdrop"
          onClick={() => onSetVehicleMenuOpen(false)}
          className="pointer-events-auto fixed inset-0 z-50 bg-[#041014]/75 flex items-center justify-center p-4"
        >
          <div
            data-testid="vehicle-menu"
            role="dialog"
            aria-label="Выбор транспорта"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[840px] rounded-2xl bg-[#07181e]/96 border border-sky-400/45 shadow-2xl text-stone-100 overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-white/10 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <Car className="w-5 h-5 text-sky-300 shrink-0" />
                  <h2 className="text-lg font-extrabold tracking-tight text-white">Выбор транспорта</h2>
                </div>
                <p className="text-xs text-stone-300 mt-1">
                  После выбора <span className="font-bold text-sky-200">V</span> сразу вызывает и убирает транспорт · Сменить другой: <span className="font-bold text-amber-200">Alt</span>
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num tabular-nums text-stone-200">
                  <span className="inline-flex items-center gap-1" title="Дерево">
                    <ResourceIcon kind="wood" size={14} />
                    <span>{hud.campResources.wood}</span>
                  </span>
                  <span className="inline-flex items-center gap-1" title="Камень">
                    <ResourceIcon kind="stone" size={14} />
                    <span>{hud.campResources.stone}</span>
                  </span>
                  <span className="inline-flex items-center gap-1" title="Руда">
                    <ResourceIcon kind="ore" size={14} />
                    <span>{hud.campResources.ore}</span>
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="vehicle-menu-close-btn"
                  onClick={() => onSetVehicleMenuOpen(false)}
                  aria-label="Закрыть выбор транспорта"
                  className="rounded-lg p-1.5 text-stone-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Active Vehicle Stow Bar */}
            {activeVehicleDef && (
              <div className="px-5 py-2.5 bg-sky-500/12 border-b border-sky-400/25 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-sky-100">
                  <span className="text-sky-300 font-bold">Сейчас в транспорте:</span>{' '}
                  <span className="font-semibold text-white">{activeVehicleDef.name}</span>
                  <span className="text-stone-400 mx-2">·</span>
                  <span className="font-mono-num tabular-nums text-sky-200">
                    Прочность {Math.round(activeVehicleState?.hp ?? activeVehicleDef.maxHp)}/{activeVehicleDef.maxHp}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="vehicle-dismount-btn"
                  onClick={() => onSelectVehicle(null)}
                  className="rounded-lg bg-sky-400 hover:bg-sky-300 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 transition cursor-pointer"
                >
                  Убрать транспорт (сохранит прочность)
                </button>
              </div>
            )}

            {/* Vehicle Grid */}
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[72vh] overflow-y-auto">
              {vehicleStatuses.map((vs, idx) => {
                const active = hud.activeVehicleId === vs.def.id;
                const isSelected = hud.selectedVehicleId === vs.def.id && !active;
                const perf = computeVehiclePerformance(vs.def, metrics.core.intellect);
                const buildAffordable = canAffordCampCost(hud.campResources, vs.def.craftCost);
                const hpPctVeh = vs.crafted ? Math.round((vs.hp / Math.max(1, vs.maxHp)) * 100) : 0;
                const buildPct = vs.building
                  ? Math.max(
                      0,
                      Math.min(
                        100,
                        Math.round(
                          ((VEHICLE_BUILD_DURATION_SEC - vs.buildingRemainingSec) / VEHICLE_BUILD_DURATION_SEC) * 100
                        )
                      )
                    )
                  : 0;
                const domainLabel =
                  vs.def.domain === 'water'
                    ? 'Вода'
                    : vs.def.domain === 'hover'
                      ? 'Вода и суша'
                      : 'Суша';
                const canClickMain = vs.canDrive && !vs.building;
                const isLastOddCard = idx === vehicleStatuses.length - 1 && vehicleStatuses.length % 2 === 1;

                return (
                  <div
                    key={vs.def.id}
                    data-testid={`vehicle-card-${vs.def.id}`}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition ${
                      isLastOddCard ? 'sm:col-span-2' : ''
                    } ${
                      active
                        ? 'bg-sky-500/20 border-sky-300/75'
                        : isSelected && vs.crafted && !vs.broken && !vs.building
                          ? 'bg-emerald-500/18 border-emerald-300/70'
                          : vs.building
                            ? 'bg-amber-500/12 border-amber-400/50'
                            : vs.broken
                              ? 'bg-rose-950/35 border-rose-400/45'
                              : vs.crafted && vs.canDrive
                                ? 'bg-emerald-500/10 border-emerald-400/40 hover:bg-emerald-500/16'
                                : vs.canDrive
                                  ? 'bg-white/[0.05] border-white/15 hover:bg-white/[0.09]'
                                  : 'bg-white/[0.02] border-white/10 opacity-60'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`vehicle-select-${vs.def.id}`}
                      disabled={!canClickMain}
                      onClick={() => onSelectVehicle(active ? null : vs.def.id)}
                      className={`w-full text-left space-y-1.5 ${canClickMain ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-white flex items-center gap-1.5 leading-snug">
                            {vs.def.domain === 'water' ? (
                              <Anchor className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                            ) : (
                              <Car className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            )}
                            <span className="truncate">{vs.def.name}</span>
                          </div>
                          <div className="text-[11px] text-stone-400 mt-0.5 font-mono-num tabular-nums">
                            {domainLabel} · {perf.topSpeed} м/с · {vs.maxHp} HP
                          </div>
                        </div>

                        <span
                          className={`text-[11px] font-bold shrink-0 text-right whitespace-nowrap font-mono-num tabular-nums ${
                            active
                              ? 'text-sky-200'
                              : vs.building
                                ? 'text-amber-300'
                                : !vs.canDrive
                                  ? 'text-stone-400'
                                  : vs.crafted && !vs.broken
                                    ? 'text-emerald-300'
                                    : vs.broken
                                      ? buildAffordable
                                        ? 'text-rose-200'
                                        : 'text-rose-400'
                                      : buildAffordable
                                        ? 'text-amber-200'
                                        : 'text-rose-300'
                          }`}
                        >
                          {active
                            ? 'Убрать'
                            : vs.building
                              ? `Строится ${Math.ceil(vs.buildingRemainingSec)}с`
                              : !vs.canDrive
                                ? vs.missingReason
                                : vs.crafted && !vs.broken
                                  ? isSelected
                                    ? 'Выбран [V]'
                                    : 'Вызвать'
                                  : vs.broken
                                    ? `Заново · ${VEHICLE_BUILD_DURATION_SEC}с`
                                    : `Построить · ${VEHICLE_BUILD_DURATION_SEC}с`}
                        </span>
                      </div>

                      <p className="text-xs text-stone-300 leading-relaxed">{vs.def.description}</p>

                      {/* Building countdown progress */}
                      {vs.building && (
                        <div className="space-y-1 pt-0.5">
                          <div className="flex justify-between text-[11px] font-mono-num tabular-nums text-amber-200">
                            <span>Идёт постройка…</span>
                            <span>Осталось {Math.ceil(vs.buildingRemainingSec)} сек</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-400 transition-all"
                              style={{ width: `${buildPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Unbuilt or Destroyed cost line */}
                      {!vs.building && (!vs.crafted || vs.broken) && vs.canDrive && (
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num tabular-nums pt-0.5">
                          <span className={vs.broken ? 'text-rose-300 shrink-0' : 'text-stone-400 shrink-0'}>
                            {vs.broken ? 'Уничтожен · Заново:' : 'Постройка:'}
                          </span>
                          <span className={`${buildAffordable ? 'text-emerald-300' : 'text-rose-300'} font-semibold whitespace-nowrap`}>
                            {formatResourceCostLabel(vs.def.craftCost)}
                          </span>
                        </div>
                      )}

                      {/* Owned & Alive HP bar */}
                      {vs.crafted && !vs.broken && !vs.building && (
                        <div className="space-y-1 pt-0.5">
                          <div className="flex justify-between text-[11px] font-mono-num tabular-nums text-stone-200">
                            <span className="text-emerald-300 font-semibold">
                              {active ? 'Активен сейчас' : isSelected ? 'Выбран для быстрого вызова [V]' : 'Готов к вызову'}
                            </span>
                            <span>
                              {vs.hp}/{vs.maxHp} HP
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                hpPctVeh > 55 ? 'bg-emerald-400' : hpPctVeh > 25 ? 'bg-amber-400' : 'bg-rose-500'
                              }`}
                              style={{ width: `${hpPctVeh}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </button>

                    {/* Optional Repair button ONLY for alive-but-damaged owned vehicles */}
                    {vs.crafted && !vs.broken && !vs.building && vs.hp > 0 && vs.hp < vs.maxHp && (
                      <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-stone-400">Можно починить корпус</span>
                        <button
                          type="button"
                          data-testid={`vehicle-repair-${vs.def.id}`}
                          onClick={() => onRepairVehicle(vs.def.id)}
                          className="rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 px-2.5 py-1 text-[11px] font-bold text-amber-100 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>Починить ({formatResourceCostLabel(vs.def.repairCost)})</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-white/10 bg-black/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
              <span>V — вызвать/убрать выбранный · Alt — сменить транспорт · Прочность сохраняется</span>
              <span className="font-mono-num text-stone-300">V / Esc — закрыть</span>
            </div>
          </div>
        </div>
      )}

      {/* COMPACT TACTICAL POINTER BAR (F1 Focus / F2 Guard Point / F3 Assault Point) */}
      {!focusMode && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="tactical-orders-bar"
          className="pointer-events-auto fixed bottom-[52px] left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-xl bg-[#0a1e24]/82 border border-white/12 px-2 py-0.5 shadow-md text-[10px] whitespace-nowrap"
        >
          <button
            type="button"
            data-testid="tactical-f1-btn"
            onClick={() => onIssueTacticalOrder('focus')}
            title="F1 — Отряд идёт за вами и атакует указанную прицелом цель"
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'focus'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-amber-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F1</span>
            <HudActionIcon kind="target" size={12} />
            <span>Цель</span>
          </button>
          <button
            type="button"
            data-testid="tactical-f2-btn"
            onClick={() => onIssueTacticalOrder('guard')}
            title="F2 — Отряд занимает и защищает замок или точку под прицелом"
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'guard'
                ? 'bg-sky-400 text-slate-950 font-bold'
                : 'text-sky-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F2</span>
            <HudActionIcon kind="shield" size={12} />
            <span>Защита</span>
          </button>
          <button
            type="button"
            data-testid="tactical-f3-btn"
            onClick={() => onIssueTacticalOrder('assault')}
            title="F3 — Войско идёт в штурм в указанную прицелом точку/цель"
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'assault'
                ? 'bg-rose-400 text-slate-950 font-bold'
                : 'text-rose-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F3</span>
            <HudActionIcon kind="sword" size={12} />
            <span>Штурм</span>
          </button>
        </div>
      )}

      {/* SLIM BOTTOM ACTION DOCK (Hidden in Focus Mode; horizontal scroll on narrow mobile phones!) */}
      {!focusMode && (
        <div className="pointer-events-auto fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 sm:gap-1.5 max-w-[97vw] overflow-x-auto whitespace-nowrap px-1">
          {/* Compact Ranged Ammo Badge (RMB Aim + LMB Shoot) */}
          <div className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/88 border border-white/15 px-2 py-1 text-stone-100 shadow-lg text-[10px] shrink-0">
            <div
              data-testid="ranged-ammo-readout"
              className={`rounded-lg px-2 py-1 font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                currentAmmoCount <= 0
                  ? 'bg-rose-900/75 text-rose-200 border border-rose-400/50'
                  : 'bg-white/8 text-teal-200'
              }`}
              title={`${rangedWeapon.name} · ПКМ — прицел, ЛКМ — выстрел (${currentAmmoRule.outOfAmmoHint})`}
            >
              {currentAmmoRule.icon === 'stone' ? (
                <ResourceIcon kind="stone" size={13} />
              ) : (
                <HudActionIcon kind={currentAmmoRule.icon as HudActionIconKind} size={13} className="text-amber-300" />
              )}
              <span className="text-amber-300">ПКМ+ЛКМ</span>
              <span className="font-mono-num">
                {currentAmmoCount}/{currentAmmoRule.maxStack}
              </span>
              {currentAmmoRule.source === 'wood' && currentAmmoCount < currentAmmoRule.maxStack && (
                <button
                  type="button"
                  data-testid="quick-craft-wood-ammo-btn"
                  onClick={() => onCraftWoodAmmo(currentAmmoType)}
                  title={`Смастерить +${currentAmmoRule.craftPerWood} «${currentAmmoRule.name}» из 1 дерева`}
                  className="rounded bg-amber-400/90 hover:bg-amber-300 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 cursor-pointer inline-flex items-center gap-0.5"
                >
                  <span>+</span>
                  <ResourceIcon kind="wood" size={11} />
                </button>
              )}
              {hud.nearNest && currentAmmoCount < currentAmmoRule.maxStack && (
                <button
                  type="button"
                  data-testid="quick-base-resupply-btn"
                  onClick={() => onResupplyAmmoAtBase(currentAmmoType)}
                  title={`Пополнить «${currentAmmoRule.name}» на базе`}
                  className="rounded bg-teal-400/90 hover:bg-teal-300 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 cursor-pointer"
                >
                  База+
                </button>
              )}
            </div>
          </div>

          {/* Squad Orders (1-7: 3 = Сбор Всё/Дерево/Камень/Руда/Еда, 6 = Строй, 7 = Стрелы/Мечи) */}
          <div
            aria-label="Команды отряда"
            className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/88 border border-white/15 px-2 py-1 shadow-lg shrink-0"
          >
            <span
              data-testid="squad-count-badge"
              title={hud.hasCityGuard ? 'Отряд (и Страж города на посту)' : hud.squadUnlockHint ?? 'Размер отряда'}
              className="text-[10px] font-mono-num text-teal-300 font-bold px-1 whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              {hud.recruitedCount}/{hud.maxSquadSize}
              {hud.hasCityGuard && (
                <span title="Страж города на посту" className="inline-flex items-center text-sky-300">
                  <HudActionIcon kind="shield" size={12} />
                </span>
              )}
            </span>
            {(() => {
              const downedCmd = hud.squadMembers.find((m) => m.recruited && m.isCommander && (m.reviveTimer ?? 0) > 0);
              if (!downedCmd) return null;
              return (
                <span
                  data-testid="commander-revive-badge"
                  title="Полководец восстанавливается в лагере"
                  className="rounded-md bg-amber-500/20 border border-amber-400/45 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                >
                  <HudActionIcon kind="crown" size={11} className="text-amber-300" />
                  <span>{downedCmd.reviveTimer}с</span>
                </span>
              );
            })()}
            {commands.map((c) => {
              const active = hud.squadCommand === c.id;
              if (c.id === 'gather') {
                if (isAdventureUi) return null;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid="squad-gather-btn"
                    onClick={onPressGather}
                    title="3 — Сбор (повторное нажатие 3 сразу переключает: Всё → Дерево → Камень → Руда → Еда)"
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer transition whitespace-nowrap shrink-0 flex items-center gap-1 ${
                      active ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/8 text-stone-200 hover:bg-white/15'
                    }`}
                  >
                    <span className="opacity-65">3</span>
                    {active ? (
                      <span className="inline-flex items-center gap-1">
                        <ResourceIcon kind={activeGatherOption.icon} size={13} />
                        <span>{activeGatherOption.label}</span>
                      </span>
                    ) : (
                      <span>{c.label}</span>
                    )}
                  </button>
                );
              }
              return (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`squad-cmd-${c.id}`}
                  onClick={() => onSquadCommand(c.id)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                    active ? 'bg-amber-400 text-slate-950' : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  <span className="opacity-65 mr-0.5">{c.key}</span>
                  {c.label}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="squad-formation-btn"
              onClick={onCycleFormation}
              className="rounded-lg bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/30 px-2 py-1 text-[10px] font-semibold text-teal-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              6 {FORMATION_LABELS[hud.squadFormation]}
            </button>
            <button
              type="button"
              data-testid="squad-stance-btn"
              onClick={onToggleCombatStance}
              title="7 — Переключить бой отряда: Стрелы (дальний бой) ↔ Мечи (ближний бой)"
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer transition whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                hud.squadCombatStance === 'ranged'
                  ? 'bg-sky-500/25 hover:bg-sky-500/40 border-sky-400/50 text-sky-100'
                  : 'bg-orange-500/22 hover:bg-orange-500/38 border-orange-400/45 text-orange-100'
              }`}
            >
              <span className="opacity-70">7</span>
              <HudActionIcon kind={COMBAT_STANCE_LABELS[hud.squadCombatStance].icon} size={12} />
              <span>{COMBAT_STANCE_LABELS[hud.squadCombatStance].label}</span>
            </button>
            {hud.squadMembers.some((m) => m.recruited && m.isCommander) && (() => {
              const craftingSec = hud.batteringRamCraftRemaining ?? 0;
              const isEquipped = Boolean(hud.hasBatteringRam && hud.batteringRamEquipped);
              return (
                <button
                  type="button"
                  data-testid="battering-ram-btn"
                  onClick={onCraftOrToggleBatteringRam}
                  title={
                    craftingSec > 0
                      ? `Таран изготавливается: осталось ${craftingSec}с (только для Полководца)`
                      : isEquipped
                        ? '8 — Полководец держит таран (урон ×2). Нажмите [8] снова, чтобы выкинуть из рук'
                        : hud.hasBatteringRam
                          ? '8 — Дать готовый таран в руки Полководцу (урон ×2)'
                          : `8 — Создать таран для Полководца (${BATTERING_RAM_WOOD_COST} дерева · ${BATTERING_RAM_CRAFT_SECONDS}с · урон ×2)`
                  }
                  className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer transition whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    craftingSec > 0
                      ? 'bg-sky-500/25 border-sky-300/60 text-sky-100'
                      : isEquipped
                        ? 'bg-amber-500/35 border-amber-300 text-amber-100 hover:bg-amber-500/50'
                        : hud.hasBatteringRam
                          ? 'bg-amber-500/15 border-amber-400/45 text-amber-200 hover:bg-amber-500/28'
                          : 'bg-white/8 border-white/15 text-amber-200 hover:bg-white/15'
                  }`}
                >
                  <span className="opacity-70">8</span>
                  <HudActionIcon kind="ram" size={13} />
                  <span>
                    {craftingSec > 0
                      ? `Таран ${craftingSec}с`
                      : isEquipped
                        ? 'Таран ✓'
                        : hud.hasBatteringRam
                          ? 'Взять таран'
                          : 'Таран'}
                  </span>
                </button>
              );
            })()}
          </div>

          {/* Vehicle Dock Button (V — quick toggle chosen vehicle; Alt — open switcher; hidden in Adventure Mode) */}
          {!isAdventureUi && (
            <button
              type="button"
              data-testid="vehicle-toggle-btn"
              onClick={() => onSetVehicleMenuOpen(!vehicleMenuOpen)}
              title="V — вызвать / убрать транспорт · Alt + клик (или Alt+V) — выбрать другой"
              className={`rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer flex items-center gap-1 transition whitespace-nowrap shrink-0 font-mono-num tabular-nums ${
                hud.cursorFree
                  ? 'bg-amber-400 text-slate-950 border-amber-200 ring-2 ring-amber-300/50'
                  : activeVehicleDef
                    ? 'bg-sky-400 text-slate-950 border-sky-200'
                    : buildingVehicle
                      ? 'bg-amber-400/90 text-slate-950 border-amber-200'
                      : selectedVehicleDef && selectedVehicleStatus?.crafted && !selectedVehicleStatus.broken
                        ? 'bg-[#0c2730]/92 border-emerald-400/45 text-emerald-200 hover:bg-[#133844]'
                        : 'bg-[#0a1e24]/88 border-white/15 text-sky-200 hover:bg-[#13323b]'
              }`}
            >
              <Car className="w-3.5 h-3.5 shrink-0" />
              <span>
                {hud.cursorFree
                  ? 'Сменить трансп.'
                  : activeVehicleDef
                    ? `V ${activeVehicleDef.shortName} ${Math.round(activeVehicleState?.hp ?? activeVehicleDef.maxHp)}/${activeVehicleDef.maxHp}`
                    : buildingVehicle
                      ? `${buildingVehicle.def.shortName} ${Math.ceil(buildingVehicle.buildingRemainingSec)}с`
                      : selectedVehicleDef && selectedVehicleStatus?.crafted && !selectedVehicleStatus.broken
                        ? `V ${selectedVehicleDef.shortName}`
                        : 'V Трансп.'}
              </span>
            </button>
          )}

          {/* Universal Top-Down / Overhead Camera Toggle (B) — works on foot, running, in combat, flying & in vehicles! */}
          <button
            type="button"
            data-testid="topdown-cam-btn"
            onClick={onToggleReconCam}
            title="Вид сверху для бега, боя и обзора (B)"
            className={`rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
              hud.reconCamActive
                ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                : 'bg-[#0a1e24]/88 border-white/15 text-cyan-200 hover:bg-[#13323b]'
            }`}
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span>B Вид сверху</span>
          </button>
        </div>
      )}

      {/* INTERACTIVE 4-BIOME WORLD MAP (M) */}
      <WorldMapModal
        open={!isAdventureUi && mapOpen}
        onClose={onToggleMap}
        playerX={hud.playerX}
        playerZ={hud.playerZ}
        playerYawDeg={hud.cameraYawDeg}
        visionMeters={hud.vision.effectiveRangeMeters}
        currentBiome={hud.currentBiome}
        factions={hud.factions}
        entities={hud.mapEntities}
        homeSettlementId={homeSettlementId}
        roomSettlements={roomSettlements}
        localPlayerId={localPlayerId}
      />

      {/* CAMP ARMORY, SQUAD CLASSES & ERA PROGRESSION MODAL */}
      {!isAdventureUi && campModalOpen && gameState === 'playing' && (
        <div
          data-testid="camp-modal"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/80 p-3 sm:p-4"
        >
          <div className="w-full max-w-[680px] max-h-[86vh] flex flex-col rounded-2xl bg-[#0e262c] border border-white/15 text-stone-100 shadow-2xl overflow-hidden">
            {/* Compact Header + Resource Icons */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#0a1d22]">
              <div className="flex items-center gap-2 min-w-0">
                <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
                <h2 className="font-display text-base font-bold truncate">{eraDef.settlementTitle}</h2>
                <span className="text-[11px] font-semibold text-teal-300 shrink-0">Эп.{hud.eraIndex}</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2.5 text-[11px] font-mono-num text-stone-200">
                  <span className="inline-flex items-center gap-1" title="ДНК">
                    <Dna className="w-3.5 h-3.5 text-amber-300" />
                    {Math.floor(hud.dnaPoints)}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Дерево">
                    <ResourceIcon kind="wood" size={13} /> {hud.campResources.wood}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Камень">
                    <ResourceIcon kind="stone" size={13} /> {hud.campResources.stone}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Руда">
                    <ResourceIcon kind="ore" size={13} /> {hud.campResources.ore}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Жемчуг">
                    <ResourceIcon kind="pearls" size={13} /> {hud.pearls}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="close-camp-modal-btn"
                  onClick={() => onOpenCampModal(false)}
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3 Clean Camp Tabs: Эпоха | Оружие и патроны | Отряд */}
            <div className="grid grid-cols-3 gap-1.5 px-4 pt-3 pb-2 bg-[#0c2127] border-b border-white/10">
              <button
                type="button"
                data-testid="camp-tab-era"
                onClick={() => setCampTab('era')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer border ${
                  campTab === 'era'
                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Эпоха</span>
              </button>
              <button
                type="button"
                data-testid="camp-tab-weapons"
                onClick={() => setCampTab('weapons')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer border ${
                  campTab === 'weapons'
                    ? 'bg-teal-500/22 border-teal-300/60 text-teal-100'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <Swords className="w-3.5 h-3.5 text-teal-300" />
                <span>Оружие и патроны</span>
              </button>
              <button
                type="button"
                data-testid="camp-tab-squad"
                onClick={() => setCampTab('squad')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer border ${
                  campTab === 'squad'
                    ? 'bg-emerald-500/22 border-emerald-300/60 text-emerald-100'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  Отряд ({hud.recruitedCount}
                  {queuedSquadCount > 0 ? `+${queuedSquadCount}` : ''}/{hud.maxSquadSize})
                </span>
              </button>
            </div>

            {/* Active Tab Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* TAB 1: ERA PROGRESSION */}
              {campTab === 'era' && (
                <div data-testid="camp-panel-era" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Crown className="w-4 h-4" />
                      <span>{hud.eraSubStage === 0 ? 'Этап I · База' : 'Этап II · Укреплено'}</span>
                    </span>
                    {!hud.eraResearch && eraCheck.actionKind !== 'max' && (() => {
                      const targetEraForTimer: EraIndex =
                        eraCheck.actionKind === 'substage'
                          ? hud.eraIndex
                          : (eraCheck.nextEra?.index ?? (Math.min(5, hud.eraIndex + 1) as EraIndex));
                      const durSec = getEraTransitionDurationSeconds(targetEraForTimer, eraCheck.actionKind);
                      return (
                        <button
                          type="button"
                          data-testid="advance-era-btn"
                          disabled={!eraCheck.canAdvance}
                          onClick={onAdvanceEra}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold transition shrink-0 flex items-center gap-1.5 ${
                            eraCheck.canAdvance
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-white/10 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          <span>{eraCheck.actionLabel}</span>
                          <span className="font-mono-num opacity-80 text-[10px] inline-flex items-center gap-0.5">
                            <HudActionIcon kind="clock" size={11} />
                            <span>{formatDurationMMSS(durSec)}</span>
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  {hud.eraResearch ? (
                    <div
                      data-testid="era-research-card"
                      className="rounded-xl bg-amber-500/12 border border-amber-400/45 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-amber-200 inline-flex items-center gap-1.5">
                          <HudActionIcon kind="clock" size={14} className="text-amber-300" />
                          <span>{hud.eraResearch.targetTitle}</span>
                        </span>
                        <span className="font-mono-num text-amber-300">
                          {formatDurationMMSS(hud.eraResearch.remainingSeconds)} / {formatDurationMMSS(hud.eraResearch.totalSeconds)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-black/40 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                3,
                                ((hud.eraResearch.totalSeconds - hud.eraResearch.remainingSeconds) /
                                  Math.max(1, hud.eraResearch.totalSeconds)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : eraCheck.actionKind !== 'max' ? (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-white">{eraCheck.targetTitle}</div>

                      {/* Icon-driven resource checklist */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {eraCheck.resourceChecks.map((rc) => {
                          const iconKind: ResourceIconKind =
                            rc.key === 'wood' ? 'wood' : rc.key === 'stone' ? 'stone' : 'ore';
                          return (
                            <div
                              key={rc.key}
                              title={rc.label}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center justify-between font-mono-num ${
                                rc.met
                                  ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-100'
                                  : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                              }`}
                            >
                              <ResourceIcon kind={iconKind} size={14} />
                              <span className="font-bold">
                                {rc.have}/{rc.need} {rc.met ? '✓' : '✕'}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Compact 3/5 tasks checklist */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold flex items-center justify-between text-stone-300">
                          <span>Задания ({eraCheck.metPathsCount}/{eraCheck.requiredPathsCount})</span>
                          <span className={allEraResourcesMet && eraCheck.metPathsCount >= eraCheck.requiredPathsCount ? 'text-emerald-300' : 'text-amber-300'}>
                            {eraCheck.metPathsCount >= eraCheck.requiredPathsCount ? '✓ Готово' : `Ещё ${eraCheck.requiredPathsCount - eraCheck.metPathsCount}`}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {eraCheck.pathOptions.map((po) => (
                            <div
                              key={po.id}
                              className={`rounded-lg border px-2.5 py-1.5 text-[10px] flex items-center justify-between gap-2 ${
                                po.met
                                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                                  : 'bg-black/25 border-white/10 text-stone-300'
                              }`}
                            >
                              <span className="font-semibold truncate">{po.label}</span>
                              <span className="shrink-0 font-mono-num text-[10px]">
                                {po.met ? '✓' : po.missing.join(', ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-teal-500/15 border border-teal-400/35 px-3 py-2 text-xs text-teal-200 font-bold">
                      Максимальная эпоха достигнута ★
                    </div>
                  )}

                  {hud.eraIndex === 6 && (onReturnFromHomeVisit || onLaunchToStage3) && (
                    <div className="rounded-xl bg-sky-950/80 border border-sky-400/55 p-3 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-sky-200 flex items-center gap-1.5">
                          <Rocket className="w-4 h-4 text-sky-300 shrink-0" />
                          <span>{homeVisitActive ? 'Орбитальный челнок готов' : 'Космодром готов к запуску'}</span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          {homeVisitActive
                            ? 'Сохраните родную планету и вернитесь с обновлённым отрядом на орбиту.'
                            : 'Перенесите ваш вид, характеристики и отряд на орбиту в Этап 3 «Космос».'}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="camp-launch-space-btn"
                        onClick={homeVisitActive && onReturnFromHomeVisit ? onReturnFromHomeVisit : onLaunchToStage3}
                        className="rounded-xl bg-sky-400 hover:bg-sky-300 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-lg cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        <span>{homeVisitActive ? 'Вернуться на орбиту (Этап 3)' : 'Взлететь в космос (Этап 3)'}</span>
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-6 gap-1 pt-1">
                    {ERAS_CATALOG.map((e) => {
                      const isCurrent = e.index === hud.eraIndex;
                      const passed = e.index < hud.eraIndex;
                      return (
                        <div
                          key={e.index}
                          className={`rounded-md px-1.5 py-1 text-center text-[10px] font-bold border ${
                            isCurrent
                              ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                              : passed
                                ? 'bg-teal-500/20 border-teal-400/40 text-teal-200'
                                : 'bg-white/5 border-white/10 text-stone-500'
                          }`}
                        >
                          Эп.{e.index}
                          {isCurrent && (hud.eraSubStage === 1 ? ' ★' : '')}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: WEAPONS & AMMO */}
              {campTab === 'weapons' && (
                <div data-testid="camp-panel-weapons" className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1.5">
                      <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5" /> Ближнее
                      </div>
                      <div className="space-y-1">
                        {WEAPONS_CATALOG.filter((w) => w.category === 'melee').map((w) => {
                          const unlocked = hud.eraIndex >= w.eraRequired;
                          const eq = hud.equippedMeleeId === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              disabled={!unlocked}
                              onClick={() => onSelectWeapon('melee', w.id)}
                              className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] border ${
                                eq
                                  ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                                  : unlocked
                                    ? 'bg-white/5 border-white/10 text-stone-200 hover:bg-white/12 cursor-pointer'
                                    : 'bg-black/20 border-white/5 text-stone-500 cursor-not-allowed'
                              }`}
                            >
                              <span className="font-semibold">{w.name}</span>
                              <span className="font-mono-num text-[10px]">
                                {unlocked ? `${w.damage}` : `Эп.${w.eraRequired}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1.5">
                      <div className="text-xs font-bold text-teal-200 flex items-center gap-1.5">
                        <Crosshair className="w-3.5 h-3.5" /> Дальнее
                      </div>
                      <div className="space-y-1">
                        {WEAPONS_CATALOG.filter((w) => w.category === 'ranged').map((w) => {
                          const unlocked = hud.eraIndex >= w.eraRequired;
                          const eq = hud.equippedRangedId === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              disabled={!unlocked}
                              onClick={() => onSelectWeapon('ranged', w.id)}
                              className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] border ${
                                eq
                                  ? 'bg-teal-400/25 border-teal-300 text-teal-100'
                                  : unlocked
                                    ? 'bg-white/5 border-white/10 text-stone-200 hover:bg-white/12 cursor-pointer'
                                    : 'bg-black/20 border-white/5 text-stone-500 cursor-not-allowed'
                              }`}
                            >
                              <span className="font-semibold">{w.name}</span>
                              <span className="font-mono-num text-[10px]">
                                {unlocked ? `${w.damage}` : `Эп.${w.eraRequired}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Compact Iconized Ammo Grid */}
                  <div data-testid="camp-ammo-section" className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {AMMO_TYPES.map((type) => {
                      const rule = AMMO_RULES[type];
                      const count = hud.ammo[type] ?? 0;
                      const full = count >= rule.maxStack;
                      return (
                        <div
                          key={type}
                          className="rounded-lg bg-black/25 border border-white/10 p-2 flex flex-col justify-between gap-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-stone-100 inline-flex items-center gap-1 truncate">
                              {rule.icon === 'stone' ? (
                                <ResourceIcon kind="stone" size={12} />
                              ) : (
                                <HudActionIcon kind={rule.icon as HudActionIconKind} size={12} className="text-amber-300" />
                              )}
                              <span className="truncate">{rule.name}</span>
                            </span>
                            <span
                              className={`font-mono-num text-[10px] font-bold ${
                                count === 0 ? 'text-rose-300' : 'text-teal-300'
                              }`}
                            >
                              {count}/{rule.maxStack}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] font-mono-num text-stone-300">
                            {rule.baseCostWood > 0 && (
                              <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={11} />{rule.baseCostWood}</span>
                            )}
                            {rule.baseCostStone > 0 && (
                              <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="stone" size={11} />{rule.baseCostStone}</span>
                            )}
                            {rule.baseCostOre > 0 && (
                              <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="ore" size={11} />{rule.baseCostOre}</span>
                            )}
                            {rule.baseCostPearls > 0 && (
                              <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="pearls" size={11} />{rule.baseCostPearls}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={full}
                            data-testid={`resupply-ammo-${type}`}
                            onClick={() => onResupplyAmmoAtBase(type)}
                            className={`w-full rounded-md py-1 text-[10px] font-bold transition ${
                              full
                                ? 'bg-white/5 text-stone-500 cursor-not-allowed'
                                : 'bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/40 text-sky-100 cursor-pointer'
                            }`}
                          >
                            {full ? 'Макс.' : `+${rule.baseRefillBatch}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: SQUAD, COMMANDER & CITY GUARD */}
              {campTab === 'squad' && (
                <div data-testid="camp-panel-squad" className="space-y-2.5">
                  {(() => {
                    const recruitedAllies = hud.squadMembers.filter((m) => m.recruited);
                    const commander = recruitedAllies.find((m) => m.isCommander) ?? null;
                    const regularAllies = recruitedAllies.filter((m) => !m.isCommander);
                    const carryLabels: Record<'wood' | 'stone' | 'ore' | 'fruit', { icon: ResourceIconKind }> = {
                      wood: { icon: 'wood' },
                      stone: { icon: 'stone' },
                      ore: { icon: 'ore' },
                      fruit: { icon: 'food' },
                    };
                    const selectedProf = getSquadClassProfile(hireRole);
                    const willBeCommander = !commander && !hud.recruitQueue?.some((q) => q.isCommander);
                    const previewStats = computeAllyStats(hireRole, 1, hud.eraIndex, { isCommander: willBeCommander });
                    return (
                      <>
                        {/* Hire Bar */}
                        <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {ALL_SQUAD_CLASSES.map((role) => (
                                <button
                                  key={role}
                                  type="button"
                                  data-testid={`hire-role-${role}`}
                                  onClick={() => setHireRole(role)}
                                  className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer transition ${
                                    hireRole === role
                                      ? role === 'flier'
                                        ? 'bg-sky-400 text-slate-950'
                                        : 'bg-emerald-400 text-slate-950'
                                      : role === 'flier'
                                        ? 'bg-sky-500/15 text-sky-200 border border-sky-400/30 hover:bg-sky-500/25'
                                        : 'bg-white/10 text-stone-300 hover:bg-white/15'
                                  }`}
                                >
                                  {SQUAD_CLASS_LABELS[role]} · {getUnitTrainingDurationSeconds(role)}с
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              data-testid="recruit-squad-btn"
                              disabled={!canAffordRecruit}
                              onClick={() => onRecruitAlly(hireRole)}
                              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold flex items-center gap-1.5 ${
                                canAffordRecruit
                                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                                  : 'bg-white/10 text-stone-500 cursor-not-allowed'
                              }`}
                            >
                              <Plus className="w-3 h-3" />
                              {hud.maxSquadSize <= 0 ? (
                                <span>Эп.1</span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-mono-num">
                                  {willBeCommander && <HudActionIcon kind="crown" size={11} />}
                                  <span className="inline-flex items-center gap-0.5"><Dna className="w-3 h-3" />{recruitCost.dna}</span>
                                  <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={11} />{recruitCost.wood}</span>
                                  {recruitCost.stone > 0 && (
                                    <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="stone" size={11} />{recruitCost.stone}</span>
                                  )}
                                  {recruitCost.ore > 0 && (
                                    <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="ore" size={11} />{recruitCost.ore}</span>
                                  )}
                                </span>
                              )}
                            </button>
                          </div>

                          {/* Selected Warrior Class Description, Size, Backpack & Growth Card */}
                          <div
                            data-testid="hire-class-info"
                            className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
                              selectedProf.isFlying
                                ? 'bg-sky-500/10 border-sky-400/35'
                                : 'bg-black/25 border-white/10'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-white">{selectedProf.label}</span>
                                <span className="text-[10px] text-stone-300">{selectedProf.sizeTag}</span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                    selectedProf.isFlying
                                      ? 'bg-sky-400/20 text-sky-200 border border-sky-400/35'
                                      : selectedProf.prefersRanged
                                        ? 'bg-teal-500/20 text-teal-200 border border-teal-400/30'
                                        : 'bg-white/10 text-stone-200'
                                  }`}
                                >
                                  {selectedProf.isFlying
                                    ? 'Полёт · Дальний бой'
                                    : selectedProf.prefersRanged
                                      ? 'Дальний бой'
                                      : 'Ближний бой'}
                                </span>
                              </div>
                              <span
                                data-testid="hire-class-backpack"
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold font-mono-num tabular-nums ${
                                  selectedProf.carryCapacity >= 10
                                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                                    : 'bg-white/10 text-stone-300'
                                }`}
                              >
                                Рюкзак: {selectedProf.carryCapacity}
                              </span>
                            </div>

                            <p className="text-[11px] leading-snug text-stone-200">
                              {selectedProf.description}
                            </p>

                            {willBeCommander && (
                              <div className="text-[10px] font-semibold text-amber-300">
                                ★ Первый боец станет Полководцем — самый крупный в отряде (+35% статов, воскресает).
                              </div>
                            )}

                            <div className="grid grid-cols-5 gap-1 text-[10px] font-mono-num tabular-nums">
                              <div className="rounded bg-black/30 px-1.5 py-1 text-center">
                                <div className="text-[8px] uppercase text-stone-400">Сила</div>
                                <div className="font-bold text-rose-200">{previewStats.strength}</div>
                              </div>
                              <div className="rounded bg-black/30 px-1.5 py-1 text-center">
                                <div className="text-[8px] uppercase text-stone-400">Ловк.</div>
                                <div className="font-bold text-sky-200">{previewStats.agility}</div>
                              </div>
                              <div className="rounded bg-black/30 px-1.5 py-1 text-center">
                                <div className="text-[8px] uppercase text-stone-400">Вын.</div>
                                <div className="font-bold text-emerald-200">{previewStats.endurance}</div>
                              </div>
                              <div className="rounded bg-black/30 px-1.5 py-1 text-center">
                                <div className="text-[8px] uppercase text-stone-400">Броня</div>
                                <div className="font-bold text-amber-200">{previewStats.armor}</div>
                              </div>
                              <div className="rounded bg-black/30 px-1.5 py-1 text-center">
                                <div className="text-[8px] uppercase text-stone-400">Добыча</div>
                                <div className="font-bold text-teal-200">{previewStats.gatherPower}</div>
                              </div>
                            </div>

                            <div className="text-[10px] text-teal-200/90 font-mono-num">
                              {selectedProf.growthSummary}
                            </div>
                          </div>

                          {/* Active Training Queue */}
                          {hud.recruitQueue && hud.recruitQueue.length > 0 && (
                            <div
                              data-testid="recruit-queue-panel"
                              className="rounded-lg bg-emerald-500/10 border border-emerald-400/35 px-2.5 py-1.5 space-y-1"
                            >
                              {hud.recruitQueue.map((item, qi) => {
                                const pct = Math.max(
                                  0,
                                  Math.min(100, ((item.totalSeconds - item.remainingSeconds) / Math.max(1, item.totalSeconds)) * 100)
                                );
                                return (
                                  <div key={item.id} className="space-y-0.5">
                                    <div className="flex items-center justify-between text-[10px] text-stone-200">
                                      <span>
                                        <strong className="text-white">{item.name}</strong> · {SQUAD_CLASS_LABELS[item.role]}
                                      </span>
                                      <span className="font-mono-num text-emerald-300">
                                        {Math.ceil(item.remainingSeconds)}с
                                      </span>
                                    </div>
                                    <div className="h-1 rounded-full bg-black/40 overflow-hidden">
                                      <div
                                        className="h-full bg-emerald-400 transition-all"
                                        style={{ width: `${qi === 0 ? pct : 0}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* City Guard Card */}
                        {hud.hasCityGuard && (() => {
                          const guardLvl = Math.max(1, Math.min(MAX_ALLY_LEVEL, hud.cityGuardLevel ?? 1));
                          const guardUpCost = getAllyLevelUpgradeCost(guardLvl, false);
                          const canUpgradeGuard = Boolean(
                            guardUpCost &&
                              hud.dnaPoints >= guardUpCost.dna &&
                              hud.campResources.wood >= guardUpCost.wood &&
                              hud.campResources.stone >= guardUpCost.stone &&
                              hud.campResources.ore >= guardUpCost.ore
                          );
                          return (
                            <div
                              data-testid="city-guard-card"
                              className="rounded-xl bg-sky-500/10 border border-sky-400/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2">
                                <HudActionIcon kind="shield" size={14} className="text-sky-300 shrink-0" />
                                <div className="text-xs font-bold text-sky-200">
                                  Страж · Ур.{guardLvl}/{MAX_ALLY_LEVEL}
                                  <span className="ml-2 text-[10px] font-mono-num text-emerald-300">
                                    HP {Math.round(hud.cityGuardHp ?? 92)}/{Math.round(hud.cityGuardMaxHp ?? 92)}
                                  </span>
                                </div>
                              </div>
                              {guardUpCost ? (
                                <button
                                  type="button"
                                  data-testid="upgrade-city-guard-btn"
                                  disabled={!canUpgradeGuard}
                                  onClick={onUpgradeCityGuard}
                                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1.5 font-mono-num ${
                                    canUpgradeGuard
                                      ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer'
                                      : 'bg-white/10 text-stone-400 cursor-not-allowed'
                                  }`}
                                >
                                  <span>↑ Ур.{guardLvl + 1}</span>
                                  <span className="inline-flex items-center gap-0.5"><Dna className="w-3 h-3" />{guardUpCost.dna}</span>
                                  <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={11} />{guardUpCost.wood}</span>
                                  {guardUpCost.stone > 0 && (
                                    <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="stone" size={11} />{guardUpCost.stone}</span>
                                  )}
                                  {guardUpCost.ore > 0 && (
                                    <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="ore" size={11} />{guardUpCost.ore}</span>
                                  )}
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-sky-300">Макс.</span>
                              )}
                            </div>
                          );
                        })()}

                        {/* Commander Card */}
                        {commander && (() => {
                          const cmdMaxLvl = getAllyMaxLevel(true);
                          const upCost = getAllyLevelUpgradeCost(commander.level, true);
                          const vTier = getAllyVisualTier(commander.level, commander.upgradeTier ?? 0);
                          const canUpgrade = Boolean(
                            upCost &&
                              hud.dnaPoints >= upCost.dna &&
                              hud.campResources.wood >= upCost.wood &&
                              hud.campResources.stone >= upCost.stone &&
                              hud.campResources.ore >= upCost.ore
                          );
                          const cmdStats = computeAllyStats(commander.role, commander.level, hud.eraIndex, {
                            isCommander: true,
                            upgradeTier: commander.upgradeTier ?? 0,
                          });
                          const cmdCarryCap = getAllyCarryCapacity(commander.role);
                          return (
                            <div
                              data-testid="commander-card"
                              className="rounded-xl bg-amber-500/12 border border-amber-400/45 p-2.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-white/70 shrink-0"
                                    style={{ backgroundColor: commander.customColor || '#f59e0b' }}
                                  />
                                  <div>
                                    <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                                      <HudActionIcon kind="crown" size={12} className="text-amber-300" />
                                      <span>{commander.name}</span>
                                      <span className="text-[10px] text-amber-300">
                                        {'★'.repeat(vTier)}{'☆'.repeat(3 - vTier)}
                                      </span>
                                      {commander.role === 'flier' && (
                                        <span className="rounded bg-sky-400/20 px-1 py-0.5 text-[9px] text-sky-200">
                                          Полёт
                                        </span>
                                      )}
                                      {commander.carryingKind && (
                                        <span className="rounded bg-emerald-500/25 px-1 py-0.5 text-[9px] text-emerald-200 inline-flex items-center gap-0.5 font-mono-num">
                                          <ResourceIcon kind={carryLabels[commander.carryingKind].icon} size={10} />
                                          {commander.carryingCount ?? 1}/{cmdCarryCap}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-stone-300 font-mono-num">
                                      {SQUAD_CLASS_LABELS[commander.role]} (крупнейший) · Ур.{commander.level}/{cmdMaxLvl} ·{' '}
                                      {(commander.reviveTimer ?? 0) > 0 ? (
                                        <span className="text-rose-300 font-bold">{commander.reviveTimer}с</span>
                                      ) : (
                                        <span className="text-emerald-300">
                                          HP {Math.round(commander.hp)}/{Math.round(commander.maxHp)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[9px] text-amber-100/80 font-mono-num tabular-nums">
                                      Сил {cmdStats.strength} · Лов {cmdStats.agility} · Вын {cmdStats.endurance} · Брн {cmdStats.armor} · Рюкз.{cmdCarryCap}
                                    </div>
                                  </div>
                                </div>

                                {upCost ? (
                                  <button
                                    type="button"
                                    data-testid="upgrade-commander-btn"
                                    disabled={!canUpgrade}
                                    onClick={() => onUpgradeAlly(commander.id)}
                                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1.5 font-mono-num ${
                                      canUpgrade
                                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                        : 'bg-white/10 text-stone-400 cursor-not-allowed'
                                    }`}
                                  >
                                    <span>↑ Ур.{commander.level + 1}</span>
                                    <span className="inline-flex items-center gap-0.5"><Dna className="w-3 h-3" />{upCost.dna}</span>
                                    <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={11} />{upCost.wood}</span>
                                    {upCost.stone > 0 && (
                                      <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="stone" size={11} />{upCost.stone}</span>
                                    )}
                                    {upCost.ore > 0 && (
                                      <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="ore" size={11} />{upCost.ore}</span>
                                    )}
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-bold text-amber-300">Макс. ★★★</span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {COMMANDER_COLOR_SWATCHES.map((hex) => {
                                  const selected = (commander.customColor || '#f59e0b').toLowerCase() === hex.toLowerCase();
                                  return (
                                    <button
                                      key={hex}
                                      type="button"
                                      data-testid={`commander-color-${hex.slice(1)}`}
                                      aria-label={`Цвет ${hex}`}
                                      onClick={() => onSetCommanderColor(hex)}
                                      className={`w-4 h-4 rounded-full cursor-pointer transition ${
                                        selected ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                                      }`}
                                      style={{ backgroundColor: hex }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Regular Squad Members */}
                        {regularAllies.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                            {regularAllies.map((m) => {
                              const regMaxLvl = getAllyMaxLevel(false);
                              const upCost = getAllyLevelUpgradeCost(m.level, false);
                              const vTier = getAllyVisualTier(m.level, m.upgradeTier ?? 0);
                              const canUpgrade = Boolean(
                                upCost &&
                                  hud.dnaPoints >= upCost.dna &&
                                  hud.campResources.wood >= upCost.wood &&
                                  hud.campResources.stone >= upCost.stone &&
                                  hud.campResources.ore >= upCost.ore
                              );
                              const mStats = computeAllyStats(m.role, m.level, hud.eraIndex, {
                                isCommander: false,
                                upgradeTier: m.upgradeTier ?? 0,
                              });
                              const mCarryCap = getAllyCarryCapacity(m.role);
                              return (
                                <div
                                  key={m.id}
                                  className="rounded-lg bg-black/25 border border-white/10 p-2 text-[10px] flex flex-col justify-between gap-1.5"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-bold text-stone-100 truncate">{m.name}</span>
                                      <span className="text-[9px] text-amber-300 shrink-0">
                                        {'★'.repeat(vTier)}{'☆'.repeat(3 - vTier)}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-1 text-[9px]">
                                      <span className={m.role === 'flier' ? 'text-sky-300 font-semibold' : 'text-teal-300'}>
                                        {SQUAD_CLASS_LABELS[m.role]}{m.role === 'flier' ? ' · Полёт' : ''} · Ур.{m.level}/{regMaxLvl}
                                      </span>
                                      {m.carryingKind && (
                                        <span className="rounded bg-emerald-500/20 px-1 text-[8px] text-emerald-200 inline-flex items-center gap-0.5 font-mono-num">
                                          <ResourceIcon kind={carryLabels[m.carryingKind].icon} size={9} />
                                          {m.carryingCount ?? 1}/{mCarryCap}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-emerald-300/90 text-[9px] font-mono-num tabular-nums">
                                      HP {Math.round(m.hp)}/{Math.round(m.maxHp)} · Рюкз.{mCarryCap}
                                    </div>
                                    <div className="text-stone-400 text-[8.5px] font-mono-num tabular-nums">
                                      Сил {mStats.strength} · Лов {mStats.agility} · Вын {mStats.endurance} · Брн {mStats.armor}
                                    </div>
                                  </div>
                                  {upCost ? (
                                    <button
                                      type="button"
                                      data-testid={`upgrade-ally-${m.id}`}
                                      disabled={!canUpgrade}
                                      onClick={() => onUpgradeAlly(m.id)}
                                      className={`w-full rounded px-1.5 py-1 text-[9px] font-bold flex items-center justify-center gap-1 font-mono-num ${
                                        canUpgrade
                                          ? 'bg-teal-400/90 hover:bg-teal-300 text-slate-950 cursor-pointer'
                                          : 'bg-white/10 text-stone-500 cursor-not-allowed'
                                      }`}
                                    >
                                      <span>↑{m.level + 1}</span>
                                      <span className="inline-flex items-center gap-0.5"><Dna className="w-2.5 h-2.5" />{upCost.dna}</span>
                                      <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={10} />{upCost.wood}</span>
                                    </button>
                                  ) : (
                                    <div className="text-[9px] text-amber-300 font-semibold text-center">Макс. ★★★</div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Compact Footer */}
            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-white/10 bg-[#0a1d22]">
              <button
                type="button"
                onClick={onSleep}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/40 px-3.5 py-1.5 text-xs font-semibold text-indigo-100 cursor-pointer"
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Сон [R]</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenCampModal(false);
                  onOpenEditor();
                }}
                className="flex items-center gap-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
              >
                <Dna className="w-3.5 h-3.5" />
                <span>Редактор [T]</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIPLOMACY & TRADE MODAL */}
      {!isAdventureUi && activeDiplomacyFaction && gameState === 'playing' && (
        <div
          data-testid="diplomacy-modal"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/78 p-4"
        >
          {(() => {
            const access = evaluateDiplomacyAccess({
              intellect: metrics.core.intellect,
              hasSpeechMouth,
              eraIndex: hud.eraIndex,
              relation: activeDiplomacyFaction.relation,
            });
            return (
              <div className="w-full max-w-[540px] rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full border border-white/60"
                      style={{ backgroundColor: activeDiplomacyFaction.primaryColor }}
                    />
                    <div>
                      <h2 className="font-display text-lg font-bold">{activeDiplomacyFaction.name}</h2>
                      <p className="text-[11px] text-stone-300">
                        {activeDiplomacyFaction.biomeLabel} · Эп.{activeDiplomacyFaction.eraIndex}
                        {activeDiplomacyFaction.eraSubStage === 1 ? '★' : ''} ·{' '}
                        {activeDiplomacyFaction.relation === 'destroyed'
                          ? 'Окончательно уничтожено'
                          : activeDiplomacyFaction.relation === 'captured'
                            ? 'Захвачено вами'
                            : activeDiplomacyFaction.relation === 'vassal'
                              ? `Вассал (${formatDurationMMSS(activeDiplomacyFaction.treatyTimer ?? 0)})`
                              : activeDiplomacyFaction.relation === 'tributary'
                                ? `Данник (${formatDurationMMSS(activeDiplomacyFaction.treatyTimer ?? 0)} · сборов ${activeDiplomacyFaction.tributeCollectionsLeft ?? 0}/3)`
                                : activeDiplomacyFaction.relation === 'allied'
                                  ? 'Союзник'
                                  : activeDiplomacyFaction.relation === 'hostile'
                                    ? 'Враждебно'
                                    : 'Мирное племя'}
                        {(activeDiplomacyFaction.conquestShieldTimer ?? 0) > 0 && (
                          <span className="ml-1.5 text-amber-300 font-mono-num">
                            · Щит {formatDurationMMSS(activeDiplomacyFaction.conquestShieldTimer ?? 0)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDiplomacy(null)}
                    className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-teal-200/90 bg-white/5 rounded-xl px-3 py-2 border border-white/10">
                  {access.reason}
                </p>

                {/* Vassal / Allied Kingdom Borrowed Warrior Levy (Max 1 per kingdom, +1 bonus slot over base squad cap for vassals!) */}
                {access.canSummonVassalLevy && (() => {
                  const vassalBonus = computeVassalBonusSquadSlots(hud.factions);
                  const baseMaxSquad = Math.max(0, hud.maxSquadSize - vassalBonus);
                  const levyCheck = canSummonVassalLevy(
                    activeDiplomacyFaction,
                    hud.squadMembers,
                    baseMaxSquad,
                    hud.factions
                  );
                  return (
                    <div className="rounded-xl bg-teal-500/12 border border-teal-400/40 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-teal-200">
                          Призвать воина королевства в отряд (макс. 1{activeDiplomacyFaction.relation === 'vassal' ? ' · +1 слот сверх лимита' : ''})
                        </div>
                        <div className="text-[10px] text-stone-300">
                          Берёт 1 бойца из гарнизона ({activeDiplomacyFaction.garrisonSize}/6){activeDiplomacyFaction.relation === 'vassal' ? ' сверх базового лимита отряда' : ''}. После конца вассалитета или смены стороны он вернётся домой с полученной прокачкой!
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="summon-vassal-levy-btn"
                        disabled={!levyCheck.ok}
                        onClick={() => onSummonVassalLevy(activeDiplomacyFaction.id)}
                        className={`rounded-lg px-3 py-1.5 text-[10px] font-bold shrink-0 ${
                          levyCheck.ok
                            ? 'bg-teal-400 hover:bg-teal-300 text-slate-950 cursor-pointer'
                            : 'bg-white/10 text-stone-400 cursor-not-allowed'
                        }`}
                      >
                        {levyCheck.ok ? 'Призвать бойца' : levyCheck.reason ?? 'Недоступно'}
                      </button>
                    </div>
                  );
                })()}

                {/* Unique Neighboring Tribe Mercenary Recruitment */}
                {access.canHireMercenary && (() => {
                  const merc = TRIBE_MERCENARY_CATALOG[activeDiplomacyFaction.id];
                  const canHireMerc =
                    hud.recruitedCount < hud.maxSquadSize &&
                    hud.dnaPoints >= merc.cost.dna &&
                    hud.campResources.wood >= merc.cost.wood &&
                    hud.campResources.stone >= merc.cost.stone &&
                    hud.campResources.ore >= merc.cost.ore;
                  return (
                    <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-emerald-200">
                            Уникальный боец племени: {merc.unitName}
                          </div>
                          <div className="text-[10px] text-stone-300">{merc.description}</div>
                        </div>
                        <button
                          type="button"
                          disabled={!canHireMerc}
                          onClick={() => onHireTribeMercenary(activeDiplomacyFaction.id)}
                          className={`rounded-lg px-3 py-1.5 text-[10px] font-bold shrink-0 ${
                            canHireMerc
                              ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 cursor-pointer'
                              : 'bg-white/10 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          Нанять ({merc.cost.dna} ДНК · {merc.cost.wood} дер.
                          {merc.cost.stone > 0 ? ` · ${merc.cost.stone} кам.` : ''}
                          {merc.cost.ore > 0 ? ` · ${merc.cost.ore} руды` : ''})
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {access.canNegotiate && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Handshake className="w-4 h-4" /> Обмен ресурсами
                    </div>
                    {NEUTRAL_TRADE_OFFERS.map((offer) => (
                      <div
                        key={offer.id}
                        className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-stone-100">{offer.label}</div>
                          <div className="text-[10px] text-stone-400">
                            Отдать: {offer.giveLabel} → Получить: <span className="text-teal-300">{offer.getLabel}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onFactionTrade(offer.id)}
                          className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                        >
                          Обмен
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {access.canAlly && (
                    <button
                      type="button"
                      onClick={() => onFactionAlliance(activeDiplomacyFaction.id)}
                      className="rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      Заключить союз (35 ДНК)
                    </button>
                  )}
                  {access.canDemandTribute && (() => {
                    const tribPay = computeTributePayout(activeDiplomacyFaction.eraIndex);
                    const tribCd = Math.ceil(activeDiplomacyFaction.tributeCooldown ?? 0);
                    const tribLeft = activeDiplomacyFaction.tributeCollectionsLeft ?? 0;
                    const tribBlocked =
                      tribCd > 0 || (activeDiplomacyFaction.relation === 'tributary' && tribLeft <= 0);
                    return (
                      <button
                        type="button"
                        disabled={tribBlocked}
                        onClick={() => onFactionTribute(activeDiplomacyFaction.id)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                          tribBlocked
                            ? 'bg-white/5 border-white/10 text-stone-400 cursor-not-allowed'
                            : 'bg-amber-500/25 hover:bg-amber-500/40 border-amber-400/40 text-amber-200 cursor-pointer'
                        }`}
                      >
                        {tribCd > 0
                          ? `Дань через ${formatDurationMMSS(tribCd)}`
                          : activeDiplomacyFaction.relation === 'tributary'
                            ? `Собрать 4× дань (+${tribPay.dna} ДНК · ост. ${tribLeft}/3)`
                            : `Собрать 4× дань (+${tribPay.dna} ДНК)`}
                      </button>
                    );
                  })()}
                  {activeDiplomacyFaction.relation !== 'captured' &&
                    activeDiplomacyFaction.relation !== 'vassal' &&
                    activeDiplomacyFaction.relation !== 'destroyed' && (
                      <button
                        type="button"
                        onClick={() => onFactionAttack(activeDiplomacyFaction.id)}
                        className="rounded-xl bg-rose-600/80 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer flex items-center gap-1.5 ml-auto"
                      >
                        <Shield className="w-3.5 h-3.5" /> Штурмовать
                      </button>
                    )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* SETTLEMENT CONQUEST CHOICE MODAL (2-step selection + confirmation + accidental-click guard!) */}
      {!isAdventureUi && conquestFaction && gameState === 'playing' && (() => {
        const nextLootNum = (conquestFaction.lootCount ?? 0) + 1;
        const willDestroy = nextLootNum >= 2;
        const tribPay = computeTributePayout(conquestFaction.eraIndex);
        const choiceSummary: Record<ConquestChoice, { title: string; detail: string; accent: string }> = {
          loot: {
            title: willDestroy ? 'Разграбить и уничтожить (2/2)' : 'Разграбить поселение (1/2)',
            detail: willDestroy
              ? `Поселение «${conquestFaction.name}» будет уничтожено навсегда, вы заберёте +${65 + conquestFaction.eraIndex * 30} ДНК и ресурсы.`
              : `Вы заберёте +${65 + conquestFaction.eraIndex * 30} ДНК и ресурсы, поселение получит щит на 3 минуты.`,
            accent: 'bg-rose-500 hover:bg-rose-400 text-white',
          },
          tribute: {
            title: 'Обложить 4× данью (8 мин)',
            detail: `Племя «${conquestFaction.name}» будет выплачивать +${tribPay.dna} ДНК до 3 раз (раз в 2 мин) в течение 8 минут.`,
            accent: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
          },
          vassal: {
            title: 'Сделать вассалом (8 мин)',
            detail: `«${conquestFaction.name}» заключит мир на 8 минут, пришлёт патрули и позволит призвать 1 бойца в ваш отряд.`,
            accent: 'bg-emerald-400 hover:bg-emerald-300 text-slate-950',
          },
        };
        const selectOption = (choice: ConquestChoice) => {
          if (conquestClickShield) return;
          setPendingConquestChoice(choice);
        };
        const confirmOption = () => {
          if (!pendingConquestChoice || conquestClickShield) return;
          const chosen = pendingConquestChoice;
          setPendingConquestChoice(null);
          onConquestChoice(conquestFaction.id, chosen);
        };
        return (
          <div
            data-testid="conquest-modal"
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#061317]/82 p-4"
          >
            <div className="w-full max-w-[560px] rounded-2xl bg-[#10242a] border border-amber-400/45 p-5 text-stone-100 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-amber-300 flex items-center gap-2">
                    <Crown className="w-5 h-5" /> Поселение повержено!
                  </h2>
                  <p className="text-xs text-stone-300 mt-0.5">
                    Главное здание племени <strong className="text-white">{conquestFaction.name}</strong> разрушено. Выберите вариант и подтвердите решение:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseConquest}
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className={`grid grid-cols-1 gap-2.5 transition-opacity ${conquestClickShield ? 'opacity-65 pointer-events-none' : ''}`}>
                <button
                  type="button"
                  data-testid="conquest-loot-btn"
                  disabled={conquestClickShield}
                  onClick={() => selectOption('loot')}
                  className={`text-left rounded-xl p-3.5 transition cursor-pointer border ${
                    pendingConquestChoice === 'loot'
                      ? 'bg-rose-500/32 border-rose-300 ring-2 ring-rose-300/60'
                      : 'bg-rose-500/15 hover:bg-rose-500/26 border-rose-400/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-rose-200 inline-flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-rose-400" />
                      <span>{willDestroy ? 'Разграбить и уничтожить (2/2)' : 'Разграбить поселение (1/2)'}</span>
                    </span>
                    <span className="text-[11px] font-mono-num font-bold text-amber-300">
                      +{65 + conquestFaction.eraIndex * 30} ДНК + ресурсы
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-300 mt-1">
                    {willDestroy
                      ? 'Второй грабёж окончательно уничтожит это поселение навсегда!'
                      : 'Забрать казну и ресурсы. Поселение получит защиту от повторного нападения на 3 минуты (2-й грабёж уничтожит его навсегда).'}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="conquest-tribute-btn"
                  disabled={conquestClickShield}
                  onClick={() => selectOption('tribute')}
                  className={`text-left rounded-xl p-3.5 transition cursor-pointer border ${
                    pendingConquestChoice === 'tribute'
                      ? 'bg-amber-500/32 border-amber-300 ring-2 ring-amber-300/60'
                      : 'bg-amber-500/15 hover:bg-amber-500/26 border-amber-400/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-amber-200 inline-flex items-center gap-1.5">
                      <ResourceIcon kind="dna" size={15} />
                      <span>Обложить 4× данью (8 мин)</span>
                    </span>
                    <span className="text-[11px] font-mono-num font-bold text-teal-200">
                      +{tribPay.dna} ДНК · до 3× раз в 2 мин
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-300 mt-1">
                    4-кратная дань до 3 раз (не чаще 1 раза в 2 минуты). Через 8 минут королевство снова станет независимым.
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="conquest-vassal-btn"
                  disabled={conquestClickShield}
                  onClick={() => selectOption('vassal')}
                  className={`text-left rounded-xl p-3.5 transition cursor-pointer border ${
                    pendingConquestChoice === 'vassal'
                      ? 'bg-emerald-500/32 border-emerald-300 ring-2 ring-emerald-300/60'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/26 border-emerald-400/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-emerald-200 inline-flex items-center gap-1.5">
                      <HudActionIcon kind="shield" size={15} className="text-emerald-300" />
                      <span>Сделать вассалом (8 мин)</span>
                    </span>
                    <span className="text-[11px] font-mono-num font-bold text-emerald-300">
                      Мир 8 мин · +1 боец в отряд
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-300 mt-1">
                    Не нападает 8 минут, присылает патрули и позволяет призвать 1 бойца из их гарнизона в ваш отряд (вернётся домой с прокачкой).
                  </p>
                </button>
              </div>

              {pendingConquestChoice ? (
                <div
                  data-testid="conquest-confirm-bar"
                  className="rounded-xl bg-[#09181d] border border-amber-300/45 p-3.5 space-y-2.5"
                >
                  <div className="text-xs text-stone-200">
                    <span className="text-amber-300 font-bold">Подтвердите выбор: </span>
                    <strong className="text-white">{choiceSummary[pendingConquestChoice].title}</strong>
                    <p className="text-[11px] text-stone-300 mt-0.5">{choiceSummary[pendingConquestChoice].detail}</p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      data-testid="conquest-cancel-btn"
                      onClick={() => setPendingConquestChoice(null)}
                      className="rounded-lg bg-white/10 hover:bg-white/18 px-3.5 py-2 text-xs font-semibold text-stone-200 cursor-pointer"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      data-testid="conquest-confirm-btn"
                      onClick={confirmOption}
                      className={`rounded-lg px-4 py-2 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${choiceSummary[pendingConquestChoice].accent}`}
                    >
                      <Check className="w-4 h-4" />
                      <span>Подтвердить</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2 text-[11px] text-stone-300 text-center">
                  {conquestClickShield
                    ? 'Защита от случайного нажатия в бою...'
                    : 'Нажмите на нужный вариант выше, затем подтвердите выбор'}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* RESPONSIVE TOUCH CONTROLS FOR ANDROID PHONE & TABLET */}
      {touchControlsEnabled &&
        gameState === 'playing' &&
        !modalOpen &&
        !focusMode &&
        onTouchJoystick &&
        onTouchLook &&
        onTouchAttack &&
        onTouchToggleAim &&
        onTouchJump &&
        onTouchGuard &&
        onTouchRise && (
          <TouchControlsOverlay
            isAiming={hud.isAiming}
            isGuarding={hud.isGuarding}
            reconCamActive={hud.reconCamActive}
            hasContextHint={Boolean(hud.contextHint)}
            onJoystick={onTouchJoystick}
            onLook={onTouchLook}
            onAttack={onTouchAttack}
            onToggleAim={onTouchToggleAim}
            onJump={onTouchJump}
            onRiseHold={onTouchRise}
            onGuardHold={onTouchGuard}
            onInteract={onTriggerInteract}
            onToggleReconCam={onToggleReconCam}
          />
        )}

      {/* PAUSE / ONLINE MENU OVERLAY */}
      {gameState === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/78 px-3">
          {pauseHelpOpen ? (
            <div
              data-testid="pause-help-panel"
              className="w-full max-w-lg max-h-[86vh] overflow-y-auto rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-amber-300" />
                  <span>Подсказка · Управление</span>
                </h2>
                <button
                  type="button"
                  data-testid="pause-help-back-btn"
                  onClick={() => setPauseHelpOpen(false)}
                  className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-semibold text-stone-100 cursor-pointer"
                >
                  ← Назад
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                {[
                  {
                    group: 'Движение',
                    rows: [
                      ['WASD', 'Движение'],
                      ['Shift', 'Бег / ускорение'],
                      ['Space', 'Прыжок / взлёт'],
                      ['Ctrl', 'Нырнуть / спуск'],
                      ['B', 'Вид сверху'],
                    ],
                  },
                  {
                    group: 'Бой и защита',
                    rows: [
                      ['ЛКМ / F', 'Ближний удар'],
                      ['ПКМ + ЛКМ / Q', 'Прицел и выстрел'],
                      ['X', 'Защита (неуязвимость 1с · КД 6с)'],
                      ['Tab', 'Смена ближнего оружия'],
                    ],
                  },
                  {
                    group: 'Выживание и мир',
                    rows: [
                      ['E', 'Лагерь / добыча / действие'],
                      ['T', 'Редактор существа'],
                      ['C', 'Поесть (лечение)'],
                      ['R', 'Сон / отдых'],
                      ['V', 'Вызвать / убрать транспорт (Alt — сменить)'],
                      ['M', 'Карта мира'],
                    ],
                  },
                  {
                    group: 'Отряд и меню',
                    rows: [
                      ['1 – 5', 'За мной / Атака / Сбор / Стоп / Лечиться'],
                      ['6 / 7 / 8', 'Строй / Мечи-стрелы / Таран'],
                      ['F1 – F3', 'Метки: Цель / Защита / Штурм'],
                      ['Alt', 'Показать / скрыть курсор'],
                      ['Esc / P', 'Пауза'],
                    ],
                  },
                ].map((sec) => (
                  <div key={sec.group} className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-amber-300">{sec.group}</div>
                    <div className="space-y-1">
                      {sec.rows.map(([keyLabel, desc]) => (
                        <div key={keyLabel} className="flex items-center justify-between gap-2 text-[10px]">
                          <kbd className="rounded bg-black/45 border border-white/15 px-1.5 py-0.5 font-mono-num font-bold text-teal-200 shrink-0">
                            {keyLabel}
                          </kbd>
                          <span className="text-stone-200 text-right">{desc}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="w-full max-w-sm rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-2xl font-bold">{hud.coopRoom ? 'Меню' : 'Пауза'}</h2>
                {hud.coopRoom && (
                  <span
                    data-testid="coop-no-pause-badge"
                    className="rounded-lg bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                  >
                    Онлайн · без паузы
                  </span>
                )}
              </div>
              {hud.coopRoom && (
                <p className="text-[11px] text-stone-300 mb-3">
                  В сетевой игре мир идёт в реальном времени.
                </p>
              )}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onResume}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" /> Продолжить
                </button>
                <button
                  type="button"
                  onClick={onOpenEditor}
                  className="flex items-center justify-center gap-2 rounded-xl bg-teal-500/20 border border-teal-400/35 py-2 text-sm font-semibold text-teal-200 hover:bg-teal-500/30 cursor-pointer"
                >
                  <Dna className="w-4 h-4" /> Редактор существа [T]
                </button>
                <button
                  type="button"
                  data-testid="pause-help-btn"
                  onClick={() => setPauseHelpOpen(true)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-500/18 border border-amber-400/40 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/28 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-amber-300" /> Подсказка (все кнопки)
                </button>
                <button
                  type="button"
                  onClick={onOpenCoopModal}
                  className="flex items-center justify-center gap-2 rounded-xl bg-sky-500/20 border border-sky-400/35 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                >
                  <Users className="w-4 h-4" /> Онлайн кооператив
                </button>
                {onToggleAutoAim && (
                  <button
                    type="button"
                    data-testid="pause-auto-aim-toggle-btn"
                    onClick={onToggleAutoAim}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold cursor-pointer transition ${
                      autoAimEnabled
                        ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/28'
                        : 'bg-sky-500/25 border-sky-400/55 text-sky-100 hover:bg-sky-500/35'
                    }`}
                  >
                    <Crosshair className="w-4 h-4" />
                    {autoAimEnabled ? 'Автонаведение: ВКЛ' : 'Ручной прицел'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="pause-graphics-btn"
                  onClick={() => setGraphicsOpen(true)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-teal-500/20 border border-teal-400/40 py-2 text-xs font-semibold text-teal-100 hover:bg-teal-500/30 cursor-pointer"
                >
                  <Sliders className="w-4 h-4 text-amber-300" />
                  Графика ({graphicsPresetShortLabel})
                </button>
                <button
                  type="button"
                  data-testid="pause-touch-controls-toggle-btn"
                  onClick={toggleTouchControls}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold cursor-pointer transition ${
                    touchControlsEnabled
                      ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 hover:bg-amber-400/30'
                      : 'bg-white/8 border-white/15 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-amber-300" />
                  Сенсорное управление: {touchControlsEnabled ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2 text-xs font-semibold hover:bg-white/15 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Экспорт ДНК (JSON)
                </button>
                <button
                  type="button"
                  onClick={onBackToMenu}
                  className="rounded-xl bg-white/5 py-2 text-xs text-stone-300 hover:bg-white/10 cursor-pointer"
                >
                  Главное меню
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {gameState === 'gameover' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#180a0d]/82">
          <div className="w-full max-w-sm rounded-2xl bg-[#1f1317] border border-rose-400/35 p-5 text-stone-100 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold text-rose-300 mb-1">Вожак пал</h2>
            <p className="text-xs text-stone-300 mb-4">
              {hud.coopRoom?.autoReviveSec && hud.coopRoom.autoReviveSec > 0
                ? `Напарник может поднять вас [E], или автовозрождение через ${Math.ceil(hud.coopRoom.autoReviveSec)} сек…`
                : 'Стая вытащила вас к гнезду. ДНК и эпоха сохранены.'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onRespawn}
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Возродиться
              </button>
              <button
                type="button"
                onClick={onOpenEditor}
                className="rounded-xl bg-white/10 py-2 text-xs font-semibold hover:bg-white/15 cursor-pointer"
              >
                Редактор существа
              </button>
            </div>
          </div>
        </div>
      )}
      <GraphicsSettingsModal
        open={graphicsOpen}
        settings={activeGraphicsSettings}
        onChange={handleGraphicsChange}
        onClose={() => setGraphicsOpen(false)}
      />
    </div>
  );
};
