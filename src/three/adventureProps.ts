import * as THREE from 'three';
import { AdventureBiome } from '../core/spaceBridge';
import { ADVENTURE_BIOME_CONFIGS } from '../core/adventureMode';
import { createContactShadowTexture } from './glUtils';

export interface DisposablePropRig {
  root: THREE.Group;
  dispose: () => void;
}

export interface DropshipRig extends DisposablePropRig {
  update: (elapsed: number, missionComplete: boolean) => void;
}

export interface RelicChestRig extends DisposablePropRig {
  setUnlocked: (unlocked: boolean) => void;
  setCollected: (collected: boolean) => void;
  update: (elapsed: number) => void;
}

export interface EnergyKeyRig extends DisposablePropRig {
  setActivated: (activated: boolean) => void;
  setHighlighted: (highlighted: boolean) => void;
  update: (elapsed: number) => void;
}

export interface PuzzlePlateRig extends DisposablePropRig {
  setActivated: (activated: boolean) => void;
  update: (elapsed: number) => void;
}

export interface TurretRig extends DisposablePropRig {
  headGroup: THREE.Group;
  setDestroyed: (destroyed: boolean) => void;
  flashHit: () => void;
  update: (dt: number, elapsed: number) => void;
}

export interface BaseFlagRig extends DisposablePropRig {
  setConqueredColor: (playerPrimaryHex: string) => void;
  update: (elapsed: number) => void;
}

function makeTrackedCleanup() {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };
  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };
  return { trackGeo, trackMat, trackTex, dispose };
}

/**
 * Composite multi-part 3D Player Landing Dropship grounded at bottom-center (y = 0).
 */
export function buildDropshipRig(primaryHex: string, accentHex = '#38bdf8'): DropshipRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, trackTex, dispose } = makeTrackedCleanup();

  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.55 })
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: primaryHex || '#e25628', roughness: 0.52, metalness: 0.25 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.5 })
  );
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#0284c7',
      emissiveIntensity: 0.32,
      roughness: 0.14,
      metalness: 0.85,
    })
  );
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );

  // Soft contact shadow grounded flush
  const shadowTex = trackTex(createContactShadowTexture());
  const shadowMesh = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(7.2, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      })
    )
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // 1. Primary fuselage hull
  const fuselage = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 1.85, 7.2)), hullMat);
  fuselage.position.set(0, 2.25, 0);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // 2. Tapered forward nose cone (facing -Z toward the arena)
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.95, 3.4, 6)), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.rotation.y = Math.PI / 6;
  nose.position.set(0, 2.15, -5.25);
  nose.castShadow = true;
  root.add(nose);

  // 3. Dorsal racing stripe / species color crest
  const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.52, 5.8)), trimMat);
  crest.position.set(0, 3.35, 0.35);
  crest.castShadow = true;
  root.add(crest);

  // 4. Glossy cockpit canopy
  const canopy = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.38, 14, 10)), canopyMat);
  canopy.scale.set(1.05, 0.62, 1.75);
  canopy.position.set(0, 3.05, -2.1);
  root.add(canopy);

  // 5. Twin swept delta wings + engine nacelles
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.28, 3.6)), trimMat);
    wing.position.set(side * 3.55, 2.0, 0.9);
    wing.rotation.z = side * -0.14;
    wing.castShadow = true;
    root.add(wing);

    const nacelle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.82, 3.6, 12)), darkMetalMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 2.55, 1.85, 2.15);
    nacelle.castShadow = true;
    root.add(nacelle);

    const thruster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.56, 0.32, 0.55, 12)), glowMat);
    thruster.rotation.x = Math.PI / 2;
    thruster.position.set(side * 2.55, 1.85, 4.05);
    root.add(thruster);
  }

  // 6. Three hydraulic landing gear struts grounded at y = 0
  const strutCoords: Array<[number, number]> = [
    [0, -3.1],
    [-2.4, 2.1],
    [2.4, 2.1],
  ];
  for (const [sx, sz] of strutCoords) {
    const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 1.55, 8)), darkMetalMat);
    strut.position.set(sx, 0.82, sz);
    root.add(strut);
    const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 0.22, 10)), darkMetalMat);
    pad.position.set(sx, 0.11, sz);
    root.add(pad);
  }

  // 7. Front/side boarding ramp leading down to ground
  const ramp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.16, 3.4)), darkMetalMat);
  ramp.position.set(0, 0.68, -4.6);
  ramp.rotation.x = 0.42;
  root.add(ramp);

  // 8. Ground holographic evacuation ring + beacon spire
  const evacRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(6.8, 0.14, 8, 36)),
    glowMat
  );
  evacRing.rotation.x = Math.PI / 2;
  evacRing.position.y = 0.16;
  root.add(evacRing);

  const beaconBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.9, 14, 12, 1, true)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  beaconBeam.position.set(0, 10.5, 0);
  root.add(beaconBeam);

  const update = (elapsed: number, missionComplete: boolean) => {
    const targetColor = missionComplete ? '#34d399' : accentHex;
    glowMat.color.set(targetColor);
    glowMat.emissive.set(targetColor);
    glowMat.emissiveIntensity = missionComplete ? 1.85 + Math.sin(elapsed * 5) * 0.45 : 1.25 + Math.sin(elapsed * 2.5) * 0.2;
    evacRing.rotation.z = elapsed * (missionComplete ? 0.9 : 0.35);
    const beamMat = beaconBeam.material as THREE.MeshBasicMaterial;
    beamMat.color.set(targetColor);
    beamMat.opacity = missionComplete ? 0.34 : 0.12;
  };

  return { root, update, dispose };
}

