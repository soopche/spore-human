import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const iceProps: AdventurePropSpec[] = [];
for (let i = 0; i < 38; i++) {
  const a = (i / 38) * Math.PI * 2;
  const r = 57 + (i % 3) * 3.8;
  iceProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.5 + (i % 4) * 0.45,
    rotY: (i * 0.91) % (Math.PI * 2),
    kind: i % 2 === 0 ? 'crystal' : 'boulder',
  });
}

export const PLANET_ICE_BOSS_ARENA: AdventurePlanetDefinition = {
  id: 'p02_ice_boss_arena',
  defaultPlanetName: 'Глациус VII',
  biome: 'ice',
  questType: 'super_boss',
  defaultGravity: 0.86,
  skyColor: '#7cb9db',
  fogColor: '#8eb8d4',
  groundHex: '#b8d7e8',
  groundAltHex: '#8ebad6',
  rockHex: '#56758f',
  accentHex: '#38bdf8',
  hazardHex: '#0ea5e9',
  sunHex: '#eef8ff',
  hemiSkyHex: '#bae6fd',
  hemiGroundHex: '#3c5973',
  relicName: 'Крио-Сердце Ледника',
  title: 'Ледяная арена Супер-Босса',
  shortGoal: 'Победите Крио-Титана в 3 фазах',
  description:
    'Ледяной амфитеатр с укрытиями и возвышениями для стрелков. Уклоняйтесь от ударных волн прыжком или полётом и одолейте гигантского Стража Ледника.',
  arenaRadius: 64,
  dropshipPos: { x: -10, z: 39 },
  playerSpawn: { x: 0, z: 30, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // 3 tactical raised glacial ledges overlooking the boss crater for archers & winged heroes
    { id: 'ice_ledge_w', x: -29, z: -2, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.2, color: '#9ec8e0', rimColor: '#38bdf8' },
    { id: 'ice_ledge_e', x: 29, z: -2, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.2, color: '#9ec8e0', rimColor: '#38bdf8' },
    { id: 'ice_ledge_n', x: 0, z: -38, topY: 3.1, thickness: 3.1, shape: 'circle', radius: 5.5, color: '#9ec8e0', rimColor: '#7dd3fc' },
  ],
  walls: [
    // 6 glacial monolith pillars arranged around the central boss arena for line-of-sight cover
    { id: 'ice_pil_1', x: 21, z: 2, width: 3.4, depth: 3.4, height: 4.8 },
    { id: 'ice_pil_2', x: -21, z: 2, width: 3.4, depth: 3.4, height: 4.8 },
    { id: 'ice_pil_3', x: 18, z: -22, width: 3.4, depth: 3.4, height: 5.0 },
    { id: 'ice_pil_4', x: -18, z: -22, width: 3.4, depth: 3.4, height: 5.0 },
    { id: 'ice_pil_5', x: 0, z: -30, width: 4.2, depth: 3.0, height: 4.5 },
    { id: 'ice_pil_6', x: 0, z: 12, width: 3.8, depth: 2.8, height: 4.2 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [],
  turrets: [],
  enemies: [],
  safariTargets: [],
  boss: {
    templateId: 'kraken_crab',
    name: 'Крио-Колосс Ледника',
    title: 'Владыка Вечной Мерзлоты',
    homeX: 0,
    homeZ: -11,
    baseScale: 3.15,
    baseMaxHp: 1450,
    baseArmor: 12,
    baseMeleeDamage: 28,
    baseBoulderDamage: 42,
    baseChargeDamage: 52,
    primaryColor: '#3b6482',
    secondaryColor: '#38bdf8',
    accentColor: '#bae6fd',
  },
  props: [
    ...iceProps,
    { x: -34, z: 20, scale: 1.4, rotY: 0.7, kind: 'crystal' },
    { x: 34, z: 18, scale: 1.3, rotY: 1.9, kind: 'crystal' },
    { x: -36, z: -26, scale: 1.6, rotY: 2.6, kind: 'crystal' },
    { x: 36, z: -24, scale: 1.5, rotY: 0.3, kind: 'crystal' },
  ],
};

export default PLANET_ICE_BOSS_ARENA;
