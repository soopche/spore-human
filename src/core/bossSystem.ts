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
  | 'telegraph_shockwave'
  | 'telegraph_barrage'
  | 'charging'
  | 'staggered'
  | 'dead';

export type BossSkillKind = 'boulder' | 'charge' | 'shockwave' | 'barrage';

export const BOSS_PHASE2_HP_THRESHOLD = 0.55;
export const SHOCKWAVE_JUMP_CLEAR_ALTITUDE = 1.15;

export interface BossBarrageZone {
  x: number;
  z: number;
  radius: number;
}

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
  poiName: string;
  dropPartId: string;
  dropPartLabel: string;
}

export const WORLD_ESCALATION_INTERVAL_SEC = 600; // Every 10 minutes
export const WORLD_ESCALATION_MAX_TIERS = 8; // Caps after 8 upgrades
export const WORLD_ESCALATION_STEP_PCT = 0.2; // +20% HP, damage, XP/DNA per tier

export interface WorldEscalationProfile {
  tier: number;
  statMult: number;   // HP & attack damage multiplier: 1 + 0.20 * tier (up to 2.60x)
  rewardMult: number; // XP & DNA reward multiplier: 1 + 0.20 * tier (up to 2.60x)
  sizeMult: number;   // Visual body scale multiplier: 1 + 0.10 * tier (up to 1.80x)
  nextUpgradeInSec: number; // 0 when maxed at tier 8
}

/**
 * Pure world time escalation for all neutral wild mobs & world bosses:
 * Every 10 minutes (600s), up to 8 times max, they grow visibly larger (+10%/tier, up to 1.8x) and gain +20% HP, damage & XP/DNA!
 */
