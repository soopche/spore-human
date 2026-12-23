import { CampResources, EraIndex, EraSubStage } from './erasCatalog';

export type SquadClass = 'infantry' | 'archer' | 'gatherer' | 'guardian';

export type SquadFormation = 'wedge' | 'line' | 'circle';

export type SquadCombatStance = 'melee' | 'ranged';

export const COMBAT_STANCE_LABELS: Record<SquadCombatStance, { icon: 'bow' | 'sword'; label: string; short: string }> = {
  ranged: { icon: 'bow', label: 'Стрелы', short: 'Стрелы' },
  melee: { icon: 'sword', label: 'Мечи', short: 'Мечи' },
};

export function toggleSquadCombatStance(current: SquadCombatStance): SquadCombatStance {
  return current === 'ranged' ? 'melee' : 'ranged';
}

export type TacticalPingKind = 'focus' | 'guard' | 'assault';

export interface TacticalOrderState {
  kind: TacticalPingKind;
  x: number;
  z: number;
  targetId?: string | null;
  targetLabel?: string | null;
  /** Enemy settlement ownerId targeted by F1/F3 so allies enforce breach-wall-first -> main-hall-second priority! */
  targetSettlementId?: string | null;
  /** Optional specific intact wall/gate segment aimed at when issuing F1/F3. */
  targetWallId?: string | null;
}

export type FactionRelation =
  | 'neutral'
  | 'allied'
  | 'hostile'
  | 'captured'
  | 'tributary'
  | 'vassal'
  | 'destroyed';

export type ConquestChoice = 'loot' | 'tribute' | 'vassal';

export const LOOT_SHIELD_SECONDS = 180; // 3 minutes protection after 1st loot
export const MAX_LOOTS_BEFORE_DESTROY = 2; // 2nd loot permanently destroys the settlement
export const TRIBUTE_INTERVAL_SECONDS = 120; // 2 minutes between tribute collections
export const TRIBUTE_MAX_COLLECTIONS = 3; // max 3 tribute collections per treaty
export const TREATY_DURATION_SECONDS = 480; // 8 minutes total for tribute & vassal treaties

export type FactionId =
  | 'neutral_trade'
  | 'aggressive_raider'
  | 'forest_hunters'
  | 'iron_bastion';

export type PlayableSettlementId = 'player' | FactionId;

export type FactionWeaponStyle = 'spear_bow' | 'heavy_axe' | 'forest_bow' | 'musket_saber';

export interface PlayableSettlementSlot {
  id: PlayableSettlementId;
  name: string;
  biomeLabel: string;
  posX: number;
  posZ: number;
  primaryColor: string;
  secondaryColor: string;
  description: string;
}

export const PLAYABLE_SETTLEMENTS: PlayableSettlementSlot[] = [
  {
    id: 'player',
    name: 'Бухта Первопроходцев',
    biomeLabel: 'Центральный Берег',
    posX: 36,
    posZ: 4,
    primaryColor: '#e25628',
    secondaryColor: '#1ca3a0',
    description: 'Главное береговое гнездо с прямым выходом к морю, холмам и плодам.',
  },
  {
    id: 'neutral_trade',
    name: 'Янтарный Риф',
    biomeLabel: 'Пляж и Залив',
    posX: 46,
    posZ: 68,
    primaryColor: '#e09f24',
    secondaryColor: '#0284c7',
    description: 'Торговое прибрежное поселение: развитый порт и быстрые воины с копьями и луками.',
  },
  {
    id: 'aggressive_raider',
    name: 'Багровый Клык',
    biomeLabel: 'Скалы и Горы',
    posX: 118,
    posZ: 105,
    primaryColor: '#be123c',
    secondaryColor: '#272030',
    description: 'Горная твердыня с богатыми залежами руды и мощными тяжёлыми бойцами.',
  },
  {
    id: 'forest_hunters',
    name: 'Изумрудная Крона',
    biomeLabel: 'Густой Лес',
    posX: 78,
    posZ: -112,
    primaryColor: '#15803d',
    secondaryColor: '#d97706',
    description: 'Лесной лагерь быстрых следопытов и метких лучников среди изобилия дерева.',
  },
  {
    id: 'iron_bastion',
    name: 'Железный Бастион',
    biomeLabel: 'Восточная Равнина',
    posX: 168,
    posZ: -12,
    primaryColor: '#6d28d9',
    secondaryColor: '#475569',
    description: 'Крупная равнинная крепость со стрелками и бронированным гарнизоном.',
  },
];

export function getSettlementSlot(id: PlayableSettlementId): PlayableSettlementSlot {
  return PLAYABLE_SETTLEMENTS.find((s) => s.id === id) ?? PLAYABLE_SETTLEMENTS[0];
}

export interface FactionCampState {
  id: FactionId;
  name: string;
  biomeLabel: string;
  disposition: 'trade' | 'aggressive';
  relation: FactionRelation;
  reputation: number; // -100..100
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  primaryColor: string;
  secondaryColor: string;
  posX: number;
  posZ: number;
  settlementScale: number;
  warriorScale: number;
  weaponStyle: FactionWeaponStyle;
  discovered: boolean;
  tributeCooldown: number;
  /** Living AI tribe pack growth & raid scheduling */
  garrisonSize: number;
  growthProgress: number; // 0..100
  raidCooldown: number; // seconds until next raid attempt
  isRaiding: boolean;
  /** Periodic automatic tribute / vassal patrol timer */
  vassalTimer?: number;
  /** Number of times this settlement was looted (2nd loot permanently destroys it) */
  lootCount?: number;
  /** 3-minute immunity timer after 1st loot preventing repeated back-to-back kills */
  conquestShieldTimer?: number;
  /** 8-minute (480s) remaining treaty duration for tributary / vassal status */
  treatyTimer?: number;
  /** Remaining tribute collections (max 3 per 8-min tribute treaty, 2-min cooldown each) */
  tributeCollectionsLeft?: number;
  /** True while 1 garrison warrior from this kingdom is loaned as a squad levy to the player */
  vassalLevyLoaned?: boolean;
  /** Earned levels of returning vassal levy warriors that stay upgraded when rejoining home kingdom */
  returnedVeteranLevels?: number[];
  /** Active bot city-defense priority window & 2-min trigger cooldown */
  cityDefenseTimer?: number;
  cityDefenseCooldown?: number;
}

export interface SquadRecruitCost {
  dna: number;
  wood: number;
  stone: number;
  ore: number;
}

/**
 * Recruiting squad units requires BOTH DNA and camp resources (scales with Era).
 */
