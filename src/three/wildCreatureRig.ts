import * as THREE from 'three';
import { EyeIrisStyle, SkinPattern } from '../core/dnaContract';
import {
  createContactShadowTexture,
  getCachedCreatureSkinTextures,
  getCachedEyeIrisTexture,
} from './glUtils';

export type WildArchetype =
  | 'grazer'
  | 'scuttler'
  | 'predator'
  | 'titan_grazer'
  | 'colossus_predator'
  | 'forest_flyer'
  | 'sky_hunter'
  | 'spitter'
  | 'venom_stalker'
  | 'reef_shark'
  | 'abyssal_eel'
  | 'sea_ray';

export const ALL_WILD_ARCHETYPES: readonly WildArchetype[] = [
  'grazer',
  'scuttler',
  'predator',
  'titan_grazer',
  'colossus_predator',
  'forest_flyer',
  'sky_hunter',
  'spitter',
  'venom_stalker',
  'reef_shark',
  'abyssal_eel',
  'sea_ray',
];

export interface WildVisualStyle {
  primary?: string;
  secondary?: string;
  limbs?: string;
  eye?: string;
  pattern?: SkinPattern;
}

export interface WildCreatureRig {
  root: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  limbs: THREE.Object3D[];
  wings?: THREE.Object3D[];
  pincers?: THREE.Object3D[];
  tail?: THREE.Object3D;
  head?: THREE.Object3D;
  jaw?: THREE.Object3D;
  throatSac?: THREE.Object3D;
  archetype: WildArchetype;
}

export interface WildAnimParams {
  archetype: WildArchetype;
  phase: number;
  moveSpeed: number;
  isFlying: boolean;
  isAquatic: boolean;
  state: 'wander' | 'flee' | 'chase' | 'windup' | 'lunge' | 'ko';
  elapsed: number;
}

interface WildGeometryPool {
  sphereHi: THREE.SphereGeometry;
  sphereLo: THREE.SphereGeometry;
  sphereTiny: THREE.SphereGeometry;
  eyelidCap: THREE.SphereGeometry;
  irisDisc: THREE.CircleGeometry;
  capsuleUnit: THREE.CapsuleGeometry;
  cylUnit: THREE.CylinderGeometry;
  taperCyl: THREE.CylinderGeometry;
  coneSharp: THREE.ConeGeometry;
  coneFlat: THREE.ConeGeometry;
  torusArc: THREE.TorusGeometry;
  boxUnit: THREE.BoxGeometry;
  wingBlade: THREE.ExtrudeGeometry;
  mantaWing: THREE.ExtrudeGeometry;
  sharkFin: THREE.ExtrudeGeometry;
  crabPincer: THREE.ExtrudeGeometry;
  leafEar: THREE.ExtrudeGeometry;
  shadowDisc: THREE.CircleGeometry;
}

let cachedGeoPool: WildGeometryPool | null = null;

function createWingBladeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.24);
  s.quadraticCurveTo(0.45, 0.34, 0.92, 0.16);
  s.lineTo(1.26, 0.04);
  s.lineTo(1.06, -0.14);
  s.lineTo(0.88, -0.1);
  s.lineTo(0.76, -0.26);
  s.lineTo(0.56, -0.2);
  s.lineTo(0.36, -0.32);
  s.quadraticCurveTo(0.14, -0.28, 0, -0.2);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.095,
    bevelEnabled: true,
    bevelThickness: 0.034,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.048, 0);
  geo.computeVertexNormals();
  return geo;
}

function createMantaWingGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.56);
  s.quadraticCurveTo(0.55, 0.42, 1.35, -0.05);
  s.quadraticCurveTo(0.72, -0.22, 0.25, -0.52);
  s.lineTo(0, -0.54);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.03, 0);
  geo.computeVertexNormals();
  return geo;
}

function createSharkFinGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.12, 0.55, -0.34, 0.96);
  s.quadraticCurveTo(-0.22, 0.45, -0.48, 0.02);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.035, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createCrabPincerGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.08);
  s.quadraticCurveTo(0.24, -0.18, 0.44, 0.02);
  s.quadraticCurveTo(0.58, 0.22, 0.34, 0.42);
  s.quadraticCurveTo(0.26, 0.22, 0.14, 0.16);
  s.quadraticCurveTo(0.02, 0.1, 0, -0.08);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(-0.1, 0.06, 0);
  geo.computeVertexNormals();
  return geo;
}

function createLeafEarGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.18, 0.18, 0.14, 0.56);
  s.quadraticCurveTo(0.04, 0.88, 0, 1.0);
  s.quadraticCurveTo(-0.04, 0.88, -0.14, 0.56);
  s.quadraticCurveTo(-0.18, 0.18, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -0.02);
  geo.computeVertexNormals();
  return geo;
}

export function getWildGeoPool(): WildGeometryPool {
  if (cachedGeoPool) return cachedGeoPool;
  const shadowDisc = new THREE.CircleGeometry(1, 16);
  shadowDisc.rotateX(-Math.PI / 2);

  cachedGeoPool = {
    sphereHi: new THREE.SphereGeometry(1, 14, 10),
    sphereLo: new THREE.SphereGeometry(1, 10, 8),
    sphereTiny: new THREE.SphereGeometry(1, 8, 6),
    eyelidCap: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    irisDisc: new THREE.CircleGeometry(1, 12),
    capsuleUnit: new THREE.CapsuleGeometry(0.5, 1.0, 4, 7),
    cylUnit: new THREE.CylinderGeometry(0.5, 0.5, 1.0, 8),
    taperCyl: new THREE.CylinderGeometry(0.36, 0.56, 1.0, 8),
    coneSharp: new THREE.ConeGeometry(0.5, 1.0, 6),
    coneFlat: new THREE.ConeGeometry(0.5, 1.0, 5),
    torusArc: new THREE.TorusGeometry(0.5, 0.14, 6, 10, Math.PI * 0.82),
    boxUnit: new THREE.BoxGeometry(1, 1, 1),
    wingBlade: createWingBladeGeometry(),
    mantaWing: createMantaWingGeometry(),
    sharkFin: createSharkFinGeometry(),
    crabPincer: createCrabPincerGeometry(),
    leafEar: createLeafEarGeometry(),
    shadowDisc,
  };
  return cachedGeoPool;
}

interface WildSharedMaterials {
  eyeSclera: THREE.MeshStandardMaterial;
  eyePupilDark: THREE.MeshStandardMaterial;
  eyeGlint: THREE.MeshStandardMaterial;
  noseDark: THREE.MeshStandardMaterial;
  clawBone: THREE.MeshStandardMaterial;
  toothIvory: THREE.MeshStandardMaterial;
  mouthInner: THREE.MeshStandardMaterial;
  gillDark: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
}

let cachedSharedMats: WildSharedMaterials | null = null;
const stdMatCache = new Map<string, THREE.MeshStandardMaterial>();
const irisMatCache = new Map<string, THREE.MeshStandardMaterial>();
const glowMatCache = new Map<string, THREE.MeshStandardMaterial>();

function hasDomCanvas(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

export function getWildSharedMaterials(): WildSharedMaterials {
  if (cachedSharedMats) return cachedSharedMats;
  const shadowTex = hasDomCanvas() ? createContactShadowTexture() : null;
  cachedSharedMats = {
    eyeSclera: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.1,
      metalness: 0.02,
    }),
    eyePupilDark: new THREE.MeshStandardMaterial({
      color: '#09090d',
      roughness: 0.06,
      metalness: 0.05,
    }),
    eyeGlint: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.72,
      roughness: 0.04,
    }),
    noseDark: new THREE.MeshStandardMaterial({
      color: '#1e1b24',
      roughness: 0.28,
      metalness: 0.05,
    }),
    clawBone: new THREE.MeshStandardMaterial({
      color: '#29221d',
      roughness: 0.56,
      metalness: 0.08,
    }),
    toothIvory: new THREE.MeshStandardMaterial({
      color: '#faf3e0',
      roughness: 0.26,
      metalness: 0.04,
    }),
    mouthInner: new THREE.MeshStandardMaterial({
      color: '#5b1a2a',
      roughness: 0.68,
      metalness: 0.0,
    }),
    gillDark: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.0,
    }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  };
  return cachedSharedMats;
}

function getSharedStandardMat(
  hex: string,
  roughness: number,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  const key = `${hex.toLowerCase()}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  const cached = stdMatCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
  });
  stdMatCache.set(key, mat);
  return mat;
}

function getSharedIrisMat(
  irisHex: string,
  style: EyeIrisStyle,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const key = `${irisHex.toLowerCase()}_${style}_${emissiveIntensity.toFixed(2)}`;
  const cached = irisMatCache.get(key);
  if (cached) return cached;
  const map = hasDomCanvas() ? getCachedEyeIrisTexture(irisHex, style, 2) : null;
  const mat = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : new THREE.Color(irisHex),
    map,
    emissive: emissiveIntensity > 0 ? new THREE.Color(irisHex) : new THREE.Color('#000000'),
    emissiveIntensity,
    roughness: 0.12,
    metalness: 0.04,
  });
  irisMatCache.set(key, mat);
  return mat;
}

function getSharedGlowMat(
  colorHex: string,
  emissiveHex: string,
  intensity: number
): THREE.MeshStandardMaterial {
  const key = `${colorHex.toLowerCase()}_${emissiveHex.toLowerCase()}_${intensity.toFixed(2)}`;
  const cached = glowMatCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: intensity,
    roughness: 0.22,
    metalness: 0.04,
  });
  glowMatCache.set(key, mat);
  return mat;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const c = new THREE.Color(hexA).lerp(new THREE.Color(hexB), t);
  return `#${c.getHexString()}`;
}

interface EyeSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  outwardYaw?: number;
  irisHex: string;
  irisStyle: EyeIrisStyle;
  emissive?: number;
  browStyle: 'friendly' | 'fierce' | 'armored' | 'stalked';
  browMat: THREE.Material;
  socketMat?: THREE.Material;
}

