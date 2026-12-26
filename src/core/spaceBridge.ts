import {
  CreatureAppearance,
  CreatureSaveData,
  SquadMemberRecord,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  normalizeAppearance,
  sanitizeExternalHttpUrl,
  saveCreatureToStorage,
} from './dnaContract';
import { EraIndex } from './erasCatalog';
import { SquadClass } from './factionsSystem';
import { DietType, EquippedPart, LEGACY_PART_ID_MAP, PARTS_BY_ID } from './partsCatalog';
import { CoreStats } from './stats';

export const STAGE3_URL = (
  ((import.meta as unknown as { env?: Record<string, string | undefined> })?.env?.VITE_STAGE3_URL) ||
  'https://spore-space.vercel.app'
).replace(/\/+$/, '');

export const ADVENTURE_SESSION_STORAGE_KEY = 'evo_shore_adventure_session_v1';

const MAX_MISSION_PAYLOAD_CHARS = 96000;

export type AdventureBiome = 'lush' | 'volcanic' | 'ice' | 'desert' | 'toxic' | 'crystal';

export type AdventureQuestType =
  | 'labyrinth'
  | 'super_boss'
  | 'puzzle_ruins'
  | 'base_assault'
  | 'safari_capture';

export interface Stage2SquadExportItem {
  id: string;
  name: string;
  role: SquadClass;
  level: number;
  maxHp: number;
  isCommander: boolean;
  customColor?: string;
  upgradeTier: number;
}

export interface Stage2ToSpacePayload {
  source: 'evo_shore_stage2';
  version: number;
  species: string;
  diet: DietType;
  appearance: CreatureAppearance;
  heroLevel: number;
  stats: CoreStats;
  dnaPoints: number;
  pearls: number;
  eraIndex: EraIndex;
  squad: Stage2SquadExportItem[];
  room: string | null;
  isHost: boolean;
  playerName: string | null;
  fromUrl: string;
  heroPartsSnapshot: EquippedPart[];
}

export interface SpaceAdventureHeroPayload {
  species: string;
  diet: DietType;
  appearance: CreatureAppearance;
  heroLevel: number;
  stats: CoreStats;
  heroPartsSnapshot: EquippedPart[];
}

export interface SpaceToAdventureMission {
  mode: 'adventure';
  missionInstanceId: string;
  returnUrl: string;
  planetId: string;
  planetName: string;
  seed: number;
  biome: AdventureBiome;
  gravity: number;
  skyColor: string;
  questType: AdventureQuestType;
  difficulty: number;
  hero: SpaceAdventureHeroPayload;
  squad: Stage2SquadExportItem[];
  room: string | null;
  isHost: boolean;
  playerName: string | null;
  /** Optional local-only flag set when launched via Dev Panel test button */
  isLocalDevTest?: boolean;
}

export type AdventureResultStatus = 'victory' | 'evacuated' | 'defeat';

export interface AdventureToSpaceResult {
  missionInstanceId: string;
  planetId: string;
  status: AdventureResultStatus;
  xpGained: number;
  dnaLoot: number;
  creditsLoot: number;
  relics: string[];
  capturedCreatures: string[];
  planetConquered: boolean;
  squadSurvivors: Stage2SquadExportItem[];
}

export interface ActiveCoopHandoffInfo {
  room?: string | null;
  isHost?: boolean;
  playerName?: string | null;
}

const VALID_BIOMES: AdventureBiome[] = ['lush', 'volcanic', 'ice', 'desert', 'toxic', 'crystal'];
const VALID_QUEST_TYPES: AdventureQuestType[] = [
  'labyrinth',
  'super_boss',
  'puzzle_ruins',
  'base_assault',
  'safari_capture',
];
const VALID_ROLES: SquadClass[] = ['infantry', 'archer', 'gatherer', 'guardian', 'flier'];

function clampNum(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanStr(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function cleanOptionalStr(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : null;
}

function normalizeDietValue(raw: unknown): DietType {
  if (raw === 'carnivore' || raw === 'herbivore' || raw === 'omnivore') return raw;
  if (typeof raw === 'string') {
    const v = raw.toLowerCase();
    if (v.includes('carn') || v.includes('хищ')) return 'carnivore';
    if (v.includes('herb') || v.includes('трав')) return 'herbivore';
  }
  return 'omnivore';
}

function normalizeSquadExport(members: SquadMemberRecord[]): Stage2SquadExportItem[] {
  return members
    .filter((m) => m.recruited)
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      level: Math.max(1, Math.round(m.level || 1)),
      maxHp: Math.max(40, Math.round(m.maxHp || 100)),
      isCommander: Boolean(m.isCommander),
      ...(m.customColor ? { customColor: m.customColor } : {}),
      upgradeTier: Math.max(0, Math.min(3, Math.round(m.upgradeTier ?? 0))),
    }));
}

