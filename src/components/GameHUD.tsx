import React, { useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Car,
  Check,
  Compass,
  Copy,
  Crown,
  Dna,
  Download,
  Eye,
  EyeOff,
  Flame,
  Handshake,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Shield,
  Skull,
  Sliders,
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
  EraSubStage,
  canAdvanceEra,
  getEraDefinition,
} from '../core/erasCatalog';
import {
  ConquestChoice,
  FORMATION_LABELS,
  FactionCampState,
  FactionId,
  NEUTRAL_TRADE_OFFERS,
  SQUAD_CLASS_LABELS,
  SQUAD_CLASS_ROLES_DESC,
  SquadClass,
  SquadFormation,
  TRIBE_MERCENARY_CATALOG,
  evaluateDiplomacyAccess,
  getSquadRankTitle,
  getSquadRecruitCost,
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
import { MapMarkerEntity, WorldMapModal } from './WorldMapModal';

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

export type GatherFocus = 'all' | 'food' | 'stone' | 'wood';

export const GATHER_FOCUS_OPTIONS: { id: GatherFocus; label: string; icon: string }[] = [
  { id: 'all', label: 'Всё', icon: '✦' },
  { id: 'food', label: 'Еда', icon: '🍖' },
  { id: 'stone', label: 'Камень', icon: '🪨' },
  { id: 'wood', label: 'Дерево', icon: '🪵' },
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
  squadMembers: SquadMemberRecord[];
  recruitedCount: number;
  maxSquadSize: number;
  recruitableNearby: boolean;
  hasBatteringRam: boolean;
  batteringRamCarrierName: string | null;
  meleeLevel: number;
  rangedLevel: number;
  equippedMeleeId: string;
  equippedRangedId: string;
  comboStep: 1 | 2 | 3;
  isAiming: boolean;
  hitmarkerActive: boolean;
  rearDanger: boolean;
  vision: VisionProfile;
  showVisionRing: boolean;
  cameraYawDeg: number;
  compassMarkers: CompassMarker[];
  mapEntities: MapMarkerEntity[];
  floatingDamages: FloatingDamage[];
  factions: FactionCampState[];
  killsCount: number;
  gatheredCount: number;
  sleeping: boolean;
  activeBoss: {
    id: string;
    name: string;
    title: string;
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
  onCraftOrToggleBatteringRam: () => void;
  onRecruitAlly: (role?: SquadClass) => void;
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
  onFactionAttack: (factionId: FactionId) => void;
  onConquestChoice: (factionId: FactionId, choice: ConquestChoice) => void;
  onCloseConquest: () => void;
  onDevAddDna: () => void;
  onDevAddResourcesXp: () => void;
  onDevSetEra: (era: EraIndex) => void;
  onDevToggleDayNight: () => void;
  onDevToggleVisionRing: () => void;
  onOpenCoopModal: () => void;
  onLeaveCoop: () => void;
  onSendCoopChat: (text: string) => void;
  onShareSaveToRoom: () => void;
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
  onCraftWoodAmmo,
  onResupplyAmmoAtBase,
  onResume,
  onRespawn,
  onOpenEditor,
  onBackToMenu,
  onExportJson,
  onSquadCommand,
  onPressGather,
  onSelectGatherFocus,
  onCycleFormation,
  onCraftOrToggleBatteringRam,
  onRecruitAlly,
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
  onFactionAttack,
  onConquestChoice,
  onCloseConquest,
  onDevAddDna,
  onDevAddResourcesXp,
  onDevSetEra,
  onDevToggleDayNight,
  onDevToggleVisionRing,
  onOpenCoopModal,
  onLeaveCoop,
  onSendCoopChat,
  onShareSaveToRoom,
}) => {
  const [devOpen, setDevOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coopPanelOpen, setCoopPanelOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);
  const [vehicleMenuOpen, setVehicleMenuOpen] = useState(false);
  const [hireRole, setHireRole] = useState<SquadClass>('infantry');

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
  const canAffordRecruit =
    hud.recruitedCount < hud.maxSquadSize &&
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

      {/* Floating Damage Numbers ONLY (zero permanent overhead labels!) */}
      {gameState === 'playing' && !modalOpen && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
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

      {/* CENTER RETICLE + HOVER/LOOK-AT TARGET INSPECTION (Hidden in Free Cursor Mode) */}
      {gameState === 'playing' && !modalOpen && !hud.cursorFree && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
          <div
            className={`relative flex items-center justify-center transition-all ${
              hud.isAiming ? 'w-9 h-9' : 'w-4 h-4'
            }`}
          >
            {hud.isAiming ? (
              <div className="w-8 h-8 rounded-full border-2 border-amber-300/90 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-300" />
              </div>
            ) : (
              <div className="w-1.5 h-1.5 rounded-full bg-white/75 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
            )}
            {hud.hitmarkerActive && (
              <div className="absolute inset-0 flex items-center justify-center text-rose-400 font-black text-base drop-shadow">
                ✕
              </div>
            )}
          </div>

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
          className="fixed top-3 left-1/2 -translate-x-1/2 z-20 w-[210px] rounded-xl bg-[#0a1e24]/85 border border-white/15 px-2.5 py-1 shadow-lg"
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

      {/* ACTIVE BOSS HEALTH BAR & DODGEABLE TELEGRAPH WARNING */}
      {hud.activeBoss && gameState === 'playing' && !modalOpen && (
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

      {/* Sleep dusk veil */}
      {hud.sleeping && (
        <div className="fixed inset-0 bg-[#07141b]/70 flex items-center justify-center">
          <div className="rounded-xl bg-[#0e242a] border border-teal-400/35 px-5 py-2.5 text-teal-100 font-display text-base">
            Отдых...
          </div>
        </div>
      )}

      {/* SLIM TOP-LEFT VITALS PANEL */}
      <div className="pointer-events-auto fixed top-3 left-3 w-[186px] rounded-xl bg-[#0a1e24]/85 border border-white/15 p-2 text-stone-100 shadow-lg">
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
                title="Голод — нажмите чтобы поесть (X)"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-orange-300 cursor-pointer"
              >
                🍖{Math.round(hud.hunger)}%
              </button>
              <button
                type="button"
                onClick={onDrinkReserve}
                title="Жажда — нажмите чтобы попить"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-sky-300 cursor-pointer"
              >
                💧{Math.round(hud.thirst)}%
              </button>
              <button
                type="button"
                onClick={onSleep}
                title="Бодрость (R в лагере)"
                className="rounded bg-white/8 hover:bg-white/15 py-0.5 text-violet-300 cursor-pointer"
              >
                ⚡{Math.round(100 - hud.fatigue)}%
              </button>
            </div>

            {/* Always-Visible Eat Food to Heal Button */}
            <button
              type="button"
              data-testid="hud-eat-heal-btn"
              onClick={onEatBestFood}
              title="Съесть еду для плавного восстановления HP и сытости (клавиша X)"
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
              <span>
                {(hud.foodHealBuffer ?? 0) > 0.5
                  ? `🍖 Лечение +${Math.ceil(hud.foodHealBuffer ?? 0)} [X]`
                  : '🍖 Поесть [X]'}
              </span>
              <span className="font-mono-num">{totalFoodCount}</span>
            </button>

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

      {/* COMPACT TOP-RIGHT BAR: Clickable DNA+Time pill + Map + Focus + Fullscreen + Dev + Audio + Pause */}
      <div className="pointer-events-auto fixed top-3 right-3 flex items-center gap-1.5">
        {/* Compact DNA + Time Pill -> Click to expand Details! */}
        {!focusMode && (
          <button
            type="button"
            data-testid="hud-details-toggle"
            onClick={() => setDetailsOpen((o) => !o)}
            title="Нажмите для подробностей (Эпоха, ресурсы, биом, обзор)"
            className="flex items-center gap-2 rounded-xl bg-[#0a1e24]/88 border border-white/15 hover:border-amber-300/50 px-2.5 py-1.5 text-stone-100 shadow-lg cursor-pointer transition"
          >
            <span className="inline-flex items-center gap-1 text-amber-300 font-mono-num text-xs font-bold">
              <Dna className="w-3.5 h-3.5" />
              {hud.dnaPoints}
            </span>
            <span className="text-white/25">·</span>
            <span className="inline-flex items-center gap-1 text-stone-200 font-mono-num text-[11px] font-semibold">
              {isNight ? <Moon className="w-3 h-3 text-indigo-300" /> : <Sun className="w-3 h-3 text-amber-300" />}
              {formatClock(hud.timeOfDay)}
            </span>
          </button>
        )}

        {/* Online Co-op Trigger (only shown in top row when NOT yet in a room; active room pill sits cleanly below to never overlap compass) */}
        {!focusMode && !hud.coopRoom && (
          <button
            type="button"
            data-testid="hud-open-coop-btn"
            onClick={onOpenCoopModal}
            title="Онлайн кооператив (создать или войти в комнату)"
            className="rounded-xl bg-[#0a1e24]/88 border border-sky-400/35 hover:bg-sky-950/90 px-2 py-1.5 text-[10px] font-bold text-sky-200 shadow-lg cursor-pointer flex items-center gap-1"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Кооп</span>
          </button>
        )}

        {/* Mouse Cursor Toggle Button (Alt) */}
        <button
          type="button"
          data-testid="cursor-mode-btn"
          onClick={onToggleCursorMode}
          aria-label={hud.cursorFree ? 'Вернуть обзор камерой (Alt)' : 'Вызвать курсор мыши (Alt)'}
          title={hud.cursorFree ? 'Вернуть управление камерой (Alt)' : 'Вызвать курсор мыши для выбора кнопок (Alt)'}
          className={`rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer transition flex items-center gap-1 ${
            hud.cursorFree
              ? 'bg-sky-400 text-slate-950 border-sky-200'
              : 'bg-[#0a1e24]/88 border-white/15 text-sky-200 hover:bg-[#13323b]'
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{hud.cursorFree ? 'Мышь: ВКЛ' : 'Мышь [Alt]'}</span>
        </button>

        {/* Map Button (M) */}
        {!focusMode && (
          <button
            type="button"
            data-testid="map-toggle-btn"
            onClick={onToggleMap}
            aria-label="Карта острова (M)"
            title="Карта острова (M)"
            className={`rounded-xl border px-2 py-1.5 text-xs font-bold shadow-lg cursor-pointer transition flex items-center gap-1 ${
              mapOpen
                ? 'bg-teal-400 text-slate-950 border-teal-300'
                : 'bg-[#0a1e24]/88 border-white/15 text-teal-200 hover:bg-[#13323b]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[10px]">M</span>
          </button>
        )}

        {/* Focus Mode Button (H) — Hide non-essential UI */}
        <button
          type="button"
          data-testid="focus-mode-btn"
          onClick={onToggleFocusMode}
          aria-label={focusMode ? 'Показать интерфейс (H)' : 'Режим фокуса — скрыть лишний интерфейс (H)'}
          title={focusMode ? 'Показать интерфейс (H)' : 'Фокус: убрать лишний интерфейс (H)'}
          className={`rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer transition flex items-center gap-1 ${
            focusMode
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-[#0a1e24]/88 border-white/15 text-stone-200 hover:bg-[#13323b]'
          }`}
        >
          {focusMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Фокус</span>
        </button>

        {/* Fullscreen Button */}
        <button
          type="button"
          data-testid="fullscreen-btn"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
          title={isFullscreen ? 'Свернуть экран' : 'На весь экран'}
          className="rounded-xl bg-[#0a1e24]/88 border border-white/15 p-1.5 text-stone-100 hover:bg-[#13323b] shadow-lg cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        {/* Compact Dev Toggle */}
        {!focusMode && (
          <button
            type="button"
            data-testid="dev-toggle"
            onClick={() => setDevOpen((o) => !o)}
            aria-label="Открыть панель Dev"
            title="Быстрый тест (Dev)"
            className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
              devOpen
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-[#0a1e24]/88 border-white/15 text-amber-200 hover:bg-[#13323b]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        )}

        {!focusMode && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="rounded-xl bg-[#0a1e24]/88 border border-white/15 p-1.5 text-stone-100 hover:bg-[#13323b] shadow-lg cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePause}
          aria-label="Пауза"
          className="rounded-xl bg-[#0a1e24]/88 border border-white/15 p-1.5 text-stone-100 hover:bg-[#13323b] shadow-lg cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* COMPACT CO-OP STATUS PILL + COPY LINK SUB-ROW (Cleanly below top-right controls so it never collides with compass) */}
      {!focusMode && hud.coopRoom && (
        <div className="pointer-events-auto fixed top-12 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="coop-hud-pill"
            onClick={() => setCoopPanelOpen((o) => !o)}
            title="Комната кооператива — чат, статус и управление"
            className="flex items-center gap-1.5 rounded-xl bg-sky-950/92 border border-sky-400/55 hover:border-sky-300 px-2.5 py-1 text-[11px] font-bold text-sky-100 shadow-lg cursor-pointer transition"
          >
            {hud.coopRoom.isHost ? (
              <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Users className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            )}
            <span className="font-mono-num text-amber-300">#{hud.coopRoom.code}</span>
            <span className="text-white/30">•</span>
            <span className="font-mono-num text-sky-100">
              {hud.coopRoom.playerCount}/{hud.coopRoom.maxPlayers ?? 4}
            </span>
            <span className="text-white/30">•</span>
            <span className="text-emerald-300 font-semibold">
              {hud.coopRoom.brokerLabel ?? 'MQTT'}
            </span>
            {hud.coopRoom.pingMs != null && (
              <>
                <span className="text-white/30">•</span>
                <span className="font-mono-num text-sky-200">{hud.coopRoom.pingMs} мс</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="coop-copy-link-btn"
            onClick={() => {
              const url = `${window.location.origin}${window.location.pathname}?room=${hud.coopRoom?.code}`;
              navigator.clipboard?.writeText(url).catch(() => {});
              setCopiedRoomLink(true);
              window.setTimeout(() => setCopiedRoomLink(false), 1800);
            }}
            title="Скопировать ссылку-приглашение в комнату"
            className="rounded-xl bg-[#0a232e]/92 hover:bg-sky-900/90 border border-sky-400/50 px-2.5 py-1 text-[10px] font-bold text-sky-100 shadow-lg cursor-pointer flex items-center gap-1 transition"
          >
            {copiedRoomLink ? (
              <Check className="w-3 h-3 text-emerald-300" />
            ) : (
              <Copy className="w-3 h-3 text-sky-200" />
            )}
            <span className="hidden sm:inline">{copiedRoomLink ? 'Скопировано' : 'Скопировать ссылку'}</span>
          </button>
        </div>
      )}

      {/* EXPANDABLE DNA / TIME / RESOURCES DETAILS POPOVER (opens when clicking DNA/Time pill) */}
      {detailsOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="hud-details-popover"
          className="pointer-events-auto fixed top-14 right-3 z-30 w-[250px] rounded-xl bg-[#0a1e24]/95 border border-white/15 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div>
              <div className="font-bold text-amber-300">{save.species}</div>
              <div className="text-[10px] text-stone-400">
                Ур.{hud.playerLevel} ({hud.playerXp}/{hud.playerNextXp} XP) · {DIET_LABELS[save.diet]}
              </div>
            </div>
            <button type="button" onClick={() => setDetailsOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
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
              <span className="text-stone-400 block">День / Интеллект</span>
              <span className="font-bold text-amber-200">Д.{hud.dayCount} · Инт {metrics.core.intellect}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 rounded bg-white/5 px-2 py-1 text-[10px] font-mono-num">
            <span>🪵 {hud.campResources.wood}</span>
            <span>🪨 {hud.campResources.stone}</span>
            <span>⛏️ {hud.campResources.ore}</span>
            <span title="Морской жемчуг (добывается с водных врагов и боссов)">🦪 {hud.pearls}</span>
            <span>🍎 {hud.fruits}</span>
            <span>🐟 {hud.fish}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDetailsOpen(false);
              onOpenCampModal(true);
            }}
            className="w-full rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/30 py-1 text-[10px] font-bold text-teal-200 cursor-pointer"
          >
            Открыть лагерь и эволюцию
          </button>
        </div>
      )}

      {/* CO-OP ROOM POPOVER (Room code, copy invite, quick chat, share save) */}
      {coopPanelOpen && hud.coopRoom && !focusMode && gameState === 'playing' && (
        <div
          data-testid="coop-room-popover"
          className="pointer-events-auto fixed top-[86px] right-3 z-30 w-[280px] rounded-xl bg-[#0a1e24]/96 border border-sky-400/45 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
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
            <button type="button" onClick={() => setCoopPanelOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}${window.location.pathname}?room=${hud.coopRoom?.code}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopiedRoomLink(true);
                window.setTimeout(() => setCopiedRoomLink(false), 1800);
              }}
              className="flex-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 py-1 text-[10px] font-bold text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              {copiedRoomLink ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              <span>{copiedRoomLink ? 'Скопировано' : 'Ссылка'}</span>
            </button>
            <button
              type="button"
              onClick={onShareSaveToRoom}
              title="Отправить текущее сохранение мира всем в комнате"
              className="flex-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 py-1 text-[10px] font-bold text-amber-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Раздать мир</span>
            </button>
          </div>

          <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg bg-black/30 p-2 text-[10px]">
            {hud.coopRoom.chatMessages.length === 0 ? (
              <div className="text-stone-500 text-center py-2">Чат сессии пуст</div>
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

      {/* COLLAPSIBLE DEV PANEL */}
      {devOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="dev-panel"
          className="pointer-events-auto fixed top-14 right-3 z-30 w-[256px] rounded-xl bg-[#091c22]/96 border border-amber-400/40 p-3 text-stone-100 shadow-2xl space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-300">Dev · Быстрый тест</span>
            <button type="button" onClick={() => setDevOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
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
          <button
            type="button"
            onClick={onOpenEditor}
            className="w-full rounded-lg bg-white/10 hover:bg-white/20 py-1 text-[10px] font-semibold text-stone-100 cursor-pointer"
          >
            Редактор вида
          </button>
        </div>
      )}

      {/* TOAST & CONTEXT ACTION PROMPT */}
      {hud.toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 rounded-xl bg-[#0a1f25]/92 border border-teal-300/35 px-3.5 py-1 text-[11px] font-semibold text-teal-100 shadow-lg">
          {hud.toast}
        </div>
      )}

      {hud.contextHint && !modalOpen && (
        <button
          type="button"
          onClick={onTriggerInteract}
          className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 rounded-xl bg-amber-400/95 hover:bg-amber-300 px-3.5 py-1 text-xs font-bold text-slate-950 shadow-xl cursor-pointer"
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
              <span className="text-[10px] font-mono-num text-stone-300 flex items-center gap-1.5 bg-white/6 px-2 py-0.5 rounded-md">
                <span>🪵 {hud.campResources.wood}</span>
                <span>🪨 {hud.campResources.stone}</span>
                <span>⛏ {hud.campResources.ore}</span>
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
                          <span>{vs.broken ? '💥 Сломан' : 'Прочность'}</span>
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
                          className="rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 px-2 py-0.5 text-[9px] font-bold text-amber-100 cursor-pointer shrink-0"
                        >
                          🔧 {formatResourceCostLabel(vs.def.repairCost)}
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

      {/* SLIM BOTTOM ACTION DOCK (Hidden in Focus Mode!) */}
      {!focusMode && (
        <div className="pointer-events-auto fixed bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 max-w-[98vw] whitespace-nowrap">
          {/* Compact Ranged Ammo Badge ONLY (no melee club/stick text!) */}
          <div className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/88 border border-white/15 px-2 py-1 text-stone-100 shadow-lg text-[10px] shrink-0">
            <div
              data-testid="ranged-ammo-readout"
              className={`rounded-lg px-2 py-1 font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                currentAmmoCount <= 0
                  ? 'bg-rose-900/75 text-rose-200 border border-rose-400/50'
                  : 'bg-white/8 text-teal-200'
              }`}
              title={`${rangedWeapon.name} — ${currentAmmoRule.outOfAmmoHint}`}
            >
              <span>{currentAmmoRule.icon}</span>
              <span className="text-amber-300">ПКМ</span>
              <span className="font-mono-num">
                {currentAmmoCount}/{currentAmmoRule.maxStack}
              </span>
              {currentAmmoRule.source === 'wood' && currentAmmoCount < currentAmmoRule.maxStack && (
                <button
                  type="button"
                  data-testid="quick-craft-wood-ammo-btn"
                  onClick={() => onCraftWoodAmmo(currentAmmoType)}
                  title={`Смастерить +${currentAmmoRule.craftPerWood} «${currentAmmoRule.name}» из 1 дерева (🪵)`}
                  className="rounded bg-amber-400/90 hover:bg-amber-300 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 cursor-pointer"
                >
                  +🪵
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

          {/* Squad Orders (1-6: 5 = Лечиться, 6 = Клин; 3 = Сбор with Focus Submenu above) */}
          <div
            aria-label="Команды отряда"
            className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/88 border border-white/15 px-2 py-1 shadow-lg shrink-0"
          >
            <span className="text-[10px] font-mono-num text-teal-300 font-bold px-1 whitespace-nowrap shrink-0">
              {hud.recruitedCount}/{hud.maxSquadSize}
            </span>
            {commands.map((c) => {
              const active = hud.squadCommand === c.id;
              if (c.id === 'gather') {
                return (
                  <div key={c.id} className="relative shrink-0">
                    {active && hud.gatherMenuOpen && (
                      <div
                        data-testid="gather-focus-menu"
                        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-40 w-[132px] rounded-xl bg-[#091c22]/96 border border-amber-400/55 p-1.5 shadow-2xl space-y-1"
                      >
                        <div className="px-1 text-[9px] font-bold text-amber-300 flex items-center justify-between">
                          <span>Акцент сбора</span>
                          <span className="opacity-75">[3]</span>
                        </div>
                        {GATHER_FOCUS_OPTIONS.map((opt) => {
                          const isSelected = hud.gatherFocus === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              data-testid={`gather-focus-${opt.id}`}
                              onClick={() => onSelectGatherFocus(opt.id)}
                              className={`w-full rounded-lg px-2 py-1 text-left text-[10px] font-bold flex items-center justify-between cursor-pointer transition ${
                                isSelected
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-white/8 text-stone-100 hover:bg-white/15'
                              }`}
                            >
                              <span>
                                {opt.icon} {opt.label}
                              </span>
                              {isSelected && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <button
                      type="button"
                      data-testid="squad-gather-btn"
                      onClick={onPressGather}
                      title="3 — Сбор (нажмите ещё раз, чтобы выбрать акцент: Еда / Камень / Дерево / Всё)"
                      className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer transition whitespace-nowrap shrink-0 flex items-center gap-1 ${
                        active ? 'bg-amber-400 text-slate-950' : 'bg-white/8 text-stone-200 hover:bg-white/15'
                      }`}
                    >
                      <span className="opacity-65">3</span>
                      <span>{c.label}</span>
                      {active && hud.gatherFocus !== 'all' && (
                        <span className="text-[9px] font-extrabold">{activeGatherOption.icon}</span>
                      )}
                    </button>
                  </div>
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
            {hud.recruitedCount > 0 && (
              <button
                type="button"
                data-testid="battering-ram-btn"
                onClick={onCraftOrToggleBatteringRam}
                title={
                  hud.hasBatteringRam
                    ? `Таран для ворот несёт ${hud.batteringRamCarrierName ?? 'союзник'} (приказ 2 Атака — пробивает ворота в 4.5× быстрее!)`
                    : 'Смастерить таран для ворот (🪵10, 🪨4) — понесёт ваш союзник!'
                }
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  hud.hasBatteringRam
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100 hover:bg-amber-500/45'
                    : 'bg-white/8 border-white/15 text-amber-200 hover:bg-white/15'
                }`}
              >
                {hud.hasBatteringRam ? '🪵 Таран ✓' : '🪵 Таран'}
              </button>
            )}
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

          {/* Era 5 Hover Recon Camera Button */}
          {activeVehicleDef?.hasReconCam && (
            <button
              type="button"
              onClick={onToggleReconCam}
              title="Бортовая разведкамера (C)"
              className={`rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-lg cursor-pointer flex items-center gap-1 ${
                hud.reconCamActive
                  ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                  : 'bg-[#0a1e24]/88 border-white/15 text-cyan-200'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>C</span>
            </button>
          )}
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
                <span className="text-[11px] font-mono-num text-stone-300">
                  🪵 {hud.campResources.wood} · 🪨 {hud.campResources.stone} · ⛏️ {hud.campResources.ore} · 🦪 {hud.pearls}
                </span>
              </div>

              {eraCheck.actionKind !== 'max' ? (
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
                    <button
                      type="button"
                      data-testid="advance-era-btn"
                      disabled={!eraCheck.canAdvance}
                      onClick={onAdvanceEra}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition shrink-0 ${
                        eraCheck.canAdvance
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                          : 'bg-white/10 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {eraCheck.actionLabel}
                    </button>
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
                        const icon = rc.key === 'wood' ? '🪵' : rc.key === 'stone' ? '🪨' : '⛏️';
                        return (
                          <div
                            key={rc.key}
                            className={`rounded-lg border px-2.5 py-1 text-[10px] flex items-center justify-between font-mono-num ${
                              rc.met
                                ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-100'
                                : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                            }`}
                          >
                            <span>
                              {icon} {rc.label}
                            </span>
                            <span className="font-bold">
                              {rc.have}/{rc.need} {rc.met ? '✓' : '✕'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Multi-Task Requirements (1 task for Sub-Stage, 2 different tasks for Next Era) */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold flex items-center justify-between">
                      <span className="text-teal-200/95">
                        Выполните задачи развития ({eraCheck.metPathsCount}/{eraCheck.requiredPathsCount}):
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
                  if (rule.baseCostWood > 0) costParts.push(`🪵${rule.baseCostWood}`);
                  if (rule.baseCostStone > 0) costParts.push(`🪨${rule.baseCostStone}`);
                  if (rule.baseCostOre > 0) costParts.push(`⛏️${rule.baseCostOre}`);
                  if (rule.baseCostPearls > 0) costParts.push(`🦪${rule.baseCostPearls}`);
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
                        <span className="font-bold text-stone-100">
                          {rule.icon} {rule.name}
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
                          +{rule.baseRefillBatch} за {costParts.join(' ')}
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

            {/* Squad Roster & Recruitment (DNA + Resources + Permadeath Warning) */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> Отряд ({hud.recruitedCount}/{hud.maxSquadSize})
                </span>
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
                      {SQUAD_CLASS_LABELS[role]}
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
                    <Plus className="w-3 h-3" /> {recruitCost.dna} ДНК · 🪵{recruitCost.wood}
                    {recruitCost.stone > 0 ? ` · 🪨${recruitCost.stone}` : ''}
                    {recruitCost.ore > 0 ? ` · ⛏️${recruitCost.ore}` : ''}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <span className="text-stone-400">{SQUAD_CLASS_ROLES_DESC[hireRole]}</span>
                <span className="text-rose-300/90">
                  Павшие бойцы не воскресают — берегите их клавишей «6 Лечиться»!
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {hud.squadMembers
                  .filter((m) => m.recruited)
                  .map((m) => (
                    <div key={m.id} className="rounded-lg bg-black/25 border border-white/10 p-2 text-[10px]">
                      <div className="font-bold text-stone-100">{m.name}</div>
                      <div className="text-teal-300">
                        {SQUAD_CLASS_LABELS[m.role]}
                        {m.originFactionId ? ' · Наёмник' : ''}
                      </div>
                      <div className="text-amber-300/90 text-[9px]">
                        {getSquadRankTitle(m.level)} · Ур.{m.level} · HP {Math.round(m.hp)}/{Math.round(m.maxHp)}
                      </div>
                    </div>
                  ))}
              </div>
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
                        {activeDiplomacyFaction.relation === 'captured'
                          ? 'Захвачено вами'
                          : activeDiplomacyFaction.relation === 'vassal'
                            ? 'Вассал (помогает в бою)'
                            : activeDiplomacyFaction.relation === 'tributary'
                              ? 'Данник (платит дань)'
                              : activeDiplomacyFaction.relation === 'allied'
                                ? 'Союзник'
                                : activeDiplomacyFaction.relation === 'hostile'
                                  ? 'Враждебно'
                                  : 'Мирное племя'}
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
                          Нанять ({merc.cost.dna} ДНК · 🪵{merc.cost.wood}
                          {merc.cost.stone > 0 ? ` · 🪨${merc.cost.stone}` : ''}
                          {merc.cost.ore > 0 ? ` · ⛏️${merc.cost.ore}` : ''})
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
                      Заключить союз (40 ДНК)
                    </button>
                  )}
                  {access.canDemandTribute && (
                    <button
                      type="button"
                      onClick={() => onFactionTribute(activeDiplomacyFaction.id)}
                      className="rounded-xl bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 px-3.5 py-2 text-xs font-bold text-amber-200 cursor-pointer"
                    >
                      Собрать дань
                    </button>
                  )}
                  {activeDiplomacyFaction.relation !== 'captured' &&
                    activeDiplomacyFaction.relation !== 'vassal' && (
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

      {/* SETTLEMENT CONQUEST CHOICE MODAL (Triggered when enemy Main Hall falls!) */}
      {conquestFaction && gameState === 'playing' && (
        <div
          data-testid="conquest-modal"
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#061317]/82 p-4"
        >
          <div className="w-full max-w-[540px] rounded-2xl bg-[#10242a] border border-amber-400/45 p-5 text-stone-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-amber-300 flex items-center gap-2">
                  <Crown className="w-5 h-5" /> Поселение повержено!
                </h2>
                <p className="text-xs text-stone-300 mt-0.5">
                  Главное здание племени <strong className="text-white">{conquestFaction.name}</strong> разрушено. Выберите судьбу поселения:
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

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                data-testid="conquest-loot-btn"
                onClick={() => onConquestChoice(conquestFaction.id, 'loot')}
                className="text-left rounded-xl bg-rose-500/15 hover:bg-rose-500/28 border border-rose-400/45 p-3.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-rose-200">🔥 Разграбить поселение</span>
                  <span className="text-[11px] font-mono-num font-bold text-amber-300">
                    +{65 + conquestFaction.eraIndex * 30} ДНК + богатые ресурсы
                  </span>
                </div>
                <p className="text-[11px] text-stone-300 mt-1">
                  Мгновенно забрать всю казну, дерево, камень и руду. Племя ослабнет, но останется вашим врагом.
                </p>
              </button>

              <button
                type="button"
                data-testid="conquest-tribute-btn"
                onClick={() => onConquestChoice(conquestFaction.id, 'tribute')}
                className="text-left rounded-xl bg-amber-500/15 hover:bg-amber-500/28 border border-amber-400/45 p-3.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-200">💰 Обложить постоянной данью</span>
                  <span className="text-[11px] font-mono-num font-bold text-teal-200">
                    Авто-дань каждые ~45с
                  </span>
                </div>
                <p className="text-[11px] text-stone-300 mt-1">
                  Племя перестаёт нападать, открывает ворота и регулярно присылает вам ДНК и ресурсы.
                </p>
              </button>

              <button
                type="button"
                data-testid="conquest-vassal-btn"
                onClick={() => onConquestChoice(conquestFaction.id, 'vassal')}
                className="text-left rounded-xl bg-emerald-500/15 hover:bg-emerald-500/28 border border-emerald-400/45 p-3.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-emerald-200">🛡️ Сделать вассалом</span>
                  <span className="text-[11px] font-mono-num font-bold text-emerald-300">
                    Союзные патрули + наёмники
                  </span>
                </div>
                <p className="text-[11px] text-stone-300 mt-1">
                  Поселение переходит под ваше знамя, открывает наём уникальных бойцов и периодически присылает отряды на помощь!
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {gameState === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/75">
          <div className="w-full max-w-sm rounded-2xl bg-[#0e262c] border border-white/15 p-5 text-stone-100 shadow-2xl">
            <h2 className="font-display text-2xl font-bold mb-1">Пауза</h2>
            <p className="text-[11px] text-stone-300 mb-4">
              Мышь — обзор и прицел · ЛКМ — меч/удар · ПКМ — дальний бой · V — транспорт · M — карта · H — фокус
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
