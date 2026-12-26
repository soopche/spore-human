import React from 'react';
import * as THREE from 'three';
import { EraIndex, EraSubStage, getEraDefinition } from '../core/erasCatalog';
import {
  SolidWallCollider,
  computeCircularRingLayout,
  computeInteriorRampGeometry,
  computeMainBuildingMaxHp,
  computeRampSegmentAngles,
  computeWallAndGateMaxHp,
} from '../core/wallCollision';
import {
  createCastleStoneTexture,
  createRoofTileTexture,
  createSciFiPanelTexture,
  createWoodPlankTexture,
} from './glUtils';
import { WATER_LEVEL, groundHeightAt } from './terrain';

export interface SettlementVisualOptions {
  ownerId: string;
  centerX: number;
  centerZ: number;
  eraIndex: EraIndex;
  subStage?: EraSubStage;
  primaryColor: string;
  secondaryColor: string;
  includeShorePier?: boolean;
  isSoftwareGl?: boolean;
  scale?: number;
}

export interface WallVisualEntry {
  collider: SolidWallCollider;
  mesh: THREE.Object3D;
  baseY: number;
  shakeTimer: number;
}

export interface SettlementRingSpec {
  eraIndex: EraIndex;
  subStage: EraSubStage;
  wallRadius: number;
  segmentCount: number;
  wallHeight: number;
  wallDepth: number;
  wallHp: number;
  gateHp: number;
  walkableTop: boolean;
  jumpable: boolean;
  defensePositions: number;
  rampCount: number;
  hasSpikes: boolean;
}

/**
 * Progressive circular settlement wall specs across Eras 0–5 and Sub-Stages (Level I -> Level II):
 * - Era 0 starts with a low, fragile circular brushwood wall.
 * - Upgrading a settlement to Sub-Stage II makes walls noticeably thicker, taller, and armed with defensive spikes!
 * - Each era widens the city, thickens/strengthens walls, and adds defensive firing bastions.
 * - Era 2+ walls are thick walkable ramparts with interior stairs so players can climb and shoot from above.
 */
export function getSettlementRingSpec(
  eraIndex: EraIndex,
  subStage: EraSubStage = 0
): SettlementRingSpec {
  const isUpgraded = subStage === 1;
  const heightBoost = isUpgraded ? (eraIndex === 0 ? 0.36 : eraIndex === 1 ? 0.6 : 0.7) : 0;
  const depthMult = isUpgraded ? 1.24 : 1.0;

  let base: Omit<SettlementRingSpec, 'subStage' | 'hasSpikes'>;
  switch (eraIndex) {
    case 0:
      base = {
        eraIndex: 0,
        wallRadius: 7.7,
        segmentCount: 12,
        wallHeight: 0.95,
        wallDepth: 0.46,
        wallHp: 45,
        gateHp: 40,
        walkableTop: false,
        jumpable: true,
        defensePositions: 0,
        rampCount: 0,
      };
      break;
    case 1:
      base = {
        eraIndex: 1,
        wallRadius: 9.4,
        segmentCount: 12,
        wallHeight: 1.88, // +25% taller walls from Era 1+
        wallDepth: 0.74,
        wallHp: 90,
        gateHp: 75,
        walkableTop: false,
        jumpable: true,
        defensePositions: 0,
        rampCount: 0,
      };
      break;
    case 2:
      base = {
        eraIndex: 2,
        wallRadius: 11.5,
        segmentCount: 14,
        wallHeight: 3.25, // +25% taller walkable ramparts
        wallDepth: 1.86,
        wallHp: 190,
        gateHp: 145,
        walkableTop: true,
        jumpable: false,
        defensePositions: 2,
        rampCount: 2,
      };
      break;
    case 3:
      base = {
        eraIndex: 3,
        wallRadius: 16.75, // +25% larger city circumference from Era 3+
        segmentCount: 18,
        wallHeight: 4.0,   // +25% taller fortified walls
        wallDepth: 2.38,
        wallHp: 320,
        gateHp: 240,
        walkableTop: true,
        jumpable: false,
        defensePositions: 4,
        rampCount: 3,
      };
      break;
    case 4:
      base = {
        eraIndex: 4,
        wallRadius: 18.88, // +25% larger city circumference
        segmentCount: 20,
        wallHeight: 4.69,  // +25% taller fortress walls
        wallDepth: 2.82,
        wallHp: 480,
        gateHp: 360,
        walkableTop: true,
        jumpable: false,
        defensePositions: 6,
        rampCount: 4,
      };
      break;
    case 5:
      base = {
        eraIndex: 5,
        wallRadius: 21.0,  // +25% larger metropolis circumference
        segmentCount: 22,
        wallHeight: 5.19,  // +25% taller citadel walls
        wallDepth: 3.22,
        wallHp: 680,
        gateHp: 520,
        walkableTop: true,
        jumpable: false,
        defensePositions: 8,
        rampCount: 4,
      };
      break;
    case 6:
    default:
      base = {
        eraIndex: 6,
        wallRadius: 24.0,  // Largest city in the game — Era 6 Modern Metropolis!
        segmentCount: 24,
        wallHeight: 5.8,
        wallDepth: 3.6,
        wallHp: 820,
        gateHp: 640,
        walkableTop: true,
        jumpable: false,
        defensePositions: 10,
        rampCount: 4,
      };
      break;
  }

  const hpSpec = computeWallAndGateMaxHp(eraIndex, subStage);
  return {
    ...base,
    subStage,
    wallHp: hpSpec.wallHp,
    gateHp: hpSpec.gateHp,
    wallHeight: Number((base.wallHeight + heightBoost).toFixed(2)),
    wallDepth: Number((base.wallDepth * depthMult).toFixed(2)),
    hasSpikes: isUpgraded || eraIndex >= 2,
  };
}

export interface SettlementBuildResult {
  group: THREE.Group;
  walls: SolidWallCollider[];
  damageWall: (
    wallId: string,
    dmg: number
  ) => {
    destroyed: boolean;
    isGate: boolean;
    isMainHall: boolean;
    ownerId: string;
    hpLeft: number;
    pos: THREE.Vector3;
  } | null;
  setGateOpen: (open: boolean) => void;
  syncWallVisual: (wallId: string) => void;
  update: (elapsed: number, isNight: boolean, dt?: number) => void;
  dispose: () => void;
}

// Module-level cached architectural textures so all 5 settlements share GPU memory & draw smoothly!
let cachedArchTex: {
  stone: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  darkStone: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  wood: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  scifi: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
} | null = null;

function getSharedArchTextures() {
  if (!cachedArchTex) {
    cachedArchTex = {
      stone: createCastleStoneTexture('#9ca3af', '#4b5563', '#4d7c3f'),
      darkStone: createCastleStoneTexture('#64748b', '#334155', '#3f6212'),
      wood: createWoodPlankTexture('#845634', '#472a16'),
      scifi: createSciFiPanelTexture('#cbd5e1', '#38bdf8'),
    };
  }
  return cachedArchTex;
}

