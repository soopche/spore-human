import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const perimeterProps: AdventurePropSpec[] = [];
for (let i = 0; i < 36; i++) {
  const a = (i / 36) * Math.PI * 2;
  const r = 58 + (i % 3) * 3.5;
  perimeterProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.6 + (i % 4) * 0.45,
    rotY: (i * 1.17) % (Math.PI * 2),
    kind: i % 2 === 0 ? 'spire' : 'boulder',
  });
}

export const PLANET_LAVA_LABYRINTH: AdventurePlanetDefinition = {
  id: 'p01_lava_labyrinth',
  defaultPlanetName: 'Пирокс IX',
  biome: 'volcanic',
  questType: 'labyrinth',
  defaultGravity: 1.18,
  skyColor: '#4c1d18',
  fogColor: '#5e2c1e',
  groundHex: '#3b2b27',
  groundAltHex: '#593327',
  rockHex: '#2c2423',
  accentHex: '#f97316',
  hazardHex: '#ef4444',
  sunHex: '#ffbb80',
  hemiSkyHex: '#d96b38',
  hemiGroundHex: '#261411',
  relicName: 'Магмовое Ядро Пирокса',
  title: 'Огненный лабиринт',
  shortGoal: 'Активируйте 3 энергоключа и заберите реликвию',
  description:
    'Обсидиановый лабиринт 15×15 в кратере вулкана с высокими стенами и куполом против перелёта. Обходите 4 типа ловушек, найдите 3 ключа и победите Хранителя Хранилища.',
  mechanicsTag: 'Лабиринт 15×15 · 4 типа ловушек · Туман войны · 16 врагов',
  arenaRadius: 64,
  dropshipPos: { x: -10, z: 39 },
  playerSpawn: { x: 0, z: 30, yaw: Math.PI },
  relicPos: { x: 0, z: -6 },
  flagPos: null,
  platforms: [
    // Low basalt observation ledge near east corridor for archers/wings
    { id: 'lava_ledge_e', x: 28, z: 8, topY: 2.2, thickness: 2.2, shape: 'circle', radius: 4.5, color: '#47302a', rimColor: '#f97316' },
    { id: 'lava_ledge_w', x: -28, z: -18, topY: 2.4, thickness: 2.4, shape: 'circle', radius: 4.5, color: '#47302a', rimColor: '#f97316' },
  ],
  walls: [
    // Outer obsidian ring with generous 10m South gate facing spawn + North passage
    { id: 'lab_s_l', x: -14.5, z: 16, width: 15, depth: 2.0, height: 5.6 },
    { id: 'lab_s_r', x: 14.5, z: 16, width: 15, depth: 2.0, height: 5.6 },
    { id: 'lab_n_l', x: -13, z: -28, width: 18, depth: 2.0, height: 5.6 },
    { id: 'lab_n_r', x: 13, z: -28, width: 18, depth: 2.0, height: 5.6 },
    { id: 'lab_w_1', x: -22, z: -17, width: 2.0, depth: 20, height: 5.6 },
    { id: 'lab_w_2', x: -22, z: 6, width: 2.0, depth: 18, height: 5.6 },
    { id: 'lab_e_1', x: 22, z: -17, width: 2.0, depth: 20, height: 5.6 },
    { id: 'lab_e_2', x: 22, z: 6, width: 2.0, depth: 18, height: 5.6 },
    // Inner sanctuary ring with wide North & East doorways
    { id: 'lab_in_s', x: 0, z: 5.5, width: 15, depth: 1.9, height: 4.8 },
    { id: 'lab_in_w', x: -11.5, z: -6, width: 1.9, depth: 15, height: 4.8 },
    { id: 'lab_in_n', x: -5.2, z: -17.5, width: 11, depth: 1.9, height: 4.8 },
    { id: 'lab_in_e', x: 11.5, z: -1.2, width: 1.9, depth: 11, height: 4.8 },
    // Tactical baffles creating wide >= 6m corridors
    { id: 'lab_baf_1', x: 16.5, z: -2, width: 9, depth: 1.8, height: 4.6 },
    { id: 'lab_baf_2', x: -16.5, z: -11, width: 9, depth: 1.8, height: 4.6 },
    { id: 'lab_baf_3', x: 3, z: -22.5, width: 1.8, depth: 8, height: 4.6 },
  ],
  keys: [
    { id: 'key_alpha', x: -17.2, z: 9.5, hidden: false, label: 'Магмовый ключ Альфа' },
    { id: 'key_beta', x: 17.5, z: -22.2, hidden: true, label: 'Скрытый ключ Бета' },
    { id: 'key_gamma', x: -16.8, z: -22.4, hidden: true, label: 'Скрытый ключ Гамма' },
  ],
  traps: [
    { id: 'lava_trap_1', x: 0, z: 10.5, radius: 2.8, cycleSec: 3.4, phaseOffset: 0 },
    { id: 'lava_trap_2', x: 16.5, z: -10, radius: 2.8, cycleSec: 3.7, phaseOffset: 1.1 },
    { id: 'lava_trap_3', x: -16.5, z: -1, radius: 2.8, cycleSec: 3.5, phaseOffset: 2.2 },
    { id: 'lava_trap_4', x: 0, z: -22.5, radius: 2.9, cycleSec: 3.2, phaseOffset: 0.6 },
    { id: 'lava_trap_5', x: 6.5, z: -13.5, radius: 2.4, cycleSec: 3.9, phaseOffset: 1.8 },
  ],
  puzzlePlates: [],
  turrets: [],
  enemies: [
    { id: 'lava_g1', name: 'Обсидиановый Страж', x: -15, z: 6, scale: 1.24, hp: 165, damage: 19 },
    { id: 'lava_g2', name: 'Огненный Плеватель', x: 15, z: 4, isRanged: true, scale: 1.08, hp: 120, damage: 15 },
    { id: 'lava_g3', name: 'Страж Кальдеры', x: 15, z: -18, scale: 1.25, hp: 170, damage: 20 },
    { id: 'lava_g4', name: 'Магмовый Стрелок', x: -15, z: -18, isRanged: true, scale: 1.1, hp: 125, damage: 16 },
    { id: 'lava_g5', name: 'Хранитель Хранилища', x: 5, z: -9, scale: 1.38, hp: 220, damage: 22 },
  ],
  safariTargets: [],
  boss: null,
  props: [
    ...perimeterProps,
    { x: -32, z: 24, scale: 1.3, rotY: 0.5, kind: 'spire' },
    { x: 34, z: 22, scale: 1.5, rotY: 1.7, kind: 'spire' },
    { x: -35, z: -4, scale: 1.4, rotY: 2.4, kind: 'boulder' },
    { x: 35, z: -22, scale: 1.6, rotY: 3.1, kind: 'spire' },
  ],
};

export default PLANET_LAVA_LABYRINTH;
