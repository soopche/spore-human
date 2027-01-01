import {
  CampResources,
  EraIndex,
  EraResearchState,
  EraSubStage,
  getEraDefinition,
  legacyEraToIndex,
} from './erasCatalog';
import {
  FactionCampState,
  FactionId,
  SquadClass,
  SquadCombatStance,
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
  INTERNAL_ORGANS_BY_ID,
  InternalOrganId,
  LEGACY_PART_ID_MAP,
  MAX_EQUIPPED_INTERNAL_ORGANS,
  OrganPlacement,
  PARTS_BY_ID,
  PartSlot,
  getDefaultUnlockedOrganIds,
  getDefaultUnlockedPartIds,
  normalizeBodyPose,
  normalizeOrganPlacements,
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
  normalizeProgression,
} from './stats';

export type SquadCommand = 'follow' | 'attack' | 'gather' | 'hold' | 'heal';

export type AppearancePattern = 'solid' | 'spots' | 'stripes' | 'gradient' | 'biolum';
export type SkinPattern = AppearancePattern | 'scales' | 'camo' | 'tribal';
export type EyeIrisStyle = 'round' | 'slit' | 'glow' | 'ringed';

export interface CreatureAppearance {
  primaryColor: string;
  secondaryColor: string;
  patternColor: string;
  pattern: AppearancePattern;
}

export interface CreaturePalette {
  primary: string;
  secondary: string;
  patternColor?: string;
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
  /** If set, this warrior is a borrowed levy from a vassal/allied kingdom (max 1 per kingdom; returns home when treaty ends). */
  vassalFactionId?: FactionId;
  isCommander?: boolean;
  customColor?: string;
  upgradeTier?: number; // 0..3
  reviveTimer?: number; // >0 while Commander is reviving (0..60s)
  carryingKind?: 'wood' | 'stone' | 'ore' | 'fruit' | 'pearl' | null;
  carryingCount?: number;
}

export interface SquadState {
  command: SquadCommand;
  formation: SquadFormation;
  combatStance?: SquadCombatStance;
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
  appearance: CreatureAppearance;
  parts: EquippedPart[];
  internalOrgans: InternalOrganId[];
  unlockedOrgans: InternalOrganId[];
  /** Editor-only visual positions of internal organs inside the body (ignored in live gameplay for max FPS). */
  organPlacements?: Partial<Record<InternalOrganId, OrganPlacement>>;
  stats: CoreStats;
  needs: NeedsState;
  era: EraId;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  eraResearch?: EraResearchState | null;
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
  cityGuardLevel?: number;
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
  { slot: 'hands', partId: 'hands_amphibian_palms', attachment: 'front', scale: 1.0 },
  { slot: 'legs', partId: 'legs_webbed_hopper', attachment: 'rear', scale: 1.05 },
  { slot: 'tail', partId: 'tail_fish_fan', attachment: 'rear', scale: 1.05 },
];

export const SCRATCH_BASE_PARTS: EquippedPart[] = [
  { slot: 'body', partId: 'body_slim_2', attachment: 'mid', scale: 0.95 },
  { slot: 'eyes', partId: 'eyes_primitive', attachment: 'front', scale: 0.95 },
  { slot: 'mouth', partId: 'mouth_amphibian_fish', attachment: 'front', scale: 0.95 },
  { slot: 'arms', partId: 'arms_broad_fins', attachment: 'mid', scale: 0.9 },
  { slot: 'hands', partId: 'hands_webbed_flippers', attachment: 'front', scale: 0.95 },
  { slot: 'legs', partId: 'legs_webbed_hopper', attachment: 'rear', scale: 0.9 },
  { slot: 'tail', partId: 'tail_fish_fan', attachment: 'rear', scale: 0.95 },
];

