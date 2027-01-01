import type { CampResources, EraIndex } from './erasCatalog';
import type { FactionId, SquadClass } from './factionsSystem';

/**
 * Pure engine for:
 * 1) Tactical Multi-Type Enemy Raids (siege breach, archer volley, flank ambush, warlord assault)
 * 2) Dynamic Random World Events with Rare Trophies & DNA across the island
 */

export type RaidTacticKind =
  | 'siege_breach'
  | 'archer_volley'
  | 'flank_ambush'
  | 'warlord_assault';

export interface RaidTacticProfile {
  kind: RaidTacticKind;
  label: string;
  shortHint: string;
  color: string;
  wallDamageMult: number;
  speedMult: number;
  hasCaptain: boolean;
  captainHpMult: number;
  captainScale: number;
  flankSpreadRad: number;
  /** Role pattern assigned to raiders in this wave */
  rolePattern: SquadClass[];
}

export const RAID_TACTICS_CATALOG: Record<RaidTacticKind, RaidTacticProfile> = {
  siege_breach: {
    kind: 'siege_breach',
    label: 'Осадный штурм',
    shortHint: 'Тяжёлый прорыв стен и ворот (+65% урона по стенам)',
    color: '#f97316',
    wallDamageMult: 1.65,
    speedMult: 0.96,
    hasCaptain: false,
    captainHpMult: 1.0,
    captainScale: 1.0,
    flankSpreadRad: 0.15,
    rolePattern: ['guardian', 'guardian', 'infantry', 'archer'],
  },
  archer_volley: {
    kind: 'archer_volley',
    label: 'Залп стрелков',
    shortHint: 'Дальний обстрел защитников со средней дистанции',
    color: '#38bdf8',
    wallDamageMult: 1.0,
    speedMult: 1.04,
    hasCaptain: false,
    captainHpMult: 1.0,
    captainScale: 1.0,
    flankSpreadRad: 0.35,
    rolePattern: ['archer', 'archer', 'guardian', 'archer'],
  },
  flank_ambush: {
    kind: 'flank_ambush',
    label: 'Фланговый рывок',
    shortHint: 'Быстрая атака с двух сторон (+18% скорости)',
    color: '#facc15',
    wallDamageMult: 1.1,
    speedMult: 1.18,
    hasCaptain: false,
    captainHpMult: 1.0,
    captainScale: 1.0,
    flankSpreadRad: 0.72,
    rolePattern: ['infantry', 'infantry', 'archer', 'infantry'],
  },
  warlord_assault: {
    kind: 'warlord_assault',
    label: 'Поход Вождя',
    shortHint: 'Элитный капитан во главе набега (бонус ДНК за победу)',
    color: '#ef4444',
    wallDamageMult: 1.35,
    speedMult: 1.05,
    hasCaptain: true,
    captainHpMult: 1.55,
    captainScale: 1.28,
    flankSpreadRad: 0.25,
    rolePattern: ['guardian', 'infantry', 'archer', 'guardian'],
  },
};

const RAID_TACTIC_ORDER: RaidTacticKind[] = [
  'siege_breach',
  'flank_ambush',
  'archer_volley',
  'warlord_assault',
];

/**
 * Deterministically picks a varied raid tactic based on faction personality, era, and raid counter
 * so consecutive raids never feel identical.
 */
export function selectRaidTactic(
  factionId: FactionId,
  eraIndex: EraIndex,
  raidSeq: number
): RaidTacticProfile {
  const safeSeq = Math.max(0, Math.floor(raidSeq));
  // Bias initial wave per faction identity, then rotate through all 4 tactics!
  let offset = 0;
  if (factionId === 'aggressive_raider') offset = 0; // Siege Breach first
  else if (factionId === 'forest_hunters') offset = 2; // Archer Volley first
  else if (factionId === 'iron_bastion') offset = 3; // Warlord Assault first
  else offset = 1; // Flank Ambush first

  // Before Era 1, avoid heavy Warlord Assault on very first raid
  let kind = RAID_TACTIC_ORDER[(safeSeq + offset) % RAID_TACTIC_ORDER.length];
  if (eraIndex === 0 && safeSeq === 0 && kind === 'warlord_assault') {
    kind = 'flank_ambush';
  }
  return RAID_TACTICS_CATALOG[kind];
}