/**
 * Ancient Relic Vault Chest with glowing hovering crystal and unlockable force-field dome.
 */
export function buildRelicChestRig(accentHex: string): RelicChestRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78, metalness: 0.2 }));
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.32, metalness: 0.75 }));
  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.6,
      roughness: 0.18,
      metalness: 0.3,
    })
  );
  const shieldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
      depthWrite: false,
    })
  );

  const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 3.2, 0.7, 8)), stoneMat);
  plinth.position.y = 0.35;
  plinth.receiveShadow = true;
  root.add(plinth);

  const chestBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.1, 1.5)), goldMat);
  chestBody.position.y = 1.25;
  chestBody.castShadow = true;
  root.add(chestBody);

  const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.85, 0)), crystalMat);
  crystal.position.y = 2.85;
  root.add(crystal);

  const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.5, 0.08, 8, 24)), crystalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2.65;
  root.add(ring);

  const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.4, 16, 12)), shieldMat);
  dome.position.y = 2.1;
  root.add(dome);

  let isUnlocked = false;
  let isCollected = false;

  const setUnlocked = (unlocked: boolean) => {
    isUnlocked = unlocked;
    dome.visible = !unlocked && !isCollected;
    if (unlocked) {
      crystalMat.color.set('#34d399');
      crystalMat.emissive.set('#10b981');
    }
  };

  const setCollected = (collected: boolean) => {
    isCollected = collected;
    crystal.visible = !collected;
    ring.visible = !collected;
    dome.visible = false;
  };

  const update = (elapsed: number) => {
    if (!isCollected) {
      crystal.rotation.y = elapsed * 1.4;
      crystal.position.y = 2.85 + Math.sin(elapsed * 2.4) * 0.28;
      ring.rotation.z = -elapsed * 0.9;
      if (!isUnlocked) {
        shieldMat.opacity = 0.22 + Math.sin(elapsed * 3.5) * 0.08;
      }
    }
  };

  return { root, setUnlocked, setCollected, update, dispose };
}

/**
 * Labyrinth Energy Key Switch with vision-boosted light beacon.
 */
export function buildEnergyKeyRig(isHidden: boolean): EnergyKeyRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72, metalness: 0.35 }));
  const gemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isHidden ? '#f472b6' : '#fbbf24',
      emissive: isHidden ? '#ec4899' : '#f59e0b',
      emissiveIntensity: 1.5,
      roughness: 0.18,
    })
  );
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isHidden ? '#f472b6' : '#fbbf24',
      transparent: true,
      opacity: isHidden ? 0.12 : 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.9, 1.15, 0.5, 8)), pillarMat);
  base.position.y = 0.25;
  root.add(base);

  const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.48, 2.2, 6)), pillarMat);
  post.position.y = 1.35;
  post.castShadow = true;
  root.add(post);

  const gem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.55, 0)), gemMat);
  gem.position.y = 2.95;
  root.add(gem);

  const beam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.42, 16, 8, 1, true)), beamMat);
  beam.position.y = 9.0;
  root.add(beam);

  let activated = false;
  let highlighted = false;

  const setActivated = (next: boolean) => {
    activated = next;
    if (next) {
      gemMat.color.set('#34d399');
      gemMat.emissive.set('#10b981');
      beamMat.color.set('#34d399');
      beamMat.opacity = 0.08;
    }
  };

  const setHighlighted = (next: boolean) => {
    highlighted = next;
    if (!activated) {
      beamMat.opacity = next ? 0.36 : isHidden ? 0.09 : 0.22;
      gemMat.emissiveIntensity = next ? 2.2 : 1.35;
    }
  };

  const update = (elapsed: number) => {
    gem.rotation.y = elapsed * (activated ? 0.8 : 2.1);
    gem.position.y = 2.95 + Math.sin(elapsed * 3.0) * 0.16;
    if (highlighted && !activated) {
      beam.scale.setScalar(1 + Math.sin(elapsed * 5) * 0.12);
    } else {
      beam.scale.setScalar(1);
    }
  };

  return { root, setActivated, setHighlighted, update, dispose };
}

