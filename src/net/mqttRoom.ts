import type { MqttClient } from 'mqtt';
import {
  CreatureAppearance,
  CreaturePalette,
  CreatureSaveData,
  normalizeAppearance,
  parseSporeAnalogDna,
  syncPaletteWithAppearance,
} from '../core/dnaContract';
import { CampResources, EraIndex, EraSubStage } from '../core/erasCatalog';
import { PLAYABLE_SETTLEMENTS, PlayableSettlementId, SquadClass } from '../core/factionsSystem';
import {
  BodyPoseConfig,
  BodyPosture,
  DietType,
  EquippedPart,
  INTERNAL_ORGANS_BY_ID,
  InternalOrganId,
  MAX_EQUIPPED_INTERNAL_ORGANS,
  PARTS_BY_ID,
  normalizeBodyPose,
} from '../core/partsCatalog';
import { clampWorldCoord, sanitizePlayerName } from '../core/multiplayerTypes';

export const MQTT_TOPIC_PREFIX = 'artur-spore-world-coop-v1';
export const MQTT_ECO_PRESENCE_PREFIX = 'artur-spore-eco-v1';
export const MQTT_ECO_PRESENCE_INTERVAL_MS = 3000;
export const MQTT_PRIMARY_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
export const MQTT_FALLBACK_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const MQTT_MAX_PLAYERS = 4;
export const MQTT_CONNECT_TIMEOUT_MS = 5000;
export const MQTT_STATE_SEND_INTERVAL_MS = 90; // ~11.1 Hz (smooth interpolation with lower broker/JSON overhead)
export const MQTT_PEER_STALE_MS = 8500;
export const COOP_RECONNECT_GRACE_MS = 10 * 60 * 1000; // 10 minutes to return to your city & full progress
export const MQTT_COOP_SESSION_KEY = 'evo_shore_mqtt_coop_session_v1';
export const COOP_RECONNECT_CHECKPOINT_KEY = 'evo_shore_coop_reconnect_v1';

export const MAX_MQTT_PAYLOAD_BYTES = 96_000;

export type MqttConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline';

export type MqttMoveMode = 'walk' | 'swim' | 'fly' | 'sleep';
export type MqttAnimMode = 'idle' | 'move' | 'melee' | 'range';

export interface MqttCoopSessionConfig {
  roomCode: string; // 2-digit '10'..'99'
  playerName: string;
  preferHost: boolean;
  playerId?: string;
}

export interface MqttHostCandidate {
  playerId: string;
  joinedAt: number;
  preferHost: boolean;
}

export interface MqttCommanderMeta {
  name: string;
  color: string;
  role: SquadClass;
  level: number;
  upgradeTier: number;
}

export interface MqttCommanderState {
  x: number;
  z: number;
  yaw: number;
  alive: boolean;
}

export interface MqttSquadUnitState {
  id: string;
  role: SquadClass;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isCmd?: boolean;
  isGuard?: boolean;
  color?: string;
  tier?: number;
}

export interface MqttPlayerMeta {
  playerId: string;
  name: string;
  joinedAt: number;
  preferHost: boolean;
  diet: DietType;
  palette: CreaturePalette;
  appearance: CreatureAppearance;
  posture: BodyPosture;
  bodyPose: BodyPoseConfig;
  parts: EquippedPart[];
  internalOrgans?: InternalOrganId[];
  meleeWeaponId: string;
  rangedWeaponId: string;
  eraIndex: EraIndex;
  eraSubStage?: EraSubStage;
  inEditor: boolean;
  settlementId: PlayableSettlementId;
  settlementClaimed?: boolean;
  commander?: MqttCommanderMeta | null;
  updatedAt: number;
}

export interface MqttCoopSettings {
  sharedWorldResources: boolean;
  separateSettlements: boolean;
  friendlyFire: boolean;
  showTeammatesOnMap: boolean;
}

export const DEFAULT_MQTT_COOP_SETTINGS: MqttCoopSettings = {
  sharedWorldResources: true,
  separateSettlements: true,
  friendlyFire: false,
  showTeammatesOnMap: true,
};

export interface MqttSettlementRecord {
  id: PlayableSettlementId;
  ownerId: string | null;
  ownerName: string | null;
  primaryColor: string;
  secondaryColor: string;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  disconnectedAt?: number | null;
  reservedUntil?: number | null;
}

export interface CoopReconnectCheckpoint {
  roomCode: string;
  playerId: string;
  playerName: string;
  preferHost: boolean;
  settlementId: PlayableSettlementId;
  playerPos: { x: number; y: number; z: number; yaw: number };
  activeVehicleId: string | null;
  save: CreatureSaveData;
  savedAt: number;
  expiresAt: number;
}

export interface MqttPlayerState {
  playerId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  mode: MqttMoveMode;
  anim: MqttAnimMode;
  era: EraIndex;
  eraSubStage?: EraSubStage;
  settlementId?: PlayableSettlementId;
  vehicleId: string | null;
  inEditor: boolean;
  commander?: MqttCommanderState | null;
  squad?: MqttSquadUnitState[];
  ts: number;
}

export interface MqttWildSnapshotItem {
  id: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  state: string;
}

export interface MqttBossSnapshotItem {
  id: string;
  x: number;
  z: number;
  yaw?: number;
  hp: number;
  maxHp?: number;
  state: string;
  provoked?: boolean;
  respawnTimer?: number;
  stateTimer?: number;
  stateDuration?: number;
  telegraphX?: number;
  telegraphZ?: number;
  chargeDirX?: number;
  chargeDirZ?: number;
  chargeStartX?: number;
  chargeStartZ?: number;
  tier?: number;
}

export interface MqttFactionWallDelta {
  id: string;
  hp: number;
  destroyed: boolean;
}

export interface MqttFactionSnapshotItem {
  id: string;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  relation: string;
  lootCount: number;
  conquestShieldTimer: number;
  tributeRemainingTimer: number;
  vassalTimer: number;
  damagedWalls: MqttFactionWallDelta[];
}

export interface MqttFactionWarriorSnapshotItem {
  id: string;
  fid: string;
  role: SquadClass;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  raider?: boolean;
  vassal?: boolean;
  cmd?: boolean;
  lvl?: number;
}

export interface MqttWorldSnapshot {
  hostId: string;
  ts: number;
  timeOfDay: number;
  dayCount: number;
  worldEscalationSec?: number;
  worldEscalationTier?: number;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  campResources: CampResources;
  settlements?: MqttSettlementRecord[];
  coopSettings?: MqttCoopSettings;
  factions?: MqttFactionSnapshotItem[];
  factionWarriors?: MqttFactionWarriorSnapshotItem[];
  bosses?: MqttBossSnapshotItem[];
  wild: MqttWildSnapshotItem[];
  fishAliveMask: boolean[];
  fruitsMask: boolean[];
  stonesCollectedMask: boolean[];
  resourcesCollectedMask: boolean[];
}

export type MqttRoomEvent =
  | {
      type: 'hello';
      fromId: string;
      name: string;
      joinedAt: number;
      preferHost: boolean;
      ts: number;
    }
  | {
      type: 'bye';
      fromId: string;
      name: string;
      permanent?: boolean;
      ts: number;
    }
  | {
      type: 'ping';
      fromId: string;
      seq: number;
      ts: number;
      alert?: boolean;
      x?: number;
      z?: number;
      name?: string;
    }
  | {
      type: 'pong';
      fromId: string;
      toId: string;
      seq: number;
      origTs: number;
    }
  | {
      type: 'attack_melee';
      fromId: string;
      x: number;
      y: number;
      z: number;
      rotY: number;
      weaponId: string;
    }
  | {
      type: 'throw_projectile';
      fromId: string;
      ox: number;
      oy: number;
      oz: number;
      vx: number;
      vy: number;
      vz: number;
      weaponId: string;
      era: EraIndex;
      gravity?: number;
    }
  | {
      type: 'enemy_hit';
      fromId: string;
      targetKind: 'wild' | 'boss' | 'faction';
      targetId: string;
      damage: number;
      fromPosX: number;
      fromPosZ: number;
      confirmedByHost?: boolean;
      confirmedHp?: number;
      killed?: boolean;
      dnaReward?: number;
      xpReward?: number;
    }
  | {
      type: 'gather';
      fromId: string;
      kind: 'fruit' | 'stone' | 'fish' | 'resource';
      index: number;
    }
  | {
      type: 'camp_contribute';
      fromId: string;
      wood: number;
      stone: number;
      ore: number;
      byName: string;
    }
  | {
      type: 'era_up';
      fromId: string;
      eraIndex: EraIndex;
      eraSubStage: EraSubStage;
      campResources: CampResources;
      byName: string;
    }
  | {
      type: 'revive';
      fromId: string;
      targetId: string;
      x: number;
      y: number;
      z: number;
      byName: string;
    }
  | {
      type: 'chat';
      fromId: string;
      name: string;
      text: string;
      ts: number;
    }
  | {
      type: 'settlement_claim';
      fromId: string;
      settlementId: PlayableSettlementId;
      ownerName: string;
      primaryColor: string;
      secondaryColor: string;
      eraIndex: EraIndex;
      eraSubStage: EraSubStage;
      resetToEra0: boolean;
      ts: number;
    }
  | {
      type: 'settlement_update';
      fromId: string;
      settlementId: PlayableSettlementId;
      eraIndex: EraIndex;
      eraSubStage: EraSubStage;
      primaryColor: string;
      secondaryColor: string;
      byName: string;
    }
  | {
      type: 'coop_settings';
      fromId: string;
      settings: MqttCoopSettings;
      byName: string;
    }
  | {
      type: 'pvp_hit';
      fromId: string;
      targetPlayerId: string;
      damage: number;
      fromName: string;
    }
  | {
      type: 'wall_damage';
      fromId: string;
      ownerId: string;
      wallId: string;
      damage: number;
      confirmedByHost?: boolean;
      hpLeft?: number;
      destroyed?: boolean;
    }
  | {
      type: 'conquest_choice';
      fromId: string;
      factionId: string;
      action: 'loot' | 'tribute' | 'vassal';
      byName: string;
    };

