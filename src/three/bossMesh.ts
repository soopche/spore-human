import * as THREE from 'three';
import { BossDefinition, BossRuntimeState, getBossWorldBaseY } from '../core/bossSystem';
import { createContactShadowTexture, createCreatureSkinTexture } from './glUtils';
import { groundHeightAt, WATER_LEVEL } from './terrain';

export interface BossRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  telegraphGroup: THREE.Group;
  boulderRingGroup: THREE.Group;
  boulderFillMesh: THREE.Mesh;
  shockwaveRingGroup: THREE.Group;
  shockwaveFillMesh: THREE.Mesh;
  barrageRingGroups: THREE.Group[];
  chargeLaneGroup: THREE.Group;
  chargeFillMesh: THREE.Mesh;
  hitFlash: number;
  update: (state: BossRuntimeState, time: number, dt: number) => void;
  dispose: () => void;
}

export function buildBossRig(def: BossDefinition): BossRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  const skin = createCreatureSkinTexture(
    def.primaryColor,
    def.secondaryColor,
    def.accentColor,
    def.id === 'kraken_crab' || def.id === 'abyssal_leviathan'
      ? 'scales'
      : def.id === 'reef_megalodon'
        ? 'stripes'
        : def.id === 'forest_golem'
          ? 'camo'
          : 'tribal',
    4
  );
  texs.push(skin.map, skin.bumpMap);

  const mainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skin.map,
      bumpMap: skin.bumpMap,
      bumpScale: 0.08,
      roughness: def.id === 'kraken_crab' || def.isAquatic ? 0.24 : 0.65,
      metalness: def.id === 'volcanic_colossus' ? 0.25 : 0.08,
      clearcoat: def.id === 'kraken_crab' || def.isAquatic ? 0.65 : 0.15,
    })
  );
  const secMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.secondaryColor),
      roughness: 0.55,
      metalness: 0.12,
    })
  );
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.accentColor),
      emissive: new THREE.Color(def.accentColor),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const clawMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.4 }));

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const limbs: THREE.Object3D[] = [];

  // Build 3 iconic towering boss silhouettes
  if (def.id === 'kraken_crab') {
    // Colossal Armored Reef Kraken-Crab
    const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.15, 20, 14)), mainMat);
    shell.scale.set(1.28, 0.72, 1.12);
    shell.position.y = 1.15;
    shell.castShadow = true;
    shell.receiveShadow = true;
    bodyGroup.add(shell);

    // Spiky coral dorsal ridge
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.72, 7)), secMat);
      spike.position.set(Math.cos(a) * 0.95, 1.55, Math.sin(a) * 0.85);
      spike.rotation.z = -Math.cos(a) * 0.45;
      spike.rotation.x = Math.sin(a) * 0.45;
      bodyGroup.add(spike);
    }

    // Glowing stalked abyssal eyes
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.15, 0.65, 8)), secMat);
      stalk.position.set(side * 0.45, 1.68, 0.82);
      stalk.rotation.z = -side * 0.22;
      bodyGroup.add(stalk);
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 12, 10)), glowMat);
      eye.position.set(side * 0.52, 2.04, 0.88);
      bodyGroup.add(eye);
    }

    // Giant pincer arms
    leftArm.position.set(-1.18, 0.95, 0.65);
    rightArm.position.set(1.18, 0.95, 0.65);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.24, 0.75, 6, 8)), mainMat);
      upper.rotation.x = Math.PI / 2 - 0.35;
      upper.position.set(side * 0.25, -0.1, 0.45);
      arm.add(upper);
      const pincerTop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 1.05, 8)), secMat);
      pincerTop.rotation.x = Math.PI / 2 - 0.15;
      pincerTop.position.set(side * 0.3, 0.1, 1.2);
      const pincerBot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.85, 8)), clawMat);
      pincerBot.rotation.x = Math.PI / 2 + 0.22;
      pincerBot.position.set(side * 0.3, -0.22, 1.1);
      arm.add(pincerTop, pincerBot);
      bodyGroup.add(arm);
    }

    // 6 crab legs
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const leg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.14, 0.95, 5, 7)), secMat);
      leg.position.set(side * 1.15, 0.52, (idx - 1) * 0.55);
      leg.rotation.z = side * 0.45;
      leg.castShadow = true;
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'forest_golem') {
    // Ancient Mossy Forest Guardian Golem
    const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.08, 1)), mainMat);
    torso.scale.set(1.18, 1.25, 0.92);
    torso.position.y = 1.65;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const runeCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), glowMat);
    runeCore.position.set(0, 1.72, 0.95);
    bodyGroup.add(runeCore);

    const head = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.56, 0)), secMat);
    head.position.set(0, 2.85, 0.22);
    bodyGroup.add(head);

    // Branching antler crown + glowing eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), glowMat);
      eye.position.set(side * 0.22, 2.9, 0.72);
      bodyGroup.add(eye);
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 1.25, 7)), secMat);
      horn.position.set(side * 0.55, 3.45, 0.1);
      horn.rotation.z = -side * 0.52;
      bodyGroup.add(horn);
    }

    // Colossal boulder arms
    leftArm.position.set(-1.35, 2.15, 0.1);
    rightArm.position.set(1.35, 2.15, 0.1);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const sh = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.45, 0)), secMat);
      arm.add(sh);
      const fore = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.3, 1.15, 6, 8)), mainMat);
      fore.position.set(side * 0.18, -0.78, 0.22);
      fore.castShadow = true;
      arm.add(fore);
      const fist = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.48, 0)), secMat);
      fist.position.set(side * 0.22, -1.45, 0.35);
      arm.add(fist);
      bodyGroup.add(arm);
    }

    // Pillar stone legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 1.15, 8)), secMat);
      leg.position.set(side * 0.58, 0.58, 0);
      leg.castShadow = true;
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'volcanic_colossus') {
    // Volcanic Horned Titan Colossus
    const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.18, 0.85, 1.85, 9)), mainMat);
    torso.position.y = 1.9;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const magmaChest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.72, 0.35)), glowMat);
    magmaChest.position.set(0, 2.05, 0.92);
    bodyGroup.add(magmaChest);

    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.82, 0.88)), mainMat);
    head.position.set(0, 3.15, 0.2);
    bodyGroup.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.12, 0.12)), glowMat);
      eye.position.set(side * 0.24, 3.22, 0.65);
      bodyGroup.add(eye);
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 1.5, 7)), secMat);
      horn.position.set(side * 0.62, 3.72, 0.1);
      horn.rotation.z = -side * 0.6;
      horn.rotation.x = 0.25;
      bodyGroup.add(horn);
      const pauldron = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.56, 0)), secMat);
      pauldron.position.set(side * 1.38, 2.55, 0);
      bodyGroup.add(pauldron);
    }

    leftArm.position.set(-1.42, 2.35, 0.1);
    rightArm.position.set(1.42, 2.35, 0.1);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const limb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.32, 1.25, 6, 8)), mainMat);
      limb.position.set(side * 0.16, -0.82, 0.24);
      limb.castShadow = true;
      arm.add(limb);
      const moltenFist = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.48, 1)), glowMat);
      moltenFist.position.set(side * 0.2, -1.52, 0.4);
      arm.add(moltenFist);
      bodyGroup.add(arm);
    }

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.48, 1.25, 8)), mainMat);
      leg.position.set(side * 0.62, 0.62, 0);
      leg.castShadow = true;
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'abyssal_leviathan') {
    // Colossal Horned Serpentine Abyssal Leviathan (Water Boss 1)
    for (let i = 0; i < 6; i++) {
      const r = 1.05 - i * 0.12;
      const seg = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 16, 12)), mainMat);
      seg.scale.set(1.05, 0.88, 1.45);
      seg.position.set(0, 1.05 + Math.sin(i * 0.7) * 0.32, 1.2 - i * 1.15);
      seg.castShadow = true;
      bodyGroup.add(seg);
      if (i >= 3) limbs.push(seg);

      const spineFin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24 - i * 0.02, 1.15 - i * 0.1, 5)), glowMat);
      spineFin.scale.set(0.35, 1, 1.2);
      spineFin.rotation.x = -0.35;
      spineFin.position.set(0, 1.85 + Math.sin(i * 0.7) * 0.32, 1.1 - i * 1.15);
      bodyGroup.add(spineFin);
    }

    // Raised dragon-serpent head with glowing abyssal crown
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.92, 16, 12)), secMat);
    head.scale.set(1.05, 0.85, 1.45);
    head.position.set(0, 1.95, 2.25);
    bodyGroup.add(head);

    const jaw = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 1.35, 7)), mainMat);
    jaw.rotation.x = Math.PI / 2 + 0.12;
    jaw.position.set(0, 1.65, 3.05);
    bodyGroup.add(jaw);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 10, 8)), glowMat);
      eye.position.set(side * 0.56, 2.15, 2.75);
      bodyGroup.add(eye);

      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 1.55, 7)), glowMat);
      horn.position.set(side * 0.55, 2.65, 1.85);
      horn.rotation.set(-0.55, 0, -side * 0.42);
      bodyGroup.add(horn);

      const fang = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.52, 6)), clawMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.36, 1.48, 3.1);
      bodyGroup.add(fang);
    }

    // Sweeping pectoral fins
    leftArm.position.set(-1.08, 1.0, 0.9);
    rightArm.position.set(1.08, 1.0, 0.9);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const fin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 2.25, 5)), secMat);
      fin.scale.set(0.26, 1, 0.9);
      fin.rotation.z = -side * 1.25;
      fin.position.set(side * 0.95, -0.1, -0.15);
      arm.add(fin);
      bodyGroup.add(arm);
    }
  } else if (def.id === 'reef_megalodon') {
    // Colossal Armored Prehistoric Megalodon (Water Boss 2)
    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.35, 20, 14)), mainMat);
    torso.scale.set(0.98, 0.88, 2.25);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 1.95, 12)), mainMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.05, 1.0, 0.72);
    snout.position.set(0, 1.15, 2.85);
    bodyGroup.add(snout);

    // Towering scarred dorsal fin breaking through the water surface!
    const dorsal = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 2.35, 6)), secMat);
    dorsal.scale.set(0.28, 1.0, 1.25);
    dorsal.rotation.x = -0.32;
    dorsal.position.set(0, 2.65, 0.35);
    dorsal.castShadow = true;
    bodyGroup.add(dorsal);

    // Massive crescent tail fluke
    const tail = new THREE.Group();
    tail.position.set(0, 1.1, -2.75);
    const upperTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.52, 2.15, 6)), secMat);
    upperTail.scale.set(0.24, 1.0, 0.9);
    upperTail.rotation.x = -0.62;
    upperTail.position.set(0, 0.82, -0.75);
    const lowerTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.4, 1.45, 6)), secMat);
    lowerTail.scale.set(0.24, 1.0, 0.85);
    lowerTail.rotation.x = Math.PI + 0.58;
    lowerTail.position.set(0, -0.52, -0.55);
    tail.add(upperTail, lowerTail);
    bodyGroup.add(tail);
    limbs.push(tail);

    // Rows of jagged white teeth + glowing abyssal eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 10, 8)), glowMat);
      eye.position.set(side * 0.78, 1.38, 2.15);
      bodyGroup.add(eye);

      for (let t = 0; t < 4; t++) {
        const tooth = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.42, 5)), clawMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * (0.24 + t * 0.14), 0.72, 3.05 - t * 0.25);
        bodyGroup.add(tooth);
      }
    }

    // Wide hydrofoil pectoral fins
    leftArm.position.set(-1.18, 0.75, 0.75);
    rightArm.position.set(1.18, 0.75, 0.75);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const pec = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 2.45, 5)), secMat);
      pec.scale.set(0.24, 1.0, 1.05);
      pec.rotation.z = -side * 1.28;
      pec.rotation.y = side * 0.22;
      pec.position.set(side * 1.05, -0.2, -0.2);
      arm.add(pec);
      bodyGroup.add(arm);
    }
  }

  bodyGroup.scale.setScalar(def.scale * 0.56);

  // Contact shadow disc
  const shadowTex = createContactShadowTexture();
  texs.push(shadowTex);
  const shadowGeo = trackGeo(new THREE.CircleGeometry(def.scale * 0.92, 22));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.06;
  shadow.visible = !def.isAquatic;
  root.add(shadow);

  // ================= DODGEABLE GROUND TELEGRAPH INDICATORS =================
  const telegraphGroup = new THREE.Group();

  // 1) Boulder Throw / AoE Impact Ring (glowing outer red ring + expanding inner fill!)
  const boulderRingGroup = new THREE.Group();
  boulderRingGroup.visible = false;
  const ringBorderGeo = trackGeo(new THREE.RingGeometry(def.boulderRadius - 0.35, def.boulderRadius, 32));
  ringBorderGeo.rotateX(-Math.PI / 2);
  const ringBorderMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
  );
  boulderRingGroup.add(new THREE.Mesh(ringBorderGeo, ringBorderMat));

  const ringFillGeo = trackGeo(new THREE.CircleGeometry(def.boulderRadius, 28));
  ringFillGeo.rotateX(-Math.PI / 2);
  const ringFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  const boulderFillMesh = new THREE.Mesh(ringFillGeo, ringFillMat);
  boulderFillMesh.position.y = 0.02;
  boulderRingGroup.add(boulderFillMesh);
  telegraphGroup.add(boulderRingGroup);

  // 2) Directional Ram-Charge Corridor Lane (glowing danger runway!)
  const chargeLaneGroup = new THREE.Group();
  chargeLaneGroup.visible = false;
  const laneOutlineGeo = trackGeo(new THREE.PlaneGeometry(def.chargeWidth, def.chargeLength));
  laneOutlineGeo.rotateX(-Math.PI / 2);
  const laneOutlineMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  const laneBase = new THREE.Mesh(laneOutlineGeo, laneOutlineMat);
  laneBase.position.set(0, 0.05, def.chargeLength * 0.5);
  chargeLaneGroup.add(laneBase);

  const laneFillGeo = trackGeo(new THREE.PlaneGeometry(def.chargeWidth * 0.86, def.chargeLength));
  laneFillGeo.rotateX(-Math.PI / 2);
  const laneFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  const chargeFillMesh = new THREE.Mesh(laneFillGeo, laneFillMat);
  chargeFillMesh.position.set(0, 0.08, def.chargeLength * 0.5);
  chargeLaneGroup.add(chargeFillMesh);

  // Glowing side rails so the corridor width is super easy to read & sidestep
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.14, def.chargeLength)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }))
    );
    rail.position.set(side * (def.chargeWidth * 0.5), 0.12, def.chargeLength * 0.5);
    chargeLaneGroup.add(rail);
  }
  telegraphGroup.add(chargeLaneGroup);

  // 3) Expanding Seismic / Abyssal Shockwave Ring around boss (jump or step outside to dodge!)
  const shockR = def.boulderRadius + 5.8;
  const shockwaveRingGroup = new THREE.Group();
  shockwaveRingGroup.visible = false;
  const swOuterGeo = trackGeo(new THREE.RingGeometry(shockR - 0.42, shockR, 36));
  swOuterGeo.rotateX(-Math.PI / 2);
  const swOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: def.isAquatic ? '#22d3ee' : '#facc15',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shockwaveRingGroup.add(new THREE.Mesh(swOuterGeo, swOuterMat));

  const swFillGeo = trackGeo(new THREE.RingGeometry(0.6, shockR, 32));
  swFillGeo.rotateX(-Math.PI / 2);
  const swFillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: def.isAquatic ? '#38bdf8' : '#f97316',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const shockwaveFillMesh = new THREE.Mesh(swFillGeo, swFillMat);
  shockwaveFillMesh.position.y = 0.03;
  shockwaveRingGroup.add(shockwaveFillMesh);
  telegraphGroup.add(shockwaveRingGroup);

  // 4) Triple Barrage Impact Circles (Phase 2 fan/cluster strike — 3 simultaneous dodgeable zones!)
  const barrageRingGroups: THREE.Group[] = [];
  const barrageFillMeshes: THREE.Mesh[] = [];
  const baseBarrageR = Math.max(3.2, def.boulderRadius * 0.78);
  const bRingGeo = trackGeo(new THREE.RingGeometry(baseBarrageR - 0.32, baseBarrageR, 28));
  bRingGeo.rotateX(-Math.PI / 2);
  const bFillGeo = trackGeo(new THREE.CircleGeometry(baseBarrageR, 24));
  bFillGeo.rotateX(-Math.PI / 2);
  const bBorderMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
  );
  const bFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
  );
  for (let bi = 0; bi < 3; bi++) {
    const bg = new THREE.Group();
    bg.visible = false;
    bg.add(new THREE.Mesh(bRingGeo, bBorderMat));
    const bf = new THREE.Mesh(bFillGeo, bFillMat);
    bf.position.y = 0.02;
    bg.add(bf);
    barrageRingGroups.push(bg);
    barrageFillMeshes.push(bf);
    telegraphGroup.add(bg);
  }

  const rig: BossRig = {
    root,
    bodyGroup,
    telegraphGroup,
    boulderRingGroup,
    boulderFillMesh,
    shockwaveRingGroup,
    shockwaveFillMesh,
    barrageRingGroups,
    chargeLaneGroup,
    chargeFillMesh,
    hitFlash: 0,
    update(state, time, dt) {
      if (state.state === 'dead') {
        root.visible = false;
        boulderRingGroup.visible = false;
        shockwaveRingGroup.visible = false;
        chargeLaneGroup.visible = false;
        for (const bg of barrageRingGroups) bg.visible = false;
        return;
      }
      root.visible = true;
      const gy = groundHeightAt(state.x, state.z);
      const baseY = getBossWorldBaseY(def, gy, WATER_LEVEL, state.sizeMult || 1);
      root.position.set(state.x, baseY, state.z);
      root.rotation.y = state.yaw;
      const targetScale = def.scale * (state.sizeMult || 1);
      if (Math.abs(root.scale.x - targetScale) > 0.005) {
        root.scale.setScalar(targetScale);
      }

      const isEnraged = state.phase === 2;
      const isAnyTelegraph =
        state.state === 'telegraph_boulder' ||
        state.state === 'telegraph_charge' ||
        state.state === 'telegraph_shockwave' ||
        state.state === 'telegraph_barrage';

      if (rig.hitFlash > 0) {
        rig.hitFlash = Math.max(0, rig.hitFlash - dt * 4);
        mainMat.emissive.setRGB(rig.hitFlash * 0.75, rig.hitFlash * 0.35, rig.hitFlash * 0.25);
      } else if (state.state === 'staggered') {
        // Staggered punish glow (yellowish vulnerable state)
        const pulse = 0.25 + Math.sin(time * 12) * 0.15;
        mainMat.emissive.setRGB(pulse, pulse * 0.85, 0.08);
      } else if (isAnyTelegraph) {
        const warn = 0.38 + Math.sin(time * 18) * 0.24;
        mainMat.emissive.setRGB(warn, warn * 0.28, state.state === 'telegraph_shockwave' ? warn * 0.5 : 0.06);
      } else if (isEnraged) {
        // Phase 2 molten / abyssal rage pulse
        const rage = 0.22 + Math.sin(time * 7.5) * 0.12;
        if (def.isAquatic) {
          mainMat.emissive.setRGB(0.05, rage * 0.75, rage * 1.15);
        } else {
          mainMat.emissive.setRGB(rage * 1.15, rage * 0.26, 0.04);
        }
      } else {
        mainMat.emissive.setRGB(0, 0, 0);
      }
      glowMat.emissiveIntensity = isEnraged ? 2.1 + Math.sin(time * 9) * 0.5 : 1.4;

      // Heavy weighty locomotion / aquatic swimming / telegraph poses
      const walkFreq = (state.state === 'charging' ? 11.5 : state.provoked ? 4.1 : 2.1) * (isEnraged ? 1.15 : 1.0);
      if (def.isAquatic) {
        bodyGroup.position.y = Math.sin(time * (walkFreq * 0.7)) * 0.28;
        bodyGroup.rotation.z = Math.sin(time * walkFreq * 0.8) * (isAnyTelegraph ? 0.18 : 0.12);
        bodyGroup.rotation.x =
          state.state === 'charging'
            ? 0.18
            : state.state === 'telegraph_shockwave'
              ? -0.34
              : state.state === 'telegraph_boulder' || state.state === 'telegraph_barrage'
                ? -0.28
                : 0;
        leftArm.rotation.z = Math.sin(time * walkFreq) * 0.28;
        rightArm.rotation.z = -Math.sin(time * walkFreq) * 0.28;
        limbs.forEach((l, i) => {
          l.rotation.y = Math.sin(time * walkFreq * 1.15 - i * 0.7) * 0.38;
        });
      } else {
        const rearLift = state.state === 'telegraph_shockwave' ? 0.38 + Math.sin(time * 16) * 0.06 : 0;
        bodyGroup.position.y =
          rearLift + Math.abs(Math.sin(time * walkFreq)) * (state.state === 'charging' ? 0.26 : 0.13);
        bodyGroup.rotation.x =
          state.state === 'charging'
            ? 0.3
            : state.state === 'staggered'
              ? 0.22 + Math.sin(time * 8) * 0.08
              : state.state === 'telegraph_shockwave'
                ? -0.32
                : state.state === 'telegraph_boulder' || state.state === 'telegraph_barrage'
                  ? -0.24
                  : 0;
        bodyGroup.rotation.z = Math.sin(time * walkFreq) * (state.provoked ? 0.07 : 0.03);

        if (
          state.state === 'telegraph_boulder' ||
          state.state === 'telegraph_barrage' ||
          state.state === 'telegraph_shockwave' ||
          state.state === 'melee_windup'
        ) {
          const shake = Math.sin(time * 22) * 0.12;
          leftArm.rotation.x = -1.48 + shake;
          rightArm.rotation.x = -1.48 - shake;
        } else if (state.state === 'telegraph_charge') {
          leftArm.rotation.x = 0.55;
          rightArm.rotation.x = 0.55;
        } else if (state.state === 'staggered') {
          leftArm.rotation.x = 0.45 + Math.sin(time * 6) * 0.15;
          rightArm.rotation.x = 0.45 - Math.sin(time * 6) * 0.15;
        } else {
          leftArm.rotation.x = Math.sin(time * walkFreq) * 0.42;
          rightArm.rotation.x = -Math.sin(time * walkFreq) * 0.42;
        }

        limbs.forEach((l, i) => {
          l.rotation.x = Math.sin(time * walkFreq + i * Math.PI) * 0.32;
        });
      }

      // Update Dodgeable Telegraph Decals (float on water surface for aquatic bosses!)
      if (state.state === 'telegraph_boulder') {
        boulderRingGroup.visible = true;
        const rawTy = groundHeightAt(state.telegraphX, state.telegraphZ);
        const ty = (def.isAquatic ? Math.max(rawTy, WATER_LEVEL) : rawTy) + 0.16;
        boulderRingGroup.position.set(state.telegraphX, ty, state.telegraphZ);
        const progress = Math.max(0.05, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        boulderFillMesh.scale.set(progress, 1, progress);
      } else {
        boulderRingGroup.visible = false;
      }

      if (state.state === 'telegraph_shockwave') {
        shockwaveRingGroup.visible = true;
        const rawSy = groundHeightAt(state.x, state.z);
        const sy = (def.isAquatic ? Math.max(rawSy, WATER_LEVEL) : rawSy) + 0.17;
        shockwaveRingGroup.position.set(state.x, sy, state.z);
        const progress = Math.max(0.06, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        shockwaveFillMesh.scale.set(progress, 1, progress);
      } else {
        shockwaveRingGroup.visible = false;
      }

      if (state.state === 'telegraph_barrage' && state.barragePoints.length > 0) {
        const progress = Math.max(0.06, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        for (let bi = 0; bi < barrageRingGroups.length; bi++) {
          const pt = state.barragePoints[bi];
          const bg = barrageRingGroups[bi];
          if (pt) {
            bg.visible = true;
            const rawBy = groundHeightAt(pt.x, pt.z);
            const by = (def.isAquatic ? Math.max(rawBy, WATER_LEVEL) : rawBy) + 0.16;
            bg.position.set(pt.x, by, pt.z);
            barrageFillMeshes[bi].scale.set(progress, 1, progress);
          } else {
            bg.visible = false;
          }
        }
      } else {
        for (const bg of barrageRingGroups) bg.visible = false;
      }

      if (state.state === 'telegraph_charge' || state.state === 'charging') {
        chargeLaneGroup.visible = true;
        const rawSy = groundHeightAt(state.chargeStartX, state.chargeStartZ);
        const sy = (def.isAquatic ? Math.max(rawSy, WATER_LEVEL) : rawSy) + 0.18;
        chargeLaneGroup.position.set(state.chargeStartX, sy, state.chargeStartZ);
        chargeLaneGroup.rotation.y = Math.atan2(state.chargeDirX, state.chargeDirZ);
        const progress =
          state.state === 'charging'
            ? 1
            : Math.max(0.08, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        chargeFillMesh.scale.set(1, 1, progress);
        chargeFillMesh.position.z = def.chargeLength * 0.5 * progress;
      } else {
        chargeLaneGroup.visible = false;
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
    },
  };

  return rig;
}
