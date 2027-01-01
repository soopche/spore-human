import { CreaturePalette, SkinPattern } from './dnaContract';
import { EraIndex } from './erasCatalog';
import { FactionId, SquadClass } from './factionsSystem';
import {
  BodyPosture,
  EquippedPart,
  PARTS_BY_ID,
} from './partsCatalog';
import {
  SolidWallCollider,
  computeSettlementGateWaypoint,
  isSegmentBlockedByIntactWall,
  isSettlementPerimeterBreached,
  resolveSiegePriorityTarget,
} from './wallCollision';

export type EnemyBodyArchetype =
  | 'fat_brute'
  | 'tall_giant'
  | 'winged_flier'
  | 'swift_hunter'
  | 'armored_beast'
  | 'standard';

export interface FactionSpeciesBlueprint {
  seed: number;
  archetype: EnemyBodyArchetype;
  archetypeLabel: string;
  posture: BodyPosture;
  parts: EquippedPart[];
  palette: CreaturePalette;
  scaleMult: number;
  speedMult: number;
  hpMult: number;
  hasWings: boolean;
  flightAltitude: number;
}

export const ARCHETYPE_LABELS: Record<EnemyBodyArchetype, string> = {
  fat_brute: 'Толстяк',
  tall_giant: 'Гигант',
  winged_flier: 'Крылатый',
  swift_hunter: 'Охотник',
  armored_beast: 'Броненосец',
  standard: 'Воин',
};

const BODY_IDS = [
  'body_amphibian_3',
  'body_stout_4',
  'body_slim_2',
  'body_humanoid_upright',
] as const;

const EYE_IDS = [
  'eyes_primitive',
  'eyes_stalk',
  'eyes_wide',
  'eyes_owl',
  'eyes_human',
  'eyes_predator_hawk',
  'eyes_eagle_multi',
] as const;

const EAR_IDS = [
  'ears_none',
  'ears_cat_pointed',
  'ears_wolf_tall',
  'ears_rabbit_long',
  'ears_fin_frills',
  'ears_bat_radar',
] as const;

const MOUTH_IDS = [
  'mouth_herbivore_beak',
  'mouth_amphibian_fish',
  'mouth_omnivore_smile',
  'mouth_carnivore_fangs',
  'mouth_long_jaws',
  'mouth_sapient_speech',
  'mouth_viper_fangs',
  'mouth_tusked_boar',
  'mouth_proboscis',
  'mouth_croc_jaws',
] as const;

const ARM_IDS = [
  'arms_broad_fins',
  'arms_clawed_fins',
  'arms_long_grab',
  'arms_razor_claws',
  'arms_heavy_fists',
  'arms_dexterous_hands',
  'arms_humanoid_tool',
  'arms_pincer_claws',
  'arms_mantis_blades',
  'arms_bear_paws',
] as const;

const HAND_IDS = [
  'hands_amphibian_palms',
  'hands_webbed_flippers',
  'hands_bear_paws',
  'hands_razor_claws',
  'hands_artisan_fingers',
  'hands_pincer_claws',
  'hands_heavy_knuckles',
  'hands_mantis_blades',
] as const;

const LEG_IDS = [
  'legs_webbed_hopper',
  'legs_sturdy',
  'legs_sprinter',
  'legs_leaper',
  'legs_pillar',
  'legs_climber',
  'legs_bipedal_stride',
] as const;

const WING_IDS = [
  'wings_membrane',
  'wings_feathered_small',
  'wings_eagle',
  'wings_dragon',
  'wings_dragonfly',
] as const;

const TAIL_IDS = [
  'tail_fish_fan',
  'tail_amphibian_whip',
  'tail_fluffy_plume',
  'tail_spiked_club',
  'tail_scorpion_stinger',
] as const;

const SPECIAL_IDS = [
  'special_gills_frill',
  'special_shell_armor',
  'special_ram_horns',
  'special_brain_crest',
  'special_jetpack',
] as const;

const SKIN_PATTERNS: SkinPattern[] = [
  'solid',
  'stripes',
  'spots',
  'scales',
  'tribal',
  'biolum',
  'camo',
];

const EYE_STYLES: Array<CreaturePalette['eyeStyle']> = ['round', 'slit', 'ringed', 'glow'];