export function getSquadRecruitCost(role: SquadClass, eraIndex: EraIndex): SquadRecruitCost {
  const eraAdd = Math.max(0, eraIndex);
  switch (role) {
    case 'infantry':
      return { dna: 35 + eraAdd * 8, wood: 5 + eraAdd * 2, stone: 1 + Math.floor(eraAdd * 0.6), ore: eraAdd >= 3 ? eraAdd - 1 : 0 };
    case 'archer':
      return { dna: 40 + eraAdd * 8, wood: 6 + eraAdd * 2, stone: 1 + Math.floor(eraAdd * 0.5), ore: eraAdd >= 3 ? eraAdd - 1 : 0 };
    case 'gatherer':
      return { dna: 30 + eraAdd * 6, wood: 4 + eraAdd, stone: 1 + Math.floor(eraAdd * 0.5), ore: 0 };
    case 'guardian':
      return { dna: 55 + eraAdd * 10, wood: 6 + eraAdd * 2, stone: 3 + eraAdd, ore: 2 + eraAdd };
  }
}

export const COMMANDER_REVIVE_SECONDS = 60;
export const MAX_SQUAD_HARD_CAP = 6;
export const MAX_ALLY_LEVEL = 10;
export const MAX_COMMANDER_LEVEL = 20;

/**
 * Timed unit training durations (apply equally to both player AND AI bot settlements):
 * - Guards (Страж / Страж города): 60 seconds (1 minute)
 * - Archers & Infantry (Стрелки и пехота): 45 seconds
 * - Gatherers (Собиратели): 30 seconds
 */
export const UNIT_TRAINING_DURATION_SEC: Record<SquadClass, number> = {
  guardian: 60,
  archer: 45,
  infantry: 45,
  gatherer: 30,
};
export const CITY_GUARD_TRAINING_DURATION_SEC = 60;

export function getUnitTrainingDurationSeconds(role: SquadClass): number {
  return UNIT_TRAINING_DURATION_SEC[role] ?? 45;
}

export interface RecruitQueueItem {
  id: string;
  role: SquadClass;
  name: string;
  isCommander: boolean;
  totalSeconds: number;
  remainingSeconds: number;
  originFactionId?: FactionId;
  mercHpBonusMult?: number;
  mercLevel?: number;
}

/**
 * Pure sequential barracks training queue tick:
 * advances the front unit in queue (carrying leftover dt cleanly if completed).
 */
export function tickRecruitQueue(
  queue: RecruitQueueItem[],
  dt: number
): { remaining: RecruitQueueItem[]; completed: RecruitQueueItem[] } {
  if (queue.length === 0 || dt <= 0) {
    return { remaining: queue, completed: [] };
  }
  const next = queue.map((item) => ({ ...item }));
  const completed: RecruitQueueItem[] = [];
  let budget = dt;
  while (next.length > 0 && budget > 0) {
    const head = next[0];
    if (head.remainingSeconds <= budget + 1e-6) {
      budget -= Math.max(0, head.remainingSeconds);
      head.remainingSeconds = 0;
      completed.push(next.shift()!);
    } else {
      head.remainingSeconds = Math.max(0, head.remainingSeconds - budget);
      budget = 0;
    }
  }
  return { remaining: next, completed };
}

/**
 * Commander-Only Siege Battering Ram Rules (Hotkey [8]):
 * - Only the player's Commander («Полководец») can hold/carry the Battering Ram.
 * - Crafting costs 10 wood and takes 30 seconds.
 * - Pressing [8] toggles giving it to the Commander / dropping it from hands.
 * - Deals 2x normal Commander attack damage!
 */
export const BATTERING_RAM_WOOD_COST = 10;
export const BATTERING_RAM_CRAFT_SECONDS = 30;
export const BATTERING_RAM_DAMAGE_MULT = 2.0;

export interface BatteringRamState {
  crafted: boolean;
  craftingRemaining: number;
  equippedOnCommander: boolean;
}

export function createInitialBatteringRamState(crafted = false, equippedOnCommander = false): BatteringRamState {
  return {
    crafted,
    craftingRemaining: 0,
    equippedOnCommander: crafted && equippedOnCommander,
  };
}

export function handleBatteringRamToggle(
  ram: BatteringRamState,
  hasAliveCommander: boolean,
  wood: number
): {
  ok: boolean;
  action: 'started_craft' | 'equipped' | 'dropped' | 'blocked';
  nextRam: BatteringRamState;
  woodSpent: number;
  message: string;
} {
  if (!hasAliveCommander) {
    return {
      ok: false,
      action: 'blocked',
      nextRam: { ...ram },
      woodSpent: 0,
      message: 'Таран можно дать только своему Полководцу! Наймите и дождитесь его в лагере.',
    };
  }
  if (ram.craftingRemaining > 0) {
    return {
      ok: false,
      action: 'blocked',
      nextRam: { ...ram },
      woodSpent: 0,
      message: `Таран ещё изготавливается: осталось ${Math.ceil(ram.craftingRemaining)}с`,
    };
  }
  if (!ram.crafted) {
    if (wood < BATTERING_RAM_WOOD_COST) {
      return {
        ok: false,
        action: 'blocked',
        nextRam: { ...ram },
        woodSpent: 0,
        message: `Для создания тарана нужно ${BATTERING_RAM_WOOD_COST} дерева (изготовление ${BATTERING_RAM_CRAFT_SECONDS}с)`,
      };
    }
    return {
      ok: true,
      action: 'started_craft',
      nextRam: {
        crafted: false,
        craftingRemaining: BATTERING_RAM_CRAFT_SECONDS,
        equippedOnCommander: false,
      },
      woodSpent: BATTERING_RAM_WOOD_COST,
      message: `Создание тарана: ${BATTERING_RAM_CRAFT_SECONDS}с (−${BATTERING_RAM_WOOD_COST} дер.). После готовности его возьмёт Полководец!`,
    };
  }
  if (ram.equippedOnCommander) {
    return {
      ok: true,
      action: 'dropped',
      nextRam: {
        crafted: true,
        craftingRemaining: 0,
        equippedOnCommander: false,
      },
      woodSpent: 0,
      message: 'Полководец выкинул таран из рук — нажмите [8], чтобы снова взять',
    };
  }
  return {
    ok: true,
    action: 'equipped',
    nextRam: {
      crafted: true,
      craftingRemaining: 0,
      equippedOnCommander: true,
    },
    woodSpent: 0,
    message: 'Полководец взял таран в руки (урон ×2)! Нажмите [8] снова, чтобы выкинуть',
  };
}

export function tickBatteringRamCraft(
  ram: BatteringRamState,
  dt: number,
  hasAliveCommander: boolean
): { nextRam: BatteringRamState; justCompleted: boolean } {
  if (ram.craftingRemaining <= 0 || dt <= 0) {
    return { nextRam: ram, justCompleted: false };
  }
  const rem = Math.max(0, ram.craftingRemaining - dt);
  if (rem <= 0) {
    return {
      nextRam: {
        crafted: true,
        craftingRemaining: 0,
        equippedOnCommander: hasAliveCommander,
      },
      justCompleted: true,
    };
  }
  return {
    nextRam: {
      ...ram,
      craftingRemaining: rem,
    },
    justCompleted: false,
  };
}

