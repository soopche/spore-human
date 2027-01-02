export type GraphicsPresetId = 'potato' | 'low' | 'medium' | 'high' | 'custom';
export type DrawDistanceTier = 'near' | 'medium' | 'far' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type EffectsDetail = 'minimal' | 'low' | 'medium' | 'high';
export type FpsCapOption = 30 | 45 | 60 | 0; // 0 = unlimited

export interface GraphicsSettings {
  preset: GraphicsPresetId;
  /** Cap for WebGL devicePixelRatio (0.65..2.0). Lower dramatically speeds up tablets & integrated GPUs. */
  resolutionScale: number;
  drawDistance: DrawDistanceTier;
  shadows: ShadowQuality;
  /** Throttles/simplifies distant and ambient creature animations to save CPU in co-op & battles. */
  simplifiedAnimations: boolean;
  effectsDetail: EffectsDetail;
  /** Toggles purely decorative ground foliage (grass blades, bushes, shells) without hiding harvestables. */
  showFoliageDecor: boolean;
  /** Smoothly animates felled trees growing from sapling to full height over 180s (off by default for max FPS). */
  animateTreeGrowth: boolean;
  fpsCap: FpsCapOption;
}

export interface GraphicsPresetInfo {
  id: Exclude<GraphicsPresetId, 'custom'>;
  label: string;
  subtitle: string;
  settings: Omit<GraphicsSettings, 'preset'>;
}

export const GRAPHICS_SETTINGS_STORAGE_KEY = 'evo_shore_graphics_settings_v1';

export const GRAPHICS_PRESETS: Record<Exclude<GraphicsPresetId, 'custom'>, GraphicsPresetInfo> = {
  potato: {
    id: 'potato',
    label: 'Минимум · Планшет',
    subtitle: 'Максимальный FPS для слабых планшетов и коопа: без теней, ближняя прорисовка, простые анимации.',
    settings: {
      resolutionScale: 0.7,
      drawDistance: 'near',
      shadows: 'off',
      simplifiedAnimations: true,
      effectsDetail: 'minimal',
      showFoliageDecor: false,
      animateTreeGrowth: false,
      fpsCap: 30,
    },
  },
  low: {
    id: 'low',
    label: 'Низкая · Ноутбук',
    subtitle: 'Лёгкая графика для встроенной видеокарты: 1x масштаб, без теней, экономные эффекты.',
    settings: {
      resolutionScale: 0.9,
      drawDistance: 'medium',
      shadows: 'off',
      simplifiedAnimations: true,
      effectsDetail: 'low',
      showFoliageDecor: false,
      animateTreeGrowth: false,
      fpsCap: 45,
    },
  },
  medium: {
    id: 'medium',
    label: 'Средняя',
    subtitle: 'Баланс красоты и плавности: мягкие тени, средняя дальность, полные анимации.',
    settings: {
      resolutionScale: 1.25,
      drawDistance: 'far',
      shadows: 'medium',
      simplifiedAnimations: false,
      effectsDetail: 'medium',
      showFoliageDecor: true,
      animateTreeGrowth: false,
      fpsCap: 60,
    },
  },
  high: {
    id: 'high',
    label: 'Высокая',
    subtitle: 'Максимальная дальность, чёткие тени, богатый декор и все эффекты.',
    settings: {
      resolutionScale: 2.0,
      drawDistance: 'ultra',
      shadows: 'high',
      simplifiedAnimations: false,
      effectsDetail: 'high',
      showFoliageDecor: true,
      animateTreeGrowth: false,
      fpsCap: 0,
    },
  },
};

export function getDefaultGraphicsSettings(): GraphicsSettings {
  return {
    preset: 'medium',
    ...GRAPHICS_PRESETS.medium.settings,
  };
}

export function applyGraphicsPreset(preset: Exclude<GraphicsPresetId, 'custom'>): GraphicsSettings {
  const info = GRAPHICS_PRESETS[preset] ?? GRAPHICS_PRESETS.medium;
  return {
    preset: info.id,
    ...info.settings,
  };
}

export function detectMatchingPreset(
  s: Omit<GraphicsSettings, 'preset'>
): GraphicsPresetId {
  for (const id of ['potato', 'low', 'medium', 'high'] as const) {
    const ref = GRAPHICS_PRESETS[id].settings;
    if (
      Math.abs(s.resolutionScale - ref.resolutionScale) < 0.03 &&
      s.drawDistance === ref.drawDistance &&
      s.shadows === ref.shadows &&
      s.simplifiedAnimations === ref.simplifiedAnimations &&
      s.effectsDetail === ref.effectsDetail &&
      s.showFoliageDecor === ref.showFoliageDecor &&
      s.animateTreeGrowth === ref.animateTreeGrowth &&
      s.fpsCap === ref.fpsCap
    ) {
      return id;
    }
  }
  return 'custom';
}

