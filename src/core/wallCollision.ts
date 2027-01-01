export interface SolidWallCollider {
  id: string;
  ownerId: string; // 'player' or faction id
  centerX: number;
  centerZ: number;
  halfWidth: number; // along local X (tangent)
  halfDepth: number; // along local Z (radial outward)
  yaw: number; // rotation around Y axis (local +Z = outward)
  hp: number;
  maxHp: number;
  isGate: boolean;
  isOpen: boolean;
  destroyed: boolean;
  isMainHall?: boolean;
  wallHeight?: number;
  jumpable?: boolean;
  /** Era 2+ thick rampart walls & defensive platforms can be stood on and shot from! */
  walkableTop?: boolean;
  /** Overhead walkable bridge spanning above the West Gate (walkable atop walls, passable underneath). */
  isGateBridge?: boolean;
  /** Interior stairs/ramps leading smoothly from courtyard ground (localZ = -halfDepth) up to wallHeight (localZ = +halfDepth). */
  isRamp?: boolean;
  /** Settlement era (0-5): Era 2+ stone/fortified walls resist bare-hand/melee attacks much more than gates. */
  eraIndex?: number;
  /** Fortified/upgraded walls equipped with defensive outward spikes that damage melee attackers. */
  hasSpikes?: boolean;
  /** Decorative/architectural interior house or hearth collider (blocks clipping, ignored by wall siege targeting). */
  isStructure?: boolean;
  /** Seconds elapsed since this wall/gate/hall last took damage (for 30s out-of-combat repair delay). */
  timeSinceDamaged?: number;
  /** Seconds elapsed since this wall/gate/hall was completely destroyed (for 3-minute full rebuild). */
  destroyedElapsed?: number;
}

export interface WallCollisionResult {
  x: number;
  z: number;
  collided: boolean;
  hitWallId: string | null;
}

export const WALL_REPAIR_IDLE_DELAY_SEC = 60; // 1 full minute without attacks or intruders in the city before repair begins
export const WALL_REPAIR_FULL_DURATION_SEC = 120; // 2 minutes to recover 99% HP (linearly faster for lighter damage)
export const WALL_REPAIR_FULL_FRACTION = 0.99;
export const WALL_REBUILD_DURATION_SEC = 180; // 3 minutes of peaceful time to rebuild fully destroyed walls & gates

/**
 * Balanced fortress wall & gate HP across Eras 0–5 and Sub-Stage II:
 * - Gates are exactly 2x weaker than the Main Building (50% of Main Hall HP).
 * - Walls are 60% of Main Hall HP so gates remain the smart breach point without feeling impossibly tanky.
 */
export function computeWallAndGateMaxHp(
  eraIndex: number,
  subStage = 0
): { wallHp: number; gateHp: number } {
  const mainHp = computeMainBuildingMaxHp(eraIndex, subStage);
  return {
    gateHp: Math.round(mainHp * 0.5),
    wallHp: Math.round(mainHp * 0.6),
  };
}

/**
 * Pure wall / gate / main-hall self-repair & 3-minute peaceful rebuild tick:
 * - While the settlement is under attack OR hostile attackers / player are inside the city
 *   (`settlementUnderSiegeOrOccupied === true`): ZERO repair and ZERO rebuild progress!
 * - Damaged (not destroyed): after 60s (1 minute) of uninterrupted peace, heals smoothly at (0.99 * maxHp / 120s),
 *   so 99% damage recovers in 2 minutes and lighter damage heals proportionally faster.
 * - Destroyed: once the city is no longer attacked or occupied, rebuilds gradually over 180s (3 minutes)
 *   when `allowAutoRebuild` is true.
 */