export function computeCommanderAttackDamage(baseDamage: number, holdingBatteringRam: boolean): number {
  const safeBase = Math.max(1, baseDamage);
  return Math.round(holdingBatteringRam ? safeBase * BATTERING_RAM_DAMAGE_MULT : safeBase);
}

export function getAllyMaxLevel(isCommander = false): number {
  return isCommander ? MAX_COMMANDER_LEVEL : MAX_ALLY_LEVEL;
}

export const COMMANDER_COLOR_SWATCHES = [
  '#f59e0b',
  '#ef4444',
  '#38bdf8',
  '#a855f7',
  '#10b981',
  '#ec4899',
  '#f97316',
  '#e2e8f0',
] as const;

export const FACTION_COMMANDER_NAMES: Record<FactionId, string> = {
  neutral_trade: 'Воевода Рифа',
  aggressive_raider: 'Воевода Клыка',
  forest_hunters: 'Воевода Кроны',
  iron_bastion: 'Воевода Бастиона',
};

export interface EraSquadProgression {
  maxSquadSize: number;
  hasCityGuard: boolean;
  nextUnlockHint: string;
}

/**
 * Era-gated squad progression (hard-capped at 6 so combat & performance stay crisp):
 * - Era 0, SubStage 0: Player starts completely alone (0/0, no guard).
 * - Era 0, SubStage 1: Autonomous City Guard spawns to protect the settlement (still 0 recruited slots).
 * - Era 1: 1 squad slot (your main Hero Commander!).
 * - Era 2: 2 slots (3 with Era 2★ or Leadership 14+).
 * - Era 3: 4 slots (5 with Era 3★ or Leadership 18+).
 * - Era 4+: 6 slots max (hard cap).
 */
export function computeEraSquadProgression(
  eraIndex: EraIndex,
  eraSubStage: EraSubStage,
  leadership: number
): EraSquadProgression {
  if (eraIndex <= 0) {
    if (eraSubStage >= 1) {
      return {
        maxSquadSize: 0,
        hasCityGuard: true,
        nextUnlockHint: 'В Эпохе 1 откроется наём Полководца (1-й боец отряда)',
      };
    }
    return {
      maxSquadSize: 0,
      hasCityGuard: false,
      nextUnlockHint: '1-я прогрессия (Эп.0★) даст Стража города, а Эпоха 1 — Полководца',
    };
  }
  if (eraIndex === 1) {
    return {
      maxSquadSize: 1,
      hasCityGuard: true,
      nextUnlockHint: 'Эпоха 2 расширит отряд до 2–3 бойцов',
    };
  }
  if (eraIndex === 2) {
    const unlockedExtra = eraSubStage >= 1 || leadership >= 14;
    return {
      maxSquadSize: unlockedExtra ? 3 : 2,
      hasCityGuard: true,
      nextUnlockHint: unlockedExtra
        ? 'Эпоха 3 расширит отряд до 4–5 бойцов'
        : 'Усильте деревню (Эп.2★) или Лидерство 14+ для 3-го слота',
    };
  }
  if (eraIndex === 3) {
    const unlockedExtra = eraSubStage >= 1 || leadership >= 18;
    return {
      maxSquadSize: unlockedExtra ? 5 : 4,
      hasCityGuard: true,
      nextUnlockHint: unlockedExtra
        ? 'Эпоха 4 откроет максимум — 6 бойцов'
        : 'Усильте городок (Эп.3★) или Лидерство 18+ для 5-го слота',
    };
  }
  return {
    maxSquadSize: MAX_SQUAD_HARD_CAP,
    hasCityGuard: true,
    nextUnlockHint: 'Максимальный отряд (6 бойцов + Страж города)',
  };
}

/**
 * Progressive ally HP curve:
 * - Level 1 (Era 0, Tier 0) starting HP stays identical (~50–92 HP depending on class) so early risk remains.
 * - Each subsequent level adds progressively MORE HP (+24, +30, +36, ... scaled by class hpMult) so upgraded warriors & guards actually survive heavy sieges!
 * - Regular warriors/guards scale up to Level 10; the immortal Commander scales up to Level 20!
 */
export function computeAllyMaxHp(
  level: number,
  eraIndex: EraIndex,
  role: SquadClass,
  opts?: {
    isCommander?: boolean;
    upgradeTier?: number;
    isMercenary?: boolean;
    hpBonusMult?: number;
  }
): number {
  const mult = getSquadClassMultipliers(role);
  const maxLvl = getAllyMaxLevel(Boolean(opts?.isCommander));
  const lvl = Math.max(1, Math.min(maxLvl, Math.floor(level)));
  const tier = Math.max(0, Math.min(3, Math.floor(opts?.upgradeTier ?? 0)));
  const gained = lvl - 1;
  const roleGrowthFactor = 0.72 + 0.32 * mult.hpMult;
  const levelHpGain = (gained * 24 + ((gained * (gained - 1)) / 2) * 6) * roleGrowthFactor;
  const tierHpGain = (tier * 34 + ((tier * (tier - 1)) / 2) * 14) * (0.8 + 0.2 * mult.hpMult);
  const eraHpGain = Math.max(0, eraIndex) * 16;
  const base = 56 * mult.hpMult + levelHpGain + eraHpGain + tierHpGain;
  const cmdMult = opts?.isCommander ? 1.28 : 1.0;
  const mercMult = opts?.isMercenary ? 1.14 : 1.0;
  const extraMult = opts?.hpBonusMult ?? 1.0;
  return Math.max(38, Math.round(base * cmdMult * mercMult * extraMult));
}

/**
 * Autonomous City Guard («Страж города») HP curve (Level 1..10):
 * - Starts at 92 HP at Level 1, Era 0 (same baseline).
 * - Scales progressively with every upgrade level (up to Level 10) and Era so the guard holds the gate!
 */
export function computeCityGuardMaxHp(level: number, eraIndex: EraIndex): number {
  const lvl = Math.max(1, Math.min(MAX_ALLY_LEVEL, Math.floor(level)));
  const gained = lvl - 1;
  return Math.round(92 + gained * 30 + ((gained * (gained - 1)) / 2) * 8 + Math.max(0, eraIndex) * 28);
}

export function computeAllyDamageBonusMult(
  level: number,
  upgradeTier = 0,
  isCommander = false
): number {
  const maxLvl = getAllyMaxLevel(isCommander);
  const lvl = Math.max(1, Math.min(maxLvl, Math.floor(level)));
  const tier = Math.max(0, Math.min(3, Math.floor(upgradeTier)));
  return (1 + (lvl - 1) * 0.08 + tier * 0.14) * (isCommander ? 1.24 : 1.0);
}