export function createDefaultSquad(_maxHp: number): SquadState {
  // Era 0 SubStage 0 starts solo: City Guard unlocks at Era 0★, Commander at Era 1.
  return {
    command: 'follow',
    formation: 'wedge',
    combatStance: 'melee',
    members: [],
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

  const appearance: CreatureAppearance =
    preset === 'amphibian'
      ? {
          primaryColor: '#e25628',
          secondaryColor: '#c8421f',
          patternColor: '#1ca3a0',
          pattern: 'spots',
        }
      : {
          primaryColor: '#4da87a',
          secondaryColor: '#347d58',
          patternColor: '#e5b84b',
          pattern: 'stripes',
        };

  const palette: CreaturePalette =
    preset === 'amphibian'
      ? {
          primary: appearance.primaryColor,
          secondary: appearance.secondaryColor,
          patternColor: appearance.patternColor,
          belly: '#f0b882',
          limbs: '#c8421f',
          eyeIris: '#6e3a1c',
          pattern: appearance.pattern,
          eyeStyle: 'round',
        }
      : {
          primary: appearance.primaryColor,
          secondary: appearance.secondaryColor,
          patternColor: appearance.patternColor,
          belly: '#d9efc8',
          limbs: '#347d58',
          eyeIris: '#5a3a1e',
          pattern: appearance.pattern,
          eyeStyle: 'round',
        };

  const progression = createDefaultProgression();
  const posture: BodyPosture = 'aquatic';
  const internalOrgans: InternalOrganId[] = [];
  const metrics = computeCreatureStats(parts, 'omnivore', progression.bonusStats, posture, internalOrgans);

  return {
    version: 3,
    source: preset === 'amphibian' ? 'amphibian_preset' : 'scratch',
    species: preset === 'amphibian' ? 'Коралловый Прыгун' : 'Береговик',
    diet: metrics.derived.diet,
    posture,
    bodyPose: { ...DEFAULT_BODY_POSE },
    palette,
    appearance,
    parts,
    internalOrgans,
    unlockedOrgans: getDefaultUnlockedOrganIds(),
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

export const APPEARANCE_PATTERNS: AppearancePattern[] = [
  'solid',
  'spots',
  'stripes',
  'gradient',
  'biolum',
];

export function normalizeAppearancePattern(raw: unknown, fallback: AppearancePattern = 'solid'): AppearancePattern {
  if (typeof raw !== 'string') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'solid' || v === 'none' || v === 'plain') return 'solid';
  if (v === 'spots' || v === 'spotted' || v === 'dots') return 'spots';
  if (v === 'stripes' || v === 'striped' || v === 'tiger') return 'stripes';
  if (v === 'gradient' || v === 'fade' || v === 'ombre') return 'gradient';
  if (v === 'biolum' || v === 'bioluminescence' || v === 'glow' || v === 'neon') return 'biolum';
  return fallback;
}

export function normalizeAppearance(
  raw: unknown,
  fallback?: Partial<CreatureAppearance> | Partial<CreaturePalette>
): CreatureAppearance {
  const rec = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const fb = (fallback && typeof fallback === 'object' ? fallback : {}) as Record<string, unknown>;
  const primaryColor = isHexColor(rec.primaryColor)
    ? rec.primaryColor.trim()
    : isHexColor(fb.primaryColor)
      ? fb.primaryColor.trim()
      : isHexColor(fb.primary)
        ? fb.primary.trim()
        : '#e25628';
  const secondaryColor = isHexColor(rec.secondaryColor)
    ? rec.secondaryColor.trim()
    : isHexColor(fb.secondaryColor)
      ? fb.secondaryColor.trim()
      : isHexColor(fb.secondary)
        ? fb.secondary.trim()
        : deriveComplementaryTint(primaryColor, 0.78);
  const patternColor = isHexColor(rec.patternColor)
    ? rec.patternColor.trim()
    : isHexColor(fb.patternColor)
      ? fb.patternColor.trim()
      : secondaryColor;
  const fallbackPattern = normalizeAppearancePattern(fb.pattern, 'solid');
  const pattern = normalizeAppearancePattern(rec.pattern, fallbackPattern);
  return {
    primaryColor,
    secondaryColor,
    patternColor,
    pattern,
  };
}

export function syncPaletteWithAppearance(
  palette: Partial<CreaturePalette>,
  appearance: CreatureAppearance
): CreaturePalette {
  const belly = isHexColor(palette.belly)
    ? palette.belly.trim()
    : deriveComplementaryTint(appearance.primaryColor, 1.52);
  const eyeIris = isHexColor(palette.eyeIris) ? palette.eyeIris.trim() : '#6e3a1c';
  const validEyes: EyeIrisStyle[] = ['round', 'slit', 'glow', 'ringed'];
  const eyeStyle = validEyes.includes(palette.eyeStyle as EyeIrisStyle)
    ? (palette.eyeStyle as EyeIrisStyle)
    : 'round';

  return {
    primary: appearance.primaryColor,
    secondary: appearance.secondaryColor,
    patternColor: appearance.patternColor,
    belly,
    limbs: appearance.secondaryColor,
    eyeIris,
    pattern: appearance.pattern,
    eyeStyle,
  };
}

export function randomizeAppearance(rng: () => number = Math.random): CreatureAppearance {
  const palettes: Array<[string, string, string]> = [
    ['#e25628', '#c8421f', '#14b8a6'],
    ['#2563eb', '#1d4ed8', '#38bdf8'],
    ['#16a34a', '#15803d', '#facc15'],
    ['#9333ea', '#6b21a8', '#f472b6'],
    ['#0d9488', '#115e59', '#fde047'],
    ['#dc2626', '#991b1b', '#fb923c'],
    ['#0284c7', '#0369a1', '#2dd4bf'],
    ['#d97706', '#92400e', '#fef08a'],
    ['#4f46e5', '#312e81', '#22d3ee'],
    ['#db2777', '#831843', '#fde047'],
    ['#65a30d', '#3f6212', '#fb7185'],
    ['#0891b2', '#164e63', '#a3e635'],
  ];
  const pick = palettes[Math.floor(rng() * palettes.length) % palettes.length];
  const pattern = APPEARANCE_PATTERNS[Math.floor(rng() * APPEARANCE_PATTERNS.length) % APPEARANCE_PATTERNS.length];
  return {
    primaryColor: pick[0],
    secondaryColor: pick[1],
    patternColor: pick[2],
    pattern,
  };
}

function matchStage1OrganToken(token: string): InternalOrganId | null {
  const v = token.toLowerCase();
  if (v === 'organ_regen_gland' || v.includes('regen') || v.includes('реген') || v.includes('heal')) {
    return 'organ_regen_gland';
  }
  if (v === 'organ_chloroplast' || v.includes('chloro') || v.includes('хлоро') || v.includes('photo') || v.includes('фотосинт')) {
    return 'organ_chloroplast';
  }
  if (v === 'organ_bio_heart' || v.includes('heart') || v.includes('сердц')) {
    return 'organ_bio_heart';
  }
  if (
    v === 'organ_air_sac' ||
    v.includes('air_sac') ||
    v.includes('airsac') ||
    v.includes('bladder') ||
    v.includes('воздуш') ||
    v.includes('мешок')
  ) {
    return 'organ_air_sac';
  }
  if (v in INTERNAL_ORGANS_BY_ID) {
    return v as InternalOrganId;
  }
  return null;
}

function extractInternalOrgansFromPayload(
  obj: Record<string, unknown>,
  nestedTraits: Record<string, unknown>
): InternalOrganId[] {
  const found = new Set<InternalOrganId>();
  const addToken = (val: unknown) => {
    if (typeof val === 'string') {
      const m = matchStage1OrganToken(val);
      if (m) found.add(m);
    }
  };

  const inspectList = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (typeof item === 'string') {
        addToken(item);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        addToken(rec.id);
        addToken(rec.organId);
        addToken(rec.type);
        addToken(rec.key);
        addToken(rec.name);
        addToken(rec.label);
      }
    }
  };

  inspectList(obj.internalOrgans);
  inspectList(obj.organs);
  inspectList(obj.parts);
  inspectList(obj.cells);
  inspectList(obj.organelles);

  const inspectMap = (mapObj: unknown) => {
    if (!mapObj || typeof mapObj !== 'object' || Array.isArray(mapObj)) return;
    for (const [k, v] of Object.entries(mapObj as Record<string, unknown>)) {
      if (v === true || (typeof v === 'number' && v > 0)) {
        addToken(k);
      }
    }
  };

  const partsObj =
    obj.parts && typeof obj.parts === 'object' && !Array.isArray(obj.parts)
      ? (obj.parts as Record<string, unknown>)
      : null;
  if (partsObj) {
    inspectList(partsObj.organs);
    inspectMap(partsObj.counts);
  }

  inspectMap(obj.organs);
  inspectMap(obj.internalOrgans);
  inspectMap(nestedTraits);

  return Array.from(found);
}

