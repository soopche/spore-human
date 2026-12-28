import { BossDefinition, BossId } from './bossSystem';
import {
  CreatureSaveData,
  DEFAULT_AMPHIBIAN_PARTS,
  SquadMemberRecord,
  createPresetSave,
  normalizeAppearance,
  syncPaletteWithAppearance,
} from './dnaContract';
import {
  AdventureBiome,
  AdventureQuestType,
  AdventureResultStatus,
  AdventureToSpaceResult,
  STAGE3_URL,
  SpaceToAdventureMission,
  Stage2SquadExportItem,
} from './spaceBridge';
import { getEraDefinition } from './erasCatalog';
import { EquippedPart, PARTS_BY_ID } from './partsCatalog';
import { CoreStats, computeCreatureStats, createDefaultProgression, normalizeProgression } from './stats';

export interface AdventureBiomeConfig {
  id: AdventureBiome;
  label: string;
  groundHex: string;
  groundAltHex: string;
  rockHex: string;
  accentHex: string;
  hazardHex: string;
  fogHex: string;
  sunHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  defaultSkyHex: string;
  relicName: string;
  safariSpecies: [string, string, string];
  bossTemplateId: BossId;
  bossName: string;
  bossTitle: string;
}

export const ADVENTURE_BIOME_CONFIGS: Record<AdventureBiome, AdventureBiomeConfig> = {
  lush: {
    id: 'lush',
    label: 'Изумрудные джунгли',
    groundHex: '#2f6d47',
    groundAltHex: '#3f8452',
    rockHex: '#4b5b52',
    accentHex: '#34d399',
    hazardHex: '#10b981',
    fogHex: '#5ca89a',
    sunHex: '#fff3d6',
    hemiSkyHex: '#8ce6dc',
    hemiGroundHex: '#23422f',
    defaultSkyHex: '#63bfb8',
    relicName: 'Био-Ядро Древних Джунглей',
    safariSpecies: ['Изумрудный Спринтер', 'Люминесцентный Рогач', 'Листокрылый Сталкер'],
    bossTemplateId: 'forest_golem',
    bossName: 'Первобытный Титан Чащи',
    bossTitle: 'Владыка Живой Планеты',
  },
  volcanic: {
    id: 'volcanic',
    label: 'Вулканическая пустошь',
    groundHex: '#3b2b27',
    groundAltHex: '#52342c',
    rockHex: '#2c2423',
    accentHex: '#f97316',
    hazardHex: '#ef4444',
    fogHex: '#5e2c1e',
    sunHex: '#ffbb80',
    hemiSkyHex: '#d96b38',
    hemiGroundHex: '#261411',
    defaultSkyHex: '#5a241c',
    relicName: 'Магмовый Артефакт Ядра',
    safariSpecies: ['Пепельный Панцирник', 'Лавовый Саламандр', 'Обсидиановый Прыгун'],
    bossTemplateId: 'volcanic_colossus',
    bossName: 'Огненный Колосс Кальдеры',
    bossTitle: 'Повелитель Лавы',
  },
  ice: {
    id: 'ice',
    label: 'Ледяная тундра',
    groundHex: '#b8d7e8',
    groundAltHex: '#94bfd8',
    rockHex: '#56758f',
    accentHex: '#38bdf8',
    hazardHex: '#0ea5e9',
    fogHex: '#8eb8d4',
    sunHex: '#eef8ff',
    hemiSkyHex: '#bae6fd',
    hemiGroundHex: '#3c5973',
    defaultSkyHex: '#8ecae6',
    relicName: 'Крио-Призма Вечной Мерзлоты',
    safariSpecies: ['Снежный Гривач', 'Ледяной Хрустальник', 'Полярный Бегун'],
    bossTemplateId: 'kraken_crab',
    bossName: 'Крио-Краб Ледника',
    bossTitle: 'Страж Ледяного Щита',
  },
  desert: {
    id: 'desert',
    label: 'Песчаные дюны',
    groundHex: '#c9985c',
    groundAltHex: '#b57f45',
    rockHex: '#855834',
    accentHex: '#fbbf24',
    hazardHex: '#d97706',
    fogHex: '#cc9761',
    sunHex: '#ffe8b8',
    hemiSkyHex: '#f6c88a',
    hemiGroundHex: '#634124',
    defaultSkyHex: '#d99a5b',
    relicName: 'Солнечный Скипетр Барханов',
    safariSpecies: ['Дюнный Скорпид', 'Золотой Пескоход', 'Барханный Охотник'],
    bossTemplateId: 'volcanic_colossus',
    bossName: 'Колосс Солнечных Руин',
    bossTitle: 'Титан Пустыни',
  },
  toxic: {
    id: 'toxic',
    label: 'Кислотные болота',
    groundHex: '#3f5229',
    groundAltHex: '#566b2d',
    rockHex: '#333b2e',
    accentHex: '#a3e635',
    hazardHex: '#84cc16',
    fogHex: '#5a703a',
    sunHex: '#e3f7a8',
    hemiSkyHex: '#a3cf59',
    hemiGroundHex: '#253019',
    defaultSkyHex: '#4d6b3c',
    relicName: 'Мутагенная Капсула Спороцвета',
    safariSpecies: ['Споровый Слизень', 'Кислотный Шипоспин', 'Болотный Тритон'],
    bossTemplateId: 'kraken_crab',
    bossName: 'Токсичный Гидра-Краб',
    bossTitle: 'Хозяин Кислотных Топей',
  },
  crystal: {
    id: 'crystal',
    label: 'Кристальные шпили',
    groundHex: '#3c2e5c',
    groundAltHex: '#4e3978',
    rockHex: '#281e42',
    accentHex: '#c084fc',
    hazardHex: '#38bdf8',
    fogHex: '#483575',
    sunHex: '#f0dbff',
    hemiSkyHex: '#a78bfa',
    hemiGroundHex: '#211838',
    defaultSkyHex: '#3b2d6b',
    relicName: 'Звёздный Резонатор Кристалла',
    safariSpecies: ['Призматический Олень', 'Эфирный Кристаллокрыл', 'Аметистовый Ловец'],
    bossTemplateId: 'forest_golem',
    bossName: 'Кристальный Архиголем',
    bossTitle: 'Хранитель Звёздных Шпилей',
  },
};