export function tickWallRepairState(
  wall: SolidWallCollider,
  dt: number,
  allowAutoRebuild = true,
  settlementUnderSiegeOrOccupied = false
): { healed: boolean; rebuilt: boolean; rebuildProgress: number } {
  if (wall.isStructure || wall.isRamp || wall.isGateBridge || dt <= 0) {
    return { healed: false, rebuilt: false, rebuildProgress: wall.destroyed ? 0 : 1 };
  }

  if (settlementUnderSiegeOrOccupied) {
    // Pause & reset damage idle timer whenever the city is being attacked or occupied by attackers!
    if (!wall.destroyed) {
      wall.timeSinceDamaged = 0;
    }
    const progress = wall.destroyed
      ? Math.min(1, (wall.destroyedElapsed ?? 0) / WALL_REBUILD_DURATION_SEC)
      : 1;
    return { healed: false, rebuilt: false, rebuildProgress: progress };
  }

  if (wall.destroyed) {
    if (!allowAutoRebuild) return { healed: false, rebuilt: false, rebuildProgress: 0 };
    wall.destroyedElapsed = (wall.destroyedElapsed ?? 0) + dt;
    const progress = Math.min(1, wall.destroyedElapsed / WALL_REBUILD_DURATION_SEC);
    if (wall.destroyedElapsed >= WALL_REBUILD_DURATION_SEC) {
      wall.destroyed = false;
      wall.hp = wall.maxHp;
      wall.destroyedElapsed = 0;
      wall.timeSinceDamaged = 0;
      return { healed: false, rebuilt: true, rebuildProgress: 1 };
    }
    return { healed: false, rebuilt: false, rebuildProgress: progress };
  }

  if (wall.hp >= wall.maxHp) {
    wall.timeSinceDamaged = 0;
    return { healed: false, rebuilt: false, rebuildProgress: 1 };
  }

  wall.timeSinceDamaged = (wall.timeSinceDamaged ?? 0) + dt;
  if (wall.timeSinceDamaged < WALL_REPAIR_IDLE_DELAY_SEC) {
    return { healed: false, rebuilt: false, rebuildProgress: 1 };
  }

  // Proportional rate: 99% of maxHp over 120 seconds (lighter wounds take proportionally less time)
  const healPerSec = (wall.maxHp * WALL_REPAIR_FULL_FRACTION) / WALL_REPAIR_FULL_DURATION_SEC;
  const prevHp = wall.hp;
  wall.hp = Math.min(wall.maxHp, wall.hp + healPerSec * dt);
  return { healed: wall.hp > prevHp + 1e-6, rebuilt: false, rebuildProgress: 1 };
}

/**
 * Main building (Nest Core / Main Hall / Citadel) max HP progression:
 * Fortress-grade 5x durability from Level 0 (4000 HP) scaling +750 HP on every single upgrade level
 * (Era 0 = 4000, Era 0★ = 4750, Era 1 = 5500, ..., Era 5★ = 12250).
 */
export function computeMainBuildingMaxHp(eraIndex: number, subStage = 0): number {
  const safeEra = Math.max(0, Math.floor(eraIndex));
  const upgradeLevel = safeEra * 2 + (subStage ? 1 : 0);
  return 4000 + upgradeLevel * 750;
}

/**
 * Pure siege rule: a settlement's Main Building can ONLY be damaged/destroyed
 * AFTER at least one perimeter wall segment OR the gate has been destroyed!
 * (If the settlement has zero perimeter walls, the hall is considered exposed.)
 */
export function isSettlementPerimeterBreached(
  ownerId: string,
  walls: SolidWallCollider[]
): boolean {
  let perimeterCount = 0;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.ownerId !== ownerId) continue;
    if (w.isMainHall || w.isRamp || w.isStructure || w.isGateBridge) continue;
    perimeterCount++;
    if (w.destroyed) return true;
  }
  return perimeterCount === 0;
}

/**
 * Pure breach-first tactical siege target solver (used by F1/F3 and squad assault AI):
 * - If the target settlement's walls/gate are NOT yet breached: ALWAYS target an intact Gate/Wall FIRST
 *   (preferring the gate for Battering Ram / standard siege, or a specifically clicked wall segment).
 * - The instant ANY wall or gate of that settlement is destroyed: AUTOMATICALLY pivot straight to the Main Hall!
 */
export function resolveSiegePriorityTarget(
  ownerId: string,
  actorX: number,
  actorZ: number,
  walls: SolidWallCollider[],
  opts?: { preferGate?: boolean; preferredWallId?: string | null }
): { stage: 'breach_wall' | 'attack_hall' | 'none'; targetWall: SolidWallCollider | null } {
  const breached = isSettlementPerimeterBreached(ownerId, walls);
  if (breached) {
    const hall = walls.find(
      (w) => w.ownerId === ownerId && w.isMainHall && !w.destroyed && !w.isStructure
    ) ?? null;
    if (hall) {
      return { stage: 'attack_hall', targetWall: hall };
    }
    return { stage: 'none', targetWall: null };
  }

  // Settlement is still sealed -> MUST breach a wall or gate FIRST!
  const intactPerimeter = walls.filter(
    (w) =>
      w.ownerId === ownerId &&
      !w.destroyed &&
      !w.isMainHall &&
      !w.isRamp &&
      !w.isStructure &&
      !w.isGateBridge
  );
  if (intactPerimeter.length === 0) {
    return { stage: 'none', targetWall: null };
  }

  // If the player aimed at a specific intact wall/gate segment, honor it (unless ram strongly prefers the gate)
  if (opts?.preferredWallId) {
    const explicit = intactPerimeter.find((w) => w.id === opts.preferredWallId);
    if (explicit && (!opts.preferGate || explicit.isGate)) {
      return { stage: 'breach_wall', targetWall: explicit };
    }
  }

  if (opts?.preferGate) {
    const gate = intactPerimeter.find((w) => w.isGate);
    if (gate) {
      return { stage: 'breach_wall', targetWall: gate };
    }
  }

  // Prefer the gate slightly (so squads naturally smash the entrance instead of scattering), or nearest damaged/closest wall
  let best: SolidWallCollider = intactPerimeter[0];
  let bestScore = Infinity;
  for (const w of intactPerimeter) {
    const d = Math.hypot(w.centerX - actorX, w.centerZ - actorZ);
    const dmgRatio = w.hp / Math.max(1, w.maxHp);
    const score = d - (w.isGate ? 6.5 : 0) - (1 - dmgRatio) * 14.0;
    if (score < bestScore) {
      bestScore = score;
      best = w;
    }
  }
  return { stage: 'breach_wall', targetWall: best };
}

