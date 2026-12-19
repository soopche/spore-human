export type EraIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type EraSubStage = 0 | 1;

export type LegacyEraId = 'cell' | 'shore' | 'tribe' | 'civilization' | 'space';

export interface CampResources {
  wood: number;
  stone: number;
  ore: number;
}

export interface EraAdvancePath {
  id: string;
  label: string;
  minIntellect?: number;
  minLevel?: number;
  minSquadCount?: number;
  minPhysique?: number;
  minLeadership?: number;
  minAgility?: number;
}

export interface EraDefinition {
  index: EraIndex;
  legacyId: LegacyEraId;
  name: string;
  shortName: string;
  settlementTitle: string;
  subStageTitle: string;
  subStageDescription: string;
  description: string;
  subStageResources: CampResources;
  subStagePaths: EraAdvancePath[];
  requirements: {
    intellect: number;
    level: number;
    resources: CampResources;
  };
  /** Varied development tasks: player must complete 2 different tasks + resources to enter next Era! */
  advancePaths: EraAdvancePath[];
  unlockedMeleeWeaponId: string;
  unlockedRangedWeaponId: string;
  visionRangeBonus: number;
  nightLightRadius: number;
  squadGearLabel: string;
  squadDamageMult: number;
  squadHpMult: number;
}