export function buildSettlement3D(opts: SettlementVisualOptions): SettlementBuildResult {
  const group = new THREE.Group();
  const baseY = groundHeightAt(opts.centerX, opts.centerZ);
  const sc = opts.scale ?? 1.0;
  group.position.set(opts.centerX, baseY, opts.centerZ);
  group.scale.setScalar(sc);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const banners: { mesh: THREE.Object3D; baseRotY: number }[] = [];
  const nightEmissives: THREE.MeshStandardMaterial[] = [];
  const flameLayers: { mesh: THREE.Object3D; phase: number; baseY: number; amp: number }[] = [];
  const emberSparks: { mesh: THREE.Object3D; phase: number; ox: number; oz: number; baseY: number }[] = [];
  const wallEntries: WallVisualEntry[] = [];
  const gateMeshes: { mesh: THREE.Object3D; closedY: number; collider: SolidWallCollider }[] = [];

  let fireLight: THREE.PointLight | null = null;
  let crystalMesh: THREE.Mesh | null = null;
  let spaceportRing: THREE.Mesh | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const shared = getSharedArchTextures();
  const roofTex = createRoofTileTexture(
    `#${new THREE.Color(opts.primaryColor).lerp(new THREE.Color('#7c2d12'), 0.42).getHexString()}`
  );
  texs.push(roofTex.map, roofTex.bumpMap);

  // Textured PBR architectural materials
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shared.wood.map,
      bumpMap: shared.wood.bumpMap,
      bumpScale: 0.08,
      roughness: 0.85,
    })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6b472d',
      map: shared.wood.map,
      bumpMap: shared.wood.bumpMap,
      bumpScale: 0.1,
      roughness: 0.88,
    })
  );
  const beamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#452815', roughness: 0.88 }));
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eadbc2', roughness: 0.86 }));
  const thatchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c89643', roughness: 0.92 }));
  const darkThatchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9c6f2a', roughness: 0.94 }));
  const hideMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c89e72', roughness: 0.86 }));
  const doorDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b180c', roughness: 0.82 }));
  const earthPlazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a38255',
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const cobblePlazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b5b8bd',
      map: shared.stone.map,
      bumpMap: shared.stone.bumpMap,
      bumpScale: 0.06,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shared.stone.map,
      bumpMap: shared.stone.bumpMap,
      bumpScale: 0.12,
      roughness: 0.82,
    })
  );
  // Modern present-day materials (Era 6 — architectural concrete, asphalt, reflective tinted glass, warm floodlights)
  const modernConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78, metalness: 0.1 })
  );
  const modernDarkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.22 })
  );
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const modernGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.12, metalness: 0.82 })
  );
  const roadStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 })
  );
  const helipadYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 })
  );
  const modernBeaconRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.4 })
  );
  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shared.darkStone.map,
      bumpMap: shared.darkStone.bumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
    })
  );
  const scifiMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shared.scifi.map,
      bumpMap: shared.scifi.bumpMap,
      bumpScale: 0.06,
      roughness: 0.36,
      metalness: 0.45,
    })
  );
  const metalMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.36, metalness: 0.72 }));
  const spikeMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.82 }));
  const charMat = trackMat(new THREE.MeshStandardMaterial({ color: '#271e19', roughness: 0.95 }));
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: roofTex.map,
      bumpMap: roofTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.65,
    })
  );
  const bannerPrimaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.primaryColor),
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  const bannerSecondaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.secondaryColor),
      roughness: 0.5,
      side: THREE.DoubleSide,
    })
  );
  const fireOuterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ea580c',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    })
  );
  const fireMidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );
  const fireCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 2.2,
      roughness: 0.15,
    })
  );
  const emberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#7c2d12',
      emissive: '#ea580c',
      emissiveIntensity: 1.25,
      roughness: 0.7,
    })
  );
  const fireHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const windowGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.15,
      roughness: 0.22,
    })
  );
  const techGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  nightEmissives.push(fireOuterMat, fireMidMat, fireCoreMat, emberMat, windowGlowMat, techGlowMat);

  const era = opts.eraIndex;
  const subStage: EraSubStage = opts.subStage ?? 0;
  const subHpMult = subStage === 1 ? 1.65 : 1.0;

  const localGroundY = (lx: number, lz: number) =>
    (groundHeightAt(opts.centerX + lx * sc, opts.centerZ + lz * sc) - baseY) / sc;

  const registerStructureCollider = (
    idSuffix: string,
    lx: number,
    lz: number,
    halfW: number,
    halfD: number,
    height: number,
    yaw = 0
  ) => {
    const collider: SolidWallCollider = {
      id: `${opts.ownerId}_struct_${idSuffix}`,
      ownerId: opts.ownerId,
      centerX: opts.centerX + lx * sc,
      centerZ: opts.centerZ + lz * sc,
      halfWidth: halfW * sc,
      halfDepth: halfD * sc,
      yaw,
      hp: 9999,
      maxHp: 9999,
      isGate: false,
      isOpen: false,
      destroyed: false,
      wallHeight: height * sc,
      isStructure: true,
      eraIndex: era,
    };
    wallEntries.push({
      collider,
      mesh: group,
      baseY: 0,
      shakeTimer: 0,
    });
  };

  /**
   * Circular paved town courtyard & radial road to the West Gate (-wallR)
   * so the settlement interior looks like a real lived-in village/town/citadel!
   */
  const addTownCourtyard = (wallR: number) => {
    const plazaR = Math.max(4.4, wallR - 0.75);
    const floorMat = era === 5 ? asphaltMat : era === 6 ? scifiMat : era >= 2 ? cobblePlazaMat : earthPlazaMat;

    const mainDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(plazaR, plazaR + 0.25, 0.08, 32)), floorMat);
    mainDisc.position.y = 0.03;
    mainDisc.receiveShadow = true;
    group.add(mainDisc);

    // Inner heart circle around the central campfire/plaza
    const innerRingMat = era === 5 ? modernConcreteMat : era === 6 ? techGlowMat : era >= 2 ? darkStoneMat : stoneMat;
    const heartRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(2.15, 2.65, 24)),
      innerRingMat
    );
    heartRing.rotation.x = -Math.PI / 2;
    heartRing.position.y = 0.085;
    group.add(heartRing);

    // Main gate road leading west from center to the gate & slightly outside
    const roadLen = wallR + 2.4;
    const roadMat = era === 5 ? asphaltMat : era >= 2 ? darkStoneMat : earthPlazaMat;
    const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(roadLen, 0.09, era >= 5 ? 3.2 : 2.45)), roadMat);
    road.position.set(-roadLen * 0.5 + 0.6, 0.04, 0);
    road.receiveShadow = true;
    group.add(road);

    // Era 5 modern white dashed center-lane stripes & pedestrian crosswalk near West Gate
    if (era === 5) {
      const dashCount = Math.max(4, Math.floor(wallR / 2.6));
      for (let i = 1; i <= dashCount; i++) {
        const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.02, 0.16)), roadStripeMat);
        dash.position.set(-i * 2.4 + 0.4, 0.095, 0);
        group.add(dash);
      }
      for (let c = -2; c <= 2; c++) {
        const zebra = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.02, 0.28)), roadStripeMat);
        zebra.position.set(-wallR + 3.2, 0.096, c * 0.54);
        group.add(zebra);
      }
    }

    // Decorative roadside curb stones in Era 2–4
    if (era >= 2 && era <= 4) {
      const steps = Math.max(3, Math.floor(wallR / 2.2));
      for (let i = 1; i <= steps; i++) {
        const rx = -i * 1.9;
        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.24)), stoneMat);
          curb.position.set(rx, 0.09, side * 1.32);
          group.add(curb);
        }
      }
    }
  };

  /**
   * Unmistakable, bright, richly detailed campfire / hearth centerpiece:
   * Stone hearth ring, charred crossed logs, glowing ember bed, multi-layer animated 3D flames,
   * rising ember sparks, ground firelight glow halo, plus cooking tripod/brazier & wooden benches!
   */
  const addDetailedCampfire = (lx: number, lz: number, style: 'campfire' | 'brazier' = 'campfire') => {
    const gy = localGroundY(lx, lz);
    const hearth = new THREE.Group();
    hearth.position.set(lx, gy, lz);

    if (style === 'campfire') {
      // Soft ground warm glow halo
      const halo = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(2.4, 20)), fireHaloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.09;
      hearth.add(halo);

      // Dark ash & glowing hot ember mound
      const ashPit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.18, 1.32, 0.14, 14)), charMat);
      ashPit.position.y = 0.08;
      ashPit.receiveShadow = true;
      hearth.add(ashPit);

      const emberBed = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.82, 0.95, 0.18, 12)), emberMat);
      emberBed.position.y = 0.12;
      hearth.add(emberBed);

      // 12 sculpted river stones forming a prominent hearth ring
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const st = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.04, 0)),
          i % 2 === 0 ? stoneMat : darkStoneMat
        );
        st.scale.set(1.1, 0.72, 0.95);
        st.position.set(Math.cos(a) * 1.18, 0.2, Math.sin(a) * 1.18);
        st.rotation.set(i * 0.4, a, i * 0.25);
        st.castShadow = true;
        hearth.add(st);
      }

      // 5 crisscrossed charred firewood logs stacked in a teepee/star pattern
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.2;
        const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 1.55, 7)), i % 2 === 0 ? darkWoodMat : charMat);
        log.position.set(Math.cos(a) * 0.28, 0.34, Math.sin(a) * 0.28);
        log.rotation.set(Math.cos(a) * 0.95, a, Math.sin(a) * 0.95);
        log.castShadow = true;
        hearth.add(log);
      }

      // Cooking tripod & iron cauldron suspended over the flames
      const tripodH = 2.05;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.45;
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.075, tripodH, 6)), beamMat);
        leg.position.set(Math.cos(a) * 0.62, tripodH * 0.44, Math.sin(a) * 0.62);
        leg.rotation.set(Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42);
        hearth.add(leg);
      }
      const chain = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 5)), metalMat);
      chain.position.y = 1.48;
      hearth.add(chain);
      const cauldron = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 8)), metalMat);
      cauldron.scale.set(1.05, 0.82, 1.05);
      cauldron.position.y = 1.06;
      hearth.add(cauldron);

      // Two cozy log benches beside the campfire
      for (const side of [-1, 1]) {
        const bench = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 1.65, 7)), woodMat);
        bench.rotation.z = Math.PI / 2;
        bench.rotation.y = side * 0.35;
        bench.position.set(0.35, 0.22, side * 2.15);
        bench.castShadow = true;
        hearth.add(bench);
      }
    } else {
      // Grand medieval stone brazier monument for Era 3–4 town squares
      const halo = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(2.6, 20)), fireHaloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.11;
      hearth.add(halo);

      const stepBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.55, 1.75, 0.28, 8)), darkStoneMat);
      stepBase.position.y = 0.14;
      stepBase.receiveShadow = true;
      hearth.add(stepBase);

      const pedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.92, 1.12, 0.95, 8)), stoneMat);
      pedestal.position.y = 0.72;
      pedestal.castShadow = true;
      hearth.add(pedestal);

      const bowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.12, 0.72, 0.45, 8)), metalMat);
      bowl.position.y = 1.32;
      bowl.castShadow = true;
      hearth.add(bowl);

      const coals = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 0.8, 0.2, 10)), emberMat);
      coals.position.y = 1.48;
      hearth.add(coals);
    }

    const flameOriginY = style === 'campfire' ? 0.45 : 1.58;

    // 3-layer sculpted vibrant flame tongues (outer crimson-orange, mid bright amber, hot yellow core)
    const outerFlame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.68, 1.75, 8)), fireOuterMat);
    outerFlame.position.y = flameOriginY + 0.65;
    hearth.add(outerFlame);
    flameLayers.push({ mesh: outerFlame, phase: 0, baseY: outerFlame.position.y, amp: 0.16 });

    const sideFlameL = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.42, 1.25, 7)), fireMidMat);
    sideFlameL.position.set(-0.28, flameOriginY + 0.48, 0.16);
    sideFlameL.rotation.z = 0.22;
    hearth.add(sideFlameL);
    flameLayers.push({ mesh: sideFlameL, phase: 1.9, baseY: sideFlameL.position.y, amp: 0.2 });

    const sideFlameR = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.4, 1.18, 7)), fireMidMat);
    sideFlameR.position.set(0.26, flameOriginY + 0.45, -0.18);
    sideFlameR.rotation.z = -0.2;
    hearth.add(sideFlameR);
    flameLayers.push({ mesh: sideFlameR, phase: 3.7, baseY: sideFlameR.position.y, amp: 0.19 });

    const innerCore = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.36, 1.15, 7)), fireCoreMat);
    innerCore.position.y = flameOriginY + 0.46;
    hearth.add(innerCore);
    flameLayers.push({ mesh: innerCore, phase: 5.1, baseY: innerCore.position.y, amp: 0.14 });

    // 4 animated rising glowing ember sparks
    for (let e = 0; e < 4; e++) {
      const spark = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), fireCoreMat);
      const a = (e / 4) * Math.PI * 2;
      spark.position.set(Math.cos(a) * 0.3, flameOriginY + 1.2, Math.sin(a) * 0.3);
      hearth.add(spark);
      emberSparks.push({
        mesh: spark,
        phase: e * 1.65,
        ox: Math.cos(a) * 0.34,
        oz: Math.sin(a) * 0.34,
        baseY: flameOriginY + 0.9,
      });
    }

    group.add(hearth);

    // Very compact hearth collider so creatures move freely around the town square
    registerStructureCollider(`hearth_${Math.round(lx)}_${Math.round(lz)}`, lx, lz, 0.56, 0.56, 1.5);

    if (!opts.isSoftwareGl && !fireLight) {
      fireLight = new THREE.PointLight('#fb923c', 3.4, 34, 1.35);
      fireLight.position.set(lx, gy + flameOriginY + 1.8, lz);
      group.add(fireLight);
    }
  };

  /**
   * Compact, well-proportioned heraldic flagpole with a neat vertical pennant (no huge flat red slabs!)
   */
  const addFlag = (lx: number, lz: number, height: number, useSecondary = false) => {
    const gy = localGroundY(lx, lz);
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.085, height, 7)), beamMat);
    pole.position.set(lx, gy + height * 0.5, lz);
    pole.castShadow = true;
    group.add(pole);

    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 7, 6)), metalMat);
    finial.position.set(lx, gy + height + 0.06, lz);
    group.add(finial);

    // Horizontal crossbar + neat tapered cloth pennant hanging cleanly
    const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 6)), beamMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(lx + 0.34, gy + height - 0.25, lz);
    group.add(bar);

    const cloth = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.68, 1.12, 3, 2)),
      useSecondary ? bannerSecondaryMat : bannerPrimaryMat
    );
    cloth.position.set(lx + 0.36, gy + height - 0.84, lz);
    group.add(cloth);
    banners.push({ mesh: cloth, baseRotY: 0 });
  };

  /**
   * Architectural Era-Appropriate Houses (replaces primitive cylinder+cone huts!):
   * Every house faces the courtyard center, has foundations, framed walls, recessed doors,
   * glowing windows, overhanging roofs, chimneys/props, AND registers a solid collider so mobs never clip in!
   */
  const addHouse = (
    lx: number,
    lz: number,
    size: number,
    wallH: number,
    style: 'tribal' | 'medieval_wood' | 'medieval_stone' | 'scifi' | 'modern'
  ) => {
    const gy = localGroundY(lx, lz);
    const yawToCenter = Math.atan2(-lx, -lz); // Local +Z faces toward (0,0) courtyard center!
    const house = new THREE.Group();
    house.position.set(lx, gy, lz);
    house.rotation.y = yawToCenter;

    if (style === 'tribal') {
      // Raised river-stone foundation ring
      const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(size * 1.06, size * 1.14, 0.26, 10)), darkStoneMat);
      plinth.position.y = 0.13;
      plinth.receiveShadow = true;
      house.add(plinth);

      // Textured timber-and-hide circular wall
      const wall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(size * 0.94, size, wallH, 10)), hideMat);
      wall.position.y = 0.24 + wallH * 0.5;
      wall.castShadow = true;
      wall.receiveShadow = true;
      house.add(wall);

      // 8 structural timber wall posts + horizontal woven timber band
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, wallH + 0.18, 6)), darkWoodMat);
        post.position.set(Math.cos(a) * (size * 0.96), 0.24 + wallH * 0.5, Math.sin(a) * (size * 0.96));
        house.add(post);
      }
      const belt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(size * 0.97, 0.065, 6, 16)), beamMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.24 + wallH * 0.58;
      house.add(belt);

      // Framed recessed doorway facing courtyard (+Z) with warm interior hearth light
      const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, wallH * 0.72, 0.28)), beamMat);
      doorFrame.position.set(0, 0.24 + wallH * 0.36, size * 0.92);
      house.add(doorFrame);
      const doorVoid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, wallH * 0.62, 0.32)), doorDarkMat);
      doorVoid.position.set(0, 0.24 + wallH * 0.31, size * 0.94);
      house.add(doorVoid);
      const porchCanopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.12, 0.65)), darkWoodMat);
      porchCanopy.position.set(0, 0.24 + wallH * 0.78, size * 1.12);
      porchCanopy.rotation.x = 0.22;
      house.add(porchCanopy);

      // Warm side lantern hung by the entrance
      const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 7, 6)), windowGlowMat);
      lantern.position.set(0.56, 0.24 + wallH * 0.65, size * 1.12);
      house.add(lantern);

      // Layered ribbed conical thatch roof with eaves + top wooden finial
      const roofLower = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(size * 1.4, wallH * 0.75, 10)), thatchMat);
      roofLower.position.y = 0.24 + wallH + wallH * 0.3;
      roofLower.castShadow = true;
      house.add(roofLower);

      const roofCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(size * 0.82, wallH * 0.56, 10)), darkThatchMat);
      roofCap.position.y = 0.24 + wallH + wallH * 0.62;
      house.add(roofCap);

      const finial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.08, 0.75, 6)), beamMat);
      finial.position.y = 0.24 + wallH + wallH * 0.95;
      house.add(finial);

      // Decorative stacked firewood logs on the side
      for (let l = 0; l < 3; l++) {
        const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.1, 0.82, 6)), darkWoodMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(size * 1.12, 0.18 + (l === 2 ? 0.14 : 0), (l === 2 ? 0 : (l - 0.5) * 0.2));
        house.add(log);
      }

      registerStructureCollider(`hut_${Math.round(lx)}_${Math.round(lz)}`, lx, lz, size * 0.52, size * 0.52, wallH + 1.1, yawToCenter);
    } else if (style === 'medieval_wood' || style === 'medieval_stone') {
      const w = size * 1.75;
      const d = size * 1.55;
      const isStone = style === 'medieval_stone';

      // Dressed stone foundation plinth
      const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.28, 0.38, d + 0.28)), darkStoneMat);
      plinth.position.y = 0.19;
      plinth.receiveShadow = true;
      house.add(plinth);

      // Main architectural wall body (plaster Tudor or dressed ashlar stone)
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, wallH, d)), isStone ? stoneMat : plasterMat);
      body.position.y = 0.38 + wallH * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      house.add(body);

      // Corner structural timber pillars / stone quoins
      const trimMat = isStone ? darkStoneMat : beamMat;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const corner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, wallH + 0.08, 0.24)), trimMat);
          corner.position.set(sx * (w * 0.5), 0.38 + wallH * 0.5, sz * (d * 0.5));
          house.add(corner);
        }
      }
      // Horizontal cornice & mid-belt timbers
      const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.18, 0.16, d + 0.18)), trimMat);
      cornice.position.y = 0.38 + wallH;
      house.add(cornice);
      if (!isStone) {
        const midBelt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.08, 0.13, d + 0.08)), beamMat);
        midBelt.position.y = 0.38 + wallH * 0.52;
        house.add(midBelt);
      }

      // Recessed heavy timber doorway + porch step + overhanging timber awning facing +Z
      const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, wallH * 0.68, 0.22)), trimMat);
      doorFrame.position.set(0, 0.38 + wallH * 0.34, d * 0.5 + 0.04);
      house.add(doorFrame);
      const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, wallH * 0.6, 0.24)), doorDarkMat);
      doorLeaf.position.set(0, 0.38 + wallH * 0.3, d * 0.5 + 0.06);
      house.add(doorLeaf);
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.18, 0.56)), stoneMat);
      step.position.set(0, 0.12, d * 0.5 + 0.32);
      house.add(step);
      const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.12, 0.7)), roofMat);
      awning.position.set(0, 0.38 + wallH * 0.72, d * 0.5 + 0.34);
      awning.rotation.x = 0.28;
      house.add(awning);

      // Warm glowing mullioned windows on front-flanks & side walls!
      const addWindow = (wx: number, wy: number, wz: number, rotY: number) => {
        const winG = new THREE.Group();
        winG.position.set(wx, wy, wz);
        winG.rotation.y = rotY;
        const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.58, 0.09)), windowGlowMat);
        const frameH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.08, 0.13)), trimMat);
        const frameV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.68, 0.13)), trimMat);
        const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.1, 0.18)), trimMat);
        sill.position.y = -0.32;
        winG.add(pane, frameH, frameV, sill);
        house.add(winG);
      };
      addWindow(w * 0.5 + 0.03, 0.38 + wallH * 0.56, 0, Math.PI / 2);
      addWindow(-w * 0.5 - 0.03, 0.38 + wallH * 0.56, 0, -Math.PI / 2);
      addWindow(0, 0.38 + wallH * 0.56, -d * 0.5 - 0.03, Math.PI);
      if (w >= 2.5) {
        addWindow(-w * 0.32, 0.38 + wallH * 0.56, d * 0.5 + 0.03, 0);
        addWindow(w * 0.32, 0.38 + wallH * 0.56, d * 0.5 + 0.03, 0);
      }

      // Pitched gabled roof (3-sided triangular prism extrusion via CylinderGeometry(3)!) with overhanging eaves
      const roofH = Math.max(1.05, wallH * 0.62);
      const roofRadius = Math.hypot(d * 0.58, roofH * 0.62);
      const roofPrism = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(roofRadius, roofRadius, w + 0.52, 3)),
        roofMat
      );
      roofPrism.rotation.z = Math.PI / 2;
      roofPrism.rotation.x = Math.PI / 2;
      roofPrism.scale.set(1.05, 1.0, 0.92);
      roofPrism.position.y = 0.38 + wallH + roofH * 0.34;
      roofPrism.castShadow = true;
      house.add(roofPrism);

      // Wooden ridge beam along peak
      const ridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.64, 0.16, 0.18)), beamMat);
      ridge.position.y = 0.38 + wallH + roofH * 0.92;
      house.add(ridge);

      // Stone chimney rising through roof
      const chimney = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, roofH + 0.72, 0.46)), darkStoneMat);
      chimney.position.set(w * 0.28, 0.38 + wallH + roofH * 0.58, -d * 0.18);
      chimney.castShadow = true;
      house.add(chimney);

      registerStructureCollider(
        `house_${Math.round(lx)}_${Math.round(lz)}`,
        lx,
        lz,
        w * 0.3,
        d * 0.3,
        wallH + roofH,
        yawToCenter
      );
    } else if (style === 'modern') {
      // Era 6 present-day concrete & reflective glass office/apartment mid-rise
      const w = size * 1.85;
      const d = size * 1.65;
      const lobby = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.24, 0.45, d + 0.24)), modernDarkConcreteMat);
      lobby.position.y = 0.22;
      lobby.receiveShadow = true;
      house.add(lobby);

      const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, wallH, d)), modernConcreteMat);
      core.position.y = 0.45 + wallH * 0.5;
      core.castShadow = true;
      core.receiveShadow = true;
      house.add(core);

      // Horizontal dark reflective glass window strips across floors
      const floors = Math.max(2, Math.floor(wallH / 1.35));
      for (let f = 0; f < floors; f++) {
        const fy = 0.95 + f * (wallH / floors) * 0.88;
        const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.08, 0.62, d + 0.08)), modernGlassMat);
        glassBand.position.y = fy;
        house.add(glassBand);
      }

      // Flat rooftop parapet + AC/ventilation unit + communication mast
      const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.2, 0.24, d + 0.2)), modernDarkConcreteMat);
      roofCap.position.y = 0.45 + wallH + 0.12;
      house.add(roofCap);

      const hvac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.36, 0.48, d * 0.34)), metalMat);
      hvac.position.set(w * 0.18, 0.45 + wallH + 0.44, -d * 0.12);
      house.add(hvac);

      // Warm entrance canopy on ground floor
      const entryDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.35, 0.16)), modernGlassMat);
      entryDoor.position.set(0, 1.05, d * 0.5 + 0.05);
      house.add(entryDoor);

      registerStructureCollider(
        `modern_${Math.round(lx)}_${Math.round(lz)}`,
        lx,
        lz,
        w * 0.32,
        d * 0.32,
        wallH + 0.8,
        yawToCenter
      );
    } else {
      // Era 5 futuristic sci-fi habitat tower
      const w = size * 1.65;
      const basePod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.24, 0.35, w + 0.24)), darkStoneMat);
      basePod.position.y = 0.18;
      house.add(basePod);

      const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, wallH, w)), scifiMat);
      core.position.y = 0.35 + wallH * 0.5;
      core.castShadow = true;
      house.add(core);

      const windowBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.08, 0.42, w + 0.08)), techGlowMat);
      windowBand.position.y = 0.35 + wallH * 0.68;
      house.add(windowBand);

      const domeCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(w * 0.42, w * 0.62, 0.65, 8)), metalMat);
      domeCap.position.y = 0.35 + wallH + 0.32;
      house.add(domeCap);

      registerStructureCollider(
        `scifi_${Math.round(lx)}_${Math.round(lz)}`,
        lx,
        lz,
        w * 0.3,
        w * 0.3,
        wallH + 1.0,
        yawToCenter
      );
    }

    group.add(house);
  };

  /**
   * Registers a solid breakable wall or gate segment with matching world-space OBB collider.
   * - Upgraded Level II walls (subStage === 1) are taller, thicker, and bristle with defensive outward spikes!
   * - Era 2+ walkable ramparts feature a flat top walkway + crenellations + outward defensive spikes!
   */
  const registerSolidWall = (
    idSuffix: string,
    lx: number,
    lz: number,
    width: number,
    height: number,
    depth: number,
    yaw: number,
    hp: number,
    mat: THREE.Material,
    isGate: boolean,
    crenellated = false,
    jumpable = false,
    walkableTop = false,
    hasSpikes = false
  ) => {
    const scaledHp = Math.round(hp * subHpMult);
    const gy = localGroundY(lx, lz);
    const holder = new THREE.Group();
    holder.position.set(lx, gy + height * 0.5, lz);
    holder.rotation.y = yaw;

    // Clone material per wall segment so damage tint doesn't darken unbroken neighbors
    const segMat = trackMat((mat as THREE.MeshStandardMaterial).clone());
    const mainMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, height, depth)), segMat);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    holder.add(mainMesh);

    // Defensive outward spikes along the outer (+Z) wall face & battlements!
    if (hasSpikes && !isGate) {
      const spikeMat = era === 6 ? techGlowMat : era >= 3 ? spikeMetalMat : darkWoodMat;
      const tipMat = era === 6 ? techGlowMat : era >= 2 ? spikeMetalMat : beamMat;
      const spikeCount = Math.max(3, Math.floor(width / (subStage === 1 ? 0.78 : 1.05)));
      const spikeLen = subStage === 1 ? 0.88 : 0.66;
      const spikeRad = subStage === 1 ? 0.1 : 0.085;

      // Outward-angled lower/mid chevaux-de-frise defense spikes protruding along local +Z
      for (let sIdx = 0; sIdx < spikeCount; sIdx++) {
        const sx = -width * 0.42 + (sIdx / Math.max(1, spikeCount - 1)) * width * 0.84;
        const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(spikeRad, spikeLen, 6)), spikeMat);
        spike.position.set(sx, -height * 0.15, depth * 0.5 + spikeLen * 0.34);
        spike.rotation.x = Math.PI * 0.36; // Angled forward & slightly upward
        spike.castShadow = true;
        holder.add(spike);

        // Upper row of outward defensive spikes on upgraded (Sub-Stage II) or high-era walls!
        if (subStage === 1 || era >= 3) {
          const hiSpike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(spikeRad * 0.88, spikeLen * 0.88, 6)), tipMat);
          hiSpike.position.set(sx, height * 0.32, depth * 0.5 + spikeLen * 0.32);
          hiSpike.rotation.x = Math.PI * 0.42;
          holder.add(hiSpike);
        }
      }
    }

    if (walkableTop && !isGate) {
      // Clear flat fighting deck planking/flagstone on top of the thick wall
      const deckMat = era === 5 ? modernDarkConcreteMat : era === 6 ? scifiMat : era >= 3 ? darkStoneMat : darkWoodMat;
      const deck = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width + 0.08, 0.14, depth * 0.86)),
        deckMat
      );
      deck.position.set(0, height * 0.5 + 0.04, -depth * 0.05);
      deck.receiveShadow = true;
      holder.add(deck);

      // Outer parapet breastwork along local +Z (outward) so defenders can shoot over safely!
      const breastwork = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width + 0.06, 0.46, Math.max(0.26, depth * 0.18))),
        era === 6 ? techGlowMat : era === 5 ? modernDarkConcreteMat : segMat
      );
      breastwork.position.set(0, height * 0.5 + 0.25, depth * 0.41);
      breastwork.castShadow = true;
      holder.add(breastwork);

      if (crenellated) {
        const merlonCount = Math.max(3, Math.floor(width / 1.35));
        for (let m = 0; m < merlonCount; m++) {
          const mx = -width * 0.42 + (m / Math.max(1, merlonCount - 1)) * width * 0.84;
          const merlon = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.58, 0.48, Math.max(0.28, depth * 0.19))),
            segMat
          );
          merlon.position.set(mx, height * 0.5 + 0.66, depth * 0.41);
          holder.add(merlon);
          // Upgraded parapet crown spikes atop merlons
          if (subStage === 1) {
            const crownSpike = new THREE.Mesh(
              trackGeo(new THREE.ConeGeometry(0.075, 0.42, 6)),
              era === 6 ? techGlowMat : spikeMetalMat
            );
            crownSpike.position.set(mx, height * 0.5 + 1.08, depth * 0.41);
            holder.add(crownSpike);
          }
        }
      } else if (hasSpikes) {
        // Sharpened palisade tips along outer parapet edge (keeps inner walkway clear!)
        const topStakeCount = Math.max(4, Math.floor(width / 0.85));
        for (let sIdx = 0; sIdx < topStakeCount; sIdx++) {
          const sx = -width * 0.44 + (sIdx / Math.max(1, topStakeCount - 1)) * width * 0.88;
          const tip = new THREE.Mesh(
            trackGeo(new THREE.ConeGeometry(0.11, 0.52, 6)),
            era === 6 ? techGlowMat : subStage === 1 || era === 5 ? spikeMetalMat : darkWoodMat
          );
          tip.position.set(sx, height * 0.5 + 0.68, depth * 0.41);
          holder.add(tip);
        }
      }
    } else if (!isGate) {
      // Sharpened stakes along the top of Era 0–1 low palisades (even taller on Sub-Stage II!)
      const stakeCount = Math.max(4, Math.floor(width / 0.72));
      for (let sIdx = 0; sIdx < stakeCount; sIdx++) {
        const sx = -width * 0.44 + (sIdx / Math.max(1, stakeCount - 1)) * width * 0.88;
        const stakeH = subStage === 1 ? 0.56 : 0.34;
        const stake = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.12, stakeH, 6)),
          subStage === 1 && era >= 1 ? spikeMetalMat : darkWoodMat
        );
        stake.position.set(sx, height * 0.5 + stakeH * 0.44, 0);
        holder.add(stake);
      }
    }

    if (isGate) {
      // Heavy iron/timber portcullis cross-bars & vertical spikes for clear siege readability
      const bar1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width * 0.92, 0.22, depth + 0.14)), era >= 3 ? metalMat : beamMat);
      bar1.position.y = height * 0.22;
      const bar2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width * 0.92, 0.22, depth + 0.14)), era >= 3 ? metalMat : beamMat);
      bar2.position.y = -height * 0.22;
      holder.add(bar1, bar2);

      for (let b = -2; b <= 2; b++) {
        const vBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, height * 0.9, 6)), era >= 3 ? metalMat : beamMat);
        vBar.position.set(b * (width * 0.17), 0, 0);
        holder.add(vBar);
      }
    }

    group.add(holder);

    const collider: SolidWallCollider = {
      id: `${opts.ownerId}_${idSuffix}`,
      ownerId: opts.ownerId,
      centerX: opts.centerX + lx * sc,
      centerZ: opts.centerZ + lz * sc,
      // Generous overlap so circular corners NEVER allow squeezing through!
      halfWidth: (width * 0.54 + (isGate ? 0.12 : 0.22)) * sc,
      halfDepth: (depth * 0.52 + 0.22) * sc,
      yaw,
      hp: scaledHp,
      maxHp: scaledHp,
      isGate,
      isOpen: false,
      destroyed: false,
      wallHeight: height * sc,
      jumpable,
      walkableTop: walkableTop && !isGate,
      eraIndex: era,
      hasSpikes: hasSpikes && !isGate,
    };

    const entry: WallVisualEntry = {
      collider,
      mesh: holder,
      baseY: holder.position.y,
      shakeTimer: 0,
    };
    wallEntries.push(entry);
    if (isGate) {
      gateMeshes.push({ mesh: holder, closedY: holder.position.y, collider });
    }
  };

  /**
   * Adds a clearly visible interior staircase/ramp leading smoothly from courtyard ground
   * up onto the walkable Era 2+ rampart deck!
   */
  const registerInteriorRamp = (
    idSuffix: string,
    wallRadius: number,
    angle: number,
    wallHeight: number,
    wallDepth: number,
    rampMat: THREE.Material
  ) => {
    const { rampLen, rampWidth, lx, lz, yaw } = computeInteriorRampGeometry(
      wallRadius,
      wallHeight,
      wallDepth,
      angle
    );
    const gy = localGroundY(lx, lz);

    const stairHolder = new THREE.Group();
    stairHolder.position.set(lx, gy, lz);
    stairHolder.rotation.y = yaw;

    const stepCount = 8;
    const climbLen = Math.max(2.4, rampLen - 1.05);
    const stepDepth = climbLen / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const frac = (s + 1) / stepCount;
      const sh = wallHeight * frac;
      const stepMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(rampWidth, sh, stepDepth + 0.08)),
        rampMat
      );
      stepMesh.position.set(0, sh * 0.5, -rampLen * 0.5 + stepDepth * (s + 0.5));
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      stairHolder.add(stepMesh);
    }

    // Solid flush top landing bridging seamlessly into the rampart walkway deck
    const topLanding = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rampWidth + 0.16, wallHeight, 1.15)),
      rampMat
    );
    topLanding.position.set(0, wallHeight * 0.5, rampLen * 0.5 - 0.52);
    topLanding.castShadow = true;
    topLanding.receiveShadow = true;
    stairHolder.add(topLanding);

    const slopeAngle = Math.atan2(wallHeight, climbLen);
    const railLen = Math.hypot(climbLen, wallHeight);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.22, railLen)),
        era === 6 ? techGlowMat : era === 5 ? modernDarkConcreteMat : era >= 3 ? darkStoneMat : beamMat
      );
      rail.position.set(side * (rampWidth * 0.48), wallHeight * 0.5 + 0.42, -0.48);
      rail.rotation.x = -slopeAngle;
      stairHolder.add(rail);
    }

    group.add(stairHolder);

    const collider: SolidWallCollider = {
      id: `${opts.ownerId}_${idSuffix}`,
      ownerId: opts.ownerId,
      centerX: opts.centerX + lx * sc,
      centerZ: opts.centerZ + lz * sc,
      halfWidth: (rampWidth * 0.54) * sc,
      halfDepth: (rampLen * 0.5 + 0.25) * sc,
      yaw,
      hp: 9999,
      maxHp: 9999,
      isGate: false,
      isOpen: false,
      destroyed: false,
      wallHeight: wallHeight * sc,
      walkableTop: false,
      isRamp: true,
    };

    wallEntries.push({
      collider,
      mesh: stairHolder,
      baseY: stairHolder.position.y,
      shakeTimer: 0,
    });
  };

  /**
   * Adds an elevated outward-facing defensive bastion / firing platform on the circular wall ring.
   */
  const registerDefenseBastion = (
    idSuffix: string,
    wallRadius: number,
    angle: number,
    wallHeight: number,
    wallDepth: number,
    idx: number
  ) => {
    const platW = era === 6 ? 3.8 : era === 5 ? 3.4 : era >= 4 ? 3.1 : era >= 3 ? 2.75 : 2.35;
    const platD = era === 6 ? 3.4 : era === 5 ? 3.1 : era >= 4 ? 2.85 : era >= 3 ? 2.55 : 2.2;
    const radialPos = wallRadius + wallDepth * 0.16;
    const lx = Math.cos(angle) * radialPos;
    const lz = Math.sin(angle) * radialPos;
    const yaw = -angle + Math.PI / 2;
    const gy = localGroundY(lx, lz);
    const baseMat = era === 5 ? modernConcreteMat : era === 6 ? scifiMat : era >= 4 ? stoneMat : era >= 3 ? darkStoneMat : darkWoodMat;

    const bastion = new THREE.Group();
    bastion.position.set(lx, gy, lz);
    bastion.rotation.y = yaw;

    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(platW, wallHeight, platD)), baseMat);
    base.position.y = wallHeight * 0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    bastion.add(base);

    const deck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(platW + 0.16, 0.16, platD + 0.16)),
      era === 5 ? modernDarkConcreteMat : era === 6 ? darkStoneMat : era >= 3 ? stoneMat : woodMat
    );
    deck.position.y = wallHeight + 0.05;
    deck.receiveShadow = true;
    bastion.add(deck);

    const wallShieldMat = era === 5 ? modernDarkConcreteMat : era === 6 ? techGlowMat : era >= 3 ? stoneMat : woodMat;
    const frontRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(platW + 0.12, 0.65, 0.24)), wallShieldMat);
    frontRail.position.set(0, wallHeight + 0.36, platD * 0.46);
    bastion.add(frontRail);
    for (const side of [-1, 1]) {
      const sideRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.65, platD * 0.85)), wallShieldMat);
      sideRail.position.set(side * (platW * 0.46), wallHeight + 0.36, platD * 0.05);
      bastion.add(sideRail);
    }

    if (era === 5) {
      // Modern watchtower floodlight pole (crisp warm LED beam, steel mast)
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 2.2, 8)), metalMat);
      pole.position.set(0, wallHeight + 1.1, platD * 0.35);
      bastion.add(pole);
      const lampHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.24, 0.28)), windowGlowMat);
      lampHead.position.set(0, wallHeight + 2.22, platD * 0.38);
      bastion.add(lampHead);
    } else if (era === 6) {
      const turret = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.42, 0)), techGlowMat);
      turret.position.set(0, wallHeight + 1.15, platD * 0.36);
      bastion.add(turret);
    } else if (era >= 4) {
      const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 8, 8)), windowGlowMat);
      lantern.position.set(0, wallHeight + 1.25, platD * 0.36);
      bastion.add(lantern);
      const hanging = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.76, 1.55)),
        idx % 2 === 0 ? bannerPrimaryMat : bannerSecondaryMat
      );
      hanging.position.set(0, wallHeight * 0.62, platD * 0.53);
      bastion.add(hanging);
      banners.push({ mesh: hanging, baseRotY: 0 });
    } else if (era >= 3) {
      const brazier = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 8, 6)), fireMidMat);
      brazier.position.set(0, wallHeight + 0.92, platD * 0.38);
      bastion.add(brazier);
    } else {
      const postL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.3, 6)), beamMat);
      postL.position.set(-platW * 0.42, wallHeight + 0.65, platD * 0.42);
      const postR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.3, 6)), beamMat);
      postR.position.set(platW * 0.42, wallHeight + 0.65, platD * 0.42);
      bastion.add(postL, postR);
    }

    group.add(bastion);

    const collider: SolidWallCollider = {
      id: `${opts.ownerId}_${idSuffix}`,
      ownerId: opts.ownerId,
      centerX: opts.centerX + lx * sc,
      centerZ: opts.centerZ + lz * sc,
      halfWidth: (platW * 0.52) * sc,
      halfDepth: (platD * 0.52) * sc,
      yaw,
      hp: Math.round(getSettlementRingSpec(era, subStage).wallHp * 1.35 * subHpMult),
      maxHp: Math.round(getSettlementRingSpec(era, subStage).wallHp * 1.35 * subHpMult),
      isGate: false,
      isOpen: false,
      destroyed: false,
      wallHeight: wallHeight * sc,
      walkableTop: true,
      eraIndex: era,
      hasSpikes: subStage === 1 || era >= 2,
    };

    wallEntries.push({
      collider,
      mesh: bastion,
      baseY: bastion.position.y,
      shakeTimer: 0,
    });
  };

  /**
   * Builds a completely sealed 360-degree circular perimeter wall with zero gaps,
   * exact chord overlap, walkable Era 2+ ramparts, interior climbable stairs, and scaling defense bastions!
   */
  const buildCircularWallRing = (
    spec: SettlementRingSpec,
    wallMat: THREE.Material,
    gateMat: THREE.Material,
    crenellated: boolean,
    prefix: string
  ) => {
    const {
      wallRadius: wallR,
      segmentCount: segCount,
      wallHeight,
      wallDepth,
      wallHp,
      gateHp,
      walkableTop,
      jumpable,
      hasSpikes,
    } = spec;
    const { gateIdx, gateWidth, segments } = computeCircularRingLayout(wallR, segCount, wallDepth);

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const { wx, wz, yaw, isGate: isGateSeg, width } = seg;
      registerSolidWall(
        isGateSeg ? 'gate_w' : `${prefix}_${i}`,
        wx,
        wz,
        width,
        isGateSeg ? wallHeight + 0.35 : wallHeight,
        isGateSeg ? Math.min(wallDepth, 0.95) : wallDepth,
        yaw,
        isGateSeg ? gateHp : wallHp,
        isGateSeg ? gateMat : wallMat,
        isGateSeg,
        crenellated,
        isGateSeg ? false : jumpable,
        isGateSeg ? false : walkableTop,
        isGateSeg ? false : hasSpikes
      );
      if (isGateSeg) {
        // Prominent flanking gatehouse pillars + glowing lanterns/banners so the wide West Gate is effortless to spot!
        const gyGate = localGroundY(wx, wz);
        const gateMarkers = new THREE.Group();
        gateMarkers.position.set(wx, gyGate, wz);
        gateMarkers.rotation.y = yaw;
        const pillarH = Math.max(2.3, wallHeight + 1.25);
        const pillarMat = era === 5 ? modernDarkConcreteMat : era === 6 ? scifiMat : era >= 2 ? darkStoneMat : beamMat;
        for (const side of [-1, 1]) {
          const px = side * (gateWidth * 0.5 + 0.22);
          const pillar = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.68, pillarH, Math.max(0.85, wallDepth * 0.92))),
            pillarMat
          );
          pillar.position.set(px, pillarH * 0.5, 0);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          gateMarkers.add(pillar);

          const beacon = new THREE.Mesh(
            trackGeo(new THREE.SphereGeometry(0.28, 8, 6)),
            era === 5 ? windowGlowMat : era === 6 ? techGlowMat : fireMidMat
          );
          beacon.position.set(px, pillarH + 0.28, 0.14);
          gateMarkers.add(beacon);

          const flagMesh = new THREE.Mesh(
            trackGeo(new THREE.PlaneGeometry(0.7, 1.35)),
            side < 0 ? bannerPrimaryMat : bannerSecondaryMat
          );
          flagMesh.position.set(px, pillarH * 0.65, Math.max(0.55, wallDepth * 0.52));
          gateMarkers.add(flagMesh);
          banners.push({ mesh: flagMesh, baseRotY: 0 });
        }
        // Overhead wooden/stone archway beam marking the huge gate entrance
        const archBeam = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(gateWidth + 0.9, 0.34, 0.52)),
          pillarMat
        );
        archBeam.position.set(0, Math.max(2.4, wallHeight + 0.85), 0);
        gateMarkers.add(archBeam);
        group.add(gateMarkers);

        if (walkableTop) {
          // Walkable overhead gatehouse bridge spanning the WIDE West Gate so the 360° rampart ring has ZERO holes!
          const bridge = new THREE.Group();
          bridge.position.set(wx, gyGate + wallHeight, wz);
          bridge.rotation.y = yaw;

          const bridgeDeck = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(gateWidth + 0.68, 0.28, Math.max(wallDepth * 1.08, 1.85))),
            era === 5 ? modernDarkConcreteMat : era === 6 ? scifiMat : era >= 3 ? darkStoneMat : beamMat
          );
          bridgeDeck.position.y = -0.08;
          bridgeDeck.castShadow = true;
          bridgeDeck.receiveShadow = true;
          bridge.add(bridgeDeck);

          const bridgeParapet = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(gateWidth + 0.6, 0.48, Math.max(0.26, wallDepth * 0.18))),
            era === 6 ? techGlowMat : wallMat
          );
          bridgeParapet.position.set(0, 0.26, wallDepth * 0.44);
          bridge.add(bridgeParapet);
          group.add(bridge);

          wallEntries.push({
            collider: {
              id: `${opts.ownerId}_gate_bridge`,
              ownerId: opts.ownerId,
              centerX: opts.centerX + wx * sc,
              centerZ: opts.centerZ + wz * sc,
              halfWidth: (gateWidth * 0.56 + 0.48) * sc,
              halfDepth: (wallDepth * 0.65 + 0.62) * sc,
              yaw,
              hp: 9999,
              maxHp: 9999,
              isGate: false,
              isOpen: false,
              destroyed: false,
              wallHeight: wallHeight * sc,
              walkableTop: true,
              isGateBridge: true,
              eraIndex: era,
            },
            mesh: bridge,
            baseY: bridge.position.y,
            shakeTimer: 0,
          });
        }
      }
    }

    if (walkableTop && spec.rampCount > 0) {
      const rampMat = era === 5 ? modernConcreteMat : era === 6 ? scifiMat : era >= 3 ? stoneMat : woodMat;
      const rampAngles = computeRampSegmentAngles(segCount, gateIdx, spec.rampCount);
      for (let r = 0; r < rampAngles.length; r++) {
        registerInteriorRamp(`ramp_${r}`, wallR, rampAngles[r], wallHeight, wallDepth, rampMat);
      }
    }

    if (spec.defensePositions > 0) {
      for (let d = 0; d < spec.defensePositions; d++) {
        const a = ((d + 0.5) / spec.defensePositions) * Math.PI * 2;
        const normA = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const safeA = Math.abs(normA - Math.PI) < 0.22 ? normA + 0.32 : normA;
        registerDefenseBastion(`bastion_pos_${d}`, wallR, safeA, wallHeight, wallDepth, d);
      }
    }
  };

  const ringSpec = getSettlementRingSpec(era, subStage);

  /**
   * Architectural Main Hall (Дом Вождя / Ратуша / Каменная Цитадель) with stone foundation,
   * framed double-door entrance porch facing the courtyard (-X), glowing mullioned windows,
   * corner pillars, pitched roof with chimney/belfry, and neat hanging crest banners!
   */
  const registerMainHall = (
    lx: number,
    lz: number,
    width: number,
    height: number,
    depth: number,
    _legacyHp: number,
    wallMat: THREE.Material
  ) => {
    // Strong main building scaling: 800 HP at Level 0, +150 HP on every upgrade level!
    const scaledHp = computeMainBuildingMaxHp(era, subStage);
    const gy = localGroundY(lx, lz);
    const holder = new THREE.Group();
    holder.position.set(lx, gy + height * 0.5 + 0.3, lz);

    const hallMat = trackMat((wallMat as THREE.MeshStandardMaterial).clone());
    const trimMat = era === 5 ? modernDarkConcreteMat : era === 6 ? metalMat : era >= 3 ? darkStoneMat : beamMat;

    // Stepped stone foundation base
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.5, 0.45, depth + 0.5)), darkStoneMat);
    plinth.position.y = -height * 0.5 - 0.12;
    plinth.receiveShadow = true;
    holder.add(plinth);

    // Main structure body
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, height, depth)), hallMat);
    body.castShadow = true;
    body.receiveShadow = true;
    holder.add(body);

    // 4 Corner structural beams/buttresses + top cornice belt
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, height + 0.14, 0.32)), trimMat);
        pillar.position.set(sx * (width * 0.5), 0, sz * (depth * 0.5));
        holder.add(pillar);
      }
    }
    const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.28, 0.22, depth + 0.28)), trimMat);
    cornice.position.y = height * 0.5 + 0.04;
    holder.add(cornice);

    // Grand recessed Double-Door Entrance Porch facing -X (toward the central plaza & gate!)
    const doorW = Math.min(1.55, depth * 0.46);
    const doorH = Math.min(2.15, height * 0.68);
    const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, doorH + 0.24, doorW + 0.3)), trimMat);
    doorFrame.position.set(-width * 0.5 - 0.05, -height * 0.5 + doorH * 0.5, 0);
    holder.add(doorFrame);

    const doorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.3, doorH, doorW)),
      era === 5 ? modernGlassMat : doorDarkMat
    );
    doorPanel.position.set(-width * 0.5 - 0.08, -height * 0.5 + doorH * 0.48, 0);
    holder.add(doorPanel);

    // Porch awning & twin entrance columns + stone steps
    const porchRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 0.16, doorW + 0.95)),
      era === 5 ? modernDarkConcreteMat : era >= 2 ? roofMat : darkWoodMat
    );
    porchRoof.position.set(-width * 0.5 - 0.55, -height * 0.5 + doorH + 0.24, 0);
    porchRoof.rotation.z = era === 5 ? 0.04 : 0.24;
    porchRoof.castShadow = true;
    holder.add(porchRoof);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, doorH + 0.18, 7)), trimMat);
      col.position.set(-width * 0.5 - 0.96, -height * 0.5 + doorH * 0.5, side * (doorW * 0.5 + 0.3));
      holder.add(col);
      // Warm flanking entrance lanterns
      const sconce = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 7, 6)), era === 6 ? techGlowMat : windowGlowMat);
      sconce.position.set(-width * 0.5 - 0.96, -height * 0.5 + doorH * 0.85, side * (doorW * 0.5 + 0.3));
      holder.add(sconce);
    }
    const porchStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.22, doorW + 0.7)), stoneMat);
    porchStep.position.set(-width * 0.5 - 0.52, -height * 0.5 - 0.18, 0);
    holder.add(porchStep);

    // Glowing mullioned windows along side and back facades
    const glowMat = era === 5 ? modernGlassMat : era === 6 ? techGlowMat : windowGlowMat;
    for (const side of [-1, 1]) {
      for (const ox of [-width * 0.24, width * 0.24]) {
        const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.72, 0.1)), glowMat);
        pane.position.set(ox, height * 0.1, side * (depth * 0.5 + 0.03));
        const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.12, 0.2)), trimMat);
        sill.position.set(ox, height * 0.1 - 0.38, side * (depth * 0.5 + 0.06));
        holder.add(pane, sill);
      }
    }

    // Tasteful compact twin vertical crest pennants flanking the porch
    for (const side of [-1, 1]) {
      const pennant = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.5, Math.min(1.45, height * 0.45))),
        side === -1 ? bannerPrimaryMat : bannerSecondaryMat
      );
      pennant.position.set(-width * 0.5 - 0.18, height * 0.15, side * (doorW * 0.5 + 0.52));
      pennant.rotation.y = -Math.PI / 2;
      holder.add(pennant);
    }

    // Overhanging pitched hip roof (or flat modern rooftop deck in Era 5)
    const roofH = Math.max(1.55, height * 0.52);
    if (era === 5) {
      const flatRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.36, 0.36, depth + 0.36)), modernDarkConcreteMat);
      flatRoof.position.y = height * 0.5 + 0.22;
      flatRoof.castShadow = true;
      holder.add(flatRoof);
    } else {
      const roof = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(Math.max(width, depth) * 0.84, roofH, 4)),
        era === 6 ? metalMat : era >= 2 ? roofMat : thatchMat
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = height * 0.5 + roofH * 0.48;
      roof.castShadow = true;
      holder.add(roof);
    }

    if (era >= 1 && era <= 4) {
      const chimney = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, roofH + 0.9, 0.62)), darkStoneMat);
      chimney.position.set(width * 0.22, height * 0.5 + roofH * 0.52, -depth * 0.22);
      chimney.castShadow = true;
      holder.add(chimney);
    }

    if (subStage === 1 && era !== 5) {
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 7)), metalMat);
      spire.position.y = height * 0.5 + roofH + 0.85;
      holder.add(spire);
      const crest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), era === 6 ? techGlowMat : windowGlowMat);
      crest.position.y = height * 0.5 + roofH + 2.05;
      holder.add(crest);
    }

    group.add(holder);

    const collider: SolidWallCollider = {
      id: `${opts.ownerId}_main_hall`,
      ownerId: opts.ownerId,
      centerX: opts.centerX + lx * sc,
      centerZ: opts.centerZ + lz * sc,
      halfWidth: (width * 0.54) * sc,
      halfDepth: (depth * 0.54) * sc,
      yaw: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      isGate: false,
      isOpen: false,
      destroyed: false,
      isMainHall: true,
      wallHeight: (height + roofH) * sc,
      jumpable: false,
      eraIndex: era,
    };

    wallEntries.push({
      collider,
      mesh: holder,
      baseY: holder.position.y,
      shakeTimer: 0,
    });
  };

  // ================= ERA 0: WILD GRASSY NEST =================
  if (era === 0) {
    addTownCourtyard(ringSpec.wallRadius);

    const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b08652', roughness: 0.92 }));
    const bedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b9e3f', roughness: 0.85 }));
    const eggMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#ffe8c2', roughness: 0.28, clearcoat: 0.5 })
    );

    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.5, 0.42, 10, 24)), rimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.24;
    ring.receiveShadow = true;
    ring.castShadow = true;
    group.add(ring);

    const bed = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.35, 2.45, 0.2, 20)), bedMat);
    bed.position.y = 0.1;
    bed.receiveShadow = true;
    group.add(bed);

    const eggPos: [number, number, number][] = [
      [-0.55, 0.44, -0.3],
      [0.45, 0.4, -0.45],
      [0.05, 0.47, 0.38],
    ];
    for (const [ex, ey, ez] of eggPos) {
      const egg = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 12, 10)), eggMat);
      egg.scale.set(0.85, 1.22, 0.85);
      egg.position.set(ex, ey, ez);
      egg.castShadow = true;
      group.add(egg);
    }

    const nestTotemHolder = new THREE.Group();
    const poleY = localGroundY(2.9, -1.5);
    nestTotemHolder.position.set(2.9, poleY, -1.5);

    const poleBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 0.65, 8)), darkStoneMat);
    poleBase.position.y = 0.32;
    poleBase.castShadow = true;
    nestTotemHolder.add(poleBase);

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 4.6, 8)), woodMat);
    pole.position.y = 2.3;
    pole.castShadow = true;
    nestTotemHolder.add(pole);

    crystalMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.46, 0)), techGlowMat);
    crystalMesh.position.y = 4.8;
    nestTotemHolder.add(crystalMesh);
    group.add(nestTotemHolder);

    // Era 0 Main Building (Nest Core Totem): starts strong at 800 HP (950 HP at Era 0★)!
    const era0MainHp = computeMainBuildingMaxHp(0, subStage);
    wallEntries.push({
      collider: {
        id: `${opts.ownerId}_main_hall`,
        ownerId: opts.ownerId,
        centerX: opts.centerX + 2.9 * sc,
        centerZ: opts.centerZ + -1.5 * sc,
        halfWidth: 0.78 * sc,
        halfDepth: 0.78 * sc,
        yaw: 0,
        hp: era0MainHp,
        maxHp: era0MainHp,
        isGate: false,
        isOpen: false,
        destroyed: false,
        isMainHall: true,
        wallHeight: 4.8 * sc,
        jumpable: false,
        eraIndex: 0,
      },
      mesh: nestTotemHolder,
      baseY: nestTotemHolder.position.y,
      shakeTimer: 0,
    });

    buildCircularWallRing(ringSpec, darkWoodMat, woodMat, false, 'brush');
  }

  // ================= ERA 1: TRIBE (CAMPFIRE HEARTH + ARCHITECTURAL TRIBAL HUTS + LOW SPIKED WALLS) =================
  if (era === 1) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, woodMat, darkWoodMat, false, 'fence');

    addDetailedCampfire(0, 0, 'campfire');

    // Carved Tribal Totem with glowing eyes & feathered wings
    const totem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.36, 4.8, 8)), darkWoodMat);
    totem.position.set(-1.6, localGroundY(-1.6, -3.6) + 2.4, -3.6);
    totem.castShadow = true;
    group.add(totem);
    const totemCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.55, 0.45)), woodMat);
    totemCrown.position.set(-1.6, localGroundY(-1.6, -3.6) + 3.85, -3.6);
    group.add(totemCrown);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 6, 6)), windowGlowMat);
      eye.position.set(-1.6 + side * 0.22, localGroundY(-1.6, -3.6) + 3.92, -3.36);
      group.add(eye);
    }

    registerMainHall(3.2, -1.2, 3.0, 2.3, 2.8, 130, hideMat);
    addHouse(-2.8, 3.3, 1.35, 1.45, 'tribal');
    addHouse(2.4, 3.6, 1.3, 1.4, 'tribal');
    addFlag(-wallR, 2.2, 4.3);
    if (subStage === 1) {
      addFlag(-wallR, -2.2, 4.3, true);
    }
  }

  // ================= ERA 2: FORTIFIED VILLAGE (MEDIEVAL TIMBER HOUSES + GRAND HEARTH + WALKABLE SPIKED RAMPARTS) =================
  if (era === 2) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, woodMat, darkWoodMat, false, 'pal');

    // Timber Gatehouse Arch Pillars & Torch Sconces
    const gateY = localGroundY(-wallR, 0);
    for (const side of [-1, 1]) {
      const gp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 4.6, 7)), beamMat);
      gp.position.set(-wallR, gateY + 2.3, side * 2.45);
      gp.castShadow = true;
      group.add(gp);
      const torch = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 7, 6)), fireMidMat);
      torch.position.set(-wallR - 0.35, gateY + 3.6, side * 2.45);
      group.add(torch);
    }
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.55, 5.6)), beamMat);
    lintel.position.set(-wallR, gateY + 4.4, 0);
    group.add(lintel);

    addDetailedCampfire(0, 0, 'campfire');

    registerMainHall(3.8, 0.2, 3.5, 2.8, 3.3, 210, woodMat);
    addHouse(2.2, -4.4, 1.45, 1.85, 'medieval_wood');
    addHouse(-1.4, 4.5, 1.4, 1.8, 'medieval_wood');
    addHouse(3.2, 4.2, 1.25, 1.65, 'medieval_wood');

    // Timber Watchtower with pitched roof & blazing beacon
    const tx = -2.4;
    const tz = -4.5;
    const ty = localGroundY(tx, tz);
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 5.2, 1.9)), darkWoodMat);
    tower.position.set(tx, ty + 2.6, tz);
    tower.castShadow = true;
    group.add(tower);
    const tDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.35, 0.24, 2.35)), beamMat);
    tDeck.position.set(tx, ty + 5.25, tz);
    group.add(tDeck);
    const brazier = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 8, 7)), fireMidMat);
    brazier.position.set(tx, ty + 5.72, tz);
    group.add(brazier);
    registerStructureCollider('watchtower', tx, tz, 0.55, 0.55, 5.6);

    addFlag(-wallR, 2.5, 5.2);
    addFlag(-wallR, -2.5, 5.2, true);
  }

  // ================= ERA 3: STONE CASTLE TOWN (STONE TOWNHOUSES + GRAND BRAZIER PLAZA + SPIKED STONE RAMPARTS) =================
  if (era === 3) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, stoneMat, darkWoodMat, true, 'stone');

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tx = Math.cos(a) * wallR;
      const tz = Math.sin(a) * wallR;
      const ty = localGroundY(tx, tz);
      const tMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.3, 1.48, 5.8, 8)), darkStoneMat);
      tMesh.position.set(tx, ty + 2.9, tz);
      tMesh.castShadow = true;
      group.add(tMesh);

      const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.52, 1.42, 0.5, 8)), stoneMat);
      crown.position.set(tx, ty + 5.75, tz);
      group.add(crown);
      for (let m = 0; m < 6; m++) {
        const ma = (m / 6) * Math.PI * 2;
        const merlon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.55, 0.38)), stoneMat);
        merlon.position.set(tx + Math.cos(ma) * 1.32, ty + 6.22, tz + Math.sin(ma) * 1.32);
        merlon.rotation.y = -ma;
        group.add(merlon);
      }

      const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.65, 2.1, 8)), roofMat);
      cap.position.set(tx, ty + 7.05, tz);
      group.add(cap);
      addFlag(tx, tz, 9.0, i % 2 === 1);
    }

    const gateY3 = localGroundY(-wallR, 0);
    for (const side of [-1, 1]) {
      const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 2.5, 7)), darkStoneMat);
      stand.position.set(-wallR - 0.65, gateY3 + 1.25, side * 2.85);
      group.add(stand);
      const fireBowl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 8, 6)), fireMidMat);
      fireBowl.position.set(-wallR - 0.65, gateY3 + 2.68, side * 2.85);
      group.add(fireBowl);
    }

    // Iconic burning town-square hearth brazier right at the center!
    addDetailedCampfire(0, 0, 'brazier');

    registerMainHall(4.4, 0.1, 3.8, 3.4, 3.6, 300, stoneMat);
    addHouse(2.2, -5.0, 1.55, 2.15, 'medieval_stone');
    addHouse(-1.8, 5.1, 1.5, 2.05, 'medieval_wood');
    addHouse(3.8, 4.9, 1.4, 2.0, 'medieval_stone');
  }

  // ================= ERA 4: STONE FORTRESS CITADEL =================
  if (era === 4) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, darkStoneMat, metalMat, true, 'bastion');

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tx = Math.cos(a) * wallR;
      const tz = Math.sin(a) * wallR;
      const ty = localGroundY(tx, tz);
      const bastion = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 2.0, 6.6, 8)), stoneMat);
      bastion.position.set(tx, ty + 3.3, tz);
      bastion.castShadow = true;
      group.add(bastion);

      const parapet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.05, 1.9, 0.65, 8)), darkStoneMat);
      parapet.position.set(tx, ty + 6.55, tz);
      group.add(parapet);

      const hanging = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.85, 1.85)),
        i % 2 === 0 ? bannerPrimaryMat : bannerSecondaryMat
      );
      const baseRotY = -a + Math.PI / 2;
      hanging.position.set(tx + Math.cos(a) * 1.95, ty + 4.4, tz + Math.sin(a) * 1.95);
      hanging.rotation.y = baseRotY;
      group.add(hanging);
      banners.push({ mesh: hanging, baseRotY });

      const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.15, 2.3, 8)), roofMat);
      roof.position.set(tx, ty + 7.8, tz);
      group.add(roof);

      const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), windowGlowMat);
      lantern.position.set(tx, ty + 7.1, tz);
      group.add(lantern);
      addFlag(tx, tz, 9.9, i % 2 === 1);
    }

    const gateY4 = localGroundY(-wallR, 0);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 5.2, 1.25)), darkStoneMat);
      pillar.position.set(-wallR - 0.3, gateY4 + 2.6, side * 3.1);
      pillar.castShadow = true;
      group.add(pillar);
      const flame = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 8, 8)), fireMidMat);
      flame.position.set(-wallR - 0.3, gateY4 + 5.45, side * 3.1);
      group.add(flame);
    }

    addDetailedCampfire(-1.2, 0, 'brazier');

    registerMainHall(4.4, 0, 5.0, 5.2, 4.4, 540, stoneMat);
    addHouse(2.2, -5.8, 1.65, 2.45, 'medieval_stone');
    addHouse(-2.2, 5.8, 1.6, 2.35, 'medieval_stone');
    addHouse(4.6, 5.5, 1.5, 2.3, 'medieval_stone');
  }

  // ================= ERA 5: PRESENT-DAY MODERN CITY =================
  if (era === 5) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, modernConcreteMat, modernDarkConcreteMat, false, 'modwall');

    // Modern Command Headquarters Skyscraper as the Main Hall
    const hqX = 3.4;
    const hqZ = -0.4;
    const hqY = localGroundY(hqX, hqZ);
    registerMainHall(hqX, hqZ, 5.2, 5.6, 5.0, 740, modernConcreteMat);

    const tier2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 4.6, 3.6)), modernGlassMat);
    tier2.position.set(hqX, hqY + 8.3, hqZ);
    tier2.castShadow = true;
    group.add(tier2);

    const tier2Frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.05, 0.3, 3.85)), modernConcreteMat);
    tier2Frame.position.set(hqX, hqY + 10.65, hqZ);
    group.add(tier2Frame);

    const tier3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 3.2, 2.5)), modernGlassMat);
    tier3.position.set(hqX, hqY + 12.3, hqZ);
    tier3.castShadow = true;
    group.add(tier3);

    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.12, 3.8, 8)), metalMat);
    mast.position.set(hqX, hqY + 15.8, hqZ);
    group.add(mast);

    const redBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.25, 8, 8)), modernBeaconRedMat);
    redBeacon.position.set(hqX, hqY + 17.8, hqZ);
    group.add(redBeacon);

    const dish = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.18, 0.4, 10)), modernConcreteMat);
    dish.position.set(hqX + 0.9, hqY + 14.3, hqZ + 0.72);
    dish.rotation.z = -0.45;
    group.add(dish);

    // 4 Modern concrete-and-glass city mid-rise towers inside Era 5 perimeter
    addHouse(-3.8, -5.6, 1.65, 5.0, 'modern');
    addHouse(5.2, -5.8, 1.6, 4.6, 'modern');
    addHouse(5.2, 5.8, 1.7, 5.2, 'modern');
    addHouse(-3.8, 5.6, 1.55, 4.4, 'modern');

    // Modern Streetlamps along the central boulevard
    for (const lx of [-9.5, -4.2]) {
      for (const side of [-1, 1]) {
        const ly = localGroundY(lx, side * 2.3);
        const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 7)), metalMat);
        pole.position.set(lx, ly + 2.1, side * 2.3);
        group.add(pole);
        const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.85)), metalMat);
        arm.position.set(lx, ly + 4.15, side * 1.9);
        group.add(arm);
        const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.12, 0.42)), windowGlowMat);
        bulb.position.set(lx, ly + 4.06, side * 1.56);
        group.add(bulb);
      }
    }

    // Exterior Concrete Helipad outside the Era 5 northern perimeter (-Z) with yellow 'H'
    const hpX = -1.2;
    const hpZ = -(wallR + 5.0);
    const hpY = localGroundY(hpX, hpZ);
    const heliPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.6, 0.42, 24)), asphaltMat);
    heliPad.position.set(hpX, hpY + 0.21, hpZ);
    heliPad.receiveShadow = true;
    group.add(heliPad);

    const heliCircle = new THREE.Mesh(trackGeo(new THREE.RingGeometry(3.0, 3.35, 28)), helipadYellowMat);
    heliCircle.rotation.x = -Math.PI / 2;
    heliCircle.position.set(hpX, hpY + 0.44, hpZ);
    group.add(heliCircle);

    const hLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.04, 2.6)), helipadYellowMat);
    hLeft.position.set(hpX - 0.85, hpY + 0.44, hpZ);
    const hRight = hLeft.clone();
    hRight.position.x = hpX + 0.85;
    const hBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.04, 0.42)), helipadYellowMat);
    hBar.position.set(hpX, hpY + 0.44, hpZ);
    group.add(hLeft, hRight, hBar);

    if (!opts.isSoftwareGl) {
      fireLight = new THREE.PointLight('#fef3c7', 3.4, 64, 1.1);
      fireLight.position.set(hqX, 9.5, hqZ);
      group.add(fireLight);
    }
  }

  // ================= ERA 6: FUTURE CAPITAL & SPACEPORT (LARGEST CITY) =================
  if (era === 6) {
    const wallR = ringSpec.wallRadius;
    addTownCourtyard(wallR);
    buildCircularWallRing(ringSpec, scifiMat, techGlowMat, false, 'citwall');

    // Grand Futuristic Citadel HQ (largest main building)
    const hqX = 4.6;
    const hqZ = -0.4;
    const hqY = localGroundY(hqX, hqZ);
    registerMainHall(hqX, hqZ, 6.2, 6.4, 6.0, 920, scifiMat);

    const citUpper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 2.6, 6.0, 12)), darkStoneMat);
    citUpper.position.set(hqX, hqY + 9.4, hqZ);
    citUpper.castShadow = true;
    group.add(citUpper);

    const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.5, 4.4, 12)), bannerPrimaryMat);
    spire.position.set(hqX, hqY + 14.5, hqZ);
    group.add(spire);

    crystalMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.05, 0)), techGlowMat);
    crystalMesh.position.set(hqX, hqY + 17.5, hqZ);
    group.add(crystalMesh);

    // 6 Futuristic sci-fi spires neatly spaced inside the wide Era 6 perimeter
    addHouse(-6.4, -7.8, 1.85, 6.0, 'scifi');
    addHouse(6.8, -8.2, 1.8, 5.4, 'scifi');
    addHouse(7.2, 8.0, 1.9, 6.4, 'scifi');
    addHouse(-6.4, 7.8, 1.75, 5.2, 'scifi');
    addHouse(-1.0, -12.2, 1.65, 4.8, 'scifi');
    addHouse(-1.0, 12.2, 1.7, 5.0, 'scifi');

    // Grand Spaceport Launch Pad cleanly outside the Era 6 perimeter
    const spX = -1.5;
    const spZ = -(wallR + 5.6);
    const spY = localGroundY(spX, spZ);
    const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.8, 5.2, 0.48, 24)), darkStoneMat);
    pad.position.set(spX, spY + 0.24, spZ);
    pad.receiveShadow = true;
    group.add(pad);

    spaceportRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.6, 0.2, 10, 28)), techGlowMat);
    spaceportRing.rotation.x = Math.PI / 2;
    spaceportRing.position.set(spX, spY + 0.56, spZ);
    group.add(spaceportRing);

    const innerCross = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.4, 0.52, 12)), bannerPrimaryMat);
    innerCross.position.set(spX, spY + 0.26, spZ);
    group.add(innerCross);

    for (let p = 0; p < 4; p++) {
      const pa = (p / 4) * Math.PI * 2 + Math.PI / 4;
      const pylon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 3.6, 8)), metalMat);
      pylon.position.set(spX + Math.cos(pa) * 4.35, spY + 1.8, spZ + Math.sin(pa) * 4.35);
      group.add(pylon);
      const tip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 8, 8)), techGlowMat);
      tip.position.set(spX + Math.cos(pa) * 4.35, spY + 3.75, spZ + Math.sin(pa) * 4.35);
      group.add(tip);
    }

    if (!opts.isSoftwareGl) {
      fireLight = new THREE.PointLight('#7dd3fc', 3.8, 76, 1.1);
      fireLight.position.set(hqX, 11.8, hqZ);
      group.add(fireLight);
    }
  }

  // ================= OPTIONAL SHORE PIER (ERA 2+ FOR PLAYER CAMP BOATS) =================
  if (opts.includeShorePier && era >= 2) {
    const pierWorldX = -3.8;
    const pierWorldZ = -6.5;
    const lx = (pierWorldX - opts.centerX) / sc;
    const lz = (pierWorldZ - opts.centerZ) / sc;
    const pierY = (WATER_LEVEL + 0.52 - baseY) / sc;

    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.8, 0.28, 2.6)), woodMat);
    deck.position.set(lx, pierY, lz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    for (let i = -2; i <= 2; i++) {
      for (const side of [-1, 1]) {
        const piling = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.18, 2.8, 7)), darkWoodMat);
        piling.position.set(lx + i * 2.3, pierY - 1.1, lz + side * 1.1);
        group.add(piling);
      }
    }

    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 2.7, 7)), metalMat);
    post.position.set(lx - 5.0, pierY + 1.35, lz - 0.95);
    group.add(post);
    const beacon = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 10, 8)),
      era === 6 ? techGlowMat : windowGlowMat
    );
    beacon.position.set(lx - 5.0, pierY + 2.75, lz - 0.95);
    group.add(beacon);
  }

  const syncWallVisual = (wallId: string) => {
    const entry = wallEntries.find((w) => w.collider.id === wallId);
    if (!entry || entry.collider.isStructure) return;
    const ratio = Math.max(0, Math.min(1, entry.collider.hp / Math.max(1, entry.collider.maxHp)));
    const rebuildFrac = entry.collider.destroyed
      ? Math.max(0, Math.min(1, (entry.collider.destroyedElapsed ?? 0) / 180))
      : 1;
    const colorRatio = entry.collider.destroyed ? rebuildFrac * 0.65 : ratio;
    entry.mesh.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m && m.color) {
          m.color.setRGB(
            0.45 + colorRatio * 0.55,
            0.35 + colorRatio * 0.65,
            0.35 + colorRatio * 0.65
          );
        }
      }
    });
    if (entry.collider.destroyed) {
      const sy = 0.16 + rebuildFrac * 0.62;
      entry.mesh.scale.set(0.95 + rebuildFrac * 0.04, sy, 0.95 + rebuildFrac * 0.04);
      entry.mesh.position.y = entry.baseY - 1.25 * (1 - rebuildFrac * 0.72);
    } else {
      entry.mesh.scale.set(1, 1, 1);
      entry.mesh.position.y = entry.baseY;
    }
  };

  const damageWall = (wallId: string, dmg: number) => {
    const entry = wallEntries.find((w) => w.collider.id === wallId);
    if (!entry || entry.collider.destroyed || entry.collider.isStructure) return null;

    entry.collider.hp = Math.max(0, entry.collider.hp - dmg);
    entry.collider.timeSinceDamaged = 0;
    entry.shakeTimer = 0.22;

    if (entry.collider.hp <= 0) {
      entry.collider.destroyed = true;
      entry.collider.destroyedElapsed = 0;
    }
    syncWallVisual(wallId);

    return {
      destroyed: entry.collider.destroyed,
      isGate: entry.collider.isGate,
      isMainHall: Boolean(entry.collider.isMainHall),
      ownerId: entry.collider.ownerId,
      hpLeft: entry.collider.hp,
      pos: new THREE.Vector3(
        entry.collider.centerX,
        groundHeightAt(entry.collider.centerX, entry.collider.centerZ) + 1.5,
        entry.collider.centerZ
      ),
    };
  };

  let targetGateOpen = false;
  const applyGateMeshVisual = (open: boolean) => {
    for (const gm of gateMeshes) {
      if (gm.collider.destroyed) {
        gm.mesh.visible = false;
        continue;
      }
      gm.collider.isOpen = open;
      if (open) {
        // Owner's gate stays wide open with zero floating crossbar across the passage
        gm.mesh.visible = false;
      } else {
        gm.mesh.visible = true;
        gm.mesh.scale.y = 1.0;
        gm.mesh.position.y = gm.closedY;
      }
    }
  };
  const setGateOpen = (open: boolean) => {
    if (targetGateOpen === open) {
      for (const gm of gateMeshes) {
        if (!gm.collider.destroyed) gm.collider.isOpen = open;
      }
      return;
    }
    targetGateOpen = open;
    applyGateMeshVisual(open);
  };

  const update = (elapsed: number, isNight: boolean, dt = 0.016) => {
    for (let i = 0; i < banners.length; i++) {
      banners[i].mesh.rotation.y = banners[i].baseRotY + Math.sin(elapsed * 2.8 + i * 1.4) * 0.18;
    }

    // Lively multi-layer campfire & brazier flame animation!
    for (let i = 0; i < flameLayers.length; i++) {
      const fl = flameLayers[i];
      const f1 = Math.sin(elapsed * 11.5 + fl.phase);
      const f2 = Math.cos(elapsed * 17.2 + fl.phase * 1.4);
      const scaleY = 0.86 + f1 * fl.amp + f2 * 0.06;
      const scaleXZ = 0.94 - f1 * 0.08;
      fl.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
      fl.mesh.position.y = fl.baseY + f1 * 0.06;
    }
    for (let i = 0; i < emberSparks.length; i++) {
      const sp = emberSparks[i];
      const cycle = ((elapsed * 0.95 + sp.phase) % 1 + 1) % 1;
      sp.mesh.position.set(
        sp.ox + Math.sin(elapsed * 4.5 + sp.phase) * 0.22,
        sp.baseY + cycle * 1.65,
        sp.oz + Math.cos(elapsed * 4.1 + sp.phase) * 0.22
      );
      const s = Math.max(0.01, (1 - cycle) * 1.2);
      sp.mesh.scale.setScalar(s);
    }

    if (crystalMesh) {
      crystalMesh.rotation.y = elapsed * 0.9;
    }
    if (spaceportRing) {
      spaceportRing.rotation.z = elapsed * 0.6;
    }

    applyGateMeshVisual(targetGateOpen);

    for (const we of wallEntries) {
      if (we.collider.isStructure) continue;
      if (we.shakeTimer > 0 && !we.collider.destroyed) {
        we.shakeTimer = Math.max(0, we.shakeTimer - dt);
        we.mesh.rotation.z = Math.sin(we.shakeTimer * 48) * 0.055;
      } else {
        we.mesh.rotation.z = 0;
      }
    }

    const emissiveMult = isNight ? 1.85 : 1.1;
    for (const em of nightEmissives) {
      em.emissiveIntensity = emissiveMult;
    }
    if (fireLight) {
      const pulse = 1 + Math.sin(elapsed * 12.0) * 0.12;
      fireLight.intensity = (isNight ? 4.4 : 2.1) * pulse;
    }
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return {
    group,
    walls: wallEntries.map((w) => w.collider),
    damageWall,
    setGateOpen,
    syncWallVisual,
    update,
    dispose,
  };
}

export const SettlementEraBadge: React.FC<{ eraIndex: EraIndex }> = ({ eraIndex }) => {
  const def = getEraDefinition(eraIndex);
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
      <span>{def.name}</span>
      <span className="text-stone-400">·</span>
      <span className="text-teal-200/90">{def.settlementTitle}</span>
    </span>
  );
};