/**
 * Ancient Puzzle Pressure Plate & Crystal Pylon (supports ground or elevated ruin platforms).
 */
export function buildPuzzlePlateRig(elevation: number, radius: number): PuzzlePlateRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.82, metalness: 0.15 }));
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );

  // Elevated terraced ruin pedestal if elevation > 0
  if (elevation > 0.1) {
    const dais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius + 0.9, radius + 1.8, elevation, 10)),
      stoneMat
    );
    dais.position.y = elevation * 0.5;
    dais.castShadow = true;
    dais.receiveShadow = true;
    root.add(dais);

    // Stepped stone stair ramp on one side so non-flying creatures can jump up too!
    for (let s = 1; s <= 3; s++) {
      const stepH = (elevation * s) / 4;
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, stepH, 1.3)), stoneMat);
      step.position.set(0, stepH * 0.5, radius + 1.8 - s * 0.75);
      root.add(step);
    }
  }

  const plate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius * 0.78, radius * 0.88, 0.24, 16)), glowMat);
  plate.position.y = elevation + 0.14;
  root.add(plate);

  const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(radius * 0.84, 0.12, 8, 24)), stoneMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = elevation + 0.24;
  root.add(ring);

  const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.65, 0)), glowMat);
  crystal.position.y = elevation + 2.4;
  root.add(crystal);

  let isActive = false;

  const setActivated = (next: boolean) => {
    isActive = next;
    const col = next ? '#34d399' : '#f59e0b';
    glowMat.color.set(col);
    glowMat.emissive.set(col);
    glowMat.emissiveIntensity = next ? 1.95 : 1.3;
  };

  const update = (elapsed: number) => {
    crystal.rotation.y = elapsed * (isActive ? 2.4 : 1.1);
    crystal.position.y = elevation + 2.4 + Math.sin(elapsed * 2.8) * 0.2;
  };

  return { root, setActivated, update, dispose };
}

/**
 * Automated Alien Base Plasma Turret.
 */
export function buildEnemyTurretRig(accentHex = '#ef4444'): TurretRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const bunkerMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65, metalness: 0.5 }));
  const armorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.72 }));
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );

  const pedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.9, 1.8, 8)), bunkerMat);
  pedestal.position.y = 0.9;
  pedestal.castShadow = true;
  root.add(pedestal);

  const headGroup = new THREE.Group();
  headGroup.position.y = 2.25;
  root.add(headGroup);

  const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 1.15, 2.0)), armorMat);
  housing.castShadow = true;
  headGroup.add(housing);

  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.35, 0.35)), glowMat);
  visor.position.set(0, 0.2, 0.95);
  headGroup.add(visor);

  for (const side of [-0.45, 0.45]) {
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 2.1, 8)), armorMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side, -0.05, 1.5);
    headGroup.add(barrel);
  }

  let hitTimer = 0;

  const setDestroyed = (destroyed: boolean) => {
    headGroup.visible = !destroyed;
    if (destroyed) {
      bunkerMat.color.set('#1f2937');
      glowMat.emissiveIntensity = 0.1;
    }
  };

  const flashHit = () => {
    hitTimer = 0.12;
  };

  const update = (dt: number) => {
    if (hitTimer > 0) {
      hitTimer = Math.max(0, hitTimer - dt);
      armorMat.emissive.set(hitTimer > 0 ? '#ffffff' : '#000000');
      armorMat.emissiveIntensity = hitTimer > 0 ? 0.65 : 0;
    }
  };

  return { root, headGroup, setDestroyed, flashHit, update, dispose };
}

/**
 * Enemy Base Conquest Banner Flag that switches to the player's color upon victory.
 */