export interface MqttRoomStatusSnapshot {
  roomCode: string;
  playerId: string;
  playerName: string;
  status: MqttConnectionStatus;
  brokerLabel: string;
  brokerUrl: string;
  pingMs: number | null;
  hostId: string | null;
  isHost: boolean;
  playerCount: number;
  maxPlayers: number;
  editingPeers: string[];
  settlements: MqttSettlementRecord[];
  coopSettings: MqttCoopSettings;
}

export interface MqttRoomListener {
  onStatus?: (snapshot: MqttRoomStatusSnapshot) => void;
  onPeerMeta?: (meta: MqttPlayerMeta) => void;
  onPeerState?: (state: MqttPlayerState) => void;
  onPeerLeft?: (playerId: string, name?: string) => void;
  onWorldSnapshot?: (snapshot: MqttWorldSnapshot) => void;
  onEvent?: (event: MqttRoomEvent) => void;
  onHostChanged?: (hostId: string | null, isLocalHost: boolean) => void;
  onSettlementsChanged?: (settlements: MqttSettlementRecord[]) => void;
  onSettingsChanged?: (settings: MqttCoopSettings) => void;
}

export function normalizeMqttRoomCode(raw: unknown): string {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 10 && raw <= 99) {
    return String(raw);
  }
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/^#/, '').replace(/\D/g, '').slice(0, 2);
  return digits;
}

export function isValidMqttRoomCode(raw: unknown): boolean {
  const code = normalizeMqttRoomCode(raw);
  if (!/^[1-9][0-9]$/.test(code)) return false;
  const num = Number(code);
  return num >= 10 && num <= 99;
}

export function generateMqttRoomCode(): string {
  return String(10 + Math.floor(Math.random() * 90));
}

export function sanitizeMqttBrokerUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getConfiguredPrimaryBrokerUrl(): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    const envUrl = sanitizeMqttBrokerUrl(meta?.env?.VITE_MQTT_URL);
    if (envUrl) return envUrl;
  } catch {
    // Node test environment without import.meta.env
  }
  return MQTT_PRIMARY_BROKER_URL;
}

export function getBrokerDisplayLabel(brokerUrl: string): string {
  const lower = brokerUrl.toLowerCase();
  if (lower.includes('emqx')) return 'EMQX';
  if (lower.includes('hivemq')) return 'HiveMQ';
  try {
    return new URL(brokerUrl).hostname;
  } catch {
    return 'MQTT';
  }
}

export function buildMqttTopic(roomCode: string, suffix: string): string {
  const cleanCode = normalizeMqttRoomCode(roomCode);
  return `${MQTT_TOPIC_PREFIX}/room/${cleanCode}/${suffix}`;
}

export interface MqttEcoPresencePayload {
  peerId: string;
  playerName: string;
  site: 'shore';
  location: string;
  ts: number;
}

export function buildEcoPresenceTopic(roomCode: string): string {
  const cleanCode = normalizeMqttRoomCode(roomCode);
  return `${MQTT_ECO_PRESENCE_PREFIX}/room/${cleanCode}/presence`;
}

export function buildEcoPresencePayload(
  peerId: string,
  playerName: string,
  now = Date.now()
): MqttEcoPresencePayload {
  return {
    peerId,
    playerName,
    site: 'shore',
    location: 'Родная планета',
    ts: now,
  };
}

/**
 * Deterministic host election & automatic failover:
 * - If a single member explicitly requested preferHost (e.g. ?host=1), they win.
 * - If multiple or zero members requested preferHost, earliest joinedAt wins (tie-break by playerId).
 */
export function electRoomHost(members: MqttHostCandidate[]): string | null {
  if (!members || members.length === 0) return null;
  const sorted = [...members].sort((a, b) => {
    const prefDiff = (a.preferHost ? 0 : 1) - (b.preferHost ? 0 : 1);
    if (prefDiff !== 0) return prefDiff;
    if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
    return a.playerId.localeCompare(b.playerId);
  });
  return sorted[0]?.playerId ?? null;
}

export function buildMqttPlayerMeta(
  playerId: string,
  playerName: string,
  joinedAt: number,
  preferHost: boolean,
  save: CreatureSaveData,
  inEditor: boolean,
  settlementId: PlayableSettlementId = 'player',
  settlementClaimed = false
): MqttPlayerMeta {
  const appearance = normalizeAppearance(save.appearance, save.palette);
  const palette = syncPaletteWithAppearance(save.palette, appearance);
  const internalOrgans = (save.internalOrgans ?? [])
    .filter((id) => Boolean(INTERNAL_ORGANS_BY_ID[id]))
    .slice(0, MAX_EQUIPPED_INTERNAL_ORGANS);
  const cmdMember = save.squad?.members?.find((m) => m.recruited && m.isCommander) ?? null;
  const commander: MqttCommanderMeta | null = cmdMember
    ? {
        name: sanitizePlayerName(cmdMember.name || 'Полководец'),
        color: isSafeHex(cmdMember.customColor, palette.primary),
        role: cmdMember.role,
        level: Math.max(1, Math.min(30, Math.floor(cmdMember.level || 1))),
        upgradeTier: Math.max(0, Math.min(3, Math.floor(cmdMember.upgradeTier ?? 0))),
      }
    : null;
  return {
    playerId,
    name: sanitizePlayerName(playerName || save.species),
    joinedAt,
    preferHost,
    diet: save.diet,
    palette,
    appearance,
    posture: save.posture ?? 'aquatic',
    bodyPose: normalizeBodyPose(save.bodyPose),
    parts: save.parts.slice(0, 14).map((p) => ({ ...p })),
    internalOrgans,
    meleeWeaponId: save.skills?.melee?.equippedWeaponId ?? 'melee_claws',
    rangedWeaponId: save.skills?.ranged?.equippedWeaponId ?? 'ranged_stone',
    eraIndex: save.eraIndex,
    eraSubStage: save.eraSubStage ?? 0,
    inEditor,
    settlementId,
    settlementClaimed,
    commander,
    updatedAt: Date.now(),
  };
}

const VALID_SETTLEMENT_IDS: PlayableSettlementId[] = PLAYABLE_SETTLEMENTS.map((s) => s.id);

export function isValidSettlementId(raw: unknown): raw is PlayableSettlementId {
  return typeof raw === 'string' && VALID_SETTLEMENT_IDS.includes(raw as PlayableSettlementId);
}

export function sanitizeCoopSettings(raw: unknown): MqttCoopSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MQTT_COOP_SETTINGS };
  const r = raw as Record<string, unknown>;
  return {
    sharedWorldResources:
      typeof r.sharedWorldResources === 'boolean'
        ? r.sharedWorldResources
        : DEFAULT_MQTT_COOP_SETTINGS.sharedWorldResources,
    separateSettlements:
      typeof r.separateSettlements === 'boolean'
        ? r.separateSettlements
        : DEFAULT_MQTT_COOP_SETTINGS.separateSettlements,
    friendlyFire:
      typeof r.friendlyFire === 'boolean'
        ? r.friendlyFire
        : DEFAULT_MQTT_COOP_SETTINGS.friendlyFire,
    showTeammatesOnMap:
      typeof r.showTeammatesOnMap === 'boolean'
        ? r.showTeammatesOnMap
        : DEFAULT_MQTT_COOP_SETTINGS.showTeammatesOnMap,
  };
}

export function createDefaultMqttSettlements(): MqttSettlementRecord[] {
  return PLAYABLE_SETTLEMENTS.map((slot) => ({
    id: slot.id,
    ownerId: null,
    ownerName: null,
    primaryColor: slot.primaryColor,
    secondaryColor: slot.secondaryColor,
    eraIndex: slot.id === 'player' ? 0 : 1,
    eraSubStage: 0,
    disconnectedAt: null,
    reservedUntil: null,
  }));
}

export function applySettlementClaim(
  settlements: MqttSettlementRecord[],
  claim: {
    settlementId: PlayableSettlementId;
    ownerId: string;
    ownerName: string;
    primaryColor: string;
    secondaryColor: string;
    eraIndex: EraIndex;
    eraSubStage: EraSubStage;
    resetToEra0: boolean;
  },
  now = Date.now()
): { next: MqttSettlementRecord[]; accepted: boolean } {
  const target = settlements.find((s) => s.id === claim.settlementId);
  if (!target) return { next: settlements, accepted: false };

  const cleanClaimName = sanitizePlayerName(claim.ownerName);
  // Prevent overwriting a settlement occupied by another connected player or reserved within the 10-min grace window
  if (target.ownerId && target.ownerId !== claim.ownerId) {
    const reservationExpired =
      typeof target.reservedUntil === 'number' &&
      Number.isFinite(target.reservedUntil) &&
      target.reservedUntil <= now;
    const isReturningReservedOwner =
      typeof target.disconnectedAt === 'number' &&
      typeof target.reservedUntil === 'number' &&
      target.reservedUntil > now &&
      typeof target.ownerName === 'string' &&
      sanitizePlayerName(target.ownerName).toLowerCase() === cleanClaimName.toLowerCase();
    if (!reservationExpired && !isReturningReservedOwner) {
      return { next: settlements, accepted: false };
    }
  }

  const next = settlements.map((s) => {
    // Release any previous settlement held by this same player
    if (s.ownerId === claim.ownerId && s.id !== claim.settlementId) {
      const def = PLAYABLE_SETTLEMENTS.find((p) => p.id === s.id);
      return {
        ...s,
        ownerId: null,
        ownerName: null,
        primaryColor: def?.primaryColor ?? s.primaryColor,
        secondaryColor: def?.secondaryColor ?? s.secondaryColor,
        eraIndex: (s.id === 'player' ? 0 : 1) as EraIndex,
        eraSubStage: 0 as EraSubStage,
        disconnectedAt: null,
        reservedUntil: null,
      };
    }
    if (s.id === claim.settlementId) {
      return {
        ...s,
        ownerId: claim.ownerId,
        ownerName: cleanClaimName,
        primaryColor: isSafeHex(claim.primaryColor, s.primaryColor),
        secondaryColor: isSafeHex(claim.secondaryColor, s.secondaryColor),
        eraIndex: (claim.resetToEra0 ? 0 : claim.eraIndex) as EraIndex,
        eraSubStage: (claim.resetToEra0 ? 0 : claim.eraSubStage) as EraSubStage,
        disconnectedAt: null,
        reservedUntil: null,
      };
    }
    return s;
  });
  return { next, accepted: true };
}

