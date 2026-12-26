import * as THREE from 'three';
import { CreaturePalette, SkinPattern } from '../core/dnaContract';
import { SquadClass } from '../core/factionsSystem';
import {
  BodyPoseConfig,
  BodyPosture,
  DEFAULT_ORGAN_PLACEMENTS,
  EquippedPart,
  InternalOrganId,
  OrganPlacement,
  PARTS_BY_ID,
  WingFlightType,
  normalizeBodyPose,
} from '../core/partsCatalog';
import {
  createContactShadowTexture,
  createCreatureSkinTexture,
  createEyeIrisTexture,
  getCachedCreatureSkinTextures,
} from './glUtils';

export interface CreatureAnimState {
  moveSpeed: number;
  walkPhase: number;
  isSwimming: boolean;
  isGrounded: boolean;
  isGliding: boolean;
  isFlying?: boolean;
  isHovering?: boolean;
  attackProgress: number; // 0..1 when attacking, 0 = idle
  comboStep?: 1 | 2 | 3;
  isAimingRanged?: boolean;
  rangedRecoil?: number; // 0..1 right after shooting
  isGuarding?: boolean;
  turnBank?: number; // -1..1 turning roll
  hitFlash: number; // 0..1 white hit flash
  squashY: number; // 1 = neutral
  time: number;
  equippedMeleeWeapon?: string;
  equippedRangedWeapon?: string;
}

export interface EditorOrgansVisualConfig {
  enabled: boolean;
  organs: InternalOrganId[];
  placements?: Partial<Record<InternalOrganId, OrganPlacement>>;
  selectedOrganId?: InternalOrganId | null;
}

export interface CreatureRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tailGroup: THREE.Group;
  wingsGroup: THREE.Group | null;
  wingType: WingFlightType;
  eyelids: THREE.Mesh[];
  weaponMeshes: Record<string, THREE.Group>;
  rangedWeaponMeshes: Record<string, THREE.Group>;
  contactShadow: THREE.Mesh;
  skinMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshPhysicalMaterial;
  /** Editor-only torso raycast targets for click-to-place organs (empty in gameplay). */
  organBodyTargets?: THREE.Object3D[];
  /** Converts a world-space point clicked on the creature torso into normalized OrganPlacement (-1..+1). */
  worldPointToOrganPlacement?: (worldPoint: THREE.Vector3) => OrganPlacement;
  update: (state: CreatureAnimState) => void;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function createClawedFoot(
  skinMat: THREE.Material,
  clawMat: THREE.Material,
  webbed: boolean,
  scale: number,
  clawMult = 1.0
): THREE.Group {
  const foot = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.SphereGeometry(0.16 * scale, 10, 8), skinMat);
  pad.scale.set(1.25, 0.45, 1.35);
  pad.position.set(0, 0.06 * scale, 0.06 * scale);
  foot.add(pad);

  const toeAngles = [-0.42, 0, 0.42];
  for (const ang of toeAngles) {
    const toePivot = new THREE.Group();
    toePivot.rotation.y = ang;
    toePivot.position.set(0, 0.05 * scale, 0.1 * scale);

    const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.042 * scale, 0.12 * scale, 4, 7), skinMat);
    toe.rotation.x = Math.PI / 2;
    toe.position.z = 0.09 * scale;
    toePivot.add(toe);

    const claw = new THREE.Mesh(
      new THREE.ConeGeometry(0.032 * scale * clawMult, 0.1 * scale * clawMult, 6),
      clawMat
    );
    claw.rotation.x = Math.PI / 2 + 0.18;
    claw.position.set(0, -0.005 * scale, 0.19 * scale);
    toePivot.add(claw);

    foot.add(toePivot);
  }

  if (webbed) {
    const webGeo = new THREE.CircleGeometry(0.21 * scale, 10, -Math.PI * 0.35, Math.PI * 0.7);
    webGeo.rotateX(-Math.PI / 2);
    const web = new THREE.Mesh(webGeo, skinMat);
    web.position.set(0, 0.035 * scale, 0.09 * scale);
    foot.add(web);
  }

  return foot;
}

function buildMeleeWeaponMeshes(
  disposableMats: THREE.Material[]
): Record<string, THREE.Group> {
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#dbe4ee', roughness: 0.25, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e5b84b', roughness: 0.3, metalness: 0.7 });
  const energyMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  disposableMats.push(woodMat, stoneMat, steelMat, brassMat, energyMat);

  const map: Record<string, THREE.Group> = {};

  // 1. Stick / Club
  const stick = new THREE.Group();
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.25, 8), woodMat);
  stickShaft.rotation.x = Math.PI / 2 - 0.35;
  stickShaft.position.set(0, 0.15, 0.38);
  stickShaft.castShadow = true;
  stick.add(stickShaft);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), woodMat);
  knot.position.set(0, 0.34, 0.92);
  stick.add(knot);
  map['melee_stick'] = stick;

  // 2. Stone Spear
  const spear = new THREE.Group();
  const spShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.75, 8), woodMat);
  spShaft.rotation.x = Math.PI / 2 - 0.28;
  spShaft.position.set(0, 0.16, 0.62);
  spShaft.castShadow = true;
  spear.add(spShaft);
  const spHead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 6), stoneMat);
  spHead.rotation.x = Math.PI / 2 - 0.28;
  spHead.position.set(0, 0.42, 1.52);
  spear.add(spHead);
  map['melee_spear'] = spear;

  // 3. Forged Steel Sword
  const sword = new THREE.Group();
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.32, 7), woodMat);
  hilt.rotation.x = Math.PI / 2 - 0.32;
  hilt.position.set(0, 0.04, 0.06);
  sword.add(hilt);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), brassMat);
  guard.position.set(0, 0.1, 0.22);
  sword.add(guard);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.03, 1.25), steelMat);
  blade.rotation.x = -0.32;
  blade.position.set(0, 0.3, 0.82);
  blade.castShadow = true;
  sword.add(blade);
  map['melee_sword'] = sword;

  // 4. Officer Saber
  const saber = new THREE.Group();
  const sbGuard = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12, Math.PI), brassMat);
  sbGuard.position.set(0, 0.08, 0.18);
  saber.add(sbGuard);
  const sbBlade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 1.38), steelMat);
  sbBlade.rotation.x = -0.36;
  sbBlade.position.set(0, 0.34, 0.88);
  sbBlade.castShadow = true;
  saber.add(sbBlade);
  map['melee_saber'] = saber;

  // 5. Capital Energy Blade
  const energy = new THREE.Group();
  const eHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.38, 8), brassMat);
  eHilt.rotation.x = Math.PI / 2 - 0.32;
  eHilt.position.set(0, 0.06, 0.12);
  energy.add(eHilt);
  const eBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 1.48, 8), energyMat);
  eBeam.rotation.x = Math.PI / 2 - 0.32;
  eBeam.position.set(0, 0.35, 0.92);
  energy.add(eBeam);
  map['melee_energy_blade'] = energy;

  // 6. Modern Tactical Combat Knife (Era 6 — matte carbon steel blade, serrated spine, double guard & ribbed grip)
  const knife = new THREE.Group();
  const tacticalBlackMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.65 });
  const rubberGripMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88, metalness: 0.1 });
  const bladeEdgeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.25, metalness: 0.85 });
  disposableMats.push(tacticalBlackMat, rubberGripMat, bladeEdgeMat);

  const kGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.36, 8), rubberGripMat);
  kGrip.rotation.x = Math.PI / 2 - 0.25;
  kGrip.position.set(0, 0.05, 0.12);
  const kPommel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.06), tacticalBlackMat);
  kPommel.position.set(0, 0.01, -0.05);
  const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.065), tacticalBlackMat);
  kGuard.position.set(0, 0.11, 0.31);
  const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.105, 0.86), tacticalBlackMat);
  kBlade.rotation.x = -0.25;
  kBlade.position.set(0, 0.24, 0.74);
  kBlade.castShadow = true;
  const kEdge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.82), bladeEdgeMat);
  kEdge.rotation.x = -0.25;
  kEdge.position.set(0, 0.19, 0.75);
  const kTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.28, 4), bladeEdgeMat);
  kTip.rotation.x = Math.PI / 2 - 0.25;
  kTip.scale.set(0.45, 1.0, 1.0);
  kTip.position.set(0, 0.35, 1.24);
  knife.add(kGrip, kPommel, kGuard, kBlade, kEdge, kTip);
  map['melee_tactical_knife'] = knife;

  return map;
}

function buildRangedWeaponMeshes(
  disposableMats: THREE.Material[]
): Record<string, THREE.Group> {
  const woodMat = new THREE.MeshStandardMaterial({ color: '#854d27', roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.85 });
  const stringMat = new THREE.MeshStandardMaterial({ color: '#f5ecd7', roughness: 0.65 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.3, metalness: 0.72 });
  const fletchMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  disposableMats.push(woodMat, darkWoodMat, stringMat, stoneMat, steelMat, brassMat, fletchMat, plasmaMat);

  const map: Record<string, THREE.Group> = {};

  // 0. Sling + Held Stone
  const stoneGrp = new THREE.Group();
  const pouch = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), darkWoodMat);
  pouch.position.set(0, 0, 0.18);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), stoneMat);
  rock.position.set(0, 0.03, 0.22);
  stoneGrp.add(pouch, rock);
  map['ranged_stone'] = stoneGrp;

  // 1. Hunting Javelin
  const jav = new THREE.Group();
  const jShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.55, 7), woodMat);
  jShaft.rotation.x = Math.PI / 2;
  jShaft.position.set(0, 0.06, 0.42);
  const jHead = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 6), stoneMat);
  jHead.rotation.x = Math.PI / 2;
  jHead.position.set(0, 0.06, 1.24);
  const jFletch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.22), fletchMat);
  jFletch.position.set(0, 0.06, -0.25);
  jav.add(jShaft, jHead, jFletch);
  map['ranged_javelin'] = jav;

  // 2. Curved Wooden Recurve Bow + Bowstring + Notched Arrow (grip centered in hand, shoots +Z!)
  const bow = new THREE.Group();
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.66, -0.26),
    new THREE.Vector3(0, -0.44, -0.02),
    new THREE.Vector3(0, -0.2, 0.08),
    new THREE.Vector3(0, 0.0, 0.11),
    new THREE.Vector3(0, 0.2, 0.08),
    new THREE.Vector3(0, 0.44, -0.02),
    new THREE.Vector3(0, 0.66, -0.26),
  ]);
  const stave = new THREE.Mesh(
    new THREE.TubeGeometry(bowCurve, 22, 0.036, 8, false),
    woodMat
  );
  stave.castShadow = true;
  bow.add(stave);

  // Leather grip wrap right at the hand pivot
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 8), darkWoodMat);
  grip.position.set(0, 0.0, 0.11);
  bow.add(grip);

  // Taut bowstring spanning exact top & bottom limb tips
  const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.32, 6), stringMat);
  bowString.position.set(0, 0.0, -0.26);
  bow.add(bowString);

  // Nocked arrow resting on the string (-0.26) and pointing straight forward (+Z)
  const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.04, 6), woodMat);
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.set(0.032, 0.045, 0.26);
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.17, 5), steelMat);
  arrowTip.rotation.x = Math.PI / 2;
  arrowTip.position.set(0.032, 0.045, 0.84);
  const arrowFletch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.15), fletchMat);
  arrowFletch.position.set(0.032, 0.045, -0.17);
  bow.add(arrowShaft, arrowTip, arrowFletch);
  map['ranged_bow'] = bow;

  // 3. Heavy Steel Crossbow (stock along +Z, curved steel prod mounted at front nose sweeping back, drawn V-string & forward steel bolt!)
  const xbow = new THREE.Group();
  // Ergonomic wooden stock from shoulder butt (-0.12) through hand grip (0.05) to front nose (+0.86)
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.98), darkWoodMat);
  stock.position.set(0, 0.04, 0.37);
  const stockGrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.16), woodMat);
  stockGrip.position.set(0, -0.05, 0.06);
  stockGrip.rotation.x = 0.28;
  // Curved steel prod mounted at front nose (z = +0.84) with limbs sweeping cleanly BACK toward tips (z = +0.52)
  const prodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.08, 0.52),
    new THREE.Vector3(-0.34, 0.08, 0.72),
    new THREE.Vector3(-0.16, 0.08, 0.82),
    new THREE.Vector3(0.0, 0.08, 0.85),
    new THREE.Vector3(0.16, 0.08, 0.82),
    new THREE.Vector3(0.34, 0.08, 0.72),
    new THREE.Vector3(0.48, 0.08, 0.52),
  ]);
  const prod = new THREE.Mesh(new THREE.TubeGeometry(prodCurve, 20, 0.034, 7, false), steelMat);
  prod.castShadow = true;
  // Front brass mounting collar + foot stirrup loop at the nose (+0.92)
  const prodMount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.14), brassMat);
  prodMount.position.set(0, 0.06, 0.84);
  const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 6, 12), steelMat);
  stirrup.rotation.x = Math.PI / 2;
  stirrup.position.set(0, 0.03, 0.95);
  // Taut V-shaped drawn bowstring from left/right prod tips (+0.52) back to the nut/trigger latch (+0.22)
  const stringCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.085, 0.52),
    new THREE.Vector3(0.0, 0.095, 0.22),
    new THREE.Vector3(0.48, 0.085, 0.52),
  ]);
  const xString = new THREE.Mesh(new THREE.TubeGeometry(stringCurve, 10, 0.011, 5, false), stringMat);
  // Loaded crossbow bolt resting on the top flight groove, pointing straight forward (+Z) with steel broadhead
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.72, 6), woodMat);
  bolt.rotation.x = Math.PI / 2;
  bolt.position.set(0, 0.125, 0.58);
  const boltTip = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.16, 5), steelMat);
  boltTip.rotation.x = Math.PI / 2;
  boltTip.position.set(0, 0.125, 1.0);
  const boltFletch = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.13), fletchMat);
  boltFletch.position.set(0, 0.125, 0.28);
  xbow.add(stock, stockGrip, prod, prodMount, stirrup, xString, bolt, boltTip, boltFletch);
  map['ranged_crossbow'] = xbow;

  // 4. Flintlock Musket
  const musket = new THREE.Group();
  const mStock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.92), darkWoodMat);
  mStock.position.set(0, 0.0, 0.36);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.38, 8), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.09, 0.78);
  const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 8), brassMat);
  band1.rotation.x = Math.PI / 2;
  band1.position.set(0, 0.08, 0.68);
  const band2 = band1.clone();
  band2.position.z = 1.15;
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.08), brassMat);
  hammer.position.set(0.05, 0.12, 0.32);
  musket.add(mStock, barrel, band1, band2, hammer);
  map['ranged_musket'] = musket;

  // 5. Capital Sci-Fi Plasma Rifle
  const plasma = new THREE.Group();
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 1.12), steelMat);
  chassis.position.set(0, 0.06, 0.52);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8), plasmaMat);
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 0.12, 0.78);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 8), brassMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.22, 0.45);
  plasma.add(chassis, core, scope);
  map['ranged_plasma'] = plasma;

  // 6. Modern Sniper Rifle (Era 6 — matte tactical polymer chassis, long barrel + suppressor, bipod, magazine & optic scope)
  const sniper = new THREE.Group();
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.38, metalness: 0.72 });
  const oliveStockMat = new THREE.MeshStandardMaterial({ color: '#3f4a3c', roughness: 0.76, metalness: 0.12 });
  const opticLensMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.9 });
  disposableMats.push(gunmetalMat, oliveStockMat, opticLensMat);

  const sButt = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.17, 0.42), oliveStockMat);
  sButt.position.set(0, 0.0, 0.06);
  const sCheek = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.22), gunmetalMat);
  sCheek.position.set(0, 0.105, 0.08);
  const sReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.56), gunmetalMat);
  sReceiver.position.set(0, 0.06, 0.52);
  const sForend = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.52), oliveStockMat);
  sForend.position.set(0, 0.055, 0.98);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.15), gunmetalMat);
  sMag.rotation.x = 0.14;
  sMag.position.set(0, -0.09, 0.56);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.38, 10), gunmetalMat);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.105, 1.24);
  const sSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.36, 10), gunmetalMat);
  sSuppressor.rotation.x = Math.PI / 2;
  sSuppressor.position.set(0, 0.105, 1.92);
  // High-mount telescopic optic scope
  const sScopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.52, 10), gunmetalMat);
  sScopeTube.rotation.x = Math.PI / 2;
  sScopeTube.position.set(0, 0.23, 0.56);
  const sScopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.042, 0.14, 10), gunmetalMat);
  sScopeBell.rotation.x = Math.PI / 2;
  sScopeBell.position.set(0, 0.23, 0.84);
  const sScopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), opticLensMat);
  sScopeLens.position.set(0, 0.23, 0.915);
  // Folded forward bipod legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), gunmetalMat);
    leg.position.set(side * 0.09, -0.08, 1.22);
    leg.rotation.z = side * 0.42;
    sniper.add(leg);
  }
  sniper.add(sButt, sCheek, sReceiver, sForend, sMag, sBarrel, sSuppressor, sScopeTube, sScopeBell, sScopeLens);
  map['ranged_sniper'] = sniper;

  return map;
}

