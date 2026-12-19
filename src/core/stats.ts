import { EraIndex, LegacyEraId } from './erasCatalog';
import {
  BodyPosture,
  DietType,
  EquippedPart,
  PARTS_BY_ID,
  WEAPONS_BY_ID,
  WingFlightType,
} from './partsCatalog';

export type EraId = LegacyEraId;

export interface CoreStats {
  physique: number; // Телосложение (масса, ближний урон)
  agility: number; // Ловкость (скорость бега, плавания, полёта)
  stamina: number; // Выносливость (запас на бег, прыжки, плавание, полёт, атаки)
  health: number; // Здоровье (макс. HP и регенерация)
  intellect: number; // Интеллект (зрение, дипломатия, технологии эпох)
  leadership: number; // Лидерство (макс. размер отряда)
}

export interface PlayerProgression {
  level: number;
  xp: number;
  nextXp: number;
  unspentStatPoints: number;
  bonusStats: CoreStats;
}

export type FlightCapability = 'none' | 'glide_only' | 'flight' | 'heavy_flight' | 'hover';

export interface DerivedStats {
  maxHp: number;
  hpRegenPerSec: number;
  maxStamina: number;
  staminaRegenPerSec: number;
  walkSpeed: number;
  sprintSpeed: number;
  sprintStaminaMult: number;
  swimSpeed: number;
  attackSpeedMult: number;
  jumpForce: number;
  mass: number;
  armor: number;
  armorPierce: number;
  bleedChance: number;
  knockbackMult: number;
  blockReduction: number;
  slopeStability: number;
  biteRangeBonus: number;
  harvestBonus: number;
  techBonus: number;
  meleeBaseDamage: number;
  rangedBaseDamage: number;
  visionRange: number;
  maxSquadSize: number;
  hasGlide: boolean;
  wingType: WingFlightType;
  wingLift: number;
  flightLiftRatio: number; // wingLift / mass — determines true flight vs glide!
  flightCapability: FlightCapability;
  flightStaminaPerSec: number;
  canDoubleJump: boolean;
  canHover: boolean;
  hasUnderwaterBreathing: boolean;
  hasSpeechMouth: boolean;
  posture: BodyPosture;
  diet: DietType;
}

export interface CombatSkillState {
  level: number;
  xp: number;
  nextXp: number;
  equippedWeaponId: string;
}

export interface CombatSkills {
  melee: CombatSkillState;
  ranged: CombatSkillState;
}

export interface NeedsState {
  hp: number;
  stamina: number;
  hunger: number; // 0..100 (100 = сыт)
  thirst: number; // 0..100 (100 = нет жажды)
  waterReserve: number; // 0..100 (запас воды с собой)
  fatigue: number; // 0..100 (0 = бодрый, 100 = сильная усталость)
  foodHealBuffer?: number; // Плавное восстановление HP от съеденной еды (вытекает постепенно)
  eatCooldown?: number; // Небольшая пауза между приёмами пищи (сек), защита от спама
}

export interface ComputedCreatureMetrics {
  core: CoreStats;
  derived: DerivedStats;
}

export const ERA_LABELS: Record<EraId, string> = {
  cell: 'Эпоха Клетки',
  shore: 'Эпоха Зверя',
  tribe: 'Эпоха Племени',
  civilization: 'Эпоха Цивилизации',
  space: 'Эпоха Столицы',
};

export function createZeroBonusStats(): CoreStats {
  return {
    physique: 0,
    agility: 0,
    stamina: 0,
    health: 0,
    intellect: 0,
    leadership: 0,
  };
}

export function createDefaultProgression(): PlayerProgression {
  return {
    level: 1,
    xp: 0,
    nextXp: 60,
    unspentStatPoints: 0,
    bonusStats: createZeroBonusStats(),
  };
}

