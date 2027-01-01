import { WEAPONS_BY_ID } from './partsCatalog';
import { CombatSkills, DerivedStats } from './stats';

export interface MeleeComboStep {
  step: 1 | 2 | 3;
  name: string;
  duration: number;
  hitWindowStart: number;
  hitWindowEnd: number;
  damageMult: number;
  coneBonusDeg: number;
  knockbackMult: number;
  hitstopSec: number;
}

export const MELEE_COMBO_STEPS: MeleeComboStep[] = [
  {
    step: 1,
    name: 'Размашистый удар',
    duration: 0.68,
    hitWindowStart: 0.3,
    hitWindowEnd: 0.66,
    damageMult: 1.0,
    coneBonusDeg: 0,
    knockbackMult: 1.0,
    hitstopSec: 0.03,
  },
  {
    step: 2,
    name: 'Обратный рассек',
    duration: 0.74,
    hitWindowStart: 0.28,
    hitWindowEnd: 0.68,
    damageMult: 1.15,
    coneBonusDeg: 10,
    knockbackMult: 1.12,
    hitstopSec: 0.04,
  },
  {
    step: 3,
    name: 'Сокрушающий финишер',
    duration: 0.88,
    hitWindowStart: 0.34,
    hitWindowEnd: 0.74,
    damageMult: 1.42,
    coneBonusDeg: 20,
    knockbackMult: 1.6,
    hitstopSec: 0.055,
  },
];

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export function isTargetInMeleeCone(
  attackerPos: Vec3Like,
  attackerYaw: number,
  targetPos: Vec3Like,
  maxRange: number,
  coneDeg: number
): { hit: boolean; distance: number; angleDeg: number } {
  const dx = targetPos.x - attackerPos.x;
  const dz = targetPos.z - attackerPos.z;
  const dy = Math.abs(targetPos.y - attackerPos.y);
  const distance = Math.hypot(dx, dz);

  if (distance > maxRange || dy > 3.6) {
    return { hit: false, distance, angleDeg: 180 };
  }
  if (distance < 0.95) {
    // Point-blank overlap always connects
    return { hit: true, distance, angleDeg: 0 };
  }

  // Forward direction in our coordinate system matches Math.sin(yaw), Math.cos(yaw)
  const fx = Math.sin(attackerYaw);
  const fz = Math.cos(attackerYaw);
  const dot = Math.max(-1, Math.min(1, (dx * fx + dz * fz) / distance));
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;
  const hit = angleDeg <= coneDeg * 0.5;
  return { hit, distance, angleDeg };
}

export function computeMeleeComboHit(opts: {
  comboStep: 1 | 2 | 3;
  derived: DerivedStats;
  skills: CombatSkills;
  targetArmor?: number;
  rngValue?: number; // 0..1 deterministic hook for tests
}): {
  damage: number;
  isCrit: boolean;
  appliesBleed: boolean;
  knockbackForce: number;
  range: number;
  coneDeg: number;
  hitstopSec: number;
} {
  const stepDef = MELEE_COMBO_STEPS[opts.comboStep - 1];
  const weapon = WEAPONS_BY_ID[opts.skills.melee.equippedWeaponId] ?? WEAPONS_BY_ID['melee_claws'];
  const skillMult = 1 + (opts.skills.melee.level - 1) * 0.08;
  const rawBase = (opts.derived.meleeBaseDamage * 0.52 + weapon.damage) * skillMult * stepDef.damageMult;

  const targetArmor = opts.targetArmor ?? 0;
  const effectiveArmor = targetArmor * (1 - Math.min(0.65, opts.derived.armorPierce));
  const armorMitigation = 100 / (100 + Math.max(0, effectiveArmor * 3.8));

  const roll = opts.rngValue ?? Math.random();
  const agilityCritChance = Math.max(0, Math.min(0.25, opts.derived.critChance ?? 0));
  const isAgilityCrit = agilityCritChance > 0 && roll < agilityCritChance;
  const isCrit = isAgilityCrit || opts.comboStep === 3 || roll < 0.1;
  const critMult = isAgilityCrit ? 1.5 : isCrit ? 1.2 : 1.0;

  const damage = Math.max(2, Math.round(rawBase * armorMitigation * critMult));
  const appliesBleed = opts.derived.bleedChance > 0 && roll < opts.derived.bleedChance;
  const knockbackForce = 4.6 * stepDef.knockbackMult * opts.derived.knockbackMult;
  const range = weapon.range + opts.derived.biteRangeBonus + Math.min(0.7, (opts.derived.mass - 1) * 0.35);
  const coneDeg = Math.min(135, (weapon.coneDeg ?? 95) + stepDef.coneBonusDeg);

  return {
    damage,
    isCrit,
    appliesBleed,
    knockbackForce,
    range,
    coneDeg,
    hitstopSec: stepDef.hitstopSec,
  };
}