export interface SettlementPerimeterZone {
  ownerId: string;
  centerX: number;
  centerZ: number;
  wallRadius: number;
  wallHeight: number;
}

/**
 * Pure fortress entry barrier:
 * - Intruders (player & player allies) CANNOT enter a foreign settlement on foot/vehicle — even when the enemy
 *   visually opens its gate for its own defenders — until at least one wall OR the gate is destroyed!
 * - High-altitude flight (clearing wallHeight + 0.55) can still fly over intact walls.
 * - Once ANY wall or the gate is breached (`isSettlementPerimeterBreached === true`), normal wall/gate collisions take over.
 */
export function enforceUnbreachedSettlementPerimeter(
  x: number,
  z: number,
  actorRadius: number,
  actorAltitudeAboveGround: number,
  zones: SettlementPerimeterZone[],
  walls: SolidWallCollider[],
  canEnterIntactSettlement: (ownerId: string) => boolean,
  prevX?: number,
  prevZ?: number
): { x: number; z: number; blocked: boolean; blockedOwnerId: string | null } {
  let outX = x;
  let outZ = z;
  let blocked = false;
  let blockedOwnerId: string | null = null;

  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (canEnterIntactSettlement(zone.ownerId)) continue;
    if (isSettlementPerimeterBreached(zone.ownerId, walls)) continue;
    // Allow expensive winged flight high over intact walls
    if (actorAltitudeAboveGround >= zone.wallHeight + 0.55) continue;

    const minDist = zone.wallRadius + actorRadius + 0.18;
    const dx = outX - zone.centerX;
    const dz = outZ - zone.centerZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      // NEVER fling/eject an actor who is ALREADY inside the city (e.g. landed after flying over walls or fighting inside)!
      if (typeof prevX === 'number' && typeof prevZ === 'number') {
        const prevDist = Math.hypot(prevX - zone.centerX, prevZ - zone.centerZ);
        if (prevDist < zone.wallRadius - 0.55) {
          continue;
        }
      } else if (dist < Math.max(0, zone.wallRadius - 4.2)) {
        continue;
      }

      if (dist > 0.001) {
        const scale = (minDist + 0.04) / dist;
        outX = zone.centerX + dx * scale;
        outZ = zone.centerZ + dz * scale;
      } else {
        outX = zone.centerX - (minDist + 0.04);
        outZ = zone.centerZ;
      }
      blocked = true;
      blockedOwnerId = zone.ownerId;
    }
  }

  return { x: outX, z: outZ, blocked, blockedOwnerId };
}

export const CITY_DEFENSE_TRIGGER_COOLDOWN_SEC = 120;

/**
 * Pure 2-minute city defense trigger: fires once when a city's walls or main hall come under attack,
 * then stays on cooldown for 120s so the player can immediately override squad orders without fighting a loop.
 */
export function tryTriggerCityDefense(
  lastTriggerElapsed: number,
  nowElapsed: number,
  cooldownSec = CITY_DEFENSE_TRIGGER_COOLDOWN_SEC
): {
  triggered: boolean;
  nextLastTriggerElapsed: number;
  cooldownRemaining: number;
} {
  const elapsedSince = nowElapsed - lastTriggerElapsed;
  if (elapsedSince >= cooldownSec) {
    return {
      triggered: true,
      nextLastTriggerElapsed: nowElapsed,
      cooldownRemaining: cooldownSec,
    };
  }
  return {
    triggered: false,
    nextLastTriggerElapsed: lastTriggerElapsed,
    cooldownRemaining: Math.max(0, cooldownSec - elapsedSince),
  };
}

