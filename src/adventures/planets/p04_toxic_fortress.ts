import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const toxicProps: AdventurePropSpec[] = [];
for (let i = 0; i < 36; i++) {
  const a = (i / 36) * Math.PI * 2;
  const r = 58 + (i % 3) * 3.5;
  toxicProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.5 + (i % 4) * 0.45,
    rotY: (i * 0.87) % (Math.PI * 2),
    kind: i % 2 === 0 ? 'flora' : 'boulder',
  });
}

export const PLANET_TOXIC_FORTRESS: AdventurePlanetDefinition = {
  id: 'p04_toxic_fortress',
  defaultPlanetName: 'Миазма VI',
  biome: 'toxic',
  questType: 'base_assault',
  defaultGravity: 1.04,
  skyColor: '#486636',
  fogColor: '#5a703a',
  groundHex: '#3f5229',
  groundAltHex: '#566b2d',
  rockHex: '#333b2e',
  accentHex: '#a3e635',
  hazardHex: '#84cc16',
  sunHex: '#e3f7a8',
  hemiSkyHex: '#a3cf59',
  hemiGroundHex: '#253019',
  relicName: 'Мутагенный Генератор Цитадели',
  title: 'Штурм кислотной крепости',
  shortGoal: 'Уничтожьте 4 турели и победите командира базы',
  description:
    'Укреплённая база в кислотных топях. Пробейте южные ворота (или перелетите стену на крыльях!), уничтожьте 4 турели и одолейте командира, чтобы захватить планету.',
  arenaRadius: 64,
  dropshipPos: { x: -10, z: 39 },
  playerSpawn: { x: 0, z: 30, yaw: Math.PI },
  relicPos: null,
  flagPos: { x: 0, z: -16 },
  platforms: [
    // Forward sniper mound outside South Gate
    { id: 'tox_mound_w', x: -24, z: 14, topY: 1.8, thickness: 1.8, shape: 'circle', radius: 4.4, color: '#4c5f33', rimColor: '#a3e635' },
    { id: 'tox_mound_e', x: 24, z: 14, topY: 1.8, thickness: 1.8, shape: 'circle', radius: 4.4, color: '#4c5f33', rimColor: '#a3e635' },
  ],
  walls: [
    // Destructible South Gate + Fortified Perimeter Walls around (-18..18, -32..4)
    { id: 'base_gate', x: 0, z: 4, width: 7.5, depth: 2.3, height: 5.2, destructible: true, isGate: true, maxHp: 280 },
    { id: 'base_s_l', x: -11.2, z: 4, width: 14.5, depth: 2.3, height: 5.6, destructible: true, maxHp: 320 },
    { id: 'base_s_r', x: 11.2, z: 4, width: 14.5, depth: 2.3, height: 5.6, destructible: true, maxHp: 320 },
    { id: 'base_n', x: 0, z: -32, width: 36, depth: 2.3, height: 5.8, destructible: true, maxHp: 340 },
    { id: 'base_w', x: -18, z: -14, width: 2.3, depth: 36, height: 5.8, destructible: true, maxHp: 340 },
    { id: 'base_e', x: 18, z: -14, width: 2.3, depth: 36, height: 5.8, destructible: true, maxHp: 340 },
  ],
  keys: [],
  traps: [
    { id: 'acid_pool_1', x: -9, z: 12, radius: 2.6, cycleSec: 3.6, phaseOffset: 0.4 },
    { id: 'acid_pool_2', x: 9, z: 12, radius: 2.6, cycleSec: 3.6, phaseOffset: 2.0 },
  ],
  puzzlePlates: [],
  turrets: [
    { id: 'turret_sw', x: -15.5, z: 1.5, hp: 175, fireRange: 30 },
    { id: 'turret_se', x: 15.5, z: 1.5, hp: 175, fireRange: 30 },
    { id: 'turret_nw', x: -15.5, z: -28.5, hp: 185, fireRange: 30 },
    { id: 'turret_ne', x: 15.5, z: -28.5, hp: 185, fireRange: 30 },
  ],
  enemies: [
    {
      id: 'base_commander',
      name: 'Командир Кислотной Цитадели',
      x: 0,
      z: -12,
      isCommander: true,
      scale: 1.88,
      hp: 540,
      damage: 28,
    },
    { id: 'base_t1', name: 'Штурмовик Ворот', x: 0, z: 9, scale: 1.18, hp: 150, damage: 17 },
    { id: 'base_t2', name: 'Кислотный Пехотинец', x: -8, z: -4, scale: 1.15, hp: 145, damage: 17 },
    { id: 'base_t3', name: 'Кислотный Пехотинец', x: 8, z: -4, scale: 1.15, hp: 145, damage: 17 },
    { id: 'base_t4', name: 'Плазма-Стрелок Базы', x: -9, z: -18, isRanged: true, scale: 1.1, hp: 125, damage: 16 },
    { id: 'base_t5', name: 'Плазма-Стрелок Базы', x: 9, z: -18, isRanged: true, scale: 1.1, hp: 125, damage: 16 },
  ],
  safariTargets: [],
  boss: null,
  props: [
    ...toxicProps,
    { x: -30, z: 24, scale: 1.4, rotY: 0.4, kind: 'flora' },
    { x: 30, z: 22, scale: 1.5, rotY: 1.6, kind: 'flora' },
    { x: -34, z: -12, scale: 1.5, rotY: 2.5, kind: 'boulder' },
    { x: 34, z: -16, scale: 1.6, rotY: 0.9, kind: 'flora' },
  ],
};

export default PLANET_TOXIC_FORTRESS;