/**
 * Progressive projectile arc gravity by ranged weapon / evolution stage:
 * Early slings/javelins have noticeable arc; bows/crossbows flatten out;
 * muskets shoot nearly flat; Era 5 Plasma Rifle flies 100% straight (gravity = 0)!
 */
export function getProjectileGravityForWeapon(weaponId?: string | null, eraIndex = 0): number {
  switch (weaponId) {
    case 'ranged_stone':
      return 10.5;
    case 'ranged_javelin':
      return 7.0;
    case 'ranged_bow':
      return 4.2;
    case 'ranged_crossbow':
      return 2.0;
    case 'ranged_musket':
      return 0.65;
    case 'ranged_plasma':
      return 0;
    case 'ranged_sniper':
      return 0.12;
    default: {
      const clamped = Math.max(0, Math.min(6, Math.floor(eraIndex)));
      const byEra = [10.5, 7.0, 4.2, 2.0, 0.65, 0, 0.12];
      return byEra[clamped] ?? 4.2;
    }
  }
}

export function computeAimLaunchVelocity(
  origin: Vec3Like,
  targetPoint: Vec3Like,
  projectileSpeed: number,
  gravity: number,
  spreadAngleRad: number,
  randA = 0.5,
  randB = 0.5
): Vec3Like {
  const dx = targetPoint.x - origin.x;
  const dy = targetPoint.y - origin.y;
  const dz = targetPoint.z - origin.z;
  const dist3d = Math.hypot(dx, dy, dz);
  const speed = Math.max(12, projectileSpeed);

  let vx: number;
  let vy: number;
  let vz: number;

  if (gravity <= 0.01) {
    // Perfectly straight line toward the crosshair target (Era 5 Plasma / zero-gravity rail shots)
    const inv = dist3d > 0.0001 ? speed / dist3d : speed;
    vx = dx * inv;
    vy = dy * inv;
    vz = dz * inv;
  } else {
    // Exact ballistic launch vector that intercepts targetPoint at flight time `time` without distorting vy
    const time = Math.max(0.05, Math.min(2.4, dist3d / speed));
    vx = dx / time;
    vz = dz / time;
    vy = (dy + 0.5 * gravity * time * time) / time;

    // Only clamp extreme vertical/long-range edge cases to prevent absurd launch speeds
    const mag = Math.hypot(vx, vy, vz) || 1;
    if (mag > speed * 1.95) {
      const scale = (speed * 1.95) / mag;
      vx *= scale;
      vy *= scale;
      vz *= scale;
    }
  }

  // Apply accuracy spread from eye vision + ranged skill (tightened for crisp aiming)
  if (spreadAngleRad > 0.0005) {
    const yawJitter = (randA - 0.5) * 2 * spreadAngleRad;
    const pitchJitter = (randB - 0.5) * 2 * spreadAngleRad * 0.65;
    const cosY = Math.cos(yawJitter);
    const sinY = Math.sin(yawJitter);
    const nvx = vx * cosY - vz * sinY;
    const nvz = vx * sinY + vz * cosY;
    vx = nvx;
    vz = nvz;
    vy += Math.hypot(vx, vz) * Math.tan(pitchJitter);
  }

  return { x: vx, y: vy, z: vz };
}

