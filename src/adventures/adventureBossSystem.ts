import { AdventureBiome } from '../core/spaceBridge';

export type AdventureBossArchetypeId =
  | 'berserker_titan'
  | 'artillery_leviathan'
  | 'crystal_overlord'
  | 'reaper_predator';

export interface AdventureBossArchetypeMeta {
  id: AdventureBossArchetypeId;
  titleRu: string;
  roleBadgeRu: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  baseSpeed: number;
  baseMeleeDamage: number;
  meleeRange: number;
}

export const ADVENTURE_BOSS_ARCHETYPES: Record<
  AdventureBossArchetypeId,
  AdventureBossArchetypeMeta
> = {
  berserker_titan: {
    id: 'berserker_titan',
    titleRu: 'Берсерк-Титан',
    roleBadgeRu: 'Частые атаки и сплеш',
    primaryColor: '#7c2d12',
    secondaryColor: '#ea580c',
    accentColor: '#facc15',
    baseSpeed: 6.4,
    baseMeleeDamage: 30,
    meleeRange: 5.4,
  },
  artillery_leviathan: {
    id: 'artillery_leviathan',
    titleRu: 'Артиллерист-Левиафан',
    roleBadgeRu: 'Стадия дальнего боя',
    primaryColor: '#1e3a5f',
    secondaryColor: '#0284c7',
    accentColor: '#38bdf8',
    baseSpeed: 5.0,
    baseMeleeDamage: 34,
    meleeRange: 5.6,
  },
  crystal_overlord: {
    id: 'crystal_overlord',
    titleRu: 'Кристальный Владыка',
    roleBadgeRu: 'Контроль и ударные волны',
    primaryColor: '#312e81',
    secondaryColor: '#6366f1',
    accentColor: '#22d3ee',
    baseSpeed: 5.4,
    baseMeleeDamage: 28,
    meleeRange: 5.4,
  },
  reaper_predator: {
    id: 'reaper_predator',
    titleRu: 'Хищник-Жнец',
    roleBadgeRu: 'Мобильность и засады',
    primaryColor: '#14532d',
    secondaryColor: '#16a34a',
    accentColor: '#a3e635',
    baseSpeed: 7.4,
    baseMeleeDamage: 26,
    meleeRange: 5.0,
  },
};

const ARCHETYPE_ORDER: AdventureBossArchetypeId[] = [
  'berserker_titan',
  'artillery_leviathan',
  'crystal_overlord',
  'reaper_predator',
];

/**
 * Deterministically selects one of the 4 boss archetypes from mission seed + biome.
 */
export function resolveAdventureBossArchetype(
  seed: number,
  biome: AdventureBiome
): AdventureBossArchetypeId {
  const cleanSeed = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 1337));
  const biomeSalt: Record<AdventureBiome, number> = {
    volcanic: 0,
    desert: 1,
    ice: 2,
    crystal: 2,
    toxic: 3,
    lush: 0,
  };
  return ARCHETYPE_ORDER[(cleanSeed + (biomeSalt[biome] ?? 0)) % ARCHETYPE_ORDER.length];
}

/**
 * Determines how many combat phases the Adventure Boss has based on planet difficulty:
 * - Difficulty 1: 1 phase (fair intro fight, no mid-fight shield/summon spikes)
 * - Difficulty 2: 2 phases (Phase 2 triggers at <= 50% HP)
 * - Difficulty 3+: 3 full phases (66% and 33% HP thresholds)
 */
export function getAdventureBossMaxPhases(difficulty: number): 1 | 2 | 3 {
  const diff = Math.max(1, Math.min(10, Math.round(Number.isFinite(difficulty) ? difficulty : 1)));
  if (diff <= 1) return 1;
  if (diff === 2) return 2;
  return 3;
}

/**
 * Computes Adventure Boss Max HP scaled cleanly by difficulty:
 * - Difficulty 1: ~3,500 HP (±175)
 * - Difficulty 2: ~5,375 HP
 * - Difficulty 3: ~7,250 HP
 * - Difficulty 4: ~9,125 HP
 * - Difficulty 5: ~11,000 HP (±550)
 */