export interface GateWaypointResult {
  x: number;
  z: number;
  routing: boolean;
}

/**
 * Robust 2-stage circular settlement West-Gate router:
 * - Exiting (inside -> outside): clears central obstacles, lines up with inner gate staging lane, then walks cleanly out through the West Gate (-X).
 * - Entering (outside -> inside): orbits smoothly around the outside wall perimeter (never ramming the east/north/south outer wall!) until reaching the West Gate staging zone, then enters cleanly inside.
 */
export function computeSettlementGateWaypoint(
  posX: number,
  posZ: number,
  goalX: number,
  goalZ: number,
  campX: number,
  campZ: number,
  wallRadius: number
): GateWaypointResult {
  const curDx = posX - campX;
  const curDz = posZ - campZ;
  const curDist = Math.hypot(curDx, curDz);
  const goalDist = Math.hypot(goalX - campX, goalZ - campZ);
  const gateX = campX - wallRadius;
  const gateZ = campZ;

  // Exiting settlement (currently inside or on inner perimeter, goal is outside)
  if (curDist < wallRadius + 0.45 && goalDist > wallRadius + 0.45) {
    const inInnerGateLane = Math.abs(posZ - gateZ) < 3.6 && posX < campX - wallRadius * 0.16;
    if (inInnerGateLane) {
      return { x: gateX - 3.2, z: gateZ, routing: true };
    }
    // If directly behind the central hearth/hall on the East side, arc smoothly around center first
    if (posX > campX - 0.5 && Math.abs(posZ - campZ) < 2.2) {
      const side = posZ >= campZ ? 1 : -1;
      return { x: campX - 1.2, z: campZ + side * Math.min(3.2, wallRadius * 0.42), routing: true };
    }
    return { x: campX - Math.max(1.6, wallRadius - 2.4), z: gateZ, routing: true };
  }

  // Entering settlement (currently outside, goal is inside)
  if (curDist > wallRadius - 0.35 && goalDist < wallRadius - 0.4) {
    const inOuterGateCone = Math.abs(posZ - gateZ) < 3.8 && posX < campX - wallRadius * 0.42;
    if (inOuterGateCone) {
      return { x: campX - Math.max(1.3, wallRadius - 2.8), z: gateZ, routing: true };
    }
    // Orbit tangentially around the outside of the circular wall toward angle ±π (West Gate)
    const curAngle = Math.atan2(curDz, curDx);
    const targetAngle = curAngle >= 0 ? Math.PI : -Math.PI;
    const angDiff = targetAngle - curAngle;
    if (Math.abs(angDiff) <= 0.72) {
      return { x: gateX - 2.6, z: gateZ, routing: true };
    }
    const orbitR = wallRadius + 3.0;
    const stepAngle = curAngle + Math.sign(angDiff) * 0.38;
    return {
      x: campX + Math.cos(stepAngle) * orbitR,
      z: campZ + Math.sin(stepAngle) * orbitR,
      routing: true,
    };
  }

  // Both outside, but direct straight-line segment cuts across the circular city wall -> orbit around exterior!
  if (curDist >= wallRadius - 0.1 && goalDist >= wallRadius + 0.4) {
    const segDx = goalX - posX;
    const segDz = goalZ - posZ;
    const segLenSq = segDx * segDx + segDz * segDz;
    if (segLenSq > 1.0) {
      const t = Math.max(0, Math.min(1, ((campX - posX) * segDx + (campZ - posZ) * segDz) / segLenSq));
      const closestX = posX + segDx * t;
      const closestZ = posZ + segDz * t;
      const closestDist = Math.hypot(closestX - campX, closestZ - campZ);
      if (t > 0.04 && t < 0.96 && closestDist < wallRadius + 1.45) {
        const curAngle = Math.atan2(curDz, curDx);
        const goalAngle = Math.atan2(goalZ - campZ, goalX - campX);
        let diff = goalAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const dir = diff >= 0 ? 1 : -1;
        const orbitR = wallRadius + 3.0;
        const stepAngle = curAngle + dir * Math.min(0.38, Math.abs(diff));
        return {
          x: campX + Math.cos(stepAngle) * orbitR,
          z: campZ + Math.sin(stepAngle) * orbitR,
          routing: true,
        };
      }
    }
  }

  return { x: goalX, z: goalZ, routing: false };
}

export interface CircularRingSegmentLayout {
  index: number;
  isGate: boolean;
  isGateFlank: boolean;
  angle: number;
  radialDist: number;
  wx: number;
  wz: number;
  yaw: number;
  width: number;
}