/**
 * Pure manual ballistic launch velocity when Auto-Aim is disabled in settings:
 * Zero target-snapping and zero automatic gravity compensation — fires strictly along the player's
 * exact crosshair ray at weapon speed so the player leads moving targets & reads ballistic drop themselves!
 */
export function computeManualBallisticVelocity(
  aimDir: Vec3Like,
  projectileSpeed: number,
  spreadAngleRad = 0,
  randA = 0.5,
  randB = 0.5
): Vec3Like {
  const len = Math.hypot(aimDir.x, aimDir.y, aimDir.z) || 1;
  const speed = Math.max(12, projectileSpeed);
  let vx = (aimDir.x / len) * speed;
  let vy = (aimDir.y / len) * speed;
  let vz = (aimDir.z / len) * speed;

  if (spreadAngleRad > 0.0005) {
    const yawJitter = (randA - 0.5) * 2 * spreadAngleRad;
    const pitchJitter = (randB - 0.5) * 2 * spreadAngleRad * 0.65;
    const cosY = Math.cos(yawJitter);
    const sinY = Math.sin(yawJitter);
    const nvx = vx * cosY - vz * sinY;
    const nvz = vx * sinY + vz * cosY;
    vx = nvx;
    vz = nvz;
    vy += Math.hypot(vx, vz) * Math.tan(pitchJitter);
  }

  return { x: vx, y: vy, z: vz };
}

/**
 * Guaranteed bonus food drop from killing ANY neutral wild creature (land, air, or water):
 * Scales cleanly with creature size so hunting always replenishes food supplies!
 */
export function computeWildKillFoodDrop(scale: number, isAquatic = false): {
  foodUnits: number;
  kind: 'fish' | 'meat';
} {
  const foodUnits = scale >= 1.85 ? 4 : scale >= 1.3 ? 3 : scale >= 0.75 ? 2 : 1;
  return {
    foodUnits,
    kind: isAquatic ? 'fish' : 'meat',
  };
}

export const POISON_DEFAULT_DURATION_SEC = 5.0;
export const POISON_TICK_DAMAGE = 5;
export const STUN_DEFAULT_DURATION_SEC = 1.75;
export const STUN_IMMUNITY_SEC = 4.5;

export type AllyOverheadAlertKind = 'low_hp' | 'starving' | 'hungry';

export const ALLY_HUNGER_DECAY_PER_SEC = 0.24;
export const ALLY_HUNGRY_THRESHOLD = 30;
export const ALLY_LOW_HP_RATIO = 0.4;

/**
 * Pure food-only ally need ticker (NO thirst/sleep for allies):
 * - Hunger gently decays over time.
 * - When near camp (or under "5 Лечиться" order) with food available, allies automatically eat back to 100%!
 * - Only when hunger reaches 0 does starvation slowly drain HP (1.2 HP/s), paired with a clear overhead badge.
 */
export function stepAllyHungerNeed(opts: {
  hunger: number;
  hp: number;
  maxHp: number;
  dt: number;
  nearCamp: boolean;
  campFoodAvailable: boolean;
  healingOrder: boolean;
}): { hunger: number; hpDelta: number; consumedCampFood: boolean } {
  const safeDt = Math.max(0, Math.min(opts.dt, 0.5));
  let hunger = Math.max(0, Math.min(100, opts.hunger - ALLY_HUNGER_DECAY_PER_SEC * safeDt));
  let consumedCampFood = false;

  // Auto-eat whenever hungry near home camp OR when player issues the Heal/Rest order (5)
  if (hunger <= 55 && (opts.nearCamp || opts.healingOrder)) {
    if (opts.campFoodAvailable || opts.nearCamp) {
      hunger = 100;
      consumedCampFood = opts.campFoodAvailable;
    }
  }

  // Transparent slow starvation drain ONLY when hunger hits 0 (never silent burst death!)
  let hpDelta = 0;
  if (hunger <= 0.01 && opts.hp > 1) {
    hpDelta = -Math.min(opts.hp - 1, 1.2 * safeDt);
  }

  return { hunger, hpDelta, consumedCampFood };
}