/** Balanced ally leveling curve achievable up to Lv 10 (warriors/guards) and Lv 20 (Commander). */
export function computeAllyNextXp(level: number): number {
  const lvl = Math.max(1, Math.floor(level));
  return Math.round(90 + (lvl - 1) * 55 + Math.pow(lvl - 1, 1.55) * 18);
}

export function computeEffectiveAllyXpGain(
  rawXp: number,
  allyLevel: number,
  playerLevel: number,
  isCommander = false
): number {
  const base = Math.max(1, rawXp);
  const leadAllowance = isCommander ? 4 : 1;
  if (allyLevel >= playerLevel + leadAllowance + 2) return Math.max(1, Math.round(base * 0.15));
  if (allyLevel >= playerLevel + leadAllowance) return Math.max(1, Math.round(base * 0.3));
  return Math.max(1, Math.round(base));
}

export function getAllyVisualTier(level: number, upgradeTier = 0): 0 | 1 | 2 | 3 {
  const lvl = Math.max(1, Math.floor(level));
  const tier = Math.max(0, Math.min(3, Math.floor(upgradeTier)));
  const score = tier + Math.floor((lvl - 1) / 3);
  return Math.max(0, Math.min(3, score)) as 0 | 1 | 2 | 3;
}

export function getAllyUpgradeCost(
  currentTier: number,
  isCommander = false
): SquadRecruitCost | null {
  const t = Math.max(0, Math.floor(currentTier));
  if (t >= 3) return null;
  if (t === 0) {
    return { dna: isCommander ? 45 : 35, wood: 6, stone: 4, ore: 0 };
  }
  if (t === 1) {
    return { dna: isCommander ? 75 : 55, wood: 10, stone: 8, ore: 3 };
  }
  return { dna: isCommander ? 115 : 85, wood: 14, stone: 12, ore: 7 };
}

/**
 * Direct level upgrade cost in Camp Modal:
 * - Regular warriors, mercenaries, vassals, and City Guard: levels 1 -> 10.
 * - Immortal Commander («Полководец»): levels 1 -> 20.
 */
export function getAllyLevelUpgradeCost(
  currentLevel: number,
  isCommander = false
): SquadRecruitCost | null {
  const maxLvl = getAllyMaxLevel(isCommander);
  const lvl = Math.max(1, Math.floor(currentLevel));
  if (lvl >= maxLvl) return null;
  const step = lvl; // 1 for 1->2, ..., 9 for 9->10, ..., 19 for 19->20
  return {
    dna: Math.round((isCommander ? 38 : 28) + (step - 1) * (isCommander ? 16 : 13)),
    wood: Math.round(4 + (step - 1) * 2),
    stone: step >= 2 ? Math.round(2 + (step - 1) * 1.5) : 0,
    ore: step >= 4 ? Math.round((step - 3) * 2) : 0,
  };
}

export interface TribeMercenaryDef {
  factionId: FactionId;
  unitName: string;
  role: SquadClass;
  description: string;
  scale: number;
  hpBonusMult: number;
  damageBonusMult: number;
  cost: SquadRecruitCost;
}

export const TRIBE_MERCENARY_CATALOG: Record<FactionId, TribeMercenaryDef> = {
  neutral_trade: {
    factionId: 'neutral_trade',
    unitName: 'Копейщик Рифа',
    role: 'infantry',
    description: 'Закалённый береговой боец Янтарного Рифа с крепким щитом (+20% HP).',
    scale: 1.0,
    hpBonusMult: 1.2,
    damageBonusMult: 1.1,
    cost: { dna: 45, wood: 5, stone: 3, ore: 0 },
  },
  forest_hunters: {
    factionId: 'forest_hunters',
    unitName: 'Лесной Следопыт',
    role: 'archer',
    description: 'Меткий быстрый лучник Изумрудной Кроны (+22% к дальнему урону).',
    scale: 0.86,
    hpBonusMult: 1.0,
    damageBonusMult: 1.22,
    cost: { dna: 48, wood: 7, stone: 2, ore: 0 },
  },
  aggressive_raider: {
    factionId: 'aggressive_raider',
    unitName: 'Горный Берсерк',
    role: 'guardian',
    description: 'Крупный тяжёлый воин Багрового Клыка (+35% HP, мощный ближний удар).',
    scale: 1.28,
    hpBonusMult: 1.35,
    damageBonusMult: 1.25,
    cost: { dna: 65, wood: 5, stone: 6, ore: 3 },
  },
  iron_bastion: {
    factionId: 'iron_bastion',
    unitName: 'Гвардеец Бастиона',
    role: 'archer',
    description: 'Бронированный стрелок Железного Бастиона (+25% HP и пробивной выстрел).',
    scale: 1.24,
    hpBonusMult: 1.25,
    damageBonusMult: 1.3,
    cost: { dna: 70, wood: 6, stone: 6, ore: 5 },
  },
};

export function computeTributePayout(eraIndex: EraIndex): {
  dna: number;
  wood: number;
  stone: number;
  ore: number;
} {
  const tier = Math.max(1, eraIndex);
  // 4x boosted tribute payout (capped at max 3 collections every 2 min over an 8-min treaty)
  return {
    dna: (18 + tier * 6) * 4,
    wood: (3 + tier * 2) * 4,
    stone: (3 + tier) * 4,
    ore: (tier >= 2 ? tier : 1) * 4,
  };
}

export function collectFactionTribute(faction: FactionCampState): {
  ok: boolean;
  updated: FactionCampState;
  reward: { dna: number; wood: number; stone: number; ore: number };
  message: string;
} {
  if (faction.relation === 'destroyed') {
    return {
      ok: false,
      updated: faction,
      reward: { dna: 0, wood: 0, stone: 0, ore: 0 },
      message: `Поселение «${faction.name}» уничтожено — дань невозможна.`,
    };
  }
  if (faction.tributeCooldown > 0) {
    const rem = Math.ceil(faction.tributeCooldown);
    const m = Math.floor(rem / 60);
    const s = rem % 60;
    return {
      ok: false,
      updated: faction,
      reward: { dna: 0, wood: 0, stone: 0, ore: 0 },
      message: `Дань от «${faction.name}» будет готова через ${m}:${String(s).padStart(2, '0')}`,
    };
  }
  if (faction.relation === 'tributary') {
    const left = faction.tributeCollectionsLeft ?? 0;
    const treatyLeft = faction.treatyTimer ?? 0;
    if (treatyLeft <= 0 || left <= 0) {
      return {
        ok: false,
        updated: faction,
        reward: { dna: 0, wood: 0, stone: 0, ore: 0 },
        message: `Все 3 сбора дани у «${faction.name}» уже забраны.`,
      };
    }
    const reward = computeTributePayout(faction.eraIndex);
    const nextLeft = Math.max(0, left - 1);
    return {
      ok: true,
      updated: {
        ...faction,
        tributeCooldown: TRIBUTE_INTERVAL_SECONDS,
        vassalTimer: TRIBUTE_INTERVAL_SECONDS,
        tributeCollectionsLeft: nextLeft,
      },
      reward,
      message: `Дань от «${faction.name}» (4×): +${reward.dna} ДНК, +${reward.wood} дер., +${reward.stone} кам., +${reward.ore} руды (осталось сборов: ${nextLeft}/${TRIBUTE_MAX_COLLECTIONS})`,
    };
  }
  // Allied / vassal / captured manual gift (also respects 2-minute interval)
  const reward = computeTributePayout(faction.eraIndex);
  return {
    ok: true,
    updated: {
      ...faction,
      tributeCooldown: TRIBUTE_INTERVAL_SECONDS,
    },
    reward,
    message: `Дань от «${faction.name}»: +${reward.dna} ДНК, +${reward.wood} дер., +${reward.stone} кам., +${reward.ore} руды!`,
  };
}

