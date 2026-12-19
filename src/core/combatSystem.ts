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
  const isCrit = opts.comboStep === 3 || roll < 0.1;
  const critMult = isCrit ? 1.2 : 1.0;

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
  const horizDist = Math.hypot(dx, dz);

  // Estimate flight time for smooth ballistic arc compensation
  const speed = Math.max(12, projectileSpeed);
  const time = Math.max(0.08, Math.min(2.2, horizDist / speed));

  let vx = dx / time;
  let vz = dz / time;
  let vy = (dy + 0.5 * gravity * time * time) / time;

  // Normalize to desired launch speed while preserving ballistic lift
  const mag = Math.hypot(vx, vy, vz) || 1;
  const clampFactor = mag > speed * 1.28 ? (speed * 1.28) / mag : 1;
  vx *= clampFactor;
  vy *= clampFactor;
  vz *= clampFactor;

  // Apply accuracy spread from eye vision + ranged skill
  if (spreadAngleRad > 0.0005) {
    const yawJitter = (randA - 0.5) * 2 * spreadAngleRad;
    const pitchJitter = (randB - 0.5) * 2 * spreadAngleRad * 0.7;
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
