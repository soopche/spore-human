import { AdventureBiome } from '../core/spaceBridge';

export const SAFARI_WAVE_INTERVAL_SEC = 30.0;

export interface SafariWaveEnemySpec {
  id: string;
  name: string;
  x: number;
  z: number;
  hp: number;
  damage: number;
  speed: number;
  scale: number;
  isRanged: boolean;
  isEliteAlpha: boolean;
  /** Elite Alpha special attack ('splash_leap' | 'stun_charge') */
  eliteSkill?: 'splash_leap' | 'stun_charge';
}

export interface SafariWaveState {
  waveNumber: number;
  nextWaveTimerSec: number;
  wavesSurvived: number;
  elitesKilled: number;
  totalWaveKills: number;
  pendingAmbushWave: boolean;
}

const BIOME_PREDATOR_NAMES: Record<
  AdventureBiome,
  { fast: string; ranged: string; alpha: string }
> = {
  lush: {
    fast: 'Джунглевый Хищник',
    ranged: 'Шипоплюй Зарослей',
    alpha: 'Элитный Альфа-Охотник',
  },
  volcanic: {
    fast: 'Магмовый Гончий',
    ranged: 'Пепельный Стрелок',
    alpha: 'Элитный Альфа-Пирозверь',
  },
  ice: {
    fast: 'Морозный Ловчий',
    ranged: 'Ледяной Копьеплюй',
    alpha: 'Элитный Альфа-Йети',
  },
  desert: {
    fast: 'Барханный Клыкач',
    ranged: 'Скорпион-Плевун',
    alpha: 'Элитный Альфа-Пожиратель',
  },
  toxic: {
    fast: 'Кислотный Прыгун',
    ranged: 'Споровый Плевун',
    alpha: 'Элитный Альфа-Мутант',
  },
  crystal: {
    fast: 'Призматический Волк',
    ranged: 'Лучевой Страж',
    alpha: 'Элитный Альфа-Голем',
  },
};

export function createInitialSafariWaveState(): SafariWaveState {
  return {
    waveNumber: 0,
    // First wave arrives promptly (15s) or immediately on first rare creature capture!
    nextWaveTimerSec: 15.0,
    wavesSurvived: 0,
    elitesKilled: 0,
    totalWaveKills: 0,
    pendingAmbushWave: false,
  };
}

/**
 * Generates escalating wave enemies around the player (safe distance 18..28m inside arenaRadius):
 * - Wave 1: 3 fast strong predators
 * - Wave 2: 4-5 enemies (melee + ranged spitters/shooters)
 * - Wave 3+: 5-6 enemies including an Elite Alpha (larger scale, high HP, splash-leap or stun-charge)
 */
export function buildSafariWaveEnemies(params: {
  waveNumber: number;
  biome: AdventureBiome;
  difficulty: number;
  heroLevel: number;
  playerX: number;
  playerZ: number;
  arenaRadius: number;
  rng: () => number;
}): SafariWaveEnemySpec[] {
  const { waveNumber, biome, difficulty, heroLevel, playerX, playerZ, arenaRadius, rng } = params;
  const names = BIOME_PREDATOR_NAMES[biome] ?? BIOME_PREDATOR_NAMES.desert;
  const diff = Math.max(1, Math.min(10, Math.round(difficulty || 1)));
  const lvl = Math.max(1, Math.min(50, Math.round(heroLevel || 1)));
  const powerMult =
    (1 + (diff - 1) * 0.24) * (1 + Math.max(0, lvl - 1) * 0.045) * (1 + Math.max(0, waveNumber - 1) * 0.14);

  const count =
    waveNumber <= 1 ? 3 : waveNumber === 2 ? 5 : Math.min(6, 5 + (waveNumber % 2));

  const out: SafariWaveEnemySpec[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.55;
    const dist = 20 + rng() * 8;
    let sx = playerX + Math.cos(angle) * dist;
    let sz = playerZ + Math.sin(angle) * dist;
    const r = Math.hypot(sx, sz);
    const maxR = Math.max(24, arenaRadius - 9);
    if (r > maxR) {
      sx = (sx / r) * maxR;
      sz = (sz / r) * maxR;
    }

    const isEliteAlpha = waveNumber >= 3 && i === 0;
    const isRanged = !isEliteAlpha && waveNumber >= 2 && i % 2 === 1;

    if (isEliteAlpha) {
      out.push({
        id: `saf_w${waveNumber}_alpha_${i}`,
        name: names.alpha,
        x: sx,
        z: sz,
        hp: Math.round(520 * powerMult),
        damage: Math.round(28 * Math.min(2.3, powerMult)),
        speed: 6.4,
        scale: 1.75,
        isRanged: false,
        isEliteAlpha: true,
        eliteSkill: waveNumber % 2 === 1 ? 'splash_leap' : 'stun_charge',
      });
    } else if (isRanged) {
      out.push({
        id: `saf_w${waveNumber}_rng_${i}`,
        name: names.ranged,
        x: sx,
        z: sz,
        hp: Math.round(145 * powerMult),
        damage: Math.round(18 * Math.min(2.1, powerMult)),
        speed: 5.5,
        scale: 1.15,
        isRanged: true,
        isEliteAlpha: false,
      });
    } else {
      out.push({
        id: `saf_w${waveNumber}_fast_${i}`,
        name: names.fast,
        x: sx,
        z: sz,
        hp: Math.round(175 * powerMult),
        damage: Math.round(20 * Math.min(2.1, powerMult)),
        speed: 7.4,
        scale: 1.24,
        isRanged: false,
        isEliteAlpha: false,
      });
    }
  }
  return out;
}

/**
 * Computes bonus creditsLoot & dnaLoot earned from surviving safari waves and defeating Elite Alphas.
 */
export function computeSafariWaveBonusLoot(
  state: SafariWaveState,
  difficulty: number
): { bonusDna: number; bonusCredits: number } {
  const diffMult = 1 + (Math.max(1, difficulty) - 1) * 0.25;
  const bonusDna = Math.round(
    (state.wavesSurvived * 28 + state.elitesKilled * 55 + state.totalWaveKills * 8) * diffMult
  );
  const bonusCredits = Math.round(
    (state.wavesSurvived * 85 + state.elitesKilled * 165 + state.totalWaveKills * 22) * diffMult
  );
  return { bonusDna, bonusCredits };
}