/**
 * Adds a vivid, unmistakable 3D pair of eyes (orbital socket + glossy white sclera +
 * textured colored iris + dark 3D pupil + bright catchlight glint + sculpted eyelid/brow ridge).
 * Zero shadow-casting on decorative eye parts for 60 FPS stability.
 */
function attachExpressiveEyes(parent: THREE.Object3D, spec: EyeSpec): void {
  const g = getWildGeoPool();
  const m = getWildSharedMaterials();
  const irisMat = getSharedIrisMat(spec.irisHex, spec.irisStyle, spec.emissive ?? 0);
  const r = spec.radius;
  const yaw = spec.outwardYaw ?? 0.34;

  for (const s of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.name = s < 0 ? 'wild_eye_L' : 'wild_eye_R';
    eyeGrp.position.set(s * spec.x, spec.y, spec.z);
    eyeGrp.rotation.y = s * yaw;

    // Subtle dark orbital socket rim behind sclera for sharp silhouette separation at combat distance
    const socket = new THREE.Mesh(g.sphereLo, spec.socketMat ?? spec.browMat);
    socket.scale.set(r * 1.18, r * 1.14, r * 0.85);
    socket.position.set(0, 0, -r * 0.22);
    eyeGrp.add(socket);

    // Glossy white sclera eyeball
    const sclera = new THREE.Mesh(g.sphereLo, m.eyeSclera);
    sclera.name = 'eye_sclera';
    sclera.scale.setScalar(r);
    eyeGrp.add(sclera);

    // Textured colored iris disc sitting cleanly on the front cornea
    const iris = new THREE.Mesh(g.irisDisc, irisMat);
    iris.name = 'eye_iris';
    iris.scale.setScalar(r * 0.74);
    iris.position.set(0, 0, r * 0.92);
    eyeGrp.add(iris);

    // Crisp 3D dark pupil dot (cat-slit or round) so eye reads sharply even at steep side angles
    const pupil = new THREE.Mesh(g.sphereTiny, m.eyePupilDark);
    pupil.name = 'eye_pupil';
    if (spec.irisStyle === 'slit') {
      pupil.scale.set(r * 0.16, r * 0.52, r * 0.16);
    } else {
      pupil.scale.set(r * 0.34, r * 0.34, r * 0.18);
    }
    pupil.position.set(0, 0, r * 0.94);
    eyeGrp.add(pupil);

    // Specular catchlight glint (up-left) for lively gaze
    const glint = new THREE.Mesh(g.sphereTiny, m.eyeGlint);
    glint.scale.setScalar(r * 0.17);
    glint.position.set(-r * 0.24, r * 0.26, r * 0.98);
    eyeGrp.add(glint);

    // Sculpted 3D eyelid hood & brow ridge
    const hood = new THREE.Mesh(g.eyelidCap, spec.browMat);
    hood.name = 'eye_brow';
    hood.scale.set(r * 1.12, r * 1.08, r * 1.14);
    if (spec.browStyle === 'fierce') {
      hood.rotation.set(0.32, 0, s * 0.28);
      hood.position.set(0, r * 0.08, r * 0.05);
      // Extra angled predatory brow ridge bar
      const ridge = new THREE.Mesh(g.capsuleUnit, spec.browMat);
      ridge.scale.set(r * 0.42, r * 1.15, r * 0.45);
      ridge.rotation.set(0.18, 0, Math.PI * 0.5 + s * 0.32);
      ridge.position.set(0, r * 0.88, r * 0.48);
      eyeGrp.add(ridge);
    } else if (spec.browStyle === 'armored') {
      hood.rotation.set(0.18, 0, s * 0.12);
      hood.position.set(0, r * 0.12, r * 0.04);
      const plate = new THREE.Mesh(g.boxUnit, spec.browMat);
      plate.scale.set(r * 2.1, r * 0.34, r * 1.35);
      plate.rotation.z = s * 0.16;
      plate.position.set(0, r * 0.94, r * 0.25);
      eyeGrp.add(plate);
    } else if (spec.browStyle === 'stalked') {
      hood.rotation.set(-0.08, 0, 0);
      hood.position.set(0, r * 0.1, 0);
    } else {
      // Friendly/curious arched eyelid
      hood.rotation.set(-0.14, 0, -s * 0.1);
      hood.position.set(0, r * 0.08, 0);
    }
    eyeGrp.add(hood);

    parent.add(eyeGrp);
  }
}

/**
 * Helper to create a hip/shoulder-pivoted articulated leg (thigh + knee + shin + hoof/clawed foot).
 * Origin (0,0,0) is at the hip joint; foot rests precisely at y = -hipHeight.
 */
function buildArticulatedLeg(opts: {
  hipHeight: number;
  thickness: number;
  thighMat: THREE.Material;
  shinMat: THREE.Material;
  footStyle: 'hoof' | 'clawed' | 'pillar' | 'bird';
  clawMat: THREE.Material;
}): THREE.Group {
  const g = getWildGeoPool();
  const leg = new THREE.Group();
  const h = opts.hipHeight;
  const r = opts.thickness;

  if (opts.footStyle === 'pillar') {
    const upper = new THREE.Mesh(g.taperCyl, opts.thighMat);
    upper.scale.set(r * 2.1, h * 0.56, r * 2.1);
    upper.position.set(0, -h * 0.28, 0);
    leg.add(upper);

    const lower = new THREE.Mesh(g.cylUnit, opts.shinMat);
    lower.scale.set(r * 1.95, h * 0.44, r * 1.95);
    lower.position.set(0, -h * 0.76, 0.02);
    leg.add(lower);

    const pad = new THREE.Mesh(g.sphereLo, opts.shinMat);
    pad.scale.set(r * 1.12, r * 0.48, r * 1.24);
    pad.position.set(0, -h + r * 0.44, 0.05);
    leg.add(pad);

    for (const tx of [-0.45, 0, 0.45]) {
      const toe = new THREE.Mesh(g.sphereTiny, opts.clawMat);
      toe.scale.set(r * 0.36, r * 0.3, r * 0.42);
      toe.position.set(tx * r * 1.35, -h + r * 0.28, r * 1.12);
      leg.add(toe);
    }
    return leg;
  }

  // Upper thigh
  const thigh = new THREE.Mesh(g.capsuleUnit, opts.thighMat);
  thigh.scale.set(r * 2.05, h * 0.48, r * 2.15);
  thigh.position.set(0, -h * 0.24, -r * 0.15);
  thigh.rotation.x = opts.footStyle === 'clawed' || opts.footStyle === 'bird' ? 0.24 : 0.1;
  leg.add(thigh);

  // Lower shin
  const shin = new THREE.Mesh(g.taperCyl, opts.shinMat);
  shin.scale.set(r * 1.48, h * 0.5, r * 1.48);
  shin.position.set(0, -h * 0.68, opts.footStyle === 'clawed' ? -r * 0.18 : 0.02);
  shin.rotation.x = opts.footStyle === 'clawed' || opts.footStyle === 'bird' ? -0.22 : -0.06;
  leg.add(shin);

  if (opts.footStyle === 'hoof') {
    const hoof = new THREE.Mesh(g.taperCyl, opts.clawMat);
    hoof.scale.set(r * 1.55, h * 0.18, r * 1.72);
    hoof.position.set(0, -h + h * 0.09, r * 0.25);
    leg.add(hoof);
  } else {
    const footPad = new THREE.Mesh(g.sphereLo, opts.shinMat);
    footPad.scale.set(r * 1.05, r * 0.42, r * 1.35);
    footPad.position.set(0, -h + r * 0.36, r * 0.55);
    leg.add(footPad);

    const toeCount = opts.footStyle === 'bird' ? 3 : 3;
    for (let ti = 0; ti < toeCount; ti++) {
      const ang = (ti - 1) * 0.42;
      const claw = new THREE.Mesh(g.coneSharp, opts.clawMat);
      claw.scale.set(r * 0.46, r * 1.35, r * 0.46);
      claw.rotation.set(Math.PI * 0.5 + 0.24, ang, 0);
      claw.position.set(Math.sin(ang) * r * 0.95, -h + r * 0.24, r * 1.35);
      leg.add(claw);
    }
  }
  return leg;
}