const TRIBE_COLOR_PALETTES: Array<{
  primary: string;
  secondary: string;
  belly: string;
  limbs: string;
  eyeIris: string;
}> = [
  { primary: '#c2410c', secondary: '#fbbf24', belly: '#fde68a', limbs: '#9a3412', eyeIris: '#f97316' },
  { primary: '#15803d', secondary: '#a3e635', belly: '#dcfce7', limbs: '#166534', eyeIris: '#facc15' },
  { primary: '#1d4ed8', secondary: '#38bdf8', belly: '#e0f2fe', limbs: '#1e3a8a', eyeIris: '#fde047' },
  { primary: '#7e22ce', secondary: '#f472b6', belly: '#f3e8ff', limbs: '#581c87', eyeIris: '#38bdf8' },
  { primary: '#b91c1c', secondary: '#f59e0b', belly: '#fed7aa', limbs: '#7f1d1d', eyeIris: '#fef08a' },
  { primary: '#0f766e', secondary: '#2dd4bf', belly: '#ccfbf1', limbs: '#115e59', eyeIris: '#fb7185' },
  { primary: '#475569', secondary: '#cbd5e1', belly: '#f1f5f9', limbs: '#334155', eyeIris: '#f43f5e' },
  { primary: '#a16207', secondary: '#fde047', belly: '#fef9c3', limbs: '#713f12', eyeIris: '#22d3ee' },
  { primary: '#9d174d', secondary: '#fb7185', belly: '#ffe4e6', limbs: '#831843', eyeIris: '#a3e635' },
  { primary: '#3f6212', secondary: '#eab308', belly: '#ecfccb', limbs: '#365314', eyeIris: '#fb923c' },
];

export function hashSeedString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(rng: () => number, items: readonly T[]): T {
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx];
}

function safePart(
  partId: string,
  scale: number,
  length = 1.0,
  width = 1.0,
  posY = 0,
  posZ = 0
): EquippedPart | null {
  const def = PARTS_BY_ID[partId];
  if (!def) return null;
  const clampedScale = Math.max(def.minScale, Math.min(def.maxScale, scale));
  return {
    slot: def.slot,
    partId: def.id,
    attachment: def.defaultAttachment,
    scale: Math.round(clampedScale * 100) / 100,
    length: Math.round(Math.max(0.65, Math.min(1.65, length)) * 100) / 100,
    width: Math.round(Math.max(0.65, Math.min(1.65, width)) * 100) / 100,
    posY: Math.round(Math.max(-0.35, Math.min(0.35, posY)) * 100) / 100,
    posZ: Math.round(Math.max(-0.35, Math.min(0.35, posZ)) * 100) / 100,
  };
}

export interface GenerateFactionSpeciesParams {
  worldSeed: number;
  factionId: FactionId;
  eraIndex: EraIndex;
  role: SquadClass;
  warriorIndex: number;
  isCommander?: boolean;
  isRaider?: boolean;
  fallbackPrimary?: string;
  fallbackSecondary?: string;
}

/**
 * Procedurally generates an independent randomized creature species & individual body archetype
 * for an AI tribe warrior — NEVER mirroring the player's creature parts!
 * Produces diverse silhouettes: fat brutes, tall giants, winged fliers, swift hunters, armored beasts.
 */