export interface AdventureQuestMeta {
  type: AdventureQuestType;
  title: string;
  shortGoal: string;
  description: string;
}

export const ADVENTURE_QUEST_META: Record<AdventureQuestType, AdventureQuestMeta> = {
  labyrinth: {
    type: 'labyrinth',
    title: 'Лабиринт древних',
    shortGoal: 'Найдите 3 энергоключа и откройте реликвию',
    description: 'Пройдите каменный лабиринт, активируйте 3 ключа (зрение и полёт помогут найти скрытые) и заберите реликвию в центре.',
  },
  super_boss: {
    type: 'super_boss',
    title: 'Арена Супер-Босса',
    shortGoal: 'Победите Супер-Босса планеты',
    description: 'Сразитесь с гигантским хранителем планеты с 3 фазами атак. Уклоняйтесь от ударных волн и добивайте босса вместе с отрядом.',
  },
  puzzle_ruins: {
    type: 'puzzle_ruins',
    title: 'Головоломка руин',
    shortGoal: 'Активируйте 4 кристалла и откройте хранилище',
    description: 'Нажмите 4 древние энергоплиты (часть на возвышенностях — используйте отряд или крылья), чтобы снять щит с реликвии.',
  },
  base_assault: {
    type: 'base_assault',
    title: 'Штурм планеты',
    shortGoal: 'Прорвите оборону базы и победите командира',
    description: 'Уничтожьте ворота, подавите турели и одолейте вражеского командира, чтобы поднять флаг вашего вида и захватить планету.',
  },
  safari_capture: {
    type: 'safari_capture',
    title: 'Охота за образцами',
    shortGoal: 'Выследите и поймайте 3 редких существ',
    description: 'Найдите 3 редких существ этого биома, ослабьте их или подойдите вплотную и нажмите [E], чтобы телепортировать образцы на корабль.',
  },
};