export function buildWildCreatureMesh(
  archetype: WildArchetype,
  style?: WildVisualStyle
): WildCreatureRig {
  const g = getWildGeoPool();
  const sm = getWildSharedMaterials();

  const root = new THREE.Group();
  root.name = `wild_rig_${archetype}`;
  const limbs: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const pincers: THREE.Object3D[] = [];
  let tail: THREE.Object3D | undefined;
  let head: THREE.Object3D | undefined;
  let jaw: THREE.Object3D | undefined;
  let throatSac: THREE.Object3D | undefined;

  const colorMap: Record<
    WildArchetype,
    { primary: string; secondary: string; limbs: string; eye: string; pattern: SkinPattern }
  > = {
    grazer: { primary: '#7ec850', secondary: '#f4d35e', limbs: '#5a9436', eye: '#d97706', pattern: 'spots' },
    scuttler: { primary: '#d9647a', secondary: '#6c4f99', limbs: '#a63f56', eye: '#38bdf8', pattern: 'scales' },
    predator: { primary: '#9e2a3b', secondary: '#2f294a', limbs: '#6b1c29', eye: '#fbbf24', pattern: 'stripes' },
    titan_grazer: { primary: '#569876', secondary: '#e3b566', limbs: '#3c6e55', eye: '#f59e0b', pattern: 'camo' },
    colossus_predator: { primary: '#5c1f30', secondary: '#c95b3c', limbs: '#3b1521', eye: '#f97316', pattern: 'tribal' },
    forest_flyer: { primary: '#38a3a5', secondary: '#facc15', limbs: '#226f73', eye: '#fbbf24', pattern: 'biolum' },
    sky_hunter: { primary: '#2563eb', secondary: '#f59e0b', limbs: '#1e3a8a', eye: '#fde047', pattern: 'stripes' },
    spitter: { primary: '#65a30d', secondary: '#bef264', limbs: '#3f6212', eye: '#facc15', pattern: 'spots' },
    venom_stalker: { primary: '#4c1d95', secondary: '#22c55e', limbs: '#2e1065', eye: '#4ade80', pattern: 'biolum' },
    reef_shark: { primary: '#3b6e8c', secondary: '#cbd5e1', limbs: '#1e3a5f', eye: '#fbbf24', pattern: 'stripes' },
    abyssal_eel: { primary: '#0f766e', secondary: '#22d3ee', limbs: '#115e59', eye: '#67e8f9', pattern: 'biolum' },
    sea_ray: { primary: '#4338ca', secondary: '#38bdf8', limbs: '#312e81', eye: '#7dd3fc', pattern: 'spots' },
  };

  const baseC = colorMap[archetype];
  const primary = style?.primary ?? baseC.primary;
  const secondary = style?.secondary ?? baseC.secondary;
  const limbHex = style?.limbs ?? baseC.limbs;
  const eyeHex = style?.eye ?? baseC.eye;
  const pattern = style?.pattern ?? baseC.pattern;
  const bellyHex = mixHex(secondary, '#fdf6e3', 0.45);
  const darkTrimHex = mixHex(limbHex, '#111827', 0.35);

  const skinTex = hasDomCanvas()
    ? getCachedCreatureSkinTextures(primary, secondary, secondary, pattern, 2)
    : null;

  const isArmoredShell = archetype === 'scuttler' || archetype === 'colossus_predator';
  // Per-mob bodyMat (required because WorldScene flashes bodyMat.emissive on hitFlash)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: skinTex ? 0xffffff : new THREE.Color(primary),
    map: skinTex?.map ?? null,
    bumpMap: skinTex?.bumpMap ?? null,
    bumpScale: 0.055,
    ...(skinTex?.emissiveMap
      ? {
          emissiveMap: skinTex.emissiveMap,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 0.95,
        }
      : {}),
    roughness: isArmoredShell ? 0.28 : 0.44,
    metalness: isArmoredShell ? 0.14 : 0.03,
    clearcoat: isArmoredShell ? 0.55 : 0.38,
  });

  const secMat = getSharedStandardMat(secondary, 0.36, 0.04);
  const limbMat = getSharedStandardMat(limbHex, 0.54, 0.03);
  const bellyMat = getSharedStandardMat(bellyHex, 0.62, 0.02);
  const darkTrimMat = getSharedStandardMat(darkTrimHex, 0.52, 0.06);

  if (archetype === 'grazer') {
    // Sculpted herbivore body with countershaded belly, neck, snout/muzzle, wet nose, tall leaf ears, big expressive eyes & fluffy wagging tail
    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.49, 0.44, 0.72);
    torso.position.set(0, 0.72, -0.02);
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.42, 0.32, 0.6);
    belly.position.set(0, 0.56, 0.0);
    root.add(belly);

    const chest = new THREE.Mesh(g.sphereLo, bellyMat);
    chest.scale.set(0.32, 0.3, 0.28);
    chest.position.set(0, 0.76, 0.5);
    root.add(chest);

    // Dorsal fur tuft / mane ridge along neck & back
    for (let i = 0; i < 3; i++) {
      const tuft = new THREE.Mesh(g.coneFlat, secMat);
      tuft.scale.set(0.16, 0.24 - i * 0.03, 0.28);
      tuft.rotation.x = -0.55;
      tuft.position.set(0, 1.12 - i * 0.05, 0.32 - i * 0.28);
      root.add(tuft);
    }

    // Neck & expressive head pivot
    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.98, 0.52);

    const neck = new THREE.Mesh(g.capsuleUnit, bodyMat);
    neck.scale.set(0.34, 0.36, 0.36);
    neck.rotation.x = 0.42;
    neck.position.set(0, -0.06, -0.04);
    headPivot.add(neck);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.34, 0.31, 0.37);
    cranium.position.set(0, 0.14, 0.18);
    headPivot.add(cranium);

    // Protruding herbivore muzzle & cute dark nose pad with nostrils
    const muzzle = new THREE.Mesh(g.sphereLo, bellyMat);
    muzzle.scale.set(0.24, 0.18, 0.28);
    muzzle.position.set(0, 0.05, 0.46);
    headPivot.add(muzzle);

    const lowerChin = new THREE.Mesh(g.sphereLo, bellyMat);
    lowerChin.scale.set(0.18, 0.1, 0.21);
    lowerChin.position.set(0, -0.06, 0.42);
    headPivot.add(lowerChin);

    const nose = new THREE.Mesh(g.sphereLo, sm.noseDark);
    nose.scale.set(0.11, 0.078, 0.07);
    nose.position.set(0, 0.11, 0.71);
    headPivot.add(nose);

    // Side cheek tufts & tall pointed leaf ears with lighter inner hollows
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(g.coneFlat, secMat);
      cheek.scale.set(0.12, 0.24, 0.18);
      cheek.rotation.set(0.35, s * 0.4, -s * 1.15);
      cheek.position.set(s * 0.29, 0.05, 0.2);
      headPivot.add(cheek);

      const earOuter = new THREE.Mesh(g.leafEar, bodyMat);
      earOuter.scale.set(0.65, 0.56, 0.7);
      earOuter.position.set(s * 0.19, 0.34, 0.06);
      earOuter.rotation.set(-0.22, s * 0.28, -s * 0.34);
      headPivot.add(earOuter);

      const earInner = new THREE.Mesh(g.leafEar, bellyMat);
      earInner.scale.set(0.38, 0.38, 0.45);
      earInner.position.set(s * 0.195, 0.36, 0.09);
      earInner.rotation.set(-0.22, s * 0.28, -s * 0.34);
      headPivot.add(earInner);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.24,
      y: 0.2,
      z: 0.4,
      radius: 0.105,
      outwardYaw: 0.38,
      irisHex: eyeHex,
      irisStyle: 'round',
      browStyle: 'friendly',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Fluffy bobbing tail
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.76, -0.68);
    const tailBase = new THREE.Mesh(g.capsuleUnit, bodyMat);
    tailBase.scale.set(0.2, 0.32, 0.2);
    tailBase.rotation.x = 1.05;
    tailBase.position.set(0, 0.08, -0.14);
    const tailTip = new THREE.Mesh(g.sphereLo, bellyMat);
    tailTip.scale.set(0.16, 0.16, 0.2);
    tailTip.position.set(0, 0.18, -0.32);
    tailPivot.add(tailBase, tailTip);
    root.add(tailPivot);
    tail = tailPivot;

    // 4 hip-pivoted articulated hooved legs
    for (const s of [-1, 1]) {
      const legF = buildArticulatedLeg({
        hipHeight: 0.56,
        thickness: 0.095,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'hoof',
        clawMat: sm.clawBone,
      });
      legF.position.set(s * 0.31, 0.56, 0.34);
      root.add(legF);
      limbs.push(legF);

      const legB = buildArticulatedLeg({
        hipHeight: 0.58,
        thickness: 0.11,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'hoof',
        clawMat: sm.clawBone,
      });
      legB.position.set(s * 0.33, 0.58, -0.34);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'titan_grazer') {
    // Massive gentle sauropod/behemoth with armored back osteoderms, broad horned head, heavy pillar legs & clubbed tail
    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.92, 0.78, 1.18);
    torso.position.set(0, 1.12, -0.04);
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.76, 0.48, 0.96);
    belly.position.set(0, 0.8, -0.02);
    root.add(belly);

    const shoulderHump = new THREE.Mesh(g.sphereLo, bodyMat);
    shoulderHump.scale.set(0.74, 0.62, 0.62);
    shoulderHump.position.set(0, 1.38, 0.54);
    root.add(shoulderHump);

    // Armored dorsal plates along spine
    for (let i = 0; i < 4; i++) {
      const plate = new THREE.Mesh(g.sphereLo, secMat);
      plate.scale.set(0.32 - i * 0.03, 0.18, 0.28);
      plate.position.set(0, 1.88 - i * 0.09, 0.54 - i * 0.42);
      root.add(plate);
    }

    // Arched neck & heavy horned head
    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 1.56, 0.92);

    const neck = new THREE.Mesh(g.capsuleUnit, bodyMat);
    neck.scale.set(0.56, 0.74, 0.58);
    neck.rotation.x = 0.56;
    neck.position.set(0, 0.06, 0.08);
    headPivot.add(neck);

    const dewlap = new THREE.Mesh(g.sphereLo, bellyMat);
    dewlap.scale.set(0.24, 0.34, 0.34);
    dewlap.position.set(0, -0.14, 0.24);
    headPivot.add(dewlap);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.42, 0.36, 0.5);
    cranium.position.set(0, 0.42, 0.44);
    cranium.castShadow = true;
    headPivot.add(cranium);

    const snout = new THREE.Mesh(g.boxUnit, secMat);
    snout.scale.set(0.48, 0.32, 0.42);
    snout.position.set(0, 0.32, 0.84);
    headPivot.add(snout);

    const jawMesh = new THREE.Mesh(g.boxUnit, bellyMat);
    jawMesh.scale.set(0.4, 0.15, 0.36);
    jawMesh.position.set(0, 0.14, 0.78);
    headPivot.add(jawMesh);

    const crownCrest = new THREE.Mesh(g.coneFlat, secMat);
    crownCrest.scale.set(0.48, 0.72, 0.28);
    crownCrest.rotation.x = -0.78;
    crownCrest.position.set(0, 0.72, 0.18);
    headPivot.add(crownCrest);

    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(g.sphereTiny, sm.noseDark);
      nostril.scale.set(0.055, 0.045, 0.04);
      nostril.position.set(s * 0.14, 0.36, 1.05);
      headPivot.add(nostril);

      const horn = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      horn.scale.set(0.18, 0.52, 0.18);
      horn.rotation.set(0.58, 0, -s * 0.46);
      horn.position.set(s * 0.3, 0.66, 0.64);
      headPivot.add(horn);

      const earFlap = new THREE.Mesh(g.leafEar, limbMat);
      earFlap.scale.set(0.65, 0.48, 0.5);
      earFlap.position.set(s * 0.38, 0.44, 0.28);
      earFlap.rotation.set(0.12, s * 0.5, -s * 1.15);
      headPivot.add(earFlap);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.31,
      y: 0.48,
      z: 0.7,
      radius: 0.115,
      outwardYaw: 0.44,
      irisHex: eyeHex,
      irisStyle: 'round',
      browStyle: 'armored',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Swaying clubbed tail
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.96, -1.04);
    const tailShaft = new THREE.Mesh(g.coneSharp, bodyMat);
    tailShaft.scale.set(0.46, 1.25, 0.46);
    tailShaft.rotation.x = -Math.PI * 0.5 - 0.12;
    tailShaft.position.set(0, -0.05, -0.58);
    const tailClub = new THREE.Mesh(g.sphereLo, secMat);
    tailClub.scale.set(0.26, 0.22, 0.32);
    tailClub.position.set(0, -0.14, -1.16);
    tailPivot.add(tailShaft, tailClub);
    root.add(tailPivot);
    tail = tailPivot;

    // 4 massive elephantine pillar legs
    for (const s of [-1, 1]) {
      const legF = buildArticulatedLeg({
        hipHeight: 0.92,
        thickness: 0.21,
        thighMat: limbMat,
        shinMat: limbMat,
        footStyle: 'pillar',
        clawMat: sm.clawBone,
      });
      legF.position.set(s * 0.62, 0.92, 0.54);
      root.add(legF);
      limbs.push(legF);

      const legB = buildArticulatedLeg({
        hipHeight: 0.92,
        thickness: 0.22,
        thighMat: limbMat,
        shinMat: limbMat,
        footStyle: 'pillar',
        clawMat: sm.clawBone,
      });
      legB.position.set(s * 0.62, 0.92, -0.56);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'predator' || archetype === 'colossus_predator') {
    // Fierce bipedal/hunched predator or colossal horned apex beast with articulated snapping jaw, gleaming fangs, angry brows, clawed feet & whip tail
    const isCol = archetype === 'colossus_predator';
    const sc = isCol ? 1.18 : 1.0;

    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.62 * sc, 0.58 * sc, 0.94 * sc);
    torso.position.set(0, 0.98 * sc, 0);
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.46 * sc, 0.36 * sc, 0.72 * sc);
    belly.position.set(0, 0.74 * sc, 0.08 * sc);
    root.add(belly);

    // Swept dorsal armor spikes along spine
    const spikeCount = isCol ? 5 : 4;
    for (let i = 0; i < spikeCount; i++) {
      const sp = new THREE.Mesh(g.coneSharp, isCol ? secMat : darkTrimMat);
      sp.scale.set((isCol ? 0.24 : 0.18) * sc, (isCol ? 0.52 : 0.38) * sc, (isCol ? 0.34 : 0.26) * sc);
      sp.position.set(0, (1.56 - i * 0.07) * sc, (0.48 - i * 0.33) * sc);
      sp.rotation.x = -0.45;
      root.add(sp);
    }

    // Expressive fierce head + articulated lower jaw with fangs!
    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 1.2 * sc, 0.86 * sc);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.44 * sc, 0.36 * sc, 0.46 * sc);
    cranium.position.set(0, 0.06 * sc, 0.12 * sc);
    if (isCol) cranium.castShadow = true;
    headPivot.add(cranium);

    const upperSnout = new THREE.Mesh(g.boxUnit, bodyMat);
    upperSnout.scale.set(0.44 * sc, 0.24 * sc, 0.56 * sc);
    upperSnout.position.set(0, 0.02 * sc, 0.56 * sc);
    headPivot.add(upperSnout);

    const noseBridge = new THREE.Mesh(g.sphereLo, darkTrimMat);
    noseBridge.scale.set(0.18 * sc, 0.09 * sc, 0.14 * sc);
    noseBridge.position.set(0, 0.1 * sc, 0.81 * sc);
    headPivot.add(noseBridge);

    // Upper fangs & mouth roof
    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(g.sphereTiny, sm.noseDark);
      nostril.scale.setScalar(0.036 * sc);
      nostril.position.set(s * 0.11 * sc, 0.1 * sc, 0.83 * sc);
      headPivot.add(nostril);

      const mainFang = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      mainFang.scale.set(0.078 * sc, 0.24 * sc, 0.078 * sc);
      mainFang.rotation.x = Math.PI + 0.08;
      mainFang.position.set(s * 0.15 * sc, -0.17 * sc, 0.72 * sc);
      headPivot.add(mainFang);

      const backFang = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      backFang.scale.set(0.056 * sc, 0.16 * sc, 0.056 * sc);
      backFang.rotation.x = Math.PI;
      backFang.position.set(s * 0.17 * sc, -0.13 * sc, 0.54 * sc);
      headPivot.add(backFang);
    }

    // Articulated lower jaw pivot
    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.1 * sc, 0.24 * sc);
    const jawBone = new THREE.Mesh(g.boxUnit, limbMat);
    jawBone.scale.set(0.38 * sc, 0.13 * sc, 0.52 * sc);
    jawBone.position.set(0, -0.05 * sc, 0.28 * sc);
    jawPivot.add(jawBone);
    const maw = new THREE.Mesh(g.boxUnit, sm.mouthInner);
    maw.scale.set(0.32 * sc, 0.04 * sc, 0.44 * sc);
    maw.position.set(0, 0.02 * sc, 0.26 * sc);
    jawPivot.add(maw);
    for (const s of [-1, 1]) {
      const lowFang = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      lowFang.scale.set(0.055 * sc, 0.14 * sc, 0.055 * sc);
      lowFang.position.set(s * 0.12 * sc, 0.06 * sc, 0.46 * sc);
      jawPivot.add(lowFang);
    }
    headPivot.add(jawPivot);
    jaw = jawPivot;

    // Swept pointed ears (predator) OR massive curved battle horns + crown (colossus)
    for (const s of [-1, 1]) {
      if (isCol) {
        const hornBase = new THREE.Mesh(g.torusArc, secMat);
        hornBase.scale.setScalar(0.58 * sc);
        hornBase.position.set(s * 0.34 * sc, 0.3 * sc, 0.08 * sc);
        hornBase.rotation.set(0.42, s * 0.65, -s * 0.35);
        headPivot.add(hornBase);

        const hornTip = new THREE.Mesh(g.coneSharp, sm.toothIvory);
        hornTip.scale.set(0.16 * sc, 0.56 * sc, 0.16 * sc);
        hornTip.position.set(s * 0.52 * sc, 0.56 * sc, 0.38 * sc);
        hornTip.rotation.set(0.65, 0, -s * 0.25);
        headPivot.add(hornTip);
      } else {
        const ear = new THREE.Mesh(g.leafEar, limbMat);
        ear.scale.set(0.6 * sc, 0.52 * sc, 0.6 * sc);
        ear.position.set(s * 0.28 * sc, 0.26 * sc, -0.02 * sc);
        ear.rotation.set(-0.52, s * 0.42, -s * 0.48);
        headPivot.add(ear);
      }

      const cheekSpike = new THREE.Mesh(g.coneFlat, secMat);
      cheekSpike.scale.set(0.12 * sc, 0.3 * sc, 0.16 * sc);
      cheekSpike.position.set(s * 0.38 * sc, -0.04 * sc, 0.08 * sc);
      cheekSpike.rotation.set(-0.85, s * 0.35, -s * 1.1);
      headPivot.add(cheekSpike);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.26 * sc,
      y: 0.16 * sc,
      z: 0.44 * sc,
      radius: 0.112 * sc,
      outwardYaw: 0.26,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.55,
      browStyle: 'fierce',
      browMat: darkTrimMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Articulated counterbalancing spiked tail
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.96 * sc, -0.82 * sc);
    const tailMain = new THREE.Mesh(g.coneSharp, bodyMat);
    tailMain.scale.set(0.46 * sc, 1.38 * sc, 0.46 * sc);
    tailMain.rotation.x = -Math.PI * 0.5 - 0.12;
    tailMain.position.set(0, -0.06 * sc, -0.64 * sc);
    tailPivot.add(tailMain);
    for (let t = 0; t < 2; t++) {
      const tipSp = new THREE.Mesh(g.coneSharp, secMat);
      tipSp.scale.set(0.11 * sc, 0.28 * sc, 0.16 * sc);
      tipSp.rotation.x = -0.6;
      tipSp.position.set(0, 0.05 * sc, -(0.68 + t * 0.35) * sc);
      tailPivot.add(tipSp);
    }
    root.add(tailPivot);
    tail = tailPivot;

    // Muscular clawed hind legs + forward clawed arms
    for (const s of [-1, 1]) {
      const leg = buildArticulatedLeg({
        hipHeight: 0.84 * sc,
        thickness: 0.15 * sc,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'clawed',
        clawMat: sm.toothIvory,
      });
      leg.position.set(s * 0.48 * sc, 0.84 * sc, -0.08 * sc);
      root.add(leg);
      limbs.push(leg);

      const armPivot = new THREE.Group();
      armPivot.position.set(s * 0.46 * sc, 0.92 * sc, 0.52 * sc);
      const upperArm = new THREE.Mesh(g.capsuleUnit, limbMat);
      upperArm.scale.set(0.2 * sc, 0.34 * sc, 0.2 * sc);
      upperArm.rotation.x = 0.62;
      upperArm.position.set(0, -0.14 * sc, 0.12 * sc);
      armPivot.add(upperArm);
      for (const cx of [-0.055, 0, 0.055]) {
        const talon = new THREE.Mesh(g.coneSharp, sm.toothIvory);
        talon.scale.set(0.055 * sc, 0.2 * sc, 0.055 * sc);
        talon.rotation.x = Math.PI * 0.5 + 0.45;
        talon.position.set(cx * sc, -0.28 * sc, 0.32 * sc);
        armPivot.add(talon);
      }
      root.add(armPivot);
      limbs.push(armPivot);
    }
  } else if (archetype === 'forest_flyer') {
    // Sleek forest avian glider with sculpted layered feathered wings, two-part curved beak, feathered ear tufts, vivid eyes & fanned tail feathers
    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.4, 0.36, 0.66);
    torso.position.set(0, 0.78, 0);
    torso.castShadow = true;
    root.add(torso);

    const breast = new THREE.Mesh(g.sphereLo, bellyMat);
    breast.scale.set(0.32, 0.28, 0.42);
    breast.position.set(0, 0.66, 0.24);
    root.add(breast);

    // Avian head with curved two-part beak & swept ear feather tufts
    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.96, 0.54);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.29, 0.27, 0.34);
    cranium.position.set(0, 0.1, 0.12);
    headPivot.add(cranium);

    const upperBeak = new THREE.Mesh(g.coneSharp, secMat);
    upperBeak.scale.set(0.24, 0.42, 0.2);
    upperBeak.rotation.x = Math.PI * 0.5 + 0.16;
    upperBeak.position.set(0, 0.08, 0.52);
    headPivot.add(upperBeak);

    const lowerBeak = new THREE.Mesh(g.coneSharp, darkTrimMat);
    lowerBeak.scale.set(0.18, 0.3, 0.14);
    lowerBeak.rotation.x = Math.PI * 0.5 - 0.08;
    lowerBeak.position.set(0, -0.02, 0.46);
    headPivot.add(lowerBeak);

    const crestPlume = new THREE.Mesh(g.leafEar, secMat);
    crestPlume.scale.set(0.42, 0.46, 0.5);
    crestPlume.rotation.x = -0.85;
    crestPlume.position.set(0, 0.28, 0.02);
    headPivot.add(crestPlume);

    for (const s of [-1, 1]) {
      const earTuft = new THREE.Mesh(g.leafEar, secMat);
      earTuft.scale.set(0.36, 0.42, 0.45);
      earTuft.position.set(s * 0.18, 0.24, 0.04);
      earTuft.rotation.set(-0.62, s * 0.3, -s * 0.55);
      headPivot.add(earTuft);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.21,
      y: 0.15,
      z: 0.3,
      radius: 0.098,
      outwardYaw: 0.42,
      irisHex: eyeHex,
      irisStyle: 'ringed',
      browStyle: 'friendly',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Layered tail feather fan
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.74, -0.62);
    for (const ang of [-0.3, 0, 0.3]) {
      const feather = new THREE.Mesh(g.leafEar, ang === 0 ? secMat : bodyMat);
      feather.scale.set(0.65, 0.74, 0.45);
      feather.rotation.set(-Math.PI * 0.5 + 0.15, 0, ang);
      feather.position.set(Math.sin(ang) * 0.16, 0, 0);
      tailPivot.add(feather);
    }
    root.add(tailPivot);
    tail = tailPivot;

    // Shoulder-pivoted contoured feathered wings + avian legs
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.32, 0.88, 0.08);
      const wingSpar = new THREE.Mesh(g.capsuleUnit, limbMat);
      wingSpar.scale.set(0.11, 0.52, 0.11);
      wingSpar.rotation.z = Math.PI * 0.5;
      wingSpar.position.set(s * 0.34, 0.02, 0.22);
      wingPivot.add(wingSpar);
      const wingMesh = new THREE.Mesh(g.wingBlade, bodyMat);
      wingMesh.scale.set(s * 1.05, 1.08, 1.12);
      wingMesh.rotation.x = 0.16;
      wingPivot.add(wingMesh);
      const wingTrim = new THREE.Mesh(g.wingBlade, secMat);
      wingTrim.scale.set(s * 0.96, 0.72, 0.76);
      wingTrim.rotation.x = 0.16;
      wingTrim.position.set(s * 0.14, 0.02, -0.14);
      wingPivot.add(wingTrim);
      root.add(wingPivot);
      wings.push(wingPivot);

      const leg = buildArticulatedLeg({
        hipHeight: 0.52,
        thickness: 0.072,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'bird',
        clawMat: sm.clawBone,
      });
      leg.position.set(s * 0.24, 0.52, -0.06);
      root.add(leg);
      limbs.push(leg);
    }
  } else if (archetype === 'sky_hunter') {
    // True airborne raptor-wyvern with dramatic sculpted wings, hooked predator beak, fierce brow ridges, horn-plumes, forked tail & hooked talons
    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.42, 0.35, 0.78);
    torso.position.set(0, 0.74, 0);
    torso.castShadow = true;
    root.add(torso);

    const keel = new THREE.Mesh(g.sphereLo, bellyMat);
    keel.scale.set(0.32, 0.25, 0.55);
    keel.position.set(0, 0.58, 0.18);
    root.add(keel);

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.86, 0.72);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.31, 0.26, 0.38);
    cranium.position.set(0, 0.06, 0.14);
    headPivot.add(cranium);

    // Sharp hooked raptor beak (upper + lower jaw)
    const upperBeak = new THREE.Mesh(g.coneSharp, secMat);
    upperBeak.scale.set(0.24, 0.48, 0.22);
    upperBeak.rotation.x = Math.PI * 0.5 + 0.24;
    upperBeak.position.set(0, 0.04, 0.56);
    headPivot.add(upperBeak);

    const beakHook = new THREE.Mesh(g.coneSharp, sm.clawBone);
    beakHook.scale.set(0.11, 0.22, 0.12);
    beakHook.rotation.x = Math.PI * 0.78;
    beakHook.position.set(0, -0.06, 0.75);
    headPivot.add(beakHook);

    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.04, 0.32);
    const lowBeak = new THREE.Mesh(g.coneSharp, darkTrimMat);
    lowBeak.scale.set(0.18, 0.32, 0.14);
    lowBeak.rotation.x = Math.PI * 0.5 - 0.08;
    lowBeak.position.set(0, -0.03, 0.16);
    jawPivot.add(lowBeak);
    headPivot.add(jawPivot);
    jaw = jawPivot;

    // Swept dorsal crest & twin horn-plumes
    const crest = new THREE.Mesh(g.leafEar, secMat);
    crest.scale.set(0.55, 0.65, 0.55);
    crest.rotation.x = -1.05;
    crest.position.set(0, 0.24, 0.0);
    headPivot.add(crest);

    for (const s of [-1, 1]) {
      const earPlume = new THREE.Mesh(g.coneSharp, secMat);
      earPlume.scale.set(0.12, 0.48, 0.16);
      earPlume.position.set(s * 0.22, 0.2, 0.02);
      earPlume.rotation.set(-0.95, s * 0.25, -s * 0.45);
      headPivot.add(earPlume);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.22,
      y: 0.12,
      z: 0.34,
      radius: 0.102,
      outwardYaw: 0.3,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.6,
      browStyle: 'fierce',
      browMat: darkTrimMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Forked aerodynamic tail fan
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.72, -0.74);
    for (const s of [-1, 1]) {
      const prong = new THREE.Mesh(g.leafEar, secMat);
      prong.scale.set(0.68, 0.96, 0.45);
      prong.rotation.set(-Math.PI * 0.5 + 0.1, 0, s * 0.28);
      prong.position.set(s * 0.12, 0, 0);
      tailPivot.add(prong);
    }
    root.add(tailPivot);
    tail = tailPivot;

    // Wide sculpted wings + tucked raptorial talons
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.34, 0.84, 0.12);
      const wingSpar = new THREE.Mesh(g.capsuleUnit, limbMat);
      wingSpar.scale.set(0.14, 0.78, 0.14);
      wingSpar.rotation.z = Math.PI * 0.5;
      wingSpar.position.set(s * 0.48, 0.03, 0.28);
      wingPivot.add(wingSpar);

      const wingMain = new THREE.Mesh(g.wingBlade, bodyMat);
      wingMain.scale.set(s * 1.52, 1.24, 1.42);
      wingMain.rotation.x = 0.2;
      wingMain.castShadow = true;
      wingPivot.add(wingMain);

      const wingEdge = new THREE.Mesh(g.wingBlade, secMat);
      wingEdge.scale.set(s * 1.42, 0.84, 0.88);
      wingEdge.rotation.x = 0.2;
      wingEdge.position.set(s * 0.18, 0.04, -0.18);
      wingPivot.add(wingEdge);

      const wristClaw = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      wristClaw.scale.set(0.08, 0.24, 0.08);
      wristClaw.rotation.set(Math.PI * 0.4, 0, -s * 0.4);
      wristClaw.position.set(s * 0.82, 0.05, 0.36);
      wingPivot.add(wristClaw);

      root.add(wingPivot);
      wings.push(wingPivot);
      limbs.push(wingPivot);

      // Tucked avian predator talons
      const talonGrp = new THREE.Group();
      talonGrp.position.set(s * 0.22, 0.44, 0.06);
      const shank = new THREE.Mesh(g.taperCyl, limbMat);
      shank.scale.set(0.14, 0.28, 0.14);
      shank.rotation.x = 0.35;
      talonGrp.add(shank);
      for (const tx of [-0.06, 0, 0.06]) {
        const claw = new THREE.Mesh(g.coneSharp, sm.toothIvory);
        claw.scale.set(0.055, 0.2, 0.055);
        claw.rotation.x = Math.PI + 0.35;
        claw.position.set(tx, -0.18, 0.08);
        talonGrp.add(claw);
      }
      root.add(talonGrp);
    }
  } else if (archetype === 'scuttler') {
    // Detailed coastal/rock crab with multi-plate carapace, real eye stalks + glossy eyes, mouthparts, antennae, sculpted curved pincers & 6 bent legs
    const shell = new THREE.Mesh(g.sphereHi, bodyMat);
    shell.scale.set(0.72, 0.33, 0.62);
    shell.position.set(0, 0.46, 0);
    shell.castShadow = true;
    root.add(shell);

    const bellyPlate = new THREE.Mesh(g.sphereLo, bellyMat);
    bellyPlate.scale.set(0.56, 0.18, 0.5);
    bellyPlate.position.set(0, 0.28, 0);
    root.add(bellyPlate);

    // Armored dorsal chevron plates & rim
    for (let i = 0; i < 3; i++) {
      const crest = new THREE.Mesh(g.sphereLo, secMat);
      crest.scale.set(0.52 - i * 0.1, 0.12, 0.22);
      crest.position.set(0, 0.72 - i * 0.04, 0.14 - i * 0.22);
      root.add(crest);
    }

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.52, 0.48);

    // Front visor plate & twin mandible feelers + antennae
    const visor = new THREE.Mesh(g.boxUnit, secMat);
    visor.scale.set(0.58, 0.1, 0.22);
    visor.position.set(0, 0.12, 0.02);
    headPivot.add(visor);

    for (const s of [-1, 1]) {
      // Real elevated eye stalks!
      const stalk = new THREE.Mesh(g.taperCyl, limbMat);
      stalk.scale.set(0.11, 0.28, 0.11);
      stalk.rotation.z = -s * 0.18;
      stalk.position.set(s * 0.22, 0.22, 0.02);
      headPivot.add(stalk);

      // Mouth mandibles
      const mand = new THREE.Mesh(g.coneSharp, darkTrimMat);
      mand.scale.set(0.08, 0.22, 0.08);
      mand.rotation.set(Math.PI * 0.58, -s * 0.35, 0);
      mand.position.set(s * 0.13, -0.08, 0.16);
      headPivot.add(mand);

      // Long sensory antennae
      const ant = new THREE.Mesh(g.coneSharp, secMat);
      ant.scale.set(0.036, 0.42, 0.036);
      ant.rotation.set(0.85, s * 0.42, -s * 0.28);
      ant.position.set(s * 0.18, 0.06, 0.28);
      headPivot.add(ant);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.25,
      y: 0.36,
      z: 0.08,
      radius: 0.098,
      outwardYaw: 0.24,
      irisHex: eyeHex,
      irisStyle: 'ringed',
      browStyle: 'stalked',
      browMat: secMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Twin oversized curved sculpted pincers (shoulder-pivoted) + 6 bent crab legs
    for (const s of [-1, 1]) {
      const pincerPivot = new THREE.Group();
      pincerPivot.position.set(s * 0.48, 0.4, 0.38);

      const armSeg = new THREE.Mesh(g.capsuleUnit, limbMat);
      armSeg.scale.set(0.18, 0.32, 0.18);
      armSeg.rotation.set(Math.PI * 0.45, s * 0.32, 0);
      armSeg.position.set(s * 0.08, 0, 0.16);
      pincerPivot.add(armSeg);

      const clawMain = new THREE.Mesh(g.crabPincer, secMat);
      clawMain.scale.set(s * 0.85, 0.88, 0.92);
      clawMain.position.set(s * 0.14, 0.02, 0.34);
      clawMain.rotation.y = -s * 0.35;
      pincerPivot.add(clawMain);

      const clawThumb = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      clawThumb.scale.set(0.1, 0.28, 0.1);
      clawThumb.rotation.set(Math.PI * 0.48, -s * 0.45, 0);
      clawThumb.position.set(s * 0.02, -0.02, 0.56);
      pincerPivot.add(clawThumb);

      root.add(pincerPivot);
      pincers.push(pincerPivot);

      for (let k = -1; k <= 1; k++) {
        const legPivot = new THREE.Group();
        legPivot.position.set(s * 0.56, 0.34, k * 0.24);
        const femur = new THREE.Mesh(g.capsuleUnit, limbMat);
        femur.scale.set(0.12, 0.34, 0.12);
        femur.rotation.z = -s * 1.15;
        femur.position.set(s * 0.16, 0.04, 0);
        const tarsus = new THREE.Mesh(g.coneSharp, darkTrimMat);
        tarsus.scale.set(0.11, 0.42, 0.11);
        tarsus.rotation.z = s * 0.22;
        tarsus.rotation.x = Math.PI;
        tarsus.position.set(s * 0.34, -0.14, 0);
        legPivot.add(femur, tarsus);
        root.add(legPivot);
        limbs.push(legPivot);
      }
    }
  } else if (archetype === 'spitter') {
    // Frilled acid-spitting lizard with fanned petal neck frill, glowing pulsing throat sac, reptilian snout/nostrils/fangs, vivid slit eyes & whip tail
    const glowSacMat = getSharedGlowMat('#bef264', '#84cc16', 1.35);

    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.54, 0.45, 0.8);
    torso.position.set(0, 0.74, -0.02);
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.42, 0.28, 0.65);
    belly.position.set(0, 0.54, 0);
    root.add(belly);

    // Dorsal reptile spines
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(g.coneFlat, secMat);
      sp.scale.set(0.12, 0.28 - i * 0.03, 0.2);
      sp.rotation.x = -0.45;
      sp.position.set(0, 1.18 - i * 0.06, 0.32 - i * 0.3);
      root.add(sp);
    }

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 1.06, 0.68);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.36, 0.29, 0.44);
    cranium.position.set(0, 0.06, 0.14);
    headPivot.add(cranium);

    // Multi-petal flared neck frill fan (distinct spikes + vibrant collar)
    for (let fi = -3; fi <= 3; fi++) {
      const ang = fi * 0.36;
      const petal = new THREE.Mesh(g.leafEar, fi % 2 === 0 ? secMat : glowSacMat);
      petal.scale.set(0.55, 0.62, 0.45);
      petal.position.set(Math.sin(ang) * 0.26, 0.08 + Math.cos(ang) * 0.18, -0.1);
      petal.rotation.set(-0.28, 0, -ang);
      headPivot.add(petal);
    }

    // Glowing acid throat sac (pulses gently!)
    const sac = new THREE.Mesh(g.sphereLo, glowSacMat);
    sac.scale.set(0.3, 0.25, 0.3);
    sac.position.set(0, -0.22, 0.16);
    headPivot.add(sac);
    throatSac = sac;

    // Reptilian snout + lower jaw + fangs
    const snout = new THREE.Mesh(g.taperCyl, limbMat);
    snout.scale.set(0.32, 0.44, 0.26);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.03, 0.56);
    headPivot.add(snout);

    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.06, 0.32);
    const lowJaw = new THREE.Mesh(g.boxUnit, bellyMat);
    lowJaw.scale.set(0.26, 0.1, 0.42);
    lowJaw.position.set(0, -0.03, 0.2);
    jawPivot.add(lowJaw);
    headPivot.add(jawPivot);
    jaw = jawPivot;

    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(g.sphereTiny, sm.noseDark);
      nostril.scale.setScalar(0.032);
      nostril.position.set(s * 0.08, 0.08, 0.74);
      headPivot.add(nostril);

      const fang = new THREE.Mesh(g.coneSharp, glowSacMat);
      fang.scale.set(0.052, 0.16, 0.052);
      fang.rotation.x = Math.PI;
      fang.position.set(s * 0.1, -0.07, 0.66);
      headPivot.add(fang);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.24,
      y: 0.17,
      z: 0.34,
      radius: 0.102,
      outwardYaw: 0.34,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.45,
      browStyle: 'fierce',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Long lizard whip tail
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.66, -0.78);
    const tailMain = new THREE.Mesh(g.coneSharp, bodyMat);
    tailMain.scale.set(0.38, 1.32, 0.38);
    tailMain.rotation.x = -Math.PI * 0.5 + 0.12;
    tailMain.position.set(0, -0.06, -0.62);
    tailPivot.add(tailMain);
    root.add(tailPivot);
    tail = tailPivot;

    for (const s of [-1, 1]) {
      const legF = buildArticulatedLeg({
        hipHeight: 0.58,
        thickness: 0.105,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'clawed',
        clawMat: sm.clawBone,
      });
      legF.position.set(s * 0.42, 0.58, 0.4);
      root.add(legF);
      limbs.push(legF);

      const legB = buildArticulatedLeg({
        hipHeight: 0.6,
        thickness: 0.115,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'clawed',
        clawMat: sm.clawBone,
      });
      legB.position.set(s * 0.46, 0.6, -0.4);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'venom_stalker') {
    // Sleek venomous viper-manticore predator with glowing spine venom pods, arched 3-segment scorpion stinger tail, viper fangs & glowing slit eyes
    const venomGlowMat = getSharedGlowMat('#4ade80', '#22c55e', 1.45);

    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.54, 0.44, 0.88);
    torso.position.set(0, 0.76, 0);
    torso.castShadow = true;
    root.add(torso);

    // Armored carapace bands + glowing toxic venom sacs on back
    for (let k = 0; k < 3; k++) {
      const rim = new THREE.Mesh(g.sphereLo, darkTrimMat);
      rim.scale.set(0.24 - k * 0.025, 0.1, 0.24 - k * 0.025);
      rim.position.set(0, 1.14 - k * 0.05, 0.3 - k * 0.42);
      root.add(rim);

      const pod = new THREE.Mesh(g.sphereLo, venomGlowMat);
      pod.scale.setScalar(0.155 - k * 0.018);
      pod.position.set(0, 1.24 - k * 0.05, 0.3 - k * 0.42);
      root.add(pod);
    }

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.98, 0.78);

    const cranium = new THREE.Mesh(g.sphereHi, bodyMat);
    cranium.scale.set(0.36, 0.28, 0.46);
    cranium.position.set(0, 0.06, 0.14);
    headPivot.add(cranium);

    const snout = new THREE.Mesh(g.boxUnit, limbMat);
    snout.scale.set(0.34, 0.17, 0.38);
    snout.position.set(0, 0.02, 0.48);
    headPivot.add(snout);

    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.06, 0.24);
    const lowJaw = new THREE.Mesh(g.boxUnit, darkTrimMat);
    lowJaw.scale.set(0.28, 0.09, 0.36);
    lowJaw.position.set(0, -0.03, 0.2);
    jawPivot.add(lowJaw);
    headPivot.add(jawPivot);
    jaw = jawPivot;

    for (const s of [-1, 1]) {
      const earHorn = new THREE.Mesh(g.coneSharp, darkTrimMat);
      earHorn.scale.set(0.12, 0.44, 0.14);
      earHorn.position.set(s * 0.26, 0.24, 0.02);
      earHorn.rotation.set(-0.78, s * 0.25, -s * 0.48);
      headPivot.add(earHorn);

      const fang = new THREE.Mesh(g.coneSharp, venomGlowMat);
      fang.scale.set(0.08, 0.34, 0.08);
      fang.rotation.x = Math.PI - 0.14;
      fang.position.set(s * 0.14, -0.14, 0.6);
      headPivot.add(fang);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.23,
      y: 0.14,
      z: 0.4,
      radius: 0.104,
      outwardYaw: 0.28,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.9,
      browStyle: 'fierce',
      browMat: darkTrimMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Articulated arched 3-segment scorpion stinger tail
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.84, -0.82);

    const seg1 = new THREE.Mesh(g.capsuleUnit, limbMat);
    seg1.scale.set(0.22, 0.46, 0.22);
    seg1.rotation.x = -0.85;
    seg1.position.set(0, 0.18, -0.22);
    const seg2 = new THREE.Mesh(g.capsuleUnit, darkTrimMat);
    seg2.scale.set(0.18, 0.44, 0.18);
    seg2.rotation.x = 0.25;
    seg2.position.set(0, 0.56, -0.34);
    const stingerBulb = new THREE.Mesh(g.sphereLo, venomGlowMat);
    stingerBulb.scale.set(0.14, 0.14, 0.18);
    stingerBulb.position.set(0, 0.82, -0.22);
    const stingerTip = new THREE.Mesh(g.coneSharp, venomGlowMat);
    stingerTip.scale.set(0.13, 0.42, 0.13);
    stingerTip.rotation.x = 1.2;
    stingerTip.position.set(0, 0.9, 0.02);
    tailPivot.add(seg1, seg2, stingerBulb, stingerTip);
    root.add(tailPivot);
    tail = tailPivot;

    for (const s of [-1, 1]) {
      const legF = buildArticulatedLeg({
        hipHeight: 0.6,
        thickness: 0.105,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'clawed',
        clawMat: sm.clawBone,
      });
      legF.position.set(s * 0.45, 0.6, 0.44);
      root.add(legF);
      limbs.push(legF);

      const legB = buildArticulatedLeg({
        hipHeight: 0.62,
        thickness: 0.115,
        thighMat: bodyMat,
        shinMat: limbMat,
        footStyle: 'clawed',
        clawMat: sm.clawBone,
      });
      legB.position.set(s * 0.47, 0.62, -0.42);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'reef_shark') {
    // Hydrodynamic reef/tiger/white shark with sculpted dorsal & crescent tail fins, pale underbelly, gill slits, underslung toothed jaw & fierce shark eyes
    const torso = new THREE.Mesh(g.sphereHi, bodyMat);
    torso.scale.set(0.5, 0.44, 1.16);
    torso.position.set(0, 0.36, 0);
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.4, 0.28, 0.94);
    belly.position.set(0, 0.18, 0.04);
    root.add(belly);

    // Swept sculpted dorsal fin
    const dorsal = new THREE.Mesh(g.sharkFin, limbMat);
    dorsal.scale.set(1.15, 0.78, 0.95);
    dorsal.position.set(0, 0.72, 0.22);
    root.add(dorsal);

    // Head, pointed snout, gill slits & toothed predatory mouth
    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.36, 0.88);

    const snout = new THREE.Mesh(g.coneSharp, bodyMat);
    snout.scale.set(0.76, 0.78, 0.52);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.04, 0.44);
    headPivot.add(snout);

    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.14, 0.06);
    const lowJaw = new THREE.Mesh(g.sphereLo, bellyMat);
    lowJaw.scale.set(0.28, 0.11, 0.34);
    lowJaw.position.set(0, -0.02, 0.24);
    jawPivot.add(lowJaw);
    const maw = new THREE.Mesh(g.sphereLo, sm.mouthInner);
    maw.scale.set(0.24, 0.07, 0.26);
    maw.position.set(0, 0.04, 0.22);
    jawPivot.add(maw);
    for (let ti = -2; ti <= 2; ti++) {
      const tooth = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      tooth.scale.set(0.055, 0.11, 0.045);
      tooth.rotation.x = Math.PI;
      tooth.position.set(ti * 0.085, 0.08, 0.42 - Math.abs(ti) * 0.05);
      headPivot.add(tooth);
    }
    headPivot.add(jawPivot);
    jaw = jawPivot;

    // 3 dark gill slits per flank
    for (const s of [-1, 1]) {
      for (let gi = 0; gi < 3; gi++) {
        const gill = new THREE.Mesh(g.boxUnit, sm.gillDark);
        gill.scale.set(0.03, 0.2, 0.035);
        gill.position.set(s * 0.45, 0.0, -0.24 - gi * 0.11);
        headPivot.add(gill);
      }
    }

    attachExpressiveEyes(headPivot, {
      x: 0.31,
      y: 0.1,
      z: 0.12,
      radius: 0.092,
      outwardYaw: 0.62,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.35,
      browStyle: 'fierce',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Crescent two-lobe caudal tail fin
    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.36, -1.04);
    const tailPeduncle = new THREE.Mesh(g.taperCyl, bodyMat);
    tailPeduncle.scale.set(0.32, 0.46, 0.32);
    tailPeduncle.rotation.x = Math.PI * 0.5;
    tailPeduncle.position.set(0, 0, -0.18);
    const upperFluke = new THREE.Mesh(g.sharkFin, limbMat);
    upperFluke.scale.set(1.0, 0.85, 0.78);
    upperFluke.position.set(0, 0.02, -0.28);
    const lowerFluke = new THREE.Mesh(g.sharkFin, limbMat);
    lowerFluke.scale.set(0.95, -0.58, 0.64);
    lowerFluke.position.set(0, -0.02, -0.28);
    tailPivot.add(tailPeduncle, upperFluke, lowerFluke);
    root.add(tailPivot);
    tail = tailPivot;
    limbs.push(tailPivot);

    // Swept pectoral fins
    for (const s of [-1, 1]) {
      const pecPivot = new THREE.Group();
      pecPivot.position.set(s * 0.44, 0.22, 0.32);
      const pecFin = new THREE.Mesh(g.sharkFin, limbMat);
      pecFin.scale.set(0.9, 0.76, 0.75);
      pecFin.rotation.z = -s * 1.32;
      pecFin.rotation.y = s * 0.16;
      pecPivot.add(pecFin);
      root.add(pecPivot);
      limbs.push(pecPivot);
    }
  } else if (archetype === 'abyssal_eel') {
    // Bioluminescent serpentine moray eel with glowing dorsal ribbon fin, elongated fanged jaws, whiskers & intense abyssal eyes
    const glowFinMat = getSharedGlowMat(secondary, secondary, 1.15);

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.36, 0.84);

    const headBase = new THREE.Mesh(g.sphereHi, bodyMat);
    headBase.scale.set(0.32, 0.3, 0.48);
    headBase.castShadow = true;
    headPivot.add(headBase);

    const upperJaw = new THREE.Mesh(g.boxUnit, bodyMat);
    upperJaw.scale.set(0.28, 0.14, 0.42);
    upperJaw.position.set(0, 0.04, 0.42);
    headPivot.add(upperJaw);

    const jawPivot = new THREE.Group();
    jawPivot.name = 'wild_jaw';
    jawPivot.position.set(0, -0.06, 0.16);
    const lowerJaw = new THREE.Mesh(g.boxUnit, limbMat);
    lowerJaw.scale.set(0.24, 0.1, 0.42);
    lowerJaw.position.set(0, -0.04, 0.24);
    jawPivot.add(lowerJaw);
    headPivot.add(jawPivot);
    jaw = jawPivot;

    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(g.coneSharp, sm.toothIvory);
      fang.scale.set(0.055, 0.18, 0.055);
      fang.rotation.x = Math.PI;
      fang.position.set(s * 0.1, -0.08, 0.56);
      headPivot.add(fang);

      const whisker = new THREE.Mesh(g.coneSharp, glowFinMat);
      whisker.scale.set(0.05, 0.42, 0.05);
      whisker.rotation.set(-0.6, s * 0.55, -s * 1.1);
      whisker.position.set(s * 0.3, 0.06, 0.18);
      headPivot.add(whisker);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.22,
      y: 0.12,
      z: 0.28,
      radius: 0.095,
      outwardYaw: 0.42,
      irisHex: eyeHex,
      irisStyle: 'slit',
      emissive: 0.95,
      browStyle: 'fierce',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // 5 undulating serpentine segments + glowing dorsal ribbon fin
    for (let i = 1; i <= 5; i++) {
      const segPivot = new THREE.Group();
      segPivot.position.set(0, 0.36, 0.84 - i * 0.52);
      const rad = Math.max(0.14, 0.34 - i * 0.04);
      const seg = new THREE.Mesh(g.sphereLo, i % 2 === 0 ? bodyMat : limbMat);
      seg.scale.set(rad * 0.92, rad, rad * 1.48);
      segPivot.add(seg);

      const fin = new THREE.Mesh(g.coneFlat, glowFinMat);
      fin.scale.set(0.1, 0.36 - i * 0.04, 0.36);
      fin.rotation.x = -0.35;
      fin.position.set(0, rad + 0.12, -0.04);
      segPivot.add(fin);

      root.add(segPivot);
      if (i >= 2) limbs.push(segPivot);
      if (i === 5) tail = segPivot;
    }
  } else if (archetype === 'sea_ray') {
    // Graceful electric manta ray with sculpted diamond pectoral wings, twin cephalic mouth lobes, elevated vivid eyes & barbed whip tail
    const core = new THREE.Mesh(g.sphereHi, bodyMat);
    core.scale.set(0.6, 0.22, 0.78);
    core.position.set(0, 0.32, 0);
    core.castShadow = true;
    root.add(core);

    const belly = new THREE.Mesh(g.sphereLo, bellyMat);
    belly.scale.set(0.48, 0.14, 0.64);
    belly.position.set(0, 0.2, 0);
    root.add(belly);

    const headPivot = new THREE.Group();
    headPivot.name = 'wild_head';
    headPivot.position.set(0, 0.34, 0.54);

    // Twin forward manta cephalic horn-lobes
    for (const s of [-1, 1]) {
      const lobe = new THREE.Mesh(g.coneFlat, secMat);
      lobe.scale.set(0.16, 0.46, 0.14);
      lobe.rotation.set(Math.PI * 0.5, -s * 0.22, 0);
      lobe.position.set(s * 0.28, -0.02, 0.36);
      headPivot.add(lobe);
    }

    attachExpressiveEyes(headPivot, {
      x: 0.3,
      y: 0.12,
      z: 0.12,
      radius: 0.088,
      outwardYaw: 0.5,
      irisHex: eyeHex,
      irisStyle: 'glow',
      emissive: 0.85,
      browStyle: 'friendly',
      browMat: limbMat,
    });

    root.add(headPivot);
    head = headPivot;

    // Sculpted undulating manta pectoral wings
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.36, 0.32, 0.04);
      const wingMesh = new THREE.Mesh(g.mantaWing, limbMat);
      wingMesh.scale.set(s * 1.08, 1.0, 1.06);
      wingPivot.add(wingMesh);
      const wingStripe = new THREE.Mesh(g.mantaWing, secMat);
      wingStripe.scale.set(s * 0.72, 0.6, 0.55);
      wingStripe.position.set(s * 0.18, 0.03, 0.04);
      wingPivot.add(wingStripe);
      root.add(wingPivot);
      wings.push(wingPivot);
      limbs.push(wingPivot);
    }

    const tailPivot = new THREE.Group();
    tailPivot.name = 'wild_tail';
    tailPivot.position.set(0, 0.32, -0.72);
    const whip = new THREE.Mesh(g.coneSharp, secMat);
    whip.scale.set(0.14, 1.48, 0.14);
    whip.rotation.x = -Math.PI * 0.5;
    whip.position.set(0, 0, -0.72);
    const barb = new THREE.Mesh(g.coneSharp, sm.toothIvory);
    barb.scale.set(0.08, 0.24, 0.08);
    barb.rotation.x = -Math.PI * 0.32;
    barb.position.set(0, 0.08, -0.45);
    tailPivot.add(whip, barb);
    root.add(tailPivot);
    tail = tailPivot;
    limbs.push(tailPivot);
  }

  const isAquaticArchetype =
    archetype === 'reef_shark' || archetype === 'abyssal_eel' || archetype === 'sea_ray';
  const isFlyingArchetype = archetype === 'sky_hunter';
  const shadowRadius =
    archetype === 'titan_grazer' || archetype === 'colossus_predator'
      ? 1.45
      : archetype === 'predator'
        ? 1.15
        : 0.84;

  const shadow = new THREE.Mesh(g.shadowDisc, sm.shadowMat);
  shadow.name = 'wild_contact_shadow';
  shadow.scale.setScalar(shadowRadius);
  shadow.position.y = 0.025;
  shadow.visible = !isAquaticArchetype && !isFlyingArchetype;
  shadow.castShadow = false;
  shadow.receiveShadow = false;
  root.add(shadow);

  // Explicit 60 FPS shadow safety: disable receiveShadow on all animal meshes and ensure
  // small details (eyes, pupils, lids, ears, horns, teeth, claws, spikes, contact shadow) never cast shadows.
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.receiveShadow = false;
      if (
        obj.name === 'wild_contact_shadow' ||
        obj.name.startsWith('wild_eye') ||
        obj.name.startsWith('wild_detail')
      ) {
        obj.castShadow = false;
      }
    }
  });

  return {
    root,
    bodyMat,
    limbs,
    wings: wings.length > 0 ? wings : undefined,
    pincers: pincers.length > 0 ? pincers : undefined,
    tail,
    head,
    jaw,
    throatSac,
    archetype,
  };
}

