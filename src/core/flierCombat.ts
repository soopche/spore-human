/**
 * Pure 2D (XZ) flying-unit combat geometry, smooth circling/swooping kinematics,
 * and anti-freeze watchdog shared by allied Fliers, winged faction warriors, and wild sky hunters.
 *
 * Guarantees:
 * - Horizontal XZ distance is always used for stop/attack thresholds (never inflated by flight altitude).
 * - `stopDistance <= attackRange * 0.85` so fliers never stall in a dead zone just outside attack reach.
 * - Zero per-frame object allocations in hot combat loops via out-param velocity solver.
 * - If a flier with an active target fails to attack and barely moves for > 1.5s, the watchdog
 *   resets stuck attack timers and applies a lateral strafe nudge to break any stalemate.
 */

export const FLIER_STALL_TIMEOUT_SEC = 1.5;

export interface FlierRangeSpec {
  stopDistance: number;
  attackRange: number;
  orbitMinDist: number;
  orbitMaxDist: number;
}

export function computeFlierCombatRangeSpec(
  mode: 'ranged' | 'melee',
  attackRange: number
): FlierRangeSpec {
  const safeRange = Math.max(1.8, attackRange);
  const maxAllowedStop = safeRange * 0.85;
  if (mode === 'ranged') {
    const stopDistance = Math.min(maxAllowedStop, Math.max(4.0, safeRange * 0.76));
    return {
      stopDistance,
      attackRange: safeRange,
      orbitMinDist: Math.max(3.2, stopDistance * 0.72),
      orbitMaxDist: maxAllowedStop,
    };
  }
  const stopDistance = Math.min(maxAllowedStop, Math.max(1.35, safeRange * 0.74));
  return {
    stopDistance,
    attackRange: safeRange,
    orbitMinDist: Math.max(0.9, stopDistance * 0.55),
    orbitMaxDist: maxAllowedStop,
  };
}

export interface FlierWatchdogState {
  stallTimer: number;
  lastX: number;
  lastZ: number;
  strafeSign: -1 | 1;
  nudgeTimer: number;
}

export function createFlierWatchdogState(
  x: number,
  z: number,
  seed = 0
): FlierWatchdogState {
  return {
    stallTimer: 0,
    lastX: x,
    lastZ: z,
    strafeSign: Math.abs(Math.floor(seed)) % 2 === 0 ? 1 : -1,
    nudgeTimer: 0,
  };
}

export interface FlierWatchdogResult {
  unstuckTriggered: boolean;
  resetAttackCd: boolean;
  strafeSign: -1 | 1;
  nudgeActive: boolean;
}

/**
 * Monitors a flying unit with an active combat target.
 * If the unit has not attacked AND has displaced less than 0.35m horizontally over > 1.5s,
 * forces an anti-freeze recovery: flips orbit direction, activates a 0.7s lateral nudge,
 * and signals the caller to clear any stalled attack cooldown.
 */
export function stepFlierWatchdog(
  state: FlierWatchdogState,
  params: {
    posX: number;
    posZ: number;
    hasTarget: boolean;
    attackedThisTick: boolean;
    dt: number;
  }
): FlierWatchdogResult {
  const { posX, posZ, hasTarget, attackedThisTick, dt } = params;
  if (state.nudgeTimer > 0) {
    state.nudgeTimer = Math.max(0, state.nudgeTimer - dt);
  }

  if (!hasTarget || attackedThisTick) {
    state.stallTimer = 0;
    state.lastX = posX;
    state.lastZ = posZ;
    return {
      unstuckTriggered: false,
      resetAttackCd: false,
      strafeSign: state.strafeSign,
      nudgeActive: state.nudgeTimer > 0,
    };
  }

  const moved2D = Math.hypot(posX - state.lastX, posZ - state.lastZ);
  if (moved2D >= 0.35) {
    state.stallTimer = 0;
    state.lastX = posX;
    state.lastZ = posZ;
    return {
      unstuckTriggered: false,
      resetAttackCd: false,
      strafeSign: state.strafeSign,
      nudgeActive: state.nudgeTimer > 0,
    };
  }

  state.stallTimer += dt;
  if (state.stallTimer >= FLIER_STALL_TIMEOUT_SEC) {
    state.stallTimer = 0;
    state.lastX = posX;
    state.lastZ = posZ;
    state.strafeSign = state.strafeSign === 1 ? -1 : 1;
    state.nudgeTimer = 0.7;
    return {
      unstuckTriggered: true,
      resetAttackCd: true,
      strafeSign: state.strafeSign,
      nudgeActive: true,
    };
  }

  return {
    unstuckTriggered: false,
    resetAttackCd: false,
    strafeSign: state.strafeSign,
    nudgeActive: state.nudgeTimer > 0,
  };
}

