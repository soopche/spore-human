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
import { CoreStats, awardPlayerXp, normalizeProgression } from './stats';

export const STAGE3_URL = (
  ((import.meta as unknown as { env?: Record<string, string | undefined> })?.env?.VITE_STAGE3_URL) ||
  'https://spore-space.vercel.app'
).replace(/\/+$/, '');

export const ADVENTURE_SESSION_STORAGE_KEY = 'evo_shore_adventure_session_v1';
export const APPLIED_HOME_VISIT_ID_STORAGE_KEY = 'evo_shore_applied_home_visit_id';
export const BOARDED_SQUAD_IDS_STORAGE_KEY = 'evo_shore_boarded_squad_ids_v1';
export const SHIP_CREW_CAPACITY_STORAGE_KEY = 'evo_shore_ship_crew_capacity_v1';

export const MIN_SHIP_CREW_CAPACITY = 3;
export const MAX_SHIP_CREW_CAPACITY = 6;
export const DEFAULT_SHIP_CREW_CAPACITY = 3;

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
  absoluteDna: number;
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

export type SpaceMissionMode = 'adventure' | 'home_visit';

export interface SpaceToAdventureMission {
  mode: SpaceMissionMode;
  missionInstanceId: string;
  returnUrl: string;
  planetId: string;
  planetName: string;
  /** Optional explicit handcrafted planet template ID from src/adventures/planetRegistry.ts */
  planetTemplateId?: string;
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
  /** Optional DNA brought back from space (legacy field; NEVER added with += on home_visit) */
  dnaPoints?: number;
  /** Optional authoritative absolute DNA value synced from Stage 3 on home_visit */
  absoluteDna?: number;
  /** Optional remaining Stage 2 DNA reserve synced from Stage 3 (after space DNA exchanges) */
  stage2DnaReserve?: number;
  xp?: number;
  /** Optional ship crew boarding capacity upgraded in Stage 3 (clamped 3..6, default 3) */
  shipCrewCapacity?: number;
  /** Session-only guard so refreshing during home_visit does not double-grant DNA/XP */
  homeSyncApplied?: boolean;
  /** Optional local-only flag set when launched via Dev Panel test button */
  isLocalDevTest?: boolean;
}

export type AdventureResultStatus = 'victory' | 'evacuated' | 'defeat' | 'home_resupply';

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
  /** Updated hero snapshot returned on home_resupply so Stage 3 refreshes creature & crew without resetting galaxy */
  hero?: SpaceAdventureHeroPayload;
  absoluteDna?: number;
  dnaPoints?: number;
  resupplyId?: string;
  pearls?: number;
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

function normalizeSquadExport(
  members: SquadMemberRecord[],
  selectedSquadIds?: readonly string[]
): Stage2SquadExportItem[] {
  const allowed = Array.isArray(selectedSquadIds) ? new Set(selectedSquadIds) : null;
  return members
    .filter((m) => m.recruited && (!allowed || allowed.has(m.id)))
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

/**
 * Packs heroPartsSnapshot compactly (strictly slot, partId, attachment, scale)
 * so Stage 2 -> Stage 3 URL hashes stay short and never exceed browser URL limits.
 */
export function compactHeroPartsSnapshot(parts: readonly EquippedPart[] | undefined): EquippedPart[] {
  if (!Array.isArray(parts)) return [];
  return parts.map((p) => ({
    slot: p.slot,
    partId: p.partId,
    attachment: p.attachment,
    scale: Number((typeof p.scale === 'number' && Number.isFinite(p.scale) ? p.scale : 1).toFixed(2)),
  }));
}

function normalizeSpaceBaseUrl(rawUrl: unknown): string {
  const sanitized = sanitizeExternalHttpUrl(rawUrl);
  if (!sanitized) return STAGE3_URL;
  try {
    const parsed = new URL(sanitized);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return STAGE3_URL;
  }
}

function sanitizeSpaceNavigationUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return STAGE3_URL;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_MISSION_PAYLOAD_CHARS) return STAGE3_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return STAGE3_URL;
    }
    return parsed.toString();
  } catch {
    return STAGE3_URL;
  }
}

