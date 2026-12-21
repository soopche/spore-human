import {
  CampResources,
  EraIndex,
  EraSubStage,
  getEraDefinition,
  legacyEraToIndex,
} from './erasCatalog';
import {
  FactionCampState,
  FactionId,
  SquadClass,
  SquadFormation,
  createDefaultFactions,
  normalizeCampResources,
} from './factionsSystem';
import {
  AmmoInventory,
  createDefaultAmmoInventory,
  normalizeAmmoInventory,
} from './ammoSystem';
import {
  VehicleFleetState,
  normalizeVehicleFleet,
} from './vehiclesSystem';
import {
  AttachmentPoint,
  BodyPoseConfig,
  BodyPosture,
  DEFAULT_BODY_POSE,
  DietType,
  EquippedPart,
  LEGACY_PART_ID_MAP,
  PARTS_BY_ID,
  PartSlot,
  getDefaultUnlockedPartIds,
  normalizeBodyPose,
} from './partsCatalog';
import {
  CombatSkills,
  CoreStats,
  EraId,
  NeedsState,
  PlayerProgression,
  computeCreatureStats,
  createDefaultProgression,
  createZeroBonusStats,
} from './stats';

export type SquadCommand = 'follow' | 'attack' | 'gather' | 'hold' | 'heal';

export type SkinPattern = 'spots' | 'stripes' | 'scales' | 'camo' | 'tribal' | 'biolum';
export type EyeIrisStyle = 'round' | 'slit' | 'glow' | 'ringed';

export interface CreaturePalette {
  primary: string;
  secondary: string;
  belly: string;
  limbs: string;
  eyeIris: string;
  pattern: SkinPattern;
  eyeStyle: EyeIrisStyle;
}

export interface SquadMemberRecord {
  id: string;
  name: string;
  role: SquadClass;
  recruited: boolean;
  level: number;
  xp: number;
  nextXp: number;
  hp: number;
  maxHp: number;
  originFactionId?: FactionId;
}

export interface SquadState {
  command: SquadCommand;
  formation: SquadFormation;
  members: SquadMemberRecord[];
}

export interface InventoryState {
  stones: number;
  fruits: number;
  fish: number;
  sticks: number;
  pearls: number;
}

export interface Stage1SessionMeta {
  room: string | null;
  isHost: boolean;
  playerName: string | null;
  fromUrl: string | null;
}

export interface Stage1TransferSummary {
  species: string;
  playerName: string | null;
  diet: DietType;
  dnaBonus: number;
  totalStartingDna: number;
  statBonuses: Partial<CoreStats>;
  traits: string[];
  room: string | null;
  isHost: boolean;
  fromUrl: string | null;
}

export interface CreatureSaveData {
  version: number;
  source: 'amphibian_preset' | 'scratch' | 'spore_analog_import';
  species: string;
  diet: DietType;
  posture: BodyPosture;
  bodyPose: BodyPoseConfig;
  palette: CreaturePalette;
  parts: EquippedPart[];
  stats: CoreStats;
  needs: NeedsState;
  era: EraId;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  dnaPoints: number;
  squad: SquadState;
  skills: CombatSkills;
  progression: PlayerProgression;
  inventory: InventoryState;
  ammo: AmmoInventory;
  campResources: CampResources;
  vehicles?: VehicleFleetState;
  factions: FactionCampState[];
  unlockedParts: string[];
  timeOfDay: number;
  dayCount: number;
  stage1Session?: Stage1SessionMeta;
}

export const STORAGE_KEY = 'evo_shore_pack_save_v1';
export const STAGE1_URL_STORAGE_KEY = 'evo_shore_stage1_url_v1';
export const STAGE1_SESSION_STORAGE_KEY = 'evo_shore_stage1_session_v1';

const MAX_DNA_URL_CHARS = 64000;
const MAX_STAGE1_URL_CHARS = 2048;

export function sanitizeExternalHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_STAGE1_URL_CHARS) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function readEnvStage1Url(): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    const candidate = meta?.env?.VITE_STAGE1_URL;
    return sanitizeExternalHttpUrl(candidate) ?? '';
  } catch {
    return '';
  }
}

/** Default Stage 1 ("spore-аналог", Cell/Fish) URL from VITE_STAGE1_URL (can be overridden by ?from=). */
export const STAGE1_URL: string = readEnvStage1Url();

export function saveStage1BackUrl(url: string): void {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return;
  try {
    localStorage.setItem(STAGE1_URL_STORAGE_KEY, safe);
  } catch {
    // Ignore storage errors
  }
}

export function loadStage1BackUrl(): string | null {
  try {
    const stored = localStorage.getItem(STAGE1_URL_STORAGE_KEY);
    return sanitizeExternalHttpUrl(stored);
  } catch {
    return null;
  }
}

export function resolveStage1BackUrl(fromParam?: string | null): string | null {
  return sanitizeExternalHttpUrl(fromParam) ?? loadStage1BackUrl() ?? (STAGE1_URL || null);
}

export function saveStage1Session(meta: Stage1SessionMeta): void {
  try {
    localStorage.setItem(STAGE1_SESSION_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }
}

export function loadStage1Session(): Stage1SessionMeta | null {
  try {
    const raw = localStorage.getItem(STAGE1_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      room: typeof parsed.room === 'string' && parsed.room.trim() ? parsed.room.trim().slice(0, 24) : null,
      isHost: Boolean(parsed.isHost),
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 32)
          : null,
      fromUrl: sanitizeExternalHttpUrl(parsed.fromUrl),
    };
  } catch {
    return null;
  }
}

export const DEFAULT_AMPHIBIAN_PARTS: EquippedPart[] = [
  { slot: 'body', partId: 'body_amphibian_3', attachment: 'mid', scale: 1.0 },
  { slot: 'eyes', partId: 'eyes_stalk', attachment: 'top', scale: 1.05 },
  { slot: 'mouth', partId: 'mouth_omnivore_smile', attachment: 'front', scale: 1.0 },
  { slot: 'arms', partId: 'arms_clawed_fins', attachment: 'front', scale: 0.95 },
  { slot: 'legs', partId: 'legs_webbed_hopper', attachment: 'rear', scale: 1.05 },
  { slot: 'tail', partId: 'tail_fish_fan', attachment: 'rear', scale: 1.05 },
];