export function getRaiderRoleForTactic(tactic: RaidTacticProfile, index: number): SquadClass {
  return tactic.rolePattern[Math.max(0, index) % tactic.rolePattern.length];
}

// ==================== DYNAMIC RANDOM WORLD EVENTS ====================

export type WorldEventKind =
  | 'meteor_relic'
  | 'golden_caravan'
  | 'alpha_hunt'
  | 'ancient_obelisk';

export interface WorldEventAnchor {
  x: number;
  z: number;
  biomeHint: string;
}

/**
 * Curated open-ground landmark positions strictly outside all 5 settlement pads and deep ocean.
 */
export const WORLD_EVENT_ANCHORS: WorldEventAnchor[] = [
  { x: 64, z: -54, biomeHint: 'Северная поляна' },
  { x: 96, z: 46, biomeHint: 'Южные луга' },
  { x: 112, z: -6, biomeHint: 'Центральный тракт' },
  { x: 24, z: 32, biomeHint: 'Янтарный берег' },
  { x: 128, z: -66, biomeHint: 'Опушка древней чащи' },
  { x: 158, z: 54, biomeHint: 'Предгорье вулкана' },
];

export const WORLD_EVENT_INITIAL_GRACE_SECONDS = 600;
export const WORLD_EVENT_FIRST_DELAY_SEC = WORLD_EVENT_INITIAL_GRACE_SECONDS;
export const WORLD_EVENT_SPAWN_INTERVAL_SEC = 165;
export const WORLD_EVENT_DURATION_SEC = 150;
export const CARAVAN_CAPTURE_SECONDS = 20.0;
export const CARAVAN_INTERACT_RADIUS = 11.5;

/**
 * Pure scheduler gate for automatic random world events (caravan, meteor, obelisk, alpha hunt).
 * Suppresses automatic spawning during the first 10 minutes (600s) of a match so early-game
 * progression stays focused; manual Dev-panel triggers bypass this check.
 */
export function shouldAutoSpawnWorldEvent(params: {
  worldElapsedSec: number;
  hasActiveEvent: boolean;
  cooldownTimer: number;
}): boolean {
  if (params.hasActiveEvent) return false;
  if (params.worldElapsedSec < WORLD_EVENT_INITIAL_GRACE_SECONDS) return false;
  return params.cooldownTimer <= 0;
}

/**
 * Scenic closed land loop across the island clear of water and all 5 settlement rings (even Era 6's 24m wallRadius).
 */
export const CARAVAN_ROUTE_WAYPOINTS: Array<{ x: number; z: number; label: string }> = [
  { x: 68, z: -56, label: 'Северная поляна' },
  { x: 118, z: -64, label: 'Опушка древней чащи' },
  { x: 114, z: -8, label: 'Центральный тракт' },
  { x: 146, z: 46, label: 'Предгорье вулкана' },
  { x: 96, z: 46, label: 'Южные луга' },
  { x: 74, z: 18, label: 'Центральный перевал' },
];

export interface AlphaBeastStats {
  maxHp: number;
  damage: number;
  armor: number;
  baseScale: number;
  speedMult: number;
  aggroRange: number;
  attackCooldown: number;
  appliesPoison: boolean;
  escortCount: number;
}

/**
 * Formidable Alpha Predator stats scaling steeply across Eras 0–6 so the Alpha Hunt feels like a real mini-boss!
 */
export function computeAlphaBeastStats(eraIndex: EraIndex): AlphaBeastStats {
  const safeEra = Math.max(0, Math.min(6, Math.floor(eraIndex)));
  return {
    maxHp: Math.round(780 * (1 + safeEra * 0.42)),
    damage: Math.round(38 * (1 + safeEra * 0.24)),
    armor: 14 + safeEra * 3,
    baseScale: 2.18,
    speedMult: 1.14,
    aggroRange: 28,
    attackCooldown: 0.92,
    appliesPoison: true,
    escortCount: 2,
  };
}