export function buildCreatureRig(
  palette: CreaturePalette,
  parts: EquippedPart[],
  opts?: {
    maxAnisotropy?: number;
    includeContactShadow?: boolean;
    meleeWeaponId?: string;
    rangedWeaponId?: string;
    posture?: BodyPosture;
    bodyPose?: BodyPoseConfig;
    eraGearIndex?: number;
    squadRole?: SquadClass;
    factionBannerColor?: string;
    /** EDITOR-ONLY translucent X-ray + 3D internal organ visualization. Never passed in WorldScene gameplay! */
    editorOrgansVisual?: EditorOrgansVisualConfig;
  }
): CreatureRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const xrayMode = Boolean(opts?.editorOrgansVisual?.enabled);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const patternColorHex = palette.patternColor || palette.secondary;
  const skinPattern: SkinPattern = palette.pattern ?? 'solid';
  const isBiolum = skinPattern === 'biolum';

  const {
    map: skinMap,
    bumpMap: skinBump,
    emissiveMap: skinEmissiveMap,
  } = getCachedCreatureSkinTextures(
    palette.primary,
    palette.secondary,
    patternColorHex,
    skinPattern,
    opts?.maxAnisotropy ?? 4
  );
  const irisTex = createEyeIrisTexture(
    palette.eyeIris || '#7a4424',
    palette.eyeStyle ?? 'round',
    opts?.maxAnisotropy ?? 4
  );
  // Only dispose per-rig irisTex; skinMap/skinBump/skinEmissiveMap are managed by the LRU cache in glUtils.ts!
  disposableTex.push(irisTex);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinMap,
    bumpMap: skinBump,
    bumpScale: 0.022,
    ...(skinEmissiveMap
      ? {
          emissiveMap: skinEmissiveMap,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 1.25,
        }
      : {}),
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    ...(xrayMode ? { transparent: true, opacity: 0.16, depthWrite: false } : {}),
  });

  const limbBaseColor = new THREE.Color(palette.limbs || palette.secondary || palette.primary).lerp(
    new THREE.Color(palette.primary),
    0.22
  );
  const limbMat = new THREE.MeshPhysicalMaterial({
    color: limbBaseColor,
    bumpMap: skinBump,
    bumpScale: 0.02,
    ...(isBiolum
      ? {
          emissive: new THREE.Color(patternColorHex),
          emissiveIntensity: 0.22,
        }
      : {}),
    roughness: 0.38,
    metalness: 0.03,
    clearcoat: 0.44,
    clearcoatRoughness: 0.25,
    ...(xrayMode ? { transparent: true, opacity: 0.42, depthWrite: false } : {}),
  });

  const accentColorHex = skinPattern === 'solid' || skinPattern === 'gradient' ? palette.secondary : patternColorHex;
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentColorHex),
    ...(isBiolum
      ? {
          emissive: new THREE.Color(patternColorHex),
          emissiveIntensity: 0.65,
        }
      : {}),
    roughness: 0.3,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    ...(xrayMode ? { transparent: true, opacity: 0.42, depthWrite: false } : {}),
  });

  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.belly || palette.secondary),
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.22,
    ...(xrayMode ? { transparent: true, opacity: 0.24, depthWrite: false } : {}),
  });

  const finMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.secondary).lerp(new THREE.Color(patternColorHex), 0.36),
    ...(isBiolum
      ? {
          emissive: new THREE.Color(patternColorHex),
          emissiveIntensity: 0.45,
        }
      : {}),
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.65,
    side: THREE.DoubleSide,
    ...(xrayMode ? { transparent: true, opacity: 0.38, depthWrite: false } : {}),
  });

  const clawMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4e6ce'),
    roughness: 0.35,
    metalness: 0.08,
  });

  const mouthInnerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4d151e'),
    roughness: 0.5,
  });

  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fdfaf5'),
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
  });

  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: irisTex,
    emissive: palette.eyeStyle === 'glow' ? new THREE.Color(palette.eyeIris || '#38bdf8') : new THREE.Color('#000000'),
    emissiveIntensity: palette.eyeStyle === 'glow' ? 0.65 : 0,
    roughness: 0.12,
    clearcoat: 0.9,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111216'),
    roughness: 0.06,
  });

  const specMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const owlIrisMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#d97706',
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.secondary).lerp(new THREE.Color('#473b2c'), 0.48),
    roughness: 0.42,
    metalness: 0.12,
    clearcoat: 0.45,
  });

  const insectWingMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
  });

  disposableMats.push(
    skinMat,
    limbMat,
    accentMat,
    bellyMat,
    finMat,
    clawMat,
    mouthInnerMat,
    scleraMat,
    irisMat,
    pupilMat,
    specMat,
    owlIrisMat,
    shellMat,
    insectWingMat
  );

  const bySlot = new Map<string, EquippedPart>();
  for (const p of parts) {
    bySlot.set(p.slot, p);
  }

  const bodyPart = bySlot.get('body');
  const bodyDef = bodyPart ? PARTS_BY_ID[bodyPart.partId] : PARTS_BY_ID['body_amphibian_3'];
  const bodyScale = bodyPart ? bodyPart.scale : 1.0;
  const bodyLenMorph = bodyPart?.length ?? 1.0;
  const bodyWidMorph = bodyPart?.width ?? 1.0;
  const segCount = bodyDef?.bodySegments ?? 3;
  const isStout = bodyDef?.visualStyle === 'spine_stout';
  const isSlim = bodyDef?.visualStyle === 'spine_slim';
  const posture: BodyPosture = opts?.posture ?? (bodyDef?.visualStyle === 'spine_humanoid' ? 'upright' : 'aquatic');
  const pose = normalizeBodyPose(opts?.bodyPose);

  // Posture baseline spine angle (deg), spine arch curve, and natural head lift
  const posturePreset =
    posture === 'upright'
      ? { pitchDeg: 82, curve: 0.12, headLift: 0.2 }
      : posture === 'raptor'
        ? { pitchDeg: 36, curve: 0.28, headLift: 0.22 }
        : posture === 'arched'
          ? { pitchDeg: 24, curve: 0.85, headLift: 0.5 }
          : posture === 'quadruped'
            ? { pitchDeg: 8, curve: 0.24, headLift: 0.18 }
            : { pitchDeg: 0, curve: 0.0, headLift: 0.04 };

  const spinePitchDeg = THREE.MathUtils.clamp(
    posturePreset.pitchDeg + pose.spinePitch,
    -28,
    88
  );
  const spinePitchRad = THREE.MathUtils.degToRad(spinePitchDeg);
  const spineCurveVal = THREE.MathUtils.clamp(posturePreset.curve + pose.spineCurve, -1.0, 1.25);
  const isUpright = spinePitchDeg >= 62 || bodyDef?.visualStyle === 'spine_humanoid';
  const uprightFactor = THREE.MathUtils.clamp((spinePitchDeg - 20) / 62, 0, 1);

  const bodyWidth = (isStout ? 0.6 : isSlim ? 0.42 : isUpright ? 0.5 : 0.52) * bodyScale * bodyWidMorph;
  const bodyHeight = (isStout ? 0.52 : isSlim ? 0.38 : isUpright ? 0.54 : 0.46) * bodyScale * (0.7 + bodyWidMorph * 0.3);
  const legsPart = bySlot.get('legs');
  const legsDef = legsPart ? PARTS_BY_ID[legsPart.partId] : PARTS_BY_ID['legs_webbed_hopper'];
  const legLenMorph = legsPart?.length ?? 1.0;
  const legWidMorph = legsPart?.width ?? 1.0;
  const legLengthMult =
    (legsDef?.visualStyle === 'legs_sprinter'
      ? 1.32
      : legsDef?.visualStyle === 'legs_bipedal'
        ? 1.28
        : legsDef?.visualStyle === 'legs_leaper'
          ? 1.18
          : legsDef?.visualStyle === 'legs_pillar'
            ? 1.08
            : 1.0) * legLenMorph;
  const hipHeight = THREE.MathUtils.lerp(0.7, 0.88, uprightFactor) * bodyScale * legLengthMult;

  bodyGroup.position.y = hipHeight;

  // 1. PRIMARY SILHOUETTE: Parametric multi-segment organic spine supporting horizontal, quadruped, raptor, arched & upright!
  const spineLength = (0.76 + segCount * 0.24) * bodyScale * bodyLenMorph;
  const cosP = Math.cos(spinePitchRad);
  const sinP = Math.sin(spinePitchRad);

  // Helper returning (y, z) along the spine for u in [0 (rear/pelvis) .. 1 (front/chest)]
  const spinePoint = (u: number): { y: number; z: number } => {
    const along = (u - 0.32) * spineLength;
    const arch = Math.sin(u * Math.PI) * spineCurveVal * 0.32 * bodyScale;
    const y = Math.max(-0.18 * bodyScale, (u * 0.88) * spineLength * sinP + arch * Math.max(0.25, cosP));
    const z = along * cosP - arch * sinP * 0.32;
    return { y, z };
  };

  const safeBodyScale = Math.max(0.25, bodyScale);
  const torsoTaperAt = (u: number): number =>
    isUpright ? 0.86 + u * 0.26 : 1.0 - Math.abs(u - 0.65) * 0.34;

  // Helper connecting two 3D points seamlessly with a tapered organic cylinder (zero gaps!)
  const _segUp = new THREE.Vector3(0, 1, 0);
  const addTaperedConnector = (
    parent: THREE.Object3D,
    pA: THREE.Vector3,
    pB: THREE.Vector3,
    rA: number,
    rB: number,
    mat: THREE.Material,
    radialSegs = 10,
    overlapMult = 1.08
  ): THREE.Mesh => {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = Math.max(0.01, dir.length());
    const geo = new THREE.CylinderGeometry(Math.max(0.015, rB), Math.max(0.015, rA), len * overlapMult, radialSegs);
    disposableGeos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pA).add(pB).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(_segUp, dir.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Continuous smooth torso along spinePoint(u) — dense enough that narrow or long bodies never pinch into gaps!
  const organBodyTargets: THREE.Object3D[] = [];
  const renderSegs = Math.max(7, segCount * 2);
  for (let i = 0; i < renderSegs; i++) {
    // u = 0 is rear/pelvis, u = 1 is front/chest
    const u = renderSegs === 1 ? 0.5 : i / (renderSegs - 1);
    const pt = spinePoint(u);
    const taper = torsoTaperAt(u);

    const segGeo = new THREE.SphereGeometry(0.42 * safeBodyScale, 16, 12);
    disposableGeos.push(segGeo);
    const seg = new THREE.Mesh(segGeo, skinMat);
    const segLengthAxis = (0.48 / 0.42) * (0.94 + u * 0.14) * (0.86 + bodyLenMorph * 0.18);
    seg.scale.set(
      (bodyWidth / (0.42 * safeBodyScale)) * taper,
      THREE.MathUtils.lerp((bodyHeight / (0.42 * safeBodyScale)) * taper, segLengthAxis * 0.78, uprightFactor),
      THREE.MathUtils.lerp(segLengthAxis, (bodyHeight / (0.42 * safeBodyScale)) * taper * 0.84, uprightFactor)
    );
    seg.position.set(0, pt.y, pt.z);
    seg.rotation.x = -spinePitchRad * (1 - uprightFactor * 0.85);
    seg.castShadow = !xrayMode;
    seg.receiveShadow = !xrayMode;
    if (xrayMode) {
      seg.renderOrder = 3;
      seg.userData.isOrganPlacementTarget = true;
      organBodyTargets.push(seg);
    }
    bodyGroup.add(seg);

    // Dorsal ridge accents along spine (every second dense segment so silhouette stays clean)
    if (i % 2 === 0 || i === renderSegs - 1) {
      const bumpGeo = new THREE.SphereGeometry(0.125 * bodyScale * taper, 10, 8);
      disposableGeos.push(bumpGeo);
      const bump = new THREE.Mesh(bumpGeo, i % 4 === 0 ? skinMat : accentMat);
      bump.scale.set(0.68, 1.12, 1.22);
      const dorsalOffset = bodyHeight * taper * 0.82;
      bump.position.set(
        0,
        pt.y + dorsalOffset * cosP,
        pt.z - dorsalOffset * sinP
      );
      bump.castShadow = true;
      bodyGroup.add(bump);
    }
  }

  // Belly plate aligned along the underside / chest of the spine
  const midSpine = spinePoint(0.5);
  const bellyGeo = new THREE.SphereGeometry(0.36 * safeBodyScale, 14, 10);
  disposableGeos.push(bellyGeo);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.scale.set(
    (bodyWidth / (0.42 * safeBodyScale)) * 0.82,
    (bodyHeight / (0.42 * safeBodyScale)) * 0.56,
    (spineLength * 0.72) / safeBodyScale
  );
  bellyMesh.position.set(
    0,
    midSpine.y - bodyHeight * 0.34 * cosP,
    midSpine.z + bodyHeight * 0.38 * sinP
  );
  bellyMesh.rotation.x = -spinePitchRad;
  bodyGroup.add(bellyMesh);

  // 2. HEAD, ORGANIC NECK, MOUTH (7 TYPES) & EYES (7 TYPES)
  const headGroup = new THREE.Group();
  const spineFront = spinePoint(1.0);
  const baseHeadY =
    spineFront.y +
    (posturePreset.headLift + 0.14 * sinP + pose.headHeight) * bodyScale;
  const baseHeadZ =
    spineFront.z +
    (0.36 * cosP + 0.14 * sinP + pose.headForward) * bodyScale;
  const mouthPart = bySlot.get('mouth');
  const mouthDef = mouthPart ? PARTS_BY_ID[mouthPart.partId] : PARTS_BY_ID['mouth_omnivore_smile'];
  const mScale = (mouthPart?.scale ?? 1.0) * bodyScale;
  const mLen = mouthPart?.length ?? 1.0;
  const mWid = mouthPart?.width ?? 1.0;
  headGroup.position.set(
    0,
    baseHeadY + (mouthPart?.posY ?? 0) * bodyScale,
    baseHeadZ + (mouthPart?.posZ ?? 0) * bodyScale
  );
  const baseHeadPitchRad = THREE.MathUtils.degToRad(pose.headPitch);
  headGroup.rotation.x = baseHeadPitchRad;
  bodyGroup.add(headGroup);

  // Connect spine front smoothly to the head with an organic neck whenever the head is raised/extended
  const neckStart = new THREE.Vector3(0, spineFront.y, spineFront.z);
  const neckEnd = headGroup.position.clone();
  const neckDist = neckStart.distanceTo(neckEnd);
  if (neckDist > 0.16 * bodyScale) {
    const neckGeo = new THREE.CapsuleGeometry(
      0.21 * bodyScale * (0.75 + bodyWidMorph * 0.25),
      Math.max(0.08, neckDist - 0.18 * bodyScale),
      6,
      10
    );
    disposableGeos.push(neckGeo);
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    neckMesh.position.copy(neckStart).lerp(neckEnd, 0.5);
    const neckDir = neckEnd.clone().sub(neckStart).normalize();
    neckMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), neckDir);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    bodyGroup.add(neckMesh);
  }

  const craniumGeo = new THREE.SphereGeometry(0.42 * bodyScale, 18, 14);
  disposableGeos.push(craniumGeo);
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.scale.set(1.14 * (0.75 + mWid * 0.25), 0.88, 1.06 * (0.75 + mLen * 0.25));
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  if (mouthDef?.visualStyle === 'mouth_herbivore') {
    const beakTop = new THREE.Mesh(new THREE.ConeGeometry(0.24 * mScale, 0.4 * mScale, 10), clawMat);
    beakTop.rotation.x = Math.PI / 2 + 0.14;
    beakTop.scale.set(1.25, 1, 0.65);
    beakTop.position.set(0, 0.02 * mScale, 0.44 * mScale);
    headGroup.add(beakTop);

    const beakBot = new THREE.Mesh(new THREE.ConeGeometry(0.2 * mScale, 0.32 * mScale, 10), clawMat);
    beakBot.rotation.x = Math.PI / 2 - 0.1;
    beakBot.scale.set(1.15, 1, 0.55);
    beakBot.position.set(0, -0.1 * mScale, 0.4 * mScale);
    headGroup.add(beakBot);
  } else if (mouthDef?.visualStyle === 'mouth_long_jaws') {
    const snoutTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * mScale, 0.52 * mScale, 6, 10), skinMat);
    snoutTop.rotation.x = Math.PI / 2;
    snoutTop.scale.set(1.2, 1.0, 0.62);
    snoutTop.position.set(0, 0.02 * mScale, 0.56 * mScale);
    headGroup.add(snoutTop);

    const snoutBot = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * mScale, 0.48 * mScale, 6, 10), bellyMat);
    snoutBot.rotation.x = Math.PI / 2;
    snoutBot.scale.set(1.1, 1.0, 0.5);
    snoutBot.position.set(0, -0.14 * mScale, 0.52 * mScale);
    headGroup.add(snoutBot);

    for (const side of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035 * mScale, 0.14 * mScale, 6), clawMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * 0.15 * mScale, -0.06 * mScale, (0.38 + t * 0.17) * mScale);
        headGroup.add(tooth);
      }
    }
  } else if (mouthDef?.visualStyle === 'mouth_viper_fangs') {
    // Sleek triangular viper snout + twin curved fangs + forked tongue
    const viperTop = new THREE.Mesh(new THREE.ConeGeometry(0.32 * mScale, 0.54 * mScale, 8), skinMat);
    viperTop.rotation.x = Math.PI / 2;
    viperTop.scale.set(1.15, 1.0, 0.52);
    viperTop.position.set(0, -0.01 * mScale, 0.44 * mScale);
    headGroup.add(viperTop);

    const viperBot = new THREE.Mesh(new THREE.SphereGeometry(0.27 * mScale, 12, 8), bellyMat);
    viperBot.scale.set(1.05, 0.32, 1.18);
    viperBot.position.set(0, -0.15 * mScale, 0.32 * mScale);
    headGroup.add(viperBot);

    const tongueStem = new THREE.Mesh(new THREE.CapsuleGeometry(0.022 * mScale, 0.22 * mScale, 4, 6), mouthInnerMat);
    tongueStem.rotation.x = Math.PI / 2 + 0.18;
    tongueStem.position.set(0, -0.12 * mScale, 0.54 * mScale);
    headGroup.add(tongueStem);

    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.044 * mScale, 0.28 * mScale, 7), clawMat);
      fang.rotation.x = Math.PI - 0.32;
      fang.rotation.z = side * 0.12;
      fang.position.set(side * 0.16 * mScale, -0.13 * mScale, 0.52 * mScale);
      headGroup.add(fang);

      const venomTip = new THREE.Mesh(new THREE.SphereGeometry(0.026 * mScale, 6, 6), accentMat);
      venomTip.position.set(side * 0.16 * mScale, -0.24 * mScale, 0.56 * mScale);
      headGroup.add(venomTip);

      const fork = new THREE.Mesh(new THREE.ConeGeometry(0.016 * mScale, 0.1 * mScale, 5), mouthInnerMat);
      fork.rotation.x = Math.PI / 2 + 0.15;
      fork.rotation.z = -side * 0.38;
      fork.position.set(side * 0.035 * mScale, -0.15 * mScale, 0.67 * mScale);
      headGroup.add(fork);
    }
  } else if (mouthDef?.visualStyle === 'mouth_tusked_boar') {
    // Broad snout with flat nose disk + prominent upward-curving boar tusks
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.21 * mScale, 0.28 * mScale, 0.42 * mScale, 12), skinMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.18, 1.0, 0.86);
    snout.position.set(0, -0.05 * mScale, 0.44 * mScale);
    headGroup.add(snout);

    const noseDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * mScale, 0.2 * mScale, 0.06 * mScale, 12), accentMat);
    noseDisk.rotation.x = Math.PI / 2;
    noseDisk.scale.set(1.18, 1.0, 0.85);
    noseDisk.position.set(0, -0.04 * mScale, 0.64 * mScale);
    headGroup.add(noseDisk);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.28 * mScale, 10, 8), bellyMat);
    jaw.scale.set(1.15, 0.38, 0.95);
    jaw.position.set(0, -0.19 * mScale, 0.32 * mScale);
    headGroup.add(jaw);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.036 * mScale, 6, 6), mouthInnerMat);
      nostril.position.set(side * 0.075 * mScale, -0.03 * mScale, 0.67 * mScale);
      headGroup.add(nostril);

      const tuskBase = new THREE.Mesh(new THREE.ConeGeometry(0.062 * mScale, 0.32 * mScale, 8), clawMat);
      tuskBase.position.set(side * 0.26 * mScale, -0.08 * mScale, 0.46 * mScale);
      tuskBase.rotation.set(0.55, 0, -side * 0.58);
      headGroup.add(tuskBase);
    }
  } else if (mouthDef?.visualStyle === 'mouth_proboscis') {
    // Segmented curved herbivore trunk / siphon with flared intake tip
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.14 * mScale, 0.26 * mScale, 6, 10), skinMat);
    seg1.rotation.x = Math.PI / 2 + 0.18;
    seg1.position.set(0, -0.06 * mScale, 0.46 * mScale);
    headGroup.add(seg1);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * mScale, 0.28 * mScale, 6, 10), limbMat);
    seg2.rotation.x = Math.PI / 2 + 0.52;
    seg2.position.set(0, -0.16 * mScale, 0.66 * mScale);
    headGroup.add(seg2);

    const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.105 * mScale, 0.032 * mScale, 8, 12), accentMat);
    tipRing.rotation.x = 0.52;
    tipRing.position.set(0, -0.26 * mScale, 0.8 * mScale);
    headGroup.add(tipRing);
  } else if (mouthDef?.visualStyle === 'mouth_croc_jaws') {
    // Broad serrated aquatic crocodilian snout with dorsal ridges & interlocking teeth
    const topJaw = new THREE.Mesh(new THREE.BoxGeometry(0.44 * mScale, 0.14 * mScale, 0.72 * mScale), skinMat);
    topJaw.position.set(0, -0.01 * mScale, 0.56 * mScale);
    headGroup.add(topJaw);

    const snoutTip = new THREE.Mesh(new THREE.SphereGeometry(0.22 * mScale, 10, 8), skinMat);
    snoutTip.scale.set(1.06, 0.42, 0.85);
    snoutTip.position.set(0, -0.01 * mScale, 0.88 * mScale);
    headGroup.add(snoutTip);

    const botJaw = new THREE.Mesh(new THREE.BoxGeometry(0.38 * mScale, 0.11 * mScale, 0.66 * mScale), bellyMat);
    botJaw.position.set(0, -0.15 * mScale, 0.52 * mScale);
    headGroup.add(botJaw);

    for (let r = 0; r < 3; r++) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.05 * mScale, 0.09 * mScale, 5), accentMat);
      ridge.position.set(0, 0.08 * mScale, (0.36 + r * 0.18) * mScale);
      headGroup.add(ridge);
    }

    for (const side of [-1, 1]) {
      for (let t = 0; t < 4; t++) {
        const upTooth = new THREE.Mesh(new THREE.ConeGeometry(0.03 * mScale, 0.11 * mScale, 5), clawMat);
        upTooth.rotation.x = Math.PI;
        upTooth.position.set(side * 0.19 * mScale, -0.08 * mScale, (0.34 + t * 0.15) * mScale);
        headGroup.add(upTooth);

        const lowTooth = new THREE.Mesh(new THREE.ConeGeometry(0.026 * mScale, 0.095 * mScale, 5), clawMat);
        lowTooth.position.set(side * 0.17 * mScale, -0.08 * mScale, (0.41 + t * 0.14) * mScale);
        headGroup.add(lowTooth);
      }
    }
  } else {
    const isFish = mouthDef?.visualStyle === 'mouth_amphibian_fish';
    const isSapient = mouthDef?.visualStyle === 'mouth_sapient';

    const upperLip = new THREE.Mesh(new THREE.SphereGeometry(0.36 * mScale, 14, 10), skinMat);
    upperLip.scale.set(isFish ? 1.38 : 1.22, 0.46, isSapient ? 0.8 : 0.92);
    upperLip.position.set(0, -0.02 * mScale, 0.28 * mScale);
    headGroup.add(upperLip);

    const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.31 * mScale, 12, 8), mouthInnerMat);
    cavity.scale.set(1.16, 0.32, 0.78);
    cavity.position.set(0, -0.1 * mScale, 0.28 * mScale);
    headGroup.add(cavity);

    const lowerJaw = new THREE.Mesh(new THREE.SphereGeometry(0.34 * mScale, 14, 10), bellyMat);
    lowerJaw.scale.set(isFish ? 1.32 : 1.14, 0.36, 0.86);
    lowerJaw.position.set(0, -0.18 * mScale, 0.24 * mScale);
    headGroup.add(lowerJaw);

    if (isSapient) {
      // Vocal crest / chin resonator
      const vocal = new THREE.Mesh(new THREE.SphereGeometry(0.18 * mScale, 10, 8), accentMat);
      vocal.scale.set(1.2, 0.85, 0.8);
      vocal.position.set(0, -0.26 * mScale, 0.16 * mScale);
      headGroup.add(vocal);
    }

    if (mouthDef?.visualStyle === 'mouth_carnivore' || mouthDef?.visualStyle === 'mouth_venom') {
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.055 * mScale, 0.22 * mScale, 7), clawMat);
        fang.rotation.x = Math.PI - 0.2;
        fang.position.set(side * 0.22 * mScale, -0.12 * mScale, 0.44 * mScale);
        headGroup.add(fang);

        const fang2 = new THREE.Mesh(new THREE.ConeGeometry(0.038 * mScale, 0.15 * mScale, 6), clawMat);
        fang2.rotation.x = Math.PI - 0.15;
        fang2.position.set(side * 0.11 * mScale, -0.11 * mScale, 0.51 * mScale);
        headGroup.add(fang2);
      }
    }
  }

  // EYES (6 Distinct Procedural Styles)
  const eyesPart = bySlot.get('eyes');
  const eyesDef = eyesPart ? PARTS_BY_ID[eyesPart.partId] : PARTS_BY_ID['eyes_stalk'];
  const eScale = (eyesPart?.scale ?? 1.0) * bodyScale;
  const eyelids: THREE.Mesh[] = [];

  const addStandardEyeOrb = (
    parent: THREE.Group,
    radius: number,
    yOffset: number,
    zOffset: number,
    customIrisMat?: THREE.Material
  ) => {
    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 12), scleraMat);
    eyeBall.position.set(0, yOffset, zOffset);
    parent.add(eyeBall);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.64, 12, 10), customIrisMat ?? irisMat);
    iris.scale.set(1, 1, 0.45);
    iris.position.set(0, yOffset, zOffset + radius * 0.78);
    parent.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.38, 10, 8), pupilMat);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(0, yOffset, zOffset + radius * 0.94);
    parent.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.16, 6, 6), specMat);
    glint.position.set(radius * 0.24, yOffset + radius * 0.26, zOffset + radius * 1.02);
    parent.add(glint);

    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      skinMat
    );
    lid.position.set(0, yOffset, zOffset);
    lid.rotation.x = -0.95;
    parent.add(lid);
    eyelids.push(lid);
  };

  for (const side of [-1, 1]) {
    const eyeMount = new THREE.Group();
    const style = eyesDef?.visualStyle ?? 'eyes_stalk';

    if (style === 'eyes_primitive') {
      // Tiny dark primitive dots
      eyeMount.position.set(side * 0.18 * bodyScale, 0.14 * bodyScale, 0.36 * bodyScale);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.068 * eScale, 10, 8), pupilMat);
      eyeMount.add(dot);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018 * eScale, 6, 6), specMat);
      glint.position.set(0.02 * eScale, 0.02 * eScale, 0.062 * eScale);
      eyeMount.add(glint);
    } else if (style === 'eyes_stalk' || style === 'eyes_amphibian') {
      const forwardShift = eyesPart?.attachment === 'front' ? 0.14 : 0.02;
      eyeMount.position.set(side * 0.24 * bodyScale, 0.28 * bodyScale, (0.14 + forwardShift) * bodyScale);
      eyeMount.rotation.z = -side * 0.22;

      const stalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.072 * eScale, 0.22 * eScale, 5, 8), skinMat);
      stalk.position.y = 0.12 * eScale;
      stalk.castShadow = true;
      eyeMount.add(stalk);

      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.165 * eScale, 12, 10), skinMat);
      socket.position.set(0, 0.28 * eScale, -0.015 * eScale);
      eyeMount.add(socket);

      addStandardEyeOrb(eyeMount, 0.145 * eScale, 0.28 * eScale, 0.045 * eScale);
    } else if (style === 'eyes_owl') {
      // Large glowing nocturnal owl eyes with tufted brow rings
      eyeMount.position.set(side * 0.22 * bodyScale, 0.2 * bodyScale, 0.32 * bodyScale);
      eyeMount.rotation.y = side * 0.12;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.175 * eScale, 0.036 * eScale, 8, 16), accentMat);
      eyeMount.add(ring);
      addStandardEyeOrb(eyeMount, 0.165 * eScale, 0, 0.02 * eScale, owlIrisMat);
    } else if (style === 'eyes_eagle_multi') {
      // Multi-stalked eagle optics: main sharp stalk + secondary scout eye!
      eyeMount.position.set(side * 0.25 * bodyScale, 0.26 * bodyScale, 0.2 * bodyScale);
      eyeMount.rotation.z = -side * 0.18;

      const mainStalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * eScale, 0.28 * eScale, 5, 8), accentMat);
      mainStalk.position.y = 0.15 * eScale;
      eyeMount.add(mainStalk);
      addStandardEyeOrb(eyeMount, 0.148 * eScale, 0.32 * eScale, 0.04 * eScale, owlIrisMat);

      const sideEye = new THREE.Group();
      sideEye.position.set(side * 0.16 * eScale, 0.08 * eScale, -0.06 * eScale);
      sideEye.rotation.y = side * 0.55;
      addStandardEyeOrb(sideEye, 0.082 * eScale, 0, 0, accentMat);
      eyeMount.add(sideEye);
    } else if (style === 'eyes_human') {
      // Sculpted human-like eyes: recessed socket, almond white sclera, colorful iris, crisp pupil, dual catchlights, eyelids & expressive brow!
      eyeMount.position.set(side * 0.2 * bodyScale, 0.17 * bodyScale, 0.34 * bodyScale);
      eyeMount.rotation.y = side * 0.1;

      const r = 0.125 * eScale;
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), scleraMat);
      eyeBall.scale.set(1.16, 0.84, 0.76);
      eyeMount.add(eyeBall);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(r * 0.54, 14, 12), irisMat);
      iris.scale.set(1.0, 1.0, 0.35);
      iris.position.set(0, 0, r * 0.64);
      eyeMount.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.27, 10, 8), pupilMat);
      pupil.scale.set(1.0, 1.0, 0.35);
      pupil.position.set(0, 0, r * 0.76);
      eyeMount.add(pupil);

      const glintMain = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 6, 6), specMat);
      glintMain.position.set(r * 0.2, r * 0.18, r * 0.82);
      eyeMount.add(glintMain);

      const glintSub = new THREE.Mesh(new THREE.SphereGeometry(r * 0.06, 6, 6), specMat);
      glintSub.position.set(-r * 0.16, -r * 0.12, r * 0.81);
      eyeMount.add(glintSub);

      // Upper animated eyelid + soft lower eyelid rim
      const upperLid = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        skinMat
      );
      upperLid.scale.set(1.16, 0.88, 0.82);
      upperLid.rotation.x = -0.95;
      eyeMount.add(upperLid);
      eyelids.push(upperLid);

      const lowerLid = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.08, 12, 8, 0, Math.PI * 2, Math.PI * 0.65, Math.PI * 0.35),
        skinMat
      );
      lowerLid.scale.set(1.16, 0.84, 0.82);
      eyeMount.add(lowerLid);

      // Sculpted expressive eyebrow arch
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-side * r * 1.05, r * 0.92, r * 0.36),
        new THREE.Vector3(0, r * 1.18, r * 0.48),
        new THREE.Vector3(side * r * 1.12, r * 0.82, r * 0.28),
      ]);
      const browGeo = new THREE.TubeGeometry(browCurve, 8, r * 0.22, 6, false);
      disposableGeos.push(browGeo);
      const brow = new THREE.Mesh(browGeo, accentMat);
      eyeMount.add(brow);
    } else if (style === 'eyes_sunglasses') {
      // Era 6 Modern Tinted Sunglasses: sleek dark reflective aviator/tactical lenses over sculpted eyes!
      eyeMount.position.set(side * 0.21 * bodyScale, 0.17 * bodyScale, 0.35 * bodyScale);
      eyeMount.rotation.y = side * 0.1;

      const r = 0.125 * eScale;
      const lensMat = new THREE.MeshStandardMaterial({
        color: '#0b0f19',
        roughness: 0.08,
        metalness: 0.88,
      });
      const frameMat = new THREE.MeshStandardMaterial({
        color: '#27272a',
        roughness: 0.32,
        metalness: 0.78,
      });
      disposableMats.push(lensMat, frameMat);

      // Subtle eye backing so side profile looks natural
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(r * 0.86, 10, 8), scleraMat);
      eyeBall.scale.set(1.05, 0.78, 0.65);
      eyeBall.position.set(0, 0, -0.02 * eScale);
      eyeMount.add(eyeBall);

      // Sleek outer rim & dark tinted lens
      const frame = new THREE.Mesh(new THREE.BoxGeometry(r * 2.38, r * 1.48, r * 0.34), frameMat);
      frame.position.set(0, 0, r * 0.56);
      eyeMount.add(frame);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(r * 2.1, r * 1.22, r * 0.38), lensMat);
      lens.position.set(0, -r * 0.03, r * 0.59);
      eyeMount.add(lens);

      // Subtle glossy diagonal reflection bar on the dark tinted glass
      const glintBar = new THREE.Mesh(new THREE.BoxGeometry(r * 0.35, r * 0.95, r * 0.05), specMat);
      glintBar.position.set(-r * 0.42, r * 0.04, r * 0.81);
      glintBar.rotation.z = -0.35;
      eyeMount.add(glintBar);

      // Side temple arm reaching back along the head
      const temple = new THREE.Mesh(new THREE.BoxGeometry(r * 0.16, r * 0.22, r * 2.65), frameMat);
      temple.position.set(side * r * 1.15, r * 0.28, -r * 0.65);
      eyeMount.add(temple);

      // Nose bridge added once (from left side)
      if (side === -1) {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18 * bodyScale, r * 0.24, r * 0.24), frameMat);
        bridge.position.set(0.21 * bodyScale, r * 0.32, r * 0.62);
        eyeMount.add(bridge);
      }
    } else {
      // eyes_wide or eyes_hawk
      const isHawk = style === 'eyes_hawk';
      const sideX = eyesPart?.attachment === 'front' ? 0.22 : 0.36;
      eyeMount.position.set(side * sideX * bodyScale, 0.16 * bodyScale, (isHawk ? 0.31 : 0.2) * bodyScale);
      eyeMount.rotation.y = eyesPart?.attachment === 'front' ? side * 0.14 : side * 0.52;

      addStandardEyeOrb(eyeMount, (isHawk ? 0.145 : 0.138) * eScale, 0, 0, isHawk ? owlIrisMat : irisMat);

      if (isHawk) {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.22 * eScale, 0.055 * eScale, 0.15 * eScale), accentMat);
        brow.position.set(0, 0.115 * eScale, 0.04 * eScale);
        brow.rotation.z = side * 0.28;
        eyeMount.add(brow);
      }
    }

    headGroup.add(eyeMount);
  }

  // EARS (5 SCULPTED PROCEDURAL VARIETIES + NONE)
  const earsPart = bySlot.get('ears');
  const earsDef = earsPart ? PARTS_BY_ID[earsPart.partId] : undefined;
  const earStyle = earsDef?.visualStyle ?? 'ears_none';
  if (earsPart && earStyle !== 'ears_none') {
    const earScale = (earsPart.scale ?? 1.0) * bodyScale;
    const earLen = earsPart.length ?? 1.0;
    const earWid = earsPart.width ?? 1.0;
    const earSideMount = earsPart.attachment === 'sides';
    const earPosY = (earsPart.posY ?? 0) * bodyScale;
    const earPosZ = (earsPart.posZ ?? 0) * bodyScale;

    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      if (earStyle === 'ears_cat_pointed') {
        earPivot.position.set(
          side * (earSideMount ? 0.38 : 0.27) * bodyScale,
          (earSideMount ? 0.16 : 0.31) * bodyScale + earPosY,
          -0.06 * bodyScale + earPosZ
        );
        earPivot.rotation.set(-0.12, side * 0.22, -side * (earSideMount ? 0.62 : 0.28));

        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.13 * earScale * earWid, 0.3 * earScale * earLen, 5), skinMat);
        outer.scale.set(1.0, 1.0, 0.58);
        outer.position.y = 0.13 * earScale * earLen;
        outer.castShadow = true;
        earPivot.add(outer);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.082 * earScale * earWid, 0.2 * earScale * earLen, 5), accentMat);
        inner.scale.set(0.95, 1.0, 0.42);
        inner.position.set(0, 0.11 * earScale * earLen, 0.032 * earScale);
        earPivot.add(inner);
      } else if (earStyle === 'ears_wolf_tall') {
        earPivot.position.set(
          side * (earSideMount ? 0.36 : 0.25) * bodyScale,
          (earSideMount ? 0.18 : 0.32) * bodyScale + earPosY,
          -0.1 * bodyScale + earPosZ
        );
        earPivot.rotation.set(-0.08, side * 0.18, -side * (earSideMount ? 0.5 : 0.18));

        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.12 * earScale * earWid, 0.42 * earScale * earLen, 6), limbMat);
        outer.scale.set(0.92, 1.0, 0.6);
        outer.position.y = 0.19 * earScale * earLen;
        outer.castShadow = true;
        earPivot.add(outer);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075 * earScale * earWid, 0.28 * earScale * earLen, 6), bellyMat);
        inner.scale.set(0.88, 1.0, 0.38);
        inner.position.set(0, 0.16 * earScale * earLen, 0.038 * earScale);
        earPivot.add(inner);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055 * earScale * earWid, 0.14 * earScale * earLen, 5), accentMat);
        tip.position.y = 0.39 * earScale * earLen;
        earPivot.add(tip);
      } else if (earStyle === 'ears_rabbit_long') {
        earPivot.position.set(
          side * (earSideMount ? 0.34 : 0.21) * bodyScale,
          (earSideMount ? 0.22 : 0.34) * bodyScale + earPosY,
          -0.08 * bodyScale + earPosZ
        );
        earPivot.rotation.set(-0.34, side * 0.14, -side * (earSideMount ? 0.58 : 0.2));

        const longEar = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.082 * earScale * earWid, 0.46 * earScale * earLen, 6, 8),
          skinMat
        );
        longEar.scale.set(0.92, 1.0, 0.46);
        longEar.position.y = 0.28 * earScale * earLen;
        longEar.castShadow = true;
        earPivot.add(longEar);

        const innerStrip = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.048 * earScale * earWid, 0.34 * earScale * earLen, 5, 7),
          accentMat
        );
        innerStrip.scale.set(0.85, 1.0, 0.32);
        innerStrip.position.set(0, 0.27 * earScale * earLen, 0.026 * earScale);
        earPivot.add(innerStrip);
      } else if (earStyle === 'ears_fin_frills') {
        earPivot.position.set(
          side * 0.41 * bodyScale,
          (earSideMount ? 0.06 : 0.18) * bodyScale + earPosY,
          -0.1 * bodyScale + earPosZ
        );
        earPivot.rotation.set(0.12, -side * 0.42, -side * 0.18);

        const frillWeb = new THREE.Mesh(
          new THREE.CircleGeometry(0.28 * earScale * earLen, 10, -Math.PI * 0.38, Math.PI * 0.76),
          finMat
        );
        frillWeb.scale.set(side * earWid, 1.0, 1.0);
        frillWeb.position.set(side * 0.04 * earScale, 0, 0);
        earPivot.add(frillWeb);

        for (const ang of [-0.45, 0, 0.45]) {
          const spine = new THREE.Mesh(
            new THREE.CylinderGeometry(0.014 * earScale, 0.028 * earScale, 0.32 * earScale * earLen, 6),
            accentMat
          );
          spine.rotation.z = -side * (Math.PI * 0.5 - ang);
          spine.position.set(
            side * Math.cos(ang) * 0.16 * earScale * earLen,
            Math.sin(ang) * 0.16 * earScale * earLen,
            0.01 * earScale
          );
          earPivot.add(spine);
        }
      } else if (earStyle === 'ears_bat_radar') {
        earPivot.position.set(
          side * (earSideMount ? 0.38 : 0.29) * bodyScale,
          (earSideMount ? 0.16 : 0.31) * bodyScale + earPosY,
          -0.02 * bodyScale + earPosZ
        );
        earPivot.rotation.set(0.14, side * 0.34, -side * (earSideMount ? 0.65 : 0.38));

        const dish = new THREE.Mesh(
          new THREE.ConeGeometry(0.2 * earScale * earWid, 0.44 * earScale * earLen, 7, 1, false),
          skinMat
        );
        dish.scale.set(1.18, 1.0, 0.44);
        dish.position.y = 0.2 * earScale * earLen;
        dish.castShadow = true;
        earPivot.add(dish);

        const acousticCup = new THREE.Mesh(
          new THREE.ConeGeometry(0.14 * earScale * earWid, 0.32 * earScale * earLen, 7),
          accentMat
        );
        acousticCup.scale.set(1.1, 1.0, 0.3);
        acousticCup.position.set(0, 0.18 * earScale * earLen, 0.036 * earScale);
        earPivot.add(acousticCup);

        for (let r = 0; r < 2; r++) {
          const ridge = new THREE.Mesh(
            new THREE.TorusGeometry((0.08 + r * 0.038) * earScale * earWid, 0.012 * earScale, 6, 12, Math.PI),
            limbMat
          );
          ridge.position.set(0, (0.14 + r * 0.09) * earScale * earLen, 0.056 * earScale);
          earPivot.add(ridge);
        }
      }
      headGroup.add(earPivot);
    }
  }

  // 3. FORE-LIMBS (11 ANATOMICAL ARM TYPES × 8 INDEPENDENT HAND/CLAW TYPES + SEAMLESS SHOULDER BRIDGE)
  const armsPart = bySlot.get('arms');
  const armsDef = armsPart ? PARTS_BY_ID[armsPart.partId] : PARTS_BY_ID['arms_clawed_fins'];
  const handsPart = bySlot.get('hands');
  const handsDef = handsPart ? PARTS_BY_ID[handsPart.partId] : null;
  const aScale = (armsPart?.scale ?? 1.0) * bodyScale;
  const aLenMorph = armsPart?.length ?? 1.0;
  const aWidMorph = armsPart?.width ?? 1.0;
  const hScale = (handsPart?.scale ?? armsPart?.scale ?? 1.0) * bodyScale;
  const hLenMorph = handsPart?.length ?? 1.0;
  const hWidMorph = handsPart?.width ?? 1.0;
  const shoulderU = armsPart?.attachment === 'mid' ? 0.56 : 0.76;
  const shoulderAnchor = spinePoint(shoulderU);
  const chestHalfW = bodyWidth * torsoTaperAt(shoulderU);
  const armY =
    shoulderAnchor.y -
    0.04 * bodyScale * (1 - uprightFactor * 0.55) +
    ((armsPart?.posY ?? 0) + pose.armHeight) * bodyScale;
  const armZ = shoulderAnchor.z + ((armsPart?.posZ ?? 0) + pose.armForward) * bodyScale;

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  // Nestle shoulder socket into the actual ribcage width so narrow bodies NEVER have floating arms!
  const armSpread = Math.max(
    0.11 * bodyScale,
    chestHalfW * THREE.MathUtils.lerp(0.68, 0.78, uprightFactor) + pose.armSpread * bodyScale
  );
  leftArm.position.set(-armSpread, armY, armZ);
  rightArm.position.set(armSpread, armY, armZ);
  bodyGroup.add(leftArm, rightArm);

  let weaponMeshes: Record<string, THREE.Group> = {};
  let rangedWeaponMeshes: Record<string, THREE.Group> = {};

  for (const [side, armGroup] of [
    [-1, leftArm],
    [1, rightArm],
  ] as const) {
    const aStyle = armsDef?.visualStyle ?? 'arms_clawed_fins';
    const lenMult =
      (aStyle === 'arms_long_grab'
        ? 1.38
        : aStyle === 'arms_humanoid'
          ? 1.2
          : aStyle === 'arms_dexterous'
            ? 1.18
            : aStyle === 'arms_mantis'
              ? 1.24
              : aStyle === 'arms_bear_paws'
                ? 1.08
                : 1.0) * aLenMorph;
    const thickMult =
      (aStyle === 'arms_heavy_fists'
        ? 1.42
        : aStyle === 'arms_bear_paws'
          ? 1.32
          : aStyle === 'arms_pincer'
            ? 1.18
            : aStyle === 'arms_dexterous'
              ? 0.84
              : aStyle === 'arms_humanoid'
                ? 1.06
                : 1.0) * aWidMorph;

    let weaponHandAnchor: THREE.Group = armGroup;

    // Inward clavicle / shoulder-girdle muscular bridge reaching firmly INSIDE the torso ribcage
    const inwardReach = Math.max(0.14 * bodyScale, armSpread - chestHalfW * 0.25);
    const bridgeStart = new THREE.Vector3(-side * inwardReach, 0.015 * bodyScale, 0);
    const bridgeEnd = new THREE.Vector3(0, 0, 0);
    const bridgeR = Math.min(bodyHeight * 0.42, 0.115 * aScale * Math.min(1.3, thickMult));
    addTaperedConnector(armGroup, bridgeStart, bridgeEnd, bridgeR * 1.12, bridgeR * 0.92, skinMat, 10, 1.06);

    if (aStyle === 'arms_broad_fins' && (!handsDef || handsDef.visualStyle === 'hands_webbed_flippers')) {
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.quadraticCurveTo(0.22 * aScale * aLenMorph, 0.12 * aScale * aWidMorph, 0.52 * aScale * aLenMorph, -0.08 * aScale);
      finShape.quadraticCurveTo(0.32 * aScale * aLenMorph, -0.26 * aScale * aWidMorph, 0, -0.14 * aScale);
      finShape.closePath();

      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.045 * aScale,
        bevelEnabled: true,
        bevelThickness: 0.018 * aScale,
        bevelSize: 0.015 * aScale,
        bevelSegments: 2,
      });
      disposableGeos.push(finGeo);
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.scale.x = side;
      fin.rotation.y = -side * 0.35;
      fin.rotation.z = -side * 0.25;
      fin.castShadow = true;
      armGroup.add(fin);

      const finGrip = new THREE.Group();
      finGrip.position.set(side * 0.28 * aScale, -0.1 * aScale, 0.2 * aScale);
      armGroup.add(finGrip);
      weaponHandAnchor = finGrip;
    } else {
      // Sculpted connected anatomical chain: Shoulder Deltoid -> Upper Arm (bicep) -> Elbow -> Forearm -> Wrist -> Sculpted Hand!
      const upperLen = 0.34 * aScale * lenMult;
      const foreLen = 0.32 * aScale * lenMult;
      const shoulderR = 0.135 * aScale * thickMult;
      const elbowR = 0.095 * aScale * thickMult;
      const wristR = (aStyle === 'arms_heavy_fists' || aStyle === 'arms_bear_paws' ? 0.092 : 0.068) * aScale * thickMult;

      // 1) Sculpted Deltoid Shoulder Cap seamlessly anchored into the torso
      const shoulderCapGeo = new THREE.SphereGeometry(shoulderR, 12, 10);
      disposableGeos.push(shoulderCapGeo);
      const shoulderCap = new THREE.Mesh(shoulderCapGeo, skinMat);
      shoulderCap.scale.set(1.08, 1.02, 1.12);
      shoulderCap.castShadow = true;
      armGroup.add(shoulderCap);

      // 2) Upper Arm pivot (angles naturally downward, slightly outward, and forward)
      const upperPivot = new THREE.Group();
      upperPivot.rotation.set(
        isUpright ? -0.18 : 0.28,
        side * (isUpright ? 0.12 : 0.2),
        side * (isUpright ? 0.22 : 0.38)
      );
      armGroup.add(upperPivot);

      // Tapered muscular upper arm bone + bicep volume (no uniform stick!)
      const upperGeo = new THREE.CylinderGeometry(shoulderR * 0.84, elbowR * 0.96, upperLen, 10);
      disposableGeos.push(upperGeo);
      const upperMesh = new THREE.Mesh(upperGeo, skinMat);
      upperMesh.position.set(0, -upperLen * 0.5, 0);
      upperMesh.castShadow = true;
      upperPivot.add(upperMesh);

      const bicep = new THREE.Mesh(new THREE.SphereGeometry(shoulderR * 0.72, 10, 8), skinMat);
      bicep.scale.set(0.86, 1.35, 1.05);
      bicep.position.set(0, -upperLen * 0.44, shoulderR * 0.2);
      upperPivot.add(bicep);

      // 3) Elbow Joint (exact end of upper arm, bends forward so forearm reaches cleanly forward!)
      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -upperLen, 0);
      const elbowBendX =
        aStyle === 'arms_mantis'
          ? -1.45
          : isUpright
            ? -0.82
            : -1.08;
      elbowPivot.rotation.set(elbowBendX, -side * 0.12, -side * (isUpright ? 0.14 : 0.24));
      upperPivot.add(elbowPivot);

      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(elbowR * 1.02, 10, 8), limbMat);
      elbowCap.castShadow = true;
      elbowPivot.add(elbowCap);

      // 4) Tapered Muscular Forearm (thick near elbow, slender near wrist)
      const foreGeo = new THREE.CylinderGeometry(elbowR * 0.98, wristR, foreLen, 10);
      disposableGeos.push(foreGeo);
      const foreMesh = new THREE.Mesh(
        foreGeo,
        aStyle === 'arms_pincer' || aStyle === 'arms_mantis' ? accentMat : limbMat
      );
      foreMesh.position.set(0, -foreLen * 0.5, 0);
      foreMesh.castShadow = true;
      elbowPivot.add(foreMesh);

      // Forearm muscle / armor accent depending on variety
      if (aStyle === 'arms_humanoid' || aStyle === 'arms_heavy_fists' || aStyle === 'arms_bear_paws') {
        const foreMuscle = new THREE.Mesh(new THREE.SphereGeometry(elbowR * 0.84, 10, 8), limbMat);
        foreMuscle.scale.set(0.95, 1.35, 1.05);
        foreMuscle.position.set(0, -foreLen * 0.34, 0.02 * aScale);
        elbowPivot.add(foreMuscle);
      }
      if (aStyle === 'arms_humanoid') {
        // Subtle wrist cuff accent
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(wristR * 1.18, wristR * 1.1, 0.065 * aScale, 10),
          accentMat
        );
        cuff.position.set(0, -foreLen * 0.86, 0);
        elbowPivot.add(cuff);
      } else if (aStyle === 'arms_pincer' || aStyle === 'arms_mantis') {
        // Dorsal chitin armor ridge along outer forearm
        for (let r = 0; r < 3; r++) {
          const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.036 * aScale, 0.095 * aScale, 5), clawMat);
          ridge.position.set(side * elbowR * 0.55, -foreLen * (0.28 + r * 0.25), -elbowR * 0.55);
          ridge.rotation.x = -Math.PI * 0.65;
          elbowPivot.add(ridge);
        }
      }

      // 5) Sculpted Wrist & Hand Pivot (exact end of forearm; local -Y = out along fingers, +Z = palm/forward)
      const handPivot = new THREE.Group();
      handPivot.position.set(0, -foreLen, 0);
      elbowPivot.add(handPivot);

      const wristBall = new THREE.Mesh(new THREE.SphereGeometry(wristR * 1.02, 8, 8), limbMat);
      handPivot.add(wristBall);

      // Helper: build a proper 2-phalanx articulated finger (proximal + curved distal tip + knuckle)
      const addArticulatedFinger = (
        px: number,
        py: number,
        pz: number,
        fRadius: number,
        fLen: number,
        splayZ: number,
        curlX: number,
        fingerMat: THREE.Material,
        addClawTip = false,
        clawScale = 1.0
      ) => {
        const fRoot = new THREE.Group();
        fRoot.position.set(px, py, pz);
        fRoot.rotation.set(curlX, 0, splayZ);

        const knuckle = new THREE.Mesh(new THREE.SphereGeometry(fRadius * 1.12, 7, 6), fingerMat);
        fRoot.add(knuckle);

        const p1Len = fLen * 0.56;
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(fRadius * 0.96, fRadius * 0.82, p1Len, 7), fingerMat);
        p1.position.y = -p1Len * 0.5;
        p1.castShadow = true;
        fRoot.add(p1);

        const midJoint = new THREE.Group();
        midJoint.position.y = -p1Len;
        midJoint.rotation.x = 0.42; // natural slight inward curl
        fRoot.add(midJoint);

        const jBall = new THREE.Mesh(new THREE.SphereGeometry(fRadius * 0.85, 6, 6), fingerMat);
        midJoint.add(jBall);

        const p2Len = fLen * 0.48;
        const p2 = new THREE.Mesh(new THREE.CylinderGeometry(fRadius * 0.8, fRadius * 0.58, p2Len, 7), fingerMat);
        p2.position.y = -p2Len * 0.5;
        midJoint.add(p2);

        const tipCap = new THREE.Mesh(new THREE.SphereGeometry(fRadius * 0.62, 6, 6), fingerMat);
        tipCap.position.y = -p2Len;
        midJoint.add(tipCap);

        if (addClawTip) {
          const tipClaw = new THREE.Mesh(
            new THREE.ConeGeometry(fRadius * 0.72 * clawScale, fLen * 0.55 * clawScale, 6),
            clawMat
          );
          tipClaw.rotation.x = Math.PI + 0.35;
          tipClaw.position.set(0, -p2Len - fLen * 0.22 * clawScale, fRadius * 0.35);
          midJoint.add(tipClaw);
        }

        handPivot.add(fRoot);
      };

      // Build each distinct Hand / Paw / Claw / Pincer / Blade variety (driven independently by the 'hands' slot!)
      const rawHandStyle = handsDef?.visualStyle ?? aStyle;
      const handStyle:
        | 'heavy_fists'
        | 'pincer'
        | 'mantis'
        | 'razor_claws'
        | 'bear_paws'
        | 'webbed_palms'
        | 'artisan_fingers'
        | 'starter_palms' =
        rawHandStyle === 'hands_heavy_knuckles' || rawHandStyle === 'arms_heavy_fists'
          ? 'heavy_fists'
          : rawHandStyle === 'hands_pincer_claws' || rawHandStyle === 'arms_pincer'
            ? 'pincer'
            : rawHandStyle === 'hands_mantis_blades' || rawHandStyle === 'arms_mantis'
              ? 'mantis'
              : rawHandStyle === 'hands_razor_claws' || rawHandStyle === 'arms_razor_claws'
                ? 'razor_claws'
                : rawHandStyle === 'hands_bear_paws' || rawHandStyle === 'arms_bear_paws'
                  ? 'bear_paws'
                  : rawHandStyle === 'hands_webbed_flippers' || rawHandStyle === 'arms_webbed_palms'
                    ? 'webbed_palms'
                    : rawHandStyle === 'hands_artisan_fingers' ||
                        rawHandStyle === 'arms_dexterous' ||
                        rawHandStyle === 'arms_humanoid' ||
                        rawHandStyle === 'arms_long_grab'
                      ? 'artisan_fingers'
                      : 'starter_palms';
      const handScaleEff = hScale * (0.85 + hWidMorph * 0.15);
      const handLenEff = hScale * hLenMorph;
      const handThickEff = thickMult * hWidMorph;

      if (handStyle === 'heavy_fists') {
        // Broad heavy gorilla knuckle-fist with 4 sculpted finger ridges & massive side thumb
        const fistW = 0.22 * handScaleEff * handThickEff;
        const fistH = 0.18 * handLenEff * handThickEff;
        const fistD = 0.16 * handScaleEff * handThickEff;

        const fistCore = new THREE.Mesh(new THREE.BoxGeometry(fistW, fistH, fistD), limbMat);
        fistCore.position.set(0, -fistH * 0.45, 0.015 * aScale);
        fistCore.castShadow = true;
        handPivot.add(fistCore);

        // Rounded back-of-hand armor plates & 4 heavy curled knuckle cylinders
        const backPlate = new THREE.Mesh(new THREE.SphereGeometry(fistW * 0.54, 10, 8), accentMat);
        backPlate.scale.set(1.02, 0.72, 0.62);
        backPlate.position.set(0, -fistH * 0.38, -fistD * 0.35);
        handPivot.add(backPlate);

        for (let k = 0; k < 4; k++) {
          const kx = ((k - 1.5) / 1.5) * fistW * 0.36;
          const knuckle = new THREE.Mesh(new THREE.SphereGeometry(fistW * 0.18, 8, 7), accentMat);
          knuckle.position.set(kx, -fistH * 0.84, fistD * 0.12);
          handPivot.add(knuckle);

          const curledFinger = new THREE.Mesh(
            new THREE.CapsuleGeometry(fistW * 0.14, fistH * 0.42, 4, 7),
            limbMat
          );
          curledFinger.position.set(kx, -fistH * 0.62, fistD * 0.42);
          curledFinger.rotation.x = 0.45;
          handPivot.add(curledFinger);
        }

        // Massive wrapped side thumb
        const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(fistW * 0.16, fistH * 0.48, 4, 7), limbMat);
        thumb.position.set(-side * fistW * 0.48, -fistH * 0.48, fistD * 0.35);
        thumb.rotation.set(0.55, 0, side * 0.58);
        handPivot.add(thumb);
      } else if (handStyle === 'pincer') {
        // Huge articulated crustacean two-jaw crushing pincer claw with serrated inner teeth!
        const pScale = handScaleEff * handThickEff;
        const baseShell = new THREE.Mesh(new THREE.SphereGeometry(0.13 * pScale, 12, 10), accentMat);
        baseShell.scale.set(1.15, 1.32, 0.82);
        baseShell.position.set(0, -0.1 * pScale, 0);
        baseShell.castShadow = true;
        handPivot.add(baseShell);

        // Outer massive curved crusher jaw
        const outerJaw = new THREE.Group();
        outerJaw.position.set(side * 0.055 * pScale, -0.18 * pScale, 0);
        outerJaw.rotation.z = -side * 0.16;
        const ojMain = new THREE.Mesh(new THREE.ConeGeometry(0.088 * pScale, 0.36 * pScale, 8), accentMat);
        ojMain.scale.set(1.0, 1.0, 0.62);
        ojMain.rotation.x = Math.PI;
        ojMain.position.set(side * 0.02 * pScale, -0.16 * pScale, 0);
        ojMain.castShadow = true;
        outerJaw.add(ojMain);
        for (let t = 0; t < 3; t++) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.022 * pScale, 0.055 * pScale, 5), clawMat);
          tooth.rotation.z = side * Math.PI * 0.5;
          tooth.position.set(-side * 0.045 * pScale, -(0.07 + t * 0.08) * pScale, 0);
          outerJaw.add(tooth);
        }
        handPivot.add(outerJaw);

        // Inner opposing movable pincer jaw
        const innerJaw = new THREE.Group();
        innerJaw.position.set(-side * 0.055 * pScale, -0.17 * pScale, 0.01 * pScale);
        innerJaw.rotation.z = side * 0.28;
        const ijMain = new THREE.Mesh(new THREE.ConeGeometry(0.068 * pScale, 0.31 * pScale, 8), clawMat);
        ijMain.scale.set(1.0, 1.0, 0.58);
        ijMain.rotation.x = Math.PI;
        ijMain.position.set(-side * 0.015 * pScale, -0.14 * pScale, 0);
        ijMain.castShadow = true;
        innerJaw.add(ijMain);
        handPivot.add(innerJaw);
      } else if (handStyle === 'mantis') {
        // Folded chitinous scythe-blade raptorial hand with serrated inner edge!
        const mScale = handLenEff * lenMult;
        const bladeShape = new THREE.Shape();
        bladeShape.moveTo(0, 0);
        bladeShape.quadraticCurveTo(0.09 * mScale, -0.18 * mScale, 0.02 * mScale, -0.52 * mScale);
        bladeShape.quadraticCurveTo(-0.07 * mScale, -0.26 * mScale, -0.055 * mScale, -0.02 * mScale);
        bladeShape.closePath();

        const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.032 * aScale,
          bevelEnabled: true,
          bevelThickness: 0.012 * aScale,
          bevelSize: 0.01 * aScale,
          bevelSegments: 2,
        });
        disposableGeos.push(bladeGeo);
        const bladeMesh = new THREE.Mesh(bladeGeo, accentMat);
        bladeMesh.position.set(0, -0.02 * aScale, -0.016 * aScale);
        bladeMesh.rotation.y = Math.PI * 0.5;
        bladeMesh.rotation.x = 0.22;
        bladeMesh.castShadow = true;
        handPivot.add(bladeMesh);

        // Razor serrated inner teeth along the scythe
        for (let s = 0; s < 5; s++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018 * aScale, 0.065 * aScale, 5), clawMat);
          spike.position.set(0, -(0.1 + s * 0.075) * mScale, 0.055 * aScale);
          spike.rotation.x = Math.PI * 0.5 + 0.35;
          handPivot.add(spike);
        }
      } else if (handStyle === 'razor_claws') {
        // Muscular padded predator paw + 4 curved scythe-blade talons + side dewclaw!
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.115 * handScaleEff * handThickEff, 10, 8), limbMat);
        palm.scale.set(1.22, 1.0, 0.65);
        palm.position.set(0, -0.08 * aScale, 0.01 * aScale);
        palm.castShadow = true;
        handPivot.add(palm);

        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.075 * aScale * thickMult, 8, 6), bellyMat);
        pad.scale.set(1.15, 0.85, 0.45);
        pad.position.set(0, -0.09 * aScale, 0.065 * aScale);
        handPivot.add(pad);

        for (let f = 0; f < 4; f++) {
          const frac = (f - 1.5) / 1.5;
          const fx = frac * 0.105 * aScale * thickMult;
          const fz = (1 - Math.abs(frac) * 0.35) * 0.025 * aScale;
          addArticulatedFinger(
            fx,
            -0.14 * aScale,
            fz,
            0.024 * aScale * thickMult,
            0.13 * aScale,
            -frac * 0.24,
            0.32,
            limbMat,
            true,
            1.95
          );
        }
        // Sharp inner dewclaw
        addArticulatedFinger(
          -side * 0.11 * aScale,
          -0.07 * aScale,
          0.035 * aScale,
          0.022 * aScale,
          0.095 * aScale,
          side * 0.65,
          0.42,
          limbMat,
          true,
          1.4
        );
      } else if (handStyle === 'bear_paws') {
        // Wide heavy bear palm with thick fleshy pad & 5 stout hooked claws!
        const pW = 0.16 * handScaleEff * handThickEff;
        const palm = new THREE.Mesh(new THREE.SphereGeometry(pW, 12, 10), limbMat);
        palm.scale.set(1.18, 0.92, 0.58);
        palm.position.set(0, -0.09 * aScale, 0.015 * aScale);
        palm.castShadow = true;
        handPivot.add(palm);

        const pawPad = new THREE.Mesh(new THREE.SphereGeometry(pW * 0.68, 10, 8), accentMat);
        pawPad.scale.set(1.1, 0.85, 0.42);
        pawPad.position.set(0, -0.1 * aScale, pW * 0.45);
        handPivot.add(pawPad);

        for (let f = 0; f < 5; f++) {
          const frac = (f - 2) / 2;
          const fx = frac * pW * 0.9;
          const fy = -0.15 * aScale + Math.abs(frac) * 0.025 * aScale;
          addArticulatedFinger(
            fx,
            fy,
            0.02 * aScale,
            0.03 * aScale * thickMult,
            0.115 * aScale,
            -frac * 0.28,
            0.35,
            limbMat,
            true,
            1.35
          );
        }
      } else if (handStyle === 'webbed_palms') {
        // Broad amphibious palm + 4 splayed articulated digits + translucent aqua swim-webbing!
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.105 * handScaleEff * handThickEff, 10, 8), limbMat);
        palm.scale.set(1.22, 1.05, 0.48);
        palm.position.set(0, -0.08 * aScale, 0.01 * aScale);
        handPivot.add(palm);

        const fingerXs: number[] = [];
        for (let f = 0; f < 4; f++) {
          const frac = (f - 1.5) / 1.5;
          const fx = frac * 0.105 * aScale;
          fingerXs.push(fx);
          addArticulatedFinger(
            fx,
            -0.13 * aScale,
            0.01 * aScale,
            0.02 * aScale,
            (0.18 - Math.abs(frac) * 0.03) * aScale,
            -frac * 0.36,
            0.18,
            limbMat,
            false
          );
        }
        // Translucent aqua webbing fan between splayed fingers
        const webShape = new THREE.Shape();
        webShape.moveTo(fingerXs[0] * 0.7, -0.08 * aScale);
        webShape.lineTo(fingerXs[0] * 1.48, -0.26 * aScale);
        webShape.quadraticCurveTo(0, -0.29 * aScale, fingerXs[3] * 1.48, -0.26 * aScale);
        webShape.lineTo(fingerXs[3] * 0.7, -0.08 * aScale);
        webShape.closePath();
        const webGeo = new THREE.ExtrudeGeometry(webShape, { depth: 0.014 * aScale, bevelEnabled: false });
        disposableGeos.push(webGeo);
        const webMesh = new THREE.Mesh(webGeo, finMat);
        webMesh.position.set(0, 0, -0.007 * aScale);
        handPivot.add(webMesh);

        // Opposable side thumb
        addArticulatedFinger(
          -side * 0.095 * aScale,
          -0.065 * aScale,
          0.032 * aScale,
          0.022 * aScale,
          0.115 * aScale,
          side * 0.68,
          0.35,
          limbMat,
          false
        );
      } else {
        // Sculpted 5-fingered Palms (artisan_fingers) or 3-fingered Amphibian Palms (starter_palms)!
        const isSlender = handStyle === 'artisan_fingers';
        const isStarterPaw = handStyle === 'starter_palms';
        const fingerCount = isStarterPaw ? 3 : 4;
        const palmW = (isSlender ? 0.115 : 0.128) * handScaleEff * handThickEff;
        const palmH = (isSlender ? 0.135 : 0.125) * handLenEff;
        const palmD = 0.056 * handScaleEff * handThickEff;

        // Bevelled sculpted palm block + softly rounded heel pad
        const palm = new THREE.Mesh(new THREE.BoxGeometry(palmW, palmH, palmD), limbMat);
        palm.position.set(0, -palmH * 0.55, 0.01 * aScale);
        palm.castShadow = true;
        handPivot.add(palm);

        const palmHeel = new THREE.Mesh(new THREE.SphereGeometry(palmW * 0.48, 8, 8), limbMat);
        palmHeel.scale.set(1.05, 0.85, 0.68);
        palmHeel.position.set(0, -palmH * 0.3, 0.016 * aScale);
        handPivot.add(palmHeel);

        // Articulated curved fingers with natural middle-finger length curve
        const baseFingerLen = (aStyle === 'arms_long_grab' ? 0.21 : isSlender ? 0.185 : isStarterPaw ? 0.125 : 0.155) * aScale;
        const baseFingerR = (isSlender ? 0.018 : 0.022) * aScale * thickMult;

        for (let f = 0; f < fingerCount; f++) {
          const frac = (f - (fingerCount - 1) / 2) / ((fingerCount - 1) / 2);
          const fx = frac * palmW * 0.39;
          const lengthCurve = 1.06 - Math.abs(frac) * 0.18;
          addArticulatedFinger(
            fx,
            -palmH * 1.04,
            0.008 * aScale,
            baseFingerR,
            baseFingerLen * lengthCurve,
            -frac * 0.16,
            0.26,
            limbMat,
            isStarterPaw,
            0.9
          );
        }

        // Distinct opposable thumb on inner palm edge!
        addArticulatedFinger(
          -side * palmW * 0.52,
          -palmH * 0.42,
          palmD * 0.42,
          baseFingerR * 1.15,
          baseFingerLen * 0.72,
          side * 0.68,
          0.42,
          limbMat,
          isStarterPaw,
          0.75
        );
      }

      // Weapon anchor directly inside the sculpted palm, oriented cleanly in creature forward space (+Z forward, +Y up)
      const gripAnchor = new THREE.Group();
      gripAnchor.position.set(0, -0.11 * aScale, 0.04 * aScale);
      // Counter-rotate local arm chain tilt so weapons (sword, bow, rifle) point strictly forward (+Z) & upright (+Y)!
      gripAnchor.rotation.set(-(elbowBendX + (isUpright ? -0.18 : 0.28)), 0, 0);
      handPivot.add(gripAnchor);
      weaponHandAnchor = gripAnchor;
    }

    // Mount all 6 era melee weapon meshes right inside the RIGHT sculpted hand
    if (side === 1) {
      const mount = new THREE.Group();
      weaponMeshes = buildMeleeWeaponMeshes(disposableMats);
      for (const [id, mesh] of Object.entries(weaponMeshes)) {
        mesh.visible = opts?.meleeWeaponId === id;
        mount.add(mesh);
      }
      weaponHandAnchor.add(mount);
    }

    // Mount all 6 era VISIBLE 3D ranged weapons (bow, crossbow, musket, plasma rifle...) inside the LEFT sculpted hand!
    if (side === -1) {
      const rMount = new THREE.Group();
      rangedWeaponMeshes = buildRangedWeaponMeshes(disposableMats);
      for (const [id, mesh] of Object.entries(rangedWeaponMeshes)) {
        mesh.visible = opts?.rangedWeaponId === id;
        rMount.add(mesh);
      }
      weaponHandAnchor.add(rMount);
    }
  }

  // 4. HIND LEGS (7 TYPES + SPORE MORPHING)
  // 4. HIND LEGS (CONNECTED PELVIS -> HIP -> THIGH -> KNEE -> SHIN -> ANKLE -> FOOT CHAIN, ZERO FLOATING PARTS!)
  const lScale = (legsPart?.scale ?? 1.0) * bodyScale;
  const hipU = isUpright ? 0.08 : legsPart?.attachment === 'mid' ? 0.34 : 0.14;
  const hipAnchor = spinePoint(hipU);
  const pelvisHalfW = bodyWidth * torsoTaperAt(hipU);
  const hipX = Math.max(0.11 * bodyScale, pelvisHalfW * (isUpright ? 0.50 : 0.62));
  const hipY = hipAnchor.y - bodyHeight * 0.14 + (legsPart?.posY ?? 0) * bodyScale;
  const hipZ = hipAnchor.z + (legsPart?.posZ ?? 0) * bodyScale;
  const legStyle = legsDef?.visualStyle ?? 'legs_webbed';
  const isWebbed = legStyle === 'legs_webbed';
  const isPillar = legStyle === 'legs_pillar';
  const isClimber = legStyle === 'legs_climber';

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  leftLeg.position.set(-hipX, hipY, hipZ);
  rightLeg.position.set(hipX, hipY, hipZ);
  bodyGroup.add(leftLeg, rightLeg);

  // Exact ground reach from hip joint to ground y = 0 (since bodyGroup sits at y = hipHeight)
  const legDrop = Math.max(0.30 * bodyScale, hipHeight + hipY - 0.06 * bodyScale);

  for (const [side, legGroup] of [
    [-1, leftLeg],
    [1, rightLeg],
  ] as const) {
    const hipR = (isPillar ? 0.21 : legStyle === 'legs_sprinter' ? 0.14 : 0.17) * lScale * legWidMorph;
    const kneeR = (isPillar ? 0.17 : legStyle === 'legs_sprinter' ? 0.095 : 0.12) * lScale * legWidMorph;
    const ankleR = (isPillar ? 0.14 : legStyle === 'legs_sprinter' ? 0.072 : 0.092) * lScale * legWidMorph;

    const pelvisInner = new THREE.Vector3(-side * Math.min(hipX * 0.65, 0.22 * bodyScale), 0.04 * bodyScale, 0);
    const hipPos = new THREE.Vector3(0, 0, 0);
    const kneeFwdZ =
      (legStyle === 'legs_leaper' ? 0.16 : isPillar ? 0.04 : isUpright ? 0.06 : 0.10) * lScale;
    const kneePos = new THREE.Vector3(side * 0.055 * lScale, -legDrop * 0.46, kneeFwdZ);
    const ankleZ = (legStyle === 'legs_leaper' ? -0.09 : isPillar ? 0.02 : -0.01) * lScale;
    const anklePos = new THREE.Vector3(side * 0.065 * lScale, -legDrop, ankleZ);

    // 1) Inward pelvis-to-hip socket bridge + hip joint cap (always connected inside pelvis!)
    addTaperedConnector(legGroup, pelvisInner, hipPos, hipR * 1.08, hipR * 0.96, skinMat, 10, 1.1);
    const hipCapGeo = new THREE.SphereGeometry(hipR, 10, 8);
    disposableGeos.push(hipCapGeo);
    const hipCap = new THREE.Mesh(hipCapGeo, skinMat);
    hipCap.scale.set(0.95, 1.05, 1.08);
    hipCap.castShadow = true;
    legGroup.add(hipCap);

    // 2) Muscular tapered thigh connecting hip -> knee seamlessly + thigh contour muscle
    addTaperedConnector(legGroup, hipPos, kneePos, hipR * 0.94, kneeR * 1.04, skinMat, 10, 1.08);
    const thighMuscleGeo = new THREE.SphereGeometry(hipR * 0.88, 10, 8);
    disposableGeos.push(thighMuscleGeo);
    const thighMuscle = new THREE.Mesh(thighMuscleGeo, skinMat);
    thighMuscle.position.copy(hipPos).lerp(kneePos, 0.44);
    thighMuscle.scale.set(isPillar ? 1.05 : 0.86, 1.25, legStyle === 'legs_leaper' ? 1.32 : 1.08);
    thighMuscle.castShadow = true;
    legGroup.add(thighMuscle);

    // 3) Knee joint sphere
    const kneeCapGeo = new THREE.SphereGeometry(kneeR * 1.02, 10, 8);
    disposableGeos.push(kneeCapGeo);
    const kneeCap = new THREE.Mesh(kneeCapGeo, isClimber ? accentMat : limbMat);
    kneeCap.position.copy(kneePos);
    kneeCap.castShadow = true;
    legGroup.add(kneeCap);

    // 4) Tapered shin connecting knee -> ankle seamlessly
    addTaperedConnector(
      legGroup,
      kneePos,
      anklePos,
      kneeR * 0.96,
      ankleR * 1.05,
      isClimber ? accentMat : limbMat,
      10,
      1.08
    );

    // 5) Ankle joint + clawed/webbed foot anchored right at the ankle (zero gap to ground!)
    const ankleGeo = new THREE.SphereGeometry(ankleR * 1.05, 8, 7);
    disposableGeos.push(ankleGeo);
    const ankleMesh = new THREE.Mesh(ankleGeo, isClimber ? accentMat : limbMat);
    ankleMesh.position.copy(anklePos);
    legGroup.add(ankleMesh);

    const foot = createClawedFoot(limbMat, clawMat, isWebbed, lScale * (0.75 + legWidMorph * 0.25), isClimber ? 1.65 : 1.0);
    foot.position.set(anklePos.x, anklePos.y, anklePos.z + 0.04 * lScale);
    legGroup.add(foot);
  }

  // 5. WINGS (5 DISTINCT FLIGHT TYPES FROM 'wings' SLOT, OR AUTO-WINGS FOR FLIER SQUAD WARRIORS)
  const wingsPart = bySlot.get('wings');
  const wingsDef = wingsPart ? PARTS_BY_ID[wingsPart.partId] : undefined;
  let wingsGroup: THREE.Group | null = null;
  const forceFlierWings = opts?.squadRole === 'flier' && (!wingsDef || wingsDef.wingType === 'none');
  const wingType: WingFlightType = forceFlierWings ? 'eagle' : (wingsDef?.wingType ?? 'none');

  if ((wingsDef && wingsPart && wingType !== 'none') || forceFlierWings) {
    const wScale = (wingsPart?.scale ?? 1.05) * bodyScale;
    const wLen = wingsPart?.length ?? 1.05;
    const wWid = wingsPart?.width ?? 1.0;
    wingsGroup = new THREE.Group();
    const wingAnchor = spinePoint(0.62);
    const wy =
      wingAnchor.y +
      ((wingsPart?.attachment ?? 'top') === 'top' ? bodyHeight * 0.75 * cosP : bodyHeight * 0.35 * cosP) +
      (wingsPart?.posY ?? 0) * bodyScale;
    wingsGroup.position.set(
      0,
      wy,
      wingAnchor.z - bodyHeight * 0.45 * sinP + (wingsPart?.posZ ?? 0) * bodyScale
    );
    bodyGroup.add(wingsGroup);

    const isDragonfly = wingType === 'dragonfly';
    const span =
      (wingType === 'dragon'
        ? 1.85
        : wingType === 'eagle'
          ? 1.72
          : wingType === 'feathered'
            ? 1.25
            : wingType === 'dragonfly'
              ? 1.45
              : 1.05) * wLen;

    const wingShape = new THREE.Shape();
    if (isDragonfly) {
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(span * 0.55 * wScale, 0.26 * wScale * wWid, span * wScale, 0.08 * wScale * wWid);
      wingShape.quadraticCurveTo(span * 0.6 * wScale, -0.18 * wScale * wWid, 0, -0.08 * wScale * wWid);
    } else if (wingType === 'dragon') {
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(span * 0.4 * wScale, 0.62 * wScale * wWid, span * wScale, 0.38 * wScale * wWid);
      wingShape.lineTo(span * 0.78 * wScale, -0.15 * wScale * wWid);
      wingShape.lineTo(span * 0.5 * wScale, -0.04 * wScale * wWid);
      wingShape.lineTo(span * 0.28 * wScale, -0.25 * wScale * wWid);
      wingShape.lineTo(0, -0.12 * wScale * wWid);
    } else {
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(span * 0.42 * wScale, 0.46 * wScale * wWid, span * wScale, 0.25 * wScale * wWid);
      wingShape.quadraticCurveTo(span * 0.75 * wScale, -0.2 * wScale * wWid, span * 0.35 * wScale, -0.24 * wScale * wWid);
      wingShape.lineTo(0, -0.12 * wScale * wWid);
    }
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: (isDragonfly ? 0.015 : 0.032) * wScale,
      bevelEnabled: !isDragonfly,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    disposableGeos.push(wingGeo);

    const wMat = isDragonfly ? insectWingMat : wingType === 'dragon' ? accentMat : finMat;
    const pairCount = isDragonfly ? 2 : 1;

    for (let pair = 0; pair < pairCount; pair++) {
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.name = side < 0 ? 'leftWing' : 'rightWing';
        pivot.position.set(side * 0.14 * bodyScale, 0, -pair * 0.28 * bodyScale);
        const w = new THREE.Mesh(wingGeo, wMat);
        w.scale.x = side;
        w.rotation.x = 0.2;
        w.castShadow = !isDragonfly;
        pivot.add(w);

        // Feather tip accents on feathered/eagle wings
        if (wingType === 'feathered' || wingType === 'eagle') {
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1 * wScale, 0.42 * wScale, 5), accentMat);
          tip.rotation.z = -side * Math.PI * 0.42;
          tip.position.set(side * span * 0.92 * wScale, 0.2 * wScale * wWid, 0);
          pivot.add(tip);
        }
        wingsGroup.add(pivot);
      }
    }
  }

  // 6. TAIL (CONTINUOUS SEAMLESS TAPERED TAIL EMBEDDED IN PELVIS — ZERO DETACHED SEGMENTS!)
  const tailPart = bySlot.get('tail');
  const tailDef = tailPart ? PARTS_BY_ID[tailPart.partId] : PARTS_BY_ID['tail_fish_fan'];
  const tScale = (tailPart?.scale ?? 1.0) * bodyScale;
  const tLen = tailPart?.length ?? 1.0;
  const tWid = tailPart?.width ?? 1.0;

  const tailGroup = new THREE.Group();
  const tailAnchor = spinePoint(0.0);
  // Start tail root embedded inside the rear pelvis so it NEVER looks detached!
  tailGroup.position.set(
    0,
    tailAnchor.y - 0.02 * bodyScale + (tailPart?.posY ?? 0) * bodyScale,
    tailAnchor.z + 0.10 * bodyScale + (tailPart?.posZ ?? 0) * bodyScale
  );
  tailGroup.scale.set(tWid, 0.78 + tWid * 0.22, tLen);
  bodyGroup.add(tailGroup);

  const isNoTail = tailDef?.visualStyle === 'tail_none';
  const isWhip = tailDef?.visualStyle === 'tail_whip';
  const isFluffyPlume = tailDef?.visualStyle === 'tail_fluffy_plume';
  const isScorpion = tailDef?.visualStyle === 'tail_scorpion_stinger';

  if (isNoTail) {
    // Tailless silhouette ("Без хвоста"): clean pelvis with zero tail geometry!
  } else if (isScorpion) {
    // Segmented armored chitinous scorpion tail curving up & forward with glowing venomous stinger!
    const scorpPts: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.04 * tScale, -0.34 * tScale),
      new THREE.Vector3(0, 0.24 * tScale, -0.64 * tScale),
      new THREE.Vector3(0, 0.58 * tScale, -0.78 * tScale),
      new THREE.Vector3(0, 0.94 * tScale, -0.68 * tScale),
      new THREE.Vector3(0, 1.18 * tScale, -0.4 * tScale),
      new THREE.Vector3(0, 1.24 * tScale, -0.1 * tScale),
    ];
    const scorpRadii = [0.21, 0.18, 0.155, 0.135, 0.115, 0.095, 0.08].map((r) => r * tScale);
    for (let i = 0; i < scorpPts.length - 1; i++) {
      addTaperedConnector(tailGroup, scorpPts[i], scorpPts[i + 1], scorpRadii[i], scorpRadii[i + 1], shellMat, 9, 1.12);
      const plateGeo = new THREE.SphereGeometry(scorpRadii[i + 1] * 1.18, 10, 8);
      disposableGeos.push(plateGeo);
      const plate = new THREE.Mesh(plateGeo, i % 2 === 0 ? shellMat : accentMat);
      plate.scale.set(1.15, 0.92, 1.1);
      plate.position.copy(scorpPts[i + 1]);
      plate.castShadow = !xrayMode;
      tailGroup.add(plate);
    }
    const venomBulbMat = new THREE.MeshPhysicalMaterial({
      color: '#a855f7',
      emissive: '#7e22ce',
      emissiveIntensity: 0.72,
      roughness: 0.2,
      clearcoat: 0.8,
    });
    const stingerTipMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#16a34a',
      emissiveIntensity: 0.85,
      roughness: 0.18,
    });
    disposableMats.push(venomBulbMat, stingerTipMat);
    const tipAnchor = scorpPts[scorpPts.length - 1];
    const bulbGeo = new THREE.SphereGeometry(0.145 * tScale, 12, 10);
    disposableGeos.push(bulbGeo);
    const bulb = new THREE.Mesh(bulbGeo, venomBulbMat);
    bulb.scale.set(0.95, 0.92, 1.35);
    bulb.position.set(0, tipAnchor.y, tipAnchor.z + 0.08 * tScale);
    tailGroup.add(bulb);

    const barbGeo = new THREE.ConeGeometry(0.055 * tScale, 0.34 * tScale, 8);
    disposableGeos.push(barbGeo);
    const barb = new THREE.Mesh(barbGeo, stingerTipMat);
    barb.rotation.x = Math.PI * 0.62;
    barb.position.set(0, tipAnchor.y - 0.06 * tScale, tipAnchor.z + 0.28 * tScale);
    tailGroup.add(barb);
  } else if (isFluffyPlume) {
    // Lush layered fluffy fox/squirrel fan tail curving gently upward with soft cream-tinted tip!
    const plumePts: THREE.Vector3[] = [];
    const plumeSegs = 6;
    for (let i = 0; i <= plumeSegs; i++) {
      const u = i / plumeSegs;
      const z = -u * 1.15 * tScale;
      const y = Math.pow(u, 1.55) * 0.44 * tScale - Math.sin(u * Math.PI) * 0.06 * tScale;
      plumePts.push(new THREE.Vector3(0, y, z));
    }
    for (let i = 0; i < plumeSegs; i++) {
      const u = (i + 0.5) / plumeSegs;
      const tuftR = (0.17 + Math.sin(u * Math.PI) * 0.19) * tScale;
      const tuftGeo = new THREE.SphereGeometry(tuftR, 12, 10);
      disposableGeos.push(tuftGeo);
      const isTipTuft = i >= plumeSegs - 2;
      const tuft = new THREE.Mesh(tuftGeo, isTipTuft ? bellyMat : i % 2 === 0 ? skinMat : accentMat);
      tuft.scale.set(1.12, 1.06, 1.32);
      tuft.position.copy(plumePts[i]).lerp(plumePts[i + 1], 0.5);
      tuft.castShadow = !xrayMode;
      tailGroup.add(tuft);
      // Side feather/fur puffs for lush fan silhouette
      for (const s of [-1, 1]) {
        const puffGeo = new THREE.SphereGeometry(tuftR * 0.62, 8, 7);
        disposableGeos.push(puffGeo);
        const puff = new THREE.Mesh(puffGeo, isTipTuft ? bellyMat : accentMat);
        puff.position.set(
          s * tuftR * 0.68,
          tuft.position.y + tuftR * 0.14,
          tuft.position.z - 0.03 * tScale
        );
        tailGroup.add(puff);
      }
    }
    const endTipGeo = new THREE.ConeGeometry(0.16 * tScale, 0.34 * tScale, 9);
    disposableGeos.push(endTipGeo);
    const endTip = new THREE.Mesh(endTipGeo, bellyMat);
    endTip.rotation.x = -Math.PI * 0.36;
    const lastPt = plumePts[plumeSegs];
    endTip.position.set(0, lastPt.y + 0.08 * tScale, lastPt.z - 0.12 * tScale);
    tailGroup.add(endTip);
  } else {
    const tailTotalLen = (isWhip ? 1.32 : tailDef?.visualStyle === 'tail_spiked' ? 1.04 : 0.96) * tScale;
    const tailRootR = Math.min(bodyHeight * 0.56, (isWhip ? 0.17 : 0.22) * tScale);
    const tailEndR = (isWhip ? 0.042 : tailDef?.visualStyle === 'tail_spiked' ? 0.085 : 0.075) * tScale;
    const tailSegCount = 7;

    const tailPts: THREE.Vector3[] = [];
    const tailRadii: number[] = [];
    for (let i = 0; i <= tailSegCount; i++) {
      const u = i / tailSegCount;
      const z = -u * tailTotalLen;
      // Gentle organic S-sweep downward then slight poise lift at tip
      const y = Math.sin(u * Math.PI) * 0.055 * tScale - u * 0.11 * tScale;
      tailPts.push(new THREE.Vector3(0, y, z));
      // Smooth quadratic taper from pelvis root down to tip
      const r = THREE.MathUtils.lerp(tailRootR, tailEndR, Math.pow(u, 0.85));
      tailRadii.push(r);
    }

    for (let i = 0; i < tailSegCount; i++) {
      addTaperedConnector(tailGroup, tailPts[i], tailPts[i + 1], tailRadii[i], tailRadii[i + 1], skinMat, 10, 1.08);
      // Smooth joint sphere at each bend so the silhouette has zero facets or cracks
      const jGeo = new THREE.SphereGeometry(tailRadii[i + 1] * 1.02, 10, 8);
      disposableGeos.push(jGeo);
      const jMesh = new THREE.Mesh(jGeo, skinMat);
      jMesh.position.copy(tailPts[i + 1]);
      jMesh.castShadow = !xrayMode;
      tailGroup.add(jMesh);

      if (i < tailSegCount - 1) {
        const rMid = (tailRadii[i] + tailRadii[i + 1]) * 0.5;
        const ridgeGeo = new THREE.SphereGeometry(Math.max(0.028, rMid * 0.36), 8, 6);
        disposableGeos.push(ridgeGeo);
        const ridge = new THREE.Mesh(ridgeGeo, accentMat);
        ridge.scale.set(0.62, 1.15, 1.35);
        ridge.position.copy(tailPts[i]).lerp(tailPts[i + 1], 0.5);
        ridge.position.y += rMid * 0.88;
        tailGroup.add(ridge);
      }
    }

    const tailEndPt = tailPts[tailSegCount];
    if (tailDef?.visualStyle === 'tail_fish_fan') {
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.quadraticCurveTo(-0.46 * tScale, 0.48 * tScale, -0.92 * tScale, 0.58 * tScale);
      finShape.quadraticCurveTo(-0.62 * tScale, 0.06 * tScale, -0.86 * tScale, -0.46 * tScale);
      finShape.quadraticCurveTo(-0.42 * tScale, -0.34 * tScale, 0, -0.04 * tScale);
      finShape.closePath();

      const fanGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.045 * tScale,
        bevelEnabled: true,
        bevelThickness: 0.016 * tScale,
        bevelSize: 0.014 * tScale,
        bevelSegments: 2,
      });
      disposableGeos.push(fanGeo);
      const fan = new THREE.Mesh(fanGeo, finMat);
      fan.rotation.y = Math.PI / 2;
      // Overlap fan base directly into tailEndPt!
      fan.position.set(-0.022 * tScale, tailEndPt.y, tailEndPt.z + 0.06 * tScale);
      fan.castShadow = !xrayMode;
      tailGroup.add(fan);
    } else if (tailDef?.visualStyle === 'tail_spiked') {
      const clubGeo = new THREE.SphereGeometry(0.21 * tScale, 10, 8);
      disposableGeos.push(clubGeo);
      const club = new THREE.Mesh(clubGeo, shellMat);
      club.position.set(0, tailEndPt.y, tailEndPt.z - 0.04 * tScale);
      club.castShadow = !xrayMode;
      tailGroup.add(club);
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2;
        const spikeGeo = new THREE.ConeGeometry(0.06 * tScale, 0.26 * tScale, 6);
        disposableGeos.push(spikeGeo);
        const spike = new THREE.Mesh(spikeGeo, clawMat);
        spike.position.set(
          Math.cos(a) * 0.20 * tScale,
          tailEndPt.y + Math.sin(a) * 0.20 * tScale,
          tailEndPt.z - 0.04 * tScale
        );
        spike.rotation.z = a - Math.PI / 2;
        tailGroup.add(spike);
      }
    } else {
      const tipGeo = new THREE.ConeGeometry(tailEndR * 1.15, 0.42 * tScale, 8);
      disposableGeos.push(tipGeo);
      const tip = new THREE.Mesh(tipGeo, accentMat);
      tip.rotation.x = -Math.PI / 2;
      // Anchor base of pointed tip directly onto tailEndPt with slight overlap!
      tip.position.set(0, tailEndPt.y, tailEndPt.z - 0.17 * tScale);
      tip.castShadow = !xrayMode;
      tailGroup.add(tip);
    }
  }

  // 7. SPECIAL ARMOR / JETPACK / GILLS / HORNS / BRAIN CREST (Multi-slot: renders ALL 1–3 equipped Armor+ pieces!)
  const specialParts = parts.filter((p) => p.slot === 'special');
  const hasJetpackSpecial = specialParts.some(
    (p) => PARTS_BY_ID[p.partId]?.visualStyle === 'special_jetpack'
  );
  const jetpackFlames: THREE.Mesh[] = [];
  for (const specialPart of specialParts) {
    const specialDef = PARTS_BY_ID[specialPart.partId];
    if (!specialDef) continue;
    const spScale = specialPart.scale * bodyScale;
    if (specialDef.visualStyle === 'special_gills') {
      for (const side of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          const frill = new THREE.Mesh(new THREE.CapsuleGeometry(0.045 * spScale, 0.24 * spScale, 4, 7), accentMat);
          frill.position.set(side * 0.44 * bodyScale, (0.14 - f * 0.11) * bodyScale, 0.02 * bodyScale);
          frill.rotation.z = side * (1.2 + f * 0.18);
          frill.rotation.y = -side * 0.35;
          headGroup.add(frill);
        }
      }
    } else if (specialDef.visualStyle === 'special_shell') {
      const carapace = new THREE.Mesh(
        new THREE.SphereGeometry(0.55 * spScale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        shellMat
      );
      carapace.scale.set(1.08, 0.72, 1.52);
      carapace.position.set(0, bodyHeight * 0.35, -0.04 * bodyScale);
      carapace.castShadow = !xrayMode;
      bodyGroup.add(carapace);
    } else if (specialDef.visualStyle === 'special_horns') {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085 * spScale, 0.5 * spScale, 8), clawMat);
        horn.position.set(side * 0.26 * bodyScale, 0.36 * bodyScale, -0.04 * bodyScale);
        horn.rotation.set(-0.55, 0, -side * 0.55);
        horn.castShadow = !xrayMode;
        headGroup.add(horn);
      }
    } else if (specialDef.visualStyle === 'special_crest') {
      const crest = new THREE.Mesh(new THREE.SphereGeometry(0.34 * spScale, 14, 10), accentMat);
      crest.scale.set(0.75, 0.95, 1.48);
      crest.position.set(0, 0.36 * bodyScale, -0.08 * bodyScale);
      crest.castShadow = !xrayMode;
      headGroup.add(crest);
    } else if (specialDef.visualStyle === 'special_jetpack') {
      // Era 5 Armored Dual-Thruster Jetpack Backpack mounted neatly along the upper back!
      const jpGroup = new THREE.Group();
      const jpAnchor = spinePoint(0.66);
      const dorsalDist = bodyHeight * 0.95;
      jpGroup.position.set(
        0,
        jpAnchor.y + dorsalDist * cosP,
        jpAnchor.z - dorsalDist * sinP
      );
      // Align thrusters downward/backward regardless of upright or horizontal posture
      jpGroup.rotation.x = THREE.MathUtils.lerp(-0.42, 0.08, uprightFactor);

      const jpMetalMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.26,
        metalness: 0.78,
      });
      const jpDarkMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.45,
        metalness: 0.62,
      });
      const jpGlowMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 1.35,
        roughness: 0.15,
      });
      const flameOuterMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.85,
      });
      const flameInnerMat = new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.95,
      });
      disposableMats.push(jpMetalMat, jpDarkMat, jpGlowMat, flameOuterMat, flameInnerMat);

      // Central armored reactor chassis + glowing power core
      const chassisGeo = new THREE.BoxGeometry(0.46 * spScale, 0.5 * spScale, 0.24 * spScale);
      const coreGeo = new THREE.CylinderGeometry(0.11 * spScale, 0.11 * spScale, 0.08 * spScale, 12);
      const thrusterGeo = new THREE.CylinderGeometry(0.115 * spScale, 0.135 * spScale, 0.56 * spScale, 12);
      const nozzleGeo = new THREE.CylinderGeometry(0.085 * spScale, 0.13 * spScale, 0.16 * spScale, 12);
      const finGeo = new THREE.BoxGeometry(0.04 * spScale, 0.26 * spScale, 0.22 * spScale);
      const flameOuterGeo = new THREE.ConeGeometry(0.11 * spScale, 0.58 * spScale, 10);
      const flameInnerGeo = new THREE.ConeGeometry(0.06 * spScale, 0.36 * spScale, 8);
      disposableGeos.push(chassisGeo, coreGeo, thrusterGeo, nozzleGeo, finGeo, flameOuterGeo, flameInnerGeo);

      const chassis = new THREE.Mesh(chassisGeo, jpDarkMat);
      chassis.castShadow = !xrayMode;
      jpGroup.add(chassis);

      const core = new THREE.Mesh(coreGeo, jpGlowMat);
      core.rotation.x = Math.PI / 2;
      core.position.set(0, 0.04 * spScale, -0.11 * spScale);
      jpGroup.add(core);

      for (const side of [-1, 1]) {
        const tank = new THREE.Mesh(thrusterGeo, jpMetalMat);
        tank.position.set(side * 0.24 * spScale, 0.02 * spScale, -0.04 * spScale);
        tank.castShadow = !xrayMode;
        jpGroup.add(tank);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115 * spScale, 10, 8), jpGlowMat);
        cap.position.set(side * 0.24 * spScale, 0.3 * spScale, -0.04 * spScale);
        jpGroup.add(cap);

        const winglet = new THREE.Mesh(finGeo, jpMetalMat);
        winglet.position.set(side * 0.36 * spScale, 0.08 * spScale, -0.06 * spScale);
        winglet.rotation.z = -side * 0.28;
        jpGroup.add(winglet);

        const nozzle = new THREE.Mesh(nozzleGeo, jpDarkMat);
        nozzle.position.set(side * 0.24 * spScale, -0.3 * spScale, -0.04 * spScale);
        jpGroup.add(nozzle);

        const flameOuter = new THREE.Mesh(flameOuterGeo, flameOuterMat);
        flameOuter.rotation.x = Math.PI;
        flameOuter.position.set(side * 0.24 * spScale, -0.62 * spScale, -0.04 * spScale);
        flameOuter.visible = false;
        jpGroup.add(flameOuter);
        jetpackFlames.push(flameOuter);

        const flameInner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
        flameInner.rotation.x = Math.PI;
        flameInner.position.set(side * 0.24 * spScale, -0.52 * spScale, -0.04 * spScale);
        flameInner.visible = false;
        jpGroup.add(flameInner);
        jetpackFlames.push(flameInner);
      }

      bodyGroup.add(jpGroup);
    } else if (specialDef.visualStyle === 'special_knight_plate') {
      // Era 4: Forged Steel Plate Cuirass + Heavy Pauldrons + Brass Trim + Dorsal Ridge!
      const plateGroup = new THREE.Group();
      const plateAnchor = spinePoint(0.62);
      plateGroup.position.set(0, plateAnchor.y, plateAnchor.z);
      plateGroup.rotation.x = THREE.MathUtils.lerp(0.18, 0.0, uprightFactor);

      const steelMat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.24,
        metalness: 0.84,
      });
      const darkSteelMat = new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.36,
        metalness: 0.76,
      });
      const brassTrimMat = new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.82,
      });
      disposableMats.push(steelMat, darkSteelMat, brassTrimMat);

      // Sculpted chest & back cuirass wrapping torso
      const cuirassGeo = new THREE.CylinderGeometry(
        bodyWidth * 0.62 * specialPart.scale,
        bodyWidth * 0.56 * specialPart.scale,
        bodyHeight * 1.12 * specialPart.scale,
        14
      );
      const beltGeo = new THREE.TorusGeometry(bodyWidth * 0.59 * specialPart.scale, 0.055 * spScale, 8, 18);
      const pauldronGeo = new THREE.SphereGeometry(0.32 * spScale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
      const crestGeo = new THREE.BoxGeometry(0.14 * spScale, 0.52 * spScale, 0.22 * spScale);
      disposableGeos.push(cuirassGeo, beltGeo, pauldronGeo, crestGeo);

      const cuirass = new THREE.Mesh(cuirassGeo, steelMat);
      cuirass.scale.set(1.06, 1.0, 0.96);
      cuirass.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, uprightFactor);
      cuirass.castShadow = !xrayMode;
      plateGroup.add(cuirass);

      const trimBelt = new THREE.Mesh(beltGeo, brassTrimMat);
      trimBelt.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2, uprightFactor);
      trimBelt.position.set(0, -0.14 * spScale, 0);
      plateGroup.add(trimBelt);

      // Heavy layered shoulder pauldrons with brass edge
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(pauldronGeo, steelMat);
        pauldron.position.set(
          side * (bodyWidth * 0.68 + 0.08 * spScale),
          THREE.MathUtils.lerp(0.18, 0.28, uprightFactor) * spScale,
          THREE.MathUtils.lerp(0.16, 0.02, uprightFactor) * spScale
        );
        pauldron.rotation.z = -side * 0.42;
        pauldron.castShadow = !xrayMode;
        plateGroup.add(pauldron);

        const trimRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.28 * spScale, 0.032 * spScale, 6, 12),
          brassTrimMat
        );
        trimRing.rotation.x = Math.PI / 2;
        trimRing.position.copy(pauldron.position);
        trimRing.position.y -= 0.04 * spScale;
        plateGroup.add(trimRing);
      }

      // Gorget / armored spine ridge
      const dorsalRidge = new THREE.Mesh(crestGeo, darkSteelMat);
      dorsalRidge.position.set(0, bodyHeight * 0.42, -bodyWidth * 0.46);
      plateGroup.add(dorsalRidge);

      bodyGroup.add(plateGroup);
    } else if (specialDef.visualStyle === 'special_tactical_vest') {
      // Era 6: Modern Kevlar Ballistic Plate Carrier + MOLLE Pouches + Shoulder Straps (Present-Day Modern!)
      const vestGroup = new THREE.Group();
      const vestAnchor = spinePoint(0.6);
      vestGroup.position.set(0, vestAnchor.y, vestAnchor.z);
      vestGroup.rotation.x = THREE.MathUtils.lerp(0.22, 0.0, uprightFactor);

      const kevlarMat = new THREE.MeshStandardMaterial({
        color: '#272c33',
        roughness: 0.84,
        metalness: 0.14,
      });
      const plateMat = new THREE.MeshStandardMaterial({
        color: '#3f4739',
        roughness: 0.78,
        metalness: 0.18,
      });
      const buckleMat = new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.42,
        metalness: 0.65,
      });
      disposableMats.push(kevlarMat, plateMat, buckleMat);

      const frontPlateGeo = new THREE.BoxGeometry(bodyWidth * 0.96 * specialPart.scale, 0.66 * spScale, 0.16 * spScale);
      const pouchGeo = new THREE.BoxGeometry(0.16 * spScale, 0.22 * spScale, 0.11 * spScale);
      const strapGeo = new THREE.BoxGeometry(0.14 * spScale, 0.28 * spScale, bodyWidth * 0.86 * specialPart.scale);
      const collarGeo = new THREE.TorusGeometry(bodyWidth * 0.44 * specialPart.scale, 0.065 * spScale, 8, 14);
      disposableGeos.push(frontPlateGeo, pouchGeo, strapGeo, collarGeo);

      // Front & rear SAPI ballistic plates
      const frontPlate = new THREE.Mesh(frontPlateGeo, kevlarMat);
      frontPlate.position.set(0, 0.02 * spScale, bodyWidth * 0.52 * specialPart.scale);
      frontPlate.castShadow = !xrayMode;
      vestGroup.add(frontPlate);

      const backPlate = new THREE.Mesh(frontPlateGeo, kevlarMat);
      backPlate.position.set(0, 0.02 * spScale, -bodyWidth * 0.52 * specialPart.scale);
      backPlate.castShadow = !xrayMode;
      vestGroup.add(backPlate);

      // Side cummerbund straps connecting front & back
      for (const side of [-1, 1]) {
        const cummerbund = new THREE.Mesh(
          new THREE.BoxGeometry(0.12 * spScale, 0.34 * spScale, bodyWidth * 0.96 * specialPart.scale),
          plateMat
        );
        cummerbund.position.set(side * bodyWidth * 0.54 * specialPart.scale, -0.06 * spScale, 0);
        vestGroup.add(cummerbund);

        const strap = new THREE.Mesh(strapGeo, plateMat);
        strap.position.set(side * bodyWidth * 0.32 * specialPart.scale, 0.32 * spScale, 0);
        vestGroup.add(strap);

        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14 * spScale, 0.09 * spScale, 0.14 * spScale), buckleMat);
        buckle.position.set(side * bodyWidth * 0.32 * specialPart.scale, 0.24 * spScale, bodyWidth * 0.56 * specialPart.scale);
        vestGroup.add(buckle);
      }

      // 3 front tactical mag pouches across chest
      for (let pIdx = -1; pIdx <= 1; pIdx++) {
        const pouch = new THREE.Mesh(pouchGeo, plateMat);
        pouch.position.set(pIdx * 0.21 * spScale, -0.14 * spScale, bodyWidth * 0.62 * specialPart.scale);
        vestGroup.add(pouch);
      }

      // Protective Kevlar neck collar
      const collar = new THREE.Mesh(collarGeo, kevlarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.34 * spScale, 0);
      vestGroup.add(collar);

      bodyGroup.add(vestGroup);
    }
  }

  // 7B. EDITOR-ONLY 3D INTERNAL ORGANS VISUALIZATION (Zero meshes created in live gameplay!)
  const editorOrganMeshes: Array<{ id: InternalOrganId; group: THREE.Group; baseScale: number }> = [];
  const organToTorsoLocal = (placement: OrganPlacement): THREE.Vector3 => {
    const u = THREE.MathUtils.clamp((placement.z + 1) * 0.5, 0.08, 0.92);
    const sp = spinePoint(u);
    const taper = torsoTaperAt(u);
    const x = THREE.MathUtils.clamp(placement.x, -1, 1) * bodyWidth * 0.54 * taper;
    const dorsal = THREE.MathUtils.clamp(placement.y, -1, 1) * bodyHeight * 0.46 * taper;
    return new THREE.Vector3(
      x,
      sp.y + dorsal * cosP,
      sp.z - dorsal * sinP
    );
  };

  const worldPointToOrganPlacement = (worldPoint: THREE.Vector3): OrganPlacement => {
    const local = bodyGroup.worldToLocal(worldPoint.clone());
    // Sample closest u along spinePoint(0..1)
    let bestU = 0.5;
    let bestDistSq = Infinity;
    for (let s = 0; s <= 24; s++) {
      const u = s / 24;
      const pt = spinePoint(u);
      const dy = local.y - pt.y;
      const dz = local.z - pt.z;
      const dSq = dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestU = u;
      }
    }
    const sp = spinePoint(bestU);
    const taper = Math.max(0.45, torsoTaperAt(bestU));
    const normZ = THREE.MathUtils.clamp(bestU * 2 - 1, -0.88, 0.88);
    const normX = THREE.MathUtils.clamp(local.x / Math.max(0.12, bodyWidth * 0.54 * taper), -0.85, 0.85);
    const dorsalProj = (local.y - sp.y) * cosP - (local.z - sp.z) * sinP;
    const normY = THREE.MathUtils.clamp(dorsalProj / Math.max(0.12, bodyHeight * 0.46 * taper), -0.82, 0.82);
    return {
      x: Math.round(normX * 100) / 100,
      y: Math.round(normY * 100) / 100,
      z: Math.round(normZ * 100) / 100,
    };
  };

  if (xrayMode && opts?.editorOrgansVisual) {
    const equippedOrgans = opts.editorOrgansVisual.organs;
    const placementsMap = opts.editorOrgansVisual.placements ?? {};
    const selectedId = opts.editorOrgansVisual.selectedOrganId ?? null;

    const ORGAN_VISUAL_SPECS: Record<
      InternalOrganId,
      { color: string; emissive: string; shape: 'heart' | 'lungs' | 'stomach' | 'brain' | 'crystal' | 'leaf' | 'drop' | 'ribs' | 'ring' }
    > = {
      organ_bio_heart: { color: '#ef4444', emissive: '#b91c1c', shape: 'heart' },
      organ_air_sac: { color: '#38bdf8', emissive: '#0284c7', shape: 'lungs' },
      organ_iron_stomach: { color: '#f59e0b', emissive: '#b45309', shape: 'stomach' },
      organ_regen_gland: { color: '#10b981', emissive: '#047857', shape: 'crystal' },
      organ_chloroplast: { color: '#84cc16', emissive: '#4d7c0f', shape: 'leaf' },
      organ_venom_sac: { color: '#a855f7', emissive: '#6b21a8', shape: 'drop' },
      organ_adrenal_gland: { color: '#facc15', emissive: '#ca8a04', shape: 'crystal' },
      organ_water_reservoir: { color: '#06b6d4', emissive: '#0e7490', shape: 'drop' },
      organ_neural_cortex: { color: '#f472b6', emissive: '#be185d', shape: 'brain' },
      organ_hollow_bones: { color: '#f8fafc', emissive: '#94a3b8', shape: 'ribs' },
      organ_blubber_layer: { color: '#fdba74', emissive: '#c2410c', shape: 'stomach' },
      organ_pheromone_gland: { color: '#ec4899', emissive: '#9d174d', shape: 'ring' },
    };

    const organSize = 0.185 * bodyScale;

    for (const bodyTarget of organBodyTargets) {
      bodyTarget.renderOrder = 5;
    }

    for (const orgId of equippedOrgans) {
      const spec = ORGAN_VISUAL_SPECS[orgId];
      if (!spec) continue;
      const isSelected = selectedId === orgId;
      const placement = placementsMap[orgId] ?? DEFAULT_ORGAN_PLACEMENTS[orgId] ?? { x: 0, y: 0, z: 0 };

      const oGroup = new THREE.Group();
      oGroup.position.copy(organToTorsoLocal(placement));

      const mat = new THREE.MeshPhysicalMaterial({
        color: spec.color,
        emissive: spec.emissive,
        emissiveIntensity: isSelected ? 1.15 : 0.72,
        roughness: 0.18,
        clearcoat: 0.85,
        depthTest: false,
        depthWrite: false,
      });
      disposableMats.push(mat);

      if (spec.shape === 'heart') {
        const lobeL = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.78, 12, 10), mat);
        lobeL.position.set(-organSize * 0.36, organSize * 0.18, 0);
        const lobeR = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.78, 12, 10), mat);
        lobeR.position.set(organSize * 0.36, organSize * 0.18, 0);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(organSize * 0.85, organSize * 1.25, 10), mat);
        tip.rotation.x = Math.PI;
        tip.position.set(0, -organSize * 0.42, 0);
        const aorta = new THREE.Mesh(new THREE.CylinderGeometry(organSize * 0.22, organSize * 0.25, organSize * 0.85, 8), mat);
        aorta.position.set(0, organSize * 0.68, 0);
        oGroup.add(lobeL, lobeR, tip, aorta);
      } else if (spec.shape === 'lungs') {
        for (const s of [-1, 1]) {
          const lung = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.76, 12, 10), mat);
          lung.scale.set(0.85, 1.35, 0.95);
          lung.position.set(s * organSize * 0.62, 0, 0);
          oGroup.add(lung);
        }
        const trachea = new THREE.Mesh(new THREE.CylinderGeometry(organSize * 0.18, organSize * 0.2, organSize * 0.8, 8), mat);
        trachea.position.set(0, organSize * 0.62, 0);
        oGroup.add(trachea);
      } else if (spec.shape === 'brain') {
        for (const s of [-1, 1]) {
          const hemi = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.78, 12, 10), mat);
          hemi.scale.set(0.88, 0.92, 1.28);
          hemi.position.set(s * organSize * 0.42, 0, 0);
          oGroup.add(hemi);
        }
      } else if (spec.shape === 'stomach') {
        const sac = new THREE.Mesh(new THREE.CapsuleGeometry(organSize * 0.65, organSize * 0.85, 6, 10), mat);
        sac.rotation.z = 0.72;
        oGroup.add(sac);
      } else if (spec.shape === 'crystal') {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(organSize * 1.0, 0), mat);
        const gem2 = new THREE.Mesh(new THREE.OctahedronGeometry(organSize * 0.58, 0), mat);
        gem2.position.set(organSize * 0.62, -organSize * 0.24, 0.04);
        oGroup.add(gem, gem2);
      } else if (spec.shape === 'leaf') {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.92, 12, 10), mat);
        pod.scale.set(1.25, 0.55, 1.35);
        oGroup.add(pod);
      } else if (spec.shape === 'drop') {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.82, 12, 10), mat);
        const neck = new THREE.Mesh(new THREE.ConeGeometry(organSize * 0.68, organSize * 1.05, 10), mat);
        neck.position.set(0, organSize * 0.62, 0);
        oGroup.add(orb, neck);
      } else if (spec.shape === 'ribs') {
        for (let r = -1; r <= 1; r++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(organSize * 0.85, organSize * 0.14, 6, 12, Math.PI * 1.3), mat);
          rib.position.set(0, 0, r * organSize * 0.55);
          rib.rotation.z = -Math.PI * 0.15;
          oGroup.add(rib);
        }
      } else {
        const core = new THREE.Mesh(new THREE.SphereGeometry(organSize * 0.75, 12, 10), mat);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(organSize * 1.05, organSize * 0.14, 8, 16), mat);
        ring.rotation.x = Math.PI / 2;
        oGroup.add(core, ring);
      }

      if (isSelected) {
        const haloMat = new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthTest: false,
          depthWrite: false,
        });
        disposableMats.push(haloMat);
        const haloGeo = new THREE.TorusGeometry(organSize * 1.48, organSize * 0.11, 8, 24);
        disposableGeos.push(haloGeo);
        const halo = new THREE.Mesh(haloGeo, haloMat);
        oGroup.add(halo);
      }

      oGroup.traverse((child) => {
        child.renderOrder = isSelected ? 22 : 20;
      });
      bodyGroup.add(oGroup);
      editorOrganMeshes.push({ id: orgId, group: oGroup, baseScale: isSelected ? 1.16 : 1.0 });
    }
  }

  // 8. SQUAD / FACTION ERA GEAR VISUALS (Headbands, Shields, Quivers, Shoulder Armor, Visors)
  const eraGear = opts?.eraGearIndex ?? 0;
  if (eraGear >= 1 || opts?.squadRole || opts?.factionBannerColor) {
    const bandColor = opts?.factionBannerColor ?? palette.secondary;
    const gearBandMat = new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.45 });
    const shieldMat = new THREE.MeshStandardMaterial({
      color: eraGear >= 3 ? '#cbd5e1' : '#855834',
      roughness: eraGear >= 3 ? 0.32 : 0.8,
      metalness: eraGear >= 3 ? 0.7 : 0.1,
    });
    disposableMats.push(gearBandMat, shieldMat);

    // Note: intentionally no floating torus headband ring on the head so creature silhouettes remain organic.

    // Shield on left arm for Infantry & Guardian
    if (opts?.squadRole === 'infantry' || opts?.squadRole === 'guardian') {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * bodyScale, 0.36 * bodyScale, 0.08, 12), shieldMat);
      shield.rotation.z = Math.PI / 2;
      shield.position.set(-0.26 * aScale, -0.18 * aScale, 0.32 * aScale);
      leftArm.add(shield);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.11 * bodyScale, 8, 8), gearBandMat);
      boss.position.set(-0.31 * aScale, -0.18 * aScale, 0.32 * aScale);
      leftArm.add(boss);
    }

    // Bow / Ranged sling on Archer & Flier (properly oriented upright, shooting +Z)
    if (opts?.squadRole === 'archer' || opts?.squadRole === 'flier') {
      const aCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.44 * bodyScale, -0.18 * bodyScale),
        new THREE.Vector3(0, 0, 0.08 * bodyScale),
        new THREE.Vector3(0, 0.44 * bodyScale, -0.18 * bodyScale),
      ]);
      const aBowGrp = new THREE.Group();
      const aStave = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 12, 0.032 * bodyScale, 6, false), shieldMat);
      const aStr = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009 * bodyScale, 0.009 * bodyScale, 0.88 * bodyScale, 5),
        gearBandMat
      );
      aStr.position.set(0, 0, -0.18 * bodyScale);
      aBowGrp.add(aStave, aStr);
      aBowGrp.position.set(-0.18 * aScale, -0.24 * aScale, 0.34 * aScale);
      leftArm.add(aBowGrp);
    }

    // Roomy 10-slot backpack basket on Gatherer
    if (opts?.squadRole === 'gatherer') {
      const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * bodyScale, 0.24 * bodyScale, 0.52 * bodyScale, 8), shieldMat);
      pack.position.set(0, bodyHeight * 0.96, -0.22 * bodyScale);
      bodyGroup.add(pack);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28 * bodyScale, 0.04 * bodyScale, 6, 10), gearBandMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, bodyHeight * 0.96 + 0.24 * bodyScale, -0.22 * bodyScale);
      bodyGroup.add(rim);
    }

    // Era 5 Capital Sci-Fi Visor vs Era 6 Modern Dark Tinted Sunglasses
    if (eraGear === 5) {
      const visorMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.9,
        roughness: 0.15,
      });
      disposableMats.push(visorMat);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.68 * bodyScale, 0.14 * bodyScale, 0.18 * bodyScale), visorMat);
      visor.position.set(0, 0.2 * bodyScale, 0.44 * bodyScale);
      headGroup.add(visor);
    } else if (eraGear >= 6) {
      const shadeLensMat = new THREE.MeshStandardMaterial({
        color: '#090d16',
        roughness: 0.08,
        metalness: 0.88,
      });
      const shadeFrameMat = new THREE.MeshStandardMaterial({
        color: '#27272a',
        roughness: 0.3,
        metalness: 0.78,
      });
      disposableMats.push(shadeLensMat, shadeFrameMat);
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(
          new THREE.BoxGeometry(0.24 * bodyScale, 0.14 * bodyScale, 0.08 * bodyScale),
          shadeLensMat
        );
        lens.position.set(s * 0.18 * bodyScale, 0.18 * bodyScale, 0.44 * bodyScale);
        headGroup.add(lens);
      }
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.68 * bodyScale, 0.04 * bodyScale, 0.09 * bodyScale),
        shadeFrameMat
      );
      bridge.position.set(0, 0.23 * bodyScale, 0.43 * bodyScale);
      headGroup.add(bridge);
    }
  }

  // Grounded contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.95 * bodyScale, 18);
  shadowGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  disposableMats.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  contactShadow.visible = opts?.includeContactShadow !== false;
  root.add(contactShadow);

  const headRestZ = headGroup.position.z;

  const update = (s: CreatureAnimState) => {
    const t = s.time;
    const speedRatio = Math.min(1, s.moveSpeed / 6.0);

    if (s.equippedMeleeWeapon !== undefined) {
      for (const [id, mesh] of Object.entries(weaponMeshes)) {
        mesh.visible = id === s.equippedMeleeWeapon;
      }
    }
    if (s.equippedRangedWeapon !== undefined) {
      for (const [id, mesh] of Object.entries(rangedWeaponMeshes)) {
        mesh.visible = id === s.equippedRangedWeapon;
      }
    }

    if (s.hitFlash > 0.01) {
      skinMat.emissive.setRGB(s.hitFlash * 0.85, s.hitFlash * 0.45, s.hitFlash * 0.35);
      skinMat.emissiveIntensity = 1.0;
    } else if (isBiolum) {
      skinMat.emissive.setRGB(1, 1, 1);
      skinMat.emissiveIntensity = 1.15 + Math.sin(t * 2.8) * 0.22;
    } else {
      skinMat.emissive.setRGB(0, 0, 0);
    }

    const sy = s.squashY || 1;
    const breathWave = Math.sin(t * 2.55);
    const breathScaleY = 1 + breathWave * (0.016 + (1 - speedRatio) * 0.012);
    const breathScaleXZ = 1 - breathWave * 0.008;
    const sxz = (1 / Math.sqrt(Math.max(0.5, sy))) * breathScaleXZ;
    bodyGroup.scale.set(sxz, sy * breathScaleY, sxz);

    const turnBank = THREE.MathUtils.clamp(s.turnBank ?? 0, -1, 1);
    const airborneFlight = Boolean(s.isFlying || s.isGliding || s.isHovering);

    // Reset additive arm/head/weapon flourish axes cleanly each frame
    leftArm.rotation.z = 0;
    rightArm.rotation.z = 0;
    headGroup.rotation.x = 0;
    headGroup.rotation.y = 0;
    headGroup.rotation.z = 0;

    if (s.isSwimming) {
      bodyGroup.position.y = hipHeight + Math.sin(t * 4.2) * 0.07;
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, isUpright ? 0.65 : 0.22, 0.15);
      bodyGroup.rotation.z = Math.sin(t * 5.2) * 0.08 * (0.4 + speedRatio) - turnBank * 0.18;

      tailGroup.rotation.y = Math.sin(t * (5.5 + speedRatio * 5.5)) * (0.35 + speedRatio * 0.28) + turnBank * 0.32;
      leftLeg.rotation.x = 0.85 + Math.sin(t * 6.5) * 0.38;
      rightLeg.rotation.x = 0.85 + Math.cos(t * 6.5) * 0.38;
      leftArm.rotation.x = 0.45 + Math.cos(t * 6.5) * 0.42;
      rightArm.rotation.x = 0.45 + Math.sin(t * 6.5) * 0.42;
      contactShadow.visible = false;
    } else if (airborneFlight && !s.isGrounded) {
      bodyGroup.position.y = hipHeight + Math.sin(t * 6.0) * 0.06;
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, s.isHovering ? -0.12 : 0.26, 0.18);
      bodyGroup.rotation.z = Math.sin(t * 3.5) * 0.06 - turnBank * 0.32;
      leftLeg.rotation.x = 0.65 + Math.sin(t * 4.5) * 0.08;
      rightLeg.rotation.x = 0.65 + Math.cos(t * 4.5) * 0.08;
      leftArm.rotation.x = -0.25;
      rightArm.rotation.x = -0.25;
      tailGroup.rotation.y = Math.sin(t * 4.5) * 0.15 + turnBank * 0.28;
      contactShadow.visible = false;
    } else {
      const phase = s.walkPhase;
      const sprintBoost = Math.max(0, speedRatio - 0.65) * 0.35;
      const bob = Math.abs(Math.sin(phase)) * (0.1 + sprintBoost * 0.06) * speedRatio + Math.sin(t * 2.4) * 0.022;
      bodyGroup.position.y = hipHeight + bob;
      const targetPitch = (isUpright ? 0.08 + sprintBoost * 0.26 : -0.05 + sprintBoost * 0.14) * speedRatio;
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, targetPitch, 0.18);
      bodyGroup.rotation.z = Math.cos(phase) * 0.06 * speedRatio - turnBank * 0.14;

      leftLeg.rotation.x = Math.sin(phase) * (0.58 + sprintBoost * 0.28) * speedRatio;
      rightLeg.rotation.x = -Math.sin(phase) * (0.58 + sprintBoost * 0.28) * speedRatio;
      leftArm.rotation.x = -Math.sin(phase) * (0.4 + sprintBoost * 0.24) * speedRatio;
      rightArm.rotation.x = Math.sin(phase) * (0.4 + sprintBoost * 0.24) * speedRatio;
      tailGroup.rotation.y = Math.sin(t * 2.6 + phase * 0.5) * (0.14 + speedRatio * 0.24) + turnBank * 0.28;
      // Subtle alive curiosity glance when idling peacefully
      if (speedRatio < 0.08 && s.attackProgress <= 0 && !s.isAimingRanged && !s.isGuarding) {
        headGroup.rotation.y = Math.sin(t * 0.85) * 0.16 + Math.sin(t * 1.9) * 0.05;
        headGroup.rotation.x = Math.sin(t * 1.3 + 0.7) * 0.05;
        headGroup.rotation.z = Math.sin(t * 0.65) * 0.04;
      } else if (speedRatio >= 0.08) {
        headGroup.rotation.y = -turnBank * 0.18;
      }
      contactShadow.visible = opts?.includeContactShadow !== false && s.isGrounded;
    }

    // 3-Hit Melee Combo distinct body, arm & weapon flourish choreography
    bodyGroup.rotation.y = 0;
    leftArm.rotation.y = 0;
    rightArm.rotation.y = 0;
    const activeMeleeMesh = s.equippedMeleeWeapon ? weaponMeshes[s.equippedMeleeWeapon] : undefined;
    if (activeMeleeMesh) {
      activeMeleeMesh.rotation.set(0, 0, 0);
    }

    if (s.attackProgress > 0) {
      const p = s.attackProgress;
      const step = s.comboStep ?? 1;
      const swing = p < 0.24 ? -p * 2.75 : p < 0.58 ? (p - 0.24) * 5.6 - 0.66 : (1 - p) * 2.25;
      const snap = p > 0.22 && p < 0.66 ? Math.sin(((p - 0.22) / 0.44) * Math.PI) : 0;

      if (step === 1) {
        // Quick diagonal right-to-left slash
        headGroup.position.z = headRestZ + Math.max(0, swing) * 0.25;
        headGroup.rotation.y = -swing * 0.16;
        rightArm.rotation.x -= swing * 1.38;
        rightArm.rotation.y = -swing * 0.72;
        rightArm.rotation.z = -snap * 0.42;
        bodyGroup.rotation.y = -swing * 0.26;
        if (activeMeleeMesh) activeMeleeMesh.rotation.x = snap * 0.55;
      } else if (step === 2) {
        // Backhand cross-cleave with torso counter-twist
        headGroup.position.z = headRestZ + Math.max(0, swing) * 0.3;
        headGroup.rotation.y = swing * 0.18;
        leftArm.rotation.x -= swing * 1.28;
        leftArm.rotation.z = snap * 0.32;
        rightArm.rotation.x -= swing * 0.98;
        rightArm.rotation.y = swing * 0.92;
        rightArm.rotation.z = snap * 0.52;
        bodyGroup.rotation.y = swing * 0.32;
        if (activeMeleeMesh) activeMeleeMesh.rotation.z = -snap * 0.48;
      } else {
        // Heavy overhead finisher with windup rise and slam follow-through
        const slamDip = p > 0.45 ? Math.sin(((p - 0.45) / 0.55) * Math.PI) * 0.12 : 0;
        bodyGroup.position.y -= slamDip;
        headGroup.position.z = headRestZ + Math.max(0, swing) * 0.38;
        headGroup.rotation.x = swing * 0.18;
        rightArm.rotation.x -= swing * 1.78;
        leftArm.rotation.x -= swing * 1.52;
        rightArm.rotation.z = -snap * 0.24;
        leftArm.rotation.z = snap * 0.24;
        bodyGroup.rotation.x += swing * 0.32;
        if (activeMeleeMesh) activeMeleeMesh.rotation.x = snap * 0.72;
      }
    } else {
      headGroup.position.z = headRestZ;
      // Subtle ready weapon idle sway when carrying a melee weapon
      if (activeMeleeMesh && !s.isGuarding && !s.isAimingRanged) {
        activeMeleeMesh.rotation.x = Math.sin(t * 2.2) * 0.045;
      }
    }

    // Active Guard [X] braced defensive stance
    if (s.isGuarding && s.attackProgress <= 0) {
      bodyGroup.position.y -= 0.07;
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0.14, 0.35);
      leftArm.rotation.x = -0.95;
      leftArm.rotation.y = 0.55;
      leftArm.rotation.z = -0.35;
      rightArm.rotation.x = -0.92;
      rightArm.rotation.y = -0.58;
      rightArm.rotation.z = 0.38;
      headGroup.rotation.x = -0.1;
      if (activeMeleeMesh) activeMeleeMesh.rotation.z = 0.55;
    }

    // Visible Ranged Aiming / Drawing Bow / Firing Recoil pose (bow stays vertical & aimed forward!)
    const activeRangedMesh = s.equippedRangedWeapon ? rangedWeaponMeshes[s.equippedRangedWeapon] : undefined;
    if (activeRangedMesh) activeRangedMesh.rotation.set(0, 0, 0);
    if (s.isAimingRanged || (s.rangedRecoil && s.rangedRecoil > 0.01)) {
      const recoil = s.rangedRecoil ?? 0;
      const aimSway = Math.sin(t * 3.1) * 0.025;
      leftArm.rotation.x = -0.26 - recoil * 0.24 + aimSway;
      leftArm.rotation.y = 0.14;
      rightArm.rotation.x = -0.52 + recoil * 0.44 - aimSway;
      rightArm.rotation.y = -0.42;
      bodyGroup.rotation.y += 0.22;
      bodyGroup.rotation.x -= recoil * 0.12;
      if (activeRangedMesh) activeRangedMesh.rotation.x = -recoil * 0.34;
    }

    // Wing animations: folded on ground, active flap/soar/buzz in air
    if (wingsGroup) {
      let flapAngle = -0.68 + Math.sin(t * 2.2) * 0.05;
      if (s.isHovering) {
        flapAngle = 0.1 + Math.sin(t * 36) * 0.42;
      } else if (s.isFlying) {
        const freq = wingType === 'dragonfly' ? 32 : wingType === 'dragon' ? 9.5 : 12.5;
        flapAngle = 0.18 + Math.sin(t * freq) * 0.52;
      } else if (s.isGliding) {
        flapAngle = 0.24 + Math.sin(t * 4.5) * 0.08;
      }
      for (const ch of wingsGroup.children) {
        const dir = ch.name === 'leftWing' ? 1 : -1;
        ch.rotation.z = dir * flapAngle;
        ch.rotation.y = !airborneFlight ? dir * -0.45 : 0;
      }
    }

    // Jetpack plasma exhaust flames ignite dynamically during flight/hover/glide!
    if (jetpackFlames.length > 0) {
      const activeThrust = airborneFlight && !s.isGrounded;
      const pulse = 0.85 + Math.sin(t * 42) * 0.22;
      for (let fi = 0; fi < jetpackFlames.length; fi++) {
        const flame = jetpackFlames[fi];
        flame.visible = activeThrust;
        if (activeThrust) {
          const thrustBoost = s.isFlying ? 1.22 : s.isHovering ? 1.0 : 0.72;
          flame.scale.set(0.95 + (pulse - 0.85) * 0.4, thrustBoost * pulse, 0.95 + (pulse - 0.85) * 0.4);
        }
      }
    }

    // Editor-only internal organ heartbeat & breathing animation
    if (editorOrganMeshes.length > 0) {
      for (let oi = 0; oi < editorOrganMeshes.length; oi++) {
        const entry = editorOrganMeshes[oi];
        const pulse =
          entry.id === 'organ_bio_heart'
            ? 1 + Math.pow(Math.max(0, Math.sin(t * 5.2)), 4) * 0.22
            : entry.id === 'organ_air_sac'
              ? 1 + Math.sin(t * 2.6) * 0.12
              : 1 + Math.sin(t * 2.2 + oi * 1.1) * 0.06;
        entry.group.scale.setScalar(entry.baseScale * pulse);
      }
    }

    // Eye blink
    const blinkCycle = t % 4.6;
    const blinkAmt = blinkCycle > 4.44 ? Math.sin(((blinkCycle - 4.44) / 0.16) * Math.PI) : 0;
    for (const lid of eyelids) {
      lid.rotation.x = -0.95 + blinkAmt * 1.15;
    }
  };

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const tx of disposableTex) tx.dispose();
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tailGroup,
    wingsGroup,
    wingType: hasJetpackSpecial ? 'jetpack' : wingType,
    eyelids,
    weaponMeshes,
    rangedWeaponMeshes,
    contactShadow,
    skinMat,
    accentMat,
    ...(xrayMode ? { organBodyTargets, worldPointToOrganPlacement } : {}),
    update,
    dispose,
  };
}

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