export const SCRATCH_BASE_PARTS: EquippedPart[] = [
  { slot: 'body', partId: 'body_slim_2', attachment: 'mid', scale: 0.95 },
  { slot: 'eyes', partId: 'eyes_primitive', attachment: 'front', scale: 0.95 },
  { slot: 'mouth', partId: 'mouth_amphibian_fish', attachment: 'front', scale: 0.95 },
  { slot: 'arms', partId: 'arms_broad_fins', attachment: 'mid', scale: 0.9 },
  { slot: 'legs', partId: 'legs_webbed_hopper', attachment: 'rear', scale: 0.9 },
  { slot: 'tail', partId: 'tail_fish_fan', attachment: 'rear', scale: 0.95 },
];

export function createDefaultSquad(maxHp: number): SquadState {
  return {
    command: 'follow',
    formation: 'wedge',
    members: [
      { id: 'ally_1', name: 'Риф #1', role: 'infantry', recruited: true, level: 1, xp: 0, nextXp: 40, hp: maxHp, maxHp },
      { id: 'ally_2', name: 'Кора #2', role: 'gatherer', recruited: false, level: 1, xp: 0, nextXp: 40, hp: maxHp, maxHp },
      { id: 'ally_3', name: 'Шельф #3', role: 'archer', recruited: false, level: 1, xp: 0, nextXp: 40, hp: maxHp, maxHp },
      { id: 'ally_4', name: 'Грант #4', role: 'guardian', recruited: false, level: 2, xp: 0, nextXp: 60, hp: Math.round(maxHp * 1.25), maxHp: Math.round(maxHp * 1.25) },
    ],
  };
}

export function createDefaultSkills(): CombatSkills {
  return {
    melee: { level: 1, xp: 0, nextXp: 35, equippedWeaponId: 'melee_claws' },
    ranged: { level: 1, xp: 0, nextXp: 35, equippedWeaponId: 'ranged_stone' },
  };
}

export function createPresetSave(preset: 'amphibian' | 'scratch'): CreatureSaveData {
  const parts =
    preset === 'amphibian'
      ? DEFAULT_AMPHIBIAN_PARTS.map((p) => ({ ...p }))
      : SCRATCH_BASE_PARTS.map((p) => ({ ...p }));

  const palette: CreaturePalette =
    preset === 'amphibian'
      ? {
          primary: '#e25628',
          secondary: '#1ca3a0',
          belly: '#f0b882',
          limbs: '#c8421f',
          eyeIris: '#6e3a1c',
          pattern: 'spots',
          eyeStyle: 'round',
        }
      : {
          primary: '#4da87a',
          secondary: '#e5b84b',
          belly: '#d9efc8',
          limbs: '#347d58',
          eyeIris: '#5a3a1e',
          pattern: 'stripes',
          eyeStyle: 'round',
        };

  const progression = createDefaultProgression();
  const posture: BodyPosture = 'aquatic';
  const metrics = computeCreatureStats(parts, 'omnivore', progression.bonusStats, posture);

  return {
    version: 3,
    source: preset === 'amphibian' ? 'amphibian_preset' : 'scratch',
    species: preset === 'amphibian' ? 'Коралловый Прыгун' : 'Береговик',
    diet: metrics.derived.diet,
    posture,
    bodyPose: { ...DEFAULT_BODY_POSE },
    palette,
    parts,
    stats: metrics.core,
    needs: {
      hp: metrics.derived.maxHp,
      stamina: metrics.derived.maxStamina,
      hunger: 88,
      thirst: 86,
      waterReserve: 60,
      fatigue: 12,
    },
    era: 'shore',
    eraIndex: 0,
    eraSubStage: 0,
    dnaPoints: 65,
    squad: createDefaultSquad(metrics.derived.maxHp),
    skills: createDefaultSkills(),
    progression,
    inventory: {
      stones: 8,
      fruits: 2,
      fish: 1,
      sticks: 1,
      pearls: 0,
    },
    ammo: createDefaultAmmoInventory(8),
    campResources: {
      wood: 2,
      stone: 2,
      ore: 0,
    },
    vehicles: {},
    factions: createDefaultFactions(),
    unlockedParts: getDefaultUnlockedPartIds(),
    timeOfDay: 0.34,
    dayCount: 1,
  };
}

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

function normalizeDiet(value: unknown): DietType {
  if (typeof value !== 'string') return 'omnivore';
  const v = value.toLowerCase();
  if (v.includes('carn') || v.includes('хищ') || v.includes('meat') || v.includes('pred')) {
    return 'carnivore';
  }
  if (v.includes('herb') || v.includes('трав') || v.includes('plant') || v.includes('veg')) {
    return 'herbivore';
  }
  return 'omnivore';
}

function normalizeSquadClass(rawRole: unknown): SquadClass {
  if (rawRole === 'infantry' || rawRole === 'archer' || rawRole === 'gatherer' || rawRole === 'guardian') {
    return rawRole;
  }
  if (rawRole === 'fighter') return 'infantry';
  if (rawRole === 'scout') return 'archer';
  return 'infantry';
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_ALPHABET.length; i++) {
    table[B64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/** UTF-8 safe Base64URL encoder using TextEncoder + Uint8Array (safe for Cyrillic names). */
export function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    out += B64_ALPHABET[b0 >> 2];
    out += B64_ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    if (has1) out += B64_ALPHABET[((b1 & 15) << 2) | (b2 >> 6)];
    if (has2) out += B64_ALPHABET[b2 & 63];
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

/**
 * UTF-8 safe Base64URL / Base64 decoder using Uint8Array + TextDecoder.
 * Never throws Latin-1 `atob` failures on Russian/UTF-8 names or unpadded URL-safe tokens.
 */
export function decodeBase64UrlUtf8(input: string): string {
  const cleaned = input
    .trim()
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .replace(/=+$/g, '');

  const byteLen = Math.floor((cleaned.length * 3) / 4);
  const bytes = new Uint8Array(byteLen);
  let outIdx = 0;
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const code = cleaned.charCodeAt(i);
    if (code >= 128) {
      throw new Error('Invalid base64url character');
    }
    const val = B64_LOOKUP[code];
    if (val < 0) {
      throw new Error('Invalid base64url character');
    }
    buffer = (buffer << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[outIdx++] = (buffer >> bits) & 0xff;
    }
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, outIdx));
}

