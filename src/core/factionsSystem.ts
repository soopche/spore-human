import { CampResources, EraIndex, EraSubStage } from './erasCatalog';

export type SquadClass = 'infantry' | 'archer' | 'gatherer' | 'guardian';

export type SquadFormation = 'wedge' | 'line' | 'circle';

export type FactionRelation = 'neutral' | 'allied' | 'hostile' | 'captured' | 'tributary' | 'vassal';

export type ConquestChoice = 'loot' | 'tribute' | 'vassal';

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
    const reward = {
      dna: 65 + tier * 25,
      wood: 12 + tier * 6,
      stone: 10 + tier * 6,
      ore: 5 + tier * 5,
    };
    return {
      updated: {
        ...faction,
        relation: 'hostile',
        reputation: -95,
        eraIndex: Math.max(1, faction.eraIndex - 1) as EraIndex,
        eraSubStage: 0,
        garrisonSize: Math.max(1, faction.garrisonSize - 2),
        raidCooldown: 190,
        isRaiding: false,
      },
      reward,
      summary: `Вы разграбили «${faction.name}»: +${reward.dna} ДНК, +${reward.wood} дер., +${reward.stone} кам., +${reward.ore} руды!`,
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
        vassalTimer: 55,
      },
      reward,
      summary: `«${faction.name}» обложено данью! Племя регулярно присылает ресурсы и ДНК.`,
    };
  }
  // vassal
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
      vassalTimer: 45,
    },
    reward,
    summary: `«${faction.name}» стало вашим вассалом! Их воины приходят на помощь в бою и доступны для найма.`,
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
  type: 'garrison_grew' | 'era_upgraded' | 'raid_launched' | 'tribute_delivered' | 'vassal_patrol';
  factionId: FactionId;
  factionName: string;
  garrisonSize: number;
  eraIndex: EraIndex;
  raidersCount?: number;
  /** Raids can target either the player OR another AI tribe! */
  targetId?: 'player' | FactionId;
  targetName?: string;
  tributeReward?: { dna: number; wood: number; stone: number; ore: number };
}

/**
 * Pure simulation tick for living AI factions:
 * - Peaceful/trade tribes NEVER attack unprovoked and develop ~1.75x faster!
 * - Aggressive tribes grow slower and launch raids on BOTH the player AND other AI tribes!
 * - Tributary tribes send periodic automatic tribute; Vassals send helpful allied patrols!
 */
export function tickFactionsAI(
  factions: FactionCampState[],
  dt: number,
  playerEraIndex: EraIndex,
  opts?: { playerControlledFactionId?: PlayableSettlementId; raidTargetRoll?: number }
): { updated: FactionCampState[]; events: FactionSimulationEvent[] } {
  const events: FactionSimulationEvent[] = [];
  const anyActiveRaid = factions.some((f) => f.isRaiding && f.raidCooldown - dt > 0);
  let raidTriggeredThisTick = anyActiveRaid;

  const updated = factions.map((f) => {
    if (opts?.playerControlledFactionId === f.id) {
      return { ...f, tributeCooldown: Math.max(0, f.tributeCooldown - dt) };
    }

    const nextTribute = Math.max(0, f.tributeCooldown - dt);
    let vassalTimer = Math.max(0, (f.vassalTimer ?? 55) - dt);

    // Tributary sends automatic periodic tribute
    if (f.relation === 'tributary' && vassalTimer <= 0) {
      vassalTimer = 55;
      const tier = Math.max(1, f.eraIndex);
      events.push({
        type: 'tribute_delivered',
        factionId: f.id,
        factionName: f.name,
        garrisonSize: f.garrisonSize,
        eraIndex: f.eraIndex,
        tributeReward: {
          dna: 18 + tier * 6,
          wood: 3 + tier * 2,
          stone: 3 + tier,
          ore: tier >= 2 ? tier : 0,
        },
      });
    }

    // Vassal sends friendly reinforcement patrol + small tribute
    if (f.relation === 'vassal' && vassalTimer <= 0) {
      vassalTimer = 65;
      events.push({
        type: 'vassal_patrol',
        factionId: f.id,
        factionName: f.name,
        garrisonSize: f.garrisonSize,
        eraIndex: f.eraIndex,
      });
    }

    // Peaceful trade tribes develop noticeably faster than raiders!
    const isPeaceful = f.disposition === 'trade' && f.relation !== 'hostile';
    const growthRate = isPeaceful ? 2.25 : 1.25;
    let growthProgress = f.growthProgress + dt * growthRate;
    let garrisonSize = f.garrisonSize;
    let eraIndex = f.eraIndex;
    let eraSubStage: EraSubStage = f.eraSubStage ?? 0;

    if (growthProgress >= 100) {
      growthProgress -= 100;
      if (garrisonSize < 6) {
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
    // Failsafe: if a previous raid wave timed out (e.g. bot-vs-bot skirmish ended), clear isRaiding so raids never stall!
    if (isRaiding && raidCooldown <= 0) {
      isRaiding = false;
    }

    // Hostile tribes launch periodic raids (~every 2.5 min) — mostly against the player (~65%), plus occasional bot-vs-bot wars!
    if (
      !raidTriggeredThisTick &&
      f.relation === 'hostile' &&
      !isRaiding &&
      garrisonSize >= 2 &&
      raidCooldown <= 0
    ) {
      isRaiding = true;
      raidTriggeredThisTick = true;
      raidCooldown = 145;
      const raidersCount = Math.min(4, Math.max(2, garrisonSize - 1));

      // ~35% another AI tribe (so bots still fight each other), ~65% the player so the player definitely experiences raids!
      const otherTribes = factions.filter(
        (other) => other.id !== f.id && other.id !== opts?.playerControlledFactionId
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
      tributeCooldown: nextTribute,
      vassalTimer,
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
  reason: string;
} {
  if (opts.relation === 'hostile') {
    return {
      canNegotiate: false,
      canAlly: false,
      canDemandTribute: false,
      canHireMercenary: false,
      reason: 'Племя враждебно — сломайте ворота и Главное здание, чтобы разграбить, обложить данью или сделать вассалом.',
    };
  }
  if (opts.relation === 'captured' || opts.relation === 'vassal' || opts.relation === 'tributary') {
    return {
      canNegotiate: true,
      canAlly: false,
      canDemandTribute: true,
      canHireMercenary: true,
      reason:
        opts.relation === 'vassal'
          ? 'Ваш вассал: присылает боевую подмогу, открывает ворота и позволяет нанимать своих воинов.'
          : opts.relation === 'tributary'
            ? 'Ваш данник: исправно платит регулярную дань, открывает ворота и разрешает наём бойцов.'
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
    reason: opts.relation === 'allied'
      ? 'Союзное поселение: торговля, дань и найм элитных воинов племени.'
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