/** Deterministic Mulberry32 PRNG so co-op peers build identical maps from mission.seed. */
export function createDeterministicRng(seed: number): () => number {
  let t = (Math.floor(seed) >>> 0) || 1337;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AdventureGravityPhysics {
  gravity: number;
  fallAccel: number;
  jumpVelocity: number;
  flightLiftMult: number;
  flightStaminaMult: number;
}

/**
 * Maps planetary gravity (0.55..1.35) into real jump height, fall acceleration, and wing/jetpack lift!
 */
export function computeAdventureGravityPhysics(rawGravity: number): AdventureGravityPhysics {
  const gravity = Math.max(0.55, Math.min(1.35, Number.isFinite(rawGravity) ? rawGravity : 1.0));
  const fallAccel = Number((20.5 * gravity).toFixed(3));
  // Lower gravity gives noticeably loftier jumps; higher gravity feels heavy & grounded
  const jumpVelocity = Number((10.4 / Math.pow(gravity, 0.35)).toFixed(3));
  const flightLiftMult = Number((1 / Math.pow(gravity, 0.72)).toFixed(3));
  const flightStaminaMult = Number(Math.pow(gravity, 0.55).toFixed(3));
  return {
    gravity,
    fallAccel,
    jumpVelocity,
    flightLiftMult,
    flightStaminaMult,
  };
}

/**
 * Builds an isolated, temporary CreatureSaveData from a SpaceToAdventureMission
 * WITHOUT ever writing to localStorage['evo_shore_pack_save_v1'].
 */
export function buildAdventureTempSave(mission: SpaceToAdventureMission): CreatureSaveData {
  const base = createPresetSave('amphibian');
  const parts: EquippedPart[] =
    mission.hero.heroPartsSnapshot && mission.hero.heroPartsSnapshot.length >= 3
      ? mission.hero.heroPartsSnapshot.map((p) => ({ ...p }))
      : DEFAULT_AMPHIBIAN_PARTS.map((p) => ({ ...p }));

  const appearance = normalizeAppearance(mission.hero.appearance, base.appearance);
  const palette = syncPaletteWithAppearance(base.palette, appearance);

  // Determine posture safely based on equipped legs/parts
  const hasLegs = parts.some((p) => p.slot === 'legs');
  const posture = hasLegs ? 'upright' : 'aquatic';

  // Compute baseline stats from parts, then set bonusStats to match mission.hero.stats closely
  const zeroMetrics = computeCreatureStats(parts, mission.hero.diet, undefined, posture, []);
  const targetStats: CoreStats = mission.hero.stats;
  const bonusStats: CoreStats = {
    physique: Math.max(0, Math.round(targetStats.physique - zeroMetrics.core.physique)),
    agility: Math.max(0, Math.round(targetStats.agility - zeroMetrics.core.agility)),
    stamina: Math.max(0, Math.round(targetStats.stamina - zeroMetrics.core.stamina)),
    health: Math.max(0, Math.round(targetStats.health - zeroMetrics.core.health)),
    intellect: Math.max(0, Math.round(targetStats.intellect - zeroMetrics.core.intellect)),
    leadership: Math.max(0, Math.round(targetStats.leadership - zeroMetrics.core.leadership)),
  };

  const progression = normalizeProgression({
    ...createDefaultProgression(),
    level: Math.max(1, Math.round(mission.hero.heroLevel || 1)),
    bonusStats,
  });

  const finalMetrics = computeCreatureStats(parts, mission.hero.diet, bonusStats, posture, []);

  const squadMembers: SquadMemberRecord[] = (mission.squad ?? []).map((item, idx) => ({
    id: item.id || `adv_squad_${idx + 1}`,
    name: item.name || (item.isCommander ? 'Полководец' : `Боец #${idx + 1}`),
    role: item.role,
    recruited: true,
    level: Math.max(1, Math.round(item.level || 1)),
    xp: 0,
    nextXp: 80 + Math.max(1, item.level) * 35,
    hp: Math.max(40, Math.round(item.maxHp || 120)),
    maxHp: Math.max(40, Math.round(item.maxHp || 120)),
    isCommander: Boolean(item.isCommander),
    customColor: item.customColor,
    upgradeTier: Math.max(0, Math.min(3, Math.round(item.upgradeTier ?? 0))),
  }));

  const unlockedParts = Array.from(
    new Set([...base.unlockedParts, ...parts.map((p) => p.partId).filter((id) => Boolean(PARTS_BY_ID[id]))])
  );

  return {
    ...base,
    species: mission.hero.species || base.species,
    diet: finalMetrics.derived.diet,
    posture,
    appearance,
    palette,
    parts,
    unlockedParts,
    stats: finalMetrics.core,
    progression,
    era: getEraDefinition(6).legacyId,
    eraIndex: 6,
    eraSubStage: 1,
    needs: {
      hp: finalMetrics.derived.maxHp,
      stamina: finalMetrics.derived.maxStamina,
      hunger: 100,
      thirst: 100,
      waterReserve: 100,
      fatigue: 0,
    },
    skills: {
      melee: {
        level: Math.max(1, Math.min(20, Math.floor(progression.level * 0.6) + 1)),
        xp: 0,
        nextXp: 80,
        equippedWeaponId: 'melee_energy_blade',
      },
      ranged: {
        level: Math.max(1, Math.min(20, Math.floor(progression.level * 0.6) + 1)),
        xp: 0,
        nextXp: 80,
        equippedWeaponId: 'ranged_plasma',
      },
    },
    ammo: {
      stones: 25,
      javelins: 20,
      arrows: 35,
      bolts: 35,
      bullets: 40,
      plasma: 80,
    },
    squad: {
      command: 'follow',
      formation: 'wedge',
      combatStance: 'melee',
      members: squadMembers,
    },
    stage1Session: mission.room
      ? {
          room: mission.room,
          isHost: mission.isHost,
          playerName: mission.playerName,
          fromUrl: mission.returnUrl,
        }
      : undefined,
  };
}

// ================= DETERMINISTIC ARENA LAYOUT GENERATOR =================

export interface AdventureWallSegment {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  destructible?: boolean;
  isGate?: boolean;
  maxHp?: number;
}

export interface AdventureKeyNode {
  id: string;
  x: number;
  z: number;
  hidden: boolean;
  label: string;
}

export interface AdventureHazardTrap {
  id: string;
  x: number;
  z: number;
  radius: number;
  cycleSec: number;
  phaseOffset: number;
}

export interface AdventurePuzzlePlate {
  id: string;
  x: number;
  z: number;
  elevation: number;
  radius: number;
  label: string;
}

export interface AdventureTurretNode {
  id: string;
  x: number;
  z: number;
  hp: number;
  fireRange: number;
}

export interface AdventureEnemySpawn {
  id: string;
  name: string;
  x: number;
  z: number;
  isCommander?: boolean;
  isRanged?: boolean;
  scale: number;
  hp: number;
  damage: number;
}

export interface AdventureSafariSpawn {
  id: string;
  speciesName: string;
  x: number;
  z: number;
  maxHp: number;
  speed: number;
  accentColor: string;
}

export interface AdventurePropPlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  kind: 'spire' | 'flora' | 'crystal' | 'boulder';
}

export interface AdventureArenaLayout {
  arenaRadius: number;
  dropshipPos: { x: number; z: number };
  playerSpawn: { x: number; z: number; yaw: number };
  relicPos: { x: number; z: number } | null;
  flagPos: { x: number; z: number } | null;
  walls: AdventureWallSegment[];
  keys: AdventureKeyNode[];
  traps: AdventureHazardTrap[];
  puzzlePlates: AdventurePuzzlePlate[];
  turrets: AdventureTurretNode[];
  enemies: AdventureEnemySpawn[];
  safariTargets: AdventureSafariSpawn[];
  superBossDef: BossDefinition | null;
  props: AdventurePropPlacement[];
}