export function markSettlementDisconnected(
  settlements: MqttSettlementRecord[],
  playerId: string,
  now = Date.now(),
  graceMs = COOP_RECONNECT_GRACE_MS
): MqttSettlementRecord[] {
  return settlements.map((s) => {
    if (s.ownerId !== playerId) return s;
    const disconnectedAt = typeof s.disconnectedAt === 'number' ? s.disconnectedAt : now;
    const reservedUntil =
      typeof s.reservedUntil === 'number' && s.reservedUntil > now
        ? s.reservedUntil
        : disconnectedAt + graceMs;
    return {
      ...s,
      disconnectedAt,
      reservedUntil,
    };
  });
}

export function pruneExpiredSettlementReservations(
  settlements: MqttSettlementRecord[],
  now = Date.now()
): { next: MqttSettlementRecord[]; changed: boolean } {
  let changed = false;
  const next = settlements.map((s) => {
    if (
      s.ownerId &&
      typeof s.reservedUntil === 'number' &&
      Number.isFinite(s.reservedUntil) &&
      s.reservedUntil <= now
    ) {
      changed = true;
      const def = PLAYABLE_SETTLEMENTS.find((p) => p.id === s.id);
      return {
        ...s,
        ownerId: null,
        ownerName: null,
        primaryColor: def?.primaryColor ?? s.primaryColor,
        secondaryColor: def?.secondaryColor ?? s.secondaryColor,
        eraIndex: (s.id === 'player' ? 0 : 1) as EraIndex,
        eraSubStage: 0 as EraSubStage,
        disconnectedAt: null,
        reservedUntil: null,
      };
    }
    return s;
  });
  return { next, changed };
}

export function releasePlayerSettlement(
  settlements: MqttSettlementRecord[],
  playerId: string
): MqttSettlementRecord[] {
  return settlements.map((s) => {
    if (s.ownerId !== playerId) return s;
    const def = PLAYABLE_SETTLEMENTS.find((p) => p.id === s.id);
    return {
      ...s,
      ownerId: null,
      ownerName: null,
      primaryColor: def?.primaryColor ?? s.primaryColor,
      secondaryColor: def?.secondaryColor ?? s.secondaryColor,
      eraIndex: (s.id === 'player' ? 0 : 1) as EraIndex,
      eraSubStage: 0 as EraSubStage,
      disconnectedAt: null,
      reservedUntil: null,
    };
  });
}

export function getRemainingReconnectMs(
  checkpoint: Pick<CoopReconnectCheckpoint, 'expiresAt'> | null | undefined,
  now = Date.now()
): number {
  if (!checkpoint || typeof checkpoint.expiresAt !== 'number' || !Number.isFinite(checkpoint.expiresAt)) {
    return 0;
  }
  return Math.max(0, checkpoint.expiresAt - now);
}

export function formatCountdownMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getReconnectStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function saveCoopReconnectCheckpoint(
  input: Omit<CoopReconnectCheckpoint, 'savedAt' | 'expiresAt'> & {
    savedAt?: number;
    expiresAt?: number;
  },
  graceMs = COOP_RECONNECT_GRACE_MS
): CoopReconnectCheckpoint | null {
  if (!isValidMqttRoomCode(input.roomCode) || !isValidSettlementId(input.settlementId)) {
    return null;
  }
  const now = typeof input.savedAt === 'number' && Number.isFinite(input.savedAt) ? input.savedAt : Date.now();
  const checkpoint: CoopReconnectCheckpoint = {
    roomCode: normalizeMqttRoomCode(input.roomCode),
    playerId:
      typeof input.playerId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(input.playerId)
        ? input.playerId
        : `p_${Date.now().toString(36)}`,
    playerName: sanitizePlayerName(input.playerName),
    preferHost: Boolean(input.preferHost),
    settlementId: input.settlementId,
    playerPos: {
      x: clampWorldCoord(input.playerPos?.x, 0),
      y:
        typeof input.playerPos?.y === 'number' && Number.isFinite(input.playerPos.y)
          ? Math.max(-40, Math.min(160, input.playerPos.y))
          : 2,
      z: clampWorldCoord(input.playerPos?.z, 0),
      yaw:
        typeof input.playerPos?.yaw === 'number' && Number.isFinite(input.playerPos.yaw)
          ? input.playerPos.yaw
          : 0,
    },
    activeVehicleId:
      typeof input.activeVehicleId === 'string' && input.activeVehicleId.length <= 32
        ? input.activeVehicleId
        : null,
    save: input.save,
    savedAt: now,
    expiresAt:
      typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt)
        ? input.expiresAt
        : now + graceMs,
  };
  try {
    const storage = getReconnectStorage();
    if (storage) {
      storage.setItem(COOP_RECONNECT_CHECKPOINT_KEY, JSON.stringify(checkpoint));
    }
  } catch {
    // Ignore storage quota/availability errors
  }
  return checkpoint;
}

export function loadCoopReconnectCheckpoint(
  expectedRoomCode?: string,
  now = Date.now()
): CoopReconnectCheckpoint | null {
  try {
    const storage = getReconnectStorage();
    if (!storage) return null;
    const raw = storage.getItem(COOP_RECONNECT_CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const roomCode = normalizeMqttRoomCode(parsed.roomCode);
    if (!isValidMqttRoomCode(roomCode)) return null;
    if (expectedRoomCode && normalizeMqttRoomCode(expectedRoomCode) !== roomCode) {
      return null;
    }
    const expiresAt =
      typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : 0;
    if (expiresAt <= now) {
      try {
        storage.removeItem(COOP_RECONNECT_CHECKPOINT_KEY);
      } catch {
        // ignore
      }
      return null;
    }
    if (!isValidSettlementId(parsed.settlementId)) return null;
    const playerId =
      typeof parsed.playerId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(parsed.playerId)
        ? parsed.playerId
        : null;
    if (!playerId) return null;
    const posObj = (parsed.playerPos && typeof parsed.playerPos === 'object'
      ? parsed.playerPos
      : {}) as Record<string, unknown>;
    const parsedSave = parseSporeAnalogDna(JSON.stringify(parsed.save ?? {}));
    if (!parsedSave.ok) return null;
    const save = parsedSave.data;
    return {
      roomCode,
      playerId,
      playerName: sanitizePlayerName(parsed.playerName),
      preferHost: Boolean(parsed.preferHost),
      settlementId: parsed.settlementId,
      playerPos: {
        x: clampWorldCoord(posObj.x, 0),
        y:
          typeof posObj.y === 'number' && Number.isFinite(posObj.y)
            ? Math.max(-40, Math.min(160, posObj.y))
            : 2,
        z: clampWorldCoord(posObj.z, 0),
        yaw: typeof posObj.yaw === 'number' && Number.isFinite(posObj.yaw) ? posObj.yaw : 0,
      },
      activeVehicleId:
        typeof parsed.activeVehicleId === 'string' && parsed.activeVehicleId.length <= 32
          ? parsed.activeVehicleId
          : null,
      save,
      savedAt:
        typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt)
          ? parsed.savedAt
          : expiresAt - COOP_RECONNECT_GRACE_MS,
      expiresAt,
    };
  } catch {
    return null;
  }
}