/**
 * Computes a sealed 360-degree circular perimeter wall layout featuring a WIDE, inviting West Gate
 * (~1.68x wider than a standard wall segment) with cleanly trimmed flanking wall segments so allies
 * and players pass effortlessly through the open doorway while enemies remain 100% blocked on all 360°.
 */
export function computeCircularRingLayout(
  wallRadius: number,
  segmentCount: number,
  wallDepth: number
): {
  gateIdx: number;
  gateWidth: number;
  segments: CircularRingSegmentLayout[];
} {
  const gateIdx = Math.floor(segmentCount / 2);
  const dTheta = (Math.PI * 2) / segmentCount;
  const gateHalfSpan = 0.84 * dTheta; // 1.68x wider West Gate opening!
  const flankLeftIdx = (gateIdx - 1 + segmentCount) % segmentCount;
  const flankRightIdx = (gateIdx + 1) % segmentCount;

  const exactChord = 2 * (wallRadius + wallDepth * 0.48) * Math.tan(dTheta * 0.5);
  const standardWidth = exactChord + 0.58;
  // Slightly trim flanking segments on their gate-facing side to widen the clear passage while keeping zero corner gaps
  const flankHalfSpan = Math.max(0.24 * dTheta, 0.75 * dTheta - gateHalfSpan * 0.5);
  const flankWidth = 2 * (wallRadius + wallDepth * 0.48) * Math.tan(flankHalfSpan) + 0.62;
  const gateRadial = wallRadius * Math.cos(gateHalfSpan * 0.55);
  const gateWidth = 2 * (wallRadius + wallDepth * 0.40) * Math.sin(gateHalfSpan) + 0.52;

  const segments: CircularRingSegmentLayout[] = [];
  for (let i = 0; i < segmentCount; i++) {
    const isGate = i === gateIdx;
    const isFlankLeft = i === flankLeftIdx;
    const isFlankRight = i === flankRightIdx;
    const isGateFlank = isFlankLeft || isFlankRight;

    let angle = i * dTheta;
    let radialDist = wallRadius;
    let width = standardWidth;

    if (isGate) {
      angle = Math.PI;
      radialDist = gateRadial;
      width = gateWidth;
    } else if (isFlankLeft) {
      // Spans [π - 1.5*dTheta, π - gateHalfSpan]
      angle = Math.PI - (1.5 * dTheta + gateHalfSpan) * 0.5;
      width = flankWidth;
    } else if (isFlankRight) {
      // Spans [π + gateHalfSpan, π + 1.5*dTheta]
      angle = Math.PI + (1.5 * dTheta + gateHalfSpan) * 0.5;
      width = flankWidth;
    }

    const wx = Math.cos(angle) * radialDist;
    const wz = Math.sin(angle) * radialDist;
    const yaw = -angle + Math.PI / 2;

    segments.push({
      index: i,
      isGate,
      isGateFlank,
      angle,
      radialDist,
      wx,
      wz,
      yaw,
      width,
    });
  }

  return { gateIdx, gateWidth, segments };
}

/**
 * Snaps interior staircase placements strictly to the exact center angle of full-width non-gate wall segments
 * (skipping the West Gate and its trimmed flanking segments) so every staircase plugs dead-center into a solid walkable deck.
 */
export function computeRampSegmentAngles(
  segmentCount: number,
  gateIdx: number,
  rampCount: number
): number[] {
  if (rampCount <= 0 || segmentCount <= 3) return [];
  const used = new Set<number>([
    gateIdx,
    (gateIdx - 1 + segmentCount) % segmentCount,
    (gateIdx + 1) % segmentCount,
  ]);
  const angles: number[] = [];
  const baseStart = rampCount === 2 ? Math.floor(segmentCount * 0.25) : 0;

  for (let r = 0; r < rampCount; r++) {
    let segIdx = (baseStart + Math.round((r * segmentCount) / rampCount)) % segmentCount;
    let tries = 0;
    while (used.has(segIdx) && tries < segmentCount) {
      segIdx = (segIdx + 1) % segmentCount;
      tries++;
    }
    if (!used.has(segIdx)) {
      used.add(segIdx);
      angles.push((segIdx / segmentCount) * Math.PI * 2);
    }
  }
  return angles;
}

/**
 * Computes exact interior ramp dimensions & center position so the top landing overlaps deeply into the circular wall deck.
 */