export interface WildVisualStyle {
  primary?: string;
  secondary?: string;
  limbs?: string;
  eye?: string;
  pattern?: SkinPattern;
}

export function buildWildCreatureMesh(
  archetype: WildArchetype,
  style?: WildVisualStyle
): {
  root: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  limbs: THREE.Object3D[];
} {
  const root = new THREE.Group();
  const limbs: THREE.Object3D[] = [];

  const colorMap: Record<
    WildArchetype,
    { primary: string; secondary: string; limbs: string; eye: string; pattern: SkinPattern }
  > = {
    grazer: { primary: '#7ec850', secondary: '#f4d35e', limbs: '#5a9436', eye: '#3b2818', pattern: 'spots' },
    scuttler: { primary: '#d9647a', secondary: '#6c4f99', limbs: '#a63f56', eye: '#1a1a2e', pattern: 'scales' },
    predator: { primary: '#9e2a3b', secondary: '#2f294a', limbs: '#6b1c29', eye: '#ffb703', pattern: 'stripes' },
    titan_grazer: { primary: '#569876', secondary: '#e3b566', limbs: '#3c6e55', eye: '#2b1e16', pattern: 'camo' },
    colossus_predator: { primary: '#5c1f30', secondary: '#c95b3c', limbs: '#3b1521', eye: '#fbbf24', pattern: 'tribal' },
    forest_flyer: { primary: '#38a3a5', secondary: '#facc15', limbs: '#226f73', eye: '#1e1b4b', pattern: 'biolum' },
    sky_hunter: { primary: '#2563eb', secondary: '#f59e0b', limbs: '#1e3a8a', eye: '#fde047', pattern: 'stripes' },
    spitter: { primary: '#65a30d', secondary: '#bef264', limbs: '#3f6212', eye: '#facc15', pattern: 'spots' },
    venom_stalker: { primary: '#4c1d95', secondary: '#22c55e', limbs: '#2e1065', eye: '#86efac', pattern: 'biolum' },
    reef_shark: { primary: '#3b6e8c', secondary: '#cbd5e1', limbs: '#1e3a5f', eye: '#fde047', pattern: 'stripes' },
    abyssal_eel: { primary: '#0f766e', secondary: '#22d3ee', limbs: '#115e59', eye: '#67e8f9', pattern: 'biolum' },
    sea_ray: { primary: '#4338ca', secondary: '#38bdf8', limbs: '#312e81', eye: '#e0f2fe', pattern: 'spots' },
  };

  const baseC = colorMap[archetype];
  const primary = style?.primary ?? baseC.primary;
  const secondary = style?.secondary ?? baseC.secondary;
  const limbHex = style?.limbs ?? baseC.limbs;
  const eyeHex = style?.eye ?? baseC.eye;
  const pattern = style?.pattern ?? baseC.pattern;

  const skinTex = createCreatureSkinTexture(primary, secondary, '#f5e6cc', pattern, 2);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.05,
    ...(skinTex.emissiveMap
      ? {
          emissiveMap: skinTex.emissiveMap,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 1.05,
        }
      : {}),
    roughness: archetype === 'scuttler' ? 0.24 : 0.42,
    metalness: archetype === 'scuttler' ? 0.14 : 0.03,
    clearcoat: 0.45,
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondary),
    roughness: 0.35,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(limbHex),
    roughness: 0.48,
  });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1 });
  const isApex = archetype === 'predator' || archetype === 'colossus_predator';
  const eyePupil = new THREE.MeshStandardMaterial({
    color: eyeHex,
    emissive: isApex ? new THREE.Color('#ff8c00') : new THREE.Color('#000000'),
    emissiveIntensity: isApex ? 0.75 : 0,
    roughness: 0.1,
  });

  if (archetype === 'grazer') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), bodyMat);
    torso.scale.set(0.9, 0.85, 1.35);
    torso.position.y = 0.72;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bodyMat);
    head.position.set(0, 1.05, 0.68);
    head.castShadow = true;
    root.add(head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 7), secMat);
      ear.position.set(s * 0.22, 1.36, 0.58);
      ear.rotation.z = -s * 0.32;
      root.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeWhite);
      eye.position.set(s * 0.22, 1.12, 0.94);
      root.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyePupil);
      p.position.set(s * 0.24, 1.12, 1.01);
      root.add(p);

      const legF = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 4, 7), limbMat);
      legF.position.set(s * 0.34, 0.32, 0.35);
      root.add(legF);
      limbs.push(legF);

      const legB = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.38, 4, 7), limbMat);
      legB.position.set(s * 0.36, 0.32, -0.35);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'titan_grazer') {
    // Massive slow gentle giant with wide back dome, neck crest & 4 pillar legs
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 12), bodyMat);
    torso.scale.set(1.15, 0.95, 1.42);
    torso.position.y = 1.08;
    torso.castShadow = true;
    root.add(torso);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.72, 6, 8), bodyMat);
    neck.rotation.x = 0.52;
    neck.position.set(0, 1.56, 0.92);
    root.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
    head.scale.set(0.95, 0.85, 1.25);
    head.position.set(0, 1.92, 1.32);
    root.add(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 6), secMat);
    crest.rotation.x = -0.7;
    crest.position.set(0, 2.18, 1.05);
    root.add(crest);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.3, 8), bodyMat);
    tail.rotation.x = -Math.PI / 2 - 0.1;
    tail.position.set(0, 0.96, -1.55);
    root.add(tail);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeWhite);
      eye.position.set(s * 0.28, 2.0, 1.54);
      root.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyePupil);
      p.position.set(s * 0.3, 2.0, 1.61);
      root.add(p);

      const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.92, 8), limbMat);
      legF.position.set(s * 0.62, 0.46, 0.55);
      legF.castShadow = true;
      root.add(legF);
      limbs.push(legF);

      const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.92, 8), limbMat);
      legB.position.set(s * 0.62, 0.46, -0.58);
      legB.castShadow = true;
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'forest_flyer') {
    // Sleek forest glider/jumper with wide colorful wings and crest
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), bodyMat);
    torso.scale.set(0.85, 0.8, 1.4);
    torso.position.y = 0.78;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), bodyMat);
    head.position.set(0, 1.02, 0.64);
    root.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), secMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.98, 0.98);
    root.add(beak);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.55), secMat);
      wing.position.set(s * 0.78, 0.92, 0.05);
      wing.rotation.z = s * 0.25;
      root.add(wing);
      limbs.push(wing);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeWhite);
      eye.position.set(s * 0.2, 1.08, 0.82);
      root.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyePupil);
      p.position.set(s * 0.22, 1.08, 0.89);
      root.add(p);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.4, 4, 7), limbMat);
      leg.position.set(s * 0.26, 0.34, -0.08);
      root.add(leg);
      limbs.push(leg);
    }
  } else if (archetype === 'scuttler') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), bodyMat);
    shell.scale.set(1.25, 0.55, 1.05);
    shell.position.y = 0.45;
    shell.castShadow = true;
    root.add(shell);

    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 7, 14), secMat);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = 0.56;
    root.add(ridge);

    for (const s of [-1, 1]) {
      const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 7), secMat);
      pincer.rotation.x = Math.PI / 2;
      pincer.rotation.z = -s * 0.3;
      pincer.position.set(s * 0.45, 0.42, 0.62);
      pincer.castShadow = true;
      root.add(pincer);
      limbs.push(pincer);

      const stalk = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeWhite);
      stalk.position.set(s * 0.22, 0.78, 0.36);
      root.add(stalk);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyePupil);
      p.position.set(s * 0.22, 0.78, 0.44);
      root.add(p);

      for (let k = -1; k <= 1; k++) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 4, 6), limbMat);
        leg.position.set(s * 0.68, 0.22, k * 0.26);
        leg.rotation.z = -s * 0.65;
        root.add(leg);
        limbs.push(leg);
      }
    }
  } else if (archetype === 'reef_shark') {
    // Sleek predatory reef shark
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), bodyMat);
    torso.scale.set(0.88, 0.78, 2.05);
    torso.position.y = 0.35;
    torso.castShadow = true;
    root.add(torso);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 10), bodyMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.0, 1.0, 0.7);
    snout.position.set(0, 0.34, 1.28);
    root.add(snout);

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 5), limbMat);
    dorsal.scale.set(0.32, 1.0, 1.15);
    dorsal.rotation.x = -0.35;
    dorsal.position.set(0, 0.96, 0.12);
    root.add(dorsal);

    const tailFluke = new THREE.Group();
    tailFluke.position.set(0, 0.36, -1.12);
    const upperFluke = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 5), limbMat);
    upperFluke.scale.set(0.28, 1, 0.9);
    upperFluke.rotation.x = -0.7;
    upperFluke.position.set(0, 0.28, -0.35);
    const lowerFluke = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 5), limbMat);
    lowerFluke.scale.set(0.28, 1, 0.8);
    lowerFluke.rotation.x = Math.PI + 0.6;
    lowerFluke.position.set(0, -0.18, -0.26);
    tailFluke.add(upperFluke, lowerFluke);
    root.add(tailFluke);
    limbs.push(tailFluke);

    for (const s of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.86, 5), limbMat);
      pec.scale.set(0.3, 1.0, 0.9);
      pec.rotation.z = -s * 1.25;
      pec.rotation.y = s * 0.25;
      pec.position.set(s * 0.65, 0.2, 0.35);
      root.add(pec);
      limbs.push(pec);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyePupil);
      eye.position.set(s * 0.32, 0.45, 0.92);
      root.add(eye);
    }
  } else if (archetype === 'abyssal_eel') {
    // Bioluminescent serpentine sea predator
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(0.34 - i * 0.045, 12, 10),
        i === 0 ? bodyMat : i % 2 === 0 ? bodyMat : limbMat
      );
      seg.scale.set(0.85, 0.92, 1.48);
      seg.position.set(0, 0.36, 0.82 - i * 0.56);
      root.add(seg);
      if (i >= 2) limbs.push(seg);

      const glowFin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36 - i * 0.04, 5), secMat);
      glowFin.position.set(0, 0.72 - i * 0.04, 0.72 - i * 0.56);
      glowFin.rotation.x = -0.3;
      root.add(glowFin);
    }
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), eyePupil);
      eye.position.set(s * 0.22, 0.44, 1.08);
      root.add(eye);
    }
  } else if (archetype === 'sea_ray') {
    // Graceful electric manta / stingray
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 10), bodyMat);
    core.scale.set(1.2, 0.36, 1.38);
    core.position.y = 0.32;
    root.add(core);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.45, 4), limbMat);
      wing.scale.set(0.95, 1.0, 0.14);
      wing.rotation.z = -s * Math.PI * 0.5;
      wing.rotation.y = s * 0.18;
      wing.position.set(s * 0.88, 0.32, 0.08);
      root.add(wing);
      limbs.push(wing);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyePupil);
      eye.position.set(s * 0.28, 0.44, 0.58);
      root.add(eye);
    }

    const whip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 1.45, 6), secMat);
    whip.rotation.x = -Math.PI / 2;
    whip.position.set(0, 0.32, -1.25);
    root.add(whip);
    limbs.push(whip);
  } else if (archetype === 'predator' || archetype === 'colossus_predator') {
    // predator or colossus_predator (heavier horns & armored plates for colossus)
    const isColossus = archetype === 'colossus_predator';
    const torso = new THREE.Mesh(new THREE.SphereGeometry(isColossus ? 0.8 : 0.68, 14, 12), bodyMat);
    torso.scale.set(isColossus ? 1.1 : 0.95, isColossus ? 1.02 : 0.92, 1.48);
    torso.position.y = isColossus ? 1.08 : 0.96;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(isColossus ? 0.54 : 0.46, 12, 10), bodyMat);
    head.scale.set(1.08, 0.88, 1.24);
    head.position.set(0, isColossus ? 1.32 : 1.18, isColossus ? 1.12 : 0.94);
    head.castShadow = true;
    root.add(head);

    for (let i = 0; i < (isColossus ? 5 : 4); i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(isColossus ? 0.14 : 0.11, isColossus ? 0.52 : 0.38, 6), secMat);
      sp.position.set(0, (isColossus ? 1.82 : 1.52) - i * 0.08, 0.55 - i * 0.38);
      sp.rotation.x = -0.35;
      root.add(sp);
    }

    if (isColossus) {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68, 6), secMat);
        horn.position.set(s * 0.34, 1.66, 1.28);
        horn.rotation.set(0.45, 0, -s * 0.42);
        root.add(horn);
      }
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 8), bodyMat);
    tail.rotation.x = -Math.PI / 2 - 0.15;
    tail.position.set(0, 0.92, -1.32);
    root.add(tail);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyePupil);
      eye.position.set(s * 0.28, isColossus ? 1.46 : 1.32, isColossus ? 1.48 : 1.24);
      root.add(eye);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(isColossus ? 0.2 : 0.16, 0.58, 5, 8), limbMat);
      leg.position.set(s * (isColossus ? 0.62 : 0.52), 0.46, -0.1);
      leg.castShadow = true;
      root.add(leg);
      limbs.push(leg);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(isColossus ? 0.14 : 0.11, 0.44, 4, 7), secMat);
      arm.position.set(s * 0.52, 0.78, 0.62);
      arm.rotation.x = 0.75;
      root.add(arm);
      limbs.push(arm);
    }
  } else if (archetype === 'sky_hunter') {
    // True airborne raptor / sky hunter with wide animated wings & swept tail
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), bodyMat);
    torso.scale.set(0.85, 0.7, 1.65);
    torso.position.y = 0.72;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bodyMat);
    head.position.set(0, 0.88, 0.84);
    root.add(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 5), secMat);
    crest.rotation.x = -0.95;
    crest.position.set(0, 1.12, 0.58);
    root.add(crest);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 6), secMat);
    beak.rotation.x = Math.PI / 2 + 0.15;
    beak.position.set(0, 0.82, 1.24);
    root.add(beak);

    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.92), secMat);
    tailFan.position.set(0, 0.72, -1.12);
    tailFan.rotation.x = 0.12;
    root.add(tailFan);

    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.36, 0.84, 0.12);
      const wingInner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.68), bodyMat);
      wingInner.position.set(s * 0.58, 0, -0.05);
      wingInner.castShadow = true;
      const wingTip = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 4), secMat);
      wingTip.scale.set(0.18, 1.0, 0.75);
      wingTip.rotation.z = -s * (Math.PI / 2);
      wingTip.position.set(s * 1.48, 0.02, -0.14);
      wingPivot.add(wingInner, wingTip);
      root.add(wingPivot);
      limbs.push(wingPivot);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyePupil);
      eye.position.set(s * 0.22, 0.94, 1.04);
      root.add(eye);

      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 5), limbMat);
      talon.rotation.x = Math.PI + 0.4;
      talon.position.set(s * 0.22, 0.34, 0.12);
      root.add(talon);
    }
  } else if (archetype === 'spitter') {
    // Ranged acid-spitting lizard with glowing throat sac & flared crest
    const glowSacMat = new THREE.MeshStandardMaterial({
      color: '#bef264',
      emissive: new THREE.Color('#84cc16'),
      emissiveIntensity: 1.35,
      roughness: 0.25,
    });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), bodyMat);
    torso.scale.set(0.95, 0.82, 1.45);
    torso.position.y = 0.74;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), bodyMat);
    head.scale.set(1.05, 0.85, 1.25);
    head.position.set(0, 1.12, 0.86);
    root.add(head);

    // Bulbous glowing spit/acid throat sac
    const throatSac = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), glowSacMat);
    throatSac.scale.set(1.1, 0.9, 1.05);
    throatSac.position.set(0, 0.86, 0.88);
    root.add(throatSac);

    // Flared frill collar around neck
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.38, 0.08, 10), secMat);
    frill.rotation.x = Math.PI / 2 - 0.25;
    frill.position.set(0, 1.15, 0.54);
    root.add(frill);

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.42, 8), limbMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.08, 1.28);
    root.add(snout);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.25, 7), bodyMat);
    tail.rotation.x = -Math.PI / 2 + 0.15;
    tail.position.set(0, 0.62, -1.22);
    root.add(tail);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), eyePupil);
      eye.position.set(s * 0.26, 1.24, 1.04);
      root.add(eye);

      const legF = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 7), limbMat);
      legF.position.set(s * 0.44, 0.34, 0.42);
      root.add(legF);
      limbs.push(legF);

      const legB = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.46, 4, 7), limbMat);
      legB.position.set(s * 0.48, 0.36, -0.42);
      root.add(legB);
      limbs.push(legB);
    }
  } else if (archetype === 'venom_stalker') {
    // Venomous poison predator with glowing toxic spines, fangs & stinger tail
    const venomGlowMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 1.45,
      roughness: 0.22,
    });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), bodyMat);
    torso.scale.set(0.92, 0.78, 1.55);
    torso.position.y = 0.76;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), bodyMat);
    head.scale.set(1.0, 0.8, 1.3);
    head.position.set(0, 1.02, 0.92);
    root.add(head);

    // Toxic glowing venom pods along back
    for (let k = 0; k < 3; k++) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.16 - k * 0.02, 8, 8), venomGlowMat);
      pod.position.set(0, 1.2 - k * 0.06, 0.28 - k * 0.48);
      root.add(pod);
    }

    // Curled scorpion/viper venomous tail stinger
    const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.78, 4, 7), limbMat);
    tailBase.rotation.x = -0.95;
    tailBase.position.set(0, 0.96, -1.08);
    root.add(tailBase);
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.56, 6), venomGlowMat);
    stinger.rotation.x = 0.65;
    stinger.position.set(0, 1.46, -1.16);
    root.add(stinger);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), venomGlowMat);
      eye.position.set(s * 0.24, 1.12, 1.18);
      root.add(eye);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.36, 5), venomGlowMat);
      fang.rotation.x = Math.PI - 0.18;
      fang.position.set(s * 0.16, 0.8, 1.3);
      root.add(fang);

      const legF = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.46, 4, 7), limbMat);
      legF.position.set(s * 0.46, 0.36, 0.46);
      root.add(legF);
      limbs.push(legF);

      const legB = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.48, 4, 7), limbMat);
      legB.position.set(s * 0.48, 0.36, -0.44);
      root.add(legB);
      limbs.push(legB);
    }
  }

  const isAquaticArchetype =
    archetype === 'reef_shark' || archetype === 'abyssal_eel' || archetype === 'sea_ray';
  const isFlyingArchetype = archetype === 'sky_hunter';
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(
      archetype === 'titan_grazer' || archetype === 'colossus_predator' ? 1.45 : archetype === 'predator' ? 1.15 : 0.82,
      16
    ).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    })
  );
  shadow.position.y = 0.025;
  shadow.visible = !isAquaticArchetype && !isFlyingArchetype;
  root.add(shadow);

  return { root, bodyMat, limbs };
}