export function computeWorldEscalation(elapsedSeconds: number): WorldEscalationProfile {
  const safeSec = Math.max(0, elapsedSeconds);
  const tier = Math.min(WORLD_ESCALATION_MAX_TIERS, Math.floor(safeSec / WORLD_ESCALATION_INTERVAL_SEC));
  const statMult = Number((1 + tier * WORLD_ESCALATION_STEP_PCT).toFixed(4));
  const rewardMult = statMult;
  const sizeMult = Number((1 + tier * 0.1).toFixed(4));
  const nextUpgradeInSec =
    tier >= WORLD_ESCALATION_MAX_TIERS
      ? 0
      : Math.max(0, (tier + 1) * WORLD_ESCALATION_INTERVAL_SEC - safeSec);
  return { tier, statMult, rewardMult, sizeMult, nextUpgradeInSec };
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
    maxHp: 2040, // 3x stronger base HP (was 680)
    armor: 14,
    moveSpeed: 2.25,
    aggroRadius: 11.5,
    leashRadius: 56,
    meleeDamage: 54,   // 3x stronger base damage (was 18)
    boulderDamage: 84, // 3x stronger (was 28)
    chargeDamage: 102, // 3x stronger (was 34)
    boulderRadius: 4.6,
    chargeLength: 20,
    chargeWidth: 4.4,
    chargeSpeed: 13.8,
    dnaReward: 120,
    xpReward: 160,
    primaryColor: '#b91c1c',
    secondaryColor: '#0e7490',
    accentColor: '#f59e0b',
    poiName: 'Коралловый Бастион Кракена',
    dropPartId: 'special_shell_armor',
    dropPartLabel: 'Панцирь и костяная чешуя',
  },
  {
    id: 'forest_golem',
    name: 'Лесной Хранитель-Голем',
    title: 'Страж Древней Чащи',
    biomeLabel: 'Северный Густой Лес',
    homeX: 136,
    homeZ: -128,
    scale: 3.1,
    maxHp: 2460, // 3x stronger base HP (was 820)
    armor: 18,
    moveSpeed: 2.1,
    aggroRadius: 11.5,
    leashRadius: 58,
    meleeDamage: 63,    // 3x stronger (was 21)
    boulderDamage: 102, // 3x stronger (was 34)
    chargeDamage: 114,  // 3x stronger (was 38)
    boulderRadius: 5.0,
    chargeLength: 21,
    chargeWidth: 4.6,
    chargeSpeed: 13.5,
    dnaReward: 160,
    xpReward: 210,
    primaryColor: '#3f6212',
    secondaryColor: '#57534e',
    accentColor: '#84cc16',
    poiName: 'Древний Алтарь Чащи',
    dropPartId: 'wings_eagle',
    dropPartLabel: 'Широкие орлиные крылья',
  },
  {
    id: 'volcanic_colossus',
    name: 'Вулканический Колосс',
    title: 'Титан Горного Пика',
    biomeLabel: 'Юго-Восточные Горы',
    homeX: 178,
    homeZ: 118,
    scale: 3.35,
    maxHp: 2880, // 3x stronger base HP (was 960)
    armor: 22,
    moveSpeed: 2.35,
    aggroRadius: 12.0,
    leashRadius: 62,
    meleeDamage: 72,    // 3x stronger (was 24)
    boulderDamage: 114, // 3x stronger (was 38)
    chargeDamage: 132,  // 3x stronger (was 44)
    boulderRadius: 5.2,
    chargeLength: 23,
    chargeWidth: 4.8,
    chargeSpeed: 14.5,
    dnaReward: 220,
    xpReward: 280,
    primaryColor: '#44403c',
    secondaryColor: '#ea580c',
    accentColor: '#fbbf24',
    poiName: 'Вулканическое Гнездо Дракона',
    dropPartId: 'wings_dragon',
    dropPartLabel: 'Перепончатые драконьи крылья',
  },
  {
    id: 'abyssal_leviathan',
    name: 'Глубинный Левиафан',
    title: 'Владыка Морской Бездны',
    biomeLabel: 'Северо-Западная Бездна (Вода)',
    homeX: -116,
    homeZ: -64,
    scale: 3.15,
    maxHp: 2280, // 3x stronger base HP (was 760)
    armor: 16,
    moveSpeed: 2.65,
    aggroRadius: 15.0,
    leashRadius: 68,
    meleeDamage: 60,   // 3x stronger (was 20)
    boulderDamage: 90, // 3x stronger (was 30)
    chargeDamage: 108, // 3x stronger (was 36)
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
    poiName: 'Святилище Бездны',
    dropPartId: 'eyes_eagle_multi',
    dropPartLabel: 'Орлиные многоглазые',
  },
  {
    id: 'reef_megalodon',
    name: 'Древний Мегалодон',
    title: 'Титан Южного Моря',
    biomeLabel: 'Юго-Западное Глубоководье (Вода)',
    homeX: -124,
    homeZ: 74,
    scale: 3.25,
    maxHp: 2640, // 3x stronger base HP (was 880)
    armor: 19,
    moveSpeed: 2.85,
    aggroRadius: 15.5,
    leashRadius: 70,
    meleeDamage: 72,    // 3x stronger (was 24)
    boulderDamage: 102, // 3x stronger (was 34)
    chargeDamage: 126,  // 3x stronger (was 42)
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
    poiName: 'Зубастый Риф Мегалодона',
    dropPartId: 'mouth_croc_jaws',
    dropPartLabel: 'Крокодильи челюсти',
  },
];

export function getBossForDropPart(partId: string): BossDefinition | null {
  return BOSS_DEFINITIONS.find((b) => b.dropPartId === partId) ?? null;
}

export interface BossRuntimeState {
  def: BossDefinition;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  escalationTier: number;
  damageMult: number;
  rewardMult: number;
  sizeMult: number;
  provoked: boolean;
  /** 1 = Standard phase, 2 = Enraged phase (<= 55% HP, faster cooldowns + barrage combos) */
  phase: 1 | 2;
  state: BossAiState;
  stateTimer: number;
  stateDuration: number;
  skillCooldown: number;
  meleeCooldown: number;
  telegraphX: number;
  telegraphZ: number;
  shockwaveRadius: number;
  barragePoints: BossBarrageZone[];
  chargeDirX: number;
  chargeDirZ: number;
  chargeStartX: number;
  chargeStartZ: number;
  chargeHitDone: boolean;
  lastSkill: BossSkillKind;
  skillCycleIndex: number;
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
    escalationTier: 0,
    damageMult: 1,
    rewardMult: 1,
    sizeMult: 1,
    provoked: false,
    phase: 1,
    state: 'passive_roam',
    stateTimer: 0,
    stateDuration: 0,
    skillCooldown: 3.2,
    meleeCooldown: 0,
    telegraphX: def.homeX,
    telegraphZ: def.homeZ,
    shockwaveRadius: Math.round((def.boulderRadius + 5.8) * 10) / 10,
    barragePoints: [],
    chargeDirX: 0,
    chargeDirZ: 1,
    chargeStartX: def.homeX,
    chargeStartZ: def.homeZ,
    chargeHitDone: false,
    lastSkill: 'charge',
    skillCycleIndex: 0,
    respawnTimer: 0,
    roamAngle: 0,
  };
}