/** Each active vassal kingdom grants +1 bonus squad slot above the base era cap (e.g. 6 -> 7). */
export function computeVassalBonusSquadSlots(
  factions: Array<{ relation: FactionRelation }>
): number {
  let bonus = 0;
  for (const f of factions) {
    if (f.relation === 'vassal') bonus += 1;
  }
  return bonus;
}

export function computeEffectiveMaxSquadSize(
  baseMaxSquadSize: number,
  factions: Array<{ relation: FactionRelation }>
): number {
  return Math.max(0, Math.floor(baseMaxSquadSize)) + computeVassalBonusSquadSlots(factions);
}

export function canSummonVassalLevy(
  faction: FactionCampState,
  recruitedMembers: Array<{ recruited: boolean; vassalFactionId?: FactionId }>,
  maxSquadSize: number,
  allFactions?: Array<{ relation: FactionRelation }>
): { ok: boolean; reason?: string } {
  if (faction.relation !== 'vassal' && faction.relation !== 'allied') {
    return { ok: false, reason: 'Призыв бойца доступен только у вассала или союзника.' };
  }
  if (faction.relation === 'vassal' && (faction.treatyTimer ?? TREATY_DURATION_SECONDS) <= 0) {
    return { ok: false, reason: 'Срок вассалитета истёк.' };
  }
  if (faction.vassalLevyLoaned || recruitedMembers.some((m) => m.recruited && m.vassalFactionId === faction.id)) {
    return { ok: false, reason: `От «${faction.name}» уже призван максимум (1 боец на королевство).` };
  }
  if (faction.garrisonSize < 1) {
    return { ok: false, reason: `В гарнизоне «${faction.name}» нет свободных бойцов.` };
  }
  const activeCount = recruitedMembers.filter((m) => m.recruited).length;
  let effectiveLimit = maxSquadSize;
  if (allFactions && allFactions.length > 0) {
    effectiveLimit = computeEffectiveMaxSquadSize(maxSquadSize, allFactions);
    if (faction.relation === 'vassal' && effectiveLimit <= maxSquadSize) {
      effectiveLimit = maxSquadSize + 1;
    }
  } else if (faction.relation === 'vassal') {
    const otherVassalLevies = recruitedMembers.filter(
      (m) => m.recruited && Boolean(m.vassalFactionId) && m.vassalFactionId !== faction.id
    ).length;
    effectiveLimit = maxSquadSize + 1 + otherVassalLevies;
  }
  if (activeCount >= effectiveLimit) {
    return { ok: false, reason: `Лимит вашего отряда (${effectiveLimit}) заполнен.` };
  }
  return { ok: true };
}

export function applyConquestDecision(
  faction: FactionCampState,
  choice: ConquestChoice
): {
  updated: FactionCampState;
  reward: { dna: number; wood: number; stone: number; ore: number };
  summary: string;
} {
  const tier = Math.max(1, faction.eraIndex);
  if (choice === 'loot') {
    const nextLootCount = (faction.lootCount ?? 0) + 1;
    const reward = {
      dna: 65 + tier * 25,
      wood: 12 + tier * 6,
      stone: 10 + tier * 6,
      ore: 5 + tier * 5,
    };
    if (nextLootCount >= MAX_LOOTS_BEFORE_DESTROY) {
      return {
        updated: {
          ...faction,
          relation: 'destroyed',
          reputation: -100,
          lootCount: nextLootCount,
          conquestShieldTimer: 0,
          treatyTimer: 0,
          tributeCollectionsLeft: 0,
          vassalLevyLoaned: false,
          garrisonSize: 0,
          raidCooldown: 99999,
          isRaiding: false,
        },
        reward,
        summary: `Поселение «${faction.name}» разграблено во 2-й раз и окончательно уничтожено! +${reward.dna} ДНК и ресурсы!`,
      };
    }
    return {
      updated: {
        ...faction,
        relation: 'hostile',
        reputation: -95,
        lootCount: nextLootCount,
        conquestShieldTimer: LOOT_SHIELD_SECONDS,
        treatyTimer: 0,
        tributeCollectionsLeft: 0,
        vassalLevyLoaned: false,
        eraIndex: Math.max(1, faction.eraIndex - 1) as EraIndex,
        eraSubStage: 0,
        garrisonSize: Math.max(1, faction.garrisonSize - 2),
        raidCooldown: 190,
        isRaiding: false,
      },
      reward,
      summary: `Вы разграбили «${faction.name}» (1/2): +${reward.dna} ДНК и ресурсы! Повторное нападение закрыто на 3:00.`,
    };
  }
  if (choice === 'tribute') {
    const reward = {
      dna: 35 + tier * 12,
      wood: 6 + tier * 3,
      stone: 5 + tier * 3,
      ore: 2 + tier * 2,
    };
    return {
      updated: {
        ...faction,
        relation: 'tributary',
        reputation: Math.max(10, faction.reputation),
        isRaiding: false,
        conquestShieldTimer: 0,
        treatyTimer: TREATY_DURATION_SECONDS,
        tributeCollectionsLeft: TRIBUTE_MAX_COLLECTIONS,
        tributeCooldown: TRIBUTE_INTERVAL_SECONDS,
        vassalTimer: TRIBUTE_INTERVAL_SECONDS,
      },
      reward,
      summary: `«${faction.name}» обложено 4× данью на 8 мин (до 3 сборов раз в 2 мин)!`,
    };
  }
  // vassal (8 minutes non-aggression + mercenary hiring + 1 borrowable levy warrior)
  const reward = {
    dna: 25 + tier * 10,
    wood: 4 + tier * 2,
    stone: 4 + tier * 2,
    ore: 2 + tier,
  };
  return {
    updated: {
      ...faction,
      relation: 'vassal',
      reputation: 85,
      isRaiding: false,
      conquestShieldTimer: 0,
      treatyTimer: TREATY_DURATION_SECONDS,
      raidCooldown: TREATY_DURATION_SECONDS,
      vassalTimer: 65,
    },
    reward,
    summary: `«${faction.name}» стало вашим вассалом на 8 мин! Не нападает, открыт найм и призыв 1 бойца в ваш отряд.`,
  };
}