export interface WorldEventState {
  id: string;
  kind: WorldEventKind;
  title: string;
  shortLabel: string;
  objectiveHint: string;
  /** Clear player-facing Russian explanation of what is happening and how to win the event. */
  description: string;
  biomeHint: string;
  x: number;
  z: number;
  /** Facing yaw in radians (used by moving Golden Caravan). */
  yaw: number;
  /** Current target waypoint index along CARAVAN_ROUTE_WAYPOINTS. */
  routeIndex: number;
  /** Movement speed in m/s (> 0 for moving events like Golden Caravan). */
  moveSpeed: number;
  /** Accumulated wheel rotation phase for moving caravan animation. */
  wheelPhase: number;
  interactRadius: number;
  remainingSec: number;
  totalDurationSec: number;
  /** Progress 0..1 (channeling / claiming / hunting) */
  progress: number;
  /** Seconds required inside radius (for obelisk/relic/caravan) */
  channelSec: number;
  dnaReward: number;
  xpReward: number;
  resourceReward: CampResources;
  trophyLabel: string;
  color: string;
  completed: boolean;
  expired: boolean;
}

const WORLD_EVENT_ORDER: WorldEventKind[] = [
  'meteor_relic',
  'golden_caravan',
  'alpha_hunt',
  'ancient_obelisk',
];

export function pickNextWorldEventKind(
  prevKind: WorldEventKind | null,
  roll: number
): WorldEventKind {
  const candidates = prevKind
    ? WORLD_EVENT_ORDER.filter((k) => k !== prevKind)
    : WORLD_EVENT_ORDER;
  const idx = Math.floor(Math.max(0, Math.min(0.9999, roll)) * candidates.length);
  return candidates[idx];
}

