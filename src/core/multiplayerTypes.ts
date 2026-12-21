import { CreaturePalette } from './dnaContract';
import { EraIndex } from './erasCatalog';
import { PlayableSettlementId } from './factionsSystem';
import { BodyPoseConfig, BodyPosture, EquippedPart } from './partsCatalog';

export const MAX_ROOM_PLAYERS = 5;
export const MAX_SHARED_SAVE_BYTES = 262_144; // 256 KB hard cap
export const VALID_SETTLEMENT_IDS: PlayableSettlementId[] = [
  'player',
  'neutral_trade',
  'aggressive_raider',
  'forest_hunters',
  'iron_bastion',
];

export interface RemotePlayerState {
  playerId: string;
  name: string;
  settlementId: PlayableSettlementId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  eraIndex: EraIndex;
  meleeWeaponId: string;
  rangedWeaponId: string;
  posture: BodyPosture;
  bodyPose?: BodyPoseConfig;
  palette: CreaturePalette;
  parts: EquippedPart[];
  vehicleId: string | null;
  moveSpeed: number;
  isSwimming: boolean;
  isFlying: boolean;
  attackProgress: number;
  isAimingRanged: boolean;
  updatedAt: number;
}

export interface RoomMemberInfo {
  playerId: string;
  name: string;
  settlementId: PlayableSettlementId;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  createdAt: number;
  hasSharedSave: boolean;
  maxPlayers: number;
  players: RoomMemberInfo[];
  takenSettlements: PlayableSettlementId[];
}

export interface CoopSessionConfig {
  roomCode: string;
  playerName: string;
  settlementId: PlayableSettlementId;
  sharedSaveJson?: string | null;
  isHost?: boolean;
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,6}$/.test(code);
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Игрок';
  const cleaned = raw.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 26);
  return cleaned.length > 0 ? cleaned : 'Игрок';
}

export function isValidSettlementId(val: unknown): val is PlayableSettlementId {
  return typeof val === 'string' && (VALID_SETTLEMENT_IDS as string[]).includes(val);
}

export function clampWorldCoord(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(-320, Math.min(320, val));
}

export function validateSharedSavePayload(raw: unknown): { ok: true; json: string } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, json: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Некорректный формат файла сохранения.' };
  }
  if (raw.length > MAX_SHARED_SAVE_BYTES) {
    return { ok: false, error: 'Файл сохранения слишком большой (макс. 256 КБ).' };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Сохранение должно быть JSON-объектом.' };
    }
    return { ok: true, json: raw };
  } catch {
    return { ok: false, error: 'Не удалось разобрать JSON сохранения.' };
  }
}