export function generateFactionSpeciesBlueprint(
  params: GenerateFactionSpeciesParams
): FactionSpeciesBlueprint {
  const tribeSeed =
    (hashSeedString(`${params.factionId}:${params.worldSeed}`) ^ ((params.worldSeed * 2654435761) >>> 0)) >>> 0;
  const tribeRng = createMulberry32(tribeSeed);

  // 1) Tribe-level genetic DNA (shared family look across a tribe, totally independent of player!)
  const tribePaletteIdx = Math.floor(tribeRng() * TRIBE_COLOR_PALETTES.length);
  const basePal = TRIBE_COLOR_PALETTES[tribePaletteIdx];
  const tribePattern = pickFrom(tribeRng, SKIN_PATTERNS);
  const tribeEyeStyle = pickFrom(tribeRng, EYE_STYLES);

  const tribeBodyBase = pickFrom(tribeRng, BODY_IDS);
  const tribeEyeBase = pickFrom(tribeRng, EYE_IDS);
  const tribeEarBase = pickFrom(tribeRng, EAR_IDS);
  const tribeMouthBase = pickFrom(tribeRng, MOUTH_IDS);
  const tribeArmBase = pickFrom(tribeRng, ARM_IDS);
  const tribeHandBase = pickFrom(tribeRng, HAND_IDS);
  const tribeLegBase = pickFrom(tribeRng, LEG_IDS);
  const tribeTailBase = pickFrom(tribeRng, TAIL_IDS);
  const tribeWingBase = pickFrom(tribeRng, WING_IDS);
  const tribeHasWingTrait = tribeRng() < 0.34;
  const tribePostureRoll = tribeRng();

  // 2) Individual warrior variation (fat brutes, tall giants, winged fliers, swift hunters, armored beasts!)
  const indivSeed =
    (tribeSeed ^
      Math.imul(params.warriorIndex + 17, 2246822519) ^
      hashSeedString(`${params.role}:${params.isCommander ? 'cmd' : params.isRaider ? 'raid' : 'gar'}`)) >>>
    0;
  const rng = createMulberry32(indivSeed);

  let archetype: EnemyBodyArchetype;
  const archRoll = rng();
  if (params.isCommander) {
    if (archRoll < 0.38) archetype = 'tall_giant';
    else if (archRoll < 0.68) archetype = 'fat_brute';
    else if (archRoll < 0.86) archetype = 'armored_beast';
    else archetype = 'winged_flier';
  } else if (params.role === 'guardian') {
    if (archRoll < 0.42) archetype = 'fat_brute';
    else if (archRoll < 0.72) archetype = 'armored_beast';
    else if (archRoll < 0.90) archetype = 'tall_giant';
    else archetype = 'winged_flier';
  } else if (params.role === 'archer') {
    if (tribeHasWingTrait || archRoll < 0.42) archetype = 'winged_flier';
    else if (archRoll < 0.74) archetype = 'swift_hunter';
    else if (archRoll < 0.88) archetype = 'tall_giant';
    else archetype = 'standard';
  } else {
    // Infantry / Raiders get the full spread of fat, giant, winged, swift & armored creatures!
    if (archRoll < 0.24) archetype = 'fat_brute';
    else if (archRoll < 0.46) archetype = 'tall_giant';
    else if (archRoll < 0.70 || (tribeHasWingTrait && archRoll < 0.82)) archetype = 'winged_flier';
    else if (archRoll < 0.86) archetype = 'swift_hunter';
    else archetype = 'armored_beast';
  }

  // Pick posture matching archetype + tribe feel
  let posture: BodyPosture = 'quadruped';
  if (archetype === 'tall_giant') {
    posture = rng() < 0.7 ? 'upright' : 'raptor';
  } else if (archetype === 'winged_flier') {
    posture = rng() < 0.55 ? 'raptor' : 'arched';
  } else if (archetype === 'fat_brute') {
    posture = rng() < 0.5 ? 'arched' : params.eraIndex >= 1 ? 'upright' : 'quadruped';
  } else if (archetype === 'swift_hunter') {
    posture = rng() < 0.6 ? 'raptor' : 'quadruped';
  } else if (archetype === 'armored_beast') {
    posture = rng() < 0.55 ? 'quadruped' : 'arched';
  } else {
    if (tribePostureRoll < 0.34) posture = 'upright';
    else if (tribePostureRoll < 0.62) posture = 'raptor';
    else if (tribePostureRoll < 0.82) posture = 'arched';
    else posture = 'quadruped';
  }

  // Body morphs & stats per archetype
  let bodyId: string = tribeBodyBase;
  let bodyScale = 1.0;
  let bodyLength = 1.0;
  let bodyWidth = 1.0;
  let legId: string = tribeLegBase;
  let legScale = 1.0;
  let armId: string = tribeArmBase;
  let armScale = 1.0;
  let handId: string = tribeHandBase;
  let eyeId: string = rng() < 0.72 ? tribeEyeBase : pickFrom(rng, EYE_IDS);
  let earId: string = rng() < 0.78 ? tribeEarBase : pickFrom(rng, EAR_IDS);
  let mouthId: string = rng() < 0.72 ? tribeMouthBase : pickFrom(rng, MOUTH_IDS);
  let tailId: string = rng() < 0.75 ? tribeTailBase : pickFrom(rng, TAIL_IDS);
  let specialId: string | null = null;
  let wingId: string | null = null;

  let scaleMult = 1.0;
  let speedMult = 1.0;
  let hpMult = 1.0;
  let flightAltitude = 0;

  if (archetype === 'fat_brute') {
    bodyId = 'body_stout_4';
    bodyScale = 1.18 + rng() * 0.22;
    bodyWidth = 1.48 + rng() * 0.17;
    bodyLength = 0.94 + rng() * 0.16;
    legId = rng() < 0.65 ? 'legs_pillar' : 'legs_sturdy';
    legScale = 1.15 + rng() * 0.18;
    armId = rng() < 0.5 ? 'arms_heavy_fists' : 'arms_bear_paws';
    armScale = 1.18 + rng() * 0.18;
    handId = rng() < 0.5 ? 'hands_heavy_knuckles' : 'hands_bear_paws';
    if (rng() < 0.6) specialId = rng() < 0.5 ? 'special_ram_horns' : 'special_shell_armor';
    scaleMult = 1.18 + rng() * 0.16;
    speedMult = 0.80;
    hpMult = 1.38;
  } else if (archetype === 'tall_giant') {
    bodyId = rng() < 0.55 ? 'body_humanoid_upright' : 'body_stout_4';
    bodyScale = 1.24 + rng() * 0.22;
    bodyLength = 1.28 + rng() * 0.24;
    bodyWidth = 1.05 + rng() * 0.18;
    legId = rng() < 0.6 ? 'legs_bipedal_stride' : 'legs_pillar';
    legScale = 1.22 + rng() * 0.18;
    armId = rng() < 0.5 ? 'arms_long_grab' : 'arms_heavy_fists';
    armScale = 1.2 + rng() * 0.18;
    specialId = rng() < 0.65 ? 'special_ram_horns' : 'special_brain_crest';
    scaleMult = 1.28 + rng() * 0.2;
    speedMult = 0.88;
    hpMult = 1.44;
  } else if (archetype === 'winged_flier') {
    bodyId = rng() < 0.65 ? 'body_slim_2' : 'body_amphibian_3';
    bodyScale = 0.92 + rng() * 0.16;
    bodyLength = 1.04 + rng() * 0.2;
    bodyWidth = 0.84 + rng() * 0.16;
    wingId = rng() < 0.6 ? tribeWingBase : pickFrom(rng, WING_IDS);
    legId = rng() < 0.6 ? 'legs_leaper' : 'legs_sprinter';
    armId = rng() < 0.5 ? 'arms_razor_claws' : 'arms_mantis_blades';
    handId = 'hands_razor_claws';
    if (params.eraIndex >= 5 && rng() < 0.35) {
      specialId = 'special_jetpack';
    } else if (rng() < 0.45) {
      specialId = 'special_brain_crest';
    }
    scaleMult = 0.96 + rng() * 0.18;
    speedMult = 1.18;
    hpMult = 0.92;
    flightAltitude = 2.7 + rng() * 1.7;
  } else if (archetype === 'swift_hunter') {
    bodyId = 'body_slim_2';
    bodyScale = 0.88 + rng() * 0.15;
    bodyLength = 1.16 + rng() * 0.22;
    bodyWidth = 0.78 + rng() * 0.14;
    legId = rng() < 0.55 ? 'legs_sprinter' : 'legs_leaper';
    armId = rng() < 0.5 ? 'arms_razor_claws' : 'arms_mantis_blades';
    handId = rng() < 0.5 ? 'hands_razor_claws' : 'hands_mantis_blades';
    tailId = rng() < 0.55 ? 'tail_scorpion_stinger' : 'tail_amphibian_whip';
    scaleMult = 0.88 + rng() * 0.14;
    speedMult = 1.16;
    hpMult = 0.90;
  } else if (archetype === 'armored_beast') {
    bodyId = 'body_stout_4';
    bodyScale = 1.1 + rng() * 0.16;
    bodyWidth = 1.28 + rng() * 0.18;
    bodyLength = 1.04 + rng() * 0.16;
    legId = 'legs_pillar';
    armId = rng() < 0.5 ? 'arms_pincer_claws' : 'arms_heavy_fists';
    handId = 'hands_pincer_claws';
    tailId = rng() < 0.6 ? 'tail_spiked_club' : 'tail_scorpion_stinger';
    specialId = rng() < 0.65 ? 'special_shell_armor' : 'special_ram_horns';
    scaleMult = 1.12 + rng() * 0.14;
    speedMult = 0.88;
    hpMult = 1.32;
  } else {
    bodyScale = 0.94 + rng() * 0.18;
    bodyLength = 0.94 + rng() * 0.2;
    bodyWidth = 0.92 + rng() * 0.22;
    if (rng() < 0.35) {
      specialId = pickFrom(rng, SPECIAL_IDS.slice(0, 4));
    }
    scaleMult = 0.96 + rng() * 0.14;
  }

  const parts: EquippedPart[] = [];
  const pushPart = (p: EquippedPart | null) => {
    if (p) parts.push(p);
  };

  pushPart(safePart(bodyId, bodyScale, bodyLength, bodyWidth));
  pushPart(safePart(eyeId, 0.94 + rng() * 0.22));
  if (earId !== 'ears_none') {
    pushPart(safePart(earId, 0.9 + rng() * 0.28));
  }
  pushPart(safePart(mouthId, 0.92 + rng() * 0.24));
  pushPart(safePart(armId, armScale));
  pushPart(safePart(handId, Math.max(0.88, armScale * 0.96)));
  pushPart(safePart(legId, legScale));
  pushPart(safePart(tailId, 0.92 + rng() * 0.3));
  if (wingId) {
    pushPart(safePart(wingId, 1.08 + rng() * 0.26, 1.05 + rng() * 0.2, 1.0 + rng() * 0.18));
  }
  if (specialId) {
    pushPart(safePart(specialId, 1.0 + rng() * 0.2));
  }

  // Slight per-individual color shift while keeping strong tribe identity
  const palette: CreaturePalette = {
    primary: basePal.primary || params.fallbackPrimary || '#c2410c',
    secondary: basePal.secondary || params.fallbackSecondary || '#fbbf24',
    belly: basePal.belly,
    limbs: basePal.limbs,
    eyeIris: basePal.eyeIris,
    pattern: tribePattern,
    patternColor: basePal.secondary,
    eyeStyle: tribeEyeStyle,
  };

  return {
    seed: indivSeed,
    archetype,
    archetypeLabel: ARCHETYPE_LABELS[archetype],
    posture,
    parts,
    palette,
    scaleMult: Math.round(scaleMult * 100) / 100,
    speedMult: Math.round(speedMult * 100) / 100,
    hpMult: Math.round(hpMult * 100) / 100,
    hasWings: wingId !== null,
    flightAltitude: Math.round(flightAltitude * 100) / 100,
  };
}