export const SQUAD_CLASS_LABELS: Record<SquadClass, string> = {
  infantry: 'Пехотинец',
  archer: 'Стрелок',
  gatherer: 'Собиратель',
  guardian: 'Страж',
};

export const SQUAD_CLASS_ROLES_DESC: Record<SquadClass, string> = {
  infantry: 'Щитоносец переднего края: высокий HP и прочный блок.',
  archer: 'Дальнобойный боец: ведёт огонь из лука/оружия вашей эпохи.',
  gatherer: 'Добытчик: быстрее собирает дерево, камень, руду и плоды.',
  guardian: 'Элитный защитник: прочная броня и оборона вожака.',
};

export const FORMATION_LABELS: Record<SquadFormation, string> = {
  wedge: 'Клин',
  line: 'Линия',
  circle: 'Круг',
};

export function getSquadRankTitle(level: number): string {
  if (level >= 20) return 'Бессмертный Капитан';
  if (level >= 16) return 'Легенда племени';
  if (level >= 13) return 'Воевода';
  if (level >= 10) return 'Мастер клинка';
  if (level >= 7) return 'Элитный воин';
  if (level >= 5) return 'Чемпион';
  if (level >= 4) return 'Гвардеец';
  if (level >= 3) return 'Ветеран';
  if (level >= 2) return 'Боец';
  return 'Новобранец';
}

export function getSquadClassMultipliers(role: SquadClass): {
  hpMult: number;
  meleeMult: number;
  rangedMult: number;
  gatherMult: number;
  speedMult: number;
  prefersRanged: boolean;
} {
  switch (role) {
    case 'infantry':
      return { hpMult: 1.25, meleeMult: 0.95, rangedMult: 0.55, gatherMult: 0.85, speedMult: 1.0, prefersRanged: false };
    case 'archer':
      return { hpMult: 0.9, meleeMult: 0.55, rangedMult: 1.12, gatherMult: 0.9, speedMult: 1.04, prefersRanged: true };
    case 'gatherer':
      return { hpMult: 0.98, meleeMult: 0.65, rangedMult: 0.6, gatherMult: 1.65, speedMult: 1.06, prefersRanged: false };
    case 'guardian':
      return { hpMult: 1.55, meleeMult: 1.15, rangedMult: 0.78, gatherMult: 0.8, speedMult: 0.94, prefersRanged: false };
  }
}

export function computeFormationOffset(
  formation: SquadFormation,
  slotIndex: number,
  totalRecruited: number,
  leaderYaw: number
): { dx: number; dz: number } {
  const count = Math.max(1, totalRecruited);
  const sinY = Math.sin(leaderYaw);
  const cosY = Math.cos(leaderYaw);
  const rightX = -cosY;
  const rightZ = sinY;

  let localRight = 0;
  let localForward = -2.8;

  if (formation === 'wedge') {
    const rank = Math.floor(slotIndex / 2) + 1;
    const side = slotIndex % 2 === 0 ? -1 : 1;
    localRight = side * rank * 2.2;
    localForward = -rank * 2.3 - 1.1;
  } else if (formation === 'line') {
    const centered = slotIndex - (count - 1) / 2;
    localRight = centered * 2.45;
    localForward = -2.7;
  } else {
    const ang = (slotIndex / count) * Math.PI * 2 + 0.35;
    const radius = 3.4;
    localRight = Math.cos(ang) * radius;
    localForward = Math.sin(ang) * radius;
  }

  return {
    dx: rightX * localRight + sinY * localForward,
    dz: rightZ * localRight + cosY * localForward,
  };
}

export function createDefaultFactions(): FactionCampState[] {
  return [
    {
      id: 'neutral_trade',
      name: 'Янтарный Риф',
      biomeLabel: 'Пляж и Залив',
      disposition: 'trade',
      relation: 'neutral',
      reputation: 25,
      eraIndex: 2,
      eraSubStage: 0,
      primaryColor: '#e09f24',
      secondaryColor: '#0284c7',
      posX: 46,
      posZ: 68,
      settlementScale: 1.05,
      warriorScale: 0.98,
      weaponStyle: 'spear_bow',
      discovered: false,
      tributeCooldown: 0,
      garrisonSize: 3,
      growthProgress: 18,
      raidCooldown: 999,
      isRaiding: false,
      vassalTimer: 60,
    },
    {
      id: 'aggressive_raider',
      name: 'Багровый Клык',
      biomeLabel: 'Скалы и Горы',
      disposition: 'aggressive',
      relation: 'hostile',
      reputation: -65,
      eraIndex: 2,
      eraSubStage: 0,
      primaryColor: '#be123c',
      secondaryColor: '#272030',
      posX: 118,
      posZ: 105,
      settlementScale: 1.18,
      warriorScale: 1.32,
      weaponStyle: 'heavy_axe',
      discovered: false,
      tributeCooldown: 0,
      garrisonSize: 3,
      growthProgress: 35,
      raidCooldown: 85,
      isRaiding: false,
      vassalTimer: 60,
    },
    {
      id: 'forest_hunters',
      name: 'Изумрудная Крона',
      biomeLabel: 'Густой Лес',
      disposition: 'trade',
      relation: 'neutral',
      reputation: 15,
      eraIndex: 2,
      eraSubStage: 0,
      primaryColor: '#15803d',
      secondaryColor: '#d97706',
      posX: 78,
      posZ: -112,
      settlementScale: 0.94,
      warriorScale: 0.78,
      weaponStyle: 'forest_bow',
      discovered: false,
      tributeCooldown: 0,
      garrisonSize: 3,
      growthProgress: 24,
      raidCooldown: 999,
      isRaiding: false,
      vassalTimer: 60,
    },
    {
      id: 'iron_bastion',
      name: 'Железный Бастион',
      biomeLabel: 'Восточная Равнина',
      disposition: 'aggressive',
      relation: 'hostile',
      reputation: -80,
      eraIndex: 3,
      eraSubStage: 0,
      primaryColor: '#6d28d9',
      secondaryColor: '#475569',
      posX: 168,
      posZ: -12,
      settlementScale: 1.32,
      warriorScale: 1.42,
      weaponStyle: 'musket_saber',
      discovered: false,
      tributeCooldown: 0,
      garrisonSize: 4,
      growthProgress: 28,
      raidCooldown: 125,
      isRaiding: false,
      vassalTimer: 60,
    },
  ];
}