export function clampShipCrewCapacity(raw: unknown): number {
  return Math.round(
    clampNum(raw, DEFAULT_SHIP_CREW_CAPACITY, MIN_SHIP_CREW_CAPACITY, MAX_SHIP_CREW_CAPACITY)
  );
}

/**
 * Persists the exact IDs of warriors who boarded the spaceship so returning from space
 * only removes fallen boarded warriors and NEVER deletes warriors who stayed on the home planet.
 */
export function saveBoardedSquadIds(ids: readonly string[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const unique = Array.from(
        new Set(ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
      );
      window.localStorage.setItem(BOARDED_SQUAD_IDS_STORAGE_KEY, JSON.stringify(unique));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBoardedSquadIds(): string[] | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(BOARDED_SQUAD_IDS_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return null;
  }
}

export function clearBoardedSquadIds(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(BOARDED_SQUAD_IDS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveShipCrewCapacity(capacity: number): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        SHIP_CREW_CAPACITY_STORAGE_KEY,
        String(clampShipCrewCapacity(capacity))
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadShipCrewCapacity(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_SHIP_CREW_CAPACITY;
    const raw = window.localStorage.getItem(SHIP_CREW_CAPACITY_STORAGE_KEY);
    if (raw === null) return DEFAULT_SHIP_CREW_CAPACITY;
    return clampShipCrewCapacity(Number(raw));
  } catch {
    return DEFAULT_SHIP_CREW_CAPACITY;
  }
}

/**
 * Computes the default checked warrior IDs for the ship boarding modal:
 * - Prefers survivors from the last space flight (if any are still recruited), clamped to capacity.
 * - Otherwise selects up to `capacity` recruited warriors (prioritizing Commander first).
 */
export function computeDefaultBoardedSquadSelection(
  members: readonly SquadMemberRecord[],
  capacity: number,
  preferredIds?: readonly string[] | null
): string[] {
  const cap = clampShipCrewCapacity(capacity);
  const recruited = members.filter((m) => m.recruited);
  if (recruited.length === 0) return [];
  const recruitedSet = new Set(recruited.map((m) => m.id));

  if (Array.isArray(preferredIds) && preferredIds.length > 0) {
    const matched: string[] = [];
    const seen = new Set<string>();
    for (const id of preferredIds) {
      if (recruitedSet.has(id) && !seen.has(id)) {
        seen.add(id);
        matched.push(id);
        if (matched.length >= cap) break;
      }
    }
    if (matched.length > 0) return matched;
  }

  const ordered = [...recruited].sort((a, b) => {
    if (Boolean(a.isCommander) !== Boolean(b.isCommander)) {
      return a.isCommander ? -1 : 1;
    }
    return (b.level || 1) - (a.level || 1);
  });
  return ordered.slice(0, cap).map((m) => m.id);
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
  originOverride?: string,
  selectedSquadIds?: readonly string[]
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

  const liveDna = Math.max(0, Math.round(save.dnaPoints ?? 0));

  return {
    source: 'evo_shore_stage2',
    version: save.version,
    species: save.species,
    diet: save.diet,
    appearance,
    heroLevel: Math.max(1, Math.round(save.progression?.level ?? 1)),
    stats: { ...save.stats },
    absoluteDna: liveDna,
    dnaPoints: liveDna,
    pearls: Math.max(0, Math.round(save.inventory?.pearls ?? 0)),
    eraIndex: save.eraIndex,
    squad: normalizeSquadExport(save.squad?.members ?? [], selectedSquadIds),
    room,
    isHost: Boolean(activeCoop?.isHost ?? save.stage1Session?.isHost),
    playerName,
    fromUrl,
    heroPartsSnapshot: compactHeroPartsSnapshot(save.parts),
  };
}

/**
 * Encodes Stage2ToSpacePayload via encodeBase64UrlUtf8 and builds `${STAGE3_URL}/#dna=${encoded}`.
 */
export function buildStage3HandoffUrl(
  save: CreatureSaveData,
  activeCoop?: ActiveCoopHandoffInfo,
  originOverride?: string,
  selectedSquadIds?: readonly string[]
): string {
  const fromUrl = originOverride || getSafeWindowOrigin();
  const payload = buildStage2ToSpacePayload(save, activeCoop, fromUrl, selectedSquadIds);
  const encoded = encodeBase64UrlUtf8(JSON.stringify(payload));
  return `${STAGE3_URL}/#dna=${encoded}`;
}

export interface LaunchToSpaceOptions {
  mode: 'launch' | 'home_resupply';
  save: CreatureSaveData;
  liveDna?: number;
  selectedSquadIds?: readonly string[];
  activeCoop?: ActiveCoopHandoffInfo;
  homeVisitMission?: Pick<SpaceToAdventureMission, 'missionInstanceId' | 'planetId' | 'returnUrl'> | null;
  onBeforeNavigate?: (freshSave: CreatureSaveData) => void;
}

/**
 * Single unified Stage 2 -> Stage 3 transition function used by EVERY exit-to-space button.
 * Persists live HUD DNA into localStorage, saves boarded squad IDs, builds a guaranteed
 * `#dna=` or `#result=` URL (never bare STAGE3_URL), logs diagnostics, and navigates.
 */
export function launchToSpace(opts: LaunchToSpaceOptions): string {
  const liveDna = Math.max(
    0,
    Math.round(
      typeof opts.liveDna === 'number' && Number.isFinite(opts.liveDna)
        ? opts.liveDna
        : opts.save.dnaPoints ?? 0
    )
  );
  const freshSave: CreatureSaveData = {
    ...opts.save,
    dnaPoints: liveDna,
    progression: normalizeProgression(opts.save.progression),
  };
  saveCreatureToStorage(freshSave);
  opts.onBeforeNavigate?.(freshSave);

  const exportedSquad = normalizeSquadExport(freshSave.squad?.members ?? [], opts.selectedSquadIds);
  saveBoardedSquadIds(exportedSquad.map((m) => m.id));

  let targetUrl: string;
  if (opts.mode === 'home_resupply' && opts.homeVisitMission) {
    const result = buildHomeResupplyResult(
      freshSave,
      opts.homeVisitMission,
      opts.selectedSquadIds,
      liveDna
    );
    targetUrl = buildAdventureResultUrl(opts.homeVisitMission, result);
    clearAdventureSession();
  } else {
    targetUrl = buildStage3HandoffUrl(freshSave, opts.activeCoop, undefined, opts.selectedSquadIds);
  }

  const hashIdx = targetUrl.indexOf('#');
  console.log('[Stage2 -> Stage3]', {
    mode: opts.mode,
    liveDna,
    urlLen: targetUrl.length,
    hashPrefix: hashIdx >= 0 ? targetUrl.slice(hashIdx, hashIdx + 24) : '',
  });
  console.log('[DNA-SYNC Stage2]', {
    event: opts.mode === 'home_resupply' ? 'home_resupply_launch' : 'launch_to_space',
    mode: opts.mode,
    liveDna,
    absoluteDna: liveDna,
    dnaPoints: liveDna,
    squadCount: exportedSquad.length,
    urlLen: targetUrl.length,
  });

  if (typeof window !== 'undefined') {
    try {
      window.location.href = targetUrl;
    } catch {
      // Ignore sandboxed navigation errors
    }
  }
  return targetUrl;
}

/**
 * Legacy alias delegating to the unified launchToSpace(...) transition.
 */
export function launchToStage3(
  save: CreatureSaveData,
  activeCoop?: ActiveCoopHandoffInfo,
  liveDnaPoints?: number,
  selectedSquadIds?: readonly string[]
): string {
  return launchToSpace({
    mode: 'launch',
    save,
    liveDna: liveDnaPoints,
    selectedSquadIds,
    activeCoop,
  });
}

/**
 * Encodes AdventureToSpaceResult via encodeBase64UrlUtf8 and builds `${returnUrl}/#result=${encoded}`
 * with zero extra query parameters before or inside the hash.
 */
export function buildAdventureResultUrl(
  mission: Pick<SpaceToAdventureMission, 'returnUrl'>,
  result: AdventureToSpaceResult
): string {
  const baseUrl = normalizeSpaceBaseUrl(mission.returnUrl);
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
  const mode: SpaceMissionMode | null =
    obj.mode === 'adventure' ? 'adventure' : obj.mode === 'home_visit' ? 'home_visit' : null;
  if (!mode) return null;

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

  const skyRaw =
    typeof obj.skyColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(obj.skyColor.trim())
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

  const planetTemplateId = cleanOptionalStr(obj.planetTemplateId, 64) ?? undefined;
  const parseNonNegativeInt = (rawVal: unknown): number | undefined => {
    if (rawVal === undefined || rawVal === null || rawVal === '') return undefined;
    const n = typeof rawVal === 'number' ? rawVal : typeof rawVal === 'string' ? Number(rawVal) : NaN;
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(Math.min(10000000, n));
  };
  const rawDna =
    obj.dnaPoints !== undefined ? obj.dnaPoints : obj.dnaLoot !== undefined ? obj.dnaLoot : undefined;
  const dnaPoints = parseNonNegativeInt(rawDna);
  const absoluteDna = parseNonNegativeInt(obj.absoluteDna);
  const stage2DnaReserve = parseNonNegativeInt(obj.stage2DnaReserve);
  const rawXp = obj.xp !== undefined ? obj.xp : obj.xpGained !== undefined ? obj.xpGained : undefined;
  const xp = rawXp !== undefined ? Math.round(clampNum(rawXp, 0, 0, 1000000)) : undefined;

  const rawShipCap = obj.shipCrewCapacity !== undefined ? obj.shipCrewCapacity : undefined;
  const shipCrewCapacity =
    rawShipCap !== undefined ? clampShipCrewCapacity(rawShipCap) : undefined;

  return {
    mode,
    missionInstanceId: cleanStr(obj.missionInstanceId, `mis_${Date.now()}`, 64),
    returnUrl: sanitizeExternalHttpUrl(obj.returnUrl) ?? STAGE3_URL,
    planetId: cleanStr(obj.planetId, mode === 'home_visit' ? 'home_planet' : 'planet_unknown', 64),
    planetName: cleanStr(obj.planetName, mode === 'home_visit' ? 'Родная планета' : 'Неизведанная планета', 48),
    ...(planetTemplateId ? { planetTemplateId } : {}),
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
    ...(dnaPoints !== undefined ? { dnaPoints } : {}),
    ...(absoluteDna !== undefined ? { absoluteDna } : {}),
    ...(stage2DnaReserve !== undefined ? { stage2DnaReserve } : {}),
    ...(xp !== undefined ? { xp } : {}),
    ...(shipCrewCapacity !== undefined ? { shipCrewCapacity } : {}),
    ...(obj.homeSyncApplied ? { homeSyncApplied: true } : {}),
    isLocalDevTest: Boolean(obj.isLocalDevTest),
  };
}

export interface HomeVisitSyncResult {
  save: CreatureSaveData;
  summary: {
    survivingCount: number;
    fallenCount: number;
    addedDna: number;
    addedXp: number;
    leveledUp: boolean;
  };
}

/**
 * Carefully syncs orbital casualties and space loot into the existing Home Island save
 * when `mode === 'home_visit'` arrives from Stage 3 — preserving city, eras, buildings, and resources!
 * When `boardedIds` is provided, casualties are checked ONLY among warriors who actually boarded
 * the ship; warriors who stayed behind on the home planet are kept completely untouched.
 */
export function syncHomeSaveFromSpaceVisit(
  homeSave: CreatureSaveData,
  mission: SpaceToAdventureMission,
  boardedIds?: readonly string[] | null
): HomeVisitSyncResult {
  const hasBoardedList = Array.isArray(boardedIds);
  const boardedSet = hasBoardedList ? new Set(boardedIds) : null;
  const incomingById = new Map(mission.squad.map((m) => [m.id, m]));
  const handledIncomingIds = new Set<string>();

  let fallenCount = 0;
  const updatedMembers: SquadMemberRecord[] = [];

  for (const prev of homeSave.squad.members) {
    const returned = incomingById.get(prev.id);
    if (returned) {
      handledIncomingIds.add(prev.id);
      updatedMembers.push({
        id: returned.id,
        name: returned.name,
        role: returned.role,
        recruited: true,
        level: Math.max(prev.level ?? 1, returned.level),
        xp: prev.xp ?? 0,
        nextXp: prev.nextXp ?? 80 + Math.max(1, returned.level) * 35,
        hp: Math.max(40, Math.round(returned.maxHp)),
        maxHp: Math.max(40, Math.round(returned.maxHp)),
        isCommander: Boolean(returned.isCommander),
        customColor: returned.customColor ?? prev.customColor,
        upgradeTier: Math.max(prev.upgradeTier ?? 0, returned.upgradeTier ?? 0),
        originFactionId: prev.originFactionId,
        vassalFactionId: prev.vassalFactionId,
        reviveTimer: 0,
      });
      continue;
    }

    if (!prev.recruited) {
      updatedMembers.push({ ...prev });
      continue;
    }

    // Recruited home warrior not present in orbital squad:
    // If we know who boarded the ship and this warrior stayed home, KEEP them intact!
    const wasBoarded = boardedSet ? boardedSet.has(prev.id) : true;
    if (!wasBoarded) {
      updatedMembers.push({ ...prev });
    } else {
      fallenCount += 1;
    }
  }

  // Append any new warrior returned from space that was not previously in homeSave.squad.members
  for (const item of mission.squad) {
    if (handledIncomingIds.has(item.id)) continue;
    updatedMembers.push({
      id: item.id,
      name: item.name,
      role: item.role,
      recruited: true,
      level: Math.max(1, item.level),
      xp: 0,
      nextXp: 80 + Math.max(1, item.level) * 35,
      hp: Math.max(40, Math.round(item.maxHp)),
      maxHp: Math.max(40, Math.round(item.maxHp)),
      isCommander: Boolean(item.isCommander),
      customColor: item.customColor,
      upgradeTier: Math.max(0, Math.min(3, Math.round(item.upgradeTier ?? 0))),
      reviveTimer: 0,
    });
  }

  // STRICT ASSIGNMENT (=) ONLY — NEVER add (+=) DNA from space tickets!
  const incomingDna = mission.absoluteDna ?? mission.stage2DnaReserve;
  const hasIncomingDna =
    typeof incomingDna === 'number' && Number.isFinite(incomingDna) && incomingDna >= 0;
  const nextDnaPoints = hasIncomingDna
    ? Math.round(incomingDna)
    : Math.max(0, Math.round(homeSave.dnaPoints ?? 0));

  // Preserve native homeSave.progression (level, xp, nextXp, unspentStatPoints, bonusStats)
  // and guard against any corrupted/reset nextXp below getNextXpForLevel(level).
  const safeHomeProgression = normalizeProgression(homeSave.progression);
  const addedXp = Math.max(0, Math.round(mission.xp ?? 0));
  const xpOut =
    addedXp > 0
      ? awardPlayerXp(safeHomeProgression, addedXp)
      : { updated: safeHomeProgression, leveledUp: false };

  const nextSave: CreatureSaveData = {
    ...homeSave,
    dnaPoints: nextDnaPoints,
    progression: xpOut.updated,
    squad: {
      ...homeSave.squad,
      members: updatedMembers,
    },
  };

  return {
    save: nextSave,
    summary: {
      survivingCount: mission.squad.length,
      fallenCount,
      addedDna: 0,
      addedXp,
      leveledUp: xpOut.leveledUp,
    },
  };
}

/**
 * Builds the `#result=` receipt when returning to Stage 3 orbit after resupplying on the Home Planet.
 * Sends `status: 'home_resupply'`, refreshed hero snapshot, exact absoluteDna/dnaPoints, dnaLoot: 0,
 * fresh resupplyId, and updated squad so Stage 3 preserves galaxy progress without ever doubling DNA!
 */
export function buildHomeResupplyResult(
  save: CreatureSaveData,
  mission: Pick<SpaceToAdventureMission, 'missionInstanceId' | 'planetId'>,
  selectedSquadIds?: readonly string[],
  liveDnaPoints?: number
): AdventureToSpaceResult {
  const appearance = normalizeAppearance(save.appearance, {
    primaryColor: save.palette.primary,
    secondaryColor: save.palette.secondary,
    patternColor: save.palette.patternColor ?? save.palette.secondary,
    pattern: save.appearance?.pattern ?? 'solid',
  });
  const liveDna = Math.max(
    0,
    Math.round(
      typeof liveDnaPoints === 'number' && Number.isFinite(liveDnaPoints)
        ? liveDnaPoints
        : save.dnaPoints ?? 0
    )
  );

  const resupplyId = `res_${Date.now()}`;

  return {
    missionInstanceId: resupplyId,
    resupplyId,
    planetId: mission.planetId || 'home',
    status: 'home_resupply',
    xpGained: 0,
    dnaLoot: 0,
    creditsLoot: 0,
    relics: [],
    capturedCreatures: [],
    planetConquered: false,
    squadSurvivors: normalizeSquadExport(save.squad?.members ?? [], selectedSquadIds),
    hero: {
      species: save.species,
      diet: save.diet,
      appearance,
      heroLevel: Math.max(1, Math.round(save.progression?.level ?? 1)),
      stats: { ...save.stats },
      heroPartsSnapshot: compactHeroPartsSnapshot(save.parts),
    },
    absoluteDna: liveDna,
    dnaPoints: liveDna,
    pearls: Math.max(0, Math.round(save.inventory?.pearls ?? 0)),
  };
}

/**
 * Tracks the last applied home_visit missionInstanceId in sessionStorage so F5 / duplicate hash events
 * never re-apply DNA or squad sync twice for the same visit.
 */
export function hasAppliedHomeVisitId(missionInstanceId: string): boolean {
  if (!missionInstanceId) return false;
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(APPLIED_HOME_VISIT_ID_STORAGE_KEY) === missionInstanceId;
  } catch {
    return false;
  }
}

export function markAppliedHomeVisitId(missionInstanceId: string): void {
  if (!missionInstanceId) return;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(APPLIED_HOME_VISIT_ID_STORAGE_KEY, missionInstanceId);
    }
  } catch {
    // Ignore storage errors
  }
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

/**
 * Safely navigates the browser back to Stage 3 Space URL without truncating or stripping
 * `#dna=` / `#result=` hashes (unlike MAX_STAGE1_URL_CHARS=2048).
 */
export function navigateToSpaceUrl(url: string): void {
  const safe = sanitizeSpaceNavigationUrl(url);
  const hashIdx = safe.indexOf('#');
  console.log('[Stage2 -> Stage3]', {
    mode: 'adventure_result',
    urlLen: safe.length,
    hashPrefix: hashIdx >= 0 ? safe.slice(hashIdx, hashIdx + 24) : '',
  });
  if (typeof window === 'undefined') return;
  try {
    window.location.href = safe;
  } catch {
    // Ignore sandboxed navigation errors
  }
}