/**
 * Computes the highest-priority overhead alert icon/label to show above an allied warrior:
 * - Low HP (<= 40%) takes top priority so the player can heal/pull them back before death.
 * - Starving (hunger <= 5%) or Hungry (hunger <= 30%) warns the player clearly.
 */
export function getAllyOverheadAlert(
  hp: number,
  maxHp: number,
  hunger: number
): AllyOverheadAlertKind | null {
  if (maxHp > 0 && hp > 0 && hp / maxHp <= ALLY_LOW_HP_RATIO) {
    return 'low_hp';
  }
  if (hunger <= 5) return 'starving';
  if (hunger <= ALLY_HUNGRY_THRESHOLD) return 'hungry';
  return null;
}

/**
 * Eliminates silent ally suicides on spiked walls during sieges:
 * allies never silently kill themselves from hidden wall-spike recoil.
 */
export function computeAllyWallSpikeBacklash(): number {
  return 0;
}

export function sampleBallisticArc(
  origin: Vec3Like,
  velocity: Vec3Like,
  gravity: number,
  trajectoryRatio: number,
  groundHeightFn: (x: number, z: number) => number,
  maxSteps = 28,
  stepDt = 0.065
): { points: Vec3Like[]; impactPoint: Vec3Like | null } {
  const fullPoints: Vec3Like[] = [];
  let impactPoint: Vec3Like | null = null;

  for (let i = 0; i <= maxSteps; i++) {
    const t = i * stepDt;
    const px = origin.x + velocity.x * t;
    const py = origin.y + velocity.y * t - 0.5 * gravity * t * t;
    const pz = origin.z + velocity.z * t;

    const gy = groundHeightFn(px, pz);
    if (i > 1 && py <= gy + 0.08) {
      impactPoint = { x: px, y: gy + 0.08, z: pz };
      fullPoints.push(impactPoint);
      break;
    }
    fullPoints.push({ x: px, y: py, z: pz });
  }

  const visibleCount = Math.max(3, Math.ceil(fullPoints.length * Math.max(0.2, Math.min(1, trajectoryRatio))));
  const points = fullPoints.slice(0, visibleCount);
  const showImpact = trajectoryRatio >= 0.72 ? impactPoint : null;

  return { points, impactPoint: showImpact };
}

export interface GuardDamageResult {
  finalDamage: number;
  blocked: boolean;
  staminaCost: number;
}

export const GUARD_INVULN_DURATION_SEC = 1.0;
export const GUARD_COOLDOWN_SEC = 6.0;

export interface GuardShieldState {
  activeRemainingSec: number;
  cooldownRemainingSec: number;
}

export function createGuardShieldState(): GuardShieldState {
  return { activeRemainingSec: 0, cooldownRemainingSec: 0 };
}

export function isGuardShieldActive(shield: GuardShieldState): boolean {
  return shield.activeRemainingSec > 0;
}

export function activateGuardShield(shield: GuardShieldState): {
  state: GuardShieldState;
  activated: boolean;
} {
  if (shield.activeRemainingSec > 0 || shield.cooldownRemainingSec > 0) {
    return { state: shield, activated: false };
  }
  return {
    state: {
      activeRemainingSec: GUARD_INVULN_DURATION_SEC,
      cooldownRemainingSec: 0,
    },
    activated: true,
  };
}