function normalizeIncomingSquad(raw: unknown): Stage2SquadExportItem[] {
  if (!Array.isArray(raw)) return [];
  const out: Stage2SquadExportItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 16); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const roleRaw = typeof rec.role === 'string' ? rec.role : 'infantry';
    const role: SquadClass = VALID_ROLES.includes(roleRaw as SquadClass)
      ? (roleRaw as SquadClass)
      : roleRaw === 'fighter'
        ? 'infantry'
        : roleRaw === 'scout'
          ? 'archer'
          : 'infantry';
    const customColor =
      typeof rec.customColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rec.customColor.trim())
        ? rec.customColor.trim()
        : undefined;
    out.push({
      id: cleanStr(rec.id, `squad_${i + 1}`, 48),
      name: cleanStr(rec.name, rec.isCommander ? 'Полководец' : `Боец #${i + 1}`, 32),
      role,
      level: Math.round(clampNum(rec.level, 1, 1, 50)),
      maxHp: Math.round(clampNum(rec.maxHp, rec.isCommander ? 220 : 120, 40, 5000)),
      isCommander: Boolean(rec.isCommander),
      ...(customColor ? { customColor } : {}),
      upgradeTier: Math.round(clampNum(rec.upgradeTier, 0, 0, 3)),
    });
  }
  return out;
}

function normalizeIncomingParts(raw: unknown): EquippedPart[] {
  if (!Array.isArray(raw)) return [];
  const out: EquippedPart[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.partId === 'string' ? rec.partId : typeof rec.id === 'string' ? rec.id : '';
    const mappedId = LEGACY_PART_ID_MAP[rawId] ?? rawId;
    const def = PARTS_BY_ID[mappedId];
    if (!def) continue;
    const attachment =
      typeof rec.attachment === 'string' &&
      def.allowedAttachments.includes(rec.attachment as EquippedPart['attachment'])
        ? (rec.attachment as EquippedPart['attachment'])
        : def.defaultAttachment;
    const scale = clampNum(rec.scale, def.defaultScale, def.minScale, def.maxScale);
    const length = typeof rec.length === 'number' && Number.isFinite(rec.length) ? clampNum(rec.length, 1, 0.65, 1.65) : undefined;
    const width = typeof rec.width === 'number' && Number.isFinite(rec.width) ? clampNum(rec.width, 1, 0.65, 1.65) : undefined;
    const posY = typeof rec.posY === 'number' && Number.isFinite(rec.posY) ? clampNum(rec.posY, 0, -0.35, 0.35) : undefined;
    const posZ = typeof rec.posZ === 'number' && Number.isFinite(rec.posZ) ? clampNum(rec.posZ, 0, -0.35, 0.35) : undefined;
    out.push({
      slot: def.slot,
      partId: def.id,
      attachment,
      scale,
      ...(length !== undefined ? { length } : {}),
      ...(width !== undefined ? { width } : {}),
      ...(posY !== undefined ? { posY } : {}),
      ...(posZ !== undefined ? { posZ } : {}),
    });
  }
  return out;
}

function normalizeCoreStats(raw: unknown): CoreStats {
  const rec = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  return {
    physique: Math.round(clampNum(rec.physique, 12, 1, 150)),
    agility: Math.round(clampNum(rec.agility, 12, 1, 150)),
    stamina: Math.round(clampNum(rec.stamina, 12, 1, 150)),
    health: Math.round(clampNum(rec.health, 12, 1, 150)),
    intellect: Math.round(clampNum(rec.intellect, 12, 1, 150)),
    leadership: Math.round(clampNum(rec.leadership, 10, 1, 150)),
  };
}

function getSafeWindowOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

/**
 * Builds the exact Stage 2 -> Stage 3 ("Космос") JSON payload.
 */