function tryDecodeBase64Json(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }
  try {
    // Also handle URI-encoded JSON or Base64URL payloads gracefully
    const candidate = trimmed.includes('%') ? decodeURIComponent(trimmed) : trimmed;
    if (candidate.startsWith('{') || candidate.startsWith('[')) {
      return candidate;
    }
    return decodeBase64UrlUtf8(candidate);
  } catch {
    try {
      return decodeBase64UrlUtf8(trimmed);
    } catch {
      return trimmed;
    }
  }
}

function sanitizeLabel(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

function readNumericTrait(
  obj: Record<string, unknown>,
  nestedStats: Record<string, unknown>,
  nestedTraits: Record<string, unknown>,
  keys: string[]
): number | null {
  for (const key of keys) {
    const candidates = [obj[key], nestedStats[key], nestedTraits[key]];
    for (const c of candidates) {
      if (typeof c === 'number' && Number.isFinite(c)) return c;
      if (typeof c === 'string' && c.trim() !== '') {
        const parsed = Number(c);
        if (Number.isFinite(parsed)) return parsed;
      }
      if (typeof c === 'boolean') return c ? 1 : 0;
    }
  }
  return null;
}

function normalizeStage1Scale(val: number, typicalMax: number): number {
  if (val <= 0) return 0;
  // Support 0..1 normalized ratios, 1..10 small stats, or 10..100+ raw values
  if (val <= 1.2) return Math.min(1, val);
  return Math.min(1, val / Math.max(1, typicalMax));
}

function deriveComplementaryTint(hex: string, factor: number): string {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (full.length !== 6) return hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const nr = factor >= 1 ? clamp(r + (255 - r) * (factor - 1)) : clamp(r * factor);
  const ng = factor >= 1 ? clamp(g + (255 - g) * (factor - 1)) : clamp(g * factor);
  const nb = factor >= 1 ? clamp(b + (255 - b) * (factor - 1)) : clamp(b * factor);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

function mapLegacyParts(raw: Record<string, unknown>, diet: DietType): EquippedPart[] {
  const base = DEFAULT_AMPHIBIAN_PARTS.map((p) => ({ ...p }));

  const mouthIndex = base.findIndex((p) => p.slot === 'mouth');
  if (mouthIndex >= 0) {
    base[mouthIndex].partId =
      diet === 'carnivore'
        ? 'mouth_carnivore_fangs'
        : diet === 'herbivore'
          ? 'mouth_herbivore_beak'
          : 'mouth_omnivore_smile';
  }

  if (Array.isArray(raw.parts)) {
    const validParts: EquippedPart[] = [];
    const seenSlots = new Set<PartSlot>();

    for (const item of raw.parts) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawId = typeof rec.partId === 'string' ? rec.partId : typeof rec.id === 'string' ? rec.id : '';
      const mappedId = LEGACY_PART_ID_MAP[rawId] ?? rawId;
      const def = PARTS_BY_ID[mappedId];
      if (def) {
        const attachment =
          typeof rec.attachment === 'string' &&
          def.allowedAttachments.includes(rec.attachment as AttachmentPoint)
            ? (rec.attachment as AttachmentPoint)
            : def.defaultAttachment;
        const scale =
          typeof rec.scale === 'number' && Number.isFinite(rec.scale)
            ? Math.max(def.minScale, Math.min(def.maxScale, rec.scale))
            : def.defaultScale;
        const length =
          typeof rec.length === 'number' && Number.isFinite(rec.length)
            ? Math.max(0.65, Math.min(1.65, rec.length))
            : undefined;
        const width =
          typeof rec.width === 'number' && Number.isFinite(rec.width)
            ? Math.max(0.65, Math.min(1.65, rec.width))
            : undefined;
        const posY =
          typeof rec.posY === 'number' && Number.isFinite(rec.posY)
            ? Math.max(-0.35, Math.min(0.35, rec.posY))
            : undefined;
        const posZ =
          typeof rec.posZ === 'number' && Number.isFinite(rec.posZ)
            ? Math.max(-0.35, Math.min(0.35, rec.posZ))
            : undefined;
        if (!seenSlots.has(def.slot)) {
          validParts.push({
            slot: def.slot,
            partId: def.id,
            attachment,
            scale,
            ...(length !== undefined ? { length } : {}),
            ...(width !== undefined ? { width } : {}),
            ...(posY !== undefined ? { posY } : {}),
            ...(posZ !== undefined ? { posZ } : {}),
          });
          seenSlots.add(def.slot);
        }
      } else if (typeof rec.type === 'string') {
        const t = rec.type.toLowerCase();
        if (t.includes('flagella') || t.includes('fin') || t.includes('jet')) {
          const tail = base.find((p) => p.slot === 'tail');
          if (tail) {
            tail.partId = 'tail_fish_fan';
            tail.scale = 1.18;
          }
        }
        if (t.includes('spike') || t.includes('horn') || t.includes('claw')) {
          const arms = base.find((p) => p.slot === 'arms');
          if (arms) arms.scale = 1.15;
        }
      }
    }

    if (validParts.length >= 3) {
      for (const fallback of base) {
        if (!seenSlots.has(fallback.slot)) {
          validParts.push(fallback);
        }
      }
      return validParts;
    }
  }

  const segments =
    typeof raw.segments === 'number'
      ? raw.segments
      : typeof raw.bodySegments === 'number'
        ? raw.bodySegments
        : 3;
  const bodyPart = base.find((p) => p.slot === 'body');
  if (bodyPart) {
    if (segments >= 4) bodyPart.partId = 'body_stout_4';
    else if (segments <= 2) bodyPart.partId = 'body_slim_2';
    else bodyPart.partId = 'body_amphibian_3';
  }

  return base;
}

export interface DnaParseUrlContext {
  room?: string | null;
  name?: string | null;
  fromUrl?: string | null;
  isHost?: boolean;
}

export interface DnaParseResult {
  ok: true;
  data: CreatureSaveData;
  importedFrom: 'unified' | 'spore_analog_legacy';
  transferSummary?: Stage1TransferSummary;
}

export interface DnaParseError {
  ok: false;
  error: string;
}

export function parseSporeAnalogDna(
  rawInput: string,
  urlContext?: DnaParseUrlContext
): DnaParseResult | DnaParseError {
  if (!rawInput || !rawInput.trim()) {
    return { ok: false, error: 'Пустая строка ДНК. Вставьте JSON или base64-код из spore-аналог.' };
  }
  if (rawInput.length > MAX_DNA_URL_CHARS) {
    return { ok: false, error: 'Слишком большой размер данных ДНК.' };
  }

  const decoded = tryDecodeBase64Json(rawInput);
  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON ДНК. Проверьте формат сохранения.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'ДНК должна быть JSON-объектом.' };
  }

  const obj = parsed as Record<string, unknown>;
  const defaults = createPresetSave('amphibian');

  const isUnified =
    typeof obj.version === 'number' &&
    Array.isArray(obj.parts) &&
    obj.palette !== undefined &&
    typeof obj.palette === 'object';

  const nestedStats = (
    obj.stats && typeof obj.stats === 'object' && !Array.isArray(obj.stats) ? obj.stats : {}
  ) as Record<string, unknown>;
  const nestedTraits = (
    obj.traits && typeof obj.traits === 'object' && !Array.isArray(obj.traits) ? obj.traits : {}
  ) as Record<string, unknown>;
  const nestedCoop = (
    obj.coop && typeof obj.coop === 'object' && !Array.isArray(obj.coop) ? obj.coop : {}
  ) as Record<string, unknown>;

  const contextName = sanitizeLabel(urlContext?.name, 32);
  const playerName =
    sanitizeLabel(obj.playerName ?? obj.ownerName ?? nestedCoop.playerName ?? nestedCoop.name, 32) ??
    contextName;

  const speciesCandidate = sanitizeLabel(
    obj.species ?? obj.speciesName ?? obj.creatureName ?? obj.name,
    32
  );
  const species = speciesCandidate ?? contextName ?? defaults.species;

  const diet = normalizeDiet(
    obj.diet ?? obj.dietType ?? obj.feeding ?? nestedTraits.diet ?? nestedStats.diet
  );

  const palObj = (
    obj.palette && typeof obj.palette === 'object' && !Array.isArray(obj.palette)
      ? obj.palette
      : {}
  ) as Record<string, unknown>;
  const primaryCandidate =
    palObj.primary ?? obj.primaryColor ?? obj.bodyColor ?? obj.mainColor ?? obj.color;
  const secondaryCandidate =
    palObj.secondary ?? obj.secondaryColor ?? obj.accentColor ?? obj.spotsColor ?? obj.finColor;
  const bellyCandidate = palObj.belly ?? obj.bellyColor;
  const limbsCandidate = palObj.limbs ?? obj.limbColor;
  const eyeCandidate = palObj.eyeIris ?? obj.eyeColor;
  const validPatterns: SkinPattern[] = ['spots', 'stripes', 'scales', 'camo', 'tribal', 'biolum'];
  const validEyeStyles: EyeIrisStyle[] = ['round', 'slit', 'glow', 'ringed'];
  const primaryResolved = isHexColor(primaryCandidate)
    ? primaryCandidate.trim()
    : defaults.palette.primary;
  const secondaryResolved = isHexColor(secondaryCandidate)
    ? secondaryCandidate.trim()
    : defaults.palette.secondary;
  const bellyResolved = isHexColor(bellyCandidate)
    ? bellyCandidate.trim()
    : isHexColor(primaryCandidate)
      ? deriveComplementaryTint(primaryResolved, 1.55)
      : defaults.palette.belly;
  const limbsResolved = isHexColor(limbsCandidate)
    ? limbsCandidate.trim()
    : isHexColor(primaryCandidate)
      ? deriveComplementaryTint(primaryResolved, 0.82)
      : defaults.palette.limbs;

  const palette: CreaturePalette = {
    primary: primaryResolved,
    secondary: secondaryResolved,
    belly: bellyResolved,
    limbs: limbsResolved,
    eyeIris: isHexColor(eyeCandidate) ? eyeCandidate.trim() : defaults.palette.eyeIris,
    pattern: validPatterns.includes((palObj.pattern ?? obj.pattern) as SkinPattern)
      ? ((palObj.pattern ?? obj.pattern) as SkinPattern)
      : !isUnified
        ? 'scales'
        : defaults.palette.pattern,
    eyeStyle: validEyeStyles.includes((palObj.eyeStyle ?? obj.eyeStyle) as EyeIrisStyle)
      ? ((palObj.eyeStyle ?? obj.eyeStyle) as EyeIrisStyle)
      : diet === 'carnivore' && !isUnified
        ? 'slit'
        : defaults.palette.eyeStyle,
  };

  const numOr = (v: unknown, fb: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  // Migrate progression safely
  const progObj = (
    obj.progression && typeof obj.progression === 'object' ? obj.progression : {}
  ) as Record<string, unknown>;
  const bonusObj = (
    progObj.bonusStats && typeof progObj.bonusStats === 'object' ? progObj.bonusStats : {}
  ) as Record<string, unknown>;
  const zeroBonus = createZeroBonusStats();
  const progression: PlayerProgression = {
    level: Math.round(numOr(progObj.level, 1, 1, 50)),
    xp: Math.round(numOr(progObj.xp, 0, 0, 999999)),
    nextXp: Math.round(numOr(progObj.nextXp, 60, 20, 999999)),
    unspentStatPoints: Math.round(numOr(progObj.unspentStatPoints, 0, 0, 100)),
    bonusStats: {
      physique: Math.round(numOr(bonusObj.physique, zeroBonus.physique, 0, 50)),
      agility: Math.round(numOr(bonusObj.agility, zeroBonus.agility, 0, 50)),
      stamina: Math.round(numOr(bonusObj.stamina, zeroBonus.stamina, 0, 50)),
      health: Math.round(numOr(bonusObj.health, zeroBonus.health, 0, 50)),
      intellect: Math.round(numOr(bonusObj.intellect, zeroBonus.intellect, 0, 50)),
      leadership: Math.round(numOr(bonusObj.leadership, zeroBonus.leadership, 0, 50)),
    },
  };

  const eraIndex: EraIndex =
    typeof obj.eraIndex === 'number' && Number.isFinite(obj.eraIndex)
      ? (Math.max(0, Math.min(5, Math.floor(obj.eraIndex))) as EraIndex)
      : legacyEraToIndex(typeof obj.era === 'string' ? obj.era : undefined);
  const era: EraId = getEraDefinition(eraIndex).legacyId;

  const validPostures: BodyPosture[] = ['aquatic', 'quadruped', 'raptor', 'arched', 'upright'];
  const posture: BodyPosture = validPostures.includes(obj.posture as BodyPosture)
    ? (obj.posture as BodyPosture)
    : eraIndex >= 1
      ? 'upright'
      : 'aquatic';
  const bodyPose = normalizeBodyPose(obj.bodyPose);

  const parts = mapLegacyParts(obj, diet);

  // Stage 1 (Cell / Fish) trait & stat translation -> bonus stats + automatic 3D parts!
  const inheritedTraits: string[] = [];
  const inheritedStatBonuses: Partial<CoreStats> = {};
  const setOrAddPart = (slot: PartSlot, partId: string, scale?: number) => {
    const def = PARTS_BY_ID[partId];
    if (!def) return;
    const idx = parts.findIndex((p) => p.slot === slot);
    const nextPart: EquippedPart = {
      slot,
      partId: def.id,
      attachment: def.defaultAttachment,
      scale: scale !== undefined ? Math.max(def.minScale, Math.min(def.maxScale, scale)) : def.defaultScale,
    };
    if (idx >= 0) parts[idx] = { ...parts[idx], ...nextPart };
    else parts.push(nextPart);
  };

  if (!isUnified) {
    const speedVal = readNumericTrait(obj, nestedStats, nestedTraits, ['speed', 'swimSpeed', 'velocity']);
    const agilityVal = readNumericTrait(obj, nestedStats, nestedTraits, ['agility', 'dexterity', 'reflex']);
    const sizeVal = readNumericTrait(obj, nestedStats, nestedTraits, ['constitution', 'size', 'physique', 'mass', 'bodySize']);
    const staminaVal = readNumericTrait(obj, nestedStats, nestedTraits, ['stamina', 'endurance', 'energy']);
    const healthVal = readNumericTrait(obj, nestedStats, nestedTraits, ['health', 'hp', 'maxHp', 'vitality']);
    const intelVal = readNumericTrait(obj, nestedStats, nestedTraits, ['intelligence', 'intellect', 'brain', 'mind']);
    const visionVal = readNumericTrait(obj, nestedStats, nestedTraits, ['vision', 'eyes', 'sight', 'eyeLevel', 'perception']);
    const attackVal = readNumericTrait(obj, nestedStats, nestedTraits, ['attack', 'spikes', 'damage', 'claws', 'bite', 'power']);
    const armorVal = readNumericTrait(obj, nestedStats, nestedTraits, ['armor', 'shell', 'defense', 'scales']);

    // Body size / constitution
    if (sizeVal !== null) {
      const ratio = normalizeStage1Scale(sizeVal, sizeVal > 12 ? 30 : 10);
      const bonus = Math.max(1, Math.min(5, Math.round(ratio * 4)));
      progression.bonusStats.physique += bonus;
      inheritedStatBonuses.physique = (inheritedStatBonuses.physique ?? 0) + bonus;
      if (ratio >= 0.7) {
        setOrAddPart('body', 'body_stout_4', 1.08);
        inheritedTraits.push('Крупный корпус');
      } else if (ratio <= 0.35) {
        setOrAddPart('body', 'body_slim_2', 0.96);
        inheritedTraits.push('Лёгкий корпус');
      }
    }

    // Speed / Agility -> fish tail + fast legs
    const agileScore = Math.max(
      speedVal !== null ? normalizeStage1Scale(speedVal, speedVal > 12 ? 30 : 10) : 0,
      agilityVal !== null ? normalizeStage1Scale(agilityVal, agilityVal > 12 ? 30 : 10) : 0
    );
    if (speedVal !== null || agilityVal !== null) {
      const bonus = Math.max(1, Math.min(5, Math.round(agileScore * 4)));
      progression.bonusStats.agility += bonus;
      inheritedStatBonuses.agility = (inheritedStatBonuses.agility ?? 0) + bonus;
      setOrAddPart('tail', 'tail_fish_fan', 1.05 + agileScore * 0.22);
      if (agileScore >= 0.65) {
        setOrAddPart('legs', 'legs_sprinter', 1.04);
        inheritedTraits.push('Скоростной рыбий хвост');
      } else {
        setOrAddPart('legs', 'legs_webbed_hopper', 1.05);
        inheritedTraits.push('Рыбий хвост и ласты');
      }
    } else {
      setOrAddPart('tail', 'tail_fish_fan', 1.05);
      inheritedTraits.push('Рыбий хвост');
    }

    // Stamina
    if (staminaVal !== null) {
      const ratio = normalizeStage1Scale(staminaVal, staminaVal > 20 ? 100 : 10);
      const bonus = Math.max(1, Math.min(5, Math.round(ratio * 4)));
      progression.bonusStats.stamina += bonus;
      inheritedStatBonuses.stamina = (inheritedStatBonuses.stamina ?? 0) + bonus;
    }

    // Health
    if (healthVal !== null) {
      const ratio = normalizeStage1Scale(healthVal, healthVal > 25 ? 120 : 10);
      const bonus = Math.max(1, Math.min(5, Math.round(ratio * 4)));
      progression.bonusStats.health += bonus;
      inheritedStatBonuses.health = (inheritedStatBonuses.health ?? 0) + bonus;
    }

    // Intelligence
    if (intelVal !== null) {
      const ratio = normalizeStage1Scale(intelVal, intelVal > 12 ? 25 : 10);
      const bonus = Math.max(1, Math.min(5, Math.round(ratio * 4)));
      progression.bonusStats.intellect += bonus;
      inheritedStatBonuses.intellect = (inheritedStatBonuses.intellect ?? 0) + bonus;
      if (ratio >= 0.65) {
        setOrAddPart('special', 'special_brain_crest', 1.0);
        inheritedTraits.push('Развитый мозговой гребень');
      }
    }

    // Vision / Eyes -> match aquatic / wide / hawk eyes
    if (visionVal !== null) {
      const ratio = normalizeStage1Scale(visionVal, visionVal > 12 ? 40 : 10);
      if (ratio >= 0.72) {
        setOrAddPart('eyes', diet === 'carnivore' ? 'eyes_predator_hawk' : 'eyes_wide', 1.06);
        inheritedTraits.push(diet === 'carnivore' ? 'Зоркие глаза хищника' : 'Широкий обзор');
      } else {
        setOrAddPart('eyes', 'eyes_stalk', 1.05);
        inheritedTraits.push('Амфибийные глаза');
      }
    } else {
      setOrAddPart('eyes', 'eyes_stalk', 1.05);
      inheritedTraits.push('Амфибийные глаза');
    }

    // Attack / Spikes -> clawed arms / spiked tail
    if (attackVal !== null) {
      const ratio = normalizeStage1Scale(attackVal, attackVal > 12 ? 30 : 10);
      const bonus = Math.max(1, Math.min(4, Math.round(ratio * 3)));
      progression.bonusStats.physique += bonus;
      inheritedStatBonuses.physique = (inheritedStatBonuses.physique ?? 0) + bonus;
      if (ratio >= 0.55) {
        setOrAddPart('arms', 'arms_razor_claws', 1.05);
        if (agileScore < 0.7) {
          setOrAddPart('tail', 'tail_spiked_club', 1.04);
        }
        inheritedTraits.push('Шипы и боевые когти');
      } else {
        setOrAddPart('arms', 'arms_clawed_fins', 1.0);
      }
    }

    // Armor / Shell
    if (armorVal !== null && normalizeStage1Scale(armorVal, armorVal > 12 ? 25 : 10) >= 0.55) {
      setOrAddPart('special', 'special_shell_armor', 1.0);
      inheritedTraits.push('Костяной панцирь');
    }

    // Diet-matched mouth label
    if (diet === 'carnivore') {
      setOrAddPart('mouth', 'mouth_carnivore_fangs', 1.04);
      inheritedTraits.push('Клыкастая пасть');
    } else if (diet === 'herbivore') {
      setOrAddPart('mouth', 'mouth_herbivore_beak', 1.02);
      inheritedTraits.push('Травоядный клюв');
    } else {
      setOrAddPart('mouth', 'mouth_omnivore_smile', 1.0);
      inheritedTraits.push('Всеядная челюсть');
    }
  }

  const metrics = computeCreatureStats(parts, diet, progression.bonusStats, posture);

  const dnaRaw = readNumericTrait(obj, nestedStats, nestedTraits, [
    'dnaPoints',
    'dna',
    'points',
    'evolutionPoints',
    'evoPoints',
  ]);
  let dnaBonus = 0;
  let dnaPoints = defaults.dnaPoints;
  if (isUnified) {
    dnaPoints =
      dnaRaw !== null ? Math.max(0, Math.min(99999, Math.round(dnaRaw))) : defaults.dnaPoints;
  } else {
    // Convert Stage 1 accumulated DNA into a generous but balanced 3D-editor starting bonus!
    if (dnaRaw !== null && dnaRaw > 0) {
      dnaBonus = Math.min(180, Math.max(10, Math.round(dnaRaw * 0.6)));
      dnaPoints = Math.min(260, Math.max(defaults.dnaPoints, defaults.dnaPoints + dnaBonus));
    } else {
      dnaBonus = 15;
      dnaPoints = defaults.dnaPoints + dnaBonus;
    }
  }

  const unlockedSet = new Set<string>(getDefaultUnlockedPartIds());
  if (Array.isArray(obj.unlockedParts)) {
    for (const id of obj.unlockedParts) {
      if (typeof id === 'string') {
        const mapped = LEGACY_PART_ID_MAP[id] ?? id;
        if (PARTS_BY_ID[mapped]) unlockedSet.add(mapped);
      }
    }
  }
  for (const p of parts) unlockedSet.add(p.partId);

  const needsObj = (obj.needs && typeof obj.needs === 'object' ? obj.needs : {}) as Record<string, unknown>;
  const needs: NeedsState = {
    hp: numOr(needsObj.hp, metrics.derived.maxHp, 10, metrics.derived.maxHp),
    stamina: numOr(needsObj.stamina, metrics.derived.maxStamina, 10, metrics.derived.maxStamina),
    hunger: numOr(needsObj.hunger, 88, 5, 100),
    thirst: numOr(needsObj.thirst, 86, 5, 100),
    waterReserve: numOr(needsObj.waterReserve, 60, 0, 100),
    fatigue: numOr(needsObj.fatigue, 10, 0, 95),
  };

  const squadObj = (obj.squad && typeof obj.squad === 'object' ? obj.squad : null) as Record<string, unknown> | null;
  let squad = createDefaultSquad(metrics.derived.maxHp);
  if (squadObj && Array.isArray(squadObj.members) && squadObj.members.length > 0) {
    const validCmds: SquadCommand[] = ['follow', 'attack', 'gather', 'hold', 'heal'];
    const validForms: SquadFormation[] = ['wedge', 'line', 'circle'];
    const cmd = validCmds.includes(squadObj.command as SquadCommand)
      ? (squadObj.command as SquadCommand)
      : 'follow';
    const formation = validForms.includes(squadObj.formation as SquadFormation)
      ? (squadObj.formation as SquadFormation)
      : 'wedge';
    squad = {
      command: cmd,
      formation,
      members: squadObj.members.slice(0, 8).map((m, idx) => {
        const mr = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
        return {
          id: typeof mr.id === 'string' ? mr.id : `ally_${idx + 1}`,
          name: typeof mr.name === 'string' ? mr.name : `Боец #${idx + 1}`,
          role: normalizeSquadClass(mr.role),
          recruited: Boolean(mr.recruited),
          level: Math.round(numOr(mr.level, 1, 1, 30)),
          xp: Math.round(numOr(mr.xp, 0, 0, 99999)),
          nextXp: Math.round(numOr(mr.nextXp, 40, 20, 99999)),
          hp: numOr(mr.hp, metrics.derived.maxHp, 10, metrics.derived.maxHp * 2),
          maxHp: Math.round(numOr(mr.maxHp, metrics.derived.maxHp, 40, metrics.derived.maxHp * 2.5)),
        };
      }),
    };
  }

  const invObj = (obj.inventory && typeof obj.inventory === 'object' ? obj.inventory : {}) as Record<string, unknown>;
  const parsedStones = Math.round(numOr(invObj.stones, 8, 0, 99));
  const ammo = normalizeAmmoInventory(obj.ammo, parsedStones);
  const inventory: InventoryState = {
    stones: ammo.stones,
    fruits: Math.round(numOr(invObj.fruits, 2, 0, 99)),
    fish: Math.round(numOr(invObj.fish, 1, 0, 99)),
    sticks: Math.round(numOr(invObj.sticks, 1, 0, 10)),
    pearls: Math.round(numOr(invObj.pearls, 0, 0, 999)),
  };

  const campResources = obj.campResources
    ? normalizeCampResources(obj.campResources)
    : { wood: 2, stone: 2, ore: 0 };

  const defaultFactions = createDefaultFactions();
  let factions: FactionCampState[] = defaultFactions;
  if (Array.isArray(obj.factions) && obj.factions.length > 0) {
    const rawById = new Map<string, Record<string, unknown>>();
    for (const item of obj.factions) {
      if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
        rawById.set((item as Record<string, unknown>).id as string, item as Record<string, unknown>);
      }
    }
    factions = defaultFactions.map((df) => {
      const r = rawById.get(df.id);
      if (!r) return df;
      const rel = r.relation;
      return {
        ...df,
        relation:
          rel === 'neutral' ||
          rel === 'allied' ||
          rel === 'hostile' ||
          rel === 'captured' ||
          rel === 'tributary' ||
          rel === 'vassal'
            ? rel
            : df.relation,
        reputation: Math.round(numOr(r.reputation, df.reputation, -100, 100)),
        eraIndex: Math.max(0, Math.min(5, Math.round(numOr(r.eraIndex, df.eraIndex, 0, 5)))) as EraIndex,
        eraSubStage: (r.eraSubStage === 1 ? 1 : 0) as EraSubStage,
        discovered: Boolean(r.discovered),
        tributeCooldown: numOr(r.tributeCooldown, 0, 0, 300),
        garrisonSize: Math.round(numOr(r.garrisonSize, df.garrisonSize, 1, 6)),
        growthProgress: numOr(r.growthProgress, df.growthProgress, 0, 100),
        raidCooldown: numOr(r.raidCooldown, df.raidCooldown, 0, 999),
        isRaiding: Boolean(r.isRaiding),
        vassalTimer: numOr(r.vassalTimer, 55, 0, 300),
      };
    });
  }

  const skillsObj = (obj.skills && typeof obj.skills === 'object' ? obj.skills : null) as Record<string, unknown> | null;
  const defaultSkills = createDefaultSkills();
  const parseSkill = (rawSk: unknown, fb: CombatSkills['melee']) => {
    if (!rawSk || typeof rawSk !== 'object') return fb;
    const r = rawSk as Record<string, unknown>;
    return {
      level: Math.round(numOr(r.level, fb.level, 1, 50)),
      xp: Math.round(numOr(r.xp, fb.xp, 0, 99999)),
      nextXp: Math.round(numOr(r.nextXp, fb.nextXp, 20, 99999)),
      equippedWeaponId: typeof r.equippedWeaponId === 'string' ? r.equippedWeaponId : fb.equippedWeaponId,
    };
  };

  const skills: CombatSkills = {
    melee: parseSkill(skillsObj?.melee, defaultSkills.melee),
    ranged: parseSkill(skillsObj?.ranged, defaultSkills.ranged),
  };

  // Preserve Stage 1 coop/session data (room, isHost, playerName, fromUrl)
  const storedSessionObj = (
    obj.stage1Session && typeof obj.stage1Session === 'object' ? obj.stage1Session : {}
  ) as Record<string, unknown>;
  const roomResolved =
    sanitizeLabel(
      urlContext?.room ?? obj.room ?? obj.roomCode ?? nestedCoop.room ?? storedSessionObj.room,
      24
    ) ?? null;
  const isHostResolved = Boolean(
    urlContext?.isHost ||
      obj.isHost ||
      obj.host === true ||
      obj.host === 1 ||
      nestedCoop.isHost ||
      storedSessionObj.isHost
  );
  const fromUrlResolved =
    sanitizeExternalHttpUrl(
      urlContext?.fromUrl ?? obj.from ?? obj.fromUrl ?? storedSessionObj.fromUrl
    ) ?? null;

  const stage1Session: Stage1SessionMeta | undefined =
    roomResolved || isHostResolved || playerName || fromUrlResolved
      ? {
          room: roomResolved,
          isHost: isHostResolved,
          playerName,
          fromUrl: fromUrlResolved,
        }
      : undefined;

  const eraSubStage: EraSubStage = obj.eraSubStage === 1 ? 1 : 0;

  const transferSummary: Stage1TransferSummary = {
    species,
    playerName,
    diet: metrics.derived.diet,
    dnaBonus,
    totalStartingDna: dnaPoints,
    statBonuses: inheritedStatBonuses,
    traits: Array.from(new Set(inheritedTraits)),
    room: roomResolved,
    isHost: isHostResolved,
    fromUrl: fromUrlResolved,
  };

  return {
    ok: true,
    importedFrom: isUnified ? 'unified' : 'spore_analog_legacy',
    transferSummary,
    data: {
      version: 3,
      source: 'spore_analog_import',
      species,
      diet: metrics.derived.diet,
      posture,
      bodyPose,
      palette,
      parts,
      stats: metrics.core,
      needs,
      era,
      eraIndex,
      eraSubStage,
      dnaPoints,
      squad,
      skills,
      progression,
      inventory,
      ammo,
      campResources,
      vehicles: normalizeVehicleFleet(obj.vehicles),
      factions,
      unlockedParts: Array.from(unlockedSet),
      timeOfDay: numOr(obj.timeOfDay, 0.34, 0, 1),
      dayCount: Math.round(numOr(obj.dayCount, 1, 1, 999)),
      ...(stage1Session ? { stage1Session } : {}),
    },
  };
}

