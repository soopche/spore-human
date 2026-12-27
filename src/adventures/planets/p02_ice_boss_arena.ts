import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const iceProps: AdventurePropSpec[] = [];
for (let i = 0; i < 42; i++) {
  const a = (i / 42) * Math.PI * 2;
  const r = 68 + (i % 3) * 4.2;
  iceProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.6 + (i % 4) * 0.45,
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
  shortGoal: 'Победите Супер-Босса планеты',
  description:
    'Широкий ледяной амфитеатр с крио-гейзерами, колоннами-укрытиями и возвышениями для стрелков. Число фаз и запас здоровья босса растут от сложности планеты (1 фаза на 1-й сложности, до 3 фаз на максимальной).',
  mechanicsTag: '1–3 фазы · Крио-гейзеры · 4 архетипа босса',
  arenaRadius: 76,
  dropshipPos: { x: -12, z: 48 },
  playerSpawn: { x: 0, z: 38, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // 4 tactical raised glacial ledges overlooking the boss crater for archers & winged heroes
    { id: 'ice_ledge_w', x: -34, z: 2, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.5, color: '#9ec8e0', rimColor: '#38bdf8' },
    { id: 'ice_ledge_e', x: 34, z: 2, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.5, color: '#9ec8e0', rimColor: '#38bdf8' },
    { id: 'ice_ledge_nw', x: -24, z: -34, topY: 3.1, thickness: 3.1, shape: 'circle', radius: 5.2, color: '#9ec8e0', rimColor: '#7dd3fc' },
    { id: 'ice_ledge_ne', x: 24, z: -34, topY: 3.1, thickness: 3.1, shape: 'circle', radius: 5.2, color: '#9ec8e0', rimColor: '#7dd3fc' },
  ],
  walls: [
    // 6 glacial monolith pillars arranged around the central boss arena for line-of-sight cover
    { id: 'ice_pil_1', x: 23, z: 4, width: 3.5, depth: 3.5, height: 5.0 },
    { id: 'ice_pil_2', x: -23, z: 4, width: 3.5, depth: 3.5, height: 5.0 },
    { id: 'ice_pil_3', x: 20, z: -23, width: 3.5, depth: 3.5, height: 5.2 },
    { id: 'ice_pil_4', x: -20, z: -23, width: 3.5, depth: 3.5, height: 5.2 },
    { id: 'ice_pil_5', x: 0, z: -35, width: 4.4, depth: 3.0, height: 4.6 },
    { id: 'ice_pil_6', x: 0, z: 16, width: 4.0, depth: 2.8, height: 4.4 },
  ],
  keys: [],
  traps: [
    // 3 Cryo-Geyser thermal frost vents pulsing periodically around the battle ring
    { id: 'cryo_geyser_w', x: -16, z: -8, radius: 3.1, cycleSec: 4.6, phaseOffset: 0.4 },
    { id: 'cryo_geyser_e', x: 16, z: -8, radius: 3.1, cycleSec: 4.6, phaseOffset: 2.0 },
    { id: 'cryo_geyser_n', x: 0, z: -24, radius: 3.2, cycleSec: 4.8, phaseOffset: 3.4 },
  ],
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
    { x: -42, z: 24, scale: 1.5, rotY: 0.7, kind: 'crystal' },
    { x: 42, z: 22, scale: 1.4, rotY: 1.9, kind: 'crystal' },
    { x: -44, z: -28, scale: 1.7, rotY: 2.6, kind: 'crystal' },
    { x: 44, z: -26, scale: 1.6, rotY: 0.3, kind: 'crystal' },
  ],
};

export default PLANET_ICE_BOSS_ARENA;