/**
 * Computes a collision-free spawn position for a faction warrior:
 * - Garrison defenders spawn cleanly in the open courtyard (well inside `wallRadius`, never on top of the wall ring!)
 * - Raiders / external spawns start cleanly outside the West Gate (`campX - wallRadius - 4.4`) so they never wedge on exit!
 */
export function computeSafeFactionSpawnPos(
  campX: number,
  campZ: number,
  wallRadius: number,
  slotIndex: number,
  totalSlots: number,
  outsideGate = false
): { x: number; z: number } {
  const safeR = Math.max(8, wallRadius);
  if (outsideGate) {
    const spreadZ = ((slotIndex % 5) - 2) * 2.1;
    const rowBack = Math.floor(slotIndex / 5) * 2.4;
    return {
      x: campX - (safeR + 4.4 + rowBack),
      z: campZ + spreadZ,
    };
  }
  // Open courtyard ring strictly inside walls (at least 3.6m clear of perimeter wall AND 3.2m clear of central hall!)
  const innerMin = Math.min(safeR * 0.42, 4.6);
  const innerMax = Math.max(innerMin + 0.5, safeR - 3.8);
  const courtyardR = Math.min(innerMax, Math.max(innerMin, safeR * 0.54));
  const denom = Math.max(1, totalSlots);
  // Bias slightly toward the western courtyard lane facing the gate so exiting is effortless
  const angle = Math.PI + ((slotIndex - (denom - 1) * 0.5) / denom) * Math.PI * 1.45;
  return {
    x: campX + Math.cos(angle) * courtyardR,
    z: campZ + Math.sin(angle) * courtyardR,
  };
}