export function createWorldEvent(
  kind: WorldEventKind,
  eraIndex: EraIndex,
  seq: number,
  anchorIndex?: number
): WorldEventState {
  const eraScale = 1 + eraIndex * 0.25;
  const anchor =
    WORLD_EVENT_ANCHORS[
      Math.abs(anchorIndex ?? seq) % WORLD_EVENT_ANCHORS.length
    ];

  if (kind === 'meteor_relic') {
    return {
      id: `wev_${seq}_meteor`,
      kind,
      title: 'Метеоритный обломок',
      shortLabel: 'Метеорит',
      objectiveHint: 'Убейте стражей и заберите осколок',
      description: 'На остров упал редкий звёздный метеорит. Перебейте охрану вокруг кратера и постойте рядом 2.5с, чтобы забрать кристалл и руду.',
      biomeHint: anchor.biomeHint,
      x: anchor.x,
      z: anchor.z,
      yaw: 0,
      routeIndex: 0,
      moveSpeed: 0,
      wheelPhase: 0,
      interactRadius: 6.5,
      remainingSec: WORLD_EVENT_DURATION_SEC,
      totalDurationSec: WORLD_EVENT_DURATION_SEC,
      progress: 0,
      channelSec: 2.5,
      dnaReward: Math.round(140 * eraScale),
      xpReward: Math.round(120 * eraScale),
      resourceReward: {
        wood: Math.round(8 * eraScale),
        stone: Math.round(12 * eraScale),
        ore: Math.round(16 * eraScale),
      },
      trophyLabel: 'Звёздный кристалл',
      color: '#a855f7',
      completed: false,
      expired: false,
    };
  }

  if (kind === 'golden_caravan') {
    const startIdx = Math.abs(anchorIndex ?? seq) % CARAVAN_ROUTE_WAYPOINTS.length;
    const nextIdx = (startIdx + 1) % CARAVAN_ROUTE_WAYPOINTS.length;
    const startWp = CARAVAN_ROUTE_WAYPOINTS[startIdx];
    const nextWp = CARAVAN_ROUTE_WAYPOINTS[nextIdx];
    const initYaw = Math.atan2(nextWp.x - startWp.x, nextWp.z - startWp.z);
    const caravanDuration = 210;
    return {
      id: `wev_${seq}_caravan`,
      kind,
      title: 'Золотой караван',
      shortLabel: 'Караван',
      objectiveHint: 'Идите рядом с караваном 20с для захвата',
      description: 'Торговый обоз с золотом едет по дорогам острова под охраной! Догоните его и идите рядом в золотой зоне 20 секунд (уничтожение охраны ускоряет захват).',
      biomeHint: startWp.label,
      x: startWp.x,
      z: startWp.z,
      yaw: initYaw,
      routeIndex: nextIdx,
      moveSpeed: 3.3,
      wheelPhase: 0,
      interactRadius: CARAVAN_INTERACT_RADIUS,
      remainingSec: caravanDuration,
      totalDurationSec: caravanDuration,
      progress: 0,
      channelSec: CARAVAN_CAPTURE_SECONDS,
      dnaReward: Math.round(180 * eraScale),
      xpReward: Math.round(145 * eraScale),
      resourceReward: {
        wood: Math.round(30 * eraScale),
        stone: Math.round(20 * eraScale),
        ore: Math.round(18 * eraScale),
      },
      trophyLabel: 'Сундук каравана',
      color: '#f59e0b',
      completed: false,
      expired: false,
    };
  }

  if (kind === 'alpha_hunt') {
    return {
      id: `wev_${seq}_alpha`,
      kind,
      title: 'Охота на Альфа-Зверя',
      shortLabel: 'Альфа-Зверь',
      objectiveHint: 'Одолейте свирепого Альфа-хищника и его стаю',
      description: 'На охоту вышел гигантский бронированный Альфа-Зверь с ядовитым укусом и двумя вожаками. Зовите отряд — в одиночку его победить очень сложно!',
      biomeHint: anchor.biomeHint,
      x: anchor.x,
      z: anchor.z,
      yaw: 0,
      routeIndex: 0,
      moveSpeed: 0,
      wheelPhase: 0,
      interactRadius: 11,
      remainingSec: WORLD_EVENT_DURATION_SEC + 40,
      totalDurationSec: WORLD_EVENT_DURATION_SEC + 40,
      progress: 0,
      channelSec: 0,
      dnaReward: Math.round(240 * eraScale),
      xpReward: Math.round(220 * eraScale),
      resourceReward: {
        wood: Math.round(10 * eraScale),
        stone: Math.round(10 * eraScale),
        ore: Math.round(14 * eraScale),
      },
      trophyLabel: 'Клык Альфы',
      color: '#fbbf24',
      completed: false,
      expired: false,
    };
  }

  // ancient_obelisk
  return {
    id: `wev_${seq}_obelisk`,
    kind: 'ancient_obelisk',
    title: 'Пробуждение Обелиска',
    shortLabel: 'Обелиск',
    objectiveHint: 'Удерживайте зону Обелиска (8с)',
    description: 'Древний обелиск источает энергию ДНК. Зайдите в светящийся круг и удерживайте его 8 секунд, отбиваясь от стражей.',
    biomeHint: anchor.biomeHint,
    x: anchor.x,
    z: anchor.z,
    yaw: 0,
    routeIndex: 0,
    moveSpeed: 0,
    wheelPhase: 0,
    interactRadius: 9.5,
    remainingSec: WORLD_EVENT_DURATION_SEC,
    totalDurationSec: WORLD_EVENT_DURATION_SEC,
    progress: 0,
    channelSec: 8.0,
    dnaReward: Math.round(190 * eraScale),
    xpReward: Math.round(150 * eraScale),
    resourceReward: {
      wood: Math.round(10 * eraScale),
      stone: Math.round(12 * eraScale),
      ore: Math.round(12 * eraScale),
    },
    trophyLabel: 'Руна Древних',
    color: '#2dd4bf',
    completed: false,
    expired: false,
  };
}

/**
 * Pure movement stepper for the moving Golden Caravan along CARAVAN_ROUTE_WAYPOINTS.
 * Slightly slows down while the player is capturing inside the zone so escorting on foot feels natural.
 */