export function awardPlayerXp(
  prog: PlayerProgression,
  gainedXp: number
): { updated: PlayerProgression; leveledUp: boolean } {
  let level = prog.level;
  let xp = prog.xp + Math.max(0, Math.round(gainedXp));
  let nextXp = prog.nextXp;
  let unspentStatPoints = prog.unspentStatPoints;
  let leveledUp = false;

  while (xp >= nextXp) {
    xp -= nextXp;
    level += 1;
    unspentStatPoints += 2;
    nextXp = Math.round(nextXp * 1.45);
    leveledUp = true;
  }

  return {
    updated: {
      ...prog,
      level,
      xp,
      nextXp,
      unspentStatPoints,
    },
    leveledUp,
  };
}

export function spendStatPoint(
  prog: PlayerProgression,
  statKey: keyof CoreStats
): PlayerProgression {
  if (prog.unspentStatPoints <= 0) return prog;
  return {
    ...prog,
    unspentStatPoints: prog.unspentStatPoints - 1,
    bonusStats: {
      ...prog.bonusStats,
      [statKey]: (prog.bonusStats[statKey] || 0) + 1,
    },
  };
}

function clampMorph(v: number | undefined, fallback = 1.0, min = 0.65, max = 1.65): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function computeCreatureStats(
  parts: EquippedPart[],
  fallbackDiet: DietType = 'omnivore',
  bonusStats?: Partial<CoreStats>,
  posture: BodyPosture = 'aquatic'
): ComputedCreatureMetrics {
  const core: CoreStats = {
    physique: 6 + (bonusStats?.physique ?? 0),
    agility: 6 + (bonusStats?.agility ?? 0),
    stamina: 6 + (bonusStats?.stamina ?? 0),
    health: 6 + (bonusStats?.health ?? 0),
    intellect: 5 + (bonusStats?.intellect ?? 0),
    leadership: 4 + (bonusStats?.leadership ?? 0),
  };

  let swimBonus = 0;
  let visionRange = 22;
  let meleePartBonus = 3;
  let rangedPartBonus = 2;
  let diet: DietType = fallbackDiet;
  let hasUnderwaterBreathing = false;
  let hasSpeechMouth = false;
  let armor = 0;
  let armorPierce = 0;
  let bleedChance = 0;
  let knockbackBonus = 0;
  let blockBonus = 0;
  let sprintEfficiency = 0;
  let jumpBonus = 0;
  let slopeStability = 0;
  let biteRangeBonus = 0;
  let harvestBonus = 0;
  let techBonus = 0;
  let wingType: WingFlightType = 'none';
  let wingLift = 0;

  // Spore-style morph contributions tracked across independent body parts
  let extraMassFromMorph = 0;
  let legLengthMult = 1.0;
  let armLengthBonus = 0;

  for (const equipped of parts) {
    const def = PARTS_BY_ID[equipped.partId];
    if (!def) continue;

    const scale = Math.max(def.minScale, Math.min(def.maxScale, equipped.scale));
    const len = clampMorph(equipped.length, 1.0);
    const wid = clampMorph(equipped.width, 1.0);
    const girthFactor = 0.6 + wid * 0.4;
    const lengthFactor = 0.6 + len * 0.4;
    const sizeFactor = (0.72 + scale * 0.28) * (0.75 + (len + wid) * 0.125);
    const mod = def.modifiers;

    // Slot-specific anatomical coupling (Spore-style)
    if (def.slot === 'body') {
      extraMassFromMorph += (scale - 1.0) * 0.85 + (wid - 1.0) * 0.68 + (len - 1.0) * 0.28;
      core.health += Math.round((wid - 1.0) * 6 + (scale - 1.0) * 5);
      core.physique += Math.round((wid - 1.0) * 5 + (scale - 1.0) * 4);
      core.stamina += Math.round((len - 1.0) * 3);
      core.agility -= Math.round((wid - 1.0) * 4 + (scale - 1.0) * 3);
      armor += Math.max(0, Math.round((wid - 1.0) * 5));
      swimBonus += (len - 1.0) * 2.5 - (wid - 1.0) * 1.5;
    } else if (def.slot === 'legs') {
      legLengthMult = 0.82 + len * 0.22 + (scale - 1.0) * 0.14;
      extraMassFromMorph += (wid - 1.0) * 0.35 + (scale - 1.0) * 0.25;
      core.agility += Math.round((len - 1.0) * 4 - (wid - 1.0) * 2);
      core.physique += Math.round((wid - 1.0) * 4);
      jumpBonus += (len - 1.0) * 1.4;
    } else if (def.slot === 'arms') {
      extraMassFromMorph += (wid - 1.0) * 0.28 + (scale - 1.0) * 0.2;
      armLengthBonus += (len - 1.0) * 0.45;
      meleePartBonus += Math.round((wid - 1.0) * 4.5 + (scale - 1.0) * 3);
      rangedPartBonus += Math.round((len - 1.0) * 3.5);
    } else if (def.slot === 'tail') {
      extraMassFromMorph += (wid - 1.0) * 0.18 + (len - 1.0) * 0.12;
      swimBonus += (len - 1.0) * 3.2 + (wid - 1.0) * 1.8;
      slopeStability += Math.max(0, (len - 1.0) * 0.35);
    } else if (def.slot === 'special') {
      extraMassFromMorph += (scale - 1.0) * 0.35 + (wid - 1.0) * 0.25;
    } else if (def.slot === 'wings') {
      extraMassFromMorph += (scale - 1.0) * 0.12;
    }

    if (mod.physique) core.physique += Math.round(mod.physique * sizeFactor * girthFactor);
    if (mod.health) core.health += Math.round(mod.health * sizeFactor * girthFactor);
    if (mod.stamina) core.stamina += Math.round(mod.stamina * (0.9 + (1.1 - scale) * 0.15) * lengthFactor);
    if (mod.agility) core.agility += Math.round(mod.agility * (1.12 - (scale - 1) * 0.28) * (1.1 - (wid - 1) * 0.22));
    if (mod.intellect) core.intellect += mod.intellect;
    if (mod.leadership) core.leadership += mod.leadership;
    if (mod.swimBonus) swimBonus += mod.swimBonus * sizeFactor;
    if (mod.visionRange) {
      if (def.slot === 'eyes') {
        visionRange = Math.round(mod.visionRange * (0.88 + scale * 0.14 + (wid - 1) * 0.08));
      } else {
        visionRange += mod.visionRange;
      }
    }
    if (mod.meleeBase) meleePartBonus += Math.round(mod.meleeBase * sizeFactor);
    if (mod.rangedBase) rangedPartBonus += Math.round(mod.rangedBase * (0.85 + scale * 0.15));
    if (mod.armor) armor += Math.round(mod.armor * sizeFactor * girthFactor);
    if (mod.armorPierce) armorPierce += mod.armorPierce;
    if (mod.bleedChance) bleedChance += mod.bleedChance;
    if (mod.knockbackBonus) knockbackBonus += mod.knockbackBonus;
    if (mod.blockBonus) blockBonus += mod.blockBonus;
    if (mod.sprintEfficiency) sprintEfficiency += mod.sprintEfficiency;
    if (mod.jumpBonus) jumpBonus += mod.jumpBonus * sizeFactor;
    if (mod.slopeStability) slopeStability += mod.slopeStability;
    if (mod.biteRangeBonus) biteRangeBonus += mod.biteRangeBonus * sizeFactor;
    if (mod.harvestBonus) harvestBonus += mod.harvestBonus;
    if (mod.techBonus) techBonus += mod.techBonus;

    if (def.diet) diet = def.diet;
    if (def.visualStyle === 'special_gills') hasUnderwaterBreathing = true;
    if (def.visualStyle === 'mouth_sapient') hasSpeechMouth = true;
    if (def.wingType && def.wingType !== 'none') {
      wingType = def.wingType;
      // Wing span (scale + length + width) strongly controls lift power!
      wingLift =
        (def.wingLift ?? 1.0) *
        (0.45 + scale * 0.55) *
        (0.55 + len * 0.45) *
        (0.7 + wid * 0.3);
    }
  }

  // Posture-based evolutionary traits (Fish-Amphibian -> Quadruped -> Upright Humanoid)
  let postureWalkMult = 1.0;
  let postureSwimMult = 1.0;
  let postureMeleeMult = 1.0;
  let postureRangedMult = 1.0;
  if (posture === 'aquatic') {
    postureWalkMult = 0.94;
    postureSwimMult = 1.18;
  } else if (posture === 'quadruped') {
    postureWalkMult = 1.05;
    slopeStability += 0.15;
  } else if (posture === 'raptor') {
    postureWalkMult = 1.08;
    postureSwimMult = 0.96;
    postureMeleeMult = 1.06;
    jumpBonus += 0.45;
  } else if (posture === 'arched') {
    postureWalkMult = 1.02;
    postureSwimMult = 1.02;
    visionRange += 4;
    biteRangeBonus += 0.25;
  } else if (posture === 'upright') {
    postureWalkMult = 1.02;
    postureSwimMult = 0.88;
    postureMeleeMult = 1.08;
    postureRangedMult = 1.12;
    core.leadership += 1;
    biteRangeBonus += 0.3;
  }

  core.physique = Math.max(3, core.physique);
  core.agility = Math.max(3, core.agility);
  core.stamina = Math.max(3, core.stamina);
  core.health = Math.max(4, core.health);
  core.intellect = Math.max(3, core.intellect);
  core.leadership = Math.max(2, core.leadership);

  const mass = Math.max(
    0.55,
    1.0 + core.physique * 0.068 + armor * 0.018 + extraMassFromMorph
  );

  // Heavy creatures move noticeably slower; light nimble builds move quicker
  const massSpeedFactor = Math.max(0.68, Math.min(1.16, 1.1 - (mass - 1.35) * 0.11));

  // Calm, deliberate early-game movement pacing; scales up smoothly as player invests in Agility & runner legs!
  const maxHp = 85 + core.health * 9 + core.physique * 2;
  const hpRegenPerSec = 0.5 + core.health * 0.065;
  const maxStamina = 72 + core.stamina * 7;
  const staminaRegenPerSec = 10.5 + core.stamina * 0.82;
  const agiOverBase = Math.max(0, core.agility - 8);
  const walkSpeed =
    Math.round((2.65 + agiOverBase * 0.165) * legLengthMult * massSpeedFactor * postureWalkMult * 100) / 100;
  const sprintSpeed = Math.round(walkSpeed * 1.42 * 100) / 100;
  const sprintStaminaMult = Math.max(0.45, 1 - Math.min(0.5, sprintEfficiency));
  const swimSpeed =
    Math.round((2.55 + agiOverBase * 0.135 + swimBonus * 0.125) * postureSwimMult * 100) / 100;
  // Attack & fire rate starts slower (~0.72x in Era 0-1) and speeds up with Agility upgrades!
  const attackSpeedMult = Math.round(Math.max(0.68, Math.min(1.45, 0.72 + agiOverBase * 0.028)) * 100) / 100;
  const jumpForce = Math.max(5.8, (7.0 + core.agility * 0.09 + jumpBonus) * Math.max(0.78, 1.08 - (mass - 1.4) * 0.08));

  // Reduced base damage (~48% lower overall) for tactical pack combat
  const meleeBaseDamage = Math.max(
    3,
    Math.round((meleePartBonus * 0.56 + core.physique * 0.52) * postureMeleeMult)
  );
  const rangedBaseDamage = Math.max(
    3,
    Math.round((rangedPartBonus * 0.56 + core.agility * 0.36 + core.intellect * 0.24) * postureRangedMult)
  );
  const maxSquadSize = Math.max(1, Math.min(8, Math.floor(core.leadership / 2.4)));

  // Wing lift vs body weight physics!
  const flightLiftRatio = wingType === 'none' ? 0 : Math.round((wingLift / Math.max(0.7, mass)) * 100) / 100;
  const hasGlide = wingType !== 'none';
  let flightCapability: FlightCapability = 'none';
  if (wingType !== 'none') {
    if (wingType === 'dragonfly' && flightLiftRatio >= 0.78) {
      flightCapability = 'hover';
    } else if (wingType === 'dragon' && flightLiftRatio >= 0.75) {
      flightCapability = 'heavy_flight';
    } else if (flightLiftRatio >= 0.74 && wingType !== 'membrane') {
      flightCapability = 'flight';
    } else {
      flightCapability = 'glide_only';
    }
  }

  const canDoubleJump =
    wingType !== 'none' &&
    flightLiftRatio >= 0.52 &&
    (wingType === 'feathered' || wingType === 'eagle' || wingType === 'dragon' || wingType === 'dragonfly');
  const canHover = flightCapability === 'hover';
  // Stamina drain responds directly to weight vs wing lift ratio
  const flightStaminaPerSec =
    wingType === 'none'
      ? 0
      : Math.max(5.0, Math.min(34, (mass * 14.2) / Math.max(0.45, wingLift + core.agility * 0.04)));

  return {
    core,
    derived: {
      maxHp,
      hpRegenPerSec,
      maxStamina,
      staminaRegenPerSec,
      walkSpeed,
      sprintSpeed,
      sprintStaminaMult,
      swimSpeed,
      attackSpeedMult,
      jumpForce,
      mass: Math.round(mass * 100) / 100,
      armor,
      armorPierce: Math.min(0.75, armorPierce),
      bleedChance: Math.min(0.8, bleedChance),
      knockbackMult: 1 + knockbackBonus,
      blockReduction: Math.min(0.5, blockBonus + armor * 0.012),
      slopeStability: Math.min(1, slopeStability),
      biteRangeBonus: biteRangeBonus + Math.max(0, armLengthBonus),
      harvestBonus,
      techBonus,
      meleeBaseDamage,
      rangedBaseDamage,
      visionRange,
      maxSquadSize,
      hasGlide,
      wingType,
      wingLift: Math.round(wingLift * 100) / 100,
      flightLiftRatio,
      flightCapability,
      flightStaminaPerSec,
      canDoubleJump,
      canHover,
      hasUnderwaterBreathing,
      hasSpeechMouth,
      posture,
      diet,
    },
  };
}

