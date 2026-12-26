import { EraIndex } from './erasCatalog';

export type PartSlot = 'body' | 'eyes' | 'ears' | 'mouth' | 'arms' | 'hands' | 'legs' | 'wings' | 'tail' | 'special';

export type AttachmentPoint = 'front' | 'mid' | 'rear' | 'top' | 'sides';

export type DietType = 'carnivore' | 'herbivore' | 'omnivore';

export type WingFlightType = 'none' | 'membrane' | 'feathered' | 'eagle' | 'dragon' | 'dragonfly' | 'jetpack';

export type EyeVisionTrait =
  | 'primitive'
  | 'amphibian'
  | 'panoramic'
  | 'nocturnal'
  | 'predator'
  | 'eagle';

export type BodyPosture = 'aquatic' | 'quadruped' | 'raptor' | 'arched' | 'upright';

/** Minimum Era required to unlock each posture in the Creature Editor. Upright unlocks at Era 2. */
export const POSTURE_MIN_ERA: Record<BodyPosture, EraIndex> = {
  aquatic: 0,
  quadruped: 0,
  arched: 1,
  raptor: 1,
  upright: 2,
};

export function getMinEraForPosture(posture: BodyPosture): EraIndex {
  return POSTURE_MIN_ERA[posture] ?? 0;
}

export function isPostureUnlockedForEra(posture: BodyPosture, eraIndex: EraIndex): boolean {
  return eraIndex >= getMinEraForPosture(posture);
}

/**
 * Era lock always applies to equipping a part, even if the player already won its blueprint from a boss drop!
 * Boss drops unlock the part for free (saving DNA), while Era progression gates when it can be equipped.
 */
export function isPartEraLocked(part: Pick<PartDefinition, 'eraRequired'>, eraIndex: EraIndex): boolean {
  return part.eraRequired !== undefined && eraIndex < part.eraRequired;
}

/**
 * Multi-slot Armor+ (`special`) capacity scaling by Era:
 * - Eras 0–2: 1 armor/special piece
 * - Eras 3–4: 2 armor/special pieces simultaneously
 * - Eras 5–6: 3 armor/special pieces simultaneously
 */
export const SPECIAL_SLOT_LIMIT_BY_ERA: Record<EraIndex, number> = {
  0: 1,
  1: 1,
  2: 1,
  3: 2,
  4: 2,
  5: 3,
  6: 3,
};

export function getMaxSpecialSlotsForEra(eraIndex: EraIndex): number {
  const clamped = Math.max(0, Math.min(6, Math.floor(eraIndex))) as EraIndex;
  return SPECIAL_SLOT_LIMIT_BY_ERA[clamped] ?? 1;
}

/**
 * Pure toggle/equip helper for multi-slot `special` (Броня+) parts:
 * - Clicking an already-equipped `special` piece unequips it.
 * - Clicking a new `special` piece adds it if equipped count < `getMaxSpecialSlotsForEra(eraIndex)`.
 * - If at cap (e.g. 1/1 in Era 0–2), replaces the oldest equipped `special` when limit === 1 for smooth single-slot swapping,
 *   or blocks with `{ atLimit: true }` when limit >= 2 so the user explicitly chooses which armor to swap!
 */
export function toggleSpecialPart(
  parts: EquippedPart[],
  partDef: PartDefinition,
  eraIndex: EraIndex
): { parts: EquippedPart[]; action: 'equipped' | 'unequipped' | 'replaced' | 'at_limit' } {
  const limit = getMaxSpecialSlotsForEra(eraIndex);
  const existingIdx = parts.findIndex((p) => p.slot === 'special' && p.partId === partDef.id);
  if (existingIdx >= 0) {
    return {
      parts: parts.filter((_, idx) => idx !== existingIdx),
      action: 'unequipped',
    };
  }
  const equippedSpecials = parts.filter((p) => p.slot === 'special');
  const nextEntry: EquippedPart = {
    slot: 'special',
    partId: partDef.id,
    attachment: partDef.defaultAttachment,
    scale: partDef.defaultScale,
    length: 1,
    width: 1,
    posY: 0,
    posZ: 0,
  };
  if (equippedSpecials.length < limit) {
    return {
      parts: [...parts, nextEntry],
      action: 'equipped',
    };
  }
  if (limit === 1) {
    return {
      parts: [...parts.filter((p) => p.slot !== 'special'), nextEntry],
      action: 'replaced',
    };
  }
  return { parts, action: 'at_limit' };
}

export interface BodyPoseConfig {
  /** Spine pitch offset in degrees (-30 = leaning down, 0 = posture default, +45 = reared up / upright). */
  spinePitch: number;
  /** Spine arch/S-curve (-1 = swayback/low dip, 0 = neutral, +1 = arched/elevated mid-back). */
  spineCurve: number;
  /** Vertical offset of the head & neck relative to spine front (-0.45..+0.75). */
  headHeight: number;
  /** Forward/back offset of the head relative to spine front (-0.35..+0.55). */
  headForward: number;
  /** Head tilt pitch in degrees (-35 = looking up, 0 = level, +35 = tucked down). */
  headPitch: number;
  /** Vertical offset of arms/shoulders along torso (-0.45..+0.45). */
  armHeight: number;
  /** Lateral shoulder placement inward/outward relative to torso width (-0.35..+0.35). */
  armSpread: number;
  /** Forward/back offset of arms/shoulders along torso (-0.40..+0.40). */
  armForward: number;
}

export const DEFAULT_BODY_POSE: BodyPoseConfig = {
  spinePitch: 0,
  spineCurve: 0,
  headHeight: 0,
  headForward: 0,
  headPitch: 0,
  armHeight: 0,
  armSpread: 0,
  armForward: 0,
};

export function normalizeBodyPose(raw: unknown): BodyPoseConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_BODY_POSE };
  const obj = raw as Record<string, unknown>;
  const clamp = (v: unknown, fb: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
  return {
    spinePitch: Math.round(clamp(obj.spinePitch, 0, -30, 50)),
    spineCurve: Math.round(clamp(obj.spineCurve, 0, -1, 1) * 100) / 100,
    headHeight: Math.round(clamp(obj.headHeight, 0, -0.45, 0.75) * 100) / 100,
    headForward: Math.round(clamp(obj.headForward, 0, -0.35, 0.55) * 100) / 100,
    headPitch: Math.round(clamp(obj.headPitch, 0, -35, 35)),
    armHeight: Math.round(clamp(obj.armHeight, 0, -0.45, 0.45) * 100) / 100,
    armSpread: Math.round(clamp(obj.armSpread, 0, -0.35, 0.35) * 100) / 100,
    armForward: Math.round(clamp(obj.armForward, 0, -0.4, 0.4) * 100) / 100,
  };
}

export interface StatModifiers {
  physique?: number;
  agility?: number;
  stamina?: number;
  health?: number;
  intellect?: number;
  leadership?: number;
  swimBonus?: number;
  visionRange?: number;
  meleeBase?: number;
  rangedBase?: number;
  armor?: number;
  bleedChance?: number;
  knockbackBonus?: number;
  blockBonus?: number;
  sprintEfficiency?: number;
  jumpBonus?: number;
  slopeStability?: number;
  harvestBonus?: number;
  biteRangeBonus?: number;
  armorPierce?: number;
  techBonus?: number;
}

export interface PartDefinition {
  id: string;
  slot: PartSlot;
  name: string;
  description: string;
  unlockedByDefault: boolean;
  dnaCost: number;
  eraRequired?: EraIndex;
  guardedByBossId?: string;
  guardedByBossName?: string;
  diet?: DietType;
  symmetric: boolean;
  allowedAttachments: AttachmentPoint[];
  defaultAttachment: AttachmentPoint;
  defaultScale: number;
  minScale: number;
  maxScale: number;
  modifiers: StatModifiers;
  unlocksSkill?: string;
  bodySegments?: number;
  eyeTrait?: EyeVisionTrait;
  nightVision?: number; // 0..1
  waterVision?: number; // 0..1
  aimAccuracy?: number; // 0..1
  wingType?: WingFlightType;
  wingLift?: number;
  visualStyle:
    | 'spine_amphibian'
    | 'spine_stout'
    | 'spine_slim'
    | 'spine_humanoid'
    | 'eyes_primitive'
    | 'eyes_amphibian'
    | 'eyes_stalk'
    | 'eyes_wide'
    | 'eyes_owl'
    | 'eyes_hawk'
    | 'eyes_eagle_multi'
    | 'eyes_human'
    | 'eyes_sunglasses'
    | 'ears_none'
    | 'ears_cat_pointed'
    | 'ears_wolf_tall'
    | 'ears_rabbit_long'
    | 'ears_fin_frills'
    | 'ears_bat_radar'
    | 'mouth_herbivore'
    | 'mouth_amphibian_fish'
    | 'mouth_omnivore'
    | 'mouth_carnivore'
    | 'mouth_long_jaws'
    | 'mouth_sapient'
    | 'mouth_venom'
    | 'mouth_viper_fangs'
    | 'mouth_tusked_boar'
    | 'mouth_proboscis'
    | 'mouth_croc_jaws'
    | 'arms_broad_fins'
    | 'arms_clawed_fins'
    | 'arms_long_grab'
    | 'arms_razor_claws'
    | 'arms_heavy_fists'
    | 'arms_dexterous'
    | 'arms_humanoid'
    | 'arms_pincer'
    | 'arms_mantis'
    | 'arms_webbed_palms'
    | 'arms_bear_paws'
    | 'hands_amphibian_palms'
    | 'hands_webbed_flippers'
    | 'hands_artisan_fingers'
    | 'hands_razor_claws'
    | 'hands_heavy_knuckles'
    | 'hands_pincer_claws'
    | 'hands_mantis_blades'
    | 'hands_bear_paws'
    | 'legs_webbed'
    | 'legs_sturdy'
    | 'legs_sprinter'
    | 'legs_leaper'
    | 'legs_pillar'
    | 'legs_climber'
    | 'legs_bipedal'
    | 'wings_membrane'
    | 'wings_feathered'
    | 'wings_eagle'
    | 'wings_dragon'
    | 'wings_dragonfly'
    | 'tail_none'
    | 'tail_fish_fan'
    | 'tail_spiked'
    | 'tail_whip'
    | 'tail_fluffy_plume'
    | 'tail_scorpion_stinger'
    | 'special_gills'
    | 'special_shell'
    | 'special_horns'
    | 'special_crest'
    | 'special_jetpack'
    | 'special_knight_plate'
    | 'special_tactical_vest';
}