export interface FactionSimulationEvent {
  type:
    | 'garrison_grew'
    | 'era_upgraded'
    | 'raid_launched'
    | 'tribute_delivered'
    | 'vassal_patrol'
    | 'treaty_expired';
  factionId: FactionId;
  factionName: string;
  garrisonSize: number;
  eraIndex: EraIndex;
  raidersCount?: number;
  /** Raids can target either the player OR another AI tribe! */
  targetId?: 'player' | FactionId;
  targetName?: string;
  tributeReward?: { dna: number; wood: number; stone: number; ore: number };
  expiredKind?: 'tributary' | 'vassal';
}

/**
 * Pure simulation tick for living AI factions:
 * - Destroyed settlements remain permanently ruined (no growth/raids/tribute).
 * - Tributary treaties last 8 min (480s), delivering 4x tribute every 2 min (120s) up to 3 times max, then expire back to independent.
 * - Vassal treaties last 8 min (480s), preventing attacks and sending allied patrols; upon expiry, loaned vassal warriors return home!
 * - Peaceful/trade tribes NEVER attack unprovoked and develop faster; aggressive tribes launch raids on player & AI tribes.
 */
export function tickFactionsAI(
  factions: FactionCampState[],
  dt: number,
  playerEraIndex: EraIndex,
  opts?: {
    playerControlledFactionId?: PlayableSettlementId;
    playerControlledFactionIds?: Iterable<PlayableSettlementId>;
    raidTargetRoll?: number;
  }
): { updated: FactionCampState[]; events: FactionSimulationEvent[] } {
  const events: FactionSimulationEvent[] = [];
  const humanClaimed = new Set<PlayableSettlementId>();
  if (opts?.playerControlledFactionId) humanClaimed.add(opts.playerControlledFactionId);
  if (opts?.playerControlledFactionIds) {
    for (const id of opts.playerControlledFactionIds) humanClaimed.add(id);
  }
  const anyActiveRaid = factions.some(
    (f) => !humanClaimed.has(f.id) && f.relation !== 'destroyed' && f.isRaiding && f.raidCooldown - dt > 0
  );
  let raidTriggeredThisTick = anyActiveRaid;

  const updated = factions.map((f) => {
    if (humanClaimed.has(f.id)) {
      return { ...f, isRaiding: false, tributeCooldown: Math.max(0, f.tributeCooldown - dt) };
    }
    if (f.relation === 'destroyed') {
      return {
        ...f,
        isRaiding: false,
        garrisonSize: 0,
        conquestShieldTimer: 0,
        treatyTimer: 0,
        tributeCooldown: 0,
        cityDefenseTimer: 0,
      };
    }

    let nextTribute = Math.max(0, f.tributeCooldown - dt);
    let vassalTimer = Math.max(0, (f.vassalTimer ?? TRIBUTE_INTERVAL_SECONDS) - dt);
    const conquestShieldTimer = Math.max(0, (f.conquestShieldTimer ?? 0) - dt);
    const cityDefenseTimer = Math.max(0, (f.cityDefenseTimer ?? 0) - dt);
    const cityDefenseCooldown = Math.max(0, (f.cityDefenseCooldown ?? 0) - dt);
    let relation = f.relation;
    let treatyTimer = f.treatyTimer ?? 0;
    let tributeCollectionsLeft = f.tributeCollectionsLeft ?? 0;
    let vassalLevyLoaned = f.vassalLevyLoaned ?? false;

    // 8-minute (480s) treaty expiration for both Tributary and Vassal!
    if (relation === 'tributary' || relation === 'vassal') {
      const prevKind = relation;
      treatyTimer = Math.max(0, (f.treatyTimer ?? TREATY_DURATION_SECONDS) - dt);
      if (treatyTimer <= 0) {
        relation = f.disposition === 'aggressive' ? 'hostile' : 'neutral';
        tributeCollectionsLeft = 0;
        vassalLevyLoaned = false;
        events.push({
          type: 'treaty_expired',
          factionId: f.id,
          factionName: f.name,
          garrisonSize: f.garrisonSize,
          eraIndex: f.eraIndex,
          expiredKind: prevKind,
        });
      }
    }

    // Tributary sends automatic 4x tribute every 2 minutes (max 3 collections within the 8-min treaty)
    if (relation === 'tributary' && vassalTimer <= 0 && tributeCollectionsLeft > 0) {
      vassalTimer = TRIBUTE_INTERVAL_SECONDS;
      nextTribute = TRIBUTE_INTERVAL_SECONDS;
      tributeCollectionsLeft = Math.max(0, tributeCollectionsLeft - 1);
      events.push({
        type: 'tribute_delivered',
        factionId: f.id,
        factionName: f.name,
        garrisonSize: f.garrisonSize,
        eraIndex: f.eraIndex,
        tributeReward: computeTributePayout(f.eraIndex),
      });
    }

    // Vassal sends friendly reinforcement patrol while treaty is active
    if (relation === 'vassal' && vassalTimer <= 0) {
      vassalTimer = 75;
      events.push({
        type: 'vassal_patrol',
        factionId: f.id,
        factionName: f.name,
        garrisonSize: f.garrisonSize,
        eraIndex: f.eraIndex,
      });
    }

    // Peaceful trade tribes develop noticeably faster than raiders!
    const isPeaceful = f.disposition === 'trade' && relation !== 'hostile';
    const growthRate = isPeaceful ? 2.25 : 1.25;
    let growthProgress = f.growthProgress + dt * growthRate;
    let garrisonSize = f.garrisonSize;
    let eraIndex = f.eraIndex;
    let eraSubStage: EraSubStage = f.eraSubStage ?? 0;

    if (growthProgress >= 100) {
      growthProgress -= 100;
      const maxGarrisonCap = vassalLevyLoaned ? 5 : 6;
      if (garrisonSize < maxGarrisonCap) {
        garrisonSize += 1;
        events.push({
          type: 'garrison_grew',
          factionId: f.id,
          factionName: f.name,
          garrisonSize,
          eraIndex,
        });
      } else if (eraSubStage === 0) {
        eraSubStage = 1;
        events.push({
          type: 'era_upgraded',
          factionId: f.id,
          factionName: f.name,
          garrisonSize,
          eraIndex,
        });
      } else if (eraIndex < Math.min(5, playerEraIndex + 2)) {
        eraIndex = (eraIndex + 1) as EraIndex;
        eraSubStage = 0;
        events.push({
          type: 'era_upgraded',
          factionId: f.id,
          factionName: f.name,
          garrisonSize,
          eraIndex,
        });
      }
    }

    let raidCooldown = Math.max(0, f.raidCooldown - dt);
    let isRaiding = f.isRaiding;
    if (isRaiding && raidCooldown <= 0) {
      isRaiding = false;
    }

    // Hostile tribes launch periodic raids (never while under city defense or vassal/tributary peace!)
    if (
      !raidTriggeredThisTick &&
      relation === 'hostile' &&
      !isRaiding &&
      cityDefenseTimer <= 0 &&
      garrisonSize >= 2 &&
      raidCooldown <= 0
    ) {
      isRaiding = true;
      raidTriggeredThisTick = true;
      raidCooldown = 145;
      const raidersCount = Math.min(4, Math.max(2, garrisonSize - 1));

      const otherTribes = factions.filter(
        (other) => other.id !== f.id && other.relation !== 'destroyed' && !humanClaimed.has(other.id)
      );
      const roll = opts?.raidTargetRoll ?? Math.random();
      let targetId: 'player' | FactionId = 'player';
      let targetName = 'Ваш лагерь';
      if (otherTribes.length > 0 && roll < 0.35) {
        const pick = otherTribes[Math.floor((roll / 0.35) * otherTribes.length) % otherTribes.length];
        targetId = pick.id;
        targetName = pick.name;
      }

      events.push({
        type: 'raid_launched',
        factionId: f.id,
        factionName: f.name,
        garrisonSize,
        eraIndex,
        raidersCount,
        targetId,
        targetName,
      });
    }

    return {
      ...f,
      relation,
      tributeCooldown: nextTribute,
      vassalTimer,
      conquestShieldTimer,
      treatyTimer,
      tributeCollectionsLeft,
      vassalLevyLoaned,
      cityDefenseTimer,
      cityDefenseCooldown,
      growthProgress,
      garrisonSize,
      eraIndex,
      eraSubStage,
      raidCooldown,
      isRaiding,
    };
  });

  return { updated, events };
}