export function buildStage2ToSpacePayload(
  save: CreatureSaveData,
  activeCoop?: ActiveCoopHandoffInfo,
  originOverride?: string
): Stage2ToSpacePayload {
  const appearance = normalizeAppearance(save.appearance, {
    primaryColor: save.palette.primary,
    secondaryColor: save.palette.secondary,
    patternColor: save.palette.patternColor ?? save.palette.secondary,
    pattern: save.appearance?.pattern ?? 'solid',
  });

  const roomCandidate = activeCoop?.room ?? save.stage1Session?.room ?? null;
  const room = cleanOptionalStr(roomCandidate, 24);
  const playerName = cleanOptionalStr(
    activeCoop?.playerName ?? save.stage1Session?.playerName ?? null,
    32
  );
  const fromUrl = originOverride || getSafeWindowOrigin();

  return {
    source: 'evo_shore_stage2',
    version: save.version,
    species: save.species,
    diet: save.diet,
    appearance,
    heroLevel: Math.max(1, Math.round(save.progression?.level ?? 1)),
    stats: { ...save.stats },
    dnaPoints: Math.max(0, Math.round(save.dnaPoints ?? 0)),
    pearls: Math.max(0, Math.round(save.inventory?.pearls ?? 0)),
    eraIndex: save.eraIndex,
    squad: normalizeSquadExport(save.squad?.members ?? []),
    room,
    isHost: Boolean(activeCoop?.isHost ?? save.stage1Session?.isHost),
    playerName,
    fromUrl,
    heroPartsSnapshot: (save.parts ?? []).map((p) => ({ ...p })),
  };
}

/**
 * Encodes Stage2ToSpacePayload via encodeBase64UrlUtf8 and builds the Stage 3 launch URL.
 */
export function buildStage3HandoffUrl(
  save: CreatureSaveData,
  activeCoop?: ActiveCoopHandoffInfo,
  originOverride?: string
): string {
  const fromUrl = originOverride || getSafeWindowOrigin();
  const payload = buildStage2ToSpacePayload(save, activeCoop, fromUrl);
  const encoded = encodeBase64UrlUtf8(JSON.stringify(payload));
  return `${STAGE3_URL}/?from=${encodeURIComponent(fromUrl)}#dna=${encoded}`;
}

/**
 * Persists the main campaign save first, then navigates to Stage 3 ("Космос").
 */
export function launchToStage3(save: CreatureSaveData, activeCoop?: ActiveCoopHandoffInfo): string {
  saveCreatureToStorage(save);
  const targetUrl = buildStage3HandoffUrl(save, activeCoop);
  if (typeof window !== 'undefined') {
    window.location.href = targetUrl;
  }
  return targetUrl;
}

/**
 * Encodes AdventureToSpaceResult via encodeBase64UrlUtf8 and builds the return URL to Stage 3.
 */
export function buildAdventureResultUrl(
  mission: Pick<SpaceToAdventureMission, 'returnUrl'>,
  result: AdventureToSpaceResult
): string {
  const baseUrl = (sanitizeExternalHttpUrl(mission.returnUrl) || STAGE3_URL).replace(/\/+$/, '');
  const encoded = encodeBase64UrlUtf8(JSON.stringify(result));
  return `${baseUrl}/#result=${encoded}`;
}

/**
 * Extracts raw `#mission=...` (or `?mission=...`) token from URL search/hash.
 */
export function extractMissionFromUrl(search: string, hash: string): string | null {
  try {
    const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
    if (cleanHash) {
      if (cleanHash.startsWith('mission=')) {
        const val = cleanHash.slice('mission='.length).split('&')[0]?.trim();
        if (val && val.length <= MAX_MISSION_PAYLOAD_CHARS) return decodeURIComponent(val);
      }
      if (cleanHash.includes('=')) {
        const hParams = new URLSearchParams(cleanHash);
        const hMission = hParams.get('mission');
        if (hMission && hMission.trim() && hMission.length <= MAX_MISSION_PAYLOAD_CHARS) {
          return hMission.trim();
        }
      }
    }
    if (search) {
      const qParams = new URLSearchParams(search);
      const qMission = qParams.get('mission');
      if (qMission && qMission.trim() && qMission.length <= MAX_MISSION_PAYLOAD_CHARS) {
        return qMission.trim();
      }
    }
  } catch {
    // Ignore malformed URL components
  }
  return null;
}

/**
 * Removes `mission` parameter from query and hash cleanly after persisting to sessionStorage.
 */
export function buildCleanUrlAfterMissionHandoff(
  pathname: string,
  search: string,
  hash: string
): string {
  const safePath = pathname && pathname.startsWith('/') ? pathname : '/';
  try {
    const qParams = new URLSearchParams(search);
    qParams.delete('mission');
    const cleanQuery = qParams.toString();

    let cleanHash = '';
    if (hash) {
      const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
      if (stripped.includes('=')) {
        const hParams = new URLSearchParams(stripped);
        hParams.delete('mission');
        const rem = hParams.toString();
        if (rem) cleanHash = `#${rem}`;
      } else if (stripped && !stripped.startsWith('mission=')) {
        cleanHash = `#${stripped}`;
      }
    }
    return `${safePath}${cleanQuery ? `?${cleanQuery}` : ''}${cleanHash}`;
  } catch {
    return safePath;
  }
}