export function computeAdventureBossMaxHp(
  baseHp: number,
  difficulty: number,
  heroLevel: number
): number {
  const safeBase = Math.max(400, Math.round(Number.isFinite(baseHp) ? baseHp : 1450));
  const diff = Math.max(1, Math.min(10, Math.round(Number.isFinite(difficulty) ? difficulty : 1)));
  const lvl = Math.max(1, Math.min(50, Math.round(Number.isFinite(heroLevel) ? heroLevel : 1)));
  const anchorHp = 3500 + (Math.min(5, diff) - 1) * 1875 + Math.max(0, diff - 5) * 900;
  const templateScale = Math.max(0.45, Math.min(1.15, safeBase / 1450));
  const levelMult = 1 + Math.min(0.05, Math.max(0, lvl - 1) * 0.003);
  return Math.round(anchorHp * templateScale * levelMult);
}

/**
 * Computes Adventure Boss Phase from HP ratio and difficulty-driven maxPhases (1, 2, or 3).
 */
export function getAdventureBossPhase(
  hp: number,
  maxHp: number,
  maxPhases: 1 | 2 | 3 = 3
): 1 | 2 | 3 {
  if (maxPhases <= 1) return 1;
  if (maxHp <= 0) return maxPhases;
  const ratio = hp / maxHp;
  if (maxPhases === 2) {
    return ratio <= 0.5 ? 2 : 1;
  }
  if (ratio <= 0.33) return 3;
  if (ratio <= 0.66) return 2;
  return 1;
}

export type BossTelegraphKind = 'splash' | 'stun' | 'ring';

export interface BossTelegraphZone {
  id: string;
  kind: BossTelegraphKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  duration: number;
  elapsed: number;
  damage: number;
  stunSec: number;
  knockback: number;
  /** For expanding shockwave rings (jump/fly over!) */
  isRing?: boolean;
  ringOuterRadius?: number;
  ringSpeed?: number;
  /** Optional acid puddle spawned when splash lands (Reaper Predator Phase 2) */
  leaveAcidPuddle?: boolean;
  resolved: boolean;
}

export interface BossAcidPuddle {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  remainingSec: number;
  damagePerSec: number;
}

export interface BossActiveShockwaveRing {
  id: string;
  x: number;
  y: number;
  z: number;
  currentRadius: number;
  maxRadius: number;
  speed: number;
  damage: number;
  stunSec: number;
  color: string;
  hitTargetIds: Set<string>;
}

export interface BossSummonRequest {
  count: number;
  ranged: boolean;
  label: string;
}

export interface BossProjectileOrder {
  originX: number;
  originY: number;
  originZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  speed: number;
  damage: number;
  leaveAcid?: boolean;
}

export interface AdventureBossRuntime {
  id: string;
  name: string;
  archetype: AdventureBossArchetypeId;
  roleBadgeRu: string;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  maxPhases: 1 | 2 | 3;
  scale: number;
  alive: boolean;
  /** True during Artillery Leviathan Phase 2 (-40% melee damage taken!) */
  meleeShieldActive: boolean;
  meleeDamageReduction: number;
  castHint: string | null;
  castHintTimer: number;
  meleeCd: number;
  comboCount: number;
  specialCd: number;
  secondaryCd: number;
  leapTimer: number;
  leapPeakY: number;
  chargeDirX: number;
  chargeDirZ: number;
  chargeTimer: number;
  summonedPhase2: boolean;
  summonedPhase3: boolean;
  hitFlash: number;
  telegraphs: BossTelegraphZone[];
  shockwaves: BossActiveShockwaveRing[];
  acidPuddles: BossAcidPuddle[];
  nextIdCounter: number;
}