export function tickGuardShield(shield: GuardShieldState, dt: number): GuardShieldState {
  const safeDt = Math.max(0, dt);
  if (safeDt === 0) return shield;
  if (shield.activeRemainingSec > 0) {
    const nextActive = shield.activeRemainingSec - safeDt;
    if (nextActive > 0) {
      return {
        activeRemainingSec: nextActive,
        cooldownRemainingSec: shield.cooldownRemainingSec,
      };
    }
    const overflow = Math.max(0, -nextActive);
    return {
      activeRemainingSec: 0,
      cooldownRemainingSec: Math.max(0, GUARD_COOLDOWN_SEC - overflow),
    };
  }
  if (shield.cooldownRemainingSec > 0) {
    return {
      activeRemainingSec: 0,
      cooldownRemainingSec: Math.max(0, shield.cooldownRemainingSec - safeDt),
    };
  }
  return shield;
}

/**
 * Pure incoming damage calculation with active Guard / Shield burst (press X):
 * - Grants 1.0s of FULL INVULNERABILITY (0 incoming damage from melee, ranged, and boss attacks).
 * - Goes on a 6.0s cooldown after the invulnerability window ends.
 */
export function computeGuardedIncomingDamage(
  rawDamage: number,
  opts: {
    blockReduction: number;
    isGuarding: boolean;
    attackKind: 'melee' | 'ranged' | 'boss';
    currentStamina: number;
  }
): GuardDamageResult {
  const mitigated = Math.max(
    2,
    Math.round(rawDamage * Math.max(0.28, 1 - Math.max(0, opts.blockReduction)))
  );
  if (opts.isGuarding) {
    return {
      finalDamage: 0,
      blocked: true,
      staminaCost: 0,
    };
  }
  return {
    finalDamage: mitigated,
    blocked: false,
    staminaCost: 0,
  };
}

export type GatherFocusCycle = 'all' | 'wood' | 'stone' | 'ore' | 'food';
export const GATHER_FOCUS_CYCLE_ORDER: GatherFocusCycle[] = ['all', 'wood', 'stone', 'ore', 'food'];

export function nextGatherFocus(current: GatherFocusCycle): GatherFocusCycle {
  const idx = GATHER_FOCUS_CYCLE_ORDER.indexOf(current);
  return GATHER_FOCUS_CYCLE_ORDER[(idx + 1) % GATHER_FOCUS_CYCLE_ORDER.length];
}

export const ALLY_CARRY_RETURN_THRESHOLD = 5;

export type AllyCarryResourceKind = 'wood' | 'stone' | 'ore' | 'fruit' | 'pearl';

export interface AllyCarrySatchel {
  wood: number;
  stone: number;
  ore: number;
  fruit: number;
  pearl: number;
  ammoAdd: number;
  totalUnits: number;
  lastKind: AllyCarryResourceKind;
}

export function createEmptyAllyCarrySatchel(
  lastKind: AllyCarryResourceKind = 'wood'
): AllyCarrySatchel {
  return {
    wood: 0,
    stone: 0,
    ore: 0,
    fruit: 0,
    pearl: 0,
    ammoAdd: 0,
    totalUnits: 0,
    lastKind,
  };
}

export function addToAllyCarrySatchel(
  satchel: AllyCarrySatchel | null,
  kind: AllyCarryResourceKind,
  amount: number,
  ammoAdd = 0
): AllyCarrySatchel {
  const add = Math.max(0, Math.round(amount));
  const base = satchel ? { ...satchel } : createEmptyAllyCarrySatchel(kind);
  base[kind] += add;
  base.ammoAdd += Math.max(0, Math.round(ammoAdd));
  base.totalUnits += add;
  base.lastKind = kind;
  return base;
}

export function isAllyCarrySatchelFull(
  satchel: AllyCarrySatchel | null,
  threshold = ALLY_CARRY_RETURN_THRESHOLD
): boolean {
  return !!satchel && satchel.totalUnits >= threshold;
}