/**
 * Decodes and validates a Stage 3 -> Stage 2 `#mission=` payload.
 */
export function parseSpaceMissionPayload(rawInput: string): SpaceToAdventureMission | null {
  if (!rawInput || !rawInput.trim() || rawInput.length > MAX_MISSION_PAYLOAD_CHARS) return null;
  let jsonStr = rawInput.trim();
  if (!jsonStr.startsWith('{')) {
    try {
      const candidate = jsonStr.includes('%') ? decodeURIComponent(jsonStr) : jsonStr;
      jsonStr = candidate.startsWith('{') ? candidate : decodeBase64UrlUtf8(candidate);
    } catch {
      try {
        jsonStr = decodeBase64UrlUtf8(jsonStr);
      } catch {
        return null;
      }
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.mode !== 'adventure') return null;

  const biomeRaw = typeof obj.biome === 'string' ? obj.biome.trim().toLowerCase() : 'lush';
  const biome: AdventureBiome = VALID_BIOMES.includes(biomeRaw as AdventureBiome)
    ? (biomeRaw as AdventureBiome)
    : 'lush';

  const questRaw = typeof obj.questType === 'string' ? obj.questType.trim().toLowerCase() : 'labyrinth';
  const questType: AdventureQuestType = VALID_QUEST_TYPES.includes(questRaw as AdventureQuestType)
    ? (questRaw as AdventureQuestType)
    : 'labyrinth';

  const heroObj = (
    obj.hero && typeof obj.hero === 'object' && !Array.isArray(obj.hero) ? obj.hero : {}
  ) as Record<string, unknown>;

  const skyRaw = typeof obj.skyColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(obj.skyColor.trim())
    ? obj.skyColor.trim()
    : '';

  const defaultSkyByBiome: Record<AdventureBiome, string> = {
    lush: '#67c8c5',
    volcanic: '#5a241c',
    ice: '#8ecae6',
    desert: '#d99a5b',
    toxic: '#4d6b3c',
    crystal: '#3b2d6b',
  };

  return {
    mode: 'adventure',
    missionInstanceId: cleanStr(obj.missionInstanceId, `mis_${Date.now()}`, 64),
    returnUrl: sanitizeExternalHttpUrl(obj.returnUrl) ?? STAGE3_URL,
    planetId: cleanStr(obj.planetId, 'planet_unknown', 64),
    planetName: cleanStr(obj.planetName, 'Неизведанная планета', 48),
    seed: Math.floor(clampNum(obj.seed, 1337, 1, 2147483640)),
    biome,
    gravity: Number(clampNum(obj.gravity, 1.0, 0.55, 1.35).toFixed(2)),
    skyColor: skyRaw || defaultSkyByBiome[biome],
    questType,
    difficulty: Math.round(clampNum(obj.difficulty, 1, 1, 10)),
    hero: {
      species: cleanStr(heroObj.species, 'Звёздный Следопыт', 32),
      diet: normalizeDietValue(heroObj.diet),
      appearance: normalizeAppearance(heroObj.appearance),
      heroLevel: Math.round(clampNum(heroObj.heroLevel, 5, 1, 50)),
      stats: normalizeCoreStats(heroObj.stats),
      heroPartsSnapshot: normalizeIncomingParts(heroObj.heroPartsSnapshot),
    },
    squad: normalizeIncomingSquad(obj.squad),
    room: cleanOptionalStr(obj.room, 24),
    isHost: Boolean(obj.isHost),
    playerName: cleanOptionalStr(obj.playerName, 32),
    isLocalDevTest: Boolean(obj.isLocalDevTest),
  };
}

/**
 * Stores the active adventure mission ticket strictly in sessionStorage (NEVER touches localStorage!).
 */
export function saveAdventureSession(mission: SpaceToAdventureMission): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(ADVENTURE_SESSION_STORAGE_KEY, JSON.stringify(mission));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAdventureSession(): SpaceToAdventureMission | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(ADVENTURE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return parseSpaceMissionPayload(raw);
  } catch {
    return null;
  }
}

export function clearAdventureSession(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(ADVENTURE_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