export function getEffectiveMaxStamina(baseMaxStamina: number, fatigue: number): number {
  const clampedFatigue = Math.max(0, Math.min(100, fatigue));
  const penalty = clampedFatigue <= 30 ? 0 : ((clampedFatigue - 30) / 70) * 0.55;
  return Math.max(25, Math.round(baseMaxStamina * (1 - penalty)));
}

export function computeCombatDamage(
  kind: 'melee' | 'ranged',
  derived: DerivedStats,
  skills: CombatSkills
): number {
  const skill = skills[kind];
  const weapon = WEAPONS_BY_ID[skill.equippedWeaponId];
  const weaponDmg = weapon ? weapon.damage : kind === 'melee' ? 6 : 7;
  const base = kind === 'melee' ? derived.meleeBaseDamage : derived.rangedBaseDamage;
  const skillMult = 1 + (skill.level - 1) * 0.08;
  return Math.max(2, Math.round((base * 0.52 + weaponDmg) * skillMult));
}

export function awardSkillXp(
  skill: CombatSkillState,
  gainedXp: number
): { updated: CombatSkillState; leveledUp: boolean } {
  let level = skill.level;
  let xp = skill.xp + Math.max(0, gainedXp);
  let nextXp = skill.nextXp;
  let leveledUp = false;

  while (xp >= nextXp) {
    xp -= nextXp;
    level += 1;
    nextXp = Math.round(nextXp * 1.45);
    leveledUp = true;
  }

  return {
    updated: {
      ...skill,
      level,
      xp,
      nextXp,
    },
    leveledUp,
  };
}