export function stepCaravanMovement(
  ev: WorldEventState,
  dt: number,
  playerInZone = false
): { movedDist: number; currentSpeed: number } {
  if (ev.kind !== 'golden_caravan' || ev.completed || ev.expired || dt <= 0) {
    return { movedDist: 0, currentSpeed: 0 };
  }
  const wp = CARAVAN_ROUTE_WAYPOINTS[ev.routeIndex % CARAVAN_ROUTE_WAYPOINTS.length];
  if (!wp) return { movedDist: 0, currentSpeed: 0 };

  const baseSpeed = ev.moveSpeed > 0 ? ev.moveSpeed : 3.3;
  const speed = playerInZone ? baseSpeed * 0.78 : baseSpeed;
  const dx = wp.x - ev.x;
  const dz = wp.z - ev.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 2.2) {
    ev.routeIndex = (ev.routeIndex + 1) % CARAVAN_ROUTE_WAYPOINTS.length;
    ev.biomeHint = CARAVAN_ROUTE_WAYPOINTS[ev.routeIndex].label;
    return { movedDist: 0, currentSpeed: speed };
  }

  const step = Math.min(dist, speed * dt);
  ev.x += (dx / dist) * step;
  ev.z += (dz / dist) * step;
  const targetYaw = Math.atan2(dx, dz);
  // Shortest-angle smooth turn so the caravan steers smoothly around corners
  let diff = targetYaw - ev.yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  ev.yaw += diff * Math.min(1, dt * 3.8);
  ev.wheelPhase += step * 1.35;

  return { movedDist: step, currentSpeed: speed };
}

export interface WorldEventTickResult {
  completedNow: boolean;
  expiredNow: boolean;
  isChanneling: boolean;
  blockedByGuardians: boolean;
}

/**
 * Pure simulation tick for an active World Event.
 * - For `alpha_hunt`: completes immediately when `alphaDefeated` becomes true.
 * - For `meteor_relic`: once nearby guardians are cleared, standing inside `interactRadius` fills `progress` smoothly to 1.0.
 * - For `golden_caravan`: walking alongside the moving convoy inside `interactRadius` fills `progress` over 20s (100% rate when guards are cleared, 45% rate while guards are still alive; gentle slow decay if falling behind).
 * - For `ancient_obelisk`: standing inside `interactRadius` charges the obelisk even while fighting guardians (slower under contest, faster when clear).
 */
export function tickWorldEvent(
  ev: WorldEventState,
  dt: number,
  playerDist: number,
  guardiansAlive: number,
  alphaDefeated = false
): WorldEventTickResult {
  if (ev.completed || ev.expired) {
    return { completedNow: false, expiredNow: false, isChanneling: false, blockedByGuardians: false };
  }

  ev.remainingSec = Math.max(0, ev.remainingSec - dt);
  if (ev.remainingSec <= 0) {
    ev.expired = true;
    return { completedNow: false, expiredNow: true, isChanneling: false, blockedByGuardians: false };
  }

  if (ev.kind === 'alpha_hunt') {
    if (alphaDefeated) {
      ev.progress = 1;
      ev.completed = true;
      return { completedNow: true, expiredNow: false, isChanneling: false, blockedByGuardians: false };
    }
    return { completedNow: false, expiredNow: false, isChanneling: false, blockedByGuardians: false };
  }

  const inZone = playerDist <= ev.interactRadius;
  if (!inZone) {
    // Gentle decay if player leaves an obelisk or falls behind the moving caravan
    if (ev.kind === 'ancient_obelisk' && ev.progress > 0) {
      ev.progress = Math.max(0, ev.progress - dt * 0.04);
    } else if (ev.kind === 'golden_caravan' && ev.progress > 0) {
      ev.progress = Math.max(0, ev.progress - dt * 0.02);
    }
    return { completedNow: false, expiredNow: false, isChanneling: false, blockedByGuardians: false };
  }

  if (ev.kind === 'meteor_relic' && guardiansAlive > 0) {
    return { completedNow: false, expiredNow: false, isChanneling: false, blockedByGuardians: true };
  }

  const rateMult =
    ev.kind === 'golden_caravan'
      ? guardiansAlive > 0
        ? 0.45
        : 1.0
      : ev.kind === 'ancient_obelisk' && guardiansAlive > 0
        ? 0.55
        : 1.0;

  ev.progress = Math.min(1, ev.progress + (dt / Math.max(0.5, ev.channelSec)) * rateMult);
  if (ev.progress >= 1) {
    ev.completed = true;
    return { completedNow: true, expiredNow: false, isChanneling: true, blockedByGuardians: false };
  }

  return { completedNow: false, expiredNow: false, isChanneling: true, blockedByGuardians: false };
}