export function createAdventureBossRuntime(params: {
  id: string;
  name: string;
  biome: AdventureBiome;
  seed: number;
  difficulty: number;
  heroLevel: number;
  baseHp: number;
  x: number;
  y: number;
  z: number;
  scale?: number;
  archetypeOverride?: AdventureBossArchetypeId;
}): AdventureBossRuntime {
  const archetype =
    params.archetypeOverride ?? resolveAdventureBossArchetype(params.seed, params.biome);
  const meta = ADVENTURE_BOSS_ARCHETYPES[archetype];
  const maxHp = computeAdventureBossMaxHp(params.baseHp, params.difficulty, params.heroLevel);
  const maxPhases = getAdventureBossMaxPhases(params.difficulty);

  let displayName = params.name;
  if (archetype === 'crystal_overlord' && params.biome === 'ice') {
    displayName = `Ледяной Владыка · ${params.name}`;
  } else if (!params.name.includes(meta.titleRu)) {
    displayName = `${meta.titleRu} · ${params.name}`;
  }

  return {
    id: params.id,
    name: displayName,
    archetype,
    roleBadgeRu: meta.roleBadgeRu,
    x: params.x,
    y: params.y,
    z: params.z,
    homeX: params.x,
    homeZ: params.z,
    yaw: 0,
    hp: maxHp,
    maxHp,
    phase: 1,
    maxPhases,
    scale: params.scale ?? 2.35,
    alive: true,
    meleeShieldActive: false,
    meleeDamageReduction: 0,
    castHint: null,
    castHintTimer: 0,
    meleeCd: 1.2,
    comboCount: 0,
    specialCd: 3.4,
    secondaryCd: 6.2,
    leapTimer: 0,
    leapPeakY: 0,
    chargeDirX: 0,
    chargeDirZ: 0,
    chargeTimer: 0,
    summonedPhase2: false,
    summonedPhase3: false,
    hitFlash: 0,
    telegraphs: [],
    shockwaves: [],
    acidPuddles: [],
    nextIdCounter: 1,
  };
}

/**
 * Applies damage to the adventure boss, respecting Artillery Leviathan's Phase 2 melee shield (-40% melee).
 */
export function applyDamageToAdventureBoss(
  boss: AdventureBossRuntime,
  rawDamage: number,
  source: 'melee' | 'ranged'
): { applied: number; phaseChanged: boolean; defeated: boolean } {
  if (!boss.alive || rawDamage <= 0) {
    return { applied: 0, phaseChanged: false, defeated: false };
  }
  const reduction =
    source === 'melee' && boss.meleeShieldActive ? boss.meleeDamageReduction : 0;
  const applied = Math.max(1, Math.round(rawDamage * (1 - reduction)));
  const prevPhase = boss.phase;
  boss.hp = Math.max(0, boss.hp - applied);
  boss.hitFlash = 0.22;
  boss.phase = getAdventureBossPhase(boss.hp, boss.maxHp, boss.maxPhases);
  const phaseChanged = boss.phase !== prevPhase;
  if (phaseChanged) {
    if (boss.archetype === 'artillery_leviathan' && boss.phase === 2) {
      boss.meleeShieldActive = true;
      boss.meleeDamageReduction = 0.4;
      boss.castHint = '🎯 Стадия обстрела! Щит -40% вблизи';
      boss.castHintTimer = 3.2;
    } else if (boss.archetype === 'artillery_leviathan' && boss.phase === 3) {
      boss.meleeShieldActive = false;
      boss.meleeDamageReduction = 0;
      boss.castHint = '⚡ Фаза 3: Залпы и оглушающий импульс!';
      boss.castHintTimer = 3.0;
    } else if (boss.archetype === 'berserker_titan' && boss.phase === 2) {
      boss.castHint = '⚠ Ярость +40% скорости и рывок со станом!';
      boss.castHintTimer = 3.0;
    } else if (boss.archetype === 'berserker_titan' && boss.phase === 3) {
      boss.castHint = '⚠ Финальная ярость: двойной сплеш-прыжок!';
      boss.castHintTimer = 3.0;
    } else if (boss.archetype === 'crystal_overlord' && boss.phase === 2) {
      boss.castHint = '⚡ Руны оглушения и призыв стражей!';
      boss.castHintTimer = 3.0;
    } else if (boss.archetype === 'reaper_predator' && boss.phase === 2) {
      boss.castHint = '☠ Кислотные залпы и ядовитые лужи!';
      boss.castHintTimer = 3.0;
    } else {
      boss.castHint = `⚠ Фаза ${boss.phase}/${boss.maxPhases}!`;
      boss.castHintTimer = 2.6;
    }
  }
  const defeated = boss.hp <= 0;
  if (defeated) {
    boss.alive = false;
    boss.meleeShieldActive = false;
    boss.telegraphs = [];
    boss.shockwaves = [];
  }
  return { applied, phaseChanged, defeated };
}

export interface BossStepTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  isPlayer: boolean;
}

export interface BossStepEvents {
  meleeHits: Array<{ targetId: string; damage: number; stunSec: number; knockback: number }>;
  areaImpacts: Array<{
    x: number;
    y: number;
    z: number;
    radius: number;
    damage: number;
    stunSec: number;
    kind: BossTelegraphKind;
  }>;
  projectiles: BossProjectileOrder[];
  summons: BossSummonRequest[];
  toastMessage?: string;
}

