/**
 * Pure state machine and definitions for Colossal Slow World Bosses:
 * - Passive until attacked OR player approaches very close (< aggroRadius)
 * - Slow, towering, weighty fighters with large HP pools
 * - Dodgeable telegraphed skills:
 *    1) Boulder / Shockwave Throw (1.65s glowing ground impact ring)
 *    2) Directional Ram Charge (1.75s glowing ground charge lane + 2.0s stagger punish window)
 */

export type BossId =
  | 'kraken_crab'
  | 'forest_golem'
  | 'volcanic_colossus'
  | 'abyssal_leviathan'
  | 'reef_megalodon';

export type BossAiState =
  | 'passive_roam'
  | 'chase'
  | 'melee_windup'
  | 'telegraph_boulder'
  | 'telegraph_charge'
  | 'charging'
  | 'staggered'
  | 'dead';

export interface BossDefinition {
  id: BossId;
  name: string;
  title: string;
  biomeLabel: string;
  homeX: number;
  homeZ: number;
  scale: number;
  maxHp: number;
  armor: number;
  moveSpeed: number;
  aggroRadius: number;
  leashRadius: number;
  meleeDamage: number;
  boulderDamage: number;
  chargeDamage: number;
  boulderRadius: number;
  chargeLength: number;
  chargeWidth: number;
  chargeSpeed: number;
  dnaReward: number;
  xpReward: number;
  isAquatic?: boolean;
  pearlReward?: number;
  fishReward?: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export const BOSS_DEFINITIONS: BossDefinition[] = [
  {
    id: 'kraken_crab',
    name: 'Древний Кракен-Краб',
    title: 'Хозяин Рифов',
    biomeLabel: 'Южный Риф и Залив',
    homeX: 18,
    homeZ: 126,
    scale: 2.95,
    maxHp: 680,
    armor: 14,
    moveSpeed: 2.25,
    aggroRadius: 11.5,
    leashRadius: 56,
    meleeDamage: 18,
    boulderDamage: 28,
    chargeDamage: 34,
    boulderRadius: 4.6,
    chargeLength: 20,
    chargeWidth: 4.4,
    chargeSpeed: 13.8,
    dnaReward: 120,
    xpReward: 160,
    primaryColor: '#b91c1c',
    secondaryColor: '#0e7490',
    accentColor: '#f59e0b',
  },
  {
    id: 'forest_golem',
    name: 'Лесной Хранитель-Голем',
    title: 'Страж Древней Чащи',
    biomeLabel: 'Северный Густой Лес',
    homeX: 136,
    homeZ: -128,
    scale: 3.1,
    maxHp: 820,
    armor: 18,
    moveSpeed: 2.1,
    aggroRadius: 11.5,
    leashRadius: 58,
    meleeDamage: 21,
    boulderDamage: 34,
    chargeDamage: 38,
    boulderRadius: 5.0,
    chargeLength: 21,
    chargeWidth: 4.6,
    chargeSpeed: 13.5,
    dnaReward: 160,
    xpReward: 210,
    primaryColor: '#3f6212',
    secondaryColor: '#57534e',
    accentColor: '#84cc16',
  },
  {
    id: 'volcanic_colossus',
    name: 'Вулканический Колосс',
    title: 'Титан Горного Пика',
    biomeLabel: 'Юго-Восточные Горы',
    homeX: 178,
    homeZ: 118,
    scale: 3.35,
    maxHp: 960,
    armor: 22,
    moveSpeed: 2.35,
    aggroRadius: 12.0,
    leashRadius: 62,
    meleeDamage: 24,
    boulderDamage: 38,
    chargeDamage: 44,
    boulderRadius: 5.2,
    chargeLength: 23,
    chargeWidth: 4.8,
    chargeSpeed: 14.5,
    dnaReward: 220,
    xpReward: 280,
    primaryColor: '#44403c',
    secondaryColor: '#ea580c',
    accentColor: '#fbbf24',
  },
  {
    id: 'abyssal_leviathan',
    name: 'Глубинный Левиафан',
    title: 'Владыка Морской Бездны',
    biomeLabel: 'Северо-Западная Бездна (Вода)',
    homeX: -116,
    homeZ: -64,
    scale: 3.15,
    maxHp: 760,
    armor: 16,
    moveSpeed: 2.65,
    aggroRadius: 15.0,
    leashRadius: 68,
    meleeDamage: 20,
    boulderDamage: 30,
    chargeDamage: 36,
    boulderRadius: 5.0,
    chargeLength: 23,
    chargeWidth: 4.6,
    chargeSpeed: 15.0,
    dnaReward: 175,
    xpReward: 225,
    isAquatic: true,
    pearlReward: 8,
    fishReward: 5,
    primaryColor: '#0f766e',
    secondaryColor: '#1e1b4b',
    accentColor: '#22d3ee',
  },
  {
    id: 'reef_megalodon',
    name: 'Древний Мегалодон',
    title: 'Титан Южного Моря',
    biomeLabel: 'Юго-Западное Глубоководье (Вода)',
    homeX: -124,
    homeZ: 74,
    scale: 3.25,
    maxHp: 880,
    armor: 19,
    moveSpeed: 2.85,
    aggroRadius: 15.5,
    leashRadius: 70,
    meleeDamage: 24,
    boulderDamage: 34,
    chargeDamage: 42,
    boulderRadius: 5.2,
    chargeLength: 25,
    chargeWidth: 4.8,
    chargeSpeed: 16.0,
    dnaReward: 210,
    xpReward: 265,
    isAquatic: true,
    pearlReward: 10,
    fishReward: 6,
    primaryColor: '#334155',
    secondaryColor: '#0284c7',
    accentColor: '#38bdf8',
  },
];

export interface BossRuntimeState {
  def: BossDefinition;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  provoked: boolean;
  state: BossAiState;
  stateTimer: number;
  stateDuration: number;
  skillCooldown: number;
  meleeCooldown: number;
  telegraphX: number;
  telegraphZ: number;
  chargeDirX: number;
  chargeDirZ: number;
  chargeStartX: number;
  chargeStartZ: number;
  chargeHitDone: boolean;
  lastSkill: 'boulder' | 'charge';
  respawnTimer: number;
  roamAngle: number;
}

export function createInitialBossState(def: BossDefinition): BossRuntimeState {
  return {
    def,
    x: def.homeX,
    z: def.homeZ,
    yaw: 0,
    hp: def.maxHp,
    maxHp: def.maxHp,
    provoked: false,
    state: 'passive_roam',
    stateTimer: 0,
    stateDuration: 0,
    skillCooldown: 3.5,
    meleeCooldown: 0,
    telegraphX: def.homeX,
    telegraphZ: def.homeZ,
    chargeDirX: 0,
    chargeDirZ: 1,
    chargeStartX: def.homeX,
    chargeStartZ: def.homeZ,
    chargeHitDone: false,
    lastSkill: 'charge',
    respawnTimer: 0,
    roamAngle: 0,
  };
}

export interface BossTickOutput {
  boulderImpact?: { x: number; z: number; radius: number; damage: number };
  meleeStrike?: { x: number; z: number; range: number; damage: number };
  chargeHitCheck?: { x: number; z: number; radius: number; damage: number };
  telegraphStarted?: 'boulder' | 'charge';
  staggeredStarted?: boolean;
}

/**
 * Check if a point (px, pz) lies inside the boss's directional ram-charge corridor.
 */
export function isPointInChargeLane(
  boss: BossRuntimeState,
  px: number,
  pz: number
): boolean {
  const dx = px - boss.chargeStartX;
  const dz = pz - boss.chargeStartZ;
  const along = dx * boss.chargeDirX + dz * boss.chargeDirZ;
  const perp = Math.abs(dx * -boss.chargeDirZ + dz * boss.chargeDirX);
  return along >= -1.5 && along <= boss.def.chargeLength + 1.5 && perp <= boss.def.chargeWidth * 0.5;
}

/**
 * Pure simulation step for a single colossal boss.
 */
export function stepBossAI(
  boss: BossRuntimeState,
  dt: number,
  targetX: number,
  targetZ: number,
  targetAlive: boolean
): BossTickOutput {
  const out: BossTickOutput = {};

  if (boss.state === 'dead') {
    boss.respawnTimer -= dt;
    if (boss.respawnTimer <= 0) {
      boss.hp = boss.maxHp;
      boss.x = boss.def.homeX;
      boss.z = boss.def.homeZ;
      boss.provoked = false;
      boss.state = 'passive_roam';
      boss.stateTimer = 0;
    }
    return out;
  }

  boss.skillCooldown = Math.max(0, boss.skillCooldown - dt);
  boss.meleeCooldown = Math.max(0, boss.meleeCooldown - dt);

  const distHome = Math.hypot(boss.x - boss.def.homeX, boss.z - boss.def.homeZ);
  const dx = targetX - boss.x;
  const dz = targetZ - boss.z;
  const distTarget = Math.hypot(dx, dz);

  // Passive until provoked OR player walks very close
  if (!boss.provoked) {
    if (targetAlive && distTarget <= boss.def.aggroRadius) {
      boss.provoked = true;
      boss.state = 'chase';
      boss.skillCooldown = 2.6;
    } else {
      boss.roamAngle += dt * 0.22;
      const goalX = boss.def.homeX + Math.cos(boss.roamAngle) * 7.5;
      const goalZ = boss.def.homeZ + Math.sin(boss.roamAngle) * 7.5;
      const rdx = goalX - boss.x;
      const rdz = goalZ - boss.z;
      const rd = Math.hypot(rdx, rdz);
      if (rd > 0.3) {
        boss.x += (rdx / rd) * boss.def.moveSpeed * 0.45 * dt;
        boss.z += (rdz / rd) * boss.def.moveSpeed * 0.45 * dt;
        boss.yaw = Math.atan2(rdx, rdz);
      }
      if (boss.hp < boss.maxHp) {
        boss.hp = Math.min(boss.maxHp, boss.hp + dt * 12);
      }
      return out;
    }
  }

  // Leash back if player fled far away
  if (!targetAlive || distHome > boss.def.leashRadius || distTarget > boss.def.leashRadius + 14) {
    boss.provoked = false;
    boss.state = 'passive_roam';
    boss.stateTimer = 0;
    return out;
  }

  if (boss.state === 'staggered') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'chase';
      boss.skillCooldown = 3.2;
    }
    return out;
  }

  if (boss.state === 'telegraph_boulder') {
    boss.stateTimer -= dt;
    // Boss faces target spot during windup
    boss.yaw = Math.atan2(boss.telegraphX - boss.x, boss.telegraphZ - boss.z);
    if (boss.stateTimer <= 0) {
      out.boulderImpact = {
        x: boss.telegraphX,
        z: boss.telegraphZ,
        radius: boss.def.boulderRadius,
        damage: boss.def.boulderDamage,
      };
      boss.state = 'chase';
      boss.skillCooldown = 5.4;
    }
    return out;
  }

  if (boss.state === 'telegraph_charge') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'charging';
      boss.stateDuration = boss.def.chargeLength / boss.def.chargeSpeed;
      boss.stateTimer = boss.stateDuration;
      boss.chargeHitDone = false;
    }
    return out;
  }

  if (boss.state === 'charging') {
    boss.stateTimer -= dt;
    boss.x += boss.chargeDirX * boss.def.chargeSpeed * dt;
    boss.z += boss.chargeDirZ * boss.def.chargeSpeed * dt;
    out.chargeHitCheck = {
      x: boss.x,
      z: boss.z,
      radius: boss.def.chargeWidth * 0.56,
      damage: boss.def.chargeDamage,
    };
    if (boss.stateTimer <= 0) {
      boss.state = 'staggered';
      boss.stateDuration = 2.1;
      boss.stateTimer = 2.1;
      out.staggeredStarted = true;
    }
    return out;
  }

  if (boss.state === 'melee_windup') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      out.meleeStrike = {
        x: boss.x + Math.sin(boss.yaw) * 2.2,
        z: boss.z + Math.cos(boss.yaw) * 2.2,
        range: 5.2,
        damage: boss.def.meleeDamage,
      };
      boss.state = 'chase';
      boss.meleeCooldown = 2.3;
    }
    return out;
  }

  // Default engaged state: 'chase'
  boss.yaw = Math.atan2(dx, dz);

  // Trigger dodgeable telegraphed special skills when cooldown is ready
  if (boss.skillCooldown <= 0 && distTarget >= 6.5 && distTarget <= 30) {
    const pickCharge = boss.lastSkill === 'boulder' && distTarget <= 23;
    if (pickCharge) {
      boss.lastSkill = 'charge';
      boss.state = 'telegraph_charge';
      boss.stateDuration = 1.75;
      boss.stateTimer = 1.75;
      const len = Math.max(0.01, distTarget);
      boss.chargeDirX = dx / len;
      boss.chargeDirZ = dz / len;
      boss.chargeStartX = boss.x;
      boss.chargeStartZ = boss.z;
      boss.yaw = Math.atan2(boss.chargeDirX, boss.chargeDirZ);
      out.telegraphStarted = 'charge';
      return out;
    } else {
      boss.lastSkill = 'boulder';
      boss.state = 'telegraph_boulder';
      boss.stateDuration = 1.65;
      boss.stateTimer = 1.65;
      boss.telegraphX = targetX;
      boss.telegraphZ = targetZ;
      out.telegraphStarted = 'boulder';
      return out;
    }
  }

  if (distTarget <= 4.6 && boss.meleeCooldown <= 0) {
    boss.state = 'melee_windup';
    boss.stateDuration = 0.85;
    boss.stateTimer = 0.85;
    return out;
  }

  if (distTarget > 3.8) {
    boss.x += (dx / Math.max(0.01, distTarget)) * boss.def.moveSpeed * dt;
    boss.z += (dz / Math.max(0.01, distTarget)) * boss.def.moveSpeed * dt;
  }

  return out;
}
