import * as THREE from 'three';
import type { WorldEventState } from '../core/worldEventsSystem';
import { groundHeightAt } from './terrain';

export interface WorldEventRig {
  root: THREE.Group;
  update: (ev: WorldEventState, elapsed: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Builds a lightweight, visually unmistakable 3D landmark + tall skyward light beacon
 * + live ground capture/channel ring for an active dynamic World Event.
 */
export function buildWorldEventRig(ev: WorldEventState): WorldEventRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const mainColor = new THREE.Color(ev.color);

  // 1) Tall skyward beacon beam so players can spot the event across biomes
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: mainColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 1.35, 36, 10, 1, true)), beamMat);
  beam.position.y = 18;
  root.add(beam);

  // 2) Ground outer perimeter ring + live progress fill ring
  const outerRingGeo = trackGeo(new THREE.RingGeometry(Math.max(2.2, ev.interactRadius - 0.35), ev.interactRadius, 32));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: mainColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 0.14;
  root.add(outerRing);

  const fillGeo = trackGeo(new THREE.CircleGeometry(ev.interactRadius, 28));
  fillGeo.rotateX(-Math.PI / 2);
  const fillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: mainColor,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const progressFill = new THREE.Mesh(fillGeo, fillMat);
  progressFill.position.y = 0.11;
  progressFill.scale.set(0.05, 1, 0.05);
  root.add(progressFill);

  // 3) Distinct centerpiece per event type
  const centerpiece = new THREE.Group();
  root.add(centerpiece);

  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mainColor,
      emissive: mainColor,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.35,
    })
  );
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 }));
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#d97706',
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.68,
    })
  );
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 }));

  const orbiters: THREE.Object3D[] = [];
  const caravanWheels: THREE.Object3D[] = [];
  const caravanFlags: THREE.Object3D[] = [];
  let caravanBody: THREE.Group | null = null;

  if (ev.kind === 'meteor_relic') {
    const crater = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.4, 0.42, 7, 16)), stoneMat);
    crater.rotation.x = Math.PI / 2;
    crater.position.y = 0.22;
    root.add(crater);

    const meteor = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.45, 0)), crystalMat);
    meteor.position.y = 2.0;
    centerpiece.add(meteor);

    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.42, 0)), crystalMat);
      orbiters.push(shard);
      root.add(shard);
    }
  } else if (ev.kind === 'golden_caravan') {
    // Grand Moving Golden Convoy: large gilded covered merchant wagon + front hitch yoke + rear treasure trailer!
    const canvasMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.78 }));
    const crimsonBannerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.55, side: THREE.DoubleSide })
    );
    const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.75 }));
    const lanternMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.8 })
    );

    caravanBody = new THREE.Group();
    root.add(caravanBody);

    const addSpokedWheel = (parent: THREE.Group, x: number, y: number, z: number, radius: number) => {
      const wheelGrp = new THREE.Group();
      wheelGrp.position.set(x, y, z);
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(radius, radius * 0.14, 7, 16)), ironMat);
      rim.rotation.y = Math.PI / 2;
      wheelGrp.add(rim);
      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.28, 8)), goldMat);
      hub.rotation.z = Math.PI / 2;
      wheelGrp.add(hub);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, radius * 1.88, 0.1)), woodMat);
        spoke.rotation.x = (sp / 4) * Math.PI;
        wheelGrp.add(spoke);
      }
      parent.add(wheelGrp);
      caravanWheels.push(wheelGrp);
    };

    // --- Lead Armored Merchant Wagon (local +Z is forward) ---
    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.55, 4.9)), woodMat);
    chassis.position.set(0, 1.05, 0.6);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    caravanBody.add(chassis);

    // Side cargo walls with gilded trim bands
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 1.15, 4.7)), woodMat);
      sideWall.position.set(side * 1.28, 1.85, 0.6);
      sideWall.castShadow = true;
      caravanBody.add(sideWall);

      const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.22, 4.82)), goldMat);
      trim.position.set(side * 1.28, 1.55, 0.6);
      caravanBody.add(trim);
    }

    // Driver seat & gilded prow shield at front (+Z)
    const prow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.55, 1.05, 0.28)), goldMat);
    prow.position.set(0, 1.85, 3.0);
    caravanBody.add(prow);

    // Large arched royal canvas canopy roof + 4 golden arch hoops
    const canopy = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.42, 1.42, 4.2, 12, 1, false, 0, Math.PI)),
      canvasMat
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.set(0, 2.38, 0.35);
    canopy.castShadow = true;
    caravanBody.add(canopy);

    for (const hz of [-1.45, -0.25, 0.95, 2.15]) {
      const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.46, 0.08, 6, 14, Math.PI)), goldMat);
      hoop.position.set(0, 2.38, hz);
      caravanBody.add(hoop);
    }

    // Overflowing golden chests inside the open rear/front bay
    const bigChest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 1.05, 1.25)), goldMat);
    bigChest.position.set(0, 1.82, -1.2);
    caravanBody.add(bigChest);

    // 4 tall spinning spoked wagon wheels
    addSpokedWheel(caravanBody, -1.52, 0.88, 2.1, 0.88);
    addSpokedWheel(caravanBody, 1.52, 0.88, 2.1, 0.88);
    addSpokedWheel(caravanBody, -1.52, 0.96, -0.95, 0.96);
    addSpokedWheel(caravanBody, 1.52, 0.96, -0.95, 0.96);

    // 2 front draft shafts + armored lead bumper bull-bar
    for (const side of [-1, 1]) {
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 2.2, 6)), woodMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(side * 0.72, 1.08, 4.05);
      caravanBody.add(shaft);
    }
    const leadBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.36, 0.36)), goldMat);
    leadBar.position.set(0, 1.12, 5.05);
    caravanBody.add(leadBar);

    // Corner glowing lanterns + twin tall royal crimson/gold banners!
    for (const side of [-1, 1]) {
      const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), lanternMat);
      lantern.position.set(side * 1.44, 2.55, 2.95);
      caravanBody.add(lantern);

      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 6)), goldMat);
      pole.position.set(side * 1.32, 3.8, -1.55);
      caravanBody.add(pole);

      const flag = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.45, 0.85)), crimsonBannerMat);
      flag.position.set(side * 1.32, 4.75, -2.25);
      flag.rotation.y = Math.PI / 2;
      caravanBody.add(flag);
      caravanFlags.push(flag);
    }

    // --- Hitched Trailing Treasure Cart (-Z behind main wagon) ---
    const hitchBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 6)), ironMat);
    hitchBar.rotation.x = Math.PI / 2;
    hitchBar.position.set(0, 0.95, -2.45);
    caravanBody.add(hitchBar);

    const trailerDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.45, 2.65)), woodMat);
    trailerDeck.position.set(0, 0.92, -4.4);
    trailerDeck.castShadow = true;
    caravanBody.add(trailerDeck);

    const trailerChest1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.95, 1.05)), goldMat);
    trailerChest1.position.set(-0.22, 1.62, -3.95);
    const trailerChest2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.85, 0.95)), goldMat);
    trailerChest2.position.set(0.28, 1.56, -5.0);
    caravanBody.add(trailerChest1, trailerChest2);

    addSpokedWheel(caravanBody, -1.25, 0.78, -4.4, 0.78);
    addSpokedWheel(caravanBody, 1.25, 0.78, -4.4, 0.78);

    // Floating golden crown emblem hovering above the moving caravan roof
    const crown = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.68, 0)), crystalMat);
    crown.position.y = 5.4;
    centerpiece.add(crown);
  } else if (ev.kind === 'ancient_obelisk') {
    const pillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 1.05, 5.4, 6)), stoneMat);
    pillar.position.y = 2.7;
    root.add(pillar);

    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.62, 1.35, 6)), crystalMat);
    cap.position.y = 6.0;
    centerpiece.add(cap);

    const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.65, 0.12, 8, 20)), crystalMat);
    halo.position.y = 3.6;
    centerpiece.add(halo);
    orbiters.push(halo);
  } else {
    // alpha_hunt: glowing hunter's sigil hovering over alpha's lair
    const crest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.15, 0)), goldMat);
    crest.position.y = 3.4;
    centerpiece.add(crest);
  }

  const gy = groundHeightAt(ev.x, ev.z);
  root.position.set(ev.x, gy, ev.z);

  const update = (curEv: WorldEventState, elapsed: number, _dt: number) => {
    const curGy = groundHeightAt(curEv.x, curEv.z);
    root.position.set(curEv.x, curGy, curEv.z);

    // Pulse sky beam gently
    beamMat.opacity = 0.16 + Math.sin(elapsed * 3.2) * 0.08;
    beam.rotation.y = elapsed * 0.55;

    // Spin & bob floating centerpiece icon
    centerpiece.rotation.y = elapsed * 1.15;
    centerpiece.position.y = Math.sin(elapsed * 2.6) * 0.24;

    if (curEv.kind === 'golden_caravan' && caravanBody) {
      caravanBody.rotation.y = curEv.yaw;
      // Gentle wagon suspension sway as it rolls along the island road
      caravanBody.position.y = Math.abs(Math.sin(curEv.wheelPhase * 1.4)) * 0.08;
      caravanBody.rotation.z = Math.sin(curEv.wheelPhase * 0.9) * 0.025;
      for (const w of caravanWheels) {
        w.rotation.x = curEv.wheelPhase;
      }
      for (let i = 0; i < caravanFlags.length; i++) {
        caravanFlags[i].rotation.y = Math.PI / 2 + Math.sin(elapsed * 6.5 + i * 1.4) * 0.26;
      }
    } else if (curEv.kind === 'meteor_relic') {
      for (let i = 0; i < orbiters.length; i++) {
        const a = elapsed * 1.9 + (i * Math.PI * 2) / orbiters.length;
        orbiters[i].position.set(Math.cos(a) * 2.4, 2.0 + Math.sin(elapsed * 3 + i) * 0.45, Math.sin(a) * 2.4);
        orbiters[i].rotation.y = a * 2;
      }
    } else if (curEv.kind === 'ancient_obelisk' && orbiters[0]) {
      orbiters[0].rotation.x = Math.PI / 2 + Math.sin(elapsed * 1.8) * 0.35;
      orbiters[0].rotation.y = elapsed * 1.4;
    }

    // Live capture progress circle
    const prog = Math.max(0.05, Math.min(1, curEv.progress));
    progressFill.scale.set(prog, 1, prog);
    fillMat.opacity = curEv.progress > 0.01 ? 0.34 + Math.sin(elapsed * 7) * 0.1 : 0.12;
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  };

  return { root, update, dispose };
}