/**
 * Zero-allocation per-frame animation for all 12 detailed wild creature rigs.
 * Preserves root.scale completely so 10-minute escalation (+10% size per tier) multiplies cleanly.
 */
export function animateWildCreatureRig(
  rig: Pick<WildCreatureRig, 'limbs' | 'wings' | 'pincers' | 'tail' | 'head' | 'jaw' | 'throatSac'>,
  params: WildAnimParams
): void {
  const { archetype, phase, moveSpeed, isFlying, isAquatic, state, elapsed } = params;
  const isMoving = moveSpeed > 0.15 || isFlying || isAquatic;
  const aggro = state === 'chase' || state === 'windup' || state === 'lunge';

  // 1. Limbs & Wings
  if (isFlying || archetype === 'sky_hunter') {
    const wingList = rig.wings ?? rig.limbs;
    for (let i = 0; i < wingList.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      wingList[i].rotation.z = side * (0.12 + Math.sin(phase) * 0.58);
    }
  } else if (archetype === 'forest_flyer') {
    if (rig.wings) {
      const flapAmp = isMoving ? 0.52 : 0.14;
      const flapPhase = isMoving ? phase * 1.15 : elapsed * 2.2;
      for (let i = 0; i < rig.wings.length; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        rig.wings[i].rotation.z = side * (0.2 + Math.sin(flapPhase) * flapAmp);
      }
    }
    if (isMoving) {
      for (let li = 0; li < rig.limbs.length; li++) {
        rig.limbs[li].rotation.x = Math.sin(phase + li * Math.PI) * 0.44;
      }
    }
  } else if (archetype === 'sea_ray') {
    const wingList = rig.wings ?? rig.limbs;
    for (let i = 0; i < wingList.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      wingList[i].rotation.z = side * Math.sin(phase * 0.85) * 0.36;
    }
  } else if (archetype === 'abyssal_eel') {
    for (let li = 0; li < rig.limbs.length; li++) {
      rig.limbs[li].rotation.y = Math.sin(phase - li * 0.72) * 0.34;
    }
  } else if (archetype === 'reef_shark') {
    for (let li = 0; li < rig.limbs.length; li++) {
      if (li === 0) {
        rig.limbs[li].rotation.y = Math.sin(phase * 1.15) * 0.46;
      } else {
        rig.limbs[li].rotation.x = Math.sin(phase * 0.7 + li) * 0.16;
      }
    }
  } else if (archetype === 'scuttler') {
    if (isMoving) {
      for (let li = 0; li < rig.limbs.length; li++) {
        rig.limbs[li].rotation.y = Math.sin(phase * 1.45 + li * 1.1) * 0.32;
      }
    }
    if (rig.pincers) {
      const snap = state === 'windup' ? 0.5 : state === 'lunge' ? -0.35 : aggro ? 0.25 : 0.0;
      for (let pi = 0; pi < rig.pincers.length; pi++) {
        const side = pi % 2 === 0 ? -1 : 1;
        rig.pincers[pi].rotation.x = -snap + Math.sin(elapsed * 3.1 + pi) * 0.08;
        rig.pincers[pi].rotation.y = side * (snap * 0.35);
      }
    }
  } else if (isMoving) {
    // Quadruped / bipedal stride around hip pivots
    for (let li = 0; li < rig.limbs.length; li++) {
      const alt = li % 2 === 0 ? 0 : Math.PI;
      const diag = li >= 2 ? Math.PI * 0.65 : 0;
      rig.limbs[li].rotation.x = Math.sin(phase + alt + diag) * 0.46;
    }
  } else {
    // Gently return legs to neutral standing pose when idle
    for (let li = 0; li < rig.limbs.length; li++) {
      rig.limbs[li].rotation.x *= 0.85;
    }
  }

  // 2. Smooth tail swish & pitch balance
  if (rig.tail && archetype !== 'reef_shark' && archetype !== 'abyssal_eel') {
    const swishFreq = isMoving ? phase * 0.95 : elapsed * 2.1;
    const swishAmp = isMoving ? 0.34 : 0.14;
    rig.tail.rotation.y = Math.sin(swishFreq) * swishAmp;
    rig.tail.rotation.x = Math.cos(swishFreq * 0.5) * 0.08 + (state === 'windup' ? 0.18 : 0);
  }

  // 3. Subtle head bob / forward hunting lean
  if (rig.head) {
    const bob = isMoving ? Math.sin(phase * 2) * 0.06 : Math.sin(elapsed * 2.4) * 0.035;
    const lean = state === 'windup' ? -0.18 : state === 'lunge' ? 0.24 : aggro ? 0.1 : 0;
    rig.head.rotation.x = bob + lean;
  }

  // 4. Articulated jaw snarl/bite
  if (rig.jaw) {
    const targetOpen =
      state === 'windup'
        ? 0.42
        : state === 'lunge'
          ? 0.54
          : aggro
            ? 0.18 + Math.sin(elapsed * 6.5) * 0.08
            : 0.04 + Math.sin(elapsed * 2.0) * 0.025;
    rig.jaw.rotation.x = targetOpen;
  }

  // 5. Spitter glowing throat sac pulse
  if (rig.throatSac) {
    const pulse = 1 + Math.sin(elapsed * (aggro ? 8.5 : 3.2)) * (aggro ? 0.14 : 0.06);
    rig.throatSac.scale.set(0.3 * pulse, 0.25 * pulse, 0.3 * pulse);
  }
}