export const ERAS_CATALOG: EraDefinition[] = [
  {
    index: 0,
    legacyId: 'shore',
    name: 'Эпоха 0 · Зверь',
    shortName: 'Зверь',
    settlementTitle: 'Травяное гнездо',
    subStageTitle: 'Укреплённое гнездо (Этап II)',
    subStageDescription: 'Плотный хворост, защитный вал вокруг гнезда и усиленное главное логово (+60% прочности).',
    description: 'Дикое береговое гнездо стаи. Охота, рыбалка и первые шаги эволюции из воды на сушу.',
    subStageResources: { wood: 9, stone: 4, ore: 0 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 2+)', minLevel: 2 },
      { id: 'pack', label: 'Стая (2+ бойца)', minSquadCount: 2 },
      { id: 'phys', label: 'Сила (Телосл. 13+)', minPhysique: 13 },
      { id: 'mind', label: 'Разум (Интеллект 8+)', minIntellect: 8 },
    ],
    requirements: {
      intellect: 0,
      level: 1,
      resources: { wood: 0, stone: 0, ore: 0 },
    },
    advancePaths: [{ id: 'base', label: 'Стартовая эпоха', minLevel: 1 }],
    unlockedMeleeWeaponId: 'melee_claws',
    unlockedRangedWeaponId: 'ranged_stone',
    visionRangeBonus: 0,
    nightLightRadius: 0,
    squadGearLabel: 'Без снаряжения',
    squadDamageMult: 1.0,
    squadHpMult: 1.0,
  },
  {
    index: 1,
    legacyId: 'tribe',
    name: 'Эпоха 1 · Племя (Камень)',
    shortName: 'Племя',
    settlementTitle: 'Стойбище у костра',
    subStageTitle: 'Усиленное стойбище (Этап II)',
    subStageDescription: 'Укреплённый невысокий частокол (+70% HP стен), прочный Дом Вождя и боевые знамёна.',
    description:
      'Костёр, тотем, первые хрупкие стены и переход к прямохождению. Племя осваивает дубины и дротики.',
    subStageResources: { wood: 16, stone: 7, ore: 2 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 3+)', minLevel: 3 },
      { id: 'pack', label: 'Стая (2+ бойца)', minSquadCount: 2 },
      { id: 'phys', label: 'Сила (Телосл. 15+)', minPhysique: 15 },
      { id: 'agi', label: 'Ловкость (16+)', minAgility: 16 },
    ],
    requirements: {
      intellect: 9,
      level: 2,
      resources: { wood: 13, stone: 6, ore: 0 },
    },
    advancePaths: [
      { id: 'pack_exp', label: 'Опыт вожака (Ур. 2+)', minLevel: 2 },
      { id: 'pack_leader', label: 'Размер стаи (2+ бойца)', minSquadCount: 2 },
      { id: 'phys', label: 'Телосложение (14+)', minPhysique: 14 },
      { id: 'mind', label: 'Интеллект (9+)', minIntellect: 9 },
    ],
    unlockedMeleeWeaponId: 'melee_stick',
    unlockedRangedWeaponId: 'ranged_javelin',
    visionRangeBonus: 6,
    nightLightRadius: 16,
    squadGearLabel: 'Повязки и костяные амулеты',
    squadDamageMult: 1.12,
    squadHpMult: 1.15,
  },
  {
    index: 2,
    legacyId: 'tribe',
    name: 'Эпоха 2 · Деревня',
    shortName: 'Деревня',
    settlementTitle: 'Укреплённая деревня',
    subStageTitle: 'Защищённая деревня (Этап II)',
    subStageDescription: 'Усиленные бревенчатые стены, башня стражи и крепкая Ратуша деревни (+65% HP).',
    description: 'Высокий частокол, ворота, хижины, склад и смотровая вышка. Воины берут луки и копья.',
    subStageResources: { wood: 24, stone: 11, ore: 6 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 4+)', minLevel: 4 },
      { id: 'pack', label: 'Стая (3+ бойца)', minSquadCount: 3 },
      { id: 'phys', label: 'Сила (Телосл. 17+)', minPhysique: 17 },
      { id: 'mind', label: 'Разум (Интеллект 13+)', minIntellect: 13 },
    ],
    requirements: {
      intellect: 11,
      level: 3,
      resources: { wood: 20, stone: 9, ore: 4 },
    },
    advancePaths: [
      { id: 'lvl', label: 'Опыт вожака (Ур. 3+)', minLevel: 3 },
      { id: 'pack', label: 'Войско (3+ бойца)', minSquadCount: 3 },
      { id: 'strength', label: 'Телосложение (16+)', minPhysique: 16 },
      { id: 'mind', label: 'Интеллект (11+)', minIntellect: 11 },
    ],
    unlockedMeleeWeaponId: 'melee_spear',
    unlockedRangedWeaponId: 'ranged_bow',
    visionRangeBonus: 12,
    nightLightRadius: 28,
    squadGearLabel: 'Деревянные щиты и луки',
    squadDamageMult: 1.25,
    squadHpMult: 1.35,
  },
  {
    index: 3,
    legacyId: 'civilization',
    name: 'Эпоха 3 · Городок (Металл)',
    shortName: 'Городок',
    settlementTitle: 'Каменный городок',
    subStageTitle: 'Цитадель городка (Этап II)',
    subStageDescription: 'Утолщённые каменные стены, железные решётки ворот и усиленная Цитадель (+70% HP).',
    description: 'Каменные стены с зубцами, башни, кузница и знамёна. Мечи, арбалеты и повозки.',
    subStageResources: { wood: 68, stone: 34, ore: 38 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 7+)', minLevel: 7 },
      { id: 'pack', label: 'Войско (4+ бойца)', minSquadCount: 4 },
      { id: 'leader', label: 'Лидерство (11+)', minLeadership: 11 },
      { id: 'mind', label: 'Разум (Интеллект 19+)', minIntellect: 19 },
    ],
    requirements: {
      intellect: 17,
      level: 6,
      resources: { wood: 52, stone: 26, ore: 28 },
    },
    advancePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 6+)', minLevel: 6 },
      { id: 'pack', label: 'Войско (4+ бойца)', minSquadCount: 4 },
      { id: 'strength', label: 'Телосложение (20+)', minPhysique: 20 },
      { id: 'mind', label: 'Интеллект (17+)', minIntellect: 17 },
    ],
    unlockedMeleeWeaponId: 'melee_sword',
    unlockedRangedWeaponId: 'ranged_crossbow',
    visionRangeBonus: 18,
    nightLightRadius: 38,
    squadGearLabel: 'Кованая броня, мечи и арбалеты',
    squadDamageMult: 1.42,
    squadHpMult: 1.6,
  },
  {
    index: 4,
    legacyId: 'civilization',
    name: 'Эпоха 4 · Крепость (Порох)',
    shortName: 'Крепость',
    settlementTitle: 'Береговая крепость',
    subStageTitle: 'Неприступный бастион (Этап II)',
    subStageDescription: 'Тяжёлые бастионы, укреплённая главная башня и повышенная броня гарнизона.',
    description: 'Бастион с зубчатыми башнями, арсенал, причал и пороховое оружие гарнизона.',
    subStageResources: { wood: 105, stone: 54, ore: 66 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 9+)', minLevel: 9 },
      { id: 'pack', label: 'Армия (5+ бойцов)', minSquadCount: 5 },
      { id: 'leader', label: 'Лидерство (15+)', minLeadership: 15 },
      { id: 'mind', label: 'Наука (Интеллект 25+)', minIntellect: 25 },
    ],
    requirements: {
      intellect: 22,
      level: 8,
      resources: { wood: 85, stone: 44, ore: 52 },
    },
    advancePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 8+)', minLevel: 8 },
      { id: 'pack', label: 'Армия (5+ бойцов)', minSquadCount: 5 },
      { id: 'leader', label: 'Лидерство (13+)', minLeadership: 13 },
      { id: 'mind', label: 'Интеллект (22+)', minIntellect: 22 },
    ],
    unlockedMeleeWeaponId: 'melee_saber',
    unlockedRangedWeaponId: 'ranged_musket',
    visionRangeBonus: 26,
    nightLightRadius: 52,
    squadGearLabel: 'Мундиры, сабли и мушкеты',
    squadDamageMult: 1.62,
    squadHpMult: 1.9,
  },
  {
    index: 5,
    legacyId: 'space',
    name: 'Эпоха 5 · Город / Столица',
    shortName: 'Столица',
    settlementTitle: 'Столица и космодром',
    subStageTitle: 'Орбитальная столица (Этап II)',
    subStageDescription: 'Энергетический купол цитадели и полная готовность космодрома к звёздному этапу.',
    description: 'Высокая цитадель, маяки, оптика и площадка космодрома для шага в космос.',
    subStageResources: { wood: 165, stone: 85, ore: 110 },
    subStagePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 12+)', minLevel: 12 },
      { id: 'pack', label: 'Империя (6+ бойцов)', minSquadCount: 6 },
      { id: 'leader', label: 'Лидерство (19+)', minLeadership: 19 },
      { id: 'mind', label: 'Технологии (Интеллект 32+)', minIntellect: 32 },
    ],
    requirements: {
      intellect: 28,
      level: 10,
      resources: { wood: 130, stone: 68, ore: 86 },
    },
    advancePaths: [
      { id: 'lvl', label: 'Опыт (Ур. 10+)', minLevel: 10 },
      { id: 'pack', label: 'Армия (6+ бойцов)', minSquadCount: 6 },
      { id: 'leader', label: 'Лидерство (17+)', minLeadership: 17 },
      { id: 'mind', label: 'Интеллект (28+)', minIntellect: 28 },
    ],
    unlockedMeleeWeaponId: 'melee_energy_blade',
    unlockedRangedWeaponId: 'ranged_plasma',
    visionRangeBonus: 40,
    nightLightRadius: 80,
    squadGearLabel: 'Визоры и энергооружие столицы',
    squadDamageMult: 1.85,
    squadHpMult: 2.25,
  },
];

