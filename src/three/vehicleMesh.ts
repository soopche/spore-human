import * as THREE from 'three';
import { VehicleId } from '../core/vehiclesSystem';
import { createSciFiPanelTexture, createWoodPlankTexture } from './glUtils';

export interface VehicleRig {
  root: THREE.Group;
  seatAnchor: THREE.Vector3;
  update: (dt: number, elapsed: number, speed: number, steer: number) => void;
  dispose: () => void;
}

/**
 * Builds composite 5-10 part procedural 3D meshes for each era vehicle:
 * Era 2 Raft/Rowboat, Era 3 Mount+Cart, Era 4 Sailboat, Era 4 Armored Ram, Era 5 Hover Glider.
 */
export function buildVehicleRig(
  vehicleId: VehicleId,
  primaryColor: string,
  accentColor: string
): VehicleRig {
  const root = new THREE.Group();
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

  const woodTex = createWoodPlankTexture('#8a5a36', '#462a14');
  texs.push(woodTex.map, woodTex.bumpMap);
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.85,
    })
  );
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4d301c', roughness: 0.9 }));
  const metalMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.72 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.48 }));
  const bannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.55, side: THREE.DoubleSide })
  );
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    })
  );

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const wheels: THREE.Object3D[] = [];
  const oars: THREE.Object3D[] = [];
  const legs: THREE.Object3D[] = [];
  const jetMeshes: THREE.Object3D[] = [];
  let beastHeadGroup: THREE.Group | null = null;
  let sailMesh: THREE.Mesh | null = null;
  let flagMesh: THREE.Mesh | null = null;
  let radarPod: THREE.Object3D | null = null;
  let hoverRingMesh: THREE.Mesh | null = null;
  let seatAnchor = new THREE.Vector3(0, 0.75, 0);
  let smoothRoll = 0;
  let smoothPitch = 0;
  let prevSpeed = 0;

  if (vehicleId === 'raft_boat') {
    // Era 2: Wooden Raft / Rowboat with twin oars & cargo barrel
    seatAnchor = new THREE.Vector3(0, 0.52, -0.15);
    for (let i = -2; i <= 2; i++) {
      const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 3.6, 8)), woodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(i * 0.44, 0.22, 0);
      log.castShadow = true;
      bodyGroup.add(log);
    }
    for (const z of [-1.1, 1.1]) {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.25, 0.14, 0.25)), darkWoodMat);
      beam.position.set(0, 0.42, z);
      bodyGroup.add(beam);
    }
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.65, 8)), accentMat);
    barrel.position.set(0.55, 0.76, -1.15);
    bodyGroup.add(barrel);

    for (const side of [-1, 1]) {
      const oar = new THREE.Group();
      oar.position.set(side * 1.05, 0.5, 0.2);
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6)), darkWoodMat);
      shaft.rotation.z = side * 1.15;
      shaft.position.set(side * 0.8, -0.18, 0);
      oar.add(shaft);
      const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.06, 0.22)), accentMat);
      blade.position.set(side * 1.65, -0.45, 0);
      oar.add(blade);
      bodyGroup.add(oar);
      oars.push(oar);
    }
  } else if (vehicleId === 'mount_cart') {
    // Era 3: Tamed Horned Pack-Beast + 2-Wheeled Cargo Cart
    seatAnchor = new THREE.Vector3(0, 1.25, -0.85);

    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.28, 2.4)), woodMat);
    bed.position.set(0, 0.85, -1.1);
    bed.castShadow = true;
    bodyGroup.add(bed);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.65, 2.35)), darkWoodMat);
      rail.position.set(side * 1.0, 1.28, -1.1);
      bodyGroup.add(rail);

      const wheel = new THREE.Group();
      wheel.position.set(side * 1.18, 0.68, -1.15);
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.62, 0.09, 7, 14)), darkWoodMat);
      rim.rotation.y = Math.PI / 2;
      wheel.add(rim);
      const spoke1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.18, 0.08)), accentMat);
      const spoke2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, 1.18)), accentMat);
      wheel.add(spoke1, spoke2);
      root.add(wheel);
      wheels.push(wheel);

      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6)), darkWoodMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(side * 0.68, 0.95, 0.9);
      bodyGroup.add(shaft);
    }

    for (let s = 0; s < 2; s++) {
      const sack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 9, 8)), accentMat);
      sack.scale.set(1.1, 0.78, 1.2);
      sack.position.set((s - 0.5) * 0.85, 1.22, -1.75);
      bodyGroup.add(sack);
    }

    // Tamed Horned Beast in front with articulated head pivot
    const beastMat = trackMat(new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.55 }));
    const beastBody = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.55, 1.2, 6, 10)), beastMat);
    beastBody.rotation.x = Math.PI / 2;
    beastBody.position.set(0, 1.15, 1.9);
    beastBody.castShadow = true;
    bodyGroup.add(beastBody);

    beastHeadGroup = new THREE.Group();
    beastHeadGroup.position.set(0, 1.55, 2.7);
    const beastHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), beastMat);
    beastHead.position.set(0, 0, 0.15);
    beastHeadGroup.add(beastHead);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.52, 6)), accentMat);
      horn.position.set(side * 0.28, 0.3, 0.3);
      horn.rotation.set(0.5, 0, -side * 0.35);
      beastHeadGroup.add(horn);
    }
    bodyGroup.add(beastHeadGroup);

    for (const side of [-1, 1]) {
      for (const lz of [1.4, 2.45]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.95, 7)), beastMat);
        leg.position.set(side * 0.36, 0.48, lz);
        root.add(leg);
        legs.push(leg);
      }
    }
  } else if (vehicleId === 'sail_boat') {
    // Era 4: Fast Coastal Sailboat / Caravel
    seatAnchor = new THREE.Vector3(0, 0.92, -0.8);

    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.85, 4.8)), woodMat);
    hull.position.set(0, 0.42, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    const prow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.3, 1.9, 4)), darkWoodMat);
    prow.rotation.x = Math.PI / 2;
    prow.rotation.y = Math.PI / 4;
    prow.position.set(0, 0.52, 3.15);
    bodyGroup.add(prow);

    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 5.4, 8)), darkWoodMat);
    mast.position.set(0, 3.0, 0.45);
    bodyGroup.add(mast);

    const spar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 3.5, 7)), darkWoodMat);
    spar.rotation.z = Math.PI / 2;
    spar.position.set(0, 4.6, 0.55);
    bodyGroup.add(spar);

    sailMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.2, 3.1, 6, 4)),
      bannerMat
    );
    sailMesh.position.set(0, 3.05, 0.72);
    bodyGroup.add(sailMesh);

    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.95, 1.4)), darkWoodMat);
    cabin.position.set(0, 1.12, -1.55);
    bodyGroup.add(cabin);
  } else if (vehicleId === 'armored_transport') {
    // Era 4: Heavy Armored Siege Ram Wagon
    seatAnchor = new THREE.Vector3(0, 1.65, -0.2);

    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.25, 4.1)), metalMat);
    chassis.position.set(0, 1.15, 0);
    chassis.castShadow = true;
    bodyGroup.add(chassis);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.45, 2.7)), accentMat);
    roof.position.set(0, 1.95, -0.35);
    bodyGroup.add(roof);

    const ram = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 1.5, 4)), metalMat);
    ram.rotation.x = Math.PI / 2;
    ram.rotation.y = Math.PI / 4;
    ram.position.set(0, 1.05, 2.65);
    bodyGroup.add(ram);

    for (const side of [-1, 1]) {
      for (const wz of [-1.25, 1.25]) {
        const w = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 0.35, 12)), darkWoodMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(side * 1.42, 0.62, wz);
        root.add(w);
        wheels.push(w);
      }
    }

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6)), metalMat);
    pole.position.set(-0.9, 2.8, -1.7);
    bodyGroup.add(pole);
    flagMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.1, 0.6)), bannerMat);
    flagMesh.position.set(-0.35, 3.7, -1.7);
    bodyGroup.add(flagMesh);
  } else if (vehicleId === 'hover_glider') {
    // Era 5: Hover Glider / Recon Scout Skiff
    seatAnchor = new THREE.Vector3(0, 1.2, -0.1);
    const scifiTex = createSciFiPanelTexture('#e2e8f0', '#38bdf8');
    texs.push(scifiTex.map, scifiTex.bumpMap);
    const hullMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: scifiTex.map,
        bumpMap: scifiTex.bumpMap,
        bumpScale: 0.05,
        roughness: 0.28,
        metalness: 0.6,
      })
    );

    const fuselage = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.85, 2.4, 8, 12)), hullMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.scale.set(1.25, 1.0, 0.65);
    fuselage.position.set(0, 1.0, 0);
    fuselage.castShadow = true;
    bodyGroup.add(fuselage);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.16, 1.35)), hullMat);
      wing.position.set(side * 1.45, 0.95, -0.35);
      wing.rotation.y = side * -0.22;
      bodyGroup.add(wing);

      const thruster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 1.4, 10)), metalMat);
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(side * 1.45, 0.92, -0.85);
      bodyGroup.add(thruster);

      const jet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 8, 8)), glowMat);
      jet.position.set(side * 1.45, 0.92, -1.62);
      bodyGroup.add(jet);
      jetMeshes.push(jet);
    }

    hoverRingMesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.3, 0.08, 8, 22)), glowMat);
    hoverRingMesh.rotation.x = Math.PI / 2;
    hoverRingMesh.position.set(0, 0.42, 0);
    bodyGroup.add(hoverRingMesh);

    radarPod = new THREE.Group();
    radarPod.position.set(0, 1.85, -1.25);
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 7)), metalMat);
    radarPod.add(mast);
    const dish = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.25, 0.32)), glowMat);
    dish.position.y = 0.35;
    radarPod.add(dish);
    bodyGroup.add(radarPod);
  } else if (vehicleId === 'modern_tank') {
    // Era 6: Modern Main Battle Tank (sloped olive composite hull, twin track pods with road wheels, rotating turret & main cannon!)
    seatAnchor = new THREE.Vector3(0, 2.28, -0.15);
    const oliveMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4b5548', roughness: 0.62, metalness: 0.35 })
    );
    const darkArmorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2e352d', roughness: 0.58, metalness: 0.45 })
    );
    const treadMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.92, metalness: 0.2 })
    );
    const headlightMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 1.2 })
    );

    // Sloped lower & upper armored hull
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.55, 0.92, 4.75)), oliveMat);
    hull.position.set(0, 0.98, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    bodyGroup.add(hull);

    const frontGlacis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.58, 1.15)), oliveMat);
    frontGlacis.position.set(0, 0.95, 2.48);
    frontGlacis.rotation.x = 0.48;
    frontGlacis.castShadow = true;
    bodyGroup.add(frontGlacis);

    const engineDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.25, 0.16, 1.55)), darkArmorMat);
    engineDeck.position.set(0, 1.48, -1.45);
    bodyGroup.add(engineDeck);

    // Twin armored track sponsons + 5 spinning road wheels per side
    for (const side of [-1, 1]) {
      const trackShell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.88, 4.95)), treadMat);
      trackShell.position.set(side * 1.42, 0.56, 0);
      trackShell.castShadow = true;
      bodyGroup.add(trackShell);

      const sideSkirt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.52, 4.72)), darkArmorMat);
      sideSkirt.position.set(side * 1.76, 0.86, 0);
      bodyGroup.add(sideSkirt);

      for (let w = -2; w <= 2; w++) {
        const roadWheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 12)), darkArmorMat);
        roadWheel.rotation.z = Math.PI / 2;
        roadWheel.position.set(side * 1.44, 0.4, w * 0.95);
        bodyGroup.add(roadWheel);
        wheels.push(roadWheel);
      }

      const lamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.16, 0.12)), headlightMat);
      lamp.position.set(side * 1.05, 1.24, 2.52);
      bodyGroup.add(lamp);
    }

    // Turret group (reuses beastHeadGroup ref so it subtly tracks steering!)
    beastHeadGroup = new THREE.Group();
    beastHeadGroup.position.set(0, 1.5, 0.15);

    const turretCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.78, 2.55)), oliveMat);
    turretCore.position.set(0, 0.38, -0.1);
    turretCore.castShadow = true;
    beastHeadGroup.add(turretCore);

    const turretCheekL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.72, 1.15)), darkArmorMat);
    turretCheekL.position.set(-0.62, 0.38, 1.18);
    turretCheekL.rotation.y = 0.28;
    const turretCheekR = turretCheekL.clone();
    turretCheekR.position.x = 0.62;
    turretCheekR.rotation.y = -0.28;
    beastHeadGroup.add(turretCheekL, turretCheekR);

    // Main 120mm cannon barrel + fume extractor + muzzle brake
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 3.85, 12)), darkArmorMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.42, 3.05);
    barrel.castShadow = true;
    beastHeadGroup.add(barrel);

    const fumeExtractor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.68, 10)), oliveMat);
    fumeExtractor.rotation.x = Math.PI / 2;
    fumeExtractor.position.set(0, 0.42, 3.15);
    beastHeadGroup.add(fumeExtractor);

    const cupola = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.26, 10)), darkArmorMat);
    cupola.position.set(0.45, 0.88, -0.35);
    beastHeadGroup.add(cupola);

    const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.03, 2.1, 6)), metalMat);
    antenna.position.set(-0.85, 1.75, -1.15);
    beastHeadGroup.add(antenna);

    bodyGroup.add(beastHeadGroup);
  } else {
    // Era 6: Modern Speedboat / Motorboat (white & navy fiberglass V-hull, tinted wrap windshield, radar arch & twin outboards!)
    seatAnchor = new THREE.Vector3(0, 1.15, -0.35);
    const whiteHullMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22, metalness: 0.18 })
    );
    const navyStripeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.3, metalness: 0.25 })
    );
    const tintedGlassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0b1120', roughness: 0.08, metalness: 0.88 })
    );
    const seatLeatherMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.68 })
    );
    const motorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.7 })
    );

    // Main fiberglass hull + tapered bow
    const hullMain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.72, 4.15)), whiteHullMat);
    hullMain.position.set(0, 0.42, -0.2);
    hullMain.castShadow = true;
    hullMain.receiveShadow = true;
    bodyGroup.add(hullMain);

    const bowCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.48, 2.25, 4)), whiteHullMat);
    bowCone.rotation.x = Math.PI / 2;
    bowCone.rotation.y = Math.PI / 4;
    bowCone.scale.set(1.06, 1.0, 0.52);
    bowCone.position.set(0, 0.46, 2.95);
    bowCone.castShadow = true;
    bodyGroup.add(bowCone);

    // Navy racing waterline stripe on both flanks
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.22, 4.2)), navyStripeMat);
      stripe.position.set(side * 1.16, 0.46, -0.15);
      bodyGroup.add(stripe);
    }

    // Inner deck, cushioned seating & helm console
    const deckFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.92, 0.14, 3.25)), seatLeatherMat);
    deckFloor.position.set(0, 0.72, -0.4);
    bodyGroup.add(deckFloor);

    const consoleBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.62, 0.75)), whiteHullMat);
    consoleBox.position.set(0, 0.96, 0.88);
    bodyGroup.add(consoleBox);

    // Angled dark tinted wrap-around windshield
    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 0.64, 0.12)), tintedGlassMat);
    windshield.position.set(0, 1.24, 1.15);
    windshield.rotation.x = -0.58;
    bodyGroup.add(windshield);
    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.56, 0.92)), tintedGlassMat);
      sideGlass.position.set(side * 0.96, 1.18, 0.66);
      bodyGroup.add(sideGlass);
    }

    // Sleek stainless radar arch overhead
    const archTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.14, 0.34)), whiteHullMat);
    archTop.position.set(0, 2.26, -1.15);
    bodyGroup.add(archTop);
    for (const side of [-1, 1]) {
      const archLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 1.55, 0.28)), whiteHullMat);
      archLeg.position.set(side * 1.0, 1.52, -1.05);
      archLeg.rotation.x = -0.2;
      bodyGroup.add(archLeg);
    }

    // Twin black outboard motors + spinning propellers
    for (const side of [-1, 1]) {
      const engine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.88, 0.54)), motorMat);
      engine.position.set(side * 0.52, 0.74, -2.42);
      bodyGroup.add(engine);

      const prop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.09, 0.08)), metalMat);
      prop.position.set(side * 0.52, 0.22, -2.68);
      bodyGroup.add(prop);
      jetMeshes.push(prop);
    }
  }

  const update = (dt: number, elapsed: number, speed: number, steer: number) => {
    const absSpeed = Math.abs(speed);
    const speedNorm = Math.min(1.2, absSpeed / 12);
    const accel = (speed - prevSpeed) / Math.max(0.016, dt);
    prevSpeed = speed;

    // Responsive chassis banking on turns + suspension/acceleration pitch!
    const bankStrength =
      vehicleId === 'hover_glider'
        ? 0.32
        : vehicleId === 'modern_boat'
          ? 0.26
          : vehicleId === 'sail_boat'
            ? 0.22
            : vehicleId === 'modern_tank'
              ? 0.06
              : 0.14;
    const targetRoll = THREE.MathUtils.clamp(-steer * bankStrength * (0.4 + speedNorm * 0.7), -0.36, 0.36);
    const targetPitch = THREE.MathUtils.clamp(-accel * 0.014, -0.14, 0.14);
    const damp = Math.min(1, dt * 8.5);
    smoothRoll = THREE.MathUtils.lerp(smoothRoll, targetRoll, damp);
    smoothPitch = THREE.MathUtils.lerp(smoothPitch, targetPitch, damp);

    if (vehicleId === 'raft_boat' || vehicleId === 'sail_boat' || vehicleId === 'modern_boat') {
      // Lively wave buoyancy heave & planing bow lift on modern speedboat
      const planeLift = vehicleId === 'modern_boat' ? speedNorm * 0.09 : 0;
      bodyGroup.position.y = Math.sin(elapsed * 2.4) * 0.07 + Math.sin(elapsed * 4.2) * 0.03 * speedNorm + planeLift * 0.4;
      bodyGroup.rotation.x = smoothPitch + Math.sin(elapsed * 2.1) * 0.04 - speedNorm * (vehicleId === 'modern_boat' ? 0.09 : 0.04);
      bodyGroup.rotation.z = smoothRoll + Math.cos(elapsed * 1.8) * 0.045;
      if (vehicleId === 'modern_boat') {
        for (const prop of jetMeshes) {
          prop.rotation.z += dt * (8 + absSpeed * 2.6);
        }
      }
    } else if (vehicleId === 'hover_glider') {
      // Smooth levitation hover bob + aggressive wing banking
      bodyGroup.position.y = 0.12 + Math.sin(elapsed * 3.8) * 0.11;
      bodyGroup.rotation.x = smoothPitch + speedNorm * 0.06;
      bodyGroup.rotation.z = smoothRoll;
      const jetPulse = 0.82 + speedNorm * 0.65 + Math.sin(elapsed * 34) * 0.18;
      for (const jm of jetMeshes) {
        jm.scale.set(0.95, 0.95, jetPulse * 1.45);
      }
      if (hoverRingMesh) {
        const ringPulse = 1 + Math.sin(elapsed * 8) * 0.04;
        hoverRingMesh.scale.setScalar(ringPulse);
      }
      glowMat.emissiveIntensity = 1.25 + speedNorm * 0.95 + Math.sin(elapsed * 22) * 0.2;
    } else if (vehicleId === 'armored_transport' || vehicleId === 'modern_tank') {
      // Heavy armored rumble & suspension response; tank turret smoothly tracks steering
      const rumble = absSpeed > 0.5 ? Math.sin(elapsed * 22) * 0.03 * speedNorm : Math.sin(elapsed * 3.2) * 0.008;
      bodyGroup.position.y = rumble;
      bodyGroup.rotation.x = smoothPitch + Math.sin(elapsed * 14) * 0.012 * speedNorm;
      bodyGroup.rotation.z = smoothRoll;
      if (flagMesh) {
        flagMesh.rotation.y = Math.sin(elapsed * (4.5 + speedNorm * 8)) * (0.2 + speedNorm * 0.28);
      }
      if (vehicleId === 'modern_tank' && beastHeadGroup) {
        beastHeadGroup.rotation.y = THREE.MathUtils.lerp(
          beastHeadGroup.rotation.y,
          THREE.MathUtils.clamp(-steer * 0.35, -0.4, 0.4),
          damp * 0.65
        );
      }
    } else {
      // Mount + Cart gallop bounce & head turn-tracking
      const gallop = absSpeed > 0.5 ? Math.abs(Math.sin(elapsed * 11)) * 0.09 * speedNorm : Math.sin(elapsed * 2.2) * 0.015;
      bodyGroup.position.y = gallop;
      bodyGroup.rotation.x = smoothPitch + (absSpeed > 0.5 ? Math.sin(elapsed * 11) * 0.04 * speedNorm : 0);
      bodyGroup.rotation.z = smoothRoll;
      if (beastHeadGroup) {
        beastHeadGroup.rotation.y = THREE.MathUtils.lerp(
          beastHeadGroup.rotation.y,
          THREE.MathUtils.clamp(steer * 0.42, -0.45, 0.45),
          damp
        );
        beastHeadGroup.rotation.x = absSpeed > 0.5 ? Math.sin(elapsed * 11 - 0.6) * 0.18 * speedNorm : Math.sin(elapsed * 2.0) * 0.06;
      }
    }

    for (const w of wheels) {
      w.rotation.x += speed * dt * 1.45;
    }
    for (let i = 0; i < oars.length; i++) {
      const side = i === 0 ? -1 : 1;
      const stroke = absSpeed > 0.6 ? Math.sin(elapsed * 6.0) * 0.54 : Math.sin(elapsed * 1.3) * 0.07;
      oars[i].rotation.y = side * stroke;
      oars[i].rotation.z = absSpeed > 0.6 ? side * Math.cos(elapsed * 6.0) * 0.16 : 0;
    }
    for (let i = 0; i < legs.length; i++) {
      const phase = i % 2 === 0 ? 0 : Math.PI;
      legs[i].rotation.x = absSpeed > 0.5 ? Math.sin(elapsed * 11.5 + phase) * 0.62 * Math.min(1, speedNorm + 0.35) : 0;
    }
    if (sailMesh) {
      sailMesh.scale.z = 1 + Math.sin(elapsed * (3.2 + speedNorm * 4)) * (0.1 + speedNorm * 0.12);
      sailMesh.rotation.y = THREE.MathUtils.clamp(steer * 0.38, -0.48, 0.48);
    }
    if (radarPod) {
      radarPod.rotation.y = elapsed * (2.2 + speedNorm * 1.8);
    }
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return { root, seatAnchor, update, dispose };
}