/**
 * Builds a composite 3D Siege Battering Ram carried by a squad ally to smash enemy settlement gates!
 * Heavy iron-banded timber log, armored bronze/iron ram head with horn spikes, and side carrying handles.
 */
export function buildBatteringRamMesh(): THREE.Group {
  const ramGroup = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.88, metalness: 0.04 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.36, metalness: 0.82 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.32, metalness: 0.78 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#d6b685', roughness: 0.92, metalness: 0.0 });

  // Heavy oak log body oriented along +Z (pointing forward toward enemy gate!)
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 2.55, 10), timberMat);
  log.rotation.x = Math.PI * 0.5;
  log.castShadow = true;
  ramGroup.add(log);

  // Iron reinforcing bands along the log
  for (const bz of [-0.85, -0.2, 0.45, 0.95]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.1, 10), ironMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.z = bz;
    ramGroup.add(band);
  }

  // Heavy bronze/iron horned ram head at front (+Z)
  const headCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.42, 10), bronzeMat);
  headCap.rotation.x = Math.PI * 0.5;
  headCap.position.z = 1.36;
  headCap.castShadow = true;
  ramGroup.add(headCap);

  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 8), ironMat);
  noseTip.rotation.x = Math.PI * 0.5;
  noseTip.position.z = 1.68;
  ramGroup.add(noseTip);

  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 6), bronzeMat);
    horn.position.set(side * 0.22, 0.14, 1.38);
    horn.rotation.set(0.35, 0, -side * 0.85);
    ramGroup.add(horn);

    // Side carrying handles & rope grips
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 6), ropeMat);
    handle.rotation.z = Math.PI * 0.5;
    handle.position.set(side * 0.26, -0.04, 0.12);
    ramGroup.add(handle);
  }

  // Position cleanly at the ally's side/shoulder height pointing forward
  ramGroup.position.set(0.56, 0.98, 0.48);
  return ramGroup;
}