export interface EquippedPart {
  slot: PartSlot;
  partId: string;
  attachment: AttachmentPoint;
  scale: number;
  /** Spore-style independent morphing along length (0.65..1.65, default 1.0) */
  length?: number;
  /** Spore-style independent morphing along width/girth (0.65..1.65, default 1.0) */
  width?: number;
  /** Spore-style vertical placement offset (-0.35..0.35, default 0) */
  posY?: number;
  /** Spore-style forward/back placement offset (-0.35..0.35, default 0) */
  posZ?: number;
}

export type ProjectileStyle = 'stone' | 'javelin' | 'arrow' | 'bolt' | 'bullet' | 'plasma';

export interface WeaponDefinition {
  id: string;
  category: 'melee' | 'ranged';
  name: string;
  eraRequired: EraIndex;
  dnaCost: number;
  damage: number;
  range: number;
  coneDeg?: number;
  cooldown: number;
  staminaCost: number;
  projectileSpeed?: number;
  projectileStyle?: ProjectileStyle;
  description: string;
}

export const SLOT_LABELS: Record<PartSlot, string> = {
  body: 'Тело и хребет',
  eyes: 'Глаза и зрение',
  ears: 'Уши и слух',
  mouth: 'Морда и рот',
  arms: 'Руки (плечи и предплечья)',
  hands: 'Кисти рук и когти',
  legs: 'Ноги',
  wings: 'Крылья и полёт',
  tail: 'Хвост',
  special: 'Броня / Ранец / Мозг',
};

export const ATTACHMENT_LABELS: Record<AttachmentPoint, string> = {
  front: 'Спереди',
  mid: 'По центру',
  rear: 'Сзади',
  top: 'Сверху',
  sides: 'По бокам',
};

export const DIET_LABELS: Record<DietType, string> = {
  carnivore: 'Хищник',
  herbivore: 'Травоядный',
  omnivore: 'Всеядный',
};