export interface Stage1UrlHandoff {
  dnaRaw: string | null;
  room: string | null;
  name: string | null;
  fromUrl: string | null;
  isHost: boolean;
}

export function extractStage1HandoffFromUrl(search: string, hash: string): Stage1UrlHandoff {
  const result: Stage1UrlHandoff = {
    dnaRaw: null,
    room: null,
    name: null,
    fromUrl: null,
    isHost: false,
  };
  try {
    const qParams = new URLSearchParams(search);
    const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
    const hParams = cleanHash.includes('=') ? new URLSearchParams(cleanHash) : new URLSearchParams();

    const rawDna = hParams.get('dna') ?? qParams.get('dna');
    if (rawDna && rawDna.trim() && rawDna.length <= MAX_DNA_URL_CHARS) {
      result.dnaRaw = rawDna.trim();
    }

    const rawRoom = qParams.get('room') ?? hParams.get('room');
    result.room = sanitizeLabel(rawRoom, 24);

    const rawName = qParams.get('name') ?? hParams.get('name');
    result.name = sanitizeLabel(rawName, 32);

    const rawFrom = qParams.get('from') ?? hParams.get('from');
    result.fromUrl = sanitizeExternalHttpUrl(rawFrom);

    const rawHost = (
      qParams.get('isHost') ??
      qParams.get('host') ??
      hParams.get('isHost') ??
      hParams.get('host') ??
      ''
    ).toLowerCase();
    result.isHost = rawHost === '1' || rawHost === 'true' || rawHost === 'yes';
  } catch {
    // Fallback safely to empty handoff
  }
  return result;
}