export function computeInteriorRampGeometry(
  wallRadius: number,
  wallHeight: number,
  wallDepth: number,
  angle: number
): {
  rampLen: number;
  rampWidth: number;
  radialCenter: number;
  lx: number;
  lz: number;
  yaw: number;
} {
  const rampLen = Math.max(3.6, wallHeight * 1.48);
  const rampWidth = 2.25;
  // Place top landing flush with the inner wall edge + overlap deep into the wall deck
  const radialCenter = wallRadius - wallDepth * 0.48 - rampLen * 0.5 + 0.85;
  const lx = Math.cos(angle) * radialCenter;
  const lz = Math.sin(angle) * radialCenter;
  const yaw = -angle + Math.PI / 2;
  return { rampLen, rampWidth, radialCenter, lx, lz, yaw };
}

/**
 * Pure siege damage rule:
 * - Stone+ walls (Era 2+) have strong masonry armor against normal attacks (slow to break by hand).
 * - Gates are vulnerable to normal attacks (easier than stone walls) and shatter dramatically faster against a Battering Ram!
 */
export function computeWallSiegeDamage(
  rawDamage: number,
  wall: Pick<SolidWallCollider, 'isGate' | 'eraIndex' | 'isMainHall'>,
  isBatteringRam = false
): number {
  const base = Math.max(1, rawDamage);
  const era = wall.eraIndex ?? 0;
  if (isBatteringRam) {
    if (wall.isGate) return Math.max(25, Math.round(base * 4.5));
    if (wall.isMainHall) return Math.max(12, Math.round(base * 1.35));
    return Math.max(10, Math.round(base * 1.45));
  }
  if (wall.isGate) {
    // Gates are noticeably easier to break than thick stone walls
    return Math.max(4, Math.round(base * 1.35));
  }
  if (wall.isMainHall) {
    return Math.max(3, Math.round(base * (era >= 2 ? 0.55 : 0.9)));
  }
  if (era >= 3) {
    // Fortified walls are sturdier than gates while remaining realistically breakable during sieges
    return Math.max(3, Math.round(base * 0.38));
  }
  if (era === 2) {
    // Stone village walls take steady siege effort by hand
    return Math.max(3, Math.round(base * 0.5));
  }
  return Math.max(3, Math.round(base * 0.9));
}

/**
 * Computes the highest walkable rampart wall deck or stair/ramp surface height under (x, z)
 * that an actor at `currentY` can smoothly step onto or remain standing on.
 */
export function getWalkableSurfaceHeightAt(
  x: number,
  z: number,
  groundY: number,
  currentY: number,
  walls: SolidWallCollider[],
  stepUpTolerance = 1.15
): { surfaceY: number; onRampart: boolean } {
  let bestY = groundY;
  let onRampart = false;

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.destroyed) continue;
    if (!w.walkableTop && !w.isRamp) continue;

    const dx = x - w.centerX;
    const dz = z - w.centerZ;
    // Generous tangential & radial overlap pad seals every circular wall joint and stair-to-deck seam!
    const pad = w.isRamp ? 0.52 : 0.68;
    const maxR = Math.hypot(w.halfWidth + pad, w.halfDepth + pad) + 0.45;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    // Exact inverse of Three.js Y-rotation: world = (lx*cos + lz*sin, -lx*sin + lz*cos)
    const c = Math.cos(w.yaw);
    const s = Math.sin(w.yaw);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;

    if (Math.abs(localX) > w.halfWidth + pad || Math.abs(localZ) > w.halfDepth + pad) {
      continue;
    }

    const h = w.wallHeight ?? 2.6;
    if (w.isRamp) {
      // Smooth linear climb from inner bottom (localZ = -halfDepth) up to a flat top landing zone near localZ = +halfDepth
      const topLandingSpan = Math.min(1.25, w.halfDepth * 0.45);
      const climbSpan = Math.max(0.5, 2 * w.halfDepth - topLandingSpan);
      const t = Math.max(0, Math.min(1, (localZ + w.halfDepth) / climbSpan));
      const rampY = groundY + t * h;
      if (currentY >= rampY - stepUpTolerance) {
        if (rampY > bestY) {
          bestY = rampY;
          onRampart = true;
        }
      }
    } else if (w.walkableTop) {
      const topY = groundY + h;
      // Allow stepping smoothly onto the rampart deck from stairs, neighboring wall segments, or jumping
      const deckStepTolerance = Math.max(1.08, stepUpTolerance);
      if (currentY >= topY - deckStepTolerance) {
        if (topY > bestY) {
          bestY = topY;
          onRampart = true;
        }
      }
    }
  }

  return { surfaceY: bestY, onRampart };
}