export interface NpcUnstuckState {
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  unstuckTimer: number;
  unstuckDirX: number;
  unstuckDirZ: number;
  consecutiveStucks: number;
}

export interface StepNpcUnstuckParams {
  posX: number;
  posZ: number;
  goalX: number;
  goalZ: number;
  intendedSpeed: number;
  dt: number;
  ownCampX: number;
  ownCampZ: number;
  ownWallRadius: number;
  seedFlip?: number;
}

export interface StepNpcUnstuckResult {
  overrideDirX: number | null;
  overrideDirZ: number | null;
  teleportToOwnGateExit: boolean;
  teleportX: number;
  teleportZ: number;
}

/**
 * Pure anti-stuck movement monitor & recovery solver:
 * - Detects when a moving warrior fails to progress >= 0.45m over 1.05s (wedged on a wall, corner, or building).
 * - First triggers a clean tangential / gate-aligned sidestep burst for 1.25s.
 * - If trapped repeatedly inside its own city walls while trying to leave, smoothly nudges it through the West Gate lane.
 */
export function stepNpcUnstuck(
  st: NpcUnstuckState,
  params: StepNpcUnstuckParams
): StepNpcUnstuckResult {
  const noOp: StepNpcUnstuckResult = {
    overrideDirX: null,
    overrideDirZ: null,
    teleportToOwnGateExit: false,
    teleportX: params.posX,
    teleportZ: params.posZ,
  };

  if (params.intendedSpeed < 0.35 || params.dt <= 0) {
    st.stuckTimer = Math.max(0, st.stuckTimer - params.dt * 1.5);
    st.unstuckTimer = Math.max(0, st.unstuckTimer - params.dt);
    st.lastCheckX = params.posX;
    st.lastCheckZ = params.posZ;
    return noOp;
  }

  if (st.unstuckTimer > 0) {
    st.unstuckTimer = Math.max(0, st.unstuckTimer - params.dt);
    const movedNow = Math.hypot(params.posX - st.lastCheckX, params.posZ - st.lastCheckZ);
    if (movedNow > 1.8) {
      st.lastCheckX = params.posX;
      st.lastCheckZ = params.posZ;
      st.consecutiveStucks = 0;
    }
    return {
      overrideDirX: st.unstuckDirX,
      overrideDirZ: st.unstuckDirZ,
      teleportToOwnGateExit: false,
      teleportX: params.posX,
      teleportZ: params.posZ,
    };
  }

  const progressed = Math.hypot(params.posX - st.lastCheckX, params.posZ - st.lastCheckZ);
  if (progressed >= 0.55) {
    st.lastCheckX = params.posX;
    st.lastCheckZ = params.posZ;
    st.stuckTimer = 0;
    st.consecutiveStucks = 0;
    return noOp;
  }

  st.stuckTimer += params.dt;
  if (st.stuckTimer < 1.05) {
    return noOp;
  }

  // Trigger unstuck recovery!
  st.stuckTimer = 0;
  st.consecutiveStucks += 1;
  st.lastCheckX = params.posX;
  st.lastCheckZ = params.posZ;

  const distFromOwnCamp = Math.hypot(params.posX - params.ownCampX, params.posZ - params.ownCampZ);
  const goalDistFromOwnCamp = Math.hypot(params.goalX - params.ownCampX, params.goalZ - params.ownCampZ);
  const tryingToExitOwnCity =
    distFromOwnCamp < params.ownWallRadius + 1.2 && goalDistFromOwnCamp > params.ownWallRadius + 2.0;

  // If stuck 2+ times trying to exit own city walls -> step cleanly to outer West Gate lane!
  if (tryingToExitOwnCity && st.consecutiveStucks >= 2) {
    st.consecutiveStucks = 0;
    st.unstuckTimer = 0;
    return {
      overrideDirX: -1,
      overrideDirZ: 0,
      teleportToOwnGateExit: true,
      teleportX: params.ownCampX - (params.ownWallRadius + 3.6),
      teleportZ: params.ownCampZ + (((params.seedFlip ?? 0) % 3) - 1) * 1.4,
    };
  }

  // Otherwise steer perpendicular + toward open gate / around obstacle
  const toGoalX = params.goalX - params.posX;
  const toGoalZ = params.goalZ - params.posZ;
  const toGoalLen = Math.hypot(toGoalX, toGoalZ) || 1;
  const gx = toGoalX / toGoalLen;
  const gz = toGoalZ / toGoalLen;

  let dirX: number;
  let dirZ: number;
  if (tryingToExitOwnCity) {
    const gateX = params.ownCampX - (params.ownWallRadius + 3.2);
    const gateZ = params.ownCampZ;
    const dx = gateX - params.posX;
    const dz = gateZ - params.posZ;
    const dLen = Math.hypot(dx, dz) || 1;
    dirX = dx / dLen;
    dirZ = dz / dLen;
  } else {
    const side = ((st.consecutiveStucks + (params.seedFlip ?? 0)) % 2 === 0) ? 1 : -1;
    // Blend 75% perpendicular tangent + 25% away/forward so warrior slides smoothly past corners
    const perpX = -gz * side;
    const perpZ = gx * side;
    dirX = perpX * 0.85 + gx * 0.25;
    dirZ = perpZ * 0.85 + gz * 0.25;
    const dLen = Math.hypot(dirX, dirZ) || 1;
    dirX /= dLen;
    dirZ /= dLen;
  }

  st.unstuckTimer = 1.25;
  st.unstuckDirX = dirX;
  st.unstuckDirZ = dirZ;
  return {
    overrideDirX: dirX,
    overrideDirZ: dirZ,
    teleportToOwnGateExit: false,
    teleportX: params.posX,
    teleportZ: params.posZ,
  };
}