export const PARTS_CATALOG: PartDefinition[] = [
  // ================= BODY / SPINE =================
  {
    id: 'body_amphibian_3',
    slot: 'body',
    name: 'Гибкий хребет (3 сегм.)',
    description: 'Сбалансированное тело амфибии со спинным гребнем. Отлично для суши, воды и полёта.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: false,
    allowedAttachments: ['mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.0,
    minScale: 0.58,
    maxScale: 1.75,
    bodySegments: 3,
    modifiers: { physique: 4, health: 5, stamina: 3, agility: 3 },
    visualStyle: 'spine_amphibian',
  },
  {
    id: 'body_stout_4',
    slot: 'body',
    name: 'Мощный торс (4 сегм.)',
    description: 'Тяжёлый удлинённый позвоночник: заметно повышает Телосложение и Здоровье.',
    unlockedByDefault: false,
    dnaCost: 70,
    eraRequired: 1,
    symmetric: false,
    allowedAttachments: ['mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.05,
    minScale: 0.65,
    maxScale: 1.85,
    bodySegments: 4,
    modifiers: { physique: 7, health: 8, stamina: 2, agility: 1, armor: 3 },
    visualStyle: 'spine_stout',
  },
  {
    id: 'body_slim_2',
    slot: 'body',
    name: 'Обтекаемый корпус (2 сегм.)',
    description: 'Лёгкий манёвренный корпус: быстрее бег, плавание и проще взлёт на крыльях.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: false,
    allowedAttachments: ['mid'],
    defaultAttachment: 'mid',
    defaultScale: 0.95,
    minScale: 0.52,
    maxScale: 1.6,
    bodySegments: 2,
    modifiers: { physique: 2, health: 3, stamina: 5, agility: 6, swimBonus: 2 },
    visualStyle: 'spine_slim',
  },
  {
    id: 'body_humanoid_upright',
    slot: 'body',
    name: 'Прямоходящий торс (Эпоха 2+)',
    description: 'Эволюция в сторону гуманоида: широкие плечи, прямая осанка, удобное владение луками и мечами.',
    unlockedByDefault: false,
    dnaCost: 120,
    eraRequired: 2,
    symmetric: false,
    allowedAttachments: ['mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.02,
    minScale: 0.62,
    maxScale: 1.75,
    bodySegments: 3,
    modifiers: { physique: 5, health: 6, stamina: 5, agility: 5, leadership: 2 },
    unlocksSkill: 'Прямая осанка (бонус к оружию и стрельбе)',
    visualStyle: 'spine_humanoid',
  },

  // ================= EYES (6+ TYPES) =================
  {
    id: 'eyes_primitive',
    slot: 'eyes',
    name: 'Примитивные точки',
    description: 'Дешёвые глазки-точки: обзор всего 15 м, слабый прицел, но чутьё в ближнем бою.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['front', 'top'],
    defaultAttachment: 'front',
    defaultScale: 0.95,
    minScale: 0.75,
    maxScale: 1.3,
    eyeTrait: 'primitive',
    nightVision: 0.12,
    waterVision: 0.25,
    aimAccuracy: 0.28,
    modifiers: { visionRange: 15, meleeBase: 3, rangedBase: 1 },
    unlocksSkill: 'Ближнее чутьё (слабый обзор 15 м)',
    visualStyle: 'eyes_primitive',
  },
  {
    id: 'eyes_stalk',
    slot: 'eyes',
    name: 'Амфибийные круглые',
    description: 'Выразительные глаза амфибии (35 м): чётко видят сквозь воду и у берега.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['top', 'front'],
    defaultAttachment: 'top',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.4,
    eyeTrait: 'amphibian',
    nightVision: 0.42,
    waterVision: 0.92,
    aimAccuracy: 0.58,
    modifiers: { intellect: 2, visionRange: 35, rangedBase: 4, swimBonus: 1 },
    unlocksSkill: 'Ясное зрение под водой',
    visualStyle: 'eyes_stalk',
  },
  {
    id: 'eyes_wide',
    slot: 'eyes',
    name: 'Боковые панорамные',
    description: 'Широкий обзор 48 м: предупреждают об атаках врагов сбоку и со спины.',
    unlockedByDefault: false,
    dnaCost: 60,
    symmetric: true,
    allowedAttachments: ['sides', 'front'],
    defaultAttachment: 'sides',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.35,
    eyeTrait: 'panoramic',
    nightVision: 0.45,
    waterVision: 0.55,
    aimAccuracy: 0.62,
    modifiers: { agility: 2, visionRange: 48, rangedBase: 4 },
    unlocksSkill: 'Индикатор угрозы сбоку и сзади',
    visualStyle: 'eyes_wide',
  },
  {
    id: 'eyes_owl',
    slot: 'eyes',
    name: 'Ночные совиные',
    description: 'Крупные светочувствительные глаза (55 м): полностью убирают ночную мглу.',
    unlockedByDefault: false,
    dnaCost: 95,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['front', 'top'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.4,
    eyeTrait: 'nocturnal',
    nightVision: 0.96,
    waterVision: 0.5,
    aimAccuracy: 0.74,
    modifiers: { intellect: 3, visionRange: 58, rangedBase: 8 },
    unlocksSkill: 'Ночное зрение (почти без ночного тумана)',
    visualStyle: 'eyes_owl',
  },
  {
    id: 'eyes_human',
    slot: 'eyes',
    name: 'Человеческие глаза',
    description: 'Выразительные глаза с белой склерой, цветной радужкой, веками и бровями: высокий Интеллект и Лидерство.',
    unlockedByDefault: false,
    dnaCost: 130,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front', 'top'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.35,
    eyeTrait: 'predator',
    nightVision: 0.62,
    waterVision: 0.58,
    aimAccuracy: 0.86,
    modifiers: { intellect: 6, leadership: 4, visionRange: 72, rangedBase: 12 },
    unlocksSkill: 'Разумный взгляд (+Лидерство, точность и мимика)',
    visualStyle: 'eyes_human',
  },
  {
    id: 'eyes_predator_hawk',
    slot: 'eyes',
    name: 'Хищные фронтальные',
    description: 'Бинокулярный обзор 78 м: высокая точность бросков, длинная дуга прицела и подсветка целей.',
    unlockedByDefault: false,
    dnaCost: 155,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front', 'top'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.35,
    eyeTrait: 'predator',
    nightVision: 0.7,
    waterVision: 0.62,
    aimAccuracy: 0.9,
    modifiers: { intellect: 5, agility: 3, visionRange: 78, rangedBase: 14 },
    unlocksSkill: 'Подсветка целей и точный прицел',
    visualStyle: 'eyes_hawk',
  },
  {
    id: 'eyes_eagle_multi',
    slot: 'eyes',
    name: 'Орлиные многоглазые',
    description: 'Реликтовые многоглазые органы (130 м): минимальный туман, снайперский прицел и подсветка сквозь остров.',
    unlockedByDefault: false,
    dnaCost: 310,
    eraRequired: 3,
    guardedByBossId: 'abyssal_leviathan',
    guardedByBossName: 'Глубинный Левиафан',
    symmetric: true,
    allowedAttachments: ['top', 'front'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.85,
    maxScale: 1.4,
    eyeTrait: 'eagle',
    nightVision: 0.95,
    waterVision: 0.94,
    aimAccuracy: 0.99,
    modifiers: { intellect: 8, agility: 4, visionRange: 130, rangedBase: 22 },
    unlocksSkill: 'Орлиный взор (130+ м, подсветка всех ресурсов и врагов)',
    visualStyle: 'eyes_eagle_multi',
  },
  {
    id: 'eyes_sunglasses',
    slot: 'eyes',
    name: 'Очки затемнённые',
    description: 'Эпоха 5 (Наше время): стильные затемнённые тактические очки с антибликовым фильтром, дальним обзором 115 м и высокой точностью.',
    unlockedByDefault: false,
    dnaCost: 190,
    eraRequired: 5,
    symmetric: true,
    allowedAttachments: ['front', 'top'],
    defaultAttachment: 'front',
    defaultScale: 1.04,
    minScale: 0.82,
    maxScale: 1.38,
    eyeTrait: 'predator',
    nightVision: 0.84,
    waterVision: 0.8,
    aimAccuracy: 0.97,
    modifiers: { intellect: 7, leadership: 6, agility: 3, visionRange: 115, rangedBase: 20 },
    unlocksSkill: 'Антиблик и снайперский фокус (+Лидерство и точность)',
    visualStyle: 'eyes_sunglasses',
  },

  // ================= MOUTHS (6 TYPES) =================
  {
    id: 'mouth_herbivore_beak',
    slot: 'mouth',
    name: 'Мягкий рот травоядного',
    description: 'Травоядная диета: максимум пользы от фруктов и ускоренный сбор плодов.',
    unlockedByDefault: true,
    dnaCost: 0,
    diet: 'herbivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.3,
    modifiers: { health: 2, stamina: 3, leadership: 2, meleeBase: 5, harvestBonus: 0.35 },
    unlocksSkill: 'Быстрый сбор плодов (+35% пользы от фруктов)',
    visualStyle: 'mouth_herbivore',
  },
  {
    id: 'mouth_amphibian_fish',
    slot: 'mouth',
    name: 'Амфибийный рыбий рот',
    description: 'Всеядный рот с широким захватом: удобнее ловить рыбу на плаву, мягкий укус.',
    unlockedByDefault: false,
    dnaCost: 45,
    diet: 'omnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.3,
    modifiers: { agility: 2, stamina: 2, swimBonus: 3, meleeBase: 6, harvestBonus: 0.25 },
    unlocksSkill: 'Ловкая рыбалка (+радиус захвата рыбы)',
    visualStyle: 'mouth_amphibian_fish',
  },
  {
    id: 'mouth_omnivore_smile',
    slot: 'mouth',
    name: 'Всеядный клюв-пасть',
    description: 'Универсальное питание (фрукты и рыба/мясо), быстрые тычки и бонус к сбору.',
    unlockedByDefault: true,
    dnaCost: 0,
    diet: 'omnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.3,
    modifiers: { physique: 2, intellect: 1, leadership: 2, meleeBase: 8, harvestBonus: 0.2 },
    visualStyle: 'mouth_omnivore',
  },
  {
    id: 'mouth_carnivore_fangs',
    slot: 'mouth',
    name: 'Клыкастая пасть',
    description: 'Хищная диета: мощный укус и максимум энергии от мяса и пойманной рыбы.',
    unlockedByDefault: false,
    dnaCost: 55,
    diet: 'carnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { physique: 4, agility: 1, meleeBase: 13 },
    visualStyle: 'mouth_carnivore',
  },
  {
    id: 'mouth_long_jaws',
    slot: 'mouth',
    name: 'Удлинённые челюсти',
    description: 'Дальняя дистанция укуса и пробитие панцирей и брони врагов.',
    unlockedByDefault: false,
    dnaCost: 145,
    eraRequired: 1,
    diet: 'carnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.08,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { physique: 7, agility: 3, meleeBase: 20, biteRangeBonus: 0.8, armorPierce: 0.4 },
    unlocksSkill: 'Пробитие брони и удлинённый выпад',
    visualStyle: 'mouth_long_jaws',
  },
  {
    id: 'mouth_sapient_speech',
    slot: 'mouth',
    name: 'Разумный речевой рот',
    description: 'Развитый голосовой аппарат: сильный бонус к Интеллекту, Лидерству и дипломатии отряда.',
    unlockedByDefault: false,
    dnaCost: 220,
    eraRequired: 2,
    diet: 'omnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.3,
    modifiers: { intellect: 9, leadership: 8, meleeBase: 12, techBonus: 3 },
    unlocksSkill: 'Речь и командование (+Лидерство и ускорение эпох)',
    visualStyle: 'mouth_sapient',
  },
  {
    id: 'mouth_viper_fangs',
    slot: 'mouth',
    name: 'Ядовитые клыки гадюки',
    description: 'Изогнутые ядовитые клыки и раздвоенный язык: высокий шанс кровотечения и пробитие брони.',
    unlockedByDefault: false,
    dnaCost: 115,
    eraRequired: 1,
    diet: 'carnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { physique: 5, agility: 4, meleeBase: 18, bleedChance: 0.42, armorPierce: 0.2 },
    unlocksSkill: 'Ядовитый укус (+42% кровотечение и пробитие)',
    visualStyle: 'mouth_viper_fangs',
  },
  {
    id: 'mouth_tusked_boar',
    slot: 'mouth',
    name: 'Бивни кабана',
    description: 'Мощная всеядная морда с загнутыми вверх бивнями: сокрушительное отбрасывание и сбор плодов.',
    unlockedByDefault: false,
    dnaCost: 70,
    diet: 'omnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.02,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { physique: 4, health: 3, armor: 2, meleeBase: 11, knockbackBonus: 0.35, harvestBonus: 0.2 },
    unlocksSkill: 'Кабаний выпад (+отбрасывание и сбор)',
    visualStyle: 'mouth_tusked_boar',
  },
  {
    id: 'mouth_proboscis',
    slot: 'mouth',
    name: 'Хоботок-сифон',
    description: 'Гибкий травоядный хоботок для быстрого сбора плодов и питья из водоёмов с запасом.',
    unlockedByDefault: false,
    dnaCost: 80,
    diet: 'herbivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { stamina: 6, health: 4, swimBonus: 3, meleeBase: 7, harvestBonus: 0.55, biteRangeBonus: 0.45 },
    unlocksSkill: 'Дальний сбор (+55% пользы от фруктов)',
    visualStyle: 'mouth_proboscis',
  },
  {
    id: 'mouth_croc_jaws',
    slot: 'mouth',
    name: 'Крокодильи челюсти',
    description: 'Реликтовая челюсть высшего хищника морей: чудовищный укус, бронебойность и мощь в воде.',
    unlockedByDefault: false,
    dnaCost: 270,
    eraRequired: 3,
    guardedByBossId: 'reef_megalodon',
    guardedByBossName: 'Древний Мегалодон',
    diet: 'carnivore',
    symmetric: false,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.08,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { physique: 10, health: 6, swimBonus: 7, meleeBase: 26, biteRangeBonus: 0.85, armorPierce: 0.38 },
    unlocksSkill: 'Мёртвая хватка (+плавание, пробитие и сокрушающий укус)',
    visualStyle: 'mouth_croc_jaws',
  },

  // ================= EARS (6 TYPES) =================
  {
    id: 'ears_none',
    slot: 'ears',
    name: 'Без наружных ушей',
    description: 'Обтекаемая форма головы без выступающих ушей: минимальное сопротивление в воде.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['top', 'sides'],
    defaultAttachment: 'top',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.3,
    modifiers: { swimBonus: 1 },
    visualStyle: 'ears_none',
  },
  {
    id: 'ears_cat_pointed',
    slot: 'ears',
    name: 'Острые кошачьи уши',
    description: 'Чуткие треугольные уши хищника: повышают Ловкость, обзор и предупреждают об атаке со спины.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['top', 'sides'],
    defaultAttachment: 'top',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.4,
    nightVision: 0.14,
    modifiers: { agility: 3, visionRange: 6 },
    unlocksSkill: 'Чуткий слух (индикатор угроз со спины)',
    visualStyle: 'ears_cat_pointed',
  },
  {
    id: 'ears_wolf_tall',
    slot: 'ears',
    name: 'Волчьи стоячие уши',
    description: 'Высокие заострённые уши стайного зверя: усиливают Лидерство, обзор и реакцию в бою.',
    unlockedByDefault: false,
    dnaCost: 55,
    symmetric: true,
    allowedAttachments: ['top', 'sides'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.75,
    maxScale: 1.45,
    nightVision: 0.12,
    modifiers: { agility: 2, leadership: 2, visionRange: 8 },
    unlocksSkill: 'Слух стаи (+Лидерство и чутьё угроз)',
    visualStyle: 'ears_wolf_tall',
  },
  {
    id: 'ears_rabbit_long',
    slot: 'ears',
    name: 'Длинные заячьи уши',
    description: 'Высокие подвижные уши: отличное обнаружение врагов, прибавка к Ловкости и прыжкам.',
    unlockedByDefault: false,
    dnaCost: 65,
    symmetric: true,
    allowedAttachments: ['top', 'sides'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.75,
    maxScale: 1.5,
    modifiers: { agility: 4, stamina: 3, jumpBonus: 1.2, visionRange: 10 },
    unlocksSkill: 'Чуткий побег (+прыжок и обзор со спины)',
    visualStyle: 'ears_rabbit_long',
  },
  {
    id: 'ears_fin_frills',
    slot: 'ears',
    name: 'Плавниковые жаберные уши',
    description: 'Широкие перепончатые веера по бокам головы: улавливают колебания в воде и ускоряют плавание.',
    unlockedByDefault: false,
    dnaCost: 85,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['sides', 'top'],
    defaultAttachment: 'sides',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.45,
    waterVision: 0.34,
    modifiers: { stamina: 5, swimBonus: 7, visionRange: 8 },
    unlocksSkill: 'Гидроакустика (+34% ясность под водой и плавание)',
    visualStyle: 'ears_fin_frills',
  },
  {
    id: 'ears_bat_radar',
    slot: 'ears',
    name: 'Эхолокационные уши',
    description: 'Крупные локаторы летучей мыши: мощное ночное зрение, +24 м к дальности обзора и +Интеллект.',
    unlockedByDefault: false,
    dnaCost: 160,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['top', 'sides'],
    defaultAttachment: 'top',
    defaultScale: 1.08,
    minScale: 0.8,
    maxScale: 1.5,
    nightVision: 0.42,
    modifiers: { intellect: 5, agility: 5, visionRange: 24 },
    unlocksSkill: 'Эхолокация (+24 м обзора и +42% ночное зрение)',
    visualStyle: 'ears_bat_radar',
  },

  // ================= ARMS / HANDS (6 TYPES) =================
  {
    id: 'arms_broad_fins',
    slot: 'arms',
    name: 'Культи-плавники',
    description: 'Наследие рыбного этапа: сильный прирост к плаванию, но слабее бой и броски.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.4,
    modifiers: { agility: 3, stamina: 2, swimBonus: 6, meleeBase: 2, rangedBase: 1 },
    visualStyle: 'arms_broad_fins',
  },
  {
    id: 'arms_clawed_fins',
    slot: 'arms',
    name: 'Стартовые лапки',
    description: 'Надёжные лапки амфибии: базовый сбор, броски камней и удержание палки.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.4,
    modifiers: { physique: 2, agility: 3, swimBonus: 2, meleeBase: 5, rangedBase: 4 },
    visualStyle: 'arms_clawed_fins',
  },
  {
    id: 'arms_long_grab',
    slot: 'arms',
    name: 'Длинные хваткие руки',
    description: 'Увеличивают дальность броска, дистанцию удара и удобство обращения с оружием.',
    unlockedByDefault: false,
    dnaCost: 90,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.4,
    modifiers: { agility: 5, physique: 3, meleeBase: 9, rangedBase: 12, biteRangeBonus: 0.65 },
    unlocksSkill: 'Дальний замах (+дистанция удара и броска)',
    visualStyle: 'arms_long_grab',
  },
  {
    id: 'arms_razor_claws',
    slot: 'arms',
    name: 'Когтистые хищные лапы',
    description: 'Острые серповидные когти: высокий урон и скорость комбо, шанс кровотечения.',
    unlockedByDefault: false,
    dnaCost: 135,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { physique: 7, agility: 6, meleeBase: 19, bleedChance: 0.42 },
    unlocksSkill: 'Кровотечение (42% шанс доп. урона по времени)',
    visualStyle: 'arms_razor_claws',
  },
  {
    id: 'arms_heavy_fists',
    slot: 'arms',
    name: 'Тяжёлые мощные кулаки',
    description: 'Массивные руки-молоты: огромный запас HP и брони, сокрушительное отбрасывание и природный блок.',
    unlockedByDefault: false,
    dnaCost: 220,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.1,
    minScale: 0.85,
    maxScale: 1.45,
    modifiers: { physique: 12, health: 8, armor: 10, meleeBase: 23, knockbackBonus: 0.8, blockBonus: 0.3 },
    unlocksSkill: 'Мощное отбрасывание и броня рук',
    visualStyle: 'arms_heavy_fists',
  },
  {
    id: 'arms_dexterous_hands',
    slot: 'arms',
    name: 'Разумные многопалые кисти',
    description: 'Точные умелые кисти: лучшая меткость стрельбы и ускорение крафта и развития эпох.',
    unlockedByDefault: false,
    dnaCost: 260,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { intellect: 8, agility: 7, leadership: 4, rangedBase: 20, meleeBase: 12, techBonus: 3 },
    unlocksSkill: 'Мастер оружия (+точность и ускорение эпох)',
    visualStyle: 'arms_dexterous',
  },
  {
    id: 'arms_humanoid_tool',
    slot: 'arms',
    name: 'Плечевые руки воина (Эпоха 2+)',
    description: 'Развитые человекоподобные руки: идеальны для лука, щита, копья и клинка.',
    unlockedByDefault: false,
    dnaCost: 115,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.4,
    modifiers: { physique: 6, agility: 6, leadership: 2, meleeBase: 13, rangedBase: 14 },
    unlocksSkill: 'Хват оружия (уверенное владение ближним и дальним боем)',
    visualStyle: 'arms_humanoid',
  },
  {
    id: 'arms_webbed_palms',
    slot: 'arms',
    name: 'Перепончатые ладони',
    description: 'Широкие кисти с растопыренными пальцами и перепонками: сильный гребок в воде и ловкий бросок.',
    unlockedByDefault: false,
    dnaCost: 60,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.4,
    modifiers: { agility: 4, stamina: 3, swimBonus: 5, meleeBase: 5, rangedBase: 6, harvestBonus: 0.15 },
    unlocksSkill: 'Мощный гребок (+плавание и сбор в воде)',
    visualStyle: 'arms_webbed_palms',
  },
  {
    id: 'arms_pincer_claws',
    slot: 'arms',
    name: 'Клешни-дробилки',
    description: 'Хитиновые предплечья с массивными зазубренными клешнями: броня и пробитие панцирей.',
    unlockedByDefault: false,
    dnaCost: 130,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.06,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { physique: 8, armor: 9, meleeBase: 18, armorPierce: 0.35, swimBonus: 3 },
    unlocksSkill: 'Сокрушающий зажим (+броня и пробитие брони)',
    visualStyle: 'arms_pincer',
  },
  {
    id: 'arms_mantis_blades',
    slot: 'arms',
    name: 'Клинки богомола',
    description: 'Складные элитные руки-косы с зазубренными лезвиями: молниеносные смертельные удары.',
    unlockedByDefault: false,
    dnaCost: 245,
    eraRequired: 3,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { agility: 10, physique: 6, meleeBase: 25, bleedChance: 0.55, biteRangeBonus: 0.65 },
    unlocksSkill: 'Серия лезвий (55% кровотечение и длинный удар)',
    visualStyle: 'arms_mantis',
  },
  {
    id: 'arms_bear_paws',
    slot: 'arms',
    name: 'Медвежьи лапы-ладони',
    description: 'Мощные широкие ладони с крупными подушечками и пятью изогнутыми когтями.',
    unlockedByDefault: false,
    dnaCost: 110,
    symmetric: true,
    allowedAttachments: ['front', 'mid'],
    defaultAttachment: 'front',
    defaultScale: 1.08,
    minScale: 0.82,
    maxScale: 1.45,
    modifiers: { physique: 8, health: 6, armor: 5, meleeBase: 16, knockbackBonus: 0.55 },
    unlocksSkill: 'Сокрушительный замах (+HP и отбрасывание)',
    visualStyle: 'arms_bear_paws',
  },

  // ================= HANDS / CLAWS / PALMS (8 DISTINCT TYPES) =================
  {
    id: 'hands_amphibian_palms',
    slot: 'hands',
    name: 'Пальчатые ладошки',
    description: 'Гибкие стартовые кисти с 3 пальцами: ускоряют сбор ресурсов и уверенно держат камни.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.45,
    modifiers: { agility: 2, stamina: 1, meleeBase: 2, rangedBase: 2, harvestBonus: 0.15 },
    unlocksSkill: 'Базовый хват (+15% к сбору ресурсов)',
    visualStyle: 'hands_amphibian_palms',
  },
  {
    id: 'hands_webbed_flippers',
    slot: 'hands',
    name: 'Перепончатые кисти',
    description: 'Широкие ладони с плавательными перепонками: сильный гребок в воде, выносливость и добыча рыбы.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.45,
    modifiers: { stamina: 3, agility: 2, swimBonus: 6, rangedBase: 2, harvestBonus: 0.2 },
    unlocksSkill: 'Гидрогребок (+6 плавание и +20% сбор)',
    visualStyle: 'hands_webbed_flippers',
  },
  {
    id: 'hands_bear_paws',
    slot: 'hands',
    name: 'Когтистые медвежьи лапы',
    description: 'Широкие мясистые ладони с 5 толстыми когтями: мощный бонус к здоровью, броне и отбрасыванию.',
    unlockedByDefault: false,
    dnaCost: 95,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.5,
    modifiers: { physique: 5, health: 5, armor: 4, meleeBase: 9, knockbackBonus: 0.4 },
    unlocksSkill: 'Тяжёлая лапа (+Здоровье, броня и отбрасывание)',
    visualStyle: 'hands_bear_paws',
  },
  {
    id: 'hands_razor_claws',
    slot: 'hands',
    name: 'Бритвенные хищные когти',
    description: 'Длинные изогнутые серповидные когти: высокий урон ближнего боя, ловкость и кровотечение.',
    unlockedByDefault: false,
    dnaCost: 120,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.5,
    modifiers: { agility: 5, physique: 3, meleeBase: 13, bleedChance: 0.38 },
    unlocksSkill: 'Рваные раны (+38% кровотечение и +13 урон)',
    visualStyle: 'hands_razor_claws',
  },
  {
    id: 'hands_artisan_fingers',
    slot: 'hands',
    name: 'Ловкие пальцы мастера',
    description: 'Развитые пятипалые кисти с противопоставленным пальцем: +Интеллект, Лидерство, меткость и ускорение эпох.',
    unlockedByDefault: false,
    dnaCost: 145,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.0,
    minScale: 0.78,
    maxScale: 1.4,
    modifiers: { intellect: 7, leadership: 4, agility: 3, rangedBase: 12, harvestBonus: 0.35, techBonus: 3 },
    unlocksSkill: 'Тонкая моторика (+Интеллект, +35% сбор, ускорение эпох)',
    visualStyle: 'hands_artisan_fingers',
  },
  {
    id: 'hands_pincer_claws',
    slot: 'hands',
    name: 'Хитиновые клешни',
    description: 'Двухстворчатые зазубренные клешни: сокрушают броню врагов, добавляют защиту и усиленный блок.',
    unlockedByDefault: false,
    dnaCost: 155,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.06,
    minScale: 0.8,
    maxScale: 1.5,
    modifiers: { physique: 6, armor: 8, meleeBase: 12, armorPierce: 0.35, blockBonus: 0.18 },
    unlocksSkill: 'Стальной зажим (+35% пробитие брони и +18% блок)',
    visualStyle: 'hands_pincer_claws',
  },
  {
    id: 'hands_heavy_knuckles',
    slot: 'hands',
    name: 'Костяные кастеты-кулаки',
    description: 'Бронированные ударные кулаки: максимум телосложения, защиты и природного блока в ближнем бою.',
    unlockedByDefault: false,
    dnaCost: 190,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.08,
    minScale: 0.82,
    maxScale: 1.5,
    modifiers: { physique: 8, health: 6, armor: 9, meleeBase: 15, knockbackBonus: 0.55, blockBonus: 0.28 },
    unlocksSkill: 'Каменный кулак (+9 броня, +28% блок и отбрасывание)',
    visualStyle: 'hands_heavy_knuckles',
  },
  {
    id: 'hands_mantis_blades',
    slot: 'hands',
    name: 'Лезвия богомола',
    description: 'Складные зазубренные косы на запястьях: максимальный ближний урон, дальность замаха и кровотечение.',
    unlockedByDefault: false,
    dnaCost: 230,
    eraRequired: 3,
    symmetric: true,
    allowedAttachments: ['front'],
    defaultAttachment: 'front',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.5,
    modifiers: { agility: 8, physique: 5, meleeBase: 18, bleedChance: 0.48, biteRangeBonus: 0.45 },
    unlocksSkill: 'Смертельные клинки (+48% кровотечение и длинный замах)',
    visualStyle: 'hands_mantis_blades',
  },

  // ================= LEGS (6 TYPES) =================
  {
    id: 'legs_webbed_hopper',
    slot: 'legs',
    name: 'Короткие перепончатые',
    description: 'Перепончатые лапы: ускоряют плавание и ныряние, но шаг по суше чуть скромнее.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.4,
    modifiers: { agility: 2, stamina: 3, swimBonus: 5 },
    visualStyle: 'legs_webbed',
  },
  {
    id: 'legs_sturdy',
    slot: 'legs',
    name: 'Базовые ходильные',
    description: 'Сбалансированные ноги для уверенного бега по пляжу и зелёным холмам.',
    unlockedByDefault: false,
    dnaCost: 50,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.4,
    modifiers: { physique: 3, agility: 4, health: 2, stamina: 3 },
    visualStyle: 'legs_sturdy',
  },
  {
    id: 'legs_sprinter',
    slot: 'legs',
    name: 'Длинные беговые',
    description: 'Высокие поджарые ноги: максимальная скорость спринта и экономный расход выносливости.',
    unlockedByDefault: false,
    dnaCost: 110,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.05,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { agility: 10, stamina: 7, sprintEfficiency: 0.42 },
    unlocksSkill: 'Спринтер (-42% траты выносливости на бег)',
    visualStyle: 'legs_sprinter',
  },
  {
    id: 'legs_leaper',
    slot: 'legs',
    name: 'Прыгучие лапы',
    description: 'Пружинистые задние лапы: высокие и дальние прыжки, быстрый рывок-уклонение.',
    unlockedByDefault: false,
    dnaCost: 125,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.05,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { agility: 9, stamina: 6, jumpBonus: 4.2 },
    unlocksSkill: 'Мощный прыжок (+высота и дальность)',
    visualStyle: 'legs_leaper',
  },
  {
    id: 'legs_pillar',
    slot: 'legs',
    name: 'Массивные опорные',
    description: 'Тяжёлые колоннообразные ноги: огромный запас HP, брони и защита от отбрасывания в бою.',
    unlockedByDefault: false,
    dnaCost: 175,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.1,
    minScale: 0.85,
    maxScale: 1.45,
    modifiers: { physique: 10, health: 12, armor: 10, agility: -1, blockBonus: 0.25 },
    unlocksSkill: 'Несокрушимая стойка (+HP и защита от отбрасывания)',
    visualStyle: 'legs_pillar',
  },
  {
    id: 'legs_climber',
    slot: 'legs',
    name: 'Цепкие многосуставные',
    description: 'Суставчатые когтистые ноги: не теряют скорость на крутых склонах и повышают устойчивость.',
    unlockedByDefault: false,
    dnaCost: 210,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { agility: 9, stamina: 8, physique: 5, slopeStability: 1.0 },
    unlocksSkill: 'Скалолаз (полная скорость на крутых холмах)',
    visualStyle: 'legs_climber',
  },
  {
    id: 'legs_bipedal_stride',
    slot: 'legs',
    name: 'Двуногие шаговые (Эпоха 2+)',
    description: 'Прямые двуногие ноги: высокий рост, уверенная походка и баланс с оружием в руках.',
    unlockedByDefault: false,
    dnaCost: 110,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['rear', 'mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { agility: 7, stamina: 8, physique: 5, health: 5 },
    unlocksSkill: 'Двуногий шаг (выносливый марш и устойчивость)',
    visualStyle: 'legs_bipedal',
  },

  // ================= WINGS (5 TYPES — ALL ERA-GATED, ZERO FREE IN ERA 0) =================
  {
    id: 'wings_membrane',
    slot: 'wings',
    name: 'Кожистые перепонки',
    description: 'Лёгкие боковые перепонки (Эпоха 1+): короткое планирование при удержании Пробела в воздухе.',
    unlockedByDefault: false,
    dnaCost: 85,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['mid', 'top'],
    defaultAttachment: 'mid',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.4,
    wingType: 'membrane',
    wingLift: 0.65,
    modifiers: { agility: 2, stamina: 1 },
    unlocksSkill: 'Планирование (удерживайте Пробел в воздухе)',
    visualStyle: 'wings_membrane',
  },
  {
    id: 'wings_feathered_small',
    slot: 'wings',
    name: 'Малые пернатые',
    description: 'Перьевые крылья (Эпоха 2+): дают двойной прыжок в воздухе и плавное управляемое планирование.',
    unlockedByDefault: false,
    dnaCost: 145,
    eraRequired: 2,
    symmetric: true,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.4,
    wingType: 'feathered',
    wingLift: 1.15,
    modifiers: { agility: 6, stamina: 4, jumpBonus: 1.8 },
    unlocksSkill: 'Двойной прыжок и плавное планирование',
    visualStyle: 'wings_feathered',
  },
  {
    id: 'wings_eagle',
    slot: 'wings',
    name: 'Широкие орлиные',
    description: 'Трофей Лесного Хранителя (Эпоха 3+): размашистые крылья для настоящего набора высоты и парения.',
    unlockedByDefault: false,
    dnaCost: 270,
    eraRequired: 3,
    guardedByBossId: 'forest_golem',
    guardedByBossName: 'Лесной Хранитель-Голем',
    symmetric: true,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.1,
    minScale: 0.85,
    maxScale: 1.45,
    wingType: 'eagle',
    wingLift: 1.95,
    modifiers: { agility: 10, stamina: 8, visionRange: 18 },
    unlocksSkill: 'Настоящий полёт и набор высоты (Пробел)',
    visualStyle: 'wings_eagle',
  },
  {
    id: 'wings_dragon',
    slot: 'wings',
    name: 'Перепончатые драконьи',
    description: 'Легендарный трофей Вулканического Колосса (Эпоха 4+): чудовищная подъёмная тяга, броня и сила в воздухе.',
    unlockedByDefault: false,
    dnaCost: 390,
    eraRequired: 4,
    guardedByBossId: 'volcanic_colossus',
    guardedByBossName: 'Вулканический Колосс',
    symmetric: true,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.15,
    minScale: 0.85,
    maxScale: 1.5,
    wingType: 'dragon',
    wingLift: 2.65,
    modifiers: { physique: 9, agility: 8, stamina: 9, armor: 6, leadership: 4 },
    unlocksSkill: 'Тяжёлый полёт дракона (максимальная тяга для массивных тел)',
    visualStyle: 'wings_dragon',
  },
  {
    id: 'wings_dragonfly',
    slot: 'wings',
    name: 'Стрекозиные крылья',
    description: 'Четыре переливчатых элитных крыла (Эпоха 3+): зависание на месте в воздухе и резкие воздушные рывки.',
    unlockedByDefault: false,
    dnaCost: 320,
    eraRequired: 3,
    symmetric: true,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.4,
    wingType: 'dragonfly',
    wingLift: 2.15,
    modifiers: { agility: 13, stamina: 8, sprintEfficiency: 0.3 },
    unlocksSkill: 'Зависание в воздухе и воздушный рывок (Shift)',
    visualStyle: 'wings_dragonfly',
  },

  // ================= TAILS (6 TYPES, INCLUDING TAILLESS) =================
  {
    id: 'tail_none',
    slot: 'tail',
    name: 'Без хвоста',
    description: 'Компактный бесхвостый силуэт: облегчает тело, ускоряет спринт, прыжки и уклонения в бою.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.2,
    modifiers: { agility: 5, stamina: 3, intellect: 1, sprintEfficiency: 0.16, jumpBonus: 0.9 },
    unlocksSkill: 'Лёгкий баланс (−масса тела, +16% спринт и манёвренность)',
    visualStyle: 'tail_none',
  },
  {
    id: 'tail_fish_fan',
    slot: 'tail',
    name: 'Рыбий плавниковый хвост',
    description: 'Широкий веерный плавник: максимальная скорость плавания и лёгкий баланс.',
    unlockedByDefault: true,
    dnaCost: 0,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.45,
    modifiers: { agility: 3, stamina: 2, swimBonus: 6 },
    visualStyle: 'tail_fish_fan',
  },
  {
    id: 'tail_amphibian_whip',
    slot: 'tail',
    name: 'Балансирующий хвост',
    description: 'Длинный гибкий хвост: повышает Ловкость, устойчивость в прыжках и полёте.',
    unlockedByDefault: false,
    dnaCost: 55,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.0,
    minScale: 0.75,
    maxScale: 1.45,
    modifiers: { agility: 5, stamina: 3, swimBonus: 3, slopeStability: 0.5 },
    visualStyle: 'tail_whip',
  },
  {
    id: 'tail_fluffy_plume',
    slot: 'tail',
    name: 'Пушистый хвост-веер',
    description: 'Пышный многослойный хвост (Эпоха 1+): ускоряет бег, улучшает прыжки и повышает обаяние вожака.',
    unlockedByDefault: false,
    dnaCost: 95,
    eraRequired: 1,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.05,
    minScale: 0.75,
    maxScale: 1.5,
    modifiers: { agility: 7, stamina: 5, leadership: 3, jumpBonus: 1.4, slopeStability: 0.45 },
    unlocksSkill: 'Пушистый баланс (+прыжок, ловкость и лидерство)',
    visualStyle: 'tail_fluffy_plume',
  },
  {
    id: 'tail_spiked_club',
    slot: 'tail',
    name: 'Шипастый боевой хвост',
    description: 'Тяжёлый хвост с костяными шипами: заметно усиливает ближний бой, отбрасывание и броню.',
    unlockedByDefault: false,
    dnaCost: 140,
    eraRequired: 2,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.05,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { physique: 8, health: 6, armor: 6, meleeBase: 15, knockbackBonus: 0.55 },
    unlocksSkill: 'Ударный противовес (+ближний урон и отбрасывание)',
    visualStyle: 'tail_spiked',
  },
  {
    id: 'tail_scorpion_stinger',
    slot: 'tail',
    name: 'Хвост скорпиона с жалом',
    description: 'Бронированный членистый хвост, загнутый вверх со светящимся ядовитым жалом (Эпоха 3+).',
    unlockedByDefault: false,
    dnaCost: 215,
    eraRequired: 3,
    symmetric: false,
    allowedAttachments: ['rear'],
    defaultAttachment: 'rear',
    defaultScale: 1.06,
    minScale: 0.8,
    maxScale: 1.45,
    modifiers: { physique: 7, agility: 6, armor: 7, meleeBase: 20, bleedChance: 0.45, armorPierce: 0.25 },
    unlocksSkill: 'Удар жалом (+45% ядовитое кровотечение и пробитие)',
    visualStyle: 'tail_scorpion_stinger',
  },

  // ================= SPECIAL (ARMOR, JETPACK, GILLS, HORNS, BRAIN CREST) =================
  {
    id: 'special_gills_frill',
    slot: 'special',
    name: 'Жаберные веера',
    description: 'Наружные жабры для долгого подводного плавания и быстрого отдыха в воде.',
    unlockedByDefault: false,
    dnaCost: 85,
    symmetric: true,
    allowedAttachments: ['sides', 'front'],
    defaultAttachment: 'sides',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { stamina: 7, health: 5, swimBonus: 8 },
    unlocksSkill: 'Подводное дыхание (+регенерация в воде)',
    visualStyle: 'special_gills',
  },
  {
    id: 'special_shell_armor',
    slot: 'special',
    name: 'Панцирь и костяная чешуя',
    description: 'Трофей Древнего Кракена-Краба (Эпоха 2+): толстейшие пластины, огромный запас HP, брони и блока.',
    unlockedByDefault: false,
    dnaCost: 260,
    eraRequired: 2,
    guardedByBossId: 'kraken_crab',
    guardedByBossName: 'Древний Кракен-Краб',
    symmetric: false,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { health: 15, physique: 7, armor: 22, agility: -1, blockBonus: 0.28 },
    unlocksSkill: 'Панцирная защита (-30% урона и усиленный блок)',
    visualStyle: 'special_shell',
  },
  {
    id: 'special_ram_horns',
    slot: 'special',
    name: 'Таранные рога и шипы',
    description: 'Изогнутые костяные рога: мощный прирост к Телосложению, броне и урону таранного удара.',
    unlockedByDefault: false,
    dnaCost: 165,
    eraRequired: 1,
    symmetric: true,
    allowedAttachments: ['top', 'front'],
    defaultAttachment: 'top',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.4,
    modifiers: { physique: 9, health: 7, armor: 7, leadership: 3, meleeBase: 14 },
    unlocksSkill: 'Таранный натиск (+урон и отбрасывание)',
    visualStyle: 'special_horns',
  },
  {
    id: 'special_brain_crest',
    slot: 'special',
    name: 'Гребень и большой мозг',
    description: 'Резко повышает Интеллект, Лидерство и технологический порог для перехода в новые эпохи.',
    unlockedByDefault: false,
    dnaCost: 275,
    eraRequired: 2,
    symmetric: false,
    allowedAttachments: ['top', 'front'],
    defaultAttachment: 'top',
    defaultScale: 1.0,
    minScale: 0.8,
    maxScale: 1.35,
    modifiers: { intellect: 12, leadership: 9, techBonus: 5 },
    unlocksSkill: 'Разум вожака (+отряд и +5 к технологиям эпох)',
    visualStyle: 'special_crest',
  },
  {
    id: 'special_knight_plate',
    slot: 'special',
    name: 'Стальные латы',
    description: 'Тяжёлый кованый нагрудник и наплечники (Эпоха 4+): колоссальная защита, запас здоровья и мощь в ближнем бою.',
    unlockedByDefault: false,
    dnaCost: 310,
    eraRequired: 4,
    symmetric: false,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.04,
    minScale: 0.85,
    maxScale: 1.4,
    modifiers: { armor: 28, health: 18, physique: 8, agility: -1, blockBonus: 0.34, knockbackBonus: 0.25 },
    unlocksSkill: 'Стальной бастион (+28 брони, +34% к блоку и стойкость)',
    visualStyle: 'special_knight_plate',
  },
  {
    id: 'special_tactical_vest',
    slot: 'special',
    name: 'Тактический бронежилет',
    description: 'Современная кевларовая разгрузка с керамическими плитами (Эпоха 5): максимум брони без потери скорости и точность стрельбы.',
    unlockedByDefault: false,
    dnaCost: 390,
    eraRequired: 5,
    symmetric: false,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'mid',
    defaultScale: 1.02,
    minScale: 0.85,
    maxScale: 1.38,
    modifiers: { armor: 32, health: 22, stamina: 8, agility: 4, rangedBase: 14, blockBonus: 0.3 },
    unlocksSkill: 'Кевларовые плиты (+32 брони, +14 к стрельбе и мобильность)',
    visualStyle: 'special_tactical_vest',
  },
  {
    id: 'special_jetpack',
    slot: 'special',
    name: 'Реактивный ранец (Джетпак)',
    description: 'Бронированный ранец Эпохи Будущего (Эпоха 6): мощные реактивные сопла позволяют летать и зависать почти вдвое дольше крыльев!',
    unlockedByDefault: false,
    dnaCost: 460,
    eraRequired: 6,
    symmetric: false,
    allowedAttachments: ['top', 'mid'],
    defaultAttachment: 'top',
    defaultScale: 1.05,
    minScale: 0.85,
    maxScale: 1.4,
    wingType: 'jetpack',
    wingLift: 3.1,
    modifiers: { stamina: 12, agility: 10, armor: 14, intellect: 6, techBonus: 4 },
    unlocksSkill: 'Реактивный полёт и зависание (−45% расход энергии в воздухе)',
    visualStyle: 'special_jetpack',
  },
];

// Backward-compatibility alias map for old saves
export const LEGACY_PART_ID_MAP: Record<string, string> = {
  special_glider_wings: 'wings_membrane',
  mouth_venom_jaws: 'mouth_long_jaws',
};

export const PARTS_BY_ID: Record<string, PartDefinition> = Object.fromEntries(
  PARTS_CATALOG.map((p) => [p.id, p])
);

export const WEAPONS_CATALOG: WeaponDefinition[] = [
  // Melee evolution tree (Eras 0 -> 5) — unhurried early swings, faster with higher eras & Agility
  {
    id: 'melee_claws',
    category: 'melee',
    name: 'Когти и укус',
    eraRequired: 0,
    dnaCost: 0,
    damage: 6,
    range: 2.9,
    coneDeg: 95,
    cooldown: 0.82,
    staminaCost: 7,
    description: 'Природное 3-ударное комбо лапами и пастью.',
  },
  {
    id: 'melee_stick',
    category: 'melee',
    name: 'Палка / Дубина',
    eraRequired: 1,
    dnaCost: 0,
    damage: 9,
    range: 3.4,
    coneDeg: 100,
    cooldown: 0.88,
    staminaCost: 9,
    description: 'Племенная дубина с широким замахом и отбрасыванием.',
  },
  {
    id: 'melee_spear',
    category: 'melee',
    name: 'Каменное копьё',
    eraRequired: 2,
    dnaCost: 0,
    damage: 13,
    range: 4.1,
    coneDeg: 85,
    cooldown: 0.86,
    staminaCost: 10,
    description: 'Деревенское копьё с длинной дистанцией выпада.',
  },
  {
    id: 'melee_sword',
    category: 'melee',
    name: 'Кованый меч',
    eraRequired: 3,
    dnaCost: 0,
    damage: 18,
    range: 3.8,
    coneDeg: 108,
    cooldown: 0.72,
    staminaCost: 10,
    description: 'Сбалансированный стальной меч кузнецов городка.',
  },
  {
    id: 'melee_saber',
    category: 'melee',
    name: 'Офицерская сабля',
    eraRequired: 4,
    dnaCost: 0,
    damage: 24,
    range: 3.9,
    coneDeg: 112,
    cooldown: 0.64,
    staminaCost: 9,
    description: 'Быстрый изогнутый клинок Эпохи Крепости.',
  },
  {
    id: 'melee_tactical_knife',
    category: 'melee',
    name: 'Тактический нож',
    eraRequired: 5,
    dnaCost: 0,
    damage: 34,
    range: 4.1,
    coneDeg: 116,
    cooldown: 0.48,
    staminaCost: 7,
    description: 'Современный боевой нож Эпохи 5 из матовой стали с серрейтором: молниеносные удары.',
  },
  {
    id: 'melee_energy_blade',
    category: 'melee',
    name: 'Энергоклинок',
    eraRequired: 6,
    dnaCost: 0,
    damage: 44,
    range: 4.4,
    coneDeg: 120,
    cooldown: 0.5,
    staminaCost: 7,
    description: 'Плазменный клинок Эпохи Будущего (Эпоха 6): прорезает любую броню.',
  },

  // Ranged evolution tree (Eras 0 -> 6) — +20% faster projectile flight across all eras so targets struggle to dodge
  {
    id: 'ranged_stone',
    category: 'ranged',
    name: 'Камень / Праща',
    eraRequired: 0,
    dnaCost: 0,
    damage: 7,
    range: 26,
    cooldown: 1.2,
    staminaCost: 8,
    projectileSpeed: 18.6,
    projectileStyle: 'stone',
    description: 'Прицельный бросок подобранным береговым камнем.',
  },
  {
    id: 'ranged_javelin',
    category: 'ranged',
    name: 'Метательный дротик',
    eraRequired: 1,
    dnaCost: 0,
    damage: 11,
    range: 34,
    cooldown: 1.28,
    staminaCost: 10,
    projectileSpeed: 22.2,
    projectileStyle: 'javelin',
    description: 'Охотничий дротик племени с настильной траекторией.',
  },
  {
    id: 'ranged_bow',
    category: 'ranged',
    name: 'Лук и стрелы',
    eraRequired: 2,
    dnaCost: 0,
    damage: 16,
    range: 48,
    cooldown: 1.12,
    staminaCost: 9,
    projectileSpeed: 27.6,
    projectileStyle: 'arrow',
    description: 'Деревенский деревянный лук с высокой точностью и дальностью.',
  },
  {
    id: 'ranged_crossbow',
    category: 'ranged',
    name: 'Арбалетный болт',
    eraRequired: 3,
    dnaCost: 0,
    damage: 22,
    range: 58,
    cooldown: 1.3,
    staminaCost: 8,
    projectileSpeed: 34.8,
    projectileStyle: 'bolt',
    description: 'Тяжёлый стальной арбалет, пробивающий любую шкуру.',
  },
  {
    id: 'ranged_musket',
    category: 'ranged',
    name: 'Кремнёвый мушкет',
    eraRequired: 4,
    dnaCost: 0,
    damage: 29,
    range: 72,
    cooldown: 1.44,
    staminaCost: 6,
    projectileSpeed: 46.8,
    projectileStyle: 'bullet',
    description: 'Пороховое ружьё гарнизона крепости.',
  },
  {
    id: 'ranged_sniper',
    category: 'ranged',
    name: 'Снайперская винтовка',
    eraRequired: 5,
    dnaCost: 0,
    damage: 44,
    range: 115,
    cooldown: 1.05,
    staminaCost: 5,
    projectileSpeed: 74.0,
    projectileStyle: 'bullet',
    description: 'Современная снайперская винтовка Эпохи 5 с оптическим прицелом и пробивным уроном.',
  },
  {
    id: 'ranged_plasma',
    category: 'ranged',
    name: 'Энерговинтовка',
    eraRequired: 6,
    dnaCost: 0,
    damage: 56,
    range: 125,
    cooldown: 0.78,
    staminaCost: 5,
    projectileSpeed: 78.0,
    projectileStyle: 'plasma',
    description: 'Сфокусированный плазменный импульс Эпохи Будущего (Эпоха 6): максимальная мощь и дальность.',
  },
];

export const WEAPONS_BY_ID: Record<string, WeaponDefinition> = Object.fromEntries(
  WEAPONS_CATALOG.map((w) => [w.id, w])
);

export function getDefaultUnlockedPartIds(): string[] {
  return PARTS_CATALOG.filter((p) => p.unlockedByDefault).map((p) => p.id);
}

// ================= INTERNAL ORGANS (4 STAGE-1 + 8 NEW MOSTLY-HIDDEN LAND ORGANS = 12 TOTAL) =================

export type InternalOrganId =
  | 'organ_regen_gland'
  | 'organ_chloroplast'
  | 'organ_bio_heart'
  | 'organ_air_sac'
  | 'organ_venom_sac'
  | 'organ_iron_stomach'
  | 'organ_adrenal_gland'
  | 'organ_water_reservoir'
  | 'organ_neural_cortex'
  | 'organ_hollow_bones'
  | 'organ_blubber_layer'
  | 'organ_pheromone_gland';

export interface InternalOrganDefinition {
  id: InternalOrganId;
  name: string;
  description: string;
  effectSummary: string;
  dnaCost: number;
  unlockedByDefault: boolean;
  stage1Origin?: boolean;
  eraRequired?: EraIndex;
  category: 'vital' | 'metabolism' | 'combat' | 'adaptation';
}

export const MAX_EQUIPPED_INTERNAL_ORGANS = 5;

/** Era-scaled internal organ slot capacity: starts at 2 in Era 0, grows to 5 by Era 5! */
export const INTERNAL_ORGAN_LIMIT_BY_ERA: Record<EraIndex, number> = {
  0: 2,
  1: 3,
  2: 3,
  3: 4,
  4: 4,
  5: 5,
  6: 5,
};

export function getMaxInternalOrgansForEra(eraIndex: EraIndex): number {
  return INTERNAL_ORGAN_LIMIT_BY_ERA[eraIndex] ?? 2;
}

/** Normalized local placement inside the torso for the Editor-only 3D organ visualizer (-1..+1 per axis). */
export interface OrganPlacement {
  x: number; // left (-) .. right (+)
  y: number; // belly (-) .. spine (+)
  z: number; // rear (-) .. chest/head (+)
}

export const DEFAULT_ORGAN_PLACEMENTS: Record<InternalOrganId, OrganPlacement> = {
  organ_bio_heart: { x: 0.14, y: 0.14, z: 0.36 },
  organ_air_sac: { x: -0.18, y: 0.22, z: 0.24 },
  organ_iron_stomach: { x: 0.0, y: -0.16, z: -0.04 },
  organ_regen_gland: { x: 0.24, y: 0.04, z: -0.12 },
  organ_chloroplast: { x: 0.0, y: 0.38, z: 0.06 },
  organ_venom_sac: { x: -0.24, y: -0.06, z: 0.42 },
  organ_adrenal_gland: { x: 0.22, y: 0.2, z: -0.28 },
  organ_water_reservoir: { x: -0.22, y: -0.18, z: -0.24 },
  organ_neural_cortex: { x: 0.0, y: 0.44, z: 0.62 },
  organ_hollow_bones: { x: 0.0, y: 0.28, z: -0.16 },
  organ_blubber_layer: { x: 0.0, y: -0.34, z: 0.02 },
  organ_pheromone_gland: { x: 0.0, y: 0.12, z: -0.44 },
};

export function normalizeOrganPlacements(
  raw: unknown
): Partial<Record<InternalOrganId, OrganPlacement>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Partial<Record<InternalOrganId, OrganPlacement>> = {};
  const clamp = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100
      : fb;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!(key in DEFAULT_ORGAN_PLACEMENTS) || !val || typeof val !== 'object') continue;
    const oid = key as InternalOrganId;
    const def = DEFAULT_ORGAN_PLACEMENTS[oid];
    const rec = val as Record<string, unknown>;
    out[oid] = {
      x: clamp(rec.x, def.x),
      y: clamp(rec.y, def.y),
      z: clamp(rec.z, def.z),
    };
  }
  return out;
}

export const INTERNAL_ORGANS_CATALOG: InternalOrganDefinition[] = [
  // 4 Internal Organs carried over seamlessly from Stage 1 (Cell / Fish)
  {
    id: 'organ_regen_gland',
    name: 'Железа регенерации',
    description: 'Внутренняя железа из этапа Рыбы: непрерывно затягивает раны и усиливает восстановление.',
    effectSummary: '+1.65 HP/с пассивно · +2 Здоровья',
    dnaCost: 55,
    unlockedByDefault: true,
    stage1Origin: true,
    category: 'vital',
  },
  {
    id: 'organ_chloroplast',
    name: 'Хлоропласт',
    description: 'Фотосинтез в тканях днём: подпитывает энергию, сытость и даёт лёгкое лечение на солнце.',
    effectSummary: 'Фотосинтез днём: +энергия, сытость и HP',
    dnaCost: 50,
    unlockedByDefault: true,
    stage1Origin: true,
    category: 'metabolism',
  },
  {
    id: 'organ_bio_heart',
    name: 'Био-сердце',
    description: 'Усиленное двухкамерное сердце из этапа Рыбы: значительно повышает живучесть и выносливость.',
    effectSummary: '+42 макс. HP · −22% скорость усталости',
    dnaCost: 170,
    unlockedByDefault: false,
    stage1Origin: true,
    category: 'vital',
  },
  {
    id: 'organ_air_sac',
    name: 'Воздушный мешок',
    description: 'Внутренний плавательный пузырь: +45% запаса воздуха под водой, легче тело и быстрее плавание.',
    effectSummary: '+45% воздуха под водой · −12% массы · +плавание',
    dnaCost: 140,
    unlockedByDefault: false,
    stage1Origin: true,
    category: 'adaptation',
  },

  // 8 New Mostly-Hidden Land / Animal Evolution Internal Organs
  {
    id: 'organ_venom_sac',
    name: 'Ядовитая железа',
    description: 'Скрытая железа, насыщающая когти, зубы и снаряды токсином в каждом бою.',
    effectSummary: '+20% урона в бою · +15% шанс кровотечения',
    dnaCost: 155,
    unlockedByDefault: false,
    category: 'combat',
  },
  {
    id: 'organ_iron_stomach',
    name: 'Лужёный желудок',
    description: 'Мощное пищеварение: медленнее тратится сытость и больше пользы от любой пищи.',
    effectSummary: '−30% расход голода · +35% пользы от еды',
    dnaCost: 45,
    unlockedByDefault: true,
    category: 'metabolism',
  },
  {
    id: 'organ_adrenal_gland',
    name: 'Надпочечники',
    description: 'Выброс адреналина ускоряет спринт, реакцию и частоту ударов в ближнем и дальнем бою.',
    effectSummary: '+16% скорость спринта · +14% скорость атак · +2 Ловк.',
    dnaCost: 165,
    unlockedByDefault: false,
    category: 'combat',
  },
  {
    id: 'organ_water_reservoir',
    name: 'Водный резервуар',
    description: 'Внутренние влагоудерживающие ткани позволяют долго путешествовать вдали от берега.',
    effectSummary: '−38% расход жажды · +2 Здоровья',
    dnaCost: 45,
    unlockedByDefault: true,
    category: 'metabolism',
  },
  {
    id: 'organ_neural_cortex',
    name: 'Нейрокора мозга',
    description: 'Развитые внутренние доли мозга ускоряют технологический прогресс, разведку и дипломатию.',
    effectSummary: '+4 Интеллекта · +2 Лидерства · +2 к технологиям',
    dnaCost: 225,
    unlockedByDefault: false,
    category: 'adaptation',
  },
  {
    id: 'organ_hollow_bones',
    name: 'Полые кости',
    description: 'Облегчённый воздушный скелет: идеальная адаптация для высоких прыжков и свободного полёта.',
    effectSummary: '−22% массы · +22% тяги крыльев · выше прыжок',
    dnaCost: 185,
    unlockedByDefault: false,
    category: 'adaptation',
  },
  {
    id: 'organ_blubber_layer',
    name: 'Подкожный панцирный жир',
    description: 'Плотный амортизирующий слой под кожей: поглощает удары и серьёзно повышает броню.',
    effectSummary: '+8 брони · +32 макс. HP · +15% блок урона',
    dnaCost: 180,
    unlockedByDefault: false,
    category: 'vital',
  },
  {
    id: 'organ_pheromone_gland',
    name: 'Феромонная железа',
    description: 'Выделяет сигналы вожака: укрепляет боевой дух стаи и увеличивает размер отряда.',
    effectSummary: '+3 Лидерства · +1 боец в отряд',
    dnaCost: 210,
    unlockedByDefault: false,
    category: 'combat',
  },
];

export const INTERNAL_ORGANS_BY_ID: Record<InternalOrganId, InternalOrganDefinition> = Object.fromEntries(
  INTERNAL_ORGANS_CATALOG.map((o) => [o.id, o])
) as Record<InternalOrganId, InternalOrganDefinition>;

export function getDefaultUnlockedOrganIds(): InternalOrganId[] {
  return INTERNAL_ORGANS_CATALOG.filter((o) => o.unlockedByDefault).map((o) => o.id);
}