export function applyFoodEffect(
  needs: NeedsState,
  foodType: 'fruit' | 'fish' | 'meat',
  diet: DietType,
  maxHp: number,
  harvestBonus = 0
): { needs: NeedsState; nutrition: number; healQueued: number; message: string } {
  let nutrition = 24;
  let hpHot = 12;
  let message = 'Вкусно!';
  const bonusMult = 1 + Math.min(0.45, harvestBonus);

  if (foodType === 'fruit') {
    if (diet === 'herbivore') {
      nutrition = Math.round(36 * bonusMult);
      hpHot = 20;
      message = `Сочный плод (+${nutrition} сытости, плавно +${hpHot} HP)`;
    } else if (diet === 'omnivore') {
      nutrition = Math.round(26 * bonusMult);
      hpHot = 15;
      message = `Сладкий фрукт (+${nutrition} сытости, плавно +${hpHot} HP)`;
    } else {
      nutrition = 12;
      hpHot = 6;
      message = `Хищнику мало фруктов (+12 сытости, плавно +${hpHot} HP)`;
    }
  } else {
    if (diet === 'carnivore') {
      nutrition = 38;
      hpHot = 22;
      message =
        foodType === 'fish'
          ? `Свежая рыба (+38 сытости, плавно +${hpHot} HP)`
          : `Добыча (+38 сытости, плавно +${hpHot} HP)`;
    } else if (diet === 'omnivore') {
      nutrition = Math.round(28 * (foodType === 'fish' ? bonusMult : 1));
      hpHot = 16;
      message =
        foodType === 'fish'
          ? `Рыба (+${nutrition} сытости, плавно +${hpHot} HP)`
          : `Сытное мясо (+28 сытости, плавно +${hpHot} HP)`;
    } else {
      nutrition = 11;
      hpHot = 5;
      message = `Травоядному тяжело есть мясо (+11 сытости, плавно +${hpHot} HP)`;
    }
  }

  // Cap the queued over-time heal pool so rapid eating cannot instantly burst HP to full
  const MAX_FOOD_HEAL_POOL = 28;
  const currentPool = Math.max(0, needs.foodHealBuffer ?? 0);
  const nextPool = Math.min(MAX_FOOD_HEAL_POOL, currentPool + hpHot);
  const healQueued = Math.max(0, Math.round((nextPool - currentPool) * 10) / 10);

  return {
    needs: {
      ...needs,
      hunger: Math.min(100, needs.hunger + nutrition),
      // Only a tiny immediate soothe (+1..2 HP max if hurt); main recovery flows gradually in tickNeeds!
      hp: Math.min(maxHp, needs.hp),
      foodHealBuffer: nextPool,
      eatCooldown: 1.4,
    },
    nutrition,
    healQueued,
    message,
  };
}