export function createAdventureSuperBossDef(
  mission: SpaceToAdventureMission
): BossDefinition {
  const biomeCfg = ADVENTURE_BIOME_CONFIGS[mission.biome];
  const diff = Math.max(1, Math.min(10, mission.difficulty));
  const diffMult = 1 + (diff - 1) * 0.24;
  return {
    id: biomeCfg.bossTemplateId,
    name: `${biomeCfg.bossName} · ${mission.planetName}`,
    title: biomeCfg.bossTitle,
    biomeLabel: biomeCfg.label,
    homeX: 0,
    homeZ: -12,
    scale: Math.min(3.8, 3.05 + (diff - 1) * 0.08),
    maxHp: Math.round(1350 * diffMult),
    armor: Math.round(10 + diff * 2),
    moveSpeed: 2.4 + diff * 0.08,
    aggroRadius: 34,
    leashRadius: 64,
    meleeDamage: Math.round(28 * diffMult),
    boulderDamage: Math.round(42 * diffMult),
    chargeDamage: Math.round(52 * diffMult),
    boulderRadius: 4.8,
    chargeLength: 22,
    chargeWidth: 4.4,
    chargeSpeed: 14.5 + diff * 0.35,
    dnaReward: Math.round(140 * diffMult),
    xpReward: Math.round(200 * diffMult),
    primaryColor: biomeCfg.rockHex,
    secondaryColor: biomeCfg.accentHex,
    accentColor: biomeCfg.hazardHex,
    poiName: `Кратер ${mission.planetName}`,
    dropPartId: 'special_shell_armor',
    dropPartLabel: biomeCfg.relicName,
  };
}

/**
 * Deterministically builds the compact 3D planetary arena layout for any of the 5 quest types.
 */
