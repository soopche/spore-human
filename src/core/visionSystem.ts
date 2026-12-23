import { EraIndex, getEraDefinition } from './erasCatalog';
import { EquippedPart, EyeVisionTrait, PARTS_BY_ID } from './partsCatalog';

export interface VisionInput {
  parts: EquippedPart[];
  intellect: number;
  eraIndex: EraIndex;
  timeOfDay: number; // 0..1 (day ~ 0.25..0.75)
  isUnderwater: boolean;
  nearCampLight: boolean;
  rangedSkillLevel?: number;
}

export interface VisionProfile {
  eyeName: string;
  eyeTrait: EyeVisionTrait;
  baseRangeMeters: number;
  effectiveRangeMeters: number;
  nightVisionPct: number;
  waterVisionPct: number;
  aimAccuracyPct: number;
  fogNear: number;
  fogFar: number;
  fogDensity: number;
  cameraFar: number;
  vignetteIntensity: number; // 0..0.68
  trajectoryRatio: number; // 0.22..1.0
  spreadAngleRad: number;
  nameplateRange: number;
  resourceHighlightRange: number;
  autoLockRange: number;
  hasRearDangerSense: boolean;
  hasTargetHighlight: boolean;
  isNight: boolean;
}

export function computeVisionProfile(input: VisionInput): VisionProfile {
  const eyeEq = input.parts.find((p) => p.slot === 'eyes');
  const eyeDef = eyeEq ? PARTS_BY_ID[eyeEq.partId] : PARTS_BY_ID['eyes_stalk'];
  const era = getEraDefinition(input.eraIndex);

  const eyeTrait: EyeVisionTrait = eyeDef?.eyeTrait ?? 'amphibian';
  const eyeScale = eyeEq?.scale ?? 1.0;

  let baseRange = eyeDef?.modifiers.visionRange ?? 35;
  // Bonus from other parts (e.g., eagle wings), Intellect, and Era optics/towers
  for (const p of input.parts) {
    if (p.slot === 'eyes') continue;
    const def = PARTS_BY_ID[p.partId];
    if (def?.modifiers.visionRange) baseRange += def.modifiers.visionRange;
  }

  baseRange += Math.max(0, input.intellect - 5) * 1.4;
  baseRange += era.visionRangeBonus;
  baseRange *= 0.92 + eyeScale * 0.08;
  baseRange = Math.round(Math.max(14, Math.min(180, baseRange)));

  const earEq = input.parts.find((p) => p.slot === 'ears');
  const earDef = earEq ? PARTS_BY_ID[earEq.partId] : undefined;
  const earNightBonus = earDef?.nightVision ?? 0;
  const earWaterBonus = earDef?.waterVision ?? 0;
  const earRearSense =
    earDef?.visualStyle === 'ears_cat_pointed' ||
    earDef?.visualStyle === 'ears_wolf_tall' ||
    earDef?.visualStyle === 'ears_rabbit_long' ||
    earDef?.visualStyle === 'ears_bat_radar';

  const nightVision = Math.min(1, (eyeDef?.nightVision ?? 0.4) + earNightBonus + (input.eraIndex >= 4 ? 0.12 : 0));
  const waterVision = Math.min(1, (eyeDef?.waterVision ?? 0.55) + earWaterBonus);
  const rangedLvl = input.rangedSkillLevel ?? 1;
  const aimAccuracy = Math.min(
    0.99,
    (eyeDef?.aimAccuracy ?? 0.58) +
      Math.min(0.14, (rangedLvl - 1) * 0.03) +
      Math.min(0.08, Math.max(0, input.intellect - 6) * 0.008) +
      (input.eraIndex >= 3 ? 0.04 : 0)
  );

  // Compute daylight factor (0 = deep night, 1 = bright day)
  const sunAngle = (input.timeOfDay - 0.25) * Math.PI * 2;
  const sunHeight = Math.sin(sunAngle);
  const daylight = Math.max(0, Math.min(1, (sunHeight + 0.14) / 0.55));
  const isNight = daylight < 0.35;

  let effectiveRange = baseRange;

  if (input.isUnderwater) {
    // Murky underwater unless creature has amphibian/eagle eyes or aquatic ear frills
    const waterMult = 0.26 + waterVision * 0.66;
    effectiveRange = Math.max(10, Math.round(baseRange * waterMult));
  } else if (daylight < 0.99) {
    // Night compression: poor eyes collapse down to ~12-18m, nocturnal eyes/bat radar stay crisp!
    const nightFloor = 12 + nightVision * 44;
    const nightTarget = Math.min(baseRange, Math.max(nightFloor, baseRange * (0.28 + nightVision * 0.72)));
    const campBoost = input.nearCampLight ? Math.max(14, era.nightLightRadius) : 0;
    const nightFinal = Math.min(baseRange, Math.max(nightTarget, campBoost));
    effectiveRange = Math.round(nightFinal + (baseRange - nightFinal) * daylight);
  }

  effectiveRange = Math.max(11, Math.min(190, effectiveRange));

  // Map effective range to Three.js Fog, FogExp2 & camera.far
  const fogNear = Math.max(4, effectiveRange * 0.22);
  const fogFar = Math.max(15, effectiveRange * 1.18);
  const fogDensity = Math.min(0.085, Math.max(0.0038, 1.55 / Math.max(14, effectiveRange)));
  const cameraFar = Math.min(340, Math.max(60, effectiveRange * 2.4 + 35));

  // Soft edge vignette when vision is weak (< 45m), disappears completely at sharp vision
  const vignetteIntensity =
    effectiveRange < 44
      ? Number(Math.min(0.62, ((44 - effectiveRange) / 32) * 0.58).toFixed(2))
      : 0;

  // Throwing arc preview length & ballistic spread
  const trajectoryRatio =
    eyeTrait === 'primitive'
      ? 0.24
      : Math.min(1.0, 0.35 + aimAccuracy * 0.65);

  const spreadAngleRad = Number(Math.max(0.006, (1 - aimAccuracy) * 0.14).toFixed(4));

  const nameplateRange = Math.round(Math.min(effectiveRange * 0.92, 16 + effectiveRange * 0.72));
  const resourceHighlightRange = Math.round(
    eyeTrait === 'eagle'
      ? effectiveRange * 0.9
      : eyeTrait === 'predator' || earDef?.visualStyle === 'ears_bat_radar'
        ? effectiveRange * 0.72
        : effectiveRange * 0.48
  );
  const autoLockRange = Math.round(Math.min(effectiveRange * 0.85, 10 + aimAccuracy * 46));

  return {
    eyeName: eyeDef?.name ?? 'Амфибийные круглые',
    eyeTrait,
    baseRangeMeters: baseRange,
    effectiveRangeMeters: effectiveRange,
    nightVisionPct: Math.round(nightVision * 100),
    waterVisionPct: Math.round(waterVision * 100),
    aimAccuracyPct: Math.round(aimAccuracy * 100),
    fogNear,
    fogFar,
    fogDensity,
    cameraFar,
    vignetteIntensity,
    trajectoryRatio,
    spreadAngleRad,
    nameplateRange,
    resourceHighlightRange,
    autoLockRange,
    hasRearDangerSense: eyeTrait === 'panoramic' || eyeTrait === 'eagle' || earRearSense,
    hasTargetHighlight: eyeTrait === 'predator' || eyeTrait === 'eagle' || earDef?.visualStyle === 'ears_bat_radar',
    isNight,
  };
}