const STAGE1_INTERNAL_ORGAN_IDS: ReadonlySet<InternalOrganId> = new Set([
  'organ_regen_gland',
  'organ_chloroplast',
  'organ_bio_heart',
  'organ_air_sac',
]);

function clampNumber(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function normStage1Range(val: number, low: number, high: number): number {
  return clampNumber((val - low) / Math.max(0.001, high - low), 0, 1);
}

function moderateStage1StatBonus(ratio: number): number {
  if (ratio >= 0.62) return 2;
  if (ratio >= 0.2) return 1;
  return 0;
}

function buildStage1FishAmphibianParts(
  obj: Record<string, unknown>,
  diet: DietType,
  visionVal: number | null
): { parts: EquippedPart[]; traits: string[] } {
  const partsObj =
    obj.parts && typeof obj.parts === 'object' && !Array.isArray(obj.parts)
      ? (obj.parts as Record<string, unknown>)
      : {};
  const countsObj =
    partsObj.counts && typeof partsObj.counts === 'object' && !Array.isArray(partsObj.counts)
      ? (partsObj.counts as Record<string, unknown>)
      : {};

  const readCount = (keys: string[]): number => {
    for (const k of keys) {
      const v = countsObj[k];
      if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, v);
    }
    return 0;
  };
  const readNum = (val: unknown, fb: number): number =>
    typeof val === 'number' && Number.isFinite(val) ? val : fb;

  const traits: string[] = [];

  // 1) Body: body_slim_2 if elongated or >=2 fins, otherwise body_amphibian_3 (NEVER body_stout_4)
  const lengthScale = round2(clampNumber(readNum(partsObj.lengthScale, 1.0), 0.75, 1.45));
  const widthScale = round2(clampNumber(readNum(partsObj.widthScale, 1.0), 0.75, 1.45));
  const finsCount = readCount(['fins', 'fin', 'pectoralFins', 'dorsalFins']);
  const bodyPartId = lengthScale >= 1.12 || finsCount >= 2 ? 'body_slim_2' : 'body_amphibian_3';
  const bodyDef = PARTS_BY_ID[bodyPartId];
  traits.push(bodyPartId === 'body_slim_2' ? 'Обтекаемый рыбный корпус' : 'Амфибийный корпус');

  // 2) Tail: ALWAYS tail_fish_fan, scale 1.05..1.3 from tailFinStyle & counts.tails (NEVER tail_spiked_club)
  const tailFinStyle =
    typeof partsObj.tailFinStyle === 'string' ? partsObj.tailFinStyle.trim().toLowerCase() : '';
  const tailsCount = readCount(['tails', 'tail', 'flagellum', 'flagella']);
  let tailStyleBonus = 0;
  if (/(wide|broad|fan|large|ribbon|vein|big|long)/.test(tailFinStyle)) {
    tailStyleBonus = 0.12;
  } else if (/(fork|crescent|split|shark|tuna|swallow)/.test(tailFinStyle)) {
    tailStyleBonus = 0.08;
  } else if (/(slim|narrow|thin|sleek|needle|eel)/.test(tailFinStyle)) {
    tailStyleBonus = 0.04;
  } else if (tailFinStyle.length > 0) {
    tailStyleBonus = 0.05;
  }
  const tailCountBonus = Math.min(0.15, tailsCount * 0.06);
  const tailScale = round2(clampNumber(1.05 + tailStyleBonus + tailCountBonus, 1.05, 1.3));
  traits.push('Рыбий веерный хвост');

  // 3) Eyes: eyes_primitive if traits.vision < 35, otherwise eyes_stalk (NEVER eyes_predator_hawk)
  const eyesPartId = visionVal !== null && visionVal < 35 ? 'eyes_primitive' : 'eyes_stalk';
  const eyesDef = PARTS_BY_ID[eyesPartId];
  traits.push(eyesPartId === 'eyes_primitive' ? 'Примитивные глазки' : 'Амфибийные глаза');

  // 4) Ears: strictly ears_none
  const earsDef = PARTS_BY_ID['ears_none'];

  // 5) Mouth: omnivore -> mouth_amphibian_fish, herbivore -> mouth_herbivore_beak, carnivore -> mouth_carnivore_fangs
  const mouthPartId =
    diet === 'carnivore'
      ? 'mouth_carnivore_fangs'
      : diet === 'herbivore'
        ? 'mouth_herbivore_beak'
        : 'mouth_amphibian_fish';
  const mouthDef = PARTS_BY_ID[mouthPartId];
  const mouthScale = round2(
    clampNumber(readNum(partsObj.snoutScale, mouthDef.defaultScale), mouthDef.minScale, mouthDef.maxScale)
  );
  const snoutStyle =
    typeof partsObj.snoutStyle === 'string' ? partsObj.snoutStyle.trim().toLowerCase() : '';
  const snoutMorph: { length?: number; width?: number } = /(long|narrow|pointed|pike|needle)/.test(snoutStyle)
    ? { length: 1.18, width: 0.92 }
    : /(wide|broad|flat|catfish)/.test(snoutStyle)
      ? { length: 0.95, width: 1.18 }
      : /(short|blunt|round)/.test(snoutStyle)
        ? { length: 0.88, width: 1.05 }
        : {};
  traits.push(
    diet === 'carnivore'
      ? 'Клыкастая пасть'
      : diet === 'herbivore'
        ? 'Травоядный клюв'
        : 'Амфибийный рыбий рот'
  );

  // 6) Arms + Hands: counts.arms > 0 -> arms_clawed_fins, else arms_broad_fins; hands always hands_webbed_flippers
  const armsCount = readCount(['arms', 'arm', 'limbs']);
  const armsPartId = armsCount > 0 ? 'arms_clawed_fins' : 'arms_broad_fins';
  const armsDef = PARTS_BY_ID[armsPartId];
  traits.push(armsCount > 0 ? 'Зачатки лап и перепонки' : 'Плавники для выхода на берег');

  // 7) Legs: ALWAYS legs_webbed_hopper with reduced scale 0.82..0.94 (NEVER legs_sprinter)
  const legsCount = readCount(['legs', 'leg']);
  const rawLegScale = legsCount > 0 ? 0.88 + Math.min(0.06, legsCount * 0.03) : armsCount > 0 ? 0.9 : 0.86;
  const legScale = round2(clampNumber(rawLegScale, 0.82, 0.94));

  // 8) Special: ALWAYS special_gills_frill (Era 0 gill frills; NEVER special_shell_armor / special_brain_crest)
  const gillsDef = PARTS_BY_ID['special_gills_frill'];
  traits.push('Жаберные веера');

  // 9) Wings: NONE (all wings unlock at Era 1+)
  const parts: EquippedPart[] = [
    {
      slot: 'body',
      partId: bodyDef.id,
      attachment: bodyDef.defaultAttachment,
      scale: 1.0,
      length: lengthScale,
      width: widthScale,
    },
    {
      slot: 'eyes',
      partId: eyesDef.id,
      attachment: eyesDef.defaultAttachment,
      scale: eyesPartId === 'eyes_stalk' ? 1.05 : 0.95,
    },
    {
      slot: 'ears',
      partId: earsDef.id,
      attachment: earsDef.defaultAttachment,
      scale: earsDef.defaultScale,
    },
    {
      slot: 'mouth',
      partId: mouthDef.id,
      attachment: mouthDef.defaultAttachment,
      scale: mouthScale,
      ...snoutMorph,
    },
    {
      slot: 'arms',
      partId: armsDef.id,
      attachment: armsDef.defaultAttachment,
      scale: armsCount > 0 ? 0.95 : 0.92,
    },
    {
      slot: 'hands',
      partId: 'hands_webbed_flippers',
      attachment: 'front',
      scale: 0.96,
    },
    {
      slot: 'legs',
      partId: 'legs_webbed_hopper',
      attachment: 'rear',
      scale: legScale,
    },
    {
      slot: 'tail',
      partId: 'tail_fish_fan',
      attachment: 'rear',
      scale: tailScale,
    },
    {
      slot: 'special',
      partId: gillsDef.id,
      attachment: gillsDef.defaultAttachment,
      scale: gillsDef.defaultScale,
    },
  ];

  return { parts, traits };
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
  if (
    rawRole === 'infantry' ||
    rawRole === 'archer' ||
    rawRole === 'gatherer' ||
    rawRole === 'guardian' ||
    rawRole === 'flier'
  ) {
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

  const applyStage1AquaticToken = (rawToken: unknown) => {
    if (typeof rawToken !== 'string') return;
    const t = rawToken.toLowerCase();
    if (t.includes('flagell') || t.includes('fin') || t.includes('jet')) {
      const tail = base.find((p) => p.slot === 'tail');
      if (tail) {
        tail.partId = 'tail_fish_fan';
        tail.scale = 1.18;
      }
    }
    if (t.includes('spike') || t.includes('horn') || t.includes('claw')) {
      const arms = base.find((p) => p.slot === 'arms');
      if (arms) {
        arms.partId = 'arms_razor_claws';
        arms.scale = 1.15;
      }
      const hands = base.find((p) => p.slot === 'hands');
      if (hands) {
        hands.partId = 'hands_razor_claws';
        hands.scale = 1.08;
      }
    }
  };

  const inspectAquaticOrganList = (list: readonly unknown[]) => {
    for (const item of list) {
      if (typeof item === 'string') {
        applyStage1AquaticToken(item);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        applyStage1AquaticToken(rec.type);
        applyStage1AquaticToken(rec.id);
        applyStage1AquaticToken(rec.organId);
        applyStage1AquaticToken(rec.key);
        applyStage1AquaticToken(rec.name);
      }
    }
  };

  if (Array.isArray(raw.parts)) {
    const validParts: EquippedPart[] = [];
    const seenSlots = new Set<PartSlot>();
    const seenSpecialIds = new Set<string>();

    for (const item of raw.parts) {
      if (typeof item === 'string') {
        applyStage1AquaticToken(item);
        continue;
      }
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
        const canAddPart =
          def.slot === 'special'
            ? !seenSpecialIds.has(def.id) && seenSpecialIds.size < 3
            : !seenSlots.has(def.slot);
        if (canAddPart) {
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
          if (def.slot === 'special') seenSpecialIds.add(def.id);
        }
      } else {
        applyStage1AquaticToken(rec.type);
        applyStage1AquaticToken(rec.id);
        applyStage1AquaticToken(rec.key);
        applyStage1AquaticToken(rec.name);
      }
    }

    if (validParts.length >= 3) {
      // Backwards-compatible migration: if a legacy save has 'arms' but no 'hands', pair matching hands cleanly!
      if (!seenSlots.has('hands')) {
        const eqArms = validParts.find((p) => p.slot === 'arms');
        const inferredHandMap: Record<string, string> = {
          arms_broad_fins: 'hands_webbed_flippers',
          arms_webbed_palms: 'hands_webbed_flippers',
          arms_razor_claws: 'hands_razor_claws',
          arms_heavy_fists: 'hands_heavy_knuckles',
          arms_dexterous_hands: 'hands_artisan_fingers',
          arms_humanoid_tool: 'hands_artisan_fingers',
          arms_pincer_claws: 'hands_pincer_claws',
          arms_mantis_blades: 'hands_mantis_blades',
          arms_bear_paws: 'hands_bear_paws',
        };
        const mappedHandId = (eqArms && inferredHandMap[eqArms.partId]) || 'hands_amphibian_palms';
        validParts.push({
          slot: 'hands',
          partId: mappedHandId,
          attachment: 'front',
          scale: eqArms?.scale ?? 1.0,
        });
        seenSlots.add('hands');
      }
      for (const fallback of base) {
        if (!seenSlots.has(fallback.slot)) {
          validParts.push(fallback);
        }
      }
      return validParts;
    }
  } else if (raw.parts && typeof raw.parts === 'object') {
    const partsObj = raw.parts as Record<string, unknown>;
    if (Array.isArray(partsObj.organs)) {
      inspectAquaticOrganList(partsObj.organs);
    }
    if (partsObj.counts && typeof partsObj.counts === 'object' && !Array.isArray(partsObj.counts)) {
      for (const [k, v] of Object.entries(partsObj.counts as Record<string, unknown>)) {
        if (v === true || (typeof v === 'number' && v > 0)) {
          applyStage1AquaticToken(k);
        }
      }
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
  const appObj = (
    obj.appearance && typeof obj.appearance === 'object' && !Array.isArray(obj.appearance)
      ? obj.appearance
      : null
  ) as Record<string, unknown> | null;

  const primaryCandidate =
    appObj?.primaryColor ??
    palObj.primary ??
    obj.primaryColor ??
    obj.bodyColor ??
    obj.mainColor ??
    obj.color;
  const secondaryCandidate =
    appObj?.secondaryColor ??
    palObj.secondary ??
    obj.secondaryColor ??
    obj.accentColor ??
    obj.finColor;
  const patternColorCandidate =
    appObj?.patternColor ??
    palObj.patternColor ??
    obj.patternColor ??
    obj.spotsColor ??
    secondaryCandidate;
  const bellyCandidate = palObj.belly ?? obj.bellyColor;
  const limbsCandidate = palObj.limbs ?? obj.limbColor;
  const eyeCandidate = palObj.eyeIris ?? obj.eyeColor;
  const validPatterns: SkinPattern[] = [
    'solid',
    'spots',
    'stripes',
    'gradient',
    'biolum',
    'scales',
    'camo',
    'tribal',
  ];
  const validEyeStyles: EyeIrisStyle[] = ['round', 'slit', 'glow', 'ringed'];
  const primaryResolved = isHexColor(primaryCandidate)
    ? primaryCandidate.trim()
    : defaults.palette.primary;
  const secondaryResolved = isHexColor(secondaryCandidate)
    ? secondaryCandidate.trim()
    : defaults.palette.secondary;
  const patternColorResolved = isHexColor(patternColorCandidate)
    ? patternColorCandidate.trim()
    : secondaryResolved;
  const bellyResolved = isHexColor(bellyCandidate)
    ? bellyCandidate.trim()
    : isHexColor(primaryCandidate)
      ? deriveComplementaryTint(primaryResolved, 1.55)
      : defaults.palette.belly;
  const limbsResolved = isHexColor(limbsCandidate)
    ? limbsCandidate.trim()
    : appObj?.secondaryColor && isHexColor(appObj.secondaryColor)
      ? appObj.secondaryColor.trim()
      : isHexColor(primaryCandidate)
        ? deriveComplementaryTint(primaryResolved, 0.82)
        : defaults.palette.limbs;

  // If appearance object exists, honor its pattern; if legacy save has NO appearance object, safely default pattern to 'solid'
  const rawPatternCandidate = appObj?.pattern ?? palObj.pattern ?? obj.pattern;
  const resolvedSkinPattern: SkinPattern = appObj
    ? normalizeAppearancePattern(appObj.pattern, 'solid')
    : validPatterns.includes(rawPatternCandidate as SkinPattern)
      ? (rawPatternCandidate as SkinPattern)
      : typeof rawPatternCandidate === 'string'
        ? normalizeAppearancePattern(rawPatternCandidate, 'solid')
        : 'solid';

  const appearance: CreatureAppearance = {
    primaryColor: primaryResolved,
    secondaryColor: secondaryResolved,
    patternColor: patternColorResolved,
    pattern: normalizeAppearancePattern(resolvedSkinPattern, 'solid'),
  };

  const palette: CreaturePalette = {
    primary: primaryResolved,
    secondary: secondaryResolved,
    patternColor: patternColorResolved,
    belly: bellyResolved,
    limbs: limbsResolved,
    eyeIris: isHexColor(eyeCandidate) ? eyeCandidate.trim() : defaults.palette.eyeIris,
    pattern: resolvedSkinPattern,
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
  const progression: PlayerProgression = normalizeProgression({
    level: Math.round(numOr(progObj.level, 1, 1, 50)),
    xp: Math.round(numOr(progObj.xp, 0, 0, 999999999)),
    nextXp: Math.round(numOr(progObj.nextXp, 60, 20, 999999999)),
    unspentStatPoints: Math.round(numOr(progObj.unspentStatPoints, 0, 0, 200)),
    bonusStats: {
      physique: Math.round(numOr(bonusObj.physique, zeroBonus.physique, 0, 100)),
      agility: Math.round(numOr(bonusObj.agility, zeroBonus.agility, 0, 100)),
      stamina: Math.round(numOr(bonusObj.stamina, zeroBonus.stamina, 0, 100)),
      health: Math.round(numOr(bonusObj.health, zeroBonus.health, 0, 100)),
      intellect: Math.round(numOr(bonusObj.intellect, zeroBonus.intellect, 0, 100)),
      leadership: Math.round(numOr(bonusObj.leadership, zeroBonus.leadership, 0, 100)),
    },
  });

  const eraIndex: EraIndex = !isUnified
    ? 0
    : typeof obj.eraIndex === 'number' && Number.isFinite(obj.eraIndex)
      ? (Math.max(0, Math.min(6, Math.floor(obj.eraIndex))) as EraIndex)
      : legacyEraToIndex(typeof obj.era === 'string' ? obj.era : undefined);
  const era: EraId = getEraDefinition(eraIndex).legacyId;

  const validPostures: BodyPosture[] = ['aquatic', 'quadruped', 'raptor', 'arched', 'upright'];
  const posture: BodyPosture = !isUnified
    ? 'aquatic'
    : validPostures.includes(obj.posture as BodyPosture)
      ? (obj.posture as BodyPosture)
      : eraIndex >= 2
        ? 'upright'
        : 'aquatic';
  const bodyPose = normalizeBodyPose(obj.bodyPose);
  const organPlacements = normalizeOrganPlacements(obj.organPlacements);

  // Stage 1 (Cell / Fish) trait & stat translation -> honest Era 0 aquatic fish-amphibian + moderate stat bonuses
  const inheritedTraits: string[] = [];
  const inheritedStatBonuses: Partial<CoreStats> = {};
  let parts: EquippedPart[];

  if (!isUnified) {
    const speedVal = readNumericTrait(obj, nestedStats, nestedTraits, ['speed', 'swimSpeed', 'velocity']);
    const agilityVal = readNumericTrait(obj, nestedStats, nestedTraits, ['agility', 'dexterity', 'reflex']);
    const sizeVal = readNumericTrait(obj, nestedStats, nestedTraits, ['size', 'bodySize', 'constitution', 'physique', 'mass']);
    const staminaVal = readNumericTrait(obj, nestedStats, nestedTraits, ['stamina', 'endurance', 'energy']);
    const healthVal = readNumericTrait(obj, nestedStats, nestedTraits, ['health', 'hp', 'maxHp', 'vitality']);
    const intelVal = readNumericTrait(obj, nestedStats, nestedTraits, ['intelligence', 'intellect', 'brain', 'mind']);
    const visionVal = readNumericTrait(obj, nestedStats, nestedTraits, ['vision', 'eyes', 'sight', 'eyeLevel', 'perception']);
    const attackVal = readNumericTrait(obj, nestedStats, nestedTraits, ['attack', 'spikes', 'damage', 'claws', 'bite', 'power']);

    const fishBuild = buildStage1FishAmphibianParts(obj, diet, visionVal);
    parts = fishBuild.parts;
    inheritedTraits.push(...fishBuild.traits);

    // Calibrated Stage 1 bonus stats (+1..+2 max per stat) matching real Stage 1 scales:
    // speed ~ 100..350, health ~ 60..250, attack ~ 8..50, vision ~ 0..100, size ~ 1..8
    const sizeRatio = sizeVal !== null ? normStage1Range(sizeVal, 1, 8) : 0;
    const attackRatio = attackVal !== null ? normStage1Range(attackVal, 8, 50) : 0;
    const physiqueBonus = Math.min(2, moderateStage1StatBonus(Math.max(sizeRatio, attackRatio)));
    if (physiqueBonus > 0) {
      progression.bonusStats.physique += physiqueBonus;
      inheritedStatBonuses.physique = physiqueBonus;
    }

    const speedRatio =
      speedVal !== null
        ? speedVal > 20
          ? normStage1Range(speedVal, 100, 350)
          : normStage1Range(speedVal, 1, 10)
        : 0;
    const agilityRatio =
      agilityVal !== null
        ? agilityVal > 20
          ? normStage1Range(agilityVal, 100, 350)
          : normStage1Range(agilityVal, 1, 10)
        : 0;
    const agilityBonus = Math.min(2, moderateStage1StatBonus(Math.max(speedRatio, agilityRatio)));
    if (agilityBonus > 0) {
      progression.bonusStats.agility += agilityBonus;
      inheritedStatBonuses.agility = agilityBonus;
    }

    if (staminaVal !== null) {
      const staminaRatio =
        staminaVal > 100
          ? normStage1Range(staminaVal, 60, 250)
          : staminaVal > 20
            ? normStage1Range(staminaVal, 20, 100)
            : normStage1Range(staminaVal, 1, 10);
      const staminaBonus = Math.min(2, moderateStage1StatBonus(staminaRatio));
      if (staminaBonus > 0) {
        progression.bonusStats.stamina += staminaBonus;
        inheritedStatBonuses.stamina = staminaBonus;
      }
    }

    if (healthVal !== null) {
      const healthRatio =
        healthVal > 20 ? normStage1Range(healthVal, 60, 250) : normStage1Range(healthVal, 1, 10);
      const healthBonus = Math.min(2, moderateStage1StatBonus(healthRatio));
      if (healthBonus > 0) {
        progression.bonusStats.health += healthBonus;
        inheritedStatBonuses.health = healthBonus;
      }
    }

    const visionRatio = visionVal !== null ? normStage1Range(visionVal, 0, 100) : 0;
    const intelRatio =
      intelVal !== null
        ? intelVal > 20
          ? normStage1Range(intelVal, 20, 100)
          : normStage1Range(intelVal, 1, 10)
        : 0;
    const intellectBonus = Math.min(2, moderateStage1StatBonus(Math.max(visionRatio, intelRatio)));
    if (intellectBonus > 0) {
      progression.bonusStats.intellect += intellectBonus;
      inheritedStatBonuses.intellect = intellectBonus;
    }
  } else {
    parts = mapLegacyParts(obj, diet);
  }

  // Extract Stage 1 / saved internal organs (Железа регенерации, Хлоропласт, Био-сердце, Воздушный мешок + land organs)
  // For Stage 1 imports: equip max 2 (Era 0 cap) and unlock all found Stage 1 organs in unlockedOrgans.
  const allExtractedOrgans = extractInternalOrgansFromPayload(obj, nestedTraits);
  const stage1FoundOrgans = !isUnified
    ? allExtractedOrgans.filter((oid) => STAGE1_INTERNAL_ORGAN_IDS.has(oid))
    : allExtractedOrgans;
  const internalOrgans = !isUnified
    ? stage1FoundOrgans.slice(0, 2)
    : allExtractedOrgans.slice(0, MAX_EQUIPPED_INTERNAL_ORGANS);
  if (!isUnified && stage1FoundOrgans.length > 0) {
    for (const orgId of stage1FoundOrgans) {
      const def = INTERNAL_ORGANS_BY_ID[orgId];
      if (def) inheritedTraits.push(def.name);
    }
  }

  const unlockedOrganSet = new Set<InternalOrganId>(getDefaultUnlockedOrganIds());
  if (Array.isArray(obj.unlockedOrgans)) {
    for (const oid of obj.unlockedOrgans) {
      if (typeof oid === 'string' && oid in INTERNAL_ORGANS_BY_ID) {
        unlockedOrganSet.add(oid as InternalOrganId);
      }
    }
  }
  for (const oid of stage1FoundOrgans) unlockedOrganSet.add(oid);
  for (const oid of internalOrgans) unlockedOrganSet.add(oid);

  const metrics = computeCreatureStats(parts, diet, progression.bonusStats, posture, internalOrgans);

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
    const combatStance: SquadCombatStance =
      squadObj.combatStance === 'ranged' ? 'ranged' : 'melee';
    squad = {
      command: cmd,
      formation,
      combatStance,
      members: squadObj.members.slice(0, 12).map((m, idx) => {
        const mr = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
        const validOriginIds: FactionId[] = ['neutral_trade', 'aggressive_raider', 'forest_hunters', 'iron_bastion'];
        const customColor =
          typeof mr.customColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(mr.customColor.trim())
            ? mr.customColor.trim()
            : undefined;
        const isCmd = Boolean(mr.isCommander);
        const maxLvlCap = isCmd ? 30 : 20;
        return {
          id: typeof mr.id === 'string' ? mr.id : `ally_${idx + 1}`,
          name: typeof mr.name === 'string' ? mr.name : `Боец #${idx + 1}`,
          role: normalizeSquadClass(mr.role),
          recruited: Boolean(mr.recruited),
          level: Math.round(numOr(mr.level, 1, 1, maxLvlCap)),
          xp: Math.round(numOr(mr.xp, 0, 0, 99999)),
          nextXp: Math.round(numOr(mr.nextXp, 90, 20, 99999)),
          hp: numOr(mr.hp, 70, 0, 6000),
          maxHp: Math.round(numOr(mr.maxHp, 70, 35, 6000)),
          ...(typeof mr.originFactionId === 'string' && validOriginIds.includes(mr.originFactionId as FactionId)
            ? { originFactionId: mr.originFactionId as FactionId }
            : {}),
          ...(typeof mr.vassalFactionId === 'string' && validOriginIds.includes(mr.vassalFactionId as FactionId)
            ? { vassalFactionId: mr.vassalFactionId as FactionId }
            : {}),
          ...(isCmd ? { isCommander: true } : {}),
          ...(customColor ? { customColor } : {}),
          ...(typeof mr.upgradeTier === 'number' && Number.isFinite(mr.upgradeTier)
            ? { upgradeTier: Math.max(0, Math.min(3, Math.floor(mr.upgradeTier))) }
            : {}),
          ...(typeof mr.reviveTimer === 'number' && Number.isFinite(mr.reviveTimer) && mr.reviveTimer > 0
            ? { reviveTimer: Math.max(0, Math.min(60, mr.reviveTimer)) }
            : {}),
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
      const vetLevels = Array.isArray(r.returnedVeteranLevels)
        ? r.returnedVeteranLevels
            .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
            .map((v) => Math.max(1, Math.min(20, Math.floor(v))))
            .slice(0, 6)
        : df.returnedVeteranLevels;
      return {
        ...df,
        relation:
          rel === 'neutral' ||
          rel === 'allied' ||
          rel === 'hostile' ||
          rel === 'captured' ||
          rel === 'tributary' ||
          rel === 'vassal' ||
          rel === 'destroyed'
            ? rel
            : df.relation,
        reputation: Math.round(numOr(r.reputation, df.reputation, -100, 100)),
        eraIndex: Math.max(0, Math.min(6, Math.round(numOr(r.eraIndex, df.eraIndex, 0, 6)))) as EraIndex,
        eraSubStage: (r.eraSubStage === 1 ? 1 : 0) as EraSubStage,
        discovered: Boolean(r.discovered),
        tributeCooldown: numOr(r.tributeCooldown, 0, 0, 300),
        garrisonSize: Math.round(numOr(r.garrisonSize, df.garrisonSize, 0, 6)),
        growthProgress: numOr(r.growthProgress, df.growthProgress, 0, 100),
        raidCooldown: numOr(r.raidCooldown, df.raidCooldown, 0, 999),
        isRaiding: Boolean(r.isRaiding),
        vassalTimer: numOr(r.vassalTimer, 120, 0, 300),
        lootCount: Math.round(numOr(r.lootCount, 0, 0, 2)),
        conquestShieldTimer: numOr(r.conquestShieldTimer, 0, 0, 300),
        treatyTimer: numOr(r.treatyTimer, 0, 0, 600),
        tributeCollectionsLeft: Math.round(numOr(r.tributeCollectionsLeft, 0, 0, 3)),
        vassalLevyLoaned: Boolean(r.vassalLevyLoaned),
        returnedVeteranLevels: vetLevels,
        cityDefenseTimer: numOr(r.cityDefenseTimer, 0, 0, 120),
        cityDefenseCooldown: numOr(r.cityDefenseCooldown, 0, 0, 300),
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

  let eraResearch: EraResearchState | null = null;
  if (obj.eraResearch && typeof obj.eraResearch === 'object') {
    const er = obj.eraResearch as Record<string, unknown>;
    const totalSec = numOr(er.totalSeconds, 60, 10, 600);
    const remSec = numOr(er.remainingSeconds, totalSec, 0, totalSec);
    if (remSec > 0) {
      eraResearch = {
        actionKind: er.actionKind === 'substage' ? 'substage' : 'next_era',
        targetEra: Math.max(0, Math.min(6, Math.floor(numOr(er.targetEra, eraIndex, 0, 6)))) as EraIndex,
        targetSubStage: er.targetSubStage === 1 ? 1 : 0,
        targetTitle: typeof er.targetTitle === 'string' ? er.targetTitle.slice(0, 80) : `Эпоха ${eraIndex}`,
        totalSeconds: totalSec,
        remainingSeconds: remSec,
      };
    }
  }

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
      appearance,
      parts,
      internalOrgans,
      unlockedOrgans: Array.from(unlockedOrganSet),
      ...(Object.keys(organPlacements).length > 0 ? { organPlacements } : {}),
      stats: metrics.core,
      needs,
      era,
      eraIndex,
      eraSubStage,
      eraResearch,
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
      cityGuardLevel: Math.round(numOr(obj.cityGuardLevel, 1, 1, 20)),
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

const HANDOFF_URL_PARAMS_TO_STRIP = ['dna', 'from', 'room', 'host', 'isHost', 'name'] as const;

export function buildCleanUrlAfterHandoff(pathname: string, search: string, hash: string): string {
  const safePath = pathname && pathname.startsWith('/') ? pathname : '/';
  try {
    const qParams = new URLSearchParams(search);
    for (const key of HANDOFF_URL_PARAMS_TO_STRIP) {
      qParams.delete(key);
    }
    const cleanQuery = qParams.toString();

    let cleanHash = '';
    if (hash) {
      const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
      if (stripped.includes('=')) {
        const hParams = new URLSearchParams(stripped);
        for (const key of HANDOFF_URL_PARAMS_TO_STRIP) {
          hParams.delete(key);
        }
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
    const internalOrgans = Array.isArray(save.internalOrgans) ? save.internalOrgans : [];
    const unlockedOrgans = Array.isArray(save.unlockedOrgans)
      ? Array.from(new Set([...getDefaultUnlockedOrganIds(), ...save.unlockedOrgans, ...internalOrgans]))
      : Array.from(new Set([...getDefaultUnlockedOrganIds(), ...internalOrgans]));
    const appearance = normalizeAppearance(save.appearance, {
      primaryColor: save.palette.primary,
      secondaryColor: save.palette.secondary,
      patternColor: save.palette.patternColor ?? save.palette.secondary,
      pattern: normalizeAppearancePattern(save.palette.pattern, 'solid'),
    });
    const metrics = computeCreatureStats(
      save.parts,
      save.diet,
      save.progression?.bonusStats,
      save.posture ?? 'aquatic',
      internalOrgans
    );
    const normalized: CreatureSaveData = {
      ...save,
      version: 3,
      posture: save.posture ?? 'aquatic',
      bodyPose: normalizeBodyPose(save.bodyPose),
      appearance,
      palette: {
        ...save.palette,
        primary: appearance.primaryColor,
        secondary: appearance.secondaryColor,
        patternColor: appearance.patternColor,
        pattern: save.palette.pattern ?? appearance.pattern,
      },
      internalOrgans,
      unlockedOrgans,
      organPlacements: normalizeOrganPlacements(save.organPlacements),
      ammo: normalizeAmmoInventory(save.ammo, save.inventory?.stones ?? 8),
      vehicles: normalizeVehicleFleet(save.vehicles),
      inventory: {
        stones: save.ammo?.stones ?? save.inventory?.stones ?? 8,
        fruits: save.inventory?.fruits ?? 0,
        fish: save.inventory?.fish ?? 0,
        sticks: save.inventory?.sticks ?? 0,
        pearls: save.inventory?.pearls ?? 0,
      },
      dnaPoints: Math.max(0, Math.round(save.dnaPoints ?? 0)),
      progression: normalizeProgression(save.progression),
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
  const internalOrgans = Array.isArray(save.internalOrgans) ? save.internalOrgans : [];
  const appearance = normalizeAppearance(save.appearance, {
    primaryColor: save.palette.primary,
    secondaryColor: save.palette.secondary,
    patternColor: save.palette.patternColor ?? save.palette.secondary,
    pattern: normalizeAppearancePattern(save.palette.pattern, 'solid'),
  });
  const metrics = computeCreatureStats(
    save.parts,
    save.diet,
    save.progression?.bonusStats,
    save.posture ?? 'aquatic',
    internalOrgans
  );
  const payload: CreatureSaveData = {
    ...save,
    version: 3,
    posture: save.posture ?? 'aquatic',
    bodyPose: normalizeBodyPose(save.bodyPose),
    appearance,
    internalOrgans,
    organPlacements: normalizeOrganPlacements(save.organPlacements),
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
    appearance: save.appearance,
    parts: save.parts,
    internalOrgans: save.internalOrgans,
    dnaPoints: save.dnaPoints,
    era: save.era,
    eraIndex: save.eraIndex,
  });
  return encodeBase64UrlUtf8(compact);
}