export function generateAdventureArenaLayout(
  mission: SpaceToAdventureMission
): AdventureArenaLayout {
  const rng = createDeterministicRng(mission.seed);
  const biomeCfg = ADVENTURE_BIOME_CONFIGS[mission.biome];
  const diff = Math.max(1, Math.min(10, mission.difficulty));
  const diffMult = 1 + (diff - 1) * 0.22;

  const arenaRadius = 64;
  const dropshipPos = { x: 0, z: 42 };
  // Player spawns on open clearing in front of dropship, facing North (-Z -> yaw = Math.PI) toward central landmark!
  const playerSpawn = { x: 0, z: 30, yaw: Math.PI };

  const walls: AdventureWallSegment[] = [];
  const keys: AdventureKeyNode[] = [];
  const traps: AdventureHazardTrap[] = [];
  const puzzlePlates: AdventurePuzzlePlate[] = [];
  const turrets: AdventureTurretNode[] = [];
  const enemies: AdventureEnemySpawn[] = [];
  const safariTargets: AdventureSafariSpawn[] = [];
  const props: AdventurePropPlacement[] = [];
  let relicPos: { x: number; z: number } | null = null;
  let flagPos: { x: number; z: number } | null = null;
  let superBossDef: BossDefinition | null = null;

  // Natural outer alien cliff / spire perimeter props (never boxed indoor walls!)
  const perimeterCount = 42;
  for (let i = 0; i < perimeterCount; i++) {
    const angle = (i / perimeterCount) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const dist = arenaRadius - 2 + rng() * 10;
    props.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      scale: 1.4 + rng() * 1.9,
      rotY: rng() * Math.PI * 2,
      kind: i % 3 === 0 ? 'spire' : 'boulder',
    });
  }

  // Interior micro-vignette biome props (avoiding dropship clearing and center objective zone)
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const r = 18 + rng() * (arenaRadius - 26);
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    if (Math.hypot(px - dropshipPos.x, pz - dropshipPos.z) < 16) continue;
    if (Math.hypot(px, pz + 6) < 22 && mission.questType !== 'safari_capture') continue;
    props.push({
      x: px,
      z: pz,
      scale: 0.75 + rng() * 0.9,
      rotY: rng() * Math.PI * 2,
      kind: mission.biome === 'crystal' || mission.biome === 'ice' ? 'crystal' : 'flora',
    });
  }

  if (mission.questType === 'labyrinth') {
    // Ancient Labyrinth centered at (0, -6) with guaranteed wide (>= 6.5m) passable corridors!
    const cx = 0;
    const cz = -6;
    relicPos = { x: cx, z: cz };

    const outerHalf = 22;
    const innerHalf = 11.5;
    const wallH = 5.4;
    const wallT = 1.8;

    // Outer ring with wide South entrance (facing spawn!), East & West passages
    walls.push(
      // South wall (split for wide 10m entrance)
      { id: 'lab_s_l', x: cx - 14.5, z: cz + outerHalf, width: 15, depth: wallT, height: wallH },
      { id: 'lab_s_r', x: cx + 14.5, z: cz + outerHalf, width: 15, depth: wallT, height: wallH },
      // North wall (split for hidden northern alcove passage)
      { id: 'lab_n_l', x: cx - 13, z: cz - outerHalf, width: 18, depth: wallT, height: wallH },
      { id: 'lab_n_r', x: cx + 13, z: cz - outerHalf, width: 18, depth: wallT, height: wallH },
      // West & East walls
      { id: 'lab_w_1', x: cx - outerHalf, z: cz - 11, width: wallT, depth: 20, height: wallH },
      { id: 'lab_w_2', x: cx - outerHalf, z: cz + 12, width: wallT, depth: 18, height: wallH },
      { id: 'lab_e_1', x: cx + outerHalf, z: cz - 11, width: wallT, depth: 20, height: wallH },
      { id: 'lab_e_2', x: cx + outerHalf, z: cz + 12, width: wallT, depth: 18, height: wallH },
      // Inner sanctuary walls with North & East openings (seeded rotation flip)
      { id: 'lab_in_s', x: cx, z: cz + innerHalf, width: 15, depth: wallT, height: wallH - 0.6 },
      { id: 'lab_in_w', x: cx - innerHalf, z: cz, width: wallT, depth: 15, height: wallH - 0.6 },
      { id: 'lab_in_n', x: cx - 5.2, z: cz - innerHalf, width: 11, depth: wallT, height: wallH - 0.6 },
      { id: 'lab_in_e', x: cx + innerHalf, z: cz + 4.8, width: wallT, depth: 11, height: wallH - 0.6 }
    );

    // Seed-varied internal baffle dividers leaving generous >= 6m corridors
    const flip = rng() > 0.5 ? 1 : -1;
    walls.push(
      { id: 'lab_baf_1', x: cx + flip * 16.5, z: cz + 4, width: 9, depth: wallT, height: wallH - 0.8 },
      { id: 'lab_baf_2', x: cx - flip * 16.5, z: cz - 5, width: 9, depth: wallT, height: wallH - 0.8 },
      { id: 'lab_baf_3', x: cx + flip * 3, z: cz - 16.5, width: wallT, depth: 8, height: wallH - 0.8 }
    );

    // 3 Energy Keys (2 hidden in alcoves — eye vision & flight make spotting them much easier!)
    keys.push(
      { id: 'key_1', x: cx - flip * 17.2, z: cz + 15.5, hidden: false, label: 'Энергоключ Альфа' },
      { id: 'key_2', x: cx + flip * 17.5, z: cz - 16.2, hidden: true, label: 'Скрытый ключ Бета' },
      { id: 'key_3', x: cx - flip * 16.8, z: cz - 16.4, hidden: true, label: 'Скрытый ключ Гамма' }
    );

    // Pulsing floor hazard traps in labyrinth corridors
    traps.push(
      { id: 'trap_1', x: cx, z: cz + 16.5, radius: 2.7, cycleSec: 3.4, phaseOffset: 0 },
      { id: 'trap_2', x: cx + 16.5, z: cz - 4, radius: 2.7, cycleSec: 3.8, phaseOffset: 1.2 },
      { id: 'trap_3', x: cx - 16.5, z: cz + 5, radius: 2.7, cycleSec: 3.6, phaseOffset: 2.1 },
      { id: 'trap_4', x: cx, z: cz - 16.5, radius: 2.8, cycleSec: 3.2, phaseOffset: 0.7 }
    );

    // Labyrinth Guardians
    const guardSpots = [
      { x: cx - 15, z: cz + 12, ranged: false },
      { x: cx + 15, z: cz + 10, ranged: true },
      { x: cx + 15, z: cz - 12, ranged: false },
      { x: cx - 15, z: cz - 12, ranged: true },
      { x: cx + 5, z: cz - 3, ranged: false },
    ];
    guardSpots.forEach((g, idx) => {
      enemies.push({
        id: `lab_guard_${idx}`,
        name: g.ranged ? 'Страж-Стрелок Руин' : 'Каменный Страж Лабиринта',
        x: g.x,
        z: g.z,
        isRanged: g.ranged,
        scale: g.ranged ? 1.05 : 1.22,
        hp: Math.round((g.ranged ? 110 : 155) * diffMult),
        damage: Math.round((g.ranged ? 14 : 18) * diffMult),
      });
    });
  } else if (mission.questType === 'super_boss') {
    superBossDef = createAdventureSuperBossDef(mission);
    // Ring of tactical cover monoliths around boss crater
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const r = 24;
      walls.push({
        id: `boss_pillar_${i}`,
        x: Math.cos(a) * r,
        z: -10 + Math.sin(a) * r,
        width: 3.2,
        depth: 3.2,
        height: 4.5,
      });
    }
  } else if (mission.questType === 'puzzle_ruins') {
    const cx = 0;
    const cz = -6;
    relicPos = { x: cx, z: cz };

    // 4 Ancient Energy Plates / Crystals (2 on ground, 2 on elevated ruins platforms for wings/jumps/squad!)
    const angleShift = (rng() - 0.5) * 0.35;
    const plateDefs = [
      { a: Math.PI * 0.25 + angleShift, r: 21, elev: 0, label: 'Кристалл Юго-Востока' },
      { a: Math.PI * 0.75 + angleShift, r: 21, elev: 0, label: 'Кристалл Юго-Запада' },
      { a: Math.PI * 1.25 + angleShift, r: 22, elev: 2.2, label: 'Высокий кристалл Северо-Запада' },
      { a: Math.PI * 1.75 + angleShift, r: 22, elev: 2.2, label: 'Высокий кристалл Северо-Востока' },
    ];
    plateDefs.forEach((pd, idx) => {
      puzzlePlates.push({
        id: `plate_${idx + 1}`,
        x: cx + Math.cos(pd.a) * pd.r,
        z: cz + Math.sin(pd.a) * pd.r,
        elevation: pd.elev,
        radius: 3.2,
        label: pd.label,
      });
    });

    // Ruin sentinel defenders
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      enemies.push({
        id: `ruin_guard_${i}`,
        name: i % 2 === 0 ? 'Хранитель Плит' : 'Энерго-Сталкер Руин',
        x: cx + Math.cos(a) * 14,
        z: cz + Math.sin(a) * 14,
        isRanged: i % 2 === 1,
        scale: 1.15,
        hp: Math.round(135 * diffMult),
        damage: Math.round(16 * diffMult),
      });
    }
  } else if (mission.questType === 'base_assault') {
    const bx = 0;
    const bz = -14;
    flagPos = { x: bx, z: bz - 2 };

    // Fortified Enemy Base perimeter with destructible South Gate + walls
    const bw = 18;
    const wallHp = Math.round(320 * diffMult);
    const gateHp = Math.round(280 * diffMult);
    walls.push(
      { id: 'base_gate', x: bx, z: bz + bw, width: 7.5, depth: 2.2, height: 5.2, destructible: true, isGate: true, maxHp: gateHp },
      { id: 'base_s_l', x: bx - 11.2, z: bz + bw, width: 14.5, depth: 2.2, height: 5.6, destructible: true, maxHp: wallHp },
      { id: 'base_s_r', x: bx + 11.2, z: bz + bw, width: 14.5, depth: 2.2, height: 5.6, destructible: true, maxHp: wallHp },
      { id: 'base_n', x: bx, z: bz - bw, width: 36, depth: 2.2, height: 5.8, destructible: true, maxHp: wallHp },
      { id: 'base_w', x: bx - bw, z: bz, width: 2.2, depth: 36, height: 5.8, destructible: true, maxHp: wallHp },
      { id: 'base_e', x: bx + bw, z: bz, width: 2.2, depth: 36, height: 5.8, destructible: true, maxHp: wallHp }
    );

    // 4 Corner Defense Turrets
    const turretCoords = [
      { x: bx - 16, z: bz + 16 },
      { x: bx + 16, z: bz + 16 },
      { x: bx - 16, z: bz - 15 },
      { x: bx + 16, z: bz - 15 },
    ];
    turretCoords.forEach((tc, idx) => {
      turrets.push({
        id: `turret_${idx + 1}`,
        x: tc.x,
        z: tc.z,
        hp: Math.round(170 * diffMult),
        fireRange: 30,
      });
    });

    // Enemy Garrison + Base Commander
    enemies.push({
      id: 'base_commander',
      name: `Командир гарнизона «${mission.planetName}»`,
      x: bx,
      z: bz + 2,
      isCommander: true,
      isRanged: false,
      scale: 1.85,
      hp: Math.round(520 * diffMult),
      damage: Math.round(28 * diffMult),
    });

    const garrSpots = [
      { x: bx - 8, z: bz + 10, ranged: false },
      { x: bx + 8, z: bz + 10, ranged: false },
      { x: bx - 9, z: bz - 4, ranged: true },
      { x: bx + 9, z: bz - 4, ranged: true },
      { x: bx, z: bz + 22, ranged: false },
    ];
    garrSpots.forEach((gs, idx) => {
      enemies.push({
        id: `base_troop_${idx}`,
        name: gs.ranged ? 'Плазма-Стрелок Базы' : 'Штурмовик Базы',
        x: gs.x,
        z: gs.z,
        isRanged: gs.ranged,
        scale: 1.15,
        hp: Math.round(145 * diffMult),
        damage: Math.round(17 * diffMult),
      });
    });
  } else if (mission.questType === 'safari_capture') {
    // 3 Rare Biome Creatures spread across open habitats
    const angles = [-2.2, -1.55, -0.85];
    for (let i = 0; i < 3; i++) {
      const a = angles[i] + (rng() - 0.5) * 0.25;
      const dist = 26 + rng() * 18;
      safariTargets.push({
        id: `safari_${i + 1}`,
        speciesName: biomeCfg.safariSpecies[i],
        x: Math.cos(a) * dist,
        z: -4 + Math.sin(a) * dist,
        maxHp: Math.round(190 * diffMult),
        speed: 6.4 + i * 0.65,
        accentColor: i === 0 ? biomeCfg.accentHex : i === 1 ? '#facc15' : '#38bdf8',
      });
    }

    // 3 Wild territorial predators guarding the sanctuary
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      enemies.push({
        id: `safari_pred_${i}`,
        name: 'Дикий Хищник Планеты',
        x: Math.cos(a) * 20,
        z: -6 + Math.sin(a) * 20,
        scale: 1.12,
        hp: Math.round(125 * diffMult),
        damage: Math.round(15 * diffMult),
      });
    }
  }

  return {
    arenaRadius,
    dropshipPos,
    playerSpawn,
    relicPos,
    flagPos,
    walls,
    keys,
    traps,
    puzzlePlates,
    turrets,
    enemies,
    safariTargets,
    superBossDef,
    props,
  };
}