export function getEraDefinition(eraIndex: number): EraDefinition {
  const clamped = Math.max(0, Math.min(5, Math.floor(eraIndex))) as EraIndex;
  return ERAS_CATALOG[clamped];
}

export function legacyEraToIndex(era?: string): EraIndex {
  if (era === 'space') return 5;
  if (era === 'civilization') return 3;
  if (era === 'tribe') return 1;
  return 0;
}

export interface EraPathEvaluation {
  id: string;
  label: string;
  met: boolean;
  missing: string[];
}

export interface ResourceCheckItem {
  key: 'wood' | 'stone' | 'ore';
  label: string;
  have: number;
  need: number;
  met: boolean;
}

export interface EraAdvanceExtraContext {
  squadCount?: number;
  physique?: number;
  leadership?: number;
  agility?: number;
  subStage?: EraSubStage;
}

export function canAdvanceEra(
  currentEra: EraIndex,
  intellect: number,
  playerLevel: number,
  resources: CampResources,
  techBonus = 0,
  extra?: EraAdvanceExtraContext
): {
  canAdvance: boolean;
  actionKind: 'substage' | 'next_era' | 'max';
  actionLabel: string;
  targetTitle: string;
  targetDescription: string;
  nextEra: EraDefinition | null;
  requiredResources: CampResources;
  resourceChecks: ResourceCheckItem[];
  requiredPathsCount: number;
  metPathsCount: number;
  missingReasons: string[];
  satisfiedPathLabel: string | null;
  pathOptions: EraPathEvaluation[];
} {
  const curDef = getEraDefinition(currentEra);
  const subStage: EraSubStage = extra?.subStage ?? 0;

  if (currentEra >= 5 && subStage >= 1) {
    return {
      canAdvance: false,
      actionKind: 'max',
      actionLabel: 'Высший уровень',
      targetTitle: curDef.subStageTitle,
      targetDescription: 'Столица и Космодром полностью укреплены.',
      nextEra: null,
      requiredResources: { wood: 0, stone: 0, ore: 0 },
      resourceChecks: [],
      requiredPathsCount: 0,
      metPathsCount: 0,
      missingReasons: ['Достигнута высшая эпоха и полное укрепление этапа'],
      satisfiedPathLabel: null,
      pathOptions: [],
    };
  }

  const isSubStageStep = subStage === 0;
  const targetEraDef = isSubStageStep ? curDef : ERAS_CATALOG[currentEra + 1];
  const reqRes = isSubStageStep ? curDef.subStageResources : targetEraDef.requirements.resources;
  const rawPaths = isSubStageStep ? curDef.subStagePaths : targetEraDef.advancePaths;
  // Era 0-2: 1 task for Stage II, 2 tasks for Era advance; Era 3+: steeper (2 tasks for Stage II, 3 tasks for Era advance!)
  const targetIndex = targetEraDef.index;
  const requiredPathsCount = isSubStageStep
    ? targetIndex >= 3
      ? Math.min(2, rawPaths.length)
      : 1
    : targetIndex >= 3
      ? Math.min(3, rawPaths.length)
      : Math.min(2, rawPaths.length);

  const effInt = intellect + techBonus;
  const squadCount = extra?.squadCount ?? 1;
  const physique = extra?.physique ?? 10;
  const leadership = extra?.leadership ?? 6;
  const agility = extra?.agility ?? 10;

  const resourceChecks: ResourceCheckItem[] = [
    { key: 'wood', label: 'Дерево', have: resources.wood, need: reqRes.wood, met: resources.wood >= reqRes.wood },
    { key: 'stone', label: 'Камень', have: resources.stone, need: reqRes.stone, met: resources.stone >= reqRes.stone },
    { key: 'ore', label: 'Руда', have: resources.ore, need: reqRes.ore, met: resources.ore >= reqRes.ore },
  ];

  const missingResources = resourceChecks
    .filter((rc) => !rc.met)
    .map((rc) => `${rc.label} ${rc.have}/${rc.need}`);

  const pathOptions: EraPathEvaluation[] = rawPaths.map((path) => {
    const missing: string[] = [];
    if (path.minIntellect && effInt < path.minIntellect) {
      missing.push(`Инт ${effInt}/${path.minIntellect}`);
    }
    if (path.minLevel && playerLevel < path.minLevel) {
      missing.push(`Ур.${playerLevel}/${path.minLevel}`);
    }
    if (path.minSquadCount && squadCount < path.minSquadCount) {
      missing.push(`Стая ${squadCount}/${path.minSquadCount}`);
    }
    if (path.minPhysique && physique < path.minPhysique) {
      missing.push(`Телосл. ${physique}/${path.minPhysique}`);
    }
    if (path.minLeadership && leadership < path.minLeadership) {
      missing.push(`Лидер. ${leadership}/${path.minLeadership}`);
    }
    if (path.minAgility && agility < path.minAgility) {
      missing.push(`Ловк. ${agility}/${path.minAgility}`);
    }
    return {
      id: path.id,
      label: path.label,
      met: missing.length === 0,
      missing,
    };
  });

  const metPaths = pathOptions.filter((p) => p.met);
  const metPathsCount = metPaths.length;
  const pathsSatisfied = metPathsCount >= requiredPathsCount;

  const missingReasons: string[] = [...missingResources];
  if (!pathsSatisfied) {
    missingReasons.push(`Задачи развития: ${metPathsCount}/${requiredPathsCount}`);
  }

  return {
    canAdvance: missingResources.length === 0 && pathsSatisfied,
    actionKind: isSubStageStep ? 'substage' : 'next_era',
    actionLabel: isSubStageStep
      ? `Укрепить поселение (Эп.${currentEra} · Этап II)`
      : `Перейти в Эпоху ${targetEraDef.index}`,
    targetTitle: isSubStageStep ? curDef.subStageTitle : `${targetEraDef.name} (${targetEraDef.settlementTitle})`,
    targetDescription: isSubStageStep ? curDef.subStageDescription : targetEraDef.description,
    nextEra: isSubStageStep ? curDef : targetEraDef,
    requiredResources: reqRes,
    resourceChecks,
    requiredPathsCount,
    metPathsCount,
    missingReasons,
    satisfiedPathLabel: pathsSatisfied ? metPaths.slice(0, requiredPathsCount).map((p) => p.label).join(' + ') : null,
    pathOptions,
  };
}

