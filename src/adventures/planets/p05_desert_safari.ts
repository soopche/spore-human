import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const desertProps: AdventurePropSpec[] = [];
for (let i = 0; i < 36; i++) {
  const a = (i / 36) * Math.PI * 2;
  const r = 58 + (i % 3) * 3.8;
  desertProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.6 + (i % 4) * 0.45,
    rotY: (i * 1.13) % (Math.PI * 2),
    kind: i % 3 === 0 ? 'spire' : 'boulder',
  });
}

export const PLANET_DESERT_SAFARI: AdventurePlanetDefinition = {
  id: 'p05_desert_safari',
  defaultPlanetName: 'Солярис II',
  biome: 'desert',
  questType: 'safari_capture',
  defaultGravity: 1.12,
  skyColor: '#d99a5b',
  fogColor: '#cc9761',
  groundHex: '#c9985c',
  groundAltHex: '#b57f45',
  rockHex: '#855834',
  accentHex: '#fbbf24',
  hazardHex: '#d97706',
  sunHex: '#ffe8b8',
  hemiSkyHex: '#f6c88a',
  hemiGroundHex: '#634124',
  relicName: 'Солнечная Капсула Биосферы',
  title: 'Сафари песчаных дюн',
  shortGoal: 'Выследите и поймайте 3 редких вида [E]',
  description:
    'Пустынный заповедник с песчаными каньонами. Выследите 3 редких существ, ослабьте их выстрелами или ударами (они не гибнут!) и телепортируйте на корабль клавишей [E].',
  arenaRadius: 64,
  dropshipPos: { x: -10, z: 39 },
  playerSpawn: { x: 0, z: 30, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // Natural sandstone mesas for scouting the desert dunes
    { id: 'dune_mesa_c', x: 0, z: -4, topY: 2.3, thickness: 2.3, shape: 'circle', radius: 6.2, color: '#b88246', rimColor: '#fbbf24' },
    { id: 'dune_mesa_w', x: -30, z: -14, topY: 2.8, thickness: 2.8, shape: 'circle', radius: 5.5, color: '#a8743c', rimColor: '#f59e0b' },
    { id: 'dune_mesa_e', x: 30, z: -12, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.5, color: '#a8743c', rimColor: '#f59e0b' },
  ],
  walls: [
    // Low canyon rock ribs providing ambush cover
    { id: 'dune_rib_1', x: -16, z: 10, width: 7, depth: 2.6, height: 3.4 },
    { id: 'dune_rib_2', x: 16, z: 8, width: 7, depth: 2.6, height: 3.4 },
    { id: 'dune_rib_3', x: 0, z: -24, width: 9, depth: 2.8, height: 3.8 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [],
  turrets: [],
  enemies: [
    { id: 'dune_pred_1', name: 'Барханный Хищник', x: -20, z: -6, scale: 1.18, hp: 140, damage: 17 },
    { id: 'dune_pred_2', name: 'Песчаный Сталкер', x: 20, z: -8, scale: 1.16, hp: 135, damage: 16 },
    { id: 'dune_pred_3', name: 'Ядовитый Пескоплюй', x: 2, z: -32, isRanged: true, scale: 1.12, hp: 120, damage: 15 },
  ],
  safariTargets: [
    { id: 'safari_1', speciesName: 'Дюнный Скорпид', x: -24, z: -24, maxHp: 190, speed: 6.5, accentColor: '#fbbf24' },
    { id: 'safari_2', speciesName: 'Золотой Пескоход', x: 2, z: -38, maxHp: 210, speed: 7.2, accentColor: '#38bdf8' },
    { id: 'safari_3', speciesName: 'Барханный Спринтер', x: 26, z: -22, maxHp: 195, speed: 7.8, accentColor: '#34d399' },
  ],
  boss: null,
  props: [
    ...desertProps,
    { x: -26, z: 22, scale: 1.4, rotY: 0.5, kind: 'spire' },
    { x: 26, z: 22, scale: 1.3, rotY: 1.8, kind: 'boulder' },
    { x: -12, z: -18, scale: 1.2, rotY: 2.2, kind: 'boulder' },
    { x: 14, z: -18, scale: 1.4, rotY: 0.9, kind: 'spire' },
  ],
};

export default PLANET_DESERT_SAFARI;