export interface BuildAdventureResultParams {
  mission: SpaceToAdventureMission;
  status: AdventureResultStatus;
  kills: number;
  objectiveCompleted: boolean;
  relics: string[];
  capturedCreatures: string[];
  planetConquered: boolean;
  survivingSquad: Stage2SquadExportItem[];
  bonusDnaLoot?: number;
  bonusCreditsLoot?: number;
  bossDefeated?: boolean;
}

/**
 * Builds the exact `#result=` receipt payload sent back to Stage 3 ("Космос").
 */
export function buildAdventureResultPayload(
  params: BuildAdventureResultParams
): AdventureToSpaceResult {
  const diff = Math.max(1, Math.min(10, params.mission.difficulty));
  const diffMult = 1 + (diff - 1) * 0.3;
  const victoryBonus = params.status === 'victory' ? 1 : params.status === 'evacuated' ? 0.45 : 0.2;
  const bossBonusMult = params.bossDefeated ? 1 : 0;

  const isDefeat = params.status === 'defeat';

  const xpGained = Math.round(
    (180 * victoryBonus +
      params.kills * 26 +
      params.capturedCreatures.length * 55 +
      bossBonusMult * 220) *
      diffMult
  );
  const dnaLoot = isDefeat
    ? 0
    : Math.round(
        (120 * victoryBonus +
          params.kills * 18 +
          params.relics.length * 85 +
          bossBonusMult * 160) *
          diffMult
      ) + Math.max(0, Math.round(params.bonusDnaLoot ?? 0));
  const creditsLoot = isDefeat
    ? 0
    : Math.round(
        (340 * victoryBonus +
          params.kills * 42 +
          params.relics.length * 190 +
          params.capturedCreatures.length * 115 +
          (params.planetConquered ? 420 : 0) +
          bossBonusMult * 460) *
          diffMult
      ) + Math.max(0, Math.round(params.bonusCreditsLoot ?? 0));

  // Survivors gain +1 level and +14 maxHp on victorious missions!
  const squadSurvivors: Stage2SquadExportItem[] = params.survivingSquad.map((m) => {
    const levelGain = params.status === 'victory' ? 1 : 0;
    return {
      id: m.id,
      name: m.name,
      role: m.role,
      level: m.level + levelGain,
      maxHp: m.maxHp + (levelGain > 0 ? 14 : 0),
      isCommander: m.isCommander,
      ...(m.customColor ? { customColor: m.customColor } : {}),
      upgradeTier: m.upgradeTier,
    };
  });

  return {
    missionInstanceId: params.mission.missionInstanceId,
    planetId: params.mission.planetId,
    status: params.status,
    xpGained,
    dnaLoot,
    creditsLoot,
    relics: isDefeat ? [] : [...params.relics],
    capturedCreatures: isDefeat ? [] : [...params.capturedCreatures],
    planetConquered: isDefeat ? false : Boolean(params.planetConquered),
    squadSurvivors,
  };
}

