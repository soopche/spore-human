import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Car,
  Check,
  Compass,
  Copy,
  Crosshair,
  Crown,
  Dna,
  Download,
  Eye,
  EyeOff,
  Flame,
  Handshake,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer,
  Pause,
  Play,
  Plus,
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
import { ALLY_CARRY_RETURN_THRESHOLD } from '../core/combatSystem';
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
  SQUAD_CLASS_ROLES_DESC,
  SquadClass,
  SquadCombatStance,
  SquadFormation,
  TRIBE_MERCENARY_CATALOG,
  TacticalOrderState,
  TacticalPingKind,
  canSummonVassalLevy,
  computeTributePayout,
  computeVassalBonusSquadSlots,
  evaluateDiplomacyAccess,
  getAllyLevelUpgradeCost,
  getAllyMaxLevel,
  getAllyVisualTier,
  getSquadRankTitle,
  getSquadRecruitCost,
  getUnitTrainingDurationSeconds,
} from '../core/factionsSystem';
import { DIET_LABELS, WEAPONS_BY_ID, WEAPONS_CATALOG } from '../core/partsCatalog';
import {
  ComputedCreatureMetrics,
  CoreStats,
  getEffectiveMaxStamina,
} from '../core/stats';
import {
  VEHICLES_BY_ID,
  VehicleFleetState,
  VehicleId,
  canAffordCampCost,
  computeVehiclePerformance,
  evaluateVehicleAccess,
  formatResourceCostLabel,
} from '../core/vehiclesSystem';
import { VisionProfile } from '../core/visionSystem';
import { BIOME_LABELS, BiomeType } from '../three/terrain';
import {
  DEFAULT_MQTT_COOP_SETTINGS,
  MqttCoopSettings,
  MqttSettlementRecord,
} from '../net/mqttRoom';
import { MapMarkerEntity, WorldMapModal } from './WorldMapModal';
import { HudActionIcon, HudActionIconKind, ResourceIcon, ResourceIconKind } from './GameIcons';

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
  onRampart: boolean;
  activeVehicleId: VehicleId | null;
  vehicles: VehicleFleetState;
  reconCamActive: boolean;
  pointerLocked: boolean;
  cursorFree: boolean;
  nearNest: boolean;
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
    telegraphWarning: string | null;
  } | null;
  activeRaid: {
    factionName: string;
    remainingRaiders: number;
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
  onJumpFreeCamToBase?: () => void;
  onDevAdvanceEscalation?: () => void;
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
  onTouchGuard?: (held: boolean) => void;
  onTouchRise?: (held: boolean) => void;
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
  onJumpFreeCamToBase,
  onDevAdvanceEscalation,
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
  onTouchGuard,
  onTouchRise,
}) => {
  const [devOpen, setDevOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coopPanelOpen, setCoopPanelOpen] = useState(false);
  const [coopSettingsOpen, setCoopSettingsOpen] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);
  const [vehicleMenuOpen, setVehicleMenuOpen] = useState(false);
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

      {/* COMPACT TOP-CENTER RADAR / COMPASS (Hidden in Focus Mode) */}
      {!focusMode && (
        <div
          data-testid="world-compass"
          aria-label="Компас"
          className="fixed top-[50px] right-2.5 sm:top-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 w-[184px] sm:w-[210px] rounded-xl bg-[#0a1e24]/85 border border-white/15 px-2 sm:px-2.5 py-1 shadow-lg"
        >
          <div className="flex items-center justify-between text-[9px] font-mono-num text-stone-400/90">
            <span>З</span>
            <span className="inline-flex items-center gap-1 text-teal-300 font-semibold">
              <Compass className="w-2.5 h-2.5" />
              {Math.round(((hud.cameraYawDeg % 360) + 360) % 360)}°
            </span>
            <span>В</span>
          </div>
          <div className="relative h-3.5 mt-0.5 overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-amber-400/45 -translate-x-1/2" />
            {hud.compassMarkers.map((mk) => (
              <div
                key={mk.id}
                title={`${mk.label} (${mk.distance}м)`}
                className="absolute top-0.5 -translate-x-1/2 flex items-center gap-0.5"
                style={{ left: `${mk.offsetPct}%` }}
              >
                <span
                  className={
                    mk.kind === 'boss'
                      ? 'w-2.5 h-2.5 rotate-45 border border-yellow-200 inline-block'
                      : 'w-2 h-2 rounded-full border border-slate-950'
                  }
                  style={{ backgroundColor: mk.color }}
                />
              </div>
            ))}
          </div>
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

      {/* ACTIVE BOSS HEALTH BAR & DODGEABLE TELEGRAPH WARNING */}
      {hud.activeBoss && !hud.isRespawning && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="boss-health-bar"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-20 w-[330px] sm:w-[400px] space-y-1.5"
        >
          <div className="rounded-xl bg-[#180a0d]/90 border border-rose-500/55 px-3 py-2 shadow-2xl">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200">
                <Skull className="w-3.5 h-3.5 text-rose-400" />
                {hud.activeBoss.name}
              </span>
              <span className="font-mono-num text-[10px] text-rose-200">
                {Math.round(hud.activeBoss.hp)} / {hud.activeBoss.maxHp}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/60 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  hud.activeBoss.state === 'staggered' ? 'bg-amber-400' : 'bg-rose-500'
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
                  : 'bg-rose-600/95 border-amber-300 text-white animate-pulse'
              }`}
            >
              {hud.activeBoss.telegraphWarning}
            </div>
          )}
        </div>
      )}

      {/* ACTIVE AI TRIBE RAID WARNING BANNER */}
      {hud.activeRaid && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="raid-alert-banner"
          className="fixed top-28 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-rose-950/92 border border-rose-400/60 px-3.5 py-1.5 text-xs font-bold text-rose-100 shadow-xl flex items-center gap-2"
        >
          <Flame className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Набег племени «{hud.activeRaid.factionName}» на ваш лагерь! Врагов: {hud.activeRaid.remainingRaiders}
          </span>
        </div>
      )}

      {/* FALLEN MAIN HALL PENDING CONQUEST RECOVERY BANNER */}
      {hud.pendingConquestFactionId && !conquestFaction && gameState === 'playing' && !modalOpen && (() => {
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
        </div>

        {!focusMode && (
          <>
            <div className="mt-2 grid grid-cols-3 gap-1 text-[9px] font-mono-num text-center">
              <button
                type="button"
                onClick={onEatBestFood}
                title="Голод — нажмите чтобы поесть (C)"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-orange-300 cursor-pointer flex items-center justify-center gap-0.5"
              >
                <ResourceIcon kind="food" size={11} />
                <span>{Math.round(hud.hunger)}%</span>
              </button>
              <button
                type="button"
                onClick={onDrinkReserve}
                title="Жажда — нажмите чтобы попить"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-sky-300 cursor-pointer flex items-center justify-center gap-0.5"
              >
                <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                <span>{Math.round(hud.thirst)}%</span>
              </button>
              <button
                type="button"
                onClick={onSleep}
                title="Бодрость (R в лагере)"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-violet-300 cursor-pointer flex items-center justify-center gap-0.5"
              >
                <HudActionIcon kind="star" size={10} className="text-violet-300" />
                <span>{Math.round(100 - hud.fatigue)}%</span>
              </button>
            </div>

            {/* Always-Visible Eat Food to Heal Button [C] + Guard / Shield Stance Indicator [X] */}
            <button
              type="button"
              data-testid="hud-eat-heal-btn"
              onClick={onEatBestFood}
              title="Съесть еду для плавного восстановления HP и сытости (клавиша C)"
              className={`mt-1.5 w-full rounded-lg border px-2 py-1 text-[10px] font-bold flex items-center justify-between transition cursor-pointer ${
                totalFoodCount <= 0
                  ? 'bg-white/5 border-white/10 text-stone-400 hover:bg-white/10'
                  : (hud.foodHealBuffer ?? 0) > 0.5
                    ? 'bg-lime-500/24 border-lime-300/55 text-lime-100 hover:bg-lime-500/35'
                    : hpPct < 85 || hud.hunger < 65
                      ? 'bg-emerald-500/28 border-emerald-300/60 text-emerald-100 hover:bg-emerald-500/40'
                      : 'bg-emerald-500/16 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/28'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <ResourceIcon kind="food" size={12} />
                {(hud.foodHealBuffer ?? 0) > 0.5
                  ? `Лечение +${Math.ceil(hud.foodHealBuffer ?? 0)} [C]`
                  : 'Поесть [C]'}
              </span>
              <span className="font-mono-num">{totalFoodCount}</span>
            </button>

            <div
              data-testid="hud-guard-badge"
              data-active={hud.isGuarding ? 'true' : 'false'}
              title="Удерживайте X для блока: −50% урона от выстрелов и ближнего боя"
              className={`mt-1 w-full rounded-lg border px-2 py-0.5 text-[10px] font-bold flex items-center justify-between transition ${
                hud.isGuarding
                  ? 'bg-sky-500/35 border-sky-300 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                  : 'bg-white/5 border-white/10 text-stone-300'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <HudActionIcon kind="shield" size={12} className={hud.isGuarding ? 'text-sky-200' : 'text-sky-400'} />
                {hud.isGuarding ? 'БЛОК АКТИВЕН' : 'Защита [X]'}
              </span>
              <span className="font-mono-num text-[9px] text-sky-300">−50%</span>
            </div>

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
        {/* Compact DNA chip -> Click to expand Time, Biome, Era, Vision & Resources */}
        {!focusMode && (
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
        {!focusMode && hud.coopRoom ? (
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
          !focusMode && (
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
        {!focusMode && (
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

      {/* EXPANDABLE DETAILS POPOVER (opens when clicking DNA chip) */}
      {detailsOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="hud-details-popover"
          className="pointer-events-auto fixed top-12 right-3 z-30 w-[256px] rounded-xl bg-[#0a1e24]/96 border border-white/15 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div>
              <div className="font-bold text-amber-300">{save.species}</div>
              <div className="text-[10px] text-stone-400 flex items-center gap-1.5">
                <span>Ур.{hud.playerLevel} ({hud.playerXp}/{hud.playerNextXp})</span>
                <span>·</span>
                <span>{DIET_LABELS[save.diet]}</span>
              </div>
            </div>
            <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Закрыть сводку" className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono-num font-bold text-stone-100">
              {isNight ? <Moon className="w-3.5 h-3.5 text-indigo-300" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
              {formatClock(hud.timeOfDay)}
            </span>
            <span className="text-[10px] text-amber-200 font-semibold">
              День {hud.dayCount} · Инт {metrics.core.intellect}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <div className="rounded bg-white/5 px-2 py-1">
              <span className="text-stone-400 block">Эпоха</span>
              <span className="font-bold text-teal-300">{eraDef.name}</span>
            </div>
            <div className="rounded bg-white/5 px-2 py-1">
              <span className="text-stone-400 block">Биом</span>
              <span className="font-bold text-emerald-300">{BIOME_LABELS[hud.currentBiome]}</span>
            </div>
            <div className="rounded bg-white/5 px-2 py-1">
              <span className="text-stone-400 block">Обзор глаз</span>
              <span className="font-bold text-sky-300">{hud.vision.effectiveRangeMeters} м</span>
            </div>
            <div className="rounded bg-white/5 px-2 py-1">
              <span className="text-stone-400 block">База</span>
              <span className="font-bold text-amber-200 truncate block">
                {PLAYABLE_SETTLEMENTS.find((s) => s.id === homeSettlementId)?.name ?? 'Гнездо'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded bg-white/5 px-2 py-1 text-[10px] font-mono-num">
            <span title="Дерево" className="inline-flex items-center gap-1"><ResourceIcon kind="wood" size={12} /> {hud.campResources.wood}</span>
            <span title="Камень" className="inline-flex items-center gap-1"><ResourceIcon kind="stone" size={12} /> {hud.campResources.stone}</span>
            <span title="Руда" className="inline-flex items-center gap-1"><ResourceIcon kind="ore" size={12} /> {hud.campResources.ore}</span>
            <span title="Морской жемчуг" className="inline-flex items-center gap-1"><ResourceIcon kind="pearls" size={12} /> {hud.pearls}</span>
            <span title="Плоды" className="inline-flex items-center gap-1"><ResourceIcon kind="food" size={12} /> {hud.fruits}</span>
            <span title="Рыба" className="inline-flex items-center gap-1"><ResourceIcon kind="fish" size={12} /> {hud.fish}</span>
          </div>

          {(hud.worldEscalationTier ?? 0) > 0 && (
            <div
              data-testid="world-escalation-badge"
              className="flex items-center justify-between rounded-lg bg-rose-500/15 border border-rose-400/30 px-2 py-1 text-[10px] font-bold text-rose-200"
            >
              <span>Усиление фауны и боссов</span>
              <span className="font-mono-num text-amber-300">
                +{(hud.worldEscalationTier ?? 0) * 20}% ({hud.worldEscalationTier}/8)
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setDetailsOpen(false);
              onOpenCampModal(true);
            }}
            className="w-full rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/30 py-1.5 text-[10px] font-bold text-teal-200 cursor-pointer"
          >
            Открыть лагерь и эволюцию
          </button>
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
                </div>
                <div>
                  <div className="text-[9px] text-stone-400 mb-1">Эпоха (0–5):</div>
                  <div className="grid grid-cols-6 gap-1">
                    {([0, 1, 2, 3, 4, 5] as EraIndex[]).map((ei) => (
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
        <div className="fixed bottom-[216px] sm:bottom-24 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] sm:max-w-none text-center rounded-xl bg-[#0a1f25]/92 border border-teal-300/35 px-3 sm:px-3.5 py-1 text-[10px] sm:text-[11px] font-semibold text-teal-100 shadow-lg transition-all pointer-events-none">
          {hud.toast}
        </div>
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

      {/* VEHICLE PICKER POPOVER (Craft Costs + Durability + Repair!) */}
      {vehicleMenuOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="vehicle-menu"
          className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-30 w-[370px] rounded-2xl bg-[#0a1e24]/96 border border-sky-400/35 p-3 text-stone-100 shadow-2xl space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-300 flex items-center gap-2">
              <Car className="w-3.5 h-3.5" />
              <span>Транспорт</span>
              <span className="text-[10px] font-mono-num text-stone-300 flex items-center gap-2 bg-white/6 px-2 py-0.5 rounded-md">
                <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="wood" size={12} /> {hud.campResources.wood}</span>
                <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="stone" size={12} /> {hud.campResources.stone}</span>
                <span className="inline-flex items-center gap-0.5"><ResourceIcon kind="ore" size={12} /> {hud.campResources.ore}</span>
              </span>
            </span>
            <button type="button" onClick={() => setVehicleMenuOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-[270px] overflow-y-auto">
            {vehicleStatuses.map((vs) => {
              const active = hud.activeVehicleId === vs.def.id;
              const perf = computeVehiclePerformance(vs.def, metrics.core.intellect);
              const needCost = vs.broken ? vs.def.repairCost : vs.def.craftCost;
              const affordable = vs.crafted && !vs.broken ? true : canAffordCampCost(hud.campResources, needCost);
              const hpPctVeh = vs.crafted ? Math.round((vs.hp / Math.max(1, vs.maxHp)) * 100) : 0;
              return (
                <div
                  key={vs.def.id}
                  data-testid={`vehicle-card-${vs.def.id}`}
                  className={`w-full rounded-xl border p-2 transition ${
                    active
                      ? 'bg-sky-500/25 border-sky-300'
                      : vs.broken
                        ? 'bg-rose-950/35 border-rose-400/45'
                        : vs.canDrive
                          ? 'bg-white/6 border-white/15'
                          : 'bg-black/25 border-white/10 opacity-70'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!vs.canDrive}
                    onClick={() => {
                      onSelectVehicle(active ? null : vs.def.id);
                      if (vs.crafted && !vs.broken) setVehicleMenuOpen(false);
                    }}
                    className={`w-full text-left ${vs.canDrive ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-white flex items-center gap-1">
                        {vs.def.domain === 'water' ? <Anchor className="w-3 h-3 text-sky-300" /> : <Car className="w-3 h-3 text-amber-300" />}
                        {vs.def.name}
                      </span>
                      <span
                        className={`text-[10px] font-mono-num font-bold shrink-0 ${
                          active
                            ? 'text-sky-200'
                            : !vs.canDrive
                              ? 'text-stone-400'
                              : vs.broken
                                ? affordable
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                                : !vs.crafted
                                  ? affordable
                                    ? 'text-emerald-300'
                                    : 'text-rose-300'
                                  : 'text-teal-300'
                        }`}
                      >
                        {active
                          ? 'Выйти'
                          : !vs.canDrive
                            ? vs.missingReason
                            : !vs.crafted
                              ? `Построить: ${formatResourceCostLabel(vs.def.craftCost)}`
                              : vs.broken
                                ? `Сломан · Починить: ${formatResourceCostLabel(vs.def.repairCost)}`
                                : `${perf.topSpeed} м/с · Сесть`}
                      </span>
                    </div>
                    <p className="text-[9px] text-stone-300 mt-0.5">{vs.def.description}</p>
                    {!vs.crafted && (
                      <div className="mt-1 flex items-center justify-between text-[9px] font-mono-num text-stone-400">
                        <span>Постройка: {formatResourceCostLabel(vs.def.craftCost)}</span>
                        <span>Прочность: {vs.maxHp} HP</span>
                      </div>
                    )}
                  </button>
                  {vs.crafted && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1">
                        <div className="flex justify-between text-[9px] font-mono-num text-stone-300 mb-0.5">
                          <span>{vs.broken ? 'Сломан' : 'Прочность'}</span>
                          <span>
                            {vs.hp}/{vs.maxHp}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              hpPctVeh > 55 ? 'bg-sky-400' : hpPctVeh > 25 ? 'bg-amber-400' : 'bg-rose-500'
                            }`}
                            style={{ width: `${hpPctVeh}%` }}
                          />
                        </div>
                      </div>
                      {vs.hp < vs.maxHp && (
                        <button
                          type="button"
                          onClick={() => onRepairVehicle(vs.def.id)}
                          className="rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 px-2 py-0.5 text-[9px] font-bold text-amber-100 cursor-pointer shrink-0 inline-flex items-center gap-1"
                        >
                          <Wrench className="w-2.5 h-2.5" />
                          <span>{formatResourceCostLabel(vs.def.repairCost)}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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

          {/* Vehicle Dock Button (V) with live hull HP when riding! */}
          <button
            type="button"
            data-testid="vehicle-toggle-btn"
            onClick={() => setVehicleMenuOpen((o) => !o)}
            title="Транспорт по эпохам (V)"
            className={`rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
              activeVehicleDef
                ? 'bg-sky-400 text-slate-950 border-sky-200'
                : 'bg-[#0a1e24]/88 border-white/15 text-sky-200 hover:bg-[#13323b]'
            }`}
          >
            <Car className="w-3.5 h-3.5 shrink-0" />
            <span>
              {activeVehicleDef
                ? `${activeVehicleDef.shortName} ${activeVehicleState?.hp ?? activeVehicleDef.maxHp}/${activeVehicleDef.maxHp}`
                : 'V Трансп.'}
            </span>
          </button>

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
        open={mapOpen}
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
      {campModalOpen && gameState === 'playing' && (
        <div
          data-testid="camp-modal"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/78 p-4"
        >
          <div className="w-full max-w-[740px] max-h-[86vh] overflow-y-auto rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-300" />
                  <span>{eraDef.settlementTitle}</span>
                  <span className="text-xs font-normal text-teal-300">({eraDef.name})</span>
                </h2>
                <p className="text-[11px] text-stone-300">{eraDef.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenCampModal(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Era & Sub-Stage Advancement */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4" /> Развитие поселения ·{' '}
                  <span className="text-teal-200">
                    {hud.eraSubStage === 0 ? 'Подэтап I (База)' : 'Подэтап II (Укреплено)'}
                  </span>
                </span>
                <span className="text-[11px] font-mono-num text-stone-300 flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1" title="Дерево"><ResourceIcon kind="wood" size={13} /> {hud.campResources.wood}</span>
                  <span className="inline-flex items-center gap-1" title="Камень"><ResourceIcon kind="stone" size={13} /> {hud.campResources.stone}</span>
                  <span className="inline-flex items-center gap-1" title="Руда"><ResourceIcon kind="ore" size={13} /> {hud.campResources.ore}</span>
                  <span className="inline-flex items-center gap-1" title="Жемчуг"><ResourceIcon kind="pearls" size={13} /> {hud.pearls}</span>
                </span>
              </div>

              {hud.eraResearch ? (
                <div
                  data-testid="era-research-card"
                  className="rounded-xl bg-amber-500/12 border border-amber-400/45 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-amber-200 inline-flex items-center gap-1.5">
                      <HudActionIcon kind="clock" size={14} className="text-amber-300" />
                      <span>Идёт прокачка: {hud.eraResearch.targetTitle}</span>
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
                  <div className="text-[10px] text-stone-300">
                    Нельзя перепрыгивать эпохи мгновенно — дождитесь завершения текущего перехода.
                  </div>
                </div>
              ) : eraCheck.actionKind !== 'max' ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="text-[11px] text-stone-200 space-y-1">
                      <div>
                        <span className="text-stone-400">
                          {eraCheck.actionKind === 'substage' ? 'Шаг 1 — Укрепление эпохи: ' : 'Шаг 2 — Новая эпоха: '}
                        </span>
                        <strong className="text-white">{eraCheck.targetTitle}</strong>
                      </div>
                      <div className="text-[10px] text-stone-300">{eraCheck.targetDescription}</div>
                    </div>
                    {(() => {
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
                          className={`rounded-xl px-4 py-2 text-xs font-bold transition shrink-0 flex items-center gap-1.5 ${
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

                  {/* Color-coded Resource Requirements (Red when missing, Green when met) */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-stone-300 flex items-center justify-between">
                      <span>Необходимые ресурсы лагеря:</span>
                      {!allEraResourcesMet && (
                        <span className="text-rose-300 font-bold">Не хватает ресурсов!</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {eraCheck.resourceChecks.map((rc) => {
                        const iconKind: ResourceIconKind =
                          rc.key === 'wood' ? 'wood' : rc.key === 'stone' ? 'stone' : 'ore';
                        return (
                          <div
                            key={rc.key}
                            className={`rounded-lg border px-2.5 py-1 text-[10px] flex items-center justify-between font-mono-num ${
                              rc.met
                                ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-100'
                                : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <ResourceIcon kind={iconKind} size={13} />
                              <span>{rc.label}</span>
                            </span>
                            <span className="font-bold">
                              {rc.have}/{rc.need} {rc.met ? '✓' : '✕'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Multi-Task Requirements (Always 5 achievable quests — complete ANY 3 of 5) */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold flex items-center justify-between">
                      <span className="text-teal-200/95">
                        Выполните любые {eraCheck.requiredPathsCount} из {eraCheck.pathOptions.length} заданий ({eraCheck.metPathsCount}/{eraCheck.requiredPathsCount}):
                      </span>
                      <span
                        className={
                          eraCheck.metPathsCount >= eraCheck.requiredPathsCount
                            ? 'text-emerald-300 font-bold'
                            : 'text-amber-300'
                        }
                      >
                        {eraCheck.metPathsCount >= eraCheck.requiredPathsCount
                          ? 'Задачи выполнены ✓'
                          : `Нужно ещё ${eraCheck.requiredPathsCount - eraCheck.metPathsCount}`}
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
                          <span className="font-semibold">{po.label}</span>
                          <span className="shrink-0 font-mono-num text-[9px]">
                            {po.met ? '✓ Готово' : po.missing.join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-teal-300 font-semibold">
                  Столица и Космодром полностью укреплены! Ваш вид готов к выходу на орбиту.
                </div>
              )}

              <div className="grid grid-cols-6 gap-1 pt-1">
                {ERAS_CATALOG.map((e) => {
                  const isCurrent = e.index === hud.eraIndex;
                  const passed = e.index < hud.eraIndex;
                  return (
                    <div
                      key={e.index}
                      className={`rounded-md px-1.5 py-1 text-center text-[9px] font-semibold border ${
                        isCurrent
                          ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                          : passed
                            ? 'bg-teal-500/20 border-teal-400/40 text-teal-200'
                            : 'bg-white/5 border-white/10 text-stone-500'
                      }`}
                    >
                      Эп.{e.index}
                      {isCurrent && (hud.eraSubStage === 1 ? ' ★' : ' ·')}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weapons Rack */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <Swords className="w-4 h-4" /> Ближнее оружие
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
                          {unlocked ? `${w.damage} ур.` : `Эп.${w.eraRequired}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                <div className="text-xs font-bold text-teal-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Дальний бой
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
                          {unlocked ? `${w.damage} ур.` : `Эп.${w.eraRequired}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Base Armory & Finite Ammo Resupply */}
            <div
              data-testid="camp-ammo-section"
              className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-300">
                  Боеприпасы и снабжение базы
                </span>
                <span className="text-[10px] text-stone-400">
                  Камни — с земли · Дротики/стрелы — из дерева · Болты/пули/ячейки — только на базе
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {AMMO_TYPES.map((type) => {
                  const rule = AMMO_RULES[type];
                  const count = hud.ammo[type] ?? 0;
                  const full = count >= rule.maxStack;
                  const costParts: string[] = [];
                  if (rule.baseCostWood > 0) costParts.push(`${rule.baseCostWood} дер.`);
                  if (rule.baseCostStone > 0) costParts.push(`${rule.baseCostStone} кам.`);
                  if (rule.baseCostOre > 0) costParts.push(`${rule.baseCostOre} руды`);
                  if (rule.baseCostPearls > 0) costParts.push(`${rule.baseCostPearls} жемч.`);
                  const sourceTag =
                    rule.source === 'world_stone'
                      ? 'земля/база'
                      : rule.source === 'wood'
                        ? 'дерево/база'
                        : 'только база';
                  return (
                    <div
                      key={type}
                      className="rounded-lg bg-black/25 border border-white/10 p-2 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-stone-100 inline-flex items-center gap-1">
                          {rule.icon === 'stone' ? (
                            <ResourceIcon kind="stone" size={12} />
                          ) : (
                            <HudActionIcon kind={rule.icon as HudActionIconKind} size={12} className="text-amber-300" />
                          )}
                          <span>{rule.name}</span>
                        </span>
                        <span
                          className={`font-mono-num text-[10px] font-bold ${
                            count === 0 ? 'text-rose-300' : 'text-teal-300'
                          }`}
                        >
                          {count}/{rule.maxStack}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-stone-400">
                        <span>{sourceTag}</span>
                        <span className="font-mono-num text-amber-200/90">
                          +{rule.baseRefillBatch} за {costParts.join(' · ')}
                        </span>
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
                        {full ? 'Полный запас' : 'Пополнить на базе'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Squad Roster, Commander Customization, Upgrades & Era-Gated Progression */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2.5">
              {(() => {
                const recruitedAllies = hud.squadMembers.filter((m) => m.recruited);
                const commander = recruitedAllies.find((m) => m.isCommander) ?? null;
                const regularAllies = recruitedAllies.filter((m) => !m.isCommander);
                const carryLabels: Record<'wood' | 'stone' | 'ore' | 'fruit', { icon: ResourceIconKind; text: string }> = {
                  wood: { icon: 'wood', text: 'Несёт дерево' },
                  stone: { icon: 'stone', text: 'Несёт камень' },
                  ore: { icon: 'ore', text: 'Несёт руду' },
                  fruit: { icon: 'food', text: 'Несёт плоды' },
                };
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                          <Users className="w-4 h-4" /> Отряд ({hud.recruitedCount}
                          {queuedSquadCount > 0 ? `+${queuedSquadCount}` : ''}/{hud.maxSquadSize})
                        </span>
                        {hud.hasCityGuard && (
                          <span
                            data-testid="city-guard-status"
                            className="rounded-md bg-sky-500/20 border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-bold text-sky-200 inline-flex items-center gap-1"
                          >
                            <HudActionIcon kind="shield" size={11} />
                            <span>Страж города на посту</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {(['infantry', 'archer', 'gatherer', 'guardian'] as SquadClass[]).map((role) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => setHireRole(role)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                              hireRole === role ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-stone-300'
                            }`}
                          >
                            {SQUAD_CLASS_LABELS[role]} ({getUnitTrainingDurationSeconds(role)}с)
                          </button>
                        ))}
                        <button
                          type="button"
                          data-testid="recruit-squad-btn"
                          disabled={!canAffordRecruit}
                          onClick={() => onRecruitAlly(hireRole)}
                          className={`rounded-md px-2.5 py-0.5 text-[10px] font-bold flex items-center gap-1 ${
                            canAffordRecruit
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-white/10 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          {hud.maxSquadSize <= 0 ? (
                            <span>Откроется в Эп.1</span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              {!commander && !hud.recruitQueue?.some((q) => q.isCommander) && <HudActionIcon kind="crown" size={11} />}
                              <span>
                                {!commander && !hud.recruitQueue?.some((q) => q.isCommander) ? 'Полководец: ' : ''}
                                {recruitCost.dna} ДНК · {recruitCost.wood} дер.
                                {recruitCost.stone > 0 ? ` · ${recruitCost.stone} кам.` : ''}
                                {recruitCost.ore > 0 ? ` · ${recruitCost.ore} руды` : ''} · {getUnitTrainingDurationSeconds(hireRole)}с
                              </span>
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Active Timed Unit Training Queue (Guard 60s, Infantry/Archer 45s, Gatherer 30s) */}
                    {hud.recruitQueue && hud.recruitQueue.length > 0 && (
                      <div
                        data-testid="recruit-queue-panel"
                        className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 px-2.5 py-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200">
                          <span>Обучение бойцов ({hud.recruitQueue.length})</span>
                          <span className="font-mono-num text-amber-200">
                            {formatDurationMMSS(hud.recruitQueue[0].remainingSeconds)}
                          </span>
                        </div>
                        {hud.recruitQueue.map((item, qi) => {
                          const pct = Math.max(
                            0,
                            Math.min(100, ((item.totalSeconds - item.remainingSeconds) / Math.max(1, item.totalSeconds)) * 100)
                          );
                          return (
                            <div key={item.id} className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10px] text-stone-200">
                                <span>
                                  {qi === 0 ? 'Обучается: ' : `В очереди #${qi + 1}: `}
                                  <strong className="text-white">{item.name}</strong> ({SQUAD_CLASS_LABELS[item.role]})
                                </span>
                                <span className="font-mono-num text-emerald-300">
                                  {Math.ceil(item.remainingSeconds)}с / {item.totalSeconds}с
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-black/40 overflow-hidden">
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

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className="text-stone-400">
                        {hud.squadUnlockHint ?? SQUAD_CLASS_ROLES_DESC[hireRole]}
                      </span>
                      <span className="text-amber-200/85 inline-flex items-center gap-1">
                        <HudActionIcon kind="crown" size={11} className="text-amber-300" />
                        <span>Капитан бессмертен (до ур.{MAX_COMMANDER_LEVEL}) · воины и Страж (до ур.{MAX_ALLY_LEVEL})</span>
                      </span>
                    </div>

                    {/* Autonomous City Guard Card (Level 1..10) */}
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
                          className="rounded-xl bg-sky-500/10 border border-sky-400/35 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <HudActionIcon kind="shield" size={14} className="text-sky-300 shrink-0" />
                            <div>
                              <div className="text-xs font-bold text-sky-200">
                                Страж города · Ур.{guardLvl}/{MAX_ALLY_LEVEL}
                              </div>
                              <div className="text-[10px] text-stone-300">
                                Охраняет ворота ·{' '}
                                <span className="text-emerald-300 font-semibold">
                                  HP {Math.round(hud.cityGuardHp ?? 92)}/{Math.round(hud.cityGuardMaxHp ?? 92)}
                                </span>
                              </div>
                            </div>
                          </div>
                          {guardUpCost ? (
                            <button
                              type="button"
                              data-testid="upgrade-city-guard-btn"
                              disabled={!canUpgradeGuard}
                              onClick={onUpgradeCityGuard}
                              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                                canUpgradeGuard
                                  ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer'
                                  : 'bg-white/10 text-stone-400 cursor-not-allowed'
                              }`}
                            >
                              Улучшить → ур.{guardLvl + 1} ({guardUpCost.dna} ДНК · {guardUpCost.wood} дер.
                              {guardUpCost.stone > 0 ? ` · ${guardUpCost.stone} кам.` : ''}
                              {guardUpCost.ore > 0 ? ` · ${guardUpCost.ore} руды` : ''})
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-sky-300">
                              Макс. ур. {MAX_ALLY_LEVEL}/{MAX_ALLY_LEVEL}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {/* Main Hero Commander Card (Customizable Color + Upgrades up to Lv 20 + 60s Revive) */}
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
                                  <span className="inline-flex items-center gap-1">
                                    <HudActionIcon kind="crown" size={12} className="text-amber-300" />
                                    <span>{commander.name}</span>
                                  </span>
                                  <span className="text-[10px] text-amber-300">
                                    {'★'.repeat(vTier)}{'☆'.repeat(3 - vTier)}
                                  </span>
                                  {commander.carryingKind && (
                                    <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] text-emerald-200 inline-flex items-center gap-1">
                                      <ResourceIcon kind={carryLabels[commander.carryingKind].icon} size={11} />
                                      <span>
                                        {carryLabels[commander.carryingKind].text} ({commander.carryingCount ?? 1}/{ALLY_CARRY_RETURN_THRESHOLD})
                                      </span>
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-stone-300">
                                  {SQUAD_CLASS_LABELS[commander.role]} · {getSquadRankTitle(commander.level)} · Ур.{commander.level}/{cmdMaxLvl} ·{' '}
                                  {(commander.reviveTimer ?? 0) > 0 ? (
                                    <span className="text-rose-300 font-bold inline-flex items-center gap-1">
                                      <HudActionIcon kind="clock" size={10} />
                                      <span>Воскрешение через {commander.reviveTimer}с</span>
                                    </span>
                                  ) : (
                                    <span className="text-emerald-300">
                                      HP {Math.round(commander.hp)}/{Math.round(commander.maxHp)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {upCost ? (
                              <button
                                type="button"
                                data-testid="upgrade-commander-btn"
                                disabled={!canUpgrade}
                                onClick={() => onUpgradeAlly(commander.id)}
                                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                                  canUpgrade
                                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                    : 'bg-white/10 text-stone-400 cursor-not-allowed'
                                }`}
                              >
                                Улучшить → ур.{commander.level + 1} ({upCost.dna} ДНК · {upCost.wood} дер.
                                {upCost.stone > 0 ? ` · ${upCost.stone} кам.` : ''}
                                {upCost.ore > 0 ? ` · ${upCost.ore} руды` : ''})
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold text-amber-300">
                                Макс. ур. {cmdMaxLvl}/{cmdMaxLvl} ★★★
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-stone-300 mr-1">Цвет Полководца:</span>
                            {COMMANDER_COLOR_SWATCHES.map((hex) => {
                              const selected = (commander.customColor || '#f59e0b').toLowerCase() === hex.toLowerCase();
                              return (
                                <button
                                  key={hex}
                                  type="button"
                                  data-testid={`commander-color-${hex.slice(1)}`}
                                  aria-label={`Цвет Полководца ${hex}`}
                                  onClick={() => onSetCommanderColor(hex)}
                                  className={`w-5 h-5 rounded-full cursor-pointer transition ${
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

                    {/* Regular Squad Allies (Up to Level 10 each) */}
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
                          return (
                            <div
                              key={m.id}
                              className="rounded-lg bg-black/25 border border-white/10 p-2 text-[10px] flex flex-col justify-between gap-1.5"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold text-stone-100">{m.name}</span>
                                  <span className="text-[9px] text-amber-300">
                                    {'★'.repeat(vTier)}{'☆'.repeat(3 - vTier)}
                                  </span>
                                </div>
                                <div className="text-teal-300">
                                  {SQUAD_CLASS_LABELS[m.role]}
                                  {m.vassalFactionId ? ' · Вассал' : m.originFactionId ? ' · Наёмник' : ''}
                                </div>
                                <div className="text-amber-300/90 text-[9px]">
                                  {getSquadRankTitle(m.level)} · Ур.{m.level}/{regMaxLvl} · HP {Math.round(m.hp)}/{Math.round(m.maxHp)}
                                </div>
                                {m.carryingKind && (
                                  <div className="text-[9px] text-emerald-300 mt-0.5 inline-flex items-center gap-1">
                                    <ResourceIcon kind={carryLabels[m.carryingKind].icon} size={11} />
                                    <span>
                                      {carryLabels[m.carryingKind].text} ({m.carryingCount ?? 1}/{ALLY_CARRY_RETURN_THRESHOLD})
                                    </span>
                                  </div>
                                )}
                              </div>
                              {upCost ? (
                                <button
                                  type="button"
                                  data-testid={`upgrade-ally-${m.id}`}
                                  disabled={!canUpgrade}
                                  onClick={() => onUpgradeAlly(m.id)}
                                  className={`w-full rounded px-2 py-0.5 text-[9px] font-bold ${
                                    canUpgrade
                                      ? 'bg-teal-400/90 hover:bg-teal-300 text-slate-950 cursor-pointer'
                                      : 'bg-white/10 text-stone-500 cursor-not-allowed'
                                  }`}
                                >
                                  → ур.{m.level + 1} ({upCost.dna} ДНК · {upCost.wood} дер.
                                  {upCost.stone > 0 ? ` · ${upCost.stone} кам.` : ''}
                                  {upCost.ore > 0 ? ` · ${upCost.ore} руды` : ''})
                                </button>
                              ) : (
                                <div className="text-[9px] text-amber-300 font-semibold text-center">
                                  Макс. ур. {regMaxLvl}/{regMaxLvl} ★★★
                                </div>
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

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onSleep}
                className="rounded-xl bg-indigo-500/25 hover:bg-indigo-500/40 px-4 py-2 text-xs font-semibold text-indigo-100 cursor-pointer"
              >
                Отдохнуть (R)
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenCampModal(false);
                  onOpenEditor();
                }}
                className="rounded-xl bg-teal-500 hover:bg-teal-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Редактор существа
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIPLOMACY & TRADE MODAL */}
      {activeDiplomacyFaction && gameState === 'playing' && (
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
      {conquestFaction && gameState === 'playing' && (() => {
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
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/75 px-3">
          <div className="w-full max-w-sm rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-1">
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
            <p className="text-[11px] text-stone-300 mb-4">
              {hud.coopRoom
                ? 'В сетевой игре мир и время продолжают идти в реальном времени.'
                : 'Мышь — обзор и прицел · ЛКМ — меч/удар · ПКМ+ЛКМ — стрельба · B — вид сверху · V — транспорт · M — карта'}
            </p>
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
                Редактор существа
              </button>
              <button
                type="button"
                onClick={onOpenCoopModal}
                className="flex items-center justify-center gap-2 rounded-xl bg-sky-500/20 border border-sky-400/35 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
              >
                <Users className="w-4 h-4" /> Онлайн кооператив (Комната)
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
                  {autoAimEnabled ? 'Автонаведение стрельбы: ВКЛ' : 'Ручной прицел (без автонаведения)'}
                </button>
              )}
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
    </div>
  );
};