/**
 * Routes a ground attacker approaching or leaving a TARGET settlement (e.g. player's city or another AI city)
 * so raiders naturally walk through the nearest breached wall / open gate instead of endlessly pressing into an intact rear wall.
 */
export function resolveTargetSettlementBreachWaypoint(
  posX: number,
  posZ: number,
  goalX: number,
  goalZ: number,
  targetCampX: number,
  targetCampZ: number,
  targetWallRadius: number,
  walls: SolidWallCollider[],
  targetOwnerId: string,
  canFly = false
): { x: number; z: number; routing: boolean } {
  if (canFly) {
    return { x: goalX, z: goalZ, routing: false };
  }
  const curDist = Math.hypot(posX - targetCampX, posZ - targetCampZ);
  const goalDist = Math.hypot(goalX - targetCampX, goalZ - targetCampZ);

  // Only route when crossing the target settlement perimeter (outside -> inside or inside -> outside)
  const crossingIn = curDist > targetWallRadius - 0.5 && goalDist < targetWallRadius - 0.5;
  const crossingOut = curDist < targetWallRadius + 0.5 && goalDist > targetWallRadius + 0.5;
  if (!crossingIn && !crossingOut) {
    return { x: goalX, z: goalZ, routing: false };
  }

  // If the target city has ANY destroyed wall/gate, route cleanly through the nearest breach!
  if (isSettlementPerimeterBreached(targetOwnerId, walls)) {
    let bestBreach: SolidWallCollider | null = null;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.ownerId !== targetOwnerId || !w.destroyed || w.isMainHall || w.isRamp || w.isStructure || w.isGateBridge) {
        continue;
      }
      const d = Math.hypot(w.centerX - posX, w.centerZ - posZ);
      if (d < bestD) {
        bestD = d;
        bestBreach = w;
      }
    }
    if (bestBreach) {
      const distToBreach = Math.hypot(bestBreach.centerX - posX, bestBreach.centerZ - posZ);
      if (distToBreach > 2.4) {
        return { x: bestBreach.centerX, z: bestBreach.centerZ, routing: true };
      }
      return { x: goalX, z: goalZ, routing: false };
    }
  }

  // If walls are still sealed, orbit cleanly to the West Gate so raiders concentrate at the gate instead of getting stuck behind rocks/east wall
  return computeSettlementGateWaypoint(
    posX,
    posZ,
    goalX,
    goalZ,
    targetCampX,
    targetCampZ,
    targetWallRadius
  );
}

