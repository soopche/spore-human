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
}

export const STORAGE_KEY = 'evo_shore_pack_save_v1';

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

function tryDecodeBase64Json(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }
  try {
    const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const bin = atob(normalized + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return trimmed;
  }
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

export interface DnaParseResult {
  ok: true;
  data: CreatureSaveData;
  importedFrom: 'unified' | 'spore_analog_legacy';
}

export interface DnaParseError {
  ok: false;
  error: string;
}

export function parseSporeAnalogDna(rawInput: string): DnaParseResult | DnaParseError {
  if (!rawInput || !rawInput.trim()) {
    return { ok: false, error: 'Пустая строка ДНК. Вставьте JSON или base64-код из spore-аналог.' };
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

  const speciesRaw = obj.species ?? obj.speciesName ?? obj.name ?? obj.creatureName;
  const species =
    typeof speciesRaw === 'string' && speciesRaw.trim().length > 0
      ? speciesRaw.trim().slice(0, 32)
      : defaults.species;

  const diet = normalizeDiet(obj.diet ?? obj.dietType ?? obj.feeding);

  const palObj = (obj.palette && typeof obj.palette === 'object' ? obj.palette : {}) as Record<string, unknown>;
  const primaryCandidate = palObj.primary ?? obj.primaryColor ?? obj.bodyColor ?? obj.color;
  const secondaryCandidate = palObj.secondary ?? obj.secondaryColor ?? obj.accentColor ?? obj.spotsColor;
  const bellyCandidate = palObj.belly ?? obj.bellyColor;
  const limbsCandidate = palObj.limbs ?? obj.limbColor;
  const eyeCandidate = palObj.eyeIris ?? obj.eyeColor;
  const validPatterns: SkinPattern[] = ['spots', 'stripes', 'scales', 'camo', 'tribal', 'biolum'];
  const validEyeStyles: EyeIrisStyle[] = ['round', 'slit', 'glow', 'ringed'];
  const primaryResolved = isHexColor(primaryCandidate) ? primaryCandidate : defaults.palette.primary;

  const palette: CreaturePalette = {
    primary: primaryResolved,
    secondary: isHexColor(secondaryCandidate) ? secondaryCandidate : defaults.palette.secondary,
    belly: isHexColor(bellyCandidate) ? bellyCandidate : defaults.palette.belly,
    limbs: isHexColor(limbsCandidate) ? limbsCandidate : primaryResolved,
    eyeIris: isHexColor(eyeCandidate) ? eyeCandidate : defaults.palette.eyeIris,
    pattern: validPatterns.includes(palObj.pattern as SkinPattern)
      ? (palObj.pattern as SkinPattern)
      : defaults.palette.pattern,
    eyeStyle: validEyeStyles.includes(palObj.eyeStyle as EyeIrisStyle)
      ? (palObj.eyeStyle as EyeIrisStyle)
      : defaults.palette.eyeStyle,
  };

  const numOr = (v: unknown, fb: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  // Migrate progression safely
  const progObj = (obj.progression && typeof obj.progression === 'object' ? obj.progression : {}) as Record<string, unknown>;
  const bonusObj = (progObj.bonusStats && typeof progObj.bonusStats === 'object' ? progObj.bonusStats : {}) as Record<string, unknown>;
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
  const metrics = computeCreatureStats(parts, diet, progression.bonusStats, posture);

  const dnaRaw = obj.dnaPoints ?? obj.dna ?? obj.points ?? obj.evolutionPoints;
  const dnaPoints =
    typeof dnaRaw === 'number' && Number.isFinite(dnaRaw)
      ? Math.max(0, Math.min(99999, Math.round(dnaRaw)))
      : defaults.dnaPoints;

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
    const validCmds: SquadCommand[] = ['follow', 'attack', 'gather', 'hold'];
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

  const isUnified = typeof obj.version === 'number' && Array.isArray(obj.parts) && obj.palette !== undefined;
  const eraSubStage: EraSubStage = obj.eraSubStage === 1 ? 1 : 0;

  return {
    ok: true,
    importedFrom: isUnified ? 'unified' : 'spore_analog_legacy',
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
    },
  };
}

export function extractDnaFromUrl(search: string, hash: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const qDna = params.get('dna');
    if (qDna && qDna.trim()) return qDna.trim();

    if (hash && hash.includes('dna=')) {
      const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
      const hashParams = new URLSearchParams(cleanHash);
      const hDna = hashParams.get('dna');
      if (hDna && hDna.trim()) return hDna.trim();
    }
  } catch {
    return null;
  }
  return null;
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
  const bytes = new TextEncoder().encode(compact);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