export function clearCoopReconnectCheckpoint(): void {
  try {
    const storage = getReconnectStorage();
    if (storage) {
      storage.removeItem(COOP_RECONNECT_CHECKPOINT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveMqttCoopSession(config: MqttCoopSessionConfig): void {
  if (!isValidMqttRoomCode(config.roomCode)) return;
  try {
    sessionStorage.setItem(
      MQTT_COOP_SESSION_KEY,
      JSON.stringify({
        roomCode: normalizeMqttRoomCode(config.roomCode),
        playerName: sanitizePlayerName(config.playerName),
        preferHost: Boolean(config.preferHost),
        playerId: config.playerId ?? undefined,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadMqttCoopSession(): MqttCoopSessionConfig | null {
  try {
    const raw = sessionStorage.getItem(MQTT_COOP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const roomCode = normalizeMqttRoomCode(parsed.roomCode);
    if (!isValidMqttRoomCode(roomCode)) return null;
    return {
      roomCode,
      playerName: sanitizePlayerName(parsed.playerName),
      preferHost: Boolean(parsed.preferHost),
      playerId:
        typeof parsed.playerId === 'string' && /^[a-zA-Z0-9_-]{4,36}$/.test(parsed.playerId)
          ? parsed.playerId
          : undefined,
    };
  } catch {
    return null;
  }
}

export function clearMqttCoopSession(): void {
  try {
    sessionStorage.removeItem(MQTT_COOP_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function isSafeHex(val: unknown, fb: string): string {
  return typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim())
    ? val.trim()
    : fb;
}

function sanitizeIncomingParts(raw: unknown): EquippedPart[] {
  if (!Array.isArray(raw)) return [];
  const out: EquippedPart[] = [];
  for (const item of raw.slice(0, 14)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const partId = typeof r.partId === 'string' ? r.partId : '';
    const def = PARTS_BY_ID[partId];
    if (!def) continue;
    const scale =
      typeof r.scale === 'number' && Number.isFinite(r.scale)
        ? Math.max(def.minScale, Math.min(def.maxScale, r.scale))
        : def.defaultScale;
    out.push({
      slot: def.slot,
      partId: def.id,
      attachment:
        typeof r.attachment === 'string' &&
        (def.allowedAttachments as string[]).includes(r.attachment)
          ? (r.attachment as EquippedPart['attachment'])
          : def.defaultAttachment,
      scale,
      ...(typeof r.length === 'number' && Number.isFinite(r.length)
        ? { length: Math.max(0.65, Math.min(1.65, r.length)) }
        : {}),
      ...(typeof r.width === 'number' && Number.isFinite(r.width)
        ? { width: Math.max(0.65, Math.min(1.65, r.width)) }
        : {}),
      ...(typeof r.posY === 'number' && Number.isFinite(r.posY)
        ? { posY: Math.max(-0.35, Math.min(0.35, r.posY)) }
        : {}),
      ...(typeof r.posZ === 'number' && Number.isFinite(r.posZ)
        ? { posZ: Math.max(-0.35, Math.min(0.35, r.posZ)) }
        : {}),
    });
  }
  return out;
}

export function sanitizeIncomingMeta(raw: unknown): MqttPlayerMeta | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const playerId =
    typeof r.playerId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(r.playerId) ? r.playerId : null;
  if (!playerId) return null;

  const palRaw = (r.palette && typeof r.palette === 'object' ? r.palette : {}) as Record<string, unknown>;
  const validPatterns = ['solid', 'spots', 'stripes', 'gradient', 'biolum', 'scales', 'camo', 'tribal'];
  const validEyes = ['round', 'slit', 'glow', 'ringed'];
  const validPostures: BodyPosture[] = ['aquatic', 'quadruped', 'raptor', 'arched', 'upright'];
  const validDiets: DietType[] = ['carnivore', 'herbivore', 'omnivore'];
  const parts = sanitizeIncomingParts(r.parts);
  if (parts.length === 0) return null;

  const basePalette: CreaturePalette = {
    primary: isSafeHex(palRaw.primary, '#38bdf8'),
    secondary: isSafeHex(palRaw.secondary, '#f59e0b'),
    patternColor: isSafeHex(palRaw.patternColor, isSafeHex(palRaw.secondary, '#f59e0b')),
    belly: isSafeHex(palRaw.belly, '#e0f2fe'),
    limbs: isSafeHex(palRaw.limbs, '#0284c7'),
    eyeIris: isSafeHex(palRaw.eyeIris, '#0f172a'),
    pattern: validPatterns.includes(palRaw.pattern as string)
      ? (palRaw.pattern as CreaturePalette['pattern'])
      : 'solid',
    eyeStyle: validEyes.includes(palRaw.eyeStyle as string)
      ? (palRaw.eyeStyle as CreaturePalette['eyeStyle'])
      : 'round',
  };
  const appearance = normalizeAppearance(r.appearance, basePalette);
  const syncedPalette = syncPaletteWithAppearance(basePalette, appearance);

  const internalOrgans: InternalOrganId[] = Array.isArray(r.internalOrgans)
    ? Array.from(
        new Set(
          r.internalOrgans.filter(
            (id): id is InternalOrganId =>
              typeof id === 'string' && Boolean(INTERNAL_ORGANS_BY_ID[id as InternalOrganId])
          )
        )
      ).slice(0, MAX_EQUIPPED_INTERNAL_ORGANS)
    : [];

  const eraNum =
    typeof r.eraIndex === 'number' && Number.isFinite(r.eraIndex)
      ? (Math.max(0, Math.min(6, Math.floor(r.eraIndex))) as EraIndex)
      : 0;

  const validRoles: SquadClass[] = ['infantry', 'archer', 'gatherer', 'guardian', 'flier'];
  let commander: MqttCommanderMeta | null = null;
  if (r.commander && typeof r.commander === 'object' && !Array.isArray(r.commander)) {
    const cr = r.commander as Record<string, unknown>;
    commander = {
      name: sanitizePlayerName(cr.name || 'Полководец'),
      color: isSafeHex(cr.color, syncedPalette.primary),
      role: validRoles.includes(cr.role as SquadClass) ? (cr.role as SquadClass) : 'guardian',
      level:
        typeof cr.level === 'number' && Number.isFinite(cr.level)
          ? Math.max(1, Math.min(30, Math.floor(cr.level)))
          : 1,
      upgradeTier:
        typeof cr.upgradeTier === 'number' && Number.isFinite(cr.upgradeTier)
          ? Math.max(0, Math.min(3, Math.floor(cr.upgradeTier)))
          : 0,
    };
  }

  return {
    playerId,
    name: sanitizePlayerName(r.name),
    joinedAt: typeof r.joinedAt === 'number' && Number.isFinite(r.joinedAt) ? r.joinedAt : Date.now(),
    preferHost: Boolean(r.preferHost),
    diet: validDiets.includes(r.diet as DietType) ? (r.diet as DietType) : 'omnivore',
    palette: syncedPalette,
    appearance,
    posture: validPostures.includes(r.posture as BodyPosture) ? (r.posture as BodyPosture) : 'aquatic',
    bodyPose: normalizeBodyPose(r.bodyPose),
    parts,
    internalOrgans,
    meleeWeaponId:
      typeof r.meleeWeaponId === 'string' && r.meleeWeaponId.length <= 36
        ? r.meleeWeaponId
        : 'melee_claws',
    rangedWeaponId:
      typeof r.rangedWeaponId === 'string' && r.rangedWeaponId.length <= 36
        ? r.rangedWeaponId
        : 'ranged_stone',
    eraIndex: eraNum,
    eraSubStage: r.eraSubStage === 1 ? 1 : 0,
    inEditor: Boolean(r.inEditor),
    settlementId: isValidSettlementId(r.settlementId) ? r.settlementId : 'player',
    settlementClaimed: Boolean(r.settlementClaimed),
    commander,
    updatedAt: Date.now(),
  };
}

export function sanitizeIncomingState(raw: unknown): MqttPlayerState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const playerId =
    typeof r.playerId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(r.playerId) ? r.playerId : null;
  if (!playerId) return null;

  const validModes: MqttMoveMode[] = ['walk', 'swim', 'fly', 'sleep'];
  const validAnims: MqttAnimMode[] = ['idle', 'move', 'melee', 'range'];
  const num = (v: unknown, fb: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  let commander: MqttCommanderState | null = null;
  if (r.commander && typeof r.commander === 'object' && !Array.isArray(r.commander)) {
    const cs = r.commander as Record<string, unknown>;
    commander = {
      x: clampWorldCoord(cs.x, 0),
      z: clampWorldCoord(cs.z, 0),
      yaw: num(cs.yaw, 0, -Math.PI * 8, Math.PI * 8),
      alive: Boolean(cs.alive),
    };
  }

  const validRoles: SquadClass[] = ['guardian', 'infantry', 'archer', 'gatherer', 'flier'];
  let squad: MqttSquadUnitState[] | undefined;
  if (Array.isArray(r.squad)) {
    squad = r.squad
      .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object' && !Array.isArray(u)))
      .slice(0, 16)
      .map((u) => {
        const uMaxHp = num(u.maxHp, 100, 1, 99999);
        const role = validRoles.includes(u.role as SquadClass) ? (u.role as SquadClass) : 'infantry';
        const color = typeof u.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(u.color) ? u.color : undefined;
        return {
          id: typeof u.id === 'string' ? u.id.slice(0, 48) : '',
          role,
          x: clampWorldCoord(u.x, 0),
          z: clampWorldCoord(u.z, 0),
          yaw: num(u.yaw, 0, -Math.PI * 8, Math.PI * 8),
          hp: num(u.hp, uMaxHp, 0, uMaxHp),
          maxHp: uMaxHp,
          alive: Boolean(u.alive),
          isCmd: Boolean(u.isCmd) || undefined,
          isGuard: Boolean(u.isGuard) || undefined,
          color,
          tier: typeof u.tier === 'number' ? Math.floor(num(u.tier, 0, 0, 3)) : undefined,
        };
      })
      .filter((u) => u.id.length > 0);
  }

  const maxHp = num(r.maxHp, 100, 1, 9999);
  return {
    playerId,
    x: clampWorldCoord(r.x, 0),
    y: num(r.y, 1, -40, 160),
    z: clampWorldCoord(r.z, 0),
    rotY: num(r.rotY, 0, -Math.PI * 8, Math.PI * 8),
    hp: num(r.hp, maxHp, 0, maxHp),
    maxHp,
    mode: validModes.includes(r.mode as MqttMoveMode) ? (r.mode as MqttMoveMode) : 'walk',
    anim: validAnims.includes(r.anim as MqttAnimMode) ? (r.anim as MqttAnimMode) : 'idle',
    era: Math.max(0, Math.min(6, Math.floor(num(r.era, 0, 0, 6)))) as EraIndex,
    eraSubStage: r.eraSubStage === 1 ? 1 : 0,
    settlementId: isValidSettlementId(r.settlementId) ? r.settlementId : undefined,
    vehicleId: typeof r.vehicleId === 'string' && r.vehicleId.length <= 32 ? r.vehicleId : null,
    inEditor: Boolean(r.inEditor),
    commander,
    squad,
    ts: typeof r.ts === 'number' && Number.isFinite(r.ts) ? r.ts : Date.now(),
  };
}

export function sanitizeWorldSnapshotPayload(raw: unknown): MqttWorldSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.hostId !== 'string' || r.hostId.length < 2 || r.hostId.length > 48) return null;

  const num = (v: unknown, fb: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  const validRoles: SquadClass[] = ['guardian', 'infantry', 'archer', 'gatherer', 'flier'];
  const validBossStates = new Set([
    'passive_roam',
    'patrol',
    'chase',
    'melee_windup',
    'telegraph_boulder',
    'telegraph_charge',
    'telegraph_shockwave',
    'telegraph_barrage',
    'charging',
    'staggered',
    'recover',
    'dead',
  ]);

  const factions: MqttFactionSnapshotItem[] | undefined = Array.isArray(r.factions)
    ? r.factions
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object' && !Array.isArray(f)))
        .slice(0, 8)
        .map((f) => ({
          id: typeof f.id === 'string' ? f.id.slice(0, 32) : '',
          eraIndex: Math.floor(num(f.eraIndex, 0, 0, 6)) as EraIndex,
          eraSubStage: (f.eraSubStage === 1 ? 1 : 0) as EraSubStage,
          relation: typeof f.relation === 'string' ? f.relation.slice(0, 24) : 'neutral',
          lootCount: Math.floor(num(f.lootCount, 0, 0, 10)),
          conquestShieldTimer: num(f.conquestShieldTimer, 0, 0, 3600),
          tributeRemainingTimer: num(f.tributeRemainingTimer, 0, 0, 3600),
          vassalTimer: num(f.vassalTimer, 0, 0, 3600),
          damagedWalls: Array.isArray(f.damagedWalls)
            ? f.damagedWalls
                .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
                .slice(0, 32)
                .map((w) => ({
                  id: typeof w.id === 'string' ? w.id.slice(0, 64) : '',
                  hp: Math.floor(num(w.hp, 0, 0, 99999)),
                  destroyed: Boolean(w.destroyed),
                }))
                .filter((w) => w.id.length > 0)
            : [],
        }))
        .filter((f) => f.id.length > 0)
    : undefined;

  const factionWarriors: MqttFactionWarriorSnapshotItem[] | undefined = Array.isArray(r.factionWarriors)
    ? r.factionWarriors
        .filter((fw): fw is Record<string, unknown> => Boolean(fw && typeof fw === 'object' && !Array.isArray(fw)))
        .slice(0, 64)
        .map((fw) => {
          const fwMaxHp = Math.floor(num(fw.maxHp, 140, 1, 99999));
          return {
            id: typeof fw.id === 'string' ? fw.id.slice(0, 48) : '',
            fid: typeof fw.fid === 'string' ? fw.fid.slice(0, 32) : '',
            role: validRoles.includes(fw.role as SquadClass) ? (fw.role as SquadClass) : 'infantry',
            x: clampWorldCoord(fw.x, 0),
            z: clampWorldCoord(fw.z, 0),
            yaw: num(fw.yaw, 0, -Math.PI * 8, Math.PI * 8),
            hp: Math.floor(num(fw.hp, fwMaxHp, 0, fwMaxHp)),
            maxHp: fwMaxHp,
            alive: Boolean(fw.alive),
            raider: Boolean(fw.raider) || undefined,
            vassal: Boolean(fw.vassal) || undefined,
            cmd: Boolean(fw.cmd) || undefined,
            lvl: typeof fw.lvl === 'number' ? Math.floor(num(fw.lvl, 1, 1, 10)) : undefined,
          };
        })
        .filter((fw) => fw.id.length > 0 && fw.fid.length > 0)
    : undefined;

  const bosses: MqttBossSnapshotItem[] | undefined = Array.isArray(r.bosses)
    ? r.bosses
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object' && !Array.isArray(b)))
        .slice(0, 12)
        .map((b) => {
          const bState = typeof b.state === 'string' && validBossStates.has(b.state) ? b.state : 'patrol';
          const bMaxHp = typeof b.maxHp === 'number' ? Math.floor(num(b.maxHp, 500, 1, 999999)) : undefined;
          return {
            id: typeof b.id === 'string' ? b.id.slice(0, 48) : '',
            x: clampWorldCoord(b.x, 0),
            z: clampWorldCoord(b.z, 0),
            yaw: typeof b.yaw === 'number' ? num(b.yaw, 0, -Math.PI * 8, Math.PI * 8) : undefined,
            hp: Math.floor(num(b.hp, bMaxHp ?? 500, 0, 999999)),
            maxHp: bMaxHp,
            state: bState,
            provoked: typeof b.provoked === 'boolean' ? b.provoked : undefined,
            respawnTimer: typeof b.respawnTimer === 'number' ? num(b.respawnTimer, 0, 0, 3600) : undefined,
            stateTimer: typeof b.stateTimer === 'number' ? num(b.stateTimer, 0, 0, 60) : undefined,
            stateDuration: typeof b.stateDuration === 'number' ? num(b.stateDuration, 0.1, 0.05, 60) : undefined,
            telegraphX: typeof b.telegraphX === 'number' ? clampWorldCoord(b.telegraphX, 0) : undefined,
            telegraphZ: typeof b.telegraphZ === 'number' ? clampWorldCoord(b.telegraphZ, 0) : undefined,
            chargeDirX: typeof b.chargeDirX === 'number' ? num(b.chargeDirX, 0, -2, 2) : undefined,
            chargeDirZ: typeof b.chargeDirZ === 'number' ? num(b.chargeDirZ, 1, -2, 2) : undefined,
            chargeStartX: typeof b.chargeStartX === 'number' ? clampWorldCoord(b.chargeStartX, 0) : undefined,
            chargeStartZ: typeof b.chargeStartZ === 'number' ? clampWorldCoord(b.chargeStartZ, 0) : undefined,
            tier: typeof b.tier === 'number' ? Math.floor(num(b.tier, 0, 0, 99)) : undefined,
          };
        })
        .filter((b) => b.id.length > 0)
    : undefined;

  const wild: MqttWildSnapshotItem[] = Array.isArray(r.wild)
    ? r.wild
        .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object' && !Array.isArray(w)))
        .slice(0, 128)
        .map((w) => ({
          id: typeof w.id === 'string' ? w.id.slice(0, 48) : '',
          x: clampWorldCoord(w.x, 0),
          y: num(w.y, 1, -40, 160),
          z: clampWorldCoord(w.z, 0),
          hp: Math.floor(num(w.hp, 100, 0, 999999)),
          state: typeof w.state === 'string' ? w.state.slice(0, 24) : 'wander',
        }))
        .filter((w) => w.id.length > 0)
    : [];

  return {
    ...(r as unknown as MqttWorldSnapshot),
    hostId: r.hostId,
    ts: num(r.ts, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    timeOfDay: num(r.timeOfDay, 0.35, 0, 1),
    dayCount: Math.floor(num(r.dayCount, 1, 1, 99999)),
    worldEscalationSec:
      typeof r.worldEscalationSec === 'number' ? num(r.worldEscalationSec, 0, 0, 999999) : undefined,
    worldEscalationTier:
      typeof r.worldEscalationTier === 'number' ? Math.floor(num(r.worldEscalationTier, 0, 0, 99)) : undefined,
    eraIndex: Math.floor(num(r.eraIndex, 0, 0, 6)) as EraIndex,
    eraSubStage: r.eraSubStage === 1 ? 1 : 0,
    factions,
    factionWarriors,
    bosses,
    wild,
  };
}

interface TrackedPeer {
  playerId: string;
  name: string;
  joinedAt: number;
  preferHost: boolean;
  lastSeen: number;
  meta: MqttPlayerMeta | null;
  state: MqttPlayerState | null;
}

/**
 * Lazy-loaded MQTT over WebSockets Co-op Room client (2-4 players).
 * Connects to EMQX primary broker and automatically fails over to HiveMQ on error or 5s timeout.
 */
export class MqttRoomClient {
  public readonly roomCode: string;
  public readonly playerId: string;
  public readonly joinedAt: number;
  public playerName: string;
  public preferHost: boolean;

  private client: MqttClient | null = null;
  private status: MqttConnectionStatus = 'idle';
  private brokerUrl: string;
  private brokerLabel: string;
  private triedFallback = false;
  private connectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private ecoPresenceTimer: number | null = null;
  private pingSeq = 0;
  private pingMs: number | null = null;
  private closed = false;
  private lastStateSentAt = 0;

  private latestLocalMeta: MqttPlayerMeta | null = null;
  private peers = new Map<string, TrackedPeer>();
  private currentHostId: string | null = null;
  private settlements: MqttSettlementRecord[] = createDefaultMqttSettlements();
  private coopSettings: MqttCoopSettings = { ...DEFAULT_MQTT_COOP_SETTINGS };
  private latestWorldSnapshot: MqttWorldSnapshot | null = null;
  private listeners = new Set<MqttRoomListener>();

  constructor(config: MqttCoopSessionConfig) {
    this.roomCode = normalizeMqttRoomCode(config.roomCode);
    this.playerName = sanitizePlayerName(config.playerName);
    this.preferHost = Boolean(config.preferHost);
    this.playerId =
      config.playerId && /^[a-zA-Z0-9_-]{4,36}$/.test(config.playerId)
        ? config.playerId
        : `p_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
    this.joinedAt = Date.now();
    this.brokerUrl = getConfiguredPrimaryBrokerUrl();
    this.brokerLabel = getBrokerDisplayLabel(this.brokerUrl);
    this.recomputeHost(false);
  }

  public subscribe(listener: MqttRoomListener): () => void {
    this.listeners.add(listener);
    listener.onStatus?.(this.getStatusSnapshot());
    listener.onSettlementsChanged?.(this.getSettlements());
    listener.onSettingsChanged?.(this.getCoopSettings());
    if (this.latestWorldSnapshot && !this.isHost()) {
      listener.onWorldSnapshot?.(this.latestWorldSnapshot);
    }
    for (const peer of this.peers.values()) {
      if (peer.meta) listener.onPeerMeta?.(peer.meta);
      if (peer.state) listener.onPeerState?.(peer.state);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isHost(): boolean {
    return this.currentHostId === this.playerId;
  }

  public getHostId(): string | null {
    return this.currentHostId;
  }

  public getSettlements(): MqttSettlementRecord[] {
    return this.settlements.map((s) => ({ ...s }));
  }

  public getCoopSettings(): MqttCoopSettings {
    return { ...this.coopSettings };
  }

  public getLatestWorldSnapshot(): MqttWorldSnapshot | null {
    return this.latestWorldSnapshot;
  }

  public claimSettlement(opts: {
    settlementId: PlayableSettlementId;
    primaryColor: string;
    secondaryColor: string;
    eraIndex?: EraIndex;
    eraSubStage?: EraSubStage;
    resetToEra0: boolean;
  }): boolean {
    const eraIndex = (opts.resetToEra0 ? 0 : opts.eraIndex ?? 0) as EraIndex;
    const eraSubStage = (opts.resetToEra0 ? 0 : opts.eraSubStage ?? 0) as EraSubStage;
    const res = applySettlementClaim(this.settlements, {
      settlementId: opts.settlementId,
      ownerId: this.playerId,
      ownerName: this.playerName,
      primaryColor: opts.primaryColor,
      secondaryColor: opts.secondaryColor,
      eraIndex,
      eraSubStage,
      resetToEra0: opts.resetToEra0,
    });
    if (!res.accepted) return false;
    this.settlements = res.next;
    if (this.latestLocalMeta) {
      this.latestLocalMeta = {
        ...this.latestLocalMeta,
        settlementId: opts.settlementId,
        settlementClaimed: true,
        eraIndex,
        eraSubStage,
        updatedAt: Date.now(),
      };
      this.publishMeta(this.latestLocalMeta);
    }
    this.publishEvent({
      type: 'settlement_claim',
      fromId: this.playerId,
      settlementId: opts.settlementId,
      ownerName: this.playerName,
      primaryColor: opts.primaryColor,
      secondaryColor: opts.secondaryColor,
      eraIndex,
      eraSubStage,
      resetToEra0: opts.resetToEra0,
      ts: Date.now(),
    });
    this.emitSettlements();
    this.emitStatus();
    return true;
  }

  public updateSettlementProgress(opts: {
    settlementId: PlayableSettlementId;
    eraIndex: EraIndex;
    eraSubStage: EraSubStage;
    primaryColor: string;
    secondaryColor: string;
  }): void {
    this.settlements = this.settlements.map((s) =>
      s.id === opts.settlementId
        ? {
            ...s,
            ownerId: this.playerId,
            ownerName: this.playerName,
            eraIndex: opts.eraIndex,
            eraSubStage: opts.eraSubStage,
            primaryColor: isSafeHex(opts.primaryColor, s.primaryColor),
            secondaryColor: isSafeHex(opts.secondaryColor, s.secondaryColor),
            disconnectedAt: null,
            reservedUntil: null,
          }
        : s
    );
    if (this.latestLocalMeta) {
      this.latestLocalMeta = {
        ...this.latestLocalMeta,
        settlementId: opts.settlementId,
        settlementClaimed: true,
        eraIndex: opts.eraIndex,
        eraSubStage: opts.eraSubStage,
        updatedAt: Date.now(),
      };
    }
    this.publishEvent({
      type: 'settlement_update',
      fromId: this.playerId,
      settlementId: opts.settlementId,
      eraIndex: opts.eraIndex,
      eraSubStage: opts.eraSubStage,
      primaryColor: opts.primaryColor,
      secondaryColor: opts.secondaryColor,
      byName: this.playerName,
    });
    this.emitSettlements();
    this.emitStatus();
  }

  public updateCoopSettings(partial: Partial<MqttCoopSettings>): void {
    this.coopSettings = sanitizeCoopSettings({ ...this.coopSettings, ...partial });
    this.publishEvent({
      type: 'coop_settings',
      fromId: this.playerId,
      settings: this.getCoopSettings(),
      byName: this.playerName,
    });
    this.emitSettings();
    this.emitStatus();
  }

  public getStatusSnapshot(): MqttRoomStatusSnapshot {
    const editingPeers: string[] = [];
    for (const peer of this.peers.values()) {
      if (peer.meta?.inEditor || peer.state?.inEditor) {
        editingPeers.push(peer.meta?.name ?? peer.name);
      }
    }
    return {
      roomCode: this.roomCode,
      playerId: this.playerId,
      playerName: this.playerName,
      status: this.status,
      brokerLabel: this.brokerLabel,
      brokerUrl: this.brokerUrl,
      pingMs: this.pingMs,
      hostId: this.currentHostId,
      isHost: this.isHost(),
      playerCount: Math.min(MQTT_MAX_PLAYERS, 1 + this.peers.size),
      maxPlayers: MQTT_MAX_PLAYERS,
      editingPeers,
      settlements: this.getSettlements(),
      coopSettings: this.getCoopSettings(),
    };
  }

  public getPeers(): MqttPlayerMeta[] {
    const out: MqttPlayerMeta[] = [];
    for (const p of this.peers.values()) {
      if (p.meta) out.push(p.meta);
    }
    return out;
  }

  public async connect(initialMeta?: MqttPlayerMeta): Promise<void> {
    if (this.closed) return;
    if (initialMeta) {
      this.latestLocalMeta = initialMeta;
      this.playerName = initialMeta.name;
    }
    this.triedFallback = false;
    await this.openBroker(getConfiguredPrimaryBrokerUrl());
  }

  private async openBroker(targetUrl: string): Promise<void> {
    if (this.closed) return;
    this.clearConnectTimer();
    this.brokerUrl = targetUrl;
    this.brokerLabel = getBrokerDisplayLabel(targetUrl);
    this.setStatus(this.triedFallback ? 'reconnecting' : 'connecting');

    if (this.client) {
      const prev = this.client;
      this.client = null;
      try {
        prev.removeAllListeners();
        prev.on('error', () => {});
        prev.end(true);
      } catch {
        // Ignore cleanup errors
      }
    }

    // Lazy-load mqtt browser module only when Co-op is actually started!
    const mqttMod = await import('mqtt');
    if (this.closed) return;
    const mqttConnect =
      mqttMod.connect ??
      (mqttMod as unknown as { default?: { connect?: typeof mqttMod.connect } }).default?.connect;
    if (typeof mqttConnect !== 'function') {
      this.setStatus('offline');
      return;
    }

    const clientId = `evo3d_${this.roomCode}_${this.playerId}_${Math.random().toString(36).slice(2, 6)}`;
    const client = mqttConnect(targetUrl, {
      clientId,
      clean: true,
      keepalive: 25,
      connectTimeout: MQTT_CONNECT_TIMEOUT_MS,
      reconnectPeriod: 2500,
    });
    this.client = client;

    // 5-second failover watchdog to HiveMQ if primary broker fails/stalls
    this.connectTimer = window.setTimeout(() => {
      if (!this.closed && this.status !== 'connected') {
        this.switchToFallbackBroker();
      }
    }, MQTT_CONNECT_TIMEOUT_MS);

    client.on('connect', () => {
      if (this.closed || this.client !== client) return;
      this.clearConnectTimer();
      this.setStatus('connected');

      const wildcard = buildMqttTopic(this.roomCode, '#');
      client.subscribe(wildcard, { qos: 0 }, () => {
        if (this.closed || this.client !== client) return;
        this.publishEvent({
          type: 'hello',
          fromId: this.playerId,
          name: this.playerName,
          joinedAt: this.joinedAt,
          preferHost: this.preferHost,
          ts: Date.now(),
        });
        if (this.latestLocalMeta) {
          this.publishMeta(this.latestLocalMeta);
        }
        this.startHeartbeat();
        this.startEcoPresence();
      });
    });

    client.on('reconnect', () => {
      if (this.closed || this.client !== client) return;
      this.setStatus('reconnecting');
    });

    client.on('offline', () => {
      if (this.closed || this.client !== client) return;
      if (this.status === 'connecting' && !this.triedFallback) {
        this.switchToFallbackBroker();
      } else {
        this.setStatus('reconnecting');
      }
    });

    client.on('error', () => {
      if (this.closed || this.client !== client) return;
      if (!this.triedFallback && this.status !== 'connected') {
        this.switchToFallbackBroker();
      }
    });

    client.on('message', (topic: string, payloadBuf: Uint8Array) => {
      if (this.closed || this.client !== client) return;
      if (!payloadBuf || payloadBuf.byteLength > MAX_MQTT_PAYLOAD_BYTES) return;
      try {
        const text = new TextDecoder('utf-8').decode(payloadBuf);
        const parsed = JSON.parse(text) as unknown;
        this.handleMessage(topic, parsed);
      } catch {
        // Ignore malformed packets from public broker
      }
    });
  }

  private switchToFallbackBroker(): void {
    if (this.closed || this.triedFallback) return;
    if (this.brokerUrl === MQTT_FALLBACK_BROKER_URL) {
      this.setStatus('offline');
      return;
    }
    this.triedFallback = true;
    void this.openBroker(MQTT_FALLBACK_BROKER_URL);
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      if (this.closed) return;
      const now = Date.now();

      // Prune timed-out peers: keep their settlement reserved for 10 min so they can reconnect!
      let removedAny = false;
      for (const [pid, peer] of this.peers.entries()) {
        if (now - peer.lastSeen > MQTT_PEER_STALE_MS) {
          this.peers.delete(pid);
          this.settlements = markSettlementDisconnected(
            this.settlements,
            pid,
            now,
            COOP_RECONNECT_GRACE_MS
          );
          removedAny = true;
          this.notifyPeerLeft(pid, peer.meta?.name ?? peer.name);
        }
      }
      const pruned = pruneExpiredSettlementReservations(this.settlements, now);
      if (pruned.changed) {
        this.settlements = pruned.next;
      }
      if (removedAny || pruned.changed) {
        if (removedAny) {
          this.recomputeHost(true);
        }
        this.emitSettlements();
        this.emitStatus();
      }

      // Send lightweight ping for real RTT latency display
      if (this.status === 'connected') {
        this.pingSeq += 1;
        this.publishEvent({
          type: 'ping',
          fromId: this.playerId,
          seq: this.pingSeq,
          ts: now,
        });
      }
    }, 2500);
  }

  private publishEcoPresence(): void {
    if (this.closed || this.status !== 'connected') return;
    this.publishJson(
      buildEcoPresenceTopic(this.roomCode),
      buildEcoPresencePayload(this.playerId, this.playerName, Date.now())
    );
  }

  private startEcoPresence(): void {
    if (this.ecoPresenceTimer !== null) {
      window.clearInterval(this.ecoPresenceTimer);
    }
    this.publishEcoPresence();
    this.ecoPresenceTimer = window.setInterval(() => {
      if (this.closed) return;
      this.publishEcoPresence();
    }, MQTT_ECO_PRESENCE_INTERVAL_MS);
  }

  private handleMessage(topic: string, payload: unknown): void {
    const base = `${MQTT_TOPIC_PREFIX}/room/${this.roomCode}/`;
    if (!topic.startsWith(base)) return;
    const sub = topic.slice(base.length);
    const now = Date.now();

    if (sub.startsWith('player/') && sub.endsWith('/meta')) {
      const meta = sanitizeIncomingMeta(payload);
      if (!meta || meta.playerId === this.playerId) return;
      if (!this.peers.has(meta.playerId) && this.peers.size >= MQTT_MAX_PLAYERS - 1) {
        return; // Enforce 2-4 players max per room
      }
      const existing = this.peers.get(meta.playerId);
      const isNew = !existing;
      this.peers.set(meta.playerId, {
        playerId: meta.playerId,
        name: meta.name,
        joinedAt: meta.joinedAt,
        preferHost: meta.preferHost,
        lastSeen: now,
        meta,
        state: existing?.state ?? null,
      });
      if (meta.settlementClaimed && isValidSettlementId(meta.settlementId)) {
        const res = applySettlementClaim(
          this.settlements,
          {
            settlementId: meta.settlementId,
            ownerId: meta.playerId,
            ownerName: meta.name,
            primaryColor: meta.palette.primary,
            secondaryColor: meta.palette.secondary,
            eraIndex: meta.eraIndex,
            eraSubStage: meta.eraSubStage ?? 0,
            resetToEra0: false,
          },
          now
        );
        if (res.accepted) {
          this.settlements = res.next;
          this.emitSettlements();
        }
      }
      if (isNew) {
        this.recomputeHost(true);
      }
      for (const l of this.listeners) l.onPeerMeta?.(meta);
      this.emitStatus();
      return;
    }

    if (sub.startsWith('player/') && sub.endsWith('/state')) {
      const st = sanitizeIncomingState(payload);
      if (!st || st.playerId === this.playerId) return;
      const existing = this.peers.get(st.playerId);
      if (!existing && this.peers.size >= MQTT_MAX_PLAYERS - 1) return;
      if (existing) {
        existing.state = st;
        existing.lastSeen = now;
      } else {
        this.peers.set(st.playerId, {
          playerId: st.playerId,
          name: 'Напарник',
          joinedAt: now,
          preferHost: false,
          lastSeen: now,
          meta: null,
          state: st,
        });
        this.recomputeHost(true);
        // Request their meta by re-announcing hello
        this.publishEvent({
          type: 'hello',
          fromId: this.playerId,
          name: this.playerName,
          joinedAt: this.joinedAt,
          preferHost: this.preferHost,
          ts: now,
        });
      }
      // Self-heal friend's settlement era/substage & clear disconnect reservation from live state packets
      let settlementTouched = false;
      const peerMeta = this.peers.get(st.playerId)?.meta;
      this.settlements = this.settlements.map((s) => {
        const isPeerSettlement =
          s.ownerId === st.playerId ||
          (!s.ownerId && st.settlementId && s.id === st.settlementId && peerMeta?.settlementClaimed);
        if (!isPeerSettlement) return s;
        const nextSub: EraSubStage = st.eraSubStage === 1 ? 1 : 0;
        if (
          s.ownerId !== st.playerId ||
          s.eraIndex !== st.era ||
          s.eraSubStage !== nextSub ||
          s.disconnectedAt != null ||
          s.reservedUntil != null
        ) {
          settlementTouched = true;
          return {
            ...s,
            ownerId: st.playerId,
            ownerName: peerMeta?.name ?? s.ownerName ?? 'Напарник',
            primaryColor: peerMeta?.palette.primary ? isSafeHex(peerMeta.palette.primary, s.primaryColor) : s.primaryColor,
            secondaryColor: peerMeta?.palette.secondary
              ? isSafeHex(peerMeta.palette.secondary, s.secondaryColor)
              : s.secondaryColor,
            eraIndex: st.era,
            eraSubStage: nextSub,
            disconnectedAt: null,
            reservedUntil: null,
          };
        }
        return s;
      });
      if (settlementTouched) {
        this.emitSettlements();
        this.emitStatus();
      }
      for (const l of this.listeners) l.onPeerState?.(st);
      return;
    }

    if (sub === 'world/snapshot') {
      const snap = sanitizeWorldSnapshotPayload(payload);
      if (!snap) return;
      if (snap.hostId === this.playerId) return;
      this.latestWorldSnapshot = snap;
      if (Array.isArray(snap.settlements) && snap.settlements.length > 0) {
        this.mergeIncomingSettlements(snap.settlements);
      }
      if (snap.coopSettings) {
        this.coopSettings = sanitizeCoopSettings(snap.coopSettings);
        this.emitSettings();
      }
      this.emitStatus();
      for (const l of this.listeners) l.onWorldSnapshot?.(snap);
      return;
    }

    if (sub === 'events') {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
      const ev = payload as MqttRoomEvent;
      if (!ev || typeof ev.type !== 'string') return;

      if (ev.type === 'pong') {
        if (ev.toId === this.playerId && typeof ev.origTs === 'number') {
          const rtt = Math.max(1, Math.min(999, Math.round(now - ev.origTs)));
          this.pingMs = this.pingMs === null ? rtt : Math.round(this.pingMs * 0.65 + rtt * 0.35);
          this.emitStatus();
        }
        return;
      }

      if ('fromId' in ev && ev.fromId === this.playerId) {
        // Measure self loopback RTT when solo in room so pill always has real broker latency!
        if (ev.type === 'ping' && this.peers.size === 0 && typeof ev.ts === 'number') {
          const rtt = Math.max(1, Math.min(999, Math.round(now - ev.ts)));
          this.pingMs = this.pingMs === null ? rtt : Math.round(this.pingMs * 0.65 + rtt * 0.35);
          this.emitStatus();
        }
        return;
      }

      if (ev.type === 'hello') {
        if (this.peers.has(ev.fromId) || this.peers.size < MQTT_MAX_PLAYERS - 1) {
          const prev = this.peers.get(ev.fromId);
          this.peers.set(ev.fromId, {
            playerId: ev.fromId,
            name: sanitizePlayerName(ev.name),
            joinedAt: typeof ev.joinedAt === 'number' ? ev.joinedAt : now,
            preferHost: Boolean(ev.preferHost),
            lastSeen: now,
            meta: prev?.meta ?? null,
            state: prev?.state ?? null,
          });
          this.recomputeHost(true);
          this.emitStatus();
          // Immediately re-share our meta so the new peer builds our 3D creature rig right away
          if (this.latestLocalMeta) {
            this.publishMeta(this.latestLocalMeta);
          }
        }
      } else if (ev.type === 'bye') {
        const existing = this.peers.get(ev.fromId);
        if (existing) {
          this.peers.delete(ev.fromId);
          this.settlements = ev.permanent
            ? releasePlayerSettlement(this.settlements, ev.fromId)
            : markSettlementDisconnected(this.settlements, ev.fromId, now, COOP_RECONNECT_GRACE_MS);
          this.recomputeHost(true);
          this.notifyPeerLeft(ev.fromId, existing.meta?.name ?? existing.name);
          this.emitSettlements();
          this.emitStatus();
        }
      } else if (ev.type === 'settlement_claim') {
        const peer = this.peers.get(ev.fromId);
        if (peer) peer.lastSeen = now;
        if (isValidSettlementId(ev.settlementId)) {
          const res = applySettlementClaim(
            this.settlements,
            {
              settlementId: ev.settlementId,
              ownerId: ev.fromId,
              ownerName: ev.ownerName,
              primaryColor: ev.primaryColor,
              secondaryColor: ev.secondaryColor,
              eraIndex: ev.eraIndex,
              eraSubStage: ev.eraSubStage,
              resetToEra0: Boolean(ev.resetToEra0),
            },
            now
          );
          if (res.accepted) {
            this.settlements = res.next;
            this.emitSettlements();
            this.emitStatus();
          }
        }
      } else if (ev.type === 'settlement_update') {
        const peer = this.peers.get(ev.fromId);
        if (peer) peer.lastSeen = now;
        if (isValidSettlementId(ev.settlementId)) {
          this.settlements = this.settlements.map((s) =>
            s.id === ev.settlementId && (!s.ownerId || s.ownerId === ev.fromId)
              ? {
                  ...s,
                  ownerId: ev.fromId,
                  ownerName: sanitizePlayerName(ev.byName),
                  eraIndex: Math.max(0, Math.min(6, Math.round(ev.eraIndex))) as EraIndex,
                  eraSubStage: ev.eraSubStage === 1 ? 1 : 0,
                  primaryColor: isSafeHex(ev.primaryColor, s.primaryColor),
                  secondaryColor: isSafeHex(ev.secondaryColor, s.secondaryColor),
                  disconnectedAt: null,
                  reservedUntil: null,
                }
              : s
          );
          this.emitSettlements();
          this.emitStatus();
        }
      } else if (ev.type === 'coop_settings') {
        const peer = this.peers.get(ev.fromId);
        if (peer) peer.lastSeen = now;
        this.coopSettings = sanitizeCoopSettings(ev.settings);
        this.emitSettings();
        this.emitStatus();
      } else if (ev.type === 'ping') {
        const peer = this.peers.get(ev.fromId);
        if (peer) peer.lastSeen = now;
        this.publishEvent({
          type: 'pong',
          fromId: this.playerId,
          toId: ev.fromId,
          seq: ev.seq,
          origTs: ev.ts,
        });
      } else {
        const peer = this.peers.get(ev.fromId);
        if (peer) peer.lastSeen = now;
      }

      for (const l of this.listeners) l.onEvent?.(ev);
    }
  }

  private mergeIncomingSettlements(incoming: MqttSettlementRecord[]): void {
    const byId = new Map<PlayableSettlementId, MqttSettlementRecord>();
    for (const rec of incoming) {
      if (rec && isValidSettlementId(rec.id)) {
        byId.set(rec.id, rec);
      }
    }
    this.settlements = this.settlements.map((cur) => {
      // Never lose local player's own claimed settlement from a slightly stale host snapshot
      if (cur.ownerId === this.playerId) return cur;
      const inc = byId.get(cur.id);
      if (!inc) return cur;
      // Ignore snapshot slots claiming local player if local player moved elsewhere
      if (inc.ownerId === this.playerId) return cur;
      const incOwnerId = typeof inc.ownerId === 'string' ? inc.ownerId : null;
      const incEra = Math.max(0, Math.min(6, Math.round(Number(inc.eraIndex) || 0))) as EraIndex;
      const incSub: EraSubStage = inc.eraSubStage === 1 ? 1 : 0;
      const sameActiveOwner =
        incOwnerId !== null && incOwnerId === cur.ownerId && this.peers.has(incOwnerId);
      const curRank = cur.eraIndex * 2 + cur.eraSubStage;
      const incRank = incEra * 2 + incSub;
      const useCurProgress = sameActiveOwner && curRank > incRank;
      return {
        id: cur.id,
        ownerId: incOwnerId,
        ownerName: typeof inc.ownerName === 'string' ? sanitizePlayerName(inc.ownerName) : null,
        primaryColor: isSafeHex(inc.primaryColor, cur.primaryColor),
        secondaryColor: isSafeHex(inc.secondaryColor, cur.secondaryColor),
        eraIndex: useCurProgress ? cur.eraIndex : incEra,
        eraSubStage: useCurProgress ? cur.eraSubStage : incSub,
        disconnectedAt:
          typeof inc.disconnectedAt === 'number' && Number.isFinite(inc.disconnectedAt)
            ? inc.disconnectedAt
            : null,
        reservedUntil:
          typeof inc.reservedUntil === 'number' && Number.isFinite(inc.reservedUntil)
            ? inc.reservedUntil
            : null,
      };
    });
    this.emitSettlements();
  }

  public publishMeta(meta: MqttPlayerMeta): void {
    this.latestLocalMeta = { ...meta, playerId: this.playerId, updatedAt: Date.now() };
    this.playerName = this.latestLocalMeta.name;
    if (this.latestLocalMeta.settlementClaimed && isValidSettlementId(this.latestLocalMeta.settlementId)) {
      this.settlements = this.settlements.map((s) =>
        s.id === this.latestLocalMeta!.settlementId && (!s.ownerId || s.ownerId === this.playerId)
          ? {
              ...s,
              ownerId: this.playerId,
              ownerName: this.playerName,
              eraIndex: this.latestLocalMeta!.eraIndex,
              eraSubStage: this.latestLocalMeta!.eraSubStage ?? 0,
              primaryColor: isSafeHex(this.latestLocalMeta!.palette.primary, s.primaryColor),
              secondaryColor: isSafeHex(this.latestLocalMeta!.palette.secondary, s.secondaryColor),
              disconnectedAt: null,
              reservedUntil: null,
            }
          : s
      );
    }
    this.publishJson(buildMqttTopic(this.roomCode, `player/${this.playerId}/meta`), this.latestLocalMeta);
    this.emitStatus();
  }

  private lastSentStateSig = '';

  public publishState(state: Omit<MqttPlayerState, 'playerId' | 'ts'>, force = false): void {
    const now = performance.now();
    const dt = now - this.lastStateSentAt;
    if (!force && dt < MQTT_STATE_SEND_INTERVAL_MS) return;
    // Skip redundant unchanged idle state publishes while preserving a 450ms keepalive heartbeat
    const cmdSig = state.commander
      ? `${Math.round(state.commander.x * 10)},${Math.round(state.commander.z * 10)},${state.commander.alive ? 1 : 0}`
      : '0';
    const squadSig = Array.isArray(state.squad) && state.squad.length > 0
      ? state.squad
          .map((u) => `${u.id}:${Math.round(u.x * 5)},${Math.round(u.z * 5)},${u.alive ? 1 : 0}`)
          .join(';')
      : '';
    const sig = `${Math.round(state.x * 10)},${Math.round(state.y * 10)},${Math.round(state.z * 10)},${Math.round(state.rotY * 20)},${state.mode},${state.anim},${Math.round(state.hp)},${state.era},${state.eraSubStage ?? 0},${state.settlementId ?? ''},${state.vehicleId ?? ''},${state.inEditor ? 1 : 0},${cmdSig}|${squadSig}`;
    if (!force && sig === this.lastSentStateSig && dt < 450) return;
    this.lastSentStateSig = sig;
    this.lastStateSentAt = now;
    const payload: MqttPlayerState = {
      ...state,
      playerId: this.playerId,
      ts: Date.now(),
    };
    this.publishJson(buildMqttTopic(this.roomCode, `player/${this.playerId}/state`), payload);
  }

  public publishWorldSnapshot(snapshot: Omit<MqttWorldSnapshot, 'hostId' | 'ts'>): void {
    if (!this.isHost()) return;
    const full: MqttWorldSnapshot = {
      ...snapshot,
      settlements: snapshot.settlements ?? this.getSettlements(),
      coopSettings: snapshot.coopSettings ?? this.getCoopSettings(),
      hostId: this.playerId,
      ts: Date.now(),
    };
    this.latestWorldSnapshot = full;
    this.publishJson(buildMqttTopic(this.roomCode, 'world/snapshot'), full);
  }

  public publishEvent(event: MqttRoomEvent): void {
    this.publishJson(buildMqttTopic(this.roomCode, 'events'), event);
  }

  public sendChat(text: string): void {
    const cleaned = text.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 140);
    if (!cleaned) return;
    this.publishEvent({
      type: 'chat',
      fromId: this.playerId,
      name: this.playerName,
      text: cleaned,
      ts: Date.now(),
    });
  }

  private publishJson(topic: string, data: unknown): void {
    if (this.closed || !this.client || !this.client.connected) return;
    try {
      const json = JSON.stringify(data);
      if (json.length > MAX_MQTT_PAYLOAD_BYTES) return;
      this.client.publish(topic, json, { qos: 0, retain: false });
    } catch {
      // Ignore transient publish errors
    }
  }

  private recomputeHost(notify: boolean): void {
    const candidates: MqttHostCandidate[] = [
      { playerId: this.playerId, joinedAt: this.joinedAt, preferHost: this.preferHost },
    ];
    for (const peer of this.peers.values()) {
      candidates.push({
        playerId: peer.playerId,
        joinedAt: peer.joinedAt,
        preferHost: peer.preferHost,
      });
    }
    const nextHost = electRoomHost(candidates);
    if (nextHost !== this.currentHostId) {
      this.currentHostId = nextHost;
      if (notify) {
        const isLocal = nextHost === this.playerId;
        for (const l of this.listeners) l.onHostChanged?.(nextHost, isLocal);
      }
    }
  }

  private setStatus(next: MqttConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.emitStatus();
  }

  private emitStatus(): void {
    const snap = this.getStatusSnapshot();
    for (const l of this.listeners) l.onStatus?.(snap);
  }

  private emitSettlements(): void {
    const list = this.getSettlements();
    for (const l of this.listeners) l.onSettlementsChanged?.(list);
  }

  private emitSettings(): void {
    const settings = this.getCoopSettings();
    for (const l of this.listeners) l.onSettingsChanged?.(settings);
  }

  private notifyPeerLeft(pid: string, name?: string): void {
    for (const l of this.listeners) l.onPeerLeft?.(pid, name);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  public disconnect(opts?: { permanent?: boolean }): void {
    if (this.closed) return;
    if (this.client?.connected) {
      this.publishEvent({
        type: 'bye',
        fromId: this.playerId,
        name: this.playerName,
        permanent: Boolean(opts?.permanent),
        ts: Date.now(),
      });
    }
    this.closed = true;
    this.clearConnectTimer();
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ecoPresenceTimer !== null) {
      window.clearInterval(this.ecoPresenceTimer);
      this.ecoPresenceTimer = null;
    }
    if (this.client) {
      const prev = this.client;
      this.client = null;
      try {
        prev.removeAllListeners();
        prev.on('error', () => {});
        prev.end(true);
      } catch {
        // Ignore close errors
      }
    }
    this.peers.clear();
    this.listeners.clear();
  }
}