export function buildBaseFlagRig(initialColorHex = '#ef4444'): BaseFlagRig {
  const root = new THREE.Group();
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const baseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.5 }));
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.85 }));
  const clothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialColorHex,
      emissive: initialColorHex,
      emissiveIntensity: 0.38,
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );

  const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.9, 0.7, 10)), baseMat);
  plinth.position.y = 0.35;
  root.add(plinth);

  const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 9.2, 8)), poleMat);
  pole.position.y = 4.9;
  pole.castShadow = true;
  root.add(pole);

  const finial = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.42, 0)), clothMat);
  finial.position.y = 9.75;
  root.add(finial);

  const cloth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 2.0, 0.12)), clothMat);
  cloth.position.set(1.75, 8.2, 0);
  root.add(cloth);

  const setConqueredColor = (playerPrimaryHex: string) => {
    clothMat.color.set(playerPrimaryHex || '#34d399');
    clothMat.emissive.set(playerPrimaryHex || '#34d399');
    clothMat.emissiveIntensity = 0.62;
  };

  const update = (elapsed: number) => {
    cloth.rotation.y = Math.sin(elapsed * 3.2) * 0.14;
    finial.rotation.y = elapsed * 1.5;
  };

  return { root, setConqueredColor, update, dispose };
}

/**
 * Builds composite alien environment props (cliffs/spires/flora/crystals) tailored to the 6 planetary biomes.
 */
export function buildAlienEnvironmentProp(
  biome: AdventureBiome,
  kind: 'spire' | 'flora' | 'crystal' | 'boulder',
  scale: number
): DisposablePropRig {
  const root = new THREE.Group();
  const cfg = ADVENTURE_BIOME_CONFIGS[biome];
  const { trackGeo, trackMat, dispose } = makeTrackedCleanup();

  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.rockHex, roughness: 0.86, metalness: 0.12 }));
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: cfg.accentHex,
      emissive: cfg.accentHex,
      emissiveIntensity: biome === 'crystal' || biome === 'toxic' || biome === 'volcanic' ? 0.55 : 0.18,
      roughness: biome === 'crystal' || biome === 'ice' ? 0.22 : 0.62,
      metalness: biome === 'crystal' ? 0.45 : 0.1,
    })
  );

  if (kind === 'spire') {
    const main = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.1, 7.6, 7)), rockMat);
    main.position.y = 3.8;
    main.castShadow = true;
    root.add(main);

    const side = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.25, 4.5, 6)), rockMat);
    side.position.set(1.3, 2.2, 0.7);
    side.rotation.z = -0.18;
    root.add(side);

    const vein = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.75, 0)), accentMat);
    vein.position.set(-0.6, 3.2, 1.0);
    root.add(vein);
  } else if (kind === 'crystal') {
    const base = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.2, 0)), rockMat);
    base.scale.set(1.2, 0.5, 1.2);
    base.position.y = 0.4;
    root.add(base);

    const shardA = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.65, 3.8, 5)), accentMat);
    shardA.position.set(0, 2.0, 0);
    shardA.castShadow = true;
    root.add(shardA);

    const shardB = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.45, 2.5, 5)), accentMat);
    shardB.position.set(0.7, 1.3, 0.35);
    shardB.rotation.z = -0.32;
    root.add(shardB);
  } else if (kind === 'flora') {
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.55, 3.2, 7)), rockMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    root.add(trunk);

    const crown = new THREE.Mesh(
      trackGeo(biome === 'desert' ? new THREE.CylinderGeometry(0.38, 0.45, 2.4, 7) : new THREE.DodecahedronGeometry(1.75, 0)),
      accentMat
    );
    crown.position.y = biome === 'desert' ? 2.6 : 3.5;
    crown.castShadow = true;
    root.add(crown);

    const pod = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.6, 8, 8)), accentMat);
    pod.position.set(0.95, 2.7, 0.4);
    root.add(pod);
  } else {
    const main = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(2.2, 0)), rockMat);
    main.scale.set(1.3, 0.85, 1.1);
    main.position.y = 1.45;
    main.castShadow = true;
    root.add(main);

    const sub = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.25, 0)), rockMat);
    sub.position.set(1.6, 0.8, 0.9);
    root.add(sub);

    const ridge = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 1.6, 5)), accentMat);
    ridge.position.set(-0.5, 2.45, -0.3);
    root.add(ridge);
  }

  root.scale.setScalar(scale);
  return { root, dispose };
}