/**
 * Resolves 2D circle vs oriented bounding box (OBB) collision for solid settlement walls, closed gates & main halls.
 * - Low Era 0-1 jumpable walls can be cleared when actorAltitudeAboveGround clears wallHeight.
 * - Era 2+ thick walkable ramparts allow actors already near/atop the wall deck (e.g. exiting stairs) to step onto the perimeter seamlessly.
 * - Interior ramps & overhead gatehouse bridges never block ground movement horizontally.
 */
export function resolveWallsCollision(
  x: number,
  z: number,
  actorRadius: number,
  walls: SolidWallCollider[],
  canPassOwnerGates: (ownerId: string) => boolean,
  actorAltitudeAboveGround = 0
): WallCollisionResult {
  let outX = x;
  let outZ = z;
  let collided = false;
  let hitWallId: string | null = null;

  // 3 iterative passes guarantee corners where two wall segments meet can NEVER leak an actor through!
  for (let pass = 0; pass < 3; pass++) {
    let passCollided = false;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.destroyed) continue;
      if (w.isRamp || w.isGateBridge) continue;
      // Intact gates are passable straight through ONLY for their own town's NPCs & allies;
      // enemies stay strictly blocked even when an owner opens/walks through the gate!
      if (w.isGate && canPassOwnerGates(w.ownerId)) continue;
      if (w.jumpable && actorAltitudeAboveGround >= (w.wallHeight ?? 1.25) - 0.25) continue;
      // Must be strictly below getWalkableSurfaceHeightAt deckStepTolerance so stairs NEVER push players back at the top step!
      if (w.walkableTop && actorAltitudeAboveGround >= (w.wallHeight ?? 2.6) - 1.22) continue;

      // Quick bounding radius reject
      const dx = outX - w.centerX;
      const dz = outZ - w.centerZ;
      const maxR = Math.hypot(w.halfWidth, w.halfDepth) + actorRadius + 0.5;
      if (dx * dx + dz * dz > maxR * maxR) continue;

      // Transform actor center into wall local space (exact inverse of Three.js rotation.y = w.yaw)
      const c = Math.cos(w.yaw);
      const s = Math.sin(w.yaw);
      const localX = dx * c - dz * s;
      const localZ = dx * s + dz * c;

      // Closest point on OBB to actor
      const clampedX = Math.max(-w.halfWidth, Math.min(w.halfWidth, localX));
      const clampedZ = Math.max(-w.halfDepth, Math.min(w.halfDepth, localZ));

      const diffX = localX - clampedX;
      const diffZ = localZ - clampedZ;
      const distSq = diffX * diffX + diffZ * diffZ;

      if (distSq < actorRadius * actorRadius) {
        let pushLocalX = 0;
        let pushLocalZ = 0;

        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const pen = actorRadius - dist;
          pushLocalX = (diffX / dist) * pen;
          pushLocalZ = (diffZ / dist) * pen;
        } else {
          // Center is inside the box: push out radially (along Z) first so actors can never tunnel inward/outward
          const penX = w.halfWidth - Math.abs(localX) + actorRadius;
          const penZ = w.halfDepth - Math.abs(localZ) + actorRadius;
          if (penZ <= penX + 0.35) {
            pushLocalZ = localZ >= 0 ? penZ : -penZ;
          } else {
            pushLocalX = localX >= 0 ? penX : -penX;
          }
        }

        // Rotate push vector back to world space using Three.js rotation.y = w.yaw
        outX += pushLocalX * c + pushLocalZ * s;
        outZ += -pushLocalX * s + pushLocalZ * c;
        collided = true;
        passCollided = true;
        if (!hitWallId || w.isGate) hitWallId = w.id;
      }
    }
    if (!passCollided) break;
  }

  return { x: outX, z: outZ, collided, hitWallId };
}

/**
 * Finds the closest intact wall/gate within melee/projectile impact distance (ignores walkable stairs & gate bridges).
 */
export function findClosestWallAtPoint(
  x: number,
  z: number,
  radius: number,
  walls: SolidWallCollider[],
  ignoreOwnerId?: string
): SolidWallCollider | null {
  let best: SolidWallCollider | null = null;
  let bestDistSq = Infinity;

  for (const w of walls) {
    if (w.destroyed || w.isRamp || w.isStructure || w.isGateBridge) continue;
    if (ignoreOwnerId && w.ownerId === ignoreOwnerId) continue;

    const dx = x - w.centerX;
    const dz = z - w.centerZ;
    const c = Math.cos(w.yaw);
    const s = Math.sin(w.yaw);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;

    const clampedX = Math.max(-w.halfWidth, Math.min(w.halfWidth, localX));
    const clampedZ = Math.max(-w.halfDepth, Math.min(w.halfDepth, localZ));
    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    const dSq = diffX * diffX + diffZ * diffZ;

    if (dSq <= radius * radius && dSq < bestDistSq) {
      bestDistSq = dSq;
      best = w;
    }
  }

  return best;
}

