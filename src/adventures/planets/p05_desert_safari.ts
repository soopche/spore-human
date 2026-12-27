import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const desertProps: AdventurePropSpec[] = [];
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * Math.PI * 2;
  const r = 84 + (i % 3) * 4.4;
  desertProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.7 + (i % 4) * 0.5,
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
  shortGoal: 'Выследите 3 редких вида [E] и переживите стаи хищников',
  description:
    'Огромный пустынный заповедник с каньонами, песчаными гейзерами и агрессивными стаями. Поимка каждого редкого вида вызывает волну хищников и Элитных Альф!',
  mechanicsTag: 'Большой каньон · Волны хищников · Элитные Альфы',
  arenaRadius: 94,
  dropshipPos: { x: -14, z: 62 },
  playerSpawn: { x: 0, z: 52, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // 5 natural sandstone mesas for scouting the expansive desert canyon
    { id: 'dune_mesa_c', x: 0, z: -2, topY: 2.4, thickness: 2.4, shape: 'circle', radius: 6.8, color: '#b88246', rimColor: '#fbbf24' },
    { id: 'dune_mesa_w', x: -40, z: -12, topY: 2.9, thickness: 2.9, shape: 'circle', radius: 6.0, color: '#a8743c', rimColor: '#f59e0b' },
    { id: 'dune_mesa_e', x: 40, z: -10, topY: 2.8, thickness: 2.8, shape: 'circle', radius: 6.0, color: '#a8743c', rimColor: '#f59e0b' },
    { id: 'dune_mesa_nw', x: -24, z: -44, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.8, color: '#ad783e', rimColor: '#fbbf24' },
    { id: 'dune_mesa_ne', x: 24, z: -44, topY: 2.6, thickness: 2.6, shape: 'circle', radius: 5.8, color: '#ad783e', rimColor: '#fbbf24' },
  ],
  walls: [
    // Canyon rock ribs providing ambush cover
    { id: 'dune_rib_1', x: -22, z: 18, width: 9, depth: 2.8, height: 3.8 },
    { id: 'dune_rib_2', x: 22, z: 16, width: 9, depth: 2.8, height: 3.8 },
    { id: 'dune_rib_3', x: 0, z: -26, width: 11, depth: 3.0, height: 4.2 },
    { id: 'dune_rib_4', x: -34, z: -28, width: 8, depth: 2.8, height: 3.8 },
    { id: 'dune_rib_5', x: 34, z: -28, width: 8, depth: 2.8, height: 3.8 },
  ],
  keys: [],
  traps: [
    // 3 Thermal Sand-Geyser hazards in canyon passes
    { id: 'sand_geyser_1', x: -16, z: 4, radius: 3.1, cycleSec: 4.2, phaseOffset: 0.3 },
    { id: 'sand_geyser_2', x: 16, z: 4, radius: 3.1, cycleSec: 4.2, phaseOffset: 2.1 },
    { id: 'sand_geyser_3', x: 0, z: -42, radius: 3.4, cycleSec: 4.0, phaseOffset: 1.2 },
  ],
  puzzlePlates: [],
  turrets: [],
  enemies: [
    { id: 'dune_alpha_0', name: 'Вожак Каньона (Альфа)', x: 0, z: -14, isElite: true, scale: 1.55, hp: 410, damage: 23 },
    { id: 'dune_pred_1', name: 'Барханный Хищник', x: -26, z: -4, scale: 1.2, hp: 170, damage: 18 },
    { id: 'dune_pred_2', name: 'Песчаный Сталкер', x: 26, z: -6, scale: 1.2, hp: 170, damage: 18 },
    { id: 'dune_pred_3', name: 'Ядовитый Пескоплюй', x: -14, z: -34, isRanged: true, scale: 1.15, hp: 145, damage: 17 },
    { id: 'dune_pred_4', name: 'Ядовитый Пескоплюй', x: 14, z: -34, isRanged: true, scale: 1.15, hp: 145, damage: 17 },
    { id: 'dune_pred_5', name: 'Каньонный Охотник', x: -38, z: -34, scale: 1.24, hp: 185, damage: 19 },
    { id: 'dune_pred_6', name: 'Каньонный Охотник', x: 38, z: -34, scale: 1.24, hp: 185, damage: 19 },
  ],
  safariTargets: [
    { id: 'safari_1', speciesName: 'Дюнный Скорпид', x: -36, z: -32, maxHp: 210, speed: 6.8, accentColor: '#fbbf24' },
    { id: 'safari_2', speciesName: 'Золотой Пескоход', x: 2, z: -56, maxHp: 230, speed: 7.4, accentColor: '#38bdf8' },
    { id: 'safari_3', speciesName: 'Барханный Спринтер', x: 38, z: -30, maxHp: 215, speed: 7.9, accentColor: '#34d399' },
  ],
  boss: null,
  props: [
    ...desertProps,
    { x: -38, z: 32, scale: 1.5, rotY: 0.5, kind: 'spire' },
    { x: 38, z: 30, scale: 1.4, rotY: 1.8, kind: 'boulder' },
    { x: -18, z: -22, scale: 1.4, rotY: 2.2, kind: 'boulder' },
    { x: 18, z: -22, scale: 1.5, rotY: 0.9, kind: 'spire' },
  ],
};

export default PLANET_DESERT_SAFARI;