export function applyWaterEffect(
  needs: NeedsState,
  mode: 'shore_drink' | 'drink_reserve'
): { needs: NeedsState; drank: boolean; message: string } {
  if (mode === 'shore_drink') {
    return {
      needs: {
        ...needs,
        thirst: Math.min(100, needs.thirst + 45),
        waterReserve: Math.min(100, needs.waterReserve + 55),
      },
      drank: true,
      message: 'Вы напились и пополнили запас воды',
    };
  }

  if (needs.waterReserve < 15) {
    return {
      needs,
      drank: false,
      message: 'Запас воды пуст — подойдите к берегу',
    };
  }

  const used = Math.min(25, needs.waterReserve);
  return {
    needs: {
      ...needs,
      thirst: Math.min(100, needs.thirst + used * 1.4),
      waterReserve: Math.max(0, needs.waterReserve - used),
    },
    drank: true,
    message: 'Глоток из запаса воды',
  };
}

export function applySleepRecovery(
  needs: NeedsState,
  maxHp: number,
  maxStamina: number
): NeedsState {
  return {
    ...needs,
    hp: maxHp,
    stamina: maxStamina,
    fatigue: 0,
    hunger: Math.max(15, needs.hunger - 16),
    thirst: Math.max(15, needs.thirst - 14),
  };
}

