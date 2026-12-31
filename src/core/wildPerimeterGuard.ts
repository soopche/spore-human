export interface PlayerCityExclusionZone {
  centerX: number;
  centerZ: number;
  /** Safe outer exclusion radius (outer wall face + ~2.5m buffer) */
  radius: number;
}

export const WILD_CITY_PERIMETER_BUFFER_M = 2.5;

/**
 * Fast 2D squared-distance check: returns true if point (x, z) lies inside any human-controlled city zone.
 */
export function isPointInsidePlayerCity(
  x: number,
  z: number,
  zones: readonly PlayerCityExclusionZone[],
  extraPad = 0
): boolean {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    const r = zone.radius + extraPad;
    const dx = x - zone.centerX;
    const dz = z - zone.centerZ;
    if (dx * dx + dz * dz < r * r) {
      return true;
    }
  }
  return false;
}

/**
 * Fast 60 FPS 2D perimeter repulsion for wild/neutral fauna (both ground and flying):
 * - If a wild mob crosses inside any player city perimeter, pushes it rigidly outward along the normal,
 *   flips any inward velocity outward, and turns its yaw outward away from the walls.
 */
export function pushWildOutOfPlayerCities(
  x: number,
  z: number,
  vx: number,
  vz: number,
  yaw: number,
  zones: readonly PlayerCityExclusionZone[],
  actorRadius = 0
): {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pushed: boolean;
} {
  let outX = x;
  let outZ = z;
  let outVx = vx;
  let outVz = vz;
  let outYaw = yaw;
  let pushed = false;

  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    const minR = zone.radius + Math.max(0, actorRadius);
    const dx = outX - zone.centerX;
    const dz = outZ - zone.centerZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < minR * minR) {
      let nx: number;
      let nz: number;
      if (distSq > 1e-6) {
        const invDist = 1 / Math.sqrt(distSq);
        nx = dx * invDist;
        nz = dz * invDist;
      } else {
        nx = 1;
        nz = 0;
      }
      const targetR = minR + 0.15;
      outX = zone.centerX + nx * targetR;
      outZ = zone.centerZ + nz * targetR;

      // Flip any inward velocity strictly outward so the mob immediately steers away
      const vDotN = outVx * nx + outVz * nz;
      if (vDotN < 0) {
        outVx -= 2 * vDotN * nx;
        outVz -= 2 * vDotN * nz;
      }
      outYaw = Math.atan2(nx, nz);
      pushed = true;
    }
  }

  return {
    x: outX,
    z: outZ,
    vx: outVx,
    vz: outVz,
    yaw: outYaw,
    pushed,
  };
}

/**
 * Ensures a wild mob spawn/respawn point never falls inside a human-controlled city perimeter.
 */
export function clampWildSpawnOutsidePlayerCities(
  x: number,
  z: number,
  zones: readonly PlayerCityExclusionZone[],
  extraMargin = 3.0
): { x: number; z: number; moved: boolean } {
  let outX = x;
  let outZ = z;
  let moved = false;

  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    const minR = zone.radius + Math.max(0, extraMargin);
    const dx = outX - zone.centerX;
    const dz = outZ - zone.centerZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < minR * minR) {
      let nx: number;
      let nz: number;
      if (distSq > 1e-6) {
        const invDist = 1 / Math.sqrt(distSq);
        nx = dx * invDist;
        nz = dz * invDist;
      } else {
        nx = 1;
        nz = 0;
      }
      outX = zone.centerX + nx * (minR + 0.5);
      outZ = zone.centerZ + nz * (minR + 0.5);
      moved = true;
    }
  }

  return { x: outX, z: outZ, moved };
}