export function evaluateDiplomacyAccess(opts: {
  intellect: number;
  hasSpeechMouth: boolean;
  eraIndex: EraIndex;
  relation: FactionRelation;
}): {
  canNegotiate: boolean;
  canAlly: boolean;
  canDemandTribute: boolean;
  canHireMercenary: boolean;
  canSummonVassalLevy: boolean;
  reason: string;
} {
  if (opts.relation === 'destroyed') {
    return {
      canNegotiate: false,
      canAlly: false,
      canDemandTribute: false,
      canHireMercenary: false,
      canSummonVassalLevy: false,
      reason: 'Поселение окончательно уничтожено после 2-го разграбления.',
    };
  }
  if (opts.relation === 'hostile') {
    return {
      canNegotiate: false,
      canAlly: false,
      canDemandTribute: false,
      canHireMercenary: false,
      canSummonVassalLevy: false,
      reason: 'Племя враждебно — сломайте ворота или стену, затем разрушьте Главное здание.',
    };
  }
  if (opts.relation === 'captured' || opts.relation === 'vassal' || opts.relation === 'tributary') {
    return {
      canNegotiate: true,
      canAlly: false,
      canDemandTribute: opts.relation !== 'vassal',
      canHireMercenary: true,
      canSummonVassalLevy: opts.relation === 'vassal',
      reason:
        opts.relation === 'vassal'
          ? 'Ваш вассал (до 8 мин): не нападает, разрешает найм и призыв 1 своего бойца в ваш отряд.'
          : opts.relation === 'tributary'
            ? 'Ваш данник (до 8 мин): платит 4× дань раз в 2 мин (до 3 сборов), открывает ворота и торговлю.'
            : 'Подчинённое поселение под вашим знаменем открывает ворота и поставляет бойцов.',
    };
  }

  const canNegotiate = opts.intellect >= 7 || opts.hasSpeechMouth || opts.eraIndex >= 1;
  if (!canNegotiate) {
    return {
      canNegotiate: false,
      canAlly: false,
      canDemandTribute: false,
      canHireMercenary: false,
      canSummonVassalLevy: false,
      reason: 'Нужен Интеллект 7+, «Разумный речевой рот» или Эпоха 1 (Племя) для торговли и найма.',
    };
  }

  const canAlly = opts.relation === 'neutral' && (opts.intellect >= 10 || opts.hasSpeechMouth || opts.eraIndex >= 2);
  const canDemandTribute = opts.relation === 'allied' || opts.eraIndex >= 2;

  return {
    canNegotiate: true,
    canAlly,
    canDemandTribute,
    canHireMercenary: true,
    canSummonVassalLevy: opts.relation === 'allied',
    reason: opts.relation === 'allied'
      ? 'Союзное поселение: торговля, наёмники и призыв 1 союзного бойца в ваш отряд.'
      : 'Мирное племя: развивается быстрее рейдеров, открыто для торговли и найма.',
  };
}

export interface TradeOffer {
  id: string;
  label: string;
  giveLabel: string;
  getLabel: string;
  cost: { dna?: number; fruits?: number; fish?: number; wood?: number; stone?: number };
  reward: { dna?: number; wood?: number; stone?: number; ore?: number; stones?: number };
}

export const NEUTRAL_TRADE_OFFERS: TradeOffer[] = [
  {
    id: 'trade_wood_stone',
    label: 'Стройматериалы для лагеря',
    giveLabel: '20 ДНК',
    getLabel: '+6 дерева, +5 камня',
    cost: { dna: 20 },
    reward: { wood: 6, stone: 5 },
  },
  {
    id: 'trade_ore',
    label: 'Слитки и горная руда',
    giveLabel: '30 ДНК',
    getLabel: '+5 руды, +4 камня',
    cost: { dna: 30 },
    reward: { ore: 5, stones: 4 },
  },
  {
    id: 'trade_food_for_dna',
    label: 'Продать плоды торговцам',
    giveLabel: '2 плода',
    getLabel: '+25 ДНК, +2 дерева',
    cost: { fruits: 2 },
    reward: { dna: 25, wood: 2 },
  },
  {
    id: 'trade_fish_for_ore',
    label: 'Обмен рыбы на руду',
    giveLabel: '1 рыба',
    getLabel: '+3 руды, +18 ДНК',
    cost: { fish: 1 },
    reward: { ore: 3, dna: 18 },
  },
];

export function computeCompassDetectionRange(
  effectiveVisionMeters: number,
  intellect: number
): { campDetectRange: number; enemyDetectRange: number } {
  return {
    campDetectRange: Math.round(effectiveVisionMeters * 2.2 + intellect * 3.5),
    enemyDetectRange: Math.round(effectiveVisionMeters * 1.15),
  };
}

export function normalizeCampResources(raw: unknown): CampResources {
  if (!raw || typeof raw !== 'object') return { wood: 0, stone: 0, ore: 0 };
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  return {
    wood: num(r.wood),
    stone: num(r.stone),
    ore: num(r.ore),
  };
}