export function formatAllyCarrySummary(satchel: AllyCarrySatchel): string {
  const parts: string[] = [];
  if (satchel.wood > 0) parts.push(`+${satchel.wood} дерева`);
  if (satchel.stone > 0) parts.push(`+${satchel.stone} камня`);
  if (satchel.ore > 0) parts.push(`+${satchel.ore} руды`);
  if (satchel.fruit > 0) parts.push(`+${satchel.fruit} плодов`);
  if (satchel.pearl > 0) parts.push(`+${satchel.pearl} жемчуга`);
  return parts.join(', ');
}

export interface WildHitboxVolume {
  minY: number;
  maxY: number;
  centerY: number;
  radiusXZ: number;
}

/**
 * Generous full-body vertical & horizontal hitbox for any wild neutral creature
 * (land, flying, or aquatic) so shots visually striking torso, wings, head, or flanks always register.
 */
export function computeWildHitbox(opts: {
  posY: number;
  baseScale: number;
  isFlying?: boolean;
  isAquatic?: boolean;
}): WildHitboxVolume {
  const s = Math.max(0.42, opts.baseScale);
  const radiusXZ = opts.isFlying
    ? Math.max(1.45, 1.85 * s)
    : opts.isAquatic
      ? Math.max(1.35, 1.72 * s)
      : Math.max(1.12, 1.55 * s);
  const minY = opts.isFlying ? opts.posY - 0.35 * s : opts.posY - 0.15;
  const maxY = opts.isFlying
    ? opts.posY + 1.85 * s
    : opts.isAquatic
      ? opts.posY + 1.65 * s
      : opts.posY + 2.35 * s;
  return {
    minY,
    maxY,
    centerY: minY + (maxY - minY) * 0.52,
    radiusXZ,
  };
}

export function hitTestWildBody(
  wildPos: Vec3Like,
  baseScale: number,
  px: number,
  py: number,
  pz: number,
  opts?: { isFlying?: boolean; isAquatic?: boolean; extraRadius?: number }
): boolean {
  const extra = opts?.extraRadius ?? 0.38;
  const box = computeWildHitbox({
    posY: wildPos.y,
    baseScale,
    isFlying: opts?.isFlying,
    isAquatic: opts?.isAquatic,
  });
  if (py < box.minY - extra || py > box.maxY + extra) return false;
  const dx = px - wildPos.x;
  const dz = pz - wildPos.z;
  const r = box.radiusXZ + extra;
  return dx * dx + dz * dz <= r * r;
}

/**
 * Synchronized ballistic launch solver for allied squad archers & faction archers:
 * guarantees the EXACT SAME projectile gravity is used to compute the launch vector AND to simulate
 * the projectile in flight so ally arrows land dead-on across ALL 6 eras (including straight Era 5 plasma!).
 */
export function computeNpcProjectileShot(opts: {
  origin: Vec3Like;
  target: Vec3Like;
  eraIndex: number;
  weaponId?: string | null;
  speedOverride?: number;
  spreadRad?: number;
  randA?: number;
  randB?: number;
}): { velocity: Vec3Like; gravity: number; speed: number } {
  const gravity = getProjectileGravityForWeapon(opts.weaponId, opts.eraIndex);
  const eraDefaultSpeeds = [18.6, 22.2, 27.6, 34.8, 46.8, 60.0, 78.0];
  const clampedEra = Math.max(0, Math.min(6, Math.round(opts.eraIndex)));
  const speed = Math.max(16, opts.speedOverride ?? eraDefaultSpeeds[clampedEra]);
  const velocity = computeAimLaunchVelocity(
    opts.origin,
    opts.target,
    speed,
    gravity,
    opts.spreadRad ?? 0.022,
    opts.randA ?? 0.5,
    opts.randB ?? 0.5
  );
  return { velocity, gravity, speed };
}

