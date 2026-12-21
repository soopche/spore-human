import type { MqttClient } from 'mqtt';
import { CreaturePalette, CreatureSaveData } from '../core/dnaContract';
import { CampResources, EraIndex, EraSubStage } from '../core/erasCatalog';
import { PlayableSettlementId } from '../core/factionsSystem';
import {
  BodyPoseConfig,
  BodyPosture,
  DietType,
  EquippedPart,
  PARTS_BY_ID,
  normalizeBodyPose,
} from '../core/partsCatalog';
import { clampWorldCoord, sanitizePlayerName } from '../core/multiplayerTypes';

export const MQTT_TOPIC_PREFIX = 'artur-spore-world-coop-v1';
export const MQTT_PRIMARY_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
export const MQTT_FALLBACK_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const MQTT_MAX_PLAYERS = 4;
export const MQTT_CONNECT_TIMEOUT_MS = 5000;
export const MQTT_STATE_SEND_INTERVAL_MS = 72; // ~13.9 Hz (within 12-15 Hz budget)
export const MQTT_PEER_STALE_MS = 8500;
export const MQTT_COOP_SESSION_KEY = 'evo_shore_mqtt_coop_session_v1';

const MAX_MQTT_PAYLOAD_BYTES = 32_768;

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

export interface MqttPlayerMeta {
  playerId: string;
  name: string;
  joinedAt: number;
  preferHost: boolean;
  diet: DietType;
  palette: CreaturePalette;
  posture: BodyPosture;
  bodyPose: BodyPoseConfig;
  parts: EquippedPart[];
  meleeWeaponId: string;
  rangedWeaponId: string;
  eraIndex: EraIndex;
  inEditor: boolean;
  settlementId: PlayableSettlementId;
  updatedAt: number;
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
  vehicleId: string | null;
  inEditor: boolean;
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

export interface MqttWorldSnapshot {
  hostId: string;
  ts: number;
  timeOfDay: number;
  dayCount: number;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  campResources: CampResources;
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
}

export interface MqttRoomListener {
  onStatus?: (snapshot: MqttRoomStatusSnapshot) => void;
  onPeerMeta?: (meta: MqttPlayerMeta) => void;
  onPeerState?: (state: MqttPlayerState) => void;
  onPeerLeft?: (playerId: string, name?: string) => void;
  onWorldSnapshot?: (snapshot: MqttWorldSnapshot) => void;
  onEvent?: (event: MqttRoomEvent) => void;
  onHostChanged?: (hostId: string | null, isLocalHost: boolean) => void;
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
  settlementId: PlayableSettlementId = 'player'
): MqttPlayerMeta {
  return {
    playerId,
    name: sanitizePlayerName(playerName || save.species),
    joinedAt,
    preferHost,
    diet: save.diet,
    palette: { ...save.palette },
    posture: save.posture ?? 'aquatic',
    bodyPose: normalizeBodyPose(save.bodyPose),
    parts: save.parts.slice(0, 10).map((p) => ({ ...p })),
    meleeWeaponId: save.skills?.melee?.equippedWeaponId ?? 'melee_claws',
    rangedWeaponId: save.skills?.ranged?.equippedWeaponId ?? 'ranged_stone',
    eraIndex: save.eraIndex,
    inEditor,
    settlementId,
    updatedAt: Date.now(),
  };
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
  for (const item of raw.slice(0, 10)) {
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
  const validPatterns = ['spots', 'stripes', 'scales', 'camo', 'tribal', 'biolum'];
  const validEyes = ['round', 'slit', 'glow', 'ringed'];
  const validPostures: BodyPosture[] = ['aquatic', 'quadruped', 'raptor', 'arched', 'upright'];
  const validDiets: DietType[] = ['carnivore', 'herbivore', 'omnivore'];
  const parts = sanitizeIncomingParts(r.parts);
  if (parts.length === 0) return null;

  const eraNum =
    typeof r.eraIndex === 'number' && Number.isFinite(r.eraIndex)
      ? (Math.max(0, Math.min(5, Math.floor(r.eraIndex))) as EraIndex)
      : 0;

  return {
    playerId,
    name: sanitizePlayerName(r.name),
    joinedAt: typeof r.joinedAt === 'number' && Number.isFinite(r.joinedAt) ? r.joinedAt : Date.now(),
    preferHost: Boolean(r.preferHost),
    diet: validDiets.includes(r.diet as DietType) ? (r.diet as DietType) : 'omnivore',
    palette: {
      primary: isSafeHex(palRaw.primary, '#38bdf8'),
      secondary: isSafeHex(palRaw.secondary, '#f59e0b'),
      belly: isSafeHex(palRaw.belly, '#e0f2fe'),
      limbs: isSafeHex(palRaw.limbs, '#0284c7'),
      eyeIris: isSafeHex(palRaw.eyeIris, '#0f172a'),
      pattern: validPatterns.includes(palRaw.pattern as string)
        ? (palRaw.pattern as CreaturePalette['pattern'])
        : 'spots',
      eyeStyle: validEyes.includes(palRaw.eyeStyle as string)
        ? (palRaw.eyeStyle as CreaturePalette['eyeStyle'])
        : 'round',
    },
    posture: validPostures.includes(r.posture as BodyPosture) ? (r.posture as BodyPosture) : 'aquatic',
    bodyPose: normalizeBodyPose(r.bodyPose),
    parts,
    meleeWeaponId:
      typeof r.meleeWeaponId === 'string' && r.meleeWeaponId.length <= 36
        ? r.meleeWeaponId
        : 'melee_claws',
    rangedWeaponId:
      typeof r.rangedWeaponId === 'string' && r.rangedWeaponId.length <= 36
        ? r.rangedWeaponId
        : 'ranged_stone',
    eraIndex: eraNum,
    inEditor: Boolean(r.inEditor),
    settlementId: 'player',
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
    era: Math.max(0, Math.min(5, Math.floor(num(r.era, 0, 0, 5)))) as EraIndex,
    vehicleId: typeof r.vehicleId === 'string' && r.vehicleId.length <= 32 ? r.vehicleId : null,
    inEditor: Boolean(r.inEditor),
    ts: typeof r.ts === 'number' && Number.isFinite(r.ts) ? r.ts : Date.now(),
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
  private pingSeq = 0;
  private pingMs: number | null = null;
  private closed = false;
  private lastStateSentAt = 0;

  private latestLocalMeta: MqttPlayerMeta | null = null;
  private peers = new Map<string, TrackedPeer>();
  private currentHostId: string | null = null;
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

      // Prune timed-out peers & trigger automatic Host failover if Host left
      let removedAny = false;
      for (const [pid, peer] of this.peers.entries()) {
        if (now - peer.lastSeen > MQTT_PEER_STALE_MS) {
          this.peers.delete(pid);
          removedAny = true;
          this.notifyPeerLeft(pid, peer.meta?.name ?? peer.name);
        }
      }
      if (removedAny) {
        this.recomputeHost(true);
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
      for (const l of this.listeners) l.onPeerState?.(st);
      return;
    }

    if (sub === 'world/snapshot') {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
      const snap = payload as MqttWorldSnapshot;
      if (snap.hostId === this.playerId) return;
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
          this.recomputeHost(true);
          this.notifyPeerLeft(ev.fromId, existing.meta?.name ?? existing.name);
          this.emitStatus();
        }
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

  public publishMeta(meta: MqttPlayerMeta): void {
    this.latestLocalMeta = { ...meta, playerId: this.playerId, updatedAt: Date.now() };
    this.playerName = this.latestLocalMeta.name;
    this.publishJson(buildMqttTopic(this.roomCode, `player/${this.playerId}/meta`), this.latestLocalMeta);
    this.emitStatus();
  }

  public publishState(state: Omit<MqttPlayerState, 'playerId' | 'ts'>, force = false): void {
    const now = performance.now();
    if (!force && now - this.lastStateSentAt < MQTT_STATE_SEND_INTERVAL_MS) return;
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
      hostId: this.playerId,
      ts: Date.now(),
    };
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

  private notifyPeerLeft(pid: string, name?: string): void {
    for (const l of this.listeners) l.onPeerLeft?.(pid, name);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  public disconnect(): void {
    if (this.closed) return;
    if (this.client?.connected) {
      this.publishEvent({
        type: 'bye',
        fromId: this.playerId,
        name: this.playerName,
        ts: Date.now(),
      });
    }
    this.closed = true;
    this.clearConnectTimer();
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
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