let devMissionCycleCounter = 0;

const DEV_PLANET_PRESETS: Array<{
  planetTemplateId: string;
  planetName: string;
  biome: AdventureBiome;
  questType: AdventureQuestType;
  gravity: number;
  skyColor: string;
}> = [
  {
    planetTemplateId: 'p06_sky_islands_wings',
    planetName: 'Аэрис VIII',
    biome: 'lush',
    questType: 'labyrinth',
    gravity: 0.62,
    skyColor: '#4cc3e0',
  },
  {
    planetTemplateId: 'p01_lava_labyrinth',
    planetName: 'Пирокс IX',
    biome: 'volcanic',
    questType: 'labyrinth',
    gravity: 1.18,
    skyColor: '#4c1d18',
  },
  {
    planetTemplateId: 'p02_ice_boss_arena',
    planetName: 'Глациус VII',
    biome: 'ice',
    questType: 'super_boss',
    gravity: 0.86,
    skyColor: '#7cb9db',
  },
  {
    planetTemplateId: 'p03_crystal_ruins_puzzle',
    planetName: 'Этерия V',
    biome: 'crystal',
    questType: 'puzzle_ruins',
    gravity: 0.72,
    skyColor: '#3b2d6b',
  },
  {
    planetTemplateId: 'p04_toxic_fortress',
    planetName: 'Миазма VI',
    biome: 'toxic',
    questType: 'base_assault',
    gravity: 1.04,
    skyColor: '#486636',
  },
  {
    planetTemplateId: 'p05_desert_safari',
    planetName: 'Солярис II',
    biome: 'desert',
    questType: 'safari_capture',
    gravity: 1.12,
    skyColor: '#d99a5b',
  },
];

export type AdventureDevTestTarget =
  | 'boss'
  | 'boss5'
  | 'fortress'
  | 'labyrinth'
  | 'ruins'
  | 'safari'
  | 'sky';

/**
 * Creates a cycling test mission across all 6 handcrafted planets for Dev Panel "Тест высадки (случайный квест)".
 */