export function buildCleanUrlAfterHandoff(pathname: string, search: string, hash: string): string {
  const safePath = pathname && pathname.startsWith('/') ? pathname : '/';
  try {
    const qParams = new URLSearchParams(search);
    qParams.delete('dna');
    qParams.delete('from');
    const cleanQuery = qParams.toString();

    let cleanHash = '';
    if (hash) {
      const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
      if (stripped.includes('=')) {
        const hParams = new URLSearchParams(stripped);
        hParams.delete('dna');
        hParams.delete('from');
        const remHash = hParams.toString();
        if (remHash) cleanHash = `#${remHash}`;
      } else if (stripped && !stripped.startsWith('dna=')) {
        cleanHash = `#${stripped}`;
      }
    }

    return `${safePath}${cleanQuery ? `?${cleanQuery}` : ''}${cleanHash}`;
  } catch {
    return safePath;
  }
}

export function extractDnaFromUrl(search: string, hash: string): string | null {
  return extractStage1HandoffFromUrl(search, hash).dnaRaw;
}

export function saveCreatureToStorage(save: CreatureSaveData): void {
  try {
    const metrics = computeCreatureStats(
      save.parts,
      save.diet,
      save.progression?.bonusStats,
      save.posture ?? 'aquatic'
    );
    const normalized: CreatureSaveData = {
      ...save,
      version: 3,
      posture: save.posture ?? 'aquatic',
      bodyPose: normalizeBodyPose(save.bodyPose),
      ammo: normalizeAmmoInventory(save.ammo, save.inventory?.stones ?? 8),
      vehicles: normalizeVehicleFleet(save.vehicles),
      inventory: {
        stones: save.ammo?.stones ?? save.inventory?.stones ?? 8,
        fruits: save.inventory?.fruits ?? 0,
        fish: save.inventory?.fish ?? 0,
        sticks: save.inventory?.sticks ?? 0,
        pearls: save.inventory?.pearls ?? 0,
      },
      diet: metrics.derived.diet,
      stats: metrics.core,
      era: getEraDefinition(save.eraIndex).legacyId,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCreatureFromStorage(): CreatureSaveData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const res = parseSporeAnalogDna(raw);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export function exportSaveAsJson(save: CreatureSaveData): string {
  const metrics = computeCreatureStats(
    save.parts,
    save.diet,
    save.progression?.bonusStats,
    save.posture ?? 'aquatic'
  );
  const payload: CreatureSaveData = {
    ...save,
    version: 3,
    posture: save.posture ?? 'aquatic',
    bodyPose: normalizeBodyPose(save.bodyPose),
    ammo: normalizeAmmoInventory(save.ammo, save.inventory?.stones ?? 8),
    vehicles: normalizeVehicleFleet(save.vehicles),
    diet: metrics.derived.diet,
    stats: metrics.core,
  };
  return JSON.stringify(payload, null, 2);
}

export function encodeDnaForUrl(save: CreatureSaveData): string {
  const compact = JSON.stringify({
    version: save.version,
    species: save.species,
    diet: save.diet,
    posture: save.posture,
    bodyPose: save.bodyPose,
    palette: save.palette,
    parts: save.parts,
    dnaPoints: save.dnaPoints,
    era: save.era,
    eraIndex: save.eraIndex,
  });
  return encodeBase64UrlUtf8(compact);
}