export function tickNeeds(
  needs: NeedsState,
  dt: number,
  derived: DerivedStats,
  opts: { isSprinting: boolean; isSwimming: boolean; isUnderwater: boolean; isFlying?: boolean }
): NeedsState {
  const activityMult = opts.isFlying ? 1.75 : opts.isSprinting ? 1.65 : opts.isSwimming ? 1.3 : 1.0;

  // Higher hunger demand so foraging, hunting, and eating to heal are core survival pillars
  const hunger = Math.max(0, needs.hunger - dt * 0.68 * activityMult);
  const thirst = Math.max(0, needs.thirst - dt * 0.38 * activityMult);
  const fatigue = Math.min(100, needs.fatigue + dt * 0.26 * activityMult);

  const effMaxStamina = getEffectiveMaxStamina(derived.maxStamina, fatigue);
  let stamina = needs.stamina;

  if (opts.isFlying) {
    stamina = Math.max(0, stamina - dt * derived.flightStaminaPerSec);
  } else if (opts.isSprinting) {
    stamina = Math.max(0, stamina - dt * 13 * derived.sprintStaminaMult);
  } else if (opts.isUnderwater && !derived.hasUnderwaterBreathing) {
    stamina = Math.max(0, stamina - dt * 4.8);
  } else {
    const waterBoost = opts.isSwimming && derived.hasUnderwaterBreathing ? 1.45 : 1.0;
    stamina = Math.min(effMaxStamina, stamina + dt * derived.staminaRegenPerSec * waterBoost);
  }
  stamina = Math.min(effMaxStamina, stamina);

  let hp = needs.hp;
  let foodHealBuffer = Math.max(0, needs.foodHealBuffer ?? 0);
  const eatCooldown = Math.max(0, (needs.eatCooldown ?? 0) - dt);

  if (hunger <= 1 || thirst <= 1) {
    hp = Math.max(0, hp - dt * 1.8);
    // Starvation/dehydration prevents food regen
    foodHealBuffer = Math.max(0, foodHealBuffer - dt * 2.5);
  } else {
    if (hunger > 45 && thirst > 40 && fatigue < 80) {
      hp = Math.min(derived.maxHp, hp + dt * derived.hpRegenPerSec);
    }
    // Gradual over-time healing from eaten food (~3.2 HP/sec)
    if (foodHealBuffer > 0) {
      const rate = 3.2;
      const tickAmt = Math.min(foodHealBuffer, dt * rate);
      if (hp < derived.maxHp) {
        hp = Math.min(derived.maxHp, hp + tickAmt);
      }
      foodHealBuffer = Math.max(0, foodHealBuffer - tickAmt);
    }
  }

  return {
    ...needs,
    hp,
    stamina,
    hunger,
    thirst,
    fatigue,
    foodHealBuffer,
    eatCooldown,
  };
}