export function createRandomTestMission(
  save: CreatureSaveData,
  opts?: {
    questType?: AdventureQuestType;
    biome?: AdventureBiome;
    planetTemplateId?: string;
    seed?: number;
    difficulty?: number;
    returnUrl?: string;
  }
): SpaceToAdventureMission {
  const idx = devMissionCycleCounter++;
  const matchedPreset = opts?.planetTemplateId
    ? DEV_PLANET_PRESETS.find((p) => p.planetTemplateId === opts.planetTemplateId)
    : opts?.questType
      ? DEV_PLANET_PRESETS.find((p) => p.questType === opts.questType)
      : undefined;
  const preset = matchedPreset ?? DEV_PLANET_PRESETS[idx % DEV_PLANET_PRESETS.length];
  const questType = opts?.questType ?? preset.questType;
  const biome = opts?.biome ?? preset.biome;
  const planetTemplateId = opts?.planetTemplateId ?? preset.planetTemplateId;
  const seed = opts?.seed ?? (10000 + Math.floor(Math.random() * 89999));

  const recruitedSquad: Stage2SquadExportItem[] = save.squad.members
    .filter((m) => m.recruited)
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      level: m.level,
      maxHp: m.maxHp,
      isCommander: Boolean(m.isCommander),
      ...(m.customColor ? { customColor: m.customColor } : {}),
      upgradeTier: m.upgradeTier ?? 0,
    }));

  const finalSquad: Stage2SquadExportItem[] =
    recruitedSquad.length > 0
      ? recruitedSquad
      : [
          {
            id: 'dev_cmd_1',
            name: 'Полководец Авангарда',
            role: 'infantry',
            level: Math.max(3, save.progression.level),
            maxHp: 260,
            isCommander: true,
            customColor: '#f59e0b',
            upgradeTier: 2,
          },
          {
            id: 'dev_arc_1',
            name: 'Звёздный Стрелок',
            role: 'archer',
            level: Math.max(2, save.progression.level),
            maxHp: 140,
            isCommander: false,
            upgradeTier: 1,
          },
        ];

  const resolvedDiff =
    typeof opts?.difficulty === 'number' && Number.isFinite(opts.difficulty)
      ? Math.max(1, Math.min(10, Math.round(opts.difficulty)))
      : Math.max(1, Math.min(5, Math.ceil((save.progression.level || 1) / 3) + 1));

  return {
    mode: 'adventure',
    missionInstanceId: `dev_mis_${Date.now()}_${idx}`,
    returnUrl: opts?.returnUrl ?? STAGE3_URL,
    planetId: `planet_${biome}_${seed % 999}`,
    planetName: preset.planetName,
    planetTemplateId,
    seed,
    biome,
    gravity: preset.gravity,
    skyColor: preset.skyColor,
    questType,
    difficulty: resolvedDiff,
    hero: {
      species: save.species,
      diet: save.diet,
      appearance: normalizeAppearance(save.appearance, save.palette),
      heroLevel: save.progression.level,
      stats: { ...save.stats },
      heroPartsSnapshot: save.parts.map((p) => ({ ...p })),
    },
    squad: finalSquad,
    room: save.stage1Session?.room ?? null,
    isHost: Boolean(save.stage1Session?.isHost),
    playerName: save.stage1Session?.playerName ?? save.species,
    isLocalDevTest: true,
  };
}

let devBossArchetypeCycle = 0;

/**
 * Quick-launch targeted test mission for Dev Panel buttons across all planet archetypes & boss difficulties.
 */
export function createTargetedTestMission(
  save: CreatureSaveData,
  target: AdventureDevTestTarget
): SpaceToAdventureMission {
  if (target === 'boss' || target === 'boss5') {
    const cycleIdx = devBossArchetypeCycle++;
    const seed = 1002 + (cycleIdx % 4);
    return createRandomTestMission(save, {
      planetTemplateId: 'p02_ice_boss_arena',
      questType: 'super_boss',
      biome: 'ice',
      seed,
      difficulty: target === 'boss' ? 1 : 5,
    });
  }
  if (target === 'fortress') {
    return createRandomTestMission(save, {
      planetTemplateId: 'p04_toxic_fortress',
      questType: 'base_assault',
      biome: 'toxic',
      seed: 40400 + Math.floor(Math.random() * 500),
      difficulty: 3,
    });
  }
  if (target === 'labyrinth') {
    return createRandomTestMission(save, {
      planetTemplateId: 'p01_lava_labyrinth',
      questType: 'labyrinth',
      biome: 'volcanic',
      seed: 20400 + Math.floor(Math.random() * 500),
      difficulty: 3,
    });
  }
  if (target === 'ruins') {
    return createRandomTestMission(save, {
      planetTemplateId: 'p03_crystal_ruins_puzzle',
      questType: 'puzzle_ruins',
      biome: 'crystal',
      seed: 30300 + Math.floor(Math.random() * 500),
      difficulty: 3,
    });
  }
  if (target === 'sky') {
    return createRandomTestMission(save, {
      planetTemplateId: 'p06_sky_islands_wings',
      questType: 'labyrinth',
      biome: 'lush',
      seed: 60600 + Math.floor(Math.random() * 500),
      difficulty: 3,
    });
  }
  return createRandomTestMission(save, {
    planetTemplateId: 'p05_desert_safari',
    questType: 'safari_capture',
    biome: 'desert',
    seed: 50500 + Math.floor(Math.random() * 500),
    difficulty: 3,
  });
}