export interface GatherNodeCandidate {
  index: number;
  kind: 'wood' | 'ore' | 'stone' | 'fruit';
  x: number;
  z: number;
  available: boolean;
}

/**
 * Picks a real nearby resource node OUTSIDE an AI faction's settlement walls (`wallRadius + 5 .. maxDist`)
 * so enemy gatherers visibly walk out of their city to forage/mine and can be ambushed by the player!
 */
export function pickFactionGatherTarget(
  campX: number,
  campZ: number,
  wallRadius: number,
  candidates: GatherNodeCandidate[],
  seed: number,
  maxDist = 78
): GatherNodeCandidate | null {
  const minDist = Math.max(12, wallRadius + 5.0);
  const valid: Array<{ node: GatherNodeCandidate; dist: number }> = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.available) continue;
    const d = Math.hypot(c.x - campX, c.z - campZ);
    if (d >= minDist && d <= maxDist) {
      valid.push({ node: c, dist: d });
    }
  }
  if (valid.length === 0) return null;
  // Sort nearest first and pick among the closest 8 nodes using deterministic seed for variety
  valid.sort((a, b) => a.dist - b.dist);
  const poolSize = Math.min(8, valid.length);
  const pickIdx = Math.abs(Math.floor(seed)) % poolSize;
  return valid[pickIdx].node;
}

export interface EnemyDefenderCandidate {
  id: string;
  kind: 'player' | 'ally';
  x: number;
  z: number;
  alive: boolean;
}

export interface EnemyCombatPriorityParams {
  posX: number;
  posZ: number;
  /** Seconds remaining on active provocation after taking damage from player or player's squad. */
  provokedTimer: number;
  provokedTargetKind: 'player' | 'ally' | null;
  provokedAllyId: string | null;
  /** Living player + recruited squad allies + city guard candidates. */
  defenders: EnemyDefenderCandidate[];
  /** Standard combat engage radius for spotting player/allies when not yet provoked. */
  engageRadius: number;
  /** Max pursuit range when actively provoked by ranged/melee hits. */
  provokedMaxRange?: number;
  /** Settlement ownerId being raided/besieged (e.g. 'player' / homeSettlementId), or null if not besieging. */
  siegeTargetOwnerId: string | null;
  walls: SolidWallCollider[];
  /** True for winged enemies that can fly over intact perimeter walls. */
  canFly?: boolean;
  /** True for ranged archers who can fire over/across walls at nearby defenders. */
  isRanged?: boolean;
  /**
   * When true (ground melee raiders besieging a sealed city), defenders hiding behind an intact
   * perimeter wall are treated as unreachable until a Gate/Wall segment is breached.
   */
  respectIntactWallBlocking?: boolean;
  /**
   * True when a ground raider marching toward the city moved < 0.3m over 1.0s against a closed
   * perimeter -> guarantees immediate fallback to Priority 1 Gate or Priority 2 nearest Wall!
   */
  stuckAgainstPerimeter?: boolean;
}

export interface EnemyCombatDecision {
  kind: 'player' | 'ally' | 'gate' | 'breach_wall' | 'main_hall' | 'none';
  targetId: string | null;
  wall: SolidWallCollider | null;
  x: number;
  z: number;
}

/**
 * Pure enemy combat target priority solver:
 * 1) ALWAYS retaliate immediately when hit (`provokedTimer > 0`) and prioritize living Player / Player Squad / City Guard
 *    within aggro/engage range (without an intact blocking wall for ground melee) BEFORE hitting gates or buildings!
 * 2) When besieging a sealed city and either no reachable defender is outside the walls OR a ground raider
 *    is blocked/stuck against a closed perimeter (`stuckAgainstPerimeter` / wall LOS blocked):
 *    target the nearest intact City Gate FIRST (`preferGate: true`) or nearest intact Wall SECOND.
 * 3) The instant the Gate or any wall is breached: immediately retarget living defenders / player inside
 *    or pivot straight to the Main Building (`isMainHall`).
 */