/**
 * Applies a world escalation profile (0..8 tiers) smoothly to a live boss, preserving its current HP fraction!
 */
export function applyBossEscalation(boss: BossRuntimeState, esc: WorldEscalationProfile): void {
  if (boss.escalationTier === esc.tier) return;
  const hpFrac = boss.maxHp > 0 ? boss.hp / boss.maxHp : 1;
  const nextMaxHp = Math.round(boss.def.maxHp * esc.statMult);
  boss.escalationTier = esc.tier;
  boss.maxHp = nextMaxHp;
  boss.damageMult = esc.statMult;
  boss.rewardMult = esc.rewardMult;
  boss.sizeMult = esc.sizeMult;
  if (boss.state !== 'dead') {
    boss.hp = Math.max(1, Math.round(nextMaxHp * hpFrac));
  }
}

export interface BossTickOutput {
  boulderImpact?: { x: number; z: number; radius: number; damage: number };
  shockwaveImpact?: { x: number; z: number; radius: number; damage: number };
  barrageImpact?: { points: BossBarrageZone[]; damage: number };
  meleeStrike?: { x: number; z: number; range: number; damage: number };
  chargeHitCheck?: { x: number; z: number; radius: number; damage: number };
  telegraphStarted?: BossSkillKind;
  phaseChanged?: 2;
  staggeredStarted?: boolean;
}

/**
 * Returns true if the player jumped/flew high enough above ground to clear a boss ground shockwave!
 */
export function isJumpDodgingShockwave(altitudeAboveGround: number): boolean {
  return altitudeAboveGround >= SHOCKWAVE_JUMP_CLEAR_ALTITUDE;
}

/**
 * Selects the next telegraphed boss skill based on distance, phase, and rotation index so attacks stay varied.
 */