export function computeEraFromIntellect(intellect: number, dnaPoints: number): {
  era: EraId;
  eraIndex: EraIndex;
  nextEraLabel: string;
  progressPct: number;
} {
  if (intellect >= 22 && dnaPoints >= 300) {
    return { era: 'space', eraIndex: 5, nextEraLabel: 'Космос (Этап III)', progressPct: 100 };
  }
  if (intellect >= 14 || dnaPoints >= 180) {
    const p = Math.min(100, Math.round(((intellect - 14) / 8) * 55 + (dnaPoints / 300) * 45));
    return { era: 'civilization', eraIndex: 3, nextEraLabel: 'Эпоха Столицы', progressPct: Math.max(15, p) };
  }
  if (intellect >= 7 || dnaPoints >= 80) {
    const p = Math.min(100, Math.round(((intellect - 7) / 7) * 55 + (dnaPoints / 180) * 45));
    return { era: 'tribe', eraIndex: 1, nextEraLabel: 'Эпоха Городка', progressPct: Math.max(12, p) };
  }
  const p = Math.min(100, Math.round(((intellect - 5) / 2) * 55 + (dnaPoints / 80) * 45));
  return { era: 'shore', eraIndex: 0, nextEraLabel: 'Эпоха Племени', progressPct: Math.max(8, p) };
}