export function resolveEnemyCombatPriority(
  params: EnemyCombatPriorityParams
): EnemyCombatDecision {
  const {
    posX,
    posZ,
    provokedTimer,
    provokedTargetKind,
    provokedAllyId,
    defenders,
    engageRadius,
    siegeTargetOwnerId,
    walls,
    canFly = false,
    isRanged = false,
    respectIntactWallBlocking = false,
    stuckAgainstPerimeter = false,
  } = params;
  const provokedRange = params.provokedMaxRange ?? 65;
  const citySealed = Boolean(
    siegeTargetOwnerId && !isSettlementPerimeterBreached(siegeTargetOwnerId, walls)
  );
  const checkWallBlock = Boolean(
    respectIntactWallBlocking && !canFly && citySealed && siegeTargetOwnerId
  );

  const isBlockedBySiegeWall = (d: EnemyDefenderCandidate): boolean => {
    if (!checkWallBlock || !siegeTargetOwnerId) return false;
    return isSegmentBlockedByIntactWall(posX, posZ, d.x, d.z, walls, siegeTargetOwnerId);
  };

  let closestDefender: EnemyDefenderCandidate | null = null;
  let closestDefenderDist = Infinity;
  let closestReachable: EnemyDefenderCandidate | null = null;
  let closestReachableDist = Infinity;
  let provokedDefender: EnemyDefenderCandidate | null = null;
  let provokedDefenderDist = Infinity;
  let provokedReachable = false;

  for (let i = 0; i < defenders.length; i++) {
    const d = defenders[i];
    if (!d.alive) continue;
    const dist = Math.hypot(d.x - posX, d.z - posZ);
    const blocked = isBlockedBySiegeWall(d);

    if (dist < closestDefenderDist) {
      closestDefenderDist = dist;
      closestDefender = d;
    }
    if (!blocked && dist < closestReachableDist) {
      closestReachableDist = dist;
      closestReachable = d;
    }
    if (provokedTimer > 0) {
      const matchesProvoker =
        (provokedTargetKind === 'player' && d.kind === 'player') ||
        (provokedTargetKind === 'ally' && d.kind === 'ally' && d.id === provokedAllyId);
      if (matchesProvoker && dist <= provokedRange) {
        provokedDefender = d;
        provokedDefenderDist = dist;
        provokedReachable = !blocked || (isRanged && dist <= 18.5);
      }
    }
  }

  const pickSiegeTarget = (): EnemyCombatDecision | null => {
    if (!siegeTargetOwnerId) return null;
    const siege = resolveSiegePriorityTarget(
      siegeTargetOwnerId,
      posX,
      posZ,
      walls,
      { preferGate: true }
    );
    if (!siege.targetWall) return null;
    const kind =
      siege.stage === 'attack_hall'
        ? 'main_hall'
        : siege.targetWall.isGate
          ? 'gate'
          : 'breach_wall';
    return {
      kind,
      targetId: siege.targetWall.id,
      wall: siege.targetWall,
      x: siege.targetWall.centerX,
      z: siege.targetWall.centerZ,
    };
  };

  // Priority 0: If a ground raider got stuck against a closed perimeter, immediately switch to Gate/Wall siege
  // UNLESS a reachable defender (clear LOS, no intact wall between them) is right in melee/aggro range (<= 15.5m)!
  if (stuckAgainstPerimeter && citySealed && !canFly) {
    if (closestReachable && closestReachableDist <= 15.5) {
      return {
        kind: closestReachable.kind,
        targetId: closestReachable.id,
        wall: null,
        x: closestReachable.x,
        z: closestReachable.z,
      };
    }
    const forcedSiege = pickSiegeTarget();
    if (forcedSiege) return forcedSiege;
  }

  // Priority 1A: If a reachable defender (clear LOS) is within close/aggro range (<= 15.5m), ALWAYS engage them!
  const directPool = checkWallBlock ? closestReachable : closestDefender;
  const directDist = checkWallBlock ? closestReachableDist : closestDefenderDist;
  if (directPool && directDist <= 15.5) {
    return {
      kind: directPool.kind,
      targetId: directPool.id,
      wall: null,
      x: directPool.x,
      z: directPool.z,
    };
  }

  // Priority 1B: If recently hit by the player or an ally (even from bow/sniper range!), retaliate immediately!
  // (If ground melee raider was shot by someone hiding behind an intact sealed wall, fall through to smash Gate/Wall!)
  if (provokedDefender && provokedDefenderDist <= provokedRange && (!checkWallBlock || provokedReachable)) {
    return {
      kind: provokedDefender.kind,
      targetId: provokedDefender.id,
      wall: null,
      x: provokedDefender.x,
      z: provokedDefender.z,
    };
  }

  // Priority 1C: Engage any reachable living player or squad member within engage radius (or extended radius if provoked)
  const effectiveEngage = provokedTimer > 0 ? Math.max(engageRadius, 36) : engageRadius;
  if (directPool && directDist <= effectiveEngage) {
    return {
      kind: directPool.kind,
      targetId: directPool.id,
      wall: null,
      x: directPool.x,
      z: directPool.z,
    };
  }

  // Priority 2 & 3: Besiege City Gate FIRST while sealed -> pivot to Main Hall immediately once breached!
  const siegeDecision = pickSiegeTarget();
  if (siegeDecision) {
    return siegeDecision;
  }

  // Fallback for non-siege garrison/patrol enemies if wall-check filtered out everyone
  if (closestDefender && closestDefenderDist <= effectiveEngage) {
    return {
      kind: closestDefender.kind,
      targetId: closestDefender.id,
      wall: null,
      x: closestDefender.x,
      z: closestDefender.z,
    };
  }

  return { kind: 'none', targetId: null, wall: null, x: posX, z: posZ };
}