export function selectNextBossSkill(
  boss: Pick<BossRuntimeState, 'phase' | 'lastSkill' | 'skillCycleIndex' | 'shockwaveRadius'>,
  distTarget: number
): BossSkillKind {
  // Close-range pressure -> seismic shockwave if not just used!
  if (distTarget <= boss.shockwaveRadius * 0.92 && boss.lastSkill !== 'shockwave') {
    return 'shockwave';
  }
  const pool: BossSkillKind[] =
    boss.phase === 2
      ? ['barrage', 'charge', 'shockwave', 'boulder']
      : ['boulder', 'shockwave', 'charge'];
  for (let attempt = 0; attempt < pool.length; attempt++) {
    const candidate = pool[(boss.skillCycleIndex + attempt) % pool.length];
    if (candidate === boss.lastSkill) continue;
    if (candidate === 'charge' && distTarget > 24) continue;
    if (candidate === 'shockwave' && distTarget > boss.shockwaveRadius + 3.5) continue;
    return candidate;
  }
  return boss.phase === 2 ? 'barrage' : 'boulder';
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
 * Computes the effective world-space visual scale factor of a boss mesh (matching bossMesh.ts).
 */
export function getBossEffectiveVisualScale(
  def: Pick<BossDefinition, 'scale'>,
  sizeMult = 1
): number {
  return def.scale * 0.56 * def.scale * Math.max(0.5, sizeMult || 1);
}

/**
 * Computes the world Y placement of a boss's root.
 * Aquatic bosses sit deep in the ocean so only their upper dorsal fin / crest & head skim near the surface!
 */
export function getBossWorldBaseY(
  def: Pick<BossDefinition, 'id' | 'scale' | 'isAquatic'>,
  groundY: number,
  waterLevel = 0,
  sizeMult = 1
): number {
  if (!def.isAquatic) {
    return groundY;
  }
  const visScale = getBossEffectiveVisualScale(def, sizeMult);
  // Submerge torso well below water surface while staying above the ocean floor
  const submergeDepth = def.id === 'reef_megalodon' ? 1.48 * visScale : 1.42 * visScale;
  const targetY = waterLevel - submergeDepth;
  return Math.max(groundY + 0.35, targetY);
}

export interface BossHitVolume {
  /** World base Y of the boss */
  baseY: number;
  /** Lowest hittable world Y */
  minY: number;
  /** Highest hittable world Y (covers head/horns/dorsal fin!) */
  maxY: number;
  /** Half-width across flanks (local X) */
  halfWidth: number;
  /** Half-length along forward/back (local Z) */
  halfLength: number;
  /** Vertical aim center Y for HUD / auto-aim */
  centerY: number;
}

/**
 * Computes a generous full-body oriented bounding volume for any colossal boss,
 * ensuring shots visually striking head, chest, shoulders, flanks, or tail ALWAYS register hits!
 */
export function computeBossHitVolume(
  boss: Pick<BossRuntimeState, 'def' | 'x' | 'z' | 'yaw' | 'sizeMult'>,
  baseY: number
): BossHitVolume {
  const visScale = getBossEffectiveVisualScale(boss.def, boss.sizeMult);
  let heightLocal = 3.65;
  let widthLocal = 1.75;
  let lengthLocal = 1.65;
  let minYLocal = 0.0;

  if (boss.def.id === 'kraken_crab') {
    heightLocal = 2.45;
    widthLocal = 2.05;
    lengthLocal = 1.95;
  } else if (boss.def.id === 'forest_golem') {
    heightLocal = 3.85;
    widthLocal = 1.95;
    lengthLocal = 1.6;
  } else if (boss.def.id === 'volcanic_colossus') {
    heightLocal = 4.15;
    widthLocal = 2.05;
    lengthLocal = 1.65;
  } else if (boss.def.id === 'abyssal_leviathan') {
    heightLocal = 3.05;
    widthLocal = 1.85;
    lengthLocal = 3.65;
    minYLocal = 0.15;
  } else if (boss.def.id === 'reef_megalodon') {
    heightLocal = 3.2;
    widthLocal = 1.9;
    lengthLocal = 3.85;
    minYLocal = 0.15;
  }

  const minY = baseY + minYLocal * visScale;
  const maxY = baseY + heightLocal * visScale;
  return {
    baseY,
    minY,
    maxY,
    halfWidth: widthLocal * visScale,
    halfLength: lengthLocal * visScale,
    centerY: minY + (maxY - minY) * 0.54,
  };
}

/**
 * Oriented 3D full-body hit test for projectiles and melee strikes against any colossal boss.
 * Covers lower body, flanks, chest, shoulders, dorsal fin, and head with zero dead zones!
 */
export function hitTestBossBody(
  boss: Pick<BossRuntimeState, 'def' | 'x' | 'z' | 'yaw' | 'sizeMult'>,
  baseY: number,
  px: number,
  py: number,
  pz: number,
  extraRadius = 0.75
): boolean {
  const vol = computeBossHitVolume(boss, baseY);
  if (py < vol.minY - extraRadius || py > vol.maxY + extraRadius) {
    return false;
  }
  const dx = px - boss.x;
  const dz = pz - boss.z;
  const c = Math.cos(boss.yaw);
  const s = Math.sin(boss.yaw);
  // Inverse Y rotation to local boss coordinates (local +Z = facing forward)
  const localX = dx * c - dz * s;
  const localZ = dx * s + dz * c;

  // Slightly taper only above the upper 85% (horns/crown), keeping full chest/head/flank coverage!
  const normY = (py - vol.minY) / Math.max(0.5, vol.maxY - vol.minY);
  const upperTaper = normY > 0.86 ? 0.88 : 1.0;

  const rx = vol.halfWidth * upperTaper + extraRadius;
  const rz = vol.halfLength * upperTaper + extraRadius;
  const ellip = (localX * localX) / (rx * rx) + (localZ * localZ) / (rz * rz);
  return ellip <= 1.0;
}

/**
 * Ray-vs-boss full-body intersection test (returns distance along ray or null).
 * Used for manual crosshair aiming & target inspection so aiming at a boss's head/side detects the boss!
 */
export function rayHitBossBody(
  boss: Pick<BossRuntimeState, 'def' | 'x' | 'z' | 'yaw' | 'sizeMult'>,
  baseY: number,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): number | null {
  const vol = computeBossHitVolume(boss, baseY);
  const approxR = Math.hypot(vol.halfWidth, vol.halfLength) + 1.5;
  // Project boss center onto ray to find closest approach
  const cx = boss.x - ox;
  const cy = vol.centerY - oy;
  const cz = boss.z - oz;
  const tMid = cx * dx + cy * dy + cz * dz;
  if (tMid < -approxR || tMid > maxDist + approxR) return null;

  const tStart = Math.max(0.5, tMid - approxR - (vol.maxY - vol.minY) * 0.5);
  const tEnd = Math.min(maxDist, tMid + approxR + (vol.maxY - vol.minY) * 0.5);
  const step = 0.65;
  for (let t = tStart; t <= tEnd; t += step) {
    if (hitTestBossBody(boss, baseY, ox + dx * t, oy + dy * t, oz + dz * t, 0.35)) {
      return t;
    }
  }
  return null;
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
      boss.phase = 1;
      boss.barragePoints = [];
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
      boss.skillCooldown = 2.4;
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
      if (boss.hp > boss.maxHp * BOSS_PHASE2_HP_THRESHOLD) {
        boss.phase = 1;
      }
      return out;
    }
  }

  // Trigger Phase 2 Enrage smoothly at <= 55% HP!
  if (boss.phase === 1 && boss.hp <= boss.maxHp * BOSS_PHASE2_HP_THRESHOLD) {
    boss.phase = 2;
    boss.skillCooldown = Math.min(boss.skillCooldown, 1.4);
    out.phaseChanged = 2;
  }

  const phaseCdMult = boss.phase === 2 ? 0.78 : 1.0;
  const phaseSpeedMult = boss.phase === 2 ? 1.15 : 1.0;

  // Leash back if player fled far away
  if (!targetAlive || distHome > boss.def.leashRadius || distTarget > boss.def.leashRadius + 14) {
    boss.provoked = false;
    boss.state = 'passive_roam';
    boss.stateTimer = 0;
    boss.barragePoints = [];
    return out;
  }

  if (boss.state === 'staggered') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'chase';
      boss.skillCooldown = 2.8 * phaseCdMult;
    }
    return out;
  }

  if (boss.state === 'telegraph_boulder') {
    boss.stateTimer -= dt;
    boss.yaw = Math.atan2(boss.telegraphX - boss.x, boss.telegraphZ - boss.z);
    if (boss.stateTimer <= 0) {
      out.boulderImpact = {
        x: boss.telegraphX,
        z: boss.telegraphZ,
        radius: boss.def.boulderRadius,
        damage: Math.round(boss.def.boulderDamage * (boss.damageMult || 1)),
      };
      boss.state = 'chase';
      boss.skillCooldown = 4.6 * phaseCdMult;
    }
    return out;
  }

  if (boss.state === 'telegraph_shockwave') {
    boss.stateTimer -= dt;
    boss.yaw = Math.atan2(dx, dz);
    if (boss.stateTimer <= 0) {
      out.shockwaveImpact = {
        x: boss.x,
        z: boss.z,
        radius: boss.shockwaveRadius,
        damage: Math.round(boss.def.boulderDamage * 0.92 * (boss.damageMult || 1)),
      };
      boss.state = 'chase';
      boss.skillCooldown = 4.8 * phaseCdMult;
    }
    return out;
  }

  if (boss.state === 'telegraph_barrage') {
    boss.stateTimer -= dt;
    boss.yaw = Math.atan2(boss.telegraphX - boss.x, boss.telegraphZ - boss.z);
    if (boss.stateTimer <= 0) {
      out.barrageImpact = {
        points: boss.barragePoints.map((p) => ({ ...p })),
        damage: Math.round(boss.def.boulderDamage * 0.85 * (boss.damageMult || 1)),
      };
      boss.barragePoints = [];
      boss.state = 'chase';
      boss.skillCooldown = 5.0 * phaseCdMult;
    }
    return out;
  }

  if (boss.state === 'telegraph_charge') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'charging';
      const effChargeSpeed = boss.def.chargeSpeed * phaseSpeedMult;
      boss.stateDuration = boss.def.chargeLength / effChargeSpeed;
      boss.stateTimer = boss.stateDuration;
      boss.chargeHitDone = false;
    }
    return out;
  }

  if (boss.state === 'charging') {
    boss.stateTimer -= dt;
    const effChargeSpeed = boss.def.chargeSpeed * phaseSpeedMult;
    boss.x += boss.chargeDirX * effChargeSpeed * dt;
    boss.z += boss.chargeDirZ * effChargeSpeed * dt;
    out.chargeHitCheck = {
      x: boss.x,
      z: boss.z,
      radius: boss.def.chargeWidth * 0.56,
      damage: Math.round(boss.def.chargeDamage * (boss.damageMult || 1)),
    };
    if (boss.stateTimer <= 0) {
      boss.state = 'staggered';
      boss.stateDuration = boss.phase === 2 ? 1.85 : 2.1;
      boss.stateTimer = boss.stateDuration;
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
        damage: Math.round(boss.def.meleeDamage * (boss.damageMult || 1)),
      };
      boss.state = 'chase';
      boss.meleeCooldown = 2.2 * phaseCdMult;
    }
    return out;
  }

  // Default engaged state: 'chase'
  boss.yaw = Math.atan2(dx, dz);

  // Trigger varied dodgeable telegraphed special skills when cooldown is ready
  if (boss.skillCooldown <= 0 && distTarget >= 3.2 && distTarget <= 32) {
    const skill = selectNextBossSkill(boss, distTarget);
    boss.lastSkill = skill;
    boss.skillCycleIndex = (boss.skillCycleIndex + 1) % 12;

    if (skill === 'charge') {
      boss.state = 'telegraph_charge';
      boss.stateDuration = boss.phase === 2 ? 1.45 : 1.7;
      boss.stateTimer = boss.stateDuration;
      const len = Math.max(0.01, distTarget);
      boss.chargeDirX = dx / len;
      boss.chargeDirZ = dz / len;
      boss.chargeStartX = boss.x;
      boss.chargeStartZ = boss.z;
      boss.yaw = Math.atan2(boss.chargeDirX, boss.chargeDirZ);
      out.telegraphStarted = 'charge';
      return out;
    }

    if (skill === 'shockwave') {
      boss.state = 'telegraph_shockwave';
      boss.stateDuration = boss.phase === 2 ? 1.45 : 1.65;
      boss.stateTimer = boss.stateDuration;
      boss.telegraphX = boss.x;
      boss.telegraphZ = boss.z;
      out.telegraphStarted = 'shockwave';
      return out;
    }

    if (skill === 'barrage') {
      boss.state = 'telegraph_barrage';
      boss.stateDuration = 1.75;
      boss.stateTimer = 1.75;
      boss.telegraphX = targetX;
      boss.telegraphZ = targetZ;
      const len = Math.max(0.01, distTarget);
      const fwdX = dx / len;
      const fwdZ = dz / len;
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const zoneR = Math.max(3.2, boss.def.boulderRadius * 0.78);
      boss.barragePoints = [
        { x: targetX, z: targetZ, radius: zoneR },
        { x: targetX + rightX * 5.6 + fwdX * 1.4, z: targetZ + rightZ * 5.6 + fwdZ * 1.4, radius: zoneR },
        { x: targetX - rightX * 5.6 + fwdX * 1.4, z: targetZ - rightZ * 5.6 + fwdZ * 1.4, radius: zoneR },
      ];
      out.telegraphStarted = 'barrage';
      return out;
    }

    // Default: 'boulder'
    boss.state = 'telegraph_boulder';
    boss.stateDuration = boss.phase === 2 ? 1.45 : 1.65;
    boss.stateTimer = boss.stateDuration;
    boss.telegraphX = targetX;
    boss.telegraphZ = targetZ;
    out.telegraphStarted = 'boulder';
    return out;
  }

  if (distTarget <= 4.6 && boss.meleeCooldown <= 0) {
    boss.state = 'melee_windup';
    boss.stateDuration = boss.phase === 2 ? 0.72 : 0.85;
    boss.stateTimer = boss.stateDuration;
    return out;
  }

  if (distTarget > 3.8) {
    boss.x += (dx / Math.max(0.01, distTarget)) * boss.def.moveSpeed * phaseSpeedMult * dt;
    boss.z += (dz / Math.max(0.01, distTarget)) * boss.def.moveSpeed * phaseSpeedMult * dt;
  }

  return out;
}