/**
 * Exact 2D distance from a world point (x, z) to the nearest point on a wall/gate/hall OBB surface.
 * Eliminates the classic wide-gate bug where measuring distance to centerX/centerZ leaves melee
 * enemies colliding with the wall face while thinking they are still out of attack range!
 */
export function distancePointToWallSurface2D(
  x: number,
  z: number,
  wall: Pick<SolidWallCollider, 'centerX' | 'centerZ' | 'halfWidth' | 'halfDepth' | 'yaw'>
): { dist: number; nearestX: number; nearestZ: number } {
  const dx = x - wall.centerX;
  const dz = z - wall.centerZ;
  const c = Math.cos(wall.yaw);
  const s = Math.sin(wall.yaw);
  const localX = dx * c - dz * s;
  const localZ = dx * s + dz * c;

  const clampedX = Math.max(-wall.halfWidth, Math.min(wall.halfWidth, localX));
  const clampedZ = Math.max(-wall.halfDepth, Math.min(wall.halfDepth, localZ));
  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const dist = Math.hypot(diffX, diffZ);

  // Rotate clamped local point back to world coordinates (inverse of above rotation)
  const nearestX = wall.centerX + clampedX * c + clampedZ * s;
  const nearestZ = wall.centerZ - clampedX * s + clampedZ * c;
  return { dist, nearestX, nearestZ };
}

/**
 * Exact 2D slab-intersection test checking whether the straight line segment (ax, az) -> (bx, bz)
 * is blocked by any intact perimeter wall or gate (optionally filtered to a single settlement ownerId).
 */
export function isSegmentBlockedByIntactWall(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  walls: readonly SolidWallCollider[],
  ownerFilter?: string,
  margin = 0.15
): boolean {
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.destroyed || w.isMainHall || w.isRamp || w.isStructure || w.isGateBridge) continue;
    if (ownerFilter && w.ownerId !== ownerFilter) continue;

    const c = Math.cos(w.yaw);
    const s = Math.sin(w.yaw);

    const adx = ax - w.centerX;
    const adz = az - w.centerZ;
    const alx = adx * c - adz * s;
    const alz = adx * s + adz * c;

    const bdx = bx - w.centerX;
    const bdz = bz - w.centerZ;
    const blx = bdx * c - bdz * s;
    const blz = bdx * s + bdz * c;

    const minX = -w.halfWidth - margin;
    const maxX = w.halfWidth + margin;
    const minZ = -w.halfDepth - margin;
    const maxZ = w.halfDepth + margin;

    const dirX = blx - alx;
    const dirZ = blz - alz;

    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dirX) < 1e-6) {
      if (alx < minX || alx > maxX) continue;
    } else {
      const invX = 1 / dirX;
      let t1 = (minX - alx) * invX;
      let t2 = (maxX - alx) * invX;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dirZ) < 1e-6) {
      if (alz < minZ || alz > maxZ) continue;
    } else {
      const invZ = 1 / dirZ;
      let t1 = (minZ - alz) * invZ;
      let t2 = (maxZ - alz) * invZ;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMax >= 0 && tMin <= 1) {
      return true;
    }
  }
  return false;
}

export interface SeparableActor2D {
  x: number;
  z: number;
  radius: number;
  immovable?: boolean;
}

/**
 * Resolves overlapping 2D circular hitboxes between allies, enemies, and the player
 * so creatures NEVER stack into a single point and must walk around one another.
 */
export function separateActors2D(actors: SeparableActor2D[], passes = 2): number {
  let separations = 0;
  const n = actors.length;
  if (n < 2) return 0;

  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      const a = actors[i];
      for (let j = i + 1; j < n; j++) {
        const b = actors[j];
        if (a.immovable && b.immovable) continue;
        const minDist = a.radius + b.radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        let dist = Math.sqrt(distSq);
        if (dist < 1e-4) {
          const angle = ((i * 7 + j * 13) % 16) * (Math.PI / 8);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          dist = 0;
        } else {
          dx /= dist;
          dz /= dist;
        }
        const overlap = minDist - dist;
        if (a.immovable) {
          b.x += dx * overlap;
          b.z += dz * overlap;
        } else if (b.immovable) {
          a.x -= dx * overlap;
          a.z -= dz * overlap;
        } else {
          const half = overlap * 0.5;
          a.x -= dx * half;
          a.z -= dz * half;
          b.x += dx * half;
          b.z += dz * half;
        }
        separations++;
      }
    }
  }
  return separations;
}
