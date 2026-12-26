import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const crystalProps: AdventurePropSpec[] = [];
for (let i = 0; i < 38; i++) {
  const a = (i / 38) * Math.PI * 2;
  const r = 58 + (i % 3) * 3.5;
  crystalProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.5 + (i % 4) * 0.5,
    rotY: (i * 1.31) % (Math.PI * 2),
    kind: i % 3 === 0 ? 'spire' : 'crystal',
  });
}

export const PLANET_CRYSTAL_RUINS_PUZZLE: AdventurePlanetDefinition = {
  id: 'p03_crystal_ruins_puzzle',
  defaultPlanetName: 'Этерия V',
  biome: 'crystal',
  questType: 'puzzle_ruins',
  defaultGravity: 0.72,
  skyColor: '#3b2d6b',
  fogColor: '#483575',
  groundHex: '#3c2e5c',
  groundAltHex: '#513c80',
  rockHex: '#281e42',
  accentHex: '#c084fc',
  hazardHex: '#38bdf8',
  sunHex: '#f0dbff',
  hemiSkyHex: '#a78bfa',
  hemiGroundHex: '#211838',
  relicName: 'Звёздный Резонатор Этерии',
  title: 'Кристальные руины',
  shortGoal: 'Активируйте 4 энергоплиты и откройте реликвию',
  description:
    'Планета с низкой гравитацией (0.72g). Встаньте с отрядом или взлетите на крыльях к 4 кристальным энергоплитам на террасах, чтобы снять щит с центрального хранилища.',
  arenaRadius: 64,
  dropshipPos: { x: -10, z: 39 },
  playerSpawn: { x: 0, z: 30, yaw: Math.PI },
  relicPos: { x: 0, z: -6 },
  flagPos: null,
  platforms: [
    // Stepping-stone terraces leading up to the elevated NW & NE crystal plates
    { id: 'crys_step_nw', x: -10, z: -18, topY: 1.3, thickness: 1.3, shape: 'circle', radius: 3.6, color: '#533f85', rimColor: '#c084fc' },
    { id: 'crys_step_ne', x: 10, z: -18, topY: 1.3, thickness: 1.3, shape: 'circle', radius: 3.6, color: '#533f85', rimColor: '#c084fc' },
    { id: 'crys_plat_nw', x: -16, z: -22, topY: 2.5, thickness: 2.5, shape: 'circle', radius: 5.2, color: '#5b4494', rimColor: '#38bdf8' },
    { id: 'crys_plat_ne', x: 16, z: -22, topY: 2.5, thickness: 2.5, shape: 'circle', radius: 5.2, color: '#5b4494', rimColor: '#38bdf8' },
  ],
  walls: [
    // Ancient broken temple arches framing the central relic plaza
    { id: 'crys_arch_w', x: -11, z: -6, width: 2.2, depth: 9, height: 4.4 },
    { id: 'crys_arch_e', x: 11, z: -6, width: 2.2, depth: 9, height: 4.4 },
    { id: 'crys_arch_n', x: 0, z: -16, width: 9, depth: 2.2, height: 4.6 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [
    { id: 'plate_se', x: 17, z: 10, elevation: 0, radius: 3.3, label: 'Кристалл Юго-Востока' },
    { id: 'plate_sw', x: -17, z: 10, elevation: 0, radius: 3.3, label: 'Кристалл Юго-Запада' },
    { id: 'plate_nw', x: -16, z: -22, elevation: 2.5, radius: 3.4, label: 'Высокий кристалл Северо-Запада' },
    { id: 'plate_ne', x: 16, z: -22, elevation: 2.5, radius: 3.4, label: 'Высокий кристалл Северо-Востока' },
  ],
  turrets: [],
  enemies: [
    { id: 'crys_g1', name: 'Хранитель Плит', x: -12, z: 8, scale: 1.18, hp: 145, damage: 17 },
    { id: 'crys_g2', name: 'Энерго-Сталкер', x: 12, z: 8, isRanged: true, scale: 1.12, hp: 120, damage: 15 },
    { id: 'crys_g3', name: 'Кристальный Страж', x: -12, z: -15, scale: 1.24, hp: 160, damage: 18 },
    { id: 'crys_g4', name: 'Призмо-Стрелок', x: 12, z: -15, isRanged: true, scale: 1.12, hp: 125, damage: 16 },
  ],
  safariTargets: [],
  boss: null,
  props: [
    ...crystalProps,
    { x: -29, z: 22, scale: 1.4, rotY: 0.4, kind: 'crystal' },
    { x: 29, z: 20, scale: 1.5, rotY: 1.2, kind: 'crystal' },
    { x: -32, z: -8, scale: 1.7, rotY: 2.1, kind: 'crystal' },
    { x: 32, z: -8, scale: 1.6, rotY: 0.8, kind: 'crystal' },
    { x: 0, z: -34, scale: 2.1, rotY: 0.1, kind: 'spire' },
  ],
};

export default PLANET_CRYSTAL_RUINS_PUZZLE;