export function normalizeGraphicsSettings(raw: unknown): GraphicsSettings {
  const fallback = getDefaultGraphicsSettings();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const validDraw: DrawDistanceTier[] = ['near', 'medium', 'far', 'ultra'];
  const validShadows: ShadowQuality[] = ['off', 'low', 'medium', 'high'];
  const validEffects: EffectsDetail[] = ['minimal', 'low', 'medium', 'high'];
  const validFps: FpsCapOption[] = [30, 45, 60, 0];

  const resolutionScale =
    typeof obj.resolutionScale === 'number' && Number.isFinite(obj.resolutionScale)
      ? Math.round(Math.max(0.6, Math.min(2.0, obj.resolutionScale)) * 100) / 100
      : fallback.resolutionScale;
  const drawDistance = validDraw.includes(obj.drawDistance as DrawDistanceTier)
    ? (obj.drawDistance as DrawDistanceTier)
    : fallback.drawDistance;
  const shadows = validShadows.includes(obj.shadows as ShadowQuality)
    ? (obj.shadows as ShadowQuality)
    : fallback.shadows;
  const simplifiedAnimations =
    typeof obj.simplifiedAnimations === 'boolean'
      ? obj.simplifiedAnimations
      : fallback.simplifiedAnimations;
  const effectsDetail = validEffects.includes(obj.effectsDetail as EffectsDetail)
    ? (obj.effectsDetail as EffectsDetail)
    : fallback.effectsDetail;
  const showFoliageDecor =
    typeof obj.showFoliageDecor === 'boolean'
      ? obj.showFoliageDecor
      : fallback.showFoliageDecor;
  const animateTreeGrowth =
    typeof obj.animateTreeGrowth === 'boolean'
      ? obj.animateTreeGrowth
      : fallback.animateTreeGrowth;
  const fpsCap = validFps.includes(obj.fpsCap as FpsCapOption)
    ? (obj.fpsCap as FpsCapOption)
    : fallback.fpsCap;

  const core = {
    resolutionScale,
    drawDistance,
    shadows,
    simplifiedAnimations,
    effectsDetail,
    showFoliageDecor,
    animateTreeGrowth,
    fpsCap,
  };

  return {
    preset: detectMatchingPreset(core),
    ...core,
  };
}

export function readGraphicsSettings(): GraphicsSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return getDefaultGraphicsSettings();
    }
    const raw = window.localStorage.getItem(GRAPHICS_SETTINGS_STORAGE_KEY);
    if (!raw) return getDefaultGraphicsSettings();
    return normalizeGraphicsSettings(JSON.parse(raw));
  } catch {
    return getDefaultGraphicsSettings();
  }
}

export function writeGraphicsSettings(settings: GraphicsSettings): GraphicsSettings {
  const normalized = normalizeGraphicsSettings(settings);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GRAPHICS_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export interface DrawDistanceCaps {
  maxFogFar: number;
  maxCameraFar: number;
  entityCullDist: number;
  animThrottleDist: number;
  animIntervalSec: number;
}

export function computeDrawDistanceCaps(
  tier: DrawDistanceTier,
  simplifiedAnimations: boolean
): DrawDistanceCaps {
  const base: Record<DrawDistanceTier, Omit<DrawDistanceCaps, 'animIntervalSec'>> = {
    near: {
      maxFogFar: 72,
      maxCameraFar: 120,
      entityCullDist: 64,
      animThrottleDist: 24,
    },
    medium: {
      maxFogFar: 112,
      maxCameraFar: 185,
      entityCullDist: 96,
      animThrottleDist: 38,
    },
    far: {
      maxFogFar: 165,
      maxCameraFar: 265,
      entityCullDist: 140,
      animThrottleDist: 56,
    },
    ultra: {
      maxFogFar: 240,
      maxCameraFar: 360,
      entityCullDist: 210,
      animThrottleDist: 85,
    },
  };
  const picked = base[tier] ?? base.far;
  return {
    ...picked,
    animIntervalSec: simplifiedAnimations ? (tier === 'near' ? 0.14 : 0.09) : 0,
  };
}

export function computeShadowMapSize(quality: ShadowQuality): number {
  switch (quality) {
    case 'off':
      return 0;
    case 'low':
      return 512;
    case 'medium':
      return 1024;
    case 'high':
      return 2048;
  }
}

export function computeParticleCount(baseCount: number, detail: EffectsDetail): number {
  if (baseCount <= 0) return 0;
  switch (detail) {
    case 'minimal':
      return Math.max(1, Math.round(baseCount * 0.25));
    case 'low':
      return Math.max(1, Math.round(baseCount * 0.5));
    case 'medium':
      return Math.max(1, Math.round(baseCount * 0.78));
    case 'high':
      return Math.round(baseCount);
  }
}
