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
  /** Interior stairs/ramps leading smoothly from courtyard ground (localZ = -halfDepth) up to wallHeight (localZ = +halfDepth). */
  isRamp?: boolean;
  /** Settlement era (0-5): Era 2+ stone/fortified walls resist bare-hand/melee attacks much more than gates. */
  eraIndex?: number;
  /** Fortified/upgraded walls equipped with defensive outward spikes that damage melee attackers. */
  hasSpikes?: boolean;
  /** Decorative/architectural interior house or hearth collider (blocks clipping, ignored by wall siege targeting). */
  isStructure?: boolean;
}

export interface WallCollisionResult {
  x: number;
  z: number;
  collided: boolean;
  hitWallId: string | null;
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
    // Thick fortified/citadel walls are very tough against hand weapons
    return Math.max(2, Math.round(base * 0.18));
  }
  if (era === 2) {
    // Stone village walls take long to break by hand
    return Math.max(2, Math.round(base * 0.28));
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
  stepUpTolerance = 1.05
): { surfaceY: number; onRampart: boolean } {
  let bestY = groundY;
  let onRampart = false;

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.destroyed) continue;
    if (!w.walkableTop && !w.isRamp) continue;

    const dx = x - w.centerX;
    const dz = z - w.centerZ;
    const pad = w.isRamp ? 0.35 : 0.42;
    const maxR = Math.hypot(w.halfWidth + pad, w.halfDepth + pad) + 0.4;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    const c = Math.cos(-w.yaw);
    const s = Math.sin(-w.yaw);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;

    if (Math.abs(localX) > w.halfWidth + pad || Math.abs(localZ) > w.halfDepth + pad) {
      continue;
    }

    const h = w.wallHeight ?? 2.6;
    if (w.isRamp) {
      // Smooth linear climb from inner bottom (localZ = -halfDepth) to wall deck (localZ = +halfDepth)
      const t = Math.max(0, Math.min(1, (localZ + w.halfDepth) / Math.max(0.2, 2 * w.halfDepth)));
      const rampY = groundY + t * h;
      if (currentY >= rampY - stepUpTolerance) {
        if (rampY > bestY) {
          bestY = rampY;
          onRampart = true;
        }
      }
    } else if (w.walkableTop) {
      const topY = groundY + h;
      // Allow stepping onto the rampart top from stairs, neighboring segments, or jumping
      if (currentY >= topY - 0.92) {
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
 * - Era 2+ thick walkable ramparts allow actors already atop the wall to walk freely around the perimeter.
 * - Interior ramps are always walkable (never block horizontally).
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
      if (w.isRamp) continue;
      // Intact gates are passable straight through ONLY for their own town's NPCs & allies;
      // enemies stay strictly blocked even when an owner opens/walks through the gate!
      if (w.isGate && canPassOwnerGates(w.ownerId)) continue;
      if (w.jumpable && actorAltitudeAboveGround >= (w.wallHeight ?? 1.25) - 0.22) continue;
      if (w.walkableTop && actorAltitudeAboveGround >= (w.wallHeight ?? 2.6) - 0.72) continue;

      // Quick bounding radius reject
      const dx = outX - w.centerX;
      const dz = outZ - w.centerZ;
      const maxR = Math.hypot(w.halfWidth, w.halfDepth) + actorRadius + 0.5;
      if (dx * dx + dz * dz > maxR * maxR) continue;

      // Transform actor center into wall local space (rotate by -yaw)
      const c = Math.cos(-w.yaw);
      const s = Math.sin(-w.yaw);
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

        // Rotate push vector back to world space (+yaw)
        const cw = Math.cos(w.yaw);
        const sw = Math.sin(w.yaw);
        outX += pushLocalX * cw - pushLocalZ * sw;
        outZ += pushLocalX * sw + pushLocalZ * cw;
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
 * Finds the closest intact wall/gate within melee/projectile impact distance (ignores walkable stairs).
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
    if (w.destroyed || w.isRamp || w.isStructure) continue;
    if (ignoreOwnerId && w.ownerId === ignoreOwnerId) continue;

    const dx = x - w.centerX;
    const dz = z - w.centerZ;
    const c = Math.cos(-w.yaw);
    const s = Math.sin(-w.yaw);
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