export interface FlierMoveOutput2D {
  vx: number;
  vz: number;
  dist2D: number;
  inAttackRange: boolean;
  isOrbiting: boolean;
}

/**
 * Zero-allocation 2D (XZ) aerial combat steering:
 * - Closes smoothly when beyond `stopDistance` (with optional lateral nudge if recovering from stall).
 * - Circles/strafes smoothly around the target when in combat sweet spot so fliers never hover motionless.
 * - Gently maintains standoff distance for ranged fliers if target rushes underneath.
 */
export function computeFlierCombatMove2D(
  out: FlierMoveOutput2D,
  params: {
    posX: number;
    posZ: number;
    targetX: number;
    targetZ: number;
    spec: FlierRangeSpec;
    speed: number;
    strafeSign: -1 | 1;
    nudgeActive: boolean;
    mode: 'ranged' | 'melee';
  }
): void {
  const { posX, posZ, targetX, targetZ, spec, speed, strafeSign, nudgeActive, mode } = params;
  const dx = targetX - posX;
  const dz = targetZ - posZ;
  const dist2D = Math.hypot(dx, dz);

  out.dist2D = dist2D;
  out.inAttackRange = dist2D <= spec.attackRange;
  out.isOrbiting = false;

  const invD = dist2D > 1e-4 ? 1 / dist2D : 0;
  const toX = dist2D > 1e-4 ? dx * invD : 1;
  const toZ = dist2D > 1e-4 ? dz * invD : 0;
  // Tangent perpendicular to target direction
  const tangX = -toZ * strafeSign;
  const tangZ = toX * strafeSign;

  if (dist2D > spec.stopDistance) {
    // Closing in on target (add lateral strafe component if recovering from a stall or ranged approach)
    const tangWeight = nudgeActive ? 0.55 : mode === 'ranged' ? 0.16 : 0.1;
    let mx = toX + tangX * tangWeight;
    let mz = toZ + tangZ * tangWeight;
    const mLen = Math.hypot(mx, mz) || 1;
    mx /= mLen;
    mz /= mLen;
    out.vx = mx * speed;
    out.vz = mz * speed;
    return;
  }

  if (mode === 'ranged' && dist2D < spec.orbitMinDist) {
    // Target is right underneath a ranged flier: kite back while orbiting laterally
    let mx = -toX * 0.55 + tangX * 0.85;
    let mz = -toZ * 0.55 + tangZ * 0.85;
    const mLen = Math.hypot(mx, mz) || 1;
    mx /= mLen;
    mz /= mLen;
    out.vx = mx * speed * 0.78;
    out.vz = mz * speed * 0.78;
    out.isOrbiting = true;
    return;
  }

  // Inside combat sweet spot: smoothly circle/strafe around the target!
  const orbitFactor = nudgeActive ? 0.88 : mode === 'ranged' ? 0.56 : 0.42;
  // Gentle radial spring keeps distance centered near stopDistance * 0.88
  const desiredR = mode === 'ranged' ? spec.stopDistance * 0.9 : spec.stopDistance * 0.82;
  const radialPull = Math.max(-0.35, Math.min(0.35, (dist2D - desiredR) * 0.25));
  let mx = tangX + toX * radialPull;
  let mz = tangZ + toZ * radialPull;
  const mLen = Math.hypot(mx, mz) || 1;
  mx /= mLen;
  mz /= mLen;
  out.vx = mx * speed * orbitFactor;
  out.vz = mz * speed * orbitFactor;
  out.isOrbiting = true;
}