/**
 * Pure deterministic AI & combat step for all 4 adventure boss archetypes.
 */
export function stepAdventureBoss(
  boss: AdventureBossRuntime,
  dt: number,
  target: BossStepTarget,
  difficulty: number,
  arenaRadius: number,
  sampleGroundY: (x: number, z: number, refY?: number) => number,
  rng: () => number
): BossStepEvents {
  const events: BossStepEvents = {
    meleeHits: [],
    areaImpacts: [],
    projectiles: [],
    summons: [],
  };
  if (!boss.alive) return events;

  const meta = ADVENTURE_BOSS_ARCHETYPES[boss.archetype];
  const clampedDiff = Math.max(1, Math.min(10, difficulty));
  const diffMult = 0.72 + (clampedDiff - 1) * 0.11;
  const diffCdScale = Math.max(0.88, 1.24 - (clampedDiff - 1) * 0.08);
  const speedBonus =
    boss.archetype === 'berserker_titan' && boss.phase >= 2 ? 1.4 : boss.phase === 3 ? 1.2 : 1.0;
  const cdFactor =
    (boss.archetype === 'berserker_titan' && boss.phase >= 2
      ? 0.72
      : boss.archetype === 'reaper_predator' && boss.phase === 3
        ? 0.68
        : boss.phase === 3
          ? 0.82
          : 1.0) * diffCdScale;

  boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.castHintTimer > 0) {
    boss.castHintTimer = Math.max(0, boss.castHintTimer - dt);
    if (boss.castHintTimer === 0) boss.castHint = null;
  }
  boss.meleeCd = Math.max(0, boss.meleeCd - dt);
  boss.specialCd = Math.max(0, boss.specialCd - dt);
  boss.secondaryCd = Math.max(0, boss.secondaryCd - dt);

  const dx = target.x - boss.x;
  const dz = target.z - boss.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  boss.yaw = Math.atan2(dx, dz);

  // Active dash charge movement
  if (boss.chargeTimer > 0) {
    boss.chargeTimer = Math.max(0, boss.chargeTimer - dt);
    const chargeSpeed = 22.5;
    boss.x += boss.chargeDirX * chargeSpeed * dt;
    boss.z += boss.chargeDirZ * chargeSpeed * dt;
    const rNow = Math.hypot(boss.x, boss.z);
    if (rNow > arenaRadius - 7) {
      boss.x = (boss.x / rNow) * (arenaRadius - 7);
      boss.z = (boss.z / rNow) * (arenaRadius - 7);
    }
    boss.y = sampleGroundY(boss.x, boss.z, boss.y);
    if (Math.hypot(target.x - boss.x, target.z - boss.z) < 4.4 && target.y < boss.y + 3.2) {
      events.meleeHits.push({
        targetId: target.id,
        damage: Math.round(meta.baseMeleeDamage * 1.15 * diffMult),
        stunSec: 1.25,
        knockback: 9,
      });
      boss.chargeTimer = 0;
    }
  } else if (boss.leapTimer > 0) {
    // Airborne leap animation
    boss.leapTimer = Math.max(0, boss.leapTimer - dt);
    const ground = sampleGroundY(boss.x, boss.z, boss.y);
    const tNorm = 1 - boss.leapTimer / 1.15;
    boss.y = ground + Math.sin(Math.max(0, Math.min(1, tNorm)) * Math.PI) * boss.leapPeakY;
  } else {
    // Archetype positioning
    const holdRangedDistance =
      boss.archetype === 'artillery_leviathan' && boss.phase === 2;
    if (holdRangedDistance) {
      // Artillery Phase 2: retreat toward arena center / elevated platform
      const cx = boss.homeX - boss.x;
      const cz = boss.homeZ - boss.z;
      const cDist = Math.hypot(cx, cz);
      if (cDist > 2.2) {
        const move = Math.min(cDist, meta.baseSpeed * 1.35 * dt);
        boss.x += (cx / cDist) * move;
        boss.z += (cz / cDist) * move;
      }
      boss.y = sampleGroundY(boss.x, boss.z, boss.y);
    } else if (dist > meta.meleeRange - 0.8) {
      const move = Math.min(dist - (meta.meleeRange - 1.1), meta.baseSpeed * speedBonus * dt);
      boss.x += (dx / dist) * move;
      boss.z += (dz / dist) * move;
      boss.y = sampleGroundY(boss.x, boss.z, boss.y);
    } else {
      boss.y = sampleGroundY(boss.x, boss.z, boss.y);
    }
  }

  // Clamp boss to arena
  const bRad = Math.hypot(boss.x, boss.z);
  if (bRad > arenaRadius - 6) {
    boss.x = (boss.x / bRad) * (arenaRadius - 6);
    boss.z = (boss.z / bRad) * (arenaRadius - 6);
  }

  const pushTelegraph = (t: Omit<BossTelegraphZone, 'id' | 'elapsed' | 'resolved'>) => {
    boss.telegraphs.push({
      ...t,
      id: `bt_${boss.nextIdCounter++}`,
      elapsed: 0,
      resolved: false,
    });
  };

  // Phase transition summons
  if (boss.archetype === 'crystal_overlord' && boss.phase >= 2 && !boss.summonedPhase2) {
    boss.summonedPhase2 = true;
    events.summons.push({ count: 3, ranged: false, label: 'Кристальный страж' });
    events.toastMessage = 'Кристальный Владыка призвал 3 сильных стражей!';
  }
  if (boss.archetype === 'artillery_leviathan' && boss.phase === 3 && !boss.summonedPhase3) {
    boss.summonedPhase3 = true;
    events.summons.push({ count: 2, ranged: true, label: 'Плазменный стрелок' });
    events.toastMessage = 'Артиллерист-Левиафан вызвал 2 стрелков поддержки!';
  }

  // Basic melee attacks when close (except Artillery Phase 2 ranged barrage mode)
  if (
    boss.meleeCd <= 0 &&
    boss.chargeTimer <= 0 &&
    boss.leapTimer <= 0 &&
    dist <= meta.meleeRange + 0.6 &&
    !(boss.archetype === 'artillery_leviathan' && boss.phase === 2)
  ) {
    const meleeDmg = Math.round(meta.baseMeleeDamage * diffMult);
    const kb = boss.archetype === 'artillery_leviathan' ? 11 : 4.5;
    events.meleeHits.push({ targetId: target.id, damage: meleeDmg, stunSec: 0, knockback: kb });

    if (boss.archetype === 'berserker_titan') {
      boss.comboCount = (boss.comboCount + 1) % 3;
      // Fast 2-3 hit combo, brief pause after 3rd hit
      boss.meleeCd = (boss.comboCount === 0 ? 1.55 : 0.48) * cdFactor;
    } else if (boss.archetype === 'reaper_predator') {
      boss.comboCount = (boss.comboCount + 1) % 2;
      boss.meleeCd = (boss.comboCount === 0 ? 1.15 : 0.42) * cdFactor;
    } else {
      boss.meleeCd = 1.65 * cdFactor;
    }
  }

  // Special & archetype phase abilities with fair 1.0-1.3s telegraphs!
  if (boss.specialCd <= 0 && boss.chargeTimer <= 0 && boss.leapTimer <= 0) {
    if (boss.archetype === 'berserker_titan') {
      if (boss.phase === 3 && boss.secondaryCd <= 0) {
        // Phase 3: Jump up + double splash shockwave across arena every 6s
        boss.leapTimer = 1.15;
        boss.leapPeakY = 7.5;
        boss.castHint = '⚠ Двойной сплеш-прыжок!';
        boss.castHintTimer = 2.0;
        pushTelegraph({
          kind: 'splash',
          x: boss.x,
          y: sampleGroundY(boss.x, boss.z, boss.y),
          z: boss.z,
          radius: 8.5,
          duration: 1.15,
          damage: Math.round(38 * diffMult),
          stunSec: 0,
          knockback: 9,
          isRing: true,
          ringOuterRadius: 18,
          ringSpeed: 13.5,
        });
        boss.secondaryCd = 6.0;
        boss.specialCd = 3.2;
      } else if (boss.phase >= 2 && dist > 6.5 && rng() < 0.55) {
        // Phase 2+: Rapid dash charge with 1.2s stun
        boss.castHint = '⚡ Оглушающий рывок!';
        boss.castHintTimer = 1.8;
        const aimX = dx / dist;
        const aimZ = dz / dist;
        boss.chargeDirX = aimX;
        boss.chargeDirZ = aimZ;
        pushTelegraph({
          kind: 'stun',
          x: boss.x + aimX * Math.min(12, dist),
          y: sampleGroundY(boss.x + aimX * Math.min(12, dist), boss.z + aimZ * Math.min(12, dist), boss.y),
          z: boss.z + aimZ * Math.min(12, dist),
          radius: 4.5,
          duration: 1.05,
          damage: Math.round(32 * diffMult),
          stunSec: 1.25,
          knockback: 8,
        });
        boss.chargeTimer = 0.65;
        boss.specialCd = 4.0 * cdFactor;
      } else {
        // Phase 1+: Ground slam splash (radius 7m)
        boss.castHint = '⚠ Сплеш-удар (7м)!';
        boss.castHintTimer = 1.7;
        pushTelegraph({
          kind: 'splash',
          x: boss.x,
          y: sampleGroundY(boss.x, boss.z, boss.y),
          z: boss.z,
          radius: 7.0,
          duration: 1.1,
          damage: Math.round(34 * diffMult),
          stunSec: 0,
          knockback: 7,
        });
        boss.specialCd = 4.2 * cdFactor;
      }
    } else if (boss.archetype === 'artillery_leviathan') {
      if (boss.phase === 1) {
        // Rare plasma shots + splash
        boss.castHint = '🎯 Плазменный залп!';
        boss.castHintTimer = 1.6;
        for (let k = -1; k <= 1; k++) {
          const ang = boss.yaw + k * 0.18;
          events.projectiles.push({
            originX: boss.x,
            originY: boss.y + 3.6,
            originZ: boss.z,
            dirX: Math.sin(ang),
            dirY: (target.y + 0.8 - (boss.y + 3.6)) / Math.max(8, dist),
            dirZ: Math.cos(ang),
            speed: 25,
            damage: Math.round(22 * diffMult),
          });
        }
        boss.specialCd = 4.2;
      } else if (boss.phase === 2) {
        // Phase 2: Ranged barrage stage — fan of 5-7 fast projectiles + 3-4 mortar red splash circles
        boss.meleeShieldActive = true;
        boss.meleeDamageReduction = 0.4;
        boss.castHint = '🎯 Стадия обстрела! Веер + миномёт';
        boss.castHintTimer = 2.4;
        const fanCount = 7;
        for (let i = 0; i < fanCount; i++) {
          const offset = (i - (fanCount - 1) / 2) * 0.14;
          const ang = boss.yaw + offset;
          events.projectiles.push({
            originX: boss.x,
            originY: boss.y + 3.8,
            originZ: boss.z,
            dirX: Math.sin(ang),
            dirY: (target.y + 0.9 - (boss.y + 3.8)) / Math.max(10, dist),
            dirZ: Math.cos(ang),
            speed: 27,
            damage: Math.round(20 * diffMult),
          });
        }
        const mortarCount = 4;
        for (let m = 0; m < mortarCount; m++) {
          const a = (m / mortarCount) * Math.PI * 2 + rng() * 0.9;
          const spread = m === 0 ? 0 : 4.2 + rng() * 6.5;
          const mx = target.x + Math.cos(a) * spread;
          const mz = target.z + Math.sin(a) * spread;
          pushTelegraph({
            kind: 'splash',
            x: mx,
            y: sampleGroundY(mx, mz, target.y),
            z: mz,
            radius: 4.6,
            duration: 1.25,
            damage: Math.round(32 * diffMult),
            stunSec: 0,
            knockback: 6,
          });
        }
        boss.specialCd = 3.8;
      } else {
        // Phase 3: Combines ranged fan with 9m stun pulse!
        boss.meleeShieldActive = false;
        boss.meleeDamageReduction = 0;
        if (boss.secondaryCd <= 0) {
          boss.castHint = '⚡ Оглушающий импульс (9м)!';
          boss.castHintTimer = 2.0;
          pushTelegraph({
            kind: 'stun',
            x: boss.x,
            y: sampleGroundY(boss.x, boss.z, boss.y),
            z: boss.z,
            radius: 9.0,
            duration: 1.25,
            damage: Math.round(30 * diffMult),
            stunSec: 1.4,
            knockback: 8,
          });
          boss.secondaryCd = 6.5;
          boss.specialCd = 2.8;
        } else {
          boss.castHint = '🎯 Плазменный шквал!';
          boss.castHintTimer = 1.8;
          for (let i = -2; i <= 2; i++) {
            const ang = boss.yaw + i * 0.16;
            events.projectiles.push({
              originX: boss.x,
              originY: boss.y + 3.6,
              originZ: boss.z,
              dirX: Math.sin(ang),
              dirY: (target.y + 0.8 - (boss.y + 3.6)) / Math.max(10, dist),
              dirZ: Math.cos(ang),
              speed: 28,
              damage: Math.round(22 * diffMult),
            });
          }
          boss.specialCd = 3.1;
        }
      }
    } else if (boss.archetype === 'crystal_overlord') {
      if (boss.phase === 1) {
        // Wide shockwave ring (fly/jump over) + splash burst under hero
        boss.castHint = '🌊 Ударная волна + сплеш под вами!';
        boss.castHintTimer = 2.0;
        pushTelegraph({
          kind: 'ring',
          x: boss.x,
          y: sampleGroundY(boss.x, boss.z, boss.y),
          z: boss.z,
          radius: 5.5,
          duration: 1.15,
          damage: Math.round(28 * diffMult),
          stunSec: 0,
          knockback: 6,
          isRing: true,
          ringOuterRadius: 24,
          ringSpeed: 12.5,
        });
        pushTelegraph({
          kind: 'splash',
          x: target.x,
          y: sampleGroundY(target.x, target.z, target.y),
          z: target.z,
          radius: 4.8,
          duration: 1.2,
          damage: Math.round(30 * diffMult),
          stunSec: 0,
          knockback: 5,
        });
        boss.specialCd = 4.6;
      } else if (boss.phase === 2) {
        // 2-3 stun rune rings (1.5s stun!)
        boss.castHint = '⚡ Оглушающие руны (1.5с)!';
        boss.castHintTimer = 2.2;
        const runeCount = 3;
        for (let r = 0; r < runeCount; r++) {
          const a = (r / runeCount) * Math.PI * 2 + rng() * 0.6;
          const rad = r === 0 ? 0 : 6.2;
          const rx = target.x + Math.cos(a) * rad;
          const rz = target.z + Math.sin(a) * rad;
          pushTelegraph({
            kind: 'stun',
            x: rx,
            y: sampleGroundY(rx, rz, target.y),
            z: rz,
            radius: 4.4,
            duration: 1.25,
            damage: Math.round(26 * diffMult),
            stunSec: 1.5,
            knockback: 4,
          });
        }
        boss.specialCd = 4.4;
      } else {
        // Phase 3: Continuous alternating shockwave rings + ranged crystal volleys
        boss.castHint = '🌊 Кристальные волны и обстрел!';
        boss.castHintTimer = 2.0;
        pushTelegraph({
          kind: 'ring',
          x: boss.x,
          y: sampleGroundY(boss.x, boss.z, boss.y),
          z: boss.z,
          radius: 5.2,
          duration: 1.05,
          damage: Math.round(30 * diffMult),
          stunSec: 0,
          knockback: 7,
          isRing: true,
          ringOuterRadius: 26,
          ringSpeed: 14.5,
        });
        for (let i = -2; i <= 2; i++) {
          const ang = boss.yaw + i * 0.17;
          events.projectiles.push({
            originX: boss.x,
            originY: boss.y + 3.5,
            originZ: boss.z,
            dirX: Math.sin(ang),
            dirY: (target.y + 0.8 - (boss.y + 3.5)) / Math.max(9, dist),
            dirZ: Math.cos(ang),
            speed: 26,
            damage: Math.round(21 * diffMult),
          });
        }
        boss.specialCd = 3.2;
      }
    } else {
      // Reaper Predator: behind-the-back leaps, claw splash, acid puddles in Phase 2, teleport-dash stun in Phase 3
      if (boss.phase === 2 && boss.secondaryCd <= 0) {
        boss.castHint = '☠ Кислотный залп (лужи 5с)!';
        boss.castHintTimer = 2.1;
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + rng() * 0.7;
          const sp = i === 0 ? 0.5 : 4.8 + rng() * 3.5;
          const ax = target.x + Math.cos(a) * sp;
          const az = target.z + Math.sin(a) * sp;
          pushTelegraph({
            kind: 'splash',
            x: ax,
            y: sampleGroundY(ax, az, target.y),
            z: az,
            radius: 3.6,
            duration: 1.1,
            damage: Math.round(22 * diffMult),
            stunSec: 0,
            knockback: 3,
            leaveAcidPuddle: true,
          });
          const dirX = ax - boss.x;
          const dirZ = az - boss.z;
          const dLen = Math.hypot(dirX, dirZ) || 1;
          events.projectiles.push({
            originX: boss.x,
            originY: boss.y + 2.8,
            originZ: boss.z,
            dirX: dirX / dLen,
            dirY: 0.05,
            dirZ: dirZ / dLen,
            speed: 24,
            damage: Math.round(18 * diffMult),
            leaveAcid: true,
          });
        }
        boss.secondaryCd = 5.6;
        boss.specialCd = 3.0;
      } else if (boss.phase === 3) {
        // Phase 3: Teleport-dash behind hero with short 1.2s stun!
        boss.castHint = '⚡ Телепорт-рывок за спину!';
        boss.castHintTimer = 1.7;
        const behindAng = boss.yaw;
        const nx = target.x + Math.sin(behindAng) * 4.2;
        const nz = target.z + Math.cos(behindAng) * 4.2;
        const nRad = Math.hypot(nx, nz);
        boss.x = nRad > arenaRadius - 7 ? (nx / nRad) * (arenaRadius - 7) : nx;
        boss.z = nRad > arenaRadius - 7 ? (nz / nRad) * (arenaRadius - 7) : nz;
        boss.y = sampleGroundY(boss.x, boss.z, target.y);
        pushTelegraph({
          kind: 'stun',
          x: boss.x,
          y: boss.y,
          z: boss.z,
          radius: 5.8,
          duration: 1.0,
          damage: Math.round(30 * diffMult),
          stunSec: 1.2,
          knockback: 6,
        });
        boss.specialCd = 3.1;
      } else {
        // Phase 1+: Leap behind + circular claw splash
        boss.castHint = '⚠ Круговой сплеш когтями!';
        boss.castHintTimer = 1.6;
        boss.leapTimer = 0.8;
        boss.leapPeakY = 4.6;
        pushTelegraph({
          kind: 'splash',
          x: target.x,
          y: sampleGroundY(target.x, target.z, target.y),
          z: target.z,
          radius: 6.2,
          duration: 1.05,
          damage: Math.round(30 * diffMult),
          stunSec: 0,
          knockback: 6,
        });
        boss.specialCd = 3.7;
      }
    }
  }

  // Advance telegraphs and resolve impacts when timer completes
  for (let i = boss.telegraphs.length - 1; i >= 0; i--) {
    const t = boss.telegraphs[i];
    t.elapsed += dt;
    if (t.elapsed >= t.duration && !t.resolved) {
      t.resolved = true;
      events.areaImpacts.push({
        x: t.x,
        y: t.y,
        z: t.z,
        radius: t.radius,
        damage: t.damage,
        stunSec: t.stunSec,
        kind: t.kind,
      });
      if (t.isRing && t.ringOuterRadius) {
        boss.shockwaves.push({
          id: `sw_${boss.nextIdCounter++}`,
          x: t.x,
          y: t.y,
          z: t.z,
          currentRadius: 2.2,
          maxRadius: t.ringOuterRadius,
          speed: t.ringSpeed ?? 13,
          damage: Math.round(t.damage * 0.85),
          stunSec: t.stunSec,
          color: t.kind === 'stun' ? '#38bdf8' : '#ef4444',
          hitTargetIds: new Set<string>(),
        });
      }
      if (t.leaveAcidPuddle) {
        boss.acidPuddles.push({
          id: `acid_${boss.nextIdCounter++}`,
          x: t.x,
          y: t.y,
          z: t.z,
          radius: Math.max(3.2, t.radius * 0.92),
          remainingSec: 5.0,
          damagePerSec: Math.round(14 * diffMult),
        });
      }
      boss.telegraphs.splice(i, 1);
    }
  }

  // Advance expanding shockwave rings
  for (let i = boss.shockwaves.length - 1; i >= 0; i--) {
    const sw = boss.shockwaves[i];
    sw.currentRadius += sw.speed * dt;
    if (sw.currentRadius >= sw.maxRadius) {
      boss.shockwaves.splice(i, 1);
    }
  }

  // Decay acid puddles
  for (let i = boss.acidPuddles.length - 1; i >= 0; i--) {
    boss.acidPuddles[i].remainingSec -= dt;
    if (boss.acidPuddles[i].remainingSec <= 0) {
      boss.acidPuddles.splice(i, 1);
    }
  }

  return events;
}
