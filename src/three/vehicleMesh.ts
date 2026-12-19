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

  const wheels: THREE.Object3D[] = [];
  const oars: THREE.Object3D[] = [];
  const legs: THREE.Object3D[] = [];
  let sailMesh: THREE.Mesh | null = null;
  let radarPod: THREE.Object3D | null = null;
  let seatAnchor = new THREE.Vector3(0, 0.75, 0);

  if (vehicleId === 'raft_boat') {
    // Era 2: Wooden Raft / Rowboat with twin oars & cargo barrel
    seatAnchor = new THREE.Vector3(0, 0.52, -0.15);
    for (let i = -2; i <= 2; i++) {
      const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 3.6, 8)), woodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(i * 0.44, 0.22, 0);
      log.castShadow = true;
      root.add(log);
    }
    // Cross beams
    for (const z of [-1.1, 1.1]) {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.25, 0.14, 0.25)), darkWoodMat);
      beam.position.set(0, 0.42, z);
      root.add(beam);
    }
    // Prow guard + cargo barrel
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.65, 8)), accentMat);
    barrel.position.set(0.55, 0.76, -1.15);
    root.add(barrel);

    // Twin animated oars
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
      root.add(oar);
      oars.push(oar);
    }
  } else if (vehicleId === 'mount_cart') {
    // Era 3: Tamed Horned Pack-Beast + 2-Wheeled Cargo Cart
    seatAnchor = new THREE.Vector3(0, 1.25, -0.85);

    // Cart Bed
    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.28, 2.4)), woodMat);
    bed.position.set(0, 0.85, -1.1);
    bed.castShadow = true;
    root.add(bed);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.65, 2.35)), darkWoodMat);
      rail.position.set(side * 1.0, 1.28, -1.1);
      root.add(rail);

      // Spoked wheels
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

      // Harness shafts
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6)), darkWoodMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(side * 0.68, 0.95, 0.9);
      root.add(shaft);
    }

    // Cargo sacks in rear
    for (let s = 0; s < 2; s++) {
      const sack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 9, 8)), accentMat);
      sack.scale.set(1.1, 0.78, 1.2);
      sack.position.set((s - 0.5) * 0.85, 1.22, -1.75);
      root.add(sack);
    }

    // Tamed Horned Beast in front
    const beastMat = trackMat(new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.55 }));
    const beastBody = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.55, 1.2, 6, 10)), beastMat);
    beastBody.rotation.x = Math.PI / 2;
    beastBody.position.set(0, 1.15, 1.9);
    beastBody.castShadow = true;
    root.add(beastBody);

    const beastHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), beastMat);
    beastHead.position.set(0, 1.55, 2.85);
    root.add(beastHead);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.52, 6)), accentMat);
      horn.position.set(side * 0.28, 1.85, 3.0);
      horn.rotation.set(0.5, 0, -side * 0.35);
      root.add(horn);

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
    root.add(hull);

    const prow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.3, 1.9, 4)), darkWoodMat);
    prow.rotation.x = Math.PI / 2;
    prow.rotation.y = Math.PI / 4;
    prow.position.set(0, 0.52, 3.15);
    root.add(prow);

    // Tall Mast + Billowing Sail
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 5.4, 8)), darkWoodMat);
    mast.position.set(0, 3.0, 0.45);
    root.add(mast);

    const spar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 3.5, 7)), darkWoodMat);
    spar.rotation.z = Math.PI / 2;
    spar.position.set(0, 4.6, 0.55);
    root.add(spar);

    sailMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.2, 3.1, 6, 4)),
      bannerMat
    );
    sailMesh.position.set(0, 3.05, 0.72);
    root.add(sailMesh);

    // Stern cabin & lantern
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.95, 1.4)), darkWoodMat);
    cabin.position.set(0, 1.12, -1.55);
    root.add(cabin);
  } else if (vehicleId === 'armored_transport') {
    // Era 4: Heavy Armored Siege Ram Wagon
    seatAnchor = new THREE.Vector3(0, 1.65, -0.2);

    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.25, 4.1)), metalMat);
    chassis.position.set(0, 1.15, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.45, 2.7)), accentMat);
    roof.position.set(0, 1.95, -0.35);
    root.add(roof);

    // Heavy iron siege ram prow
    const ram = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 1.5, 4)), metalMat);
    ram.rotation.x = Math.PI / 2;
    ram.rotation.y = Math.PI / 4;
    ram.position.set(0, 1.05, 2.65);
    root.add(ram);

    // 4 heavy reinforced wheels
    for (const side of [-1, 1]) {
      for (const wz of [-1.25, 1.25]) {
        const w = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 0.35, 12)), darkWoodMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(side * 1.42, 0.62, wz);
        root.add(w);
        wheels.push(w);
      }
    }

    // Faction banner on rear
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6)), metalMat);
    pole.position.set(-0.9, 2.8, -1.7);
    root.add(pole);
    const flag = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.1, 0.6)), bannerMat);
    flag.position.set(-0.35, 3.7, -1.7);
    root.add(flag);
  } else {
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
    root.add(fuselage);

    // Sleek swept wings + glowing thruster nacelles
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.16, 1.35)), hullMat);
      wing.position.set(side * 1.45, 0.95, -0.35);
      wing.rotation.y = side * -0.22;
      root.add(wing);

      const thruster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 1.4, 10)), metalMat);
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(side * 1.45, 0.92, -0.85);
      root.add(thruster);

      const jet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 8, 8)), glowMat);
      jet.position.set(side * 1.45, 0.92, -1.62);
      root.add(jet);
    }

    // Hover pad ring underneath
    const hoverRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.3, 0.08, 8, 22)), glowMat);
    hoverRing.rotation.x = Math.PI / 2;
    hoverRing.position.set(0, 0.42, 0);
    root.add(hoverRing);

    // Rotating dorsal recon camera / scanner pod
    radarPod = new THREE.Group();
    radarPod.position.set(0, 1.85, -1.25);
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 7)), metalMat);
    radarPod.add(mast);
    const dish = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.25, 0.32)), glowMat);
    dish.position.y = 0.35;
    radarPod.add(dish);
    root.add(radarPod);
  }

  const update = (dt: number, elapsed: number, speed: number, steer: number) => {
    for (const w of wheels) {
      w.rotation.x += speed * dt * 1.45;
    }
    for (let i = 0; i < oars.length; i++) {
      const side = i === 0 ? -1 : 1;
      const stroke = Math.abs(speed) > 0.6 ? Math.sin(elapsed * 5.2) * 0.48 : Math.sin(elapsed * 1.2) * 0.06;
      oars[i].rotation.y = side * stroke;
    }
    for (let i = 0; i < legs.length; i++) {
      const phase = i % 2 === 0 ? 0 : Math.PI;
      legs[i].rotation.x = Math.abs(speed) > 0.5 ? Math.sin(elapsed * 11 + phase) * 0.55 : 0;
    }
    if (sailMesh) {
      sailMesh.scale.z = 1 + Math.sin(elapsed * 3.2) * 0.12;
      sailMesh.rotation.y = THREE.MathUtils.clamp(steer * 0.35, -0.45, 0.45);
    }
    if (radarPod) {
      radarPod.rotation.y = elapsed * 2.2;
    }
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return { root, seatAnchor, update, dispose };
}
