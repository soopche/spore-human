export const PLAYER_RESPAWN_DURATION_SEC = 30;
export const FREE_CAM_MIN_SPEED = 14;
export const FREE_CAM_MAX_SPEED = 78;
export const FREE_CAM_DEFAULT_SPEED = 36;
export const FREE_CAM_MAX_HEIGHT = 115;

export interface Vec3Coords {
  x: number;
  y: number;
  z: number;
}

export interface SavedCameraSnapshot {
  camYaw: number;
  camPitch: number;
  camDist: number;
  reconCamActive: boolean;
}

export interface FreeCameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
}

export interface PlayerRespawnState {
  active: boolean;
  remainingSec: number;
  totalSec: number;
  deathPos: Vec3Coords;
  savedCamera: SavedCameraSnapshot;
  freeCam: FreeCameraPose;
}

export function createInactiveRespawnState(): PlayerRespawnState {
  return {
    active: false,
    remainingSec: 0,
    totalSec: PLAYER_RESPAWN_DURATION_SEC,
    deathPos: { x: 0, y: 0, z: 0 },
    savedCamera: {
      camYaw: -1.12,
      camPitch: 0.24,
      camDist: 8.6,
      reconCamActive: false,
    },
    freeCam: {
      x: 0,
      y: 12,
      z: 0,
      yaw: -1.12,
      pitch: 0.35,
      speed: FREE_CAM_DEFAULT_SPEED,
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Transitions the player into the 30-second live-world respawn wait:
 * - Snapshots exact pre-death camera parameters (yaw, pitch, dist, top-down mode)
 * - Initializes the free-roam spectator camera right above the current camera view
 */
export function enterPlayerRespawnMode(opts: {
  deathPos: Vec3Coords;
  camPos: Vec3Coords;
  camYaw: number;
  camPitch: number;
  camDist: number;
  reconCamActive: boolean;
  groundYAtCam: number;
  waterLevel?: number;
  durationSec?: number;
}): PlayerRespawnState {
  const waterLevel = opts.waterLevel ?? 0;
  const totalSec = Math.max(1, opts.durationSec ?? PLAYER_RESPAWN_DURATION_SEC);
  const startY = clamp(
    Math.max(opts.groundYAtCam + 4.5, waterLevel + 4.0, opts.camPos.y + 3.2),
    waterLevel + 2.5,
    FREE_CAM_MAX_HEIGHT
  );
  return {
    active: true,
    remainingSec: totalSec,
    totalSec,
    deathPos: { x: opts.deathPos.x, y: opts.deathPos.y, z: opts.deathPos.z },
    savedCamera: {
      camYaw: opts.camYaw,
      camPitch: opts.camPitch,
      camDist: opts.camDist,
      reconCamActive: opts.reconCamActive,
    },
    freeCam: {
      x: opts.camPos.x,
      y: startY,
      z: opts.camPos.z,
      yaw: opts.camYaw,
      pitch: clamp(Math.max(0.32, opts.camPitch + 0.12), -0.65, 1.28),
      speed: FREE_CAM_DEFAULT_SPEED,
    },
  };
}

/**
 * Advances the free-roam aerial spectator camera during the 30s respawn wait.
 * WASD flies along camera heading, Space ascends, Shift/Ctrl descends, safely clamped
 * above terrain/water and within the island perimeter.
 */
export function stepSpectatorFreeCamera(
  freeCam: FreeCameraPose,
  input: {
    moveForward: number;
    moveRight: number;
    moveUp: number;
    dt: number;
    worldRadius?: number;
    sampleGroundY: (x: number, z: number) => number;
    waterLevel?: number;
  }
): FreeCameraPose {
  const dt = Math.max(0, Math.min(0.15, input.dt));
  const worldRadius = input.worldRadius ?? 255;
  const waterLevel = input.waterLevel ?? 0;

  const cosPitch = Math.cos(freeCam.pitch);
  const fwdX = -Math.sin(freeCam.yaw) * cosPitch;
  const fwdY = -Math.sin(freeCam.pitch);
  const fwdZ = -Math.cos(freeCam.yaw) * cosPitch;

  const rightX = Math.cos(freeCam.yaw);
  const rightZ = -Math.sin(freeCam.yaw);

  let vx = fwdX * input.moveForward + rightX * input.moveRight;
  let vy = fwdY * input.moveForward + input.moveUp * 0.85;
  let vz = fwdZ * input.moveForward + rightZ * input.moveRight;

  const len = Math.hypot(vx, vy, vz);
  if (len > 1) {
    vx /= len;
    vy /= len;
    vz /= len;
  }

  let nx = freeCam.x + vx * freeCam.speed * dt;
  let nz = freeCam.z + vz * freeCam.speed * dt;
  const radial = Math.hypot(nx, nz);
  if (radial > worldRadius) {
    const s = worldRadius / radial;
    nx *= s;
    nz *= s;
  }

  const gy = input.sampleGroundY(nx, nz);
  const minY = Math.max(gy + 2.2, waterLevel + 1.8);
  const ny = clamp(freeCam.y + vy * freeCam.speed * dt, minY, FREE_CAM_MAX_HEIGHT);

  return {
    ...freeCam,
    x: nx,
    y: ny,
    z: nz,
  };
}

/**
 * Adjusts spectator free-camera flight speed from mouse wheel delta.
 */
export function adjustSpectatorCameraSpeed(currentSpeed: number, wheelDeltaY: number): number {
  const factor = wheelDeltaY < 0 ? 1.12 : 0.89;
  return clamp(Math.round(currentSpeed * factor * 10) / 10, FREE_CAM_MIN_SPEED, FREE_CAM_MAX_SPEED);
}

/**
 * Repositions the free spectator camera cleanly overlooking a target point (e.g. home camp [H]).
 */
export function jumpFreeCameraToTarget(
  freeCam: FreeCameraPose,
  targetX: number,
  targetZ: number,
  sampleGroundY: (x: number, z: number) => number,
  waterLevel = 0
): FreeCameraPose {
  const camX = targetX - 20;
  const camZ = targetZ + 16;
  const gy = sampleGroundY(camX, camZ);
  const camY = clamp(Math.max(gy + 16, waterLevel + 16), waterLevel + 6, FREE_CAM_MAX_HEIGHT);
  // Look straight toward (targetX, targetZ)
  const yaw = Math.atan2(camX - targetX, camZ - targetZ);
  return {
    ...freeCam,
    x: camX,
    y: camY,
    z: camZ,
    yaw,
    pitch: 0.56,
  };
}

/**
 * Computes the forward look-target point along the free spectator camera ray.
 */
export function computeFreeCameraLookPoint(freeCam: FreeCameraPose, dist = 30): Vec3Coords {
  const cosPitch = Math.cos(freeCam.pitch);
  return {
    x: freeCam.x - Math.sin(freeCam.yaw) * cosPitch * dist,
    y: freeCam.y - Math.sin(freeCam.pitch) * dist,
    z: freeCam.z - Math.cos(freeCam.yaw) * cosPitch * dist,
  };
}

/**
 * Ticks down the 30-second respawn countdown while the world remains alive.
 */
export function tickPlayerRespawn(
  respawn: PlayerRespawnState,
  dt: number
): { next: PlayerRespawnState; readyToRespawn: boolean } {
  if (!respawn.active) {
    return { next: respawn, readyToRespawn: false };
  }
  const nextRem = Math.max(0, respawn.remainingSec - Math.max(0, dt));
  return {
    next: {
      ...respawn,
      remainingSec: nextRem,
    },
    readyToRespawn: nextRem <= 0,
  };
}

/**
 * Computes the exact follow-camera position & look target behind the freshly respawned player
 * using their pre-death camera snapshot, guaranteeing an instant, drift-free snap back.
 */
export function computeRestoredFollowCamera(
  respawnPos: Vec3Coords,
  saved: SavedCameraSnapshot,
  sampleGroundY: (x: number, z: number) => number
): {
  camYaw: number;
  camPitch: number;
  camDist: number;
  reconCamActive: boolean;
  cameraPos: Vec3Coords;
  lookTarget: Vec3Coords;
} {
  const reconBoost = saved.reconCamActive;
  const baseDist = reconBoost ? Math.max(16.5, saved.camDist * 2.1) : saved.camDist;
  const effPitch = reconBoost ? Math.max(0.78, saved.camPitch + 0.42) : saved.camPitch;
  const horizDist = Math.cos(effPitch) * baseDist;
  const vertDist = Math.sin(effPitch) * baseDist + (reconBoost ? 8.5 : 2.25);

  const camX = respawnPos.x + Math.sin(saved.camYaw) * horizDist;
  const camZ = respawnPos.z + Math.cos(saved.camYaw) * horizDist;
  const camY = Math.max(sampleGroundY(camX, camZ) + 1.0, respawnPos.y + vertDist);

  return {
    camYaw: saved.camYaw,
    camPitch: saved.camPitch,
    camDist: saved.camDist,
    reconCamActive: saved.reconCamActive,
    cameraPos: { x: camX, y: camY, z: camZ },
    lookTarget: {
      x: respawnPos.x,
      y: respawnPos.y + (reconBoost ? 2.0 : 1.55),
      z: respawnPos.z,
    },
  };
}
