import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const crystalProps: AdventurePropSpec[] = [];
for (let i = 0; i < 46; i++) {
  const a = (i / 46) * Math.PI * 2;
  const r = 77 + (i % 3) * 4.2;
  crystalProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.7 + (i % 4) * 0.55,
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
  shortGoal: 'Активируйте 4 энергоплиты и победите засады храма',
  description:
    'Древний храмовый комплекс с низкой гравитацией (0.72g), кристальными турелями и импульсными ловушками. Каждая активированная плита вызывает подкрепление стражей храма!',
  mechanicsTag: '4 плиты с засадами · 2 турели · 12+ стражей',
  arenaRadius: 86,
  dropshipPos: { x: -14, z: 55 },
  playerSpawn: { x: 0, z: 45, yaw: Math.PI },
  relicPos: { x: 0, z: -10 },
  flagPos: null,
  platforms: [
    // Stepping-stone terraces leading up to the elevated NW & NE crystal plate decks
    { id: 'crys_step_nw', x: -16, z: -20, topY: 1.5, thickness: 1.5, shape: 'circle', radius: 4.2, color: '#533f85', rimColor: '#c084fc' },
    { id: 'crys_step_ne', x: 16, z: -20, topY: 1.5, thickness: 1.5, shape: 'circle', radius: 4.2, color: '#533f85', rimColor: '#c084fc' },
    { id: 'crys_plat_nw', x: -27, z: -30, topY: 2.9, thickness: 2.9, shape: 'circle', radius: 6.2, color: '#5b4494', rimColor: '#38bdf8' },
    { id: 'crys_plat_ne', x: 27, z: -30, topY: 2.9, thickness: 2.9, shape: 'circle', radius: 6.2, color: '#5b4494', rimColor: '#38bdf8' },
    // Flanking sentry observation pedestals
    { id: 'crys_deck_sw', x: -28, z: 16, topY: 1.7, thickness: 1.7, shape: 'circle', radius: 5.0, color: '#4d3a7a', rimColor: '#c084fc' },
    { id: 'crys_deck_se', x: 28, z: 16, topY: 1.7, thickness: 1.7, shape: 'circle', radius: 5.0, color: '#4d3a7a', rimColor: '#c084fc' },
  ],
  walls: [
    // Ancient temple arches and flank barricades creating rich cover combat
    { id: 'crys_arch_w', x: -14, z: -10, width: 2.4, depth: 11, height: 4.8 },
    { id: 'crys_arch_e', x: 14, z: -10, width: 2.4, depth: 11, height: 4.8 },
    { id: 'crys_arch_n', x: 0, z: -24, width: 12, depth: 2.4, height: 5.0 },
    { id: 'crys_bar_sw', x: -16, z: 18, width: 8, depth: 2.2, height: 3.8 },
    { id: 'crys_bar_se', x: 16, z: 18, width: 8, depth: 2.2, height: 3.8 },
  ],
  keys: [],
  traps: [
    // 4 Arcane Pulse Traps guarding approaches to terraces and the central vault
    { id: 'crys_pulse_1', x: -20, z: 12, radius: 3.0, cycleSec: 3.6, phaseOffset: 0.2 },
    { id: 'crys_pulse_2', x: 20, z: 12, radius: 3.0, cycleSec: 3.6, phaseOffset: 1.9 },
    { id: 'crys_pulse_3', x: -14, z: -26, radius: 3.1, cycleSec: 3.4, phaseOffset: 0.9 },
    { id: 'crys_pulse_4', x: 14, z: -26, radius: 3.1, cycleSec: 3.4, phaseOffset: 2.5 },
  ],
  puzzlePlates: [
    { id: 'plate_se', x: 28, z: 16, elevation: 1.7, radius: 3.4, label: 'Кристалл Юго-Востока' },
    { id: 'plate_sw', x: -28, z: 16, elevation: 1.7, radius: 3.4, label: 'Кристалл Юго-Запада' },
    { id: 'plate_nw', x: -27, z: -30, elevation: 2.9, radius: 3.5, label: 'Высокий кристалл Северо-Запада' },
    { id: 'plate_ne', x: 27, z: -30, elevation: 2.9, radius: 3.5, label: 'Высокий кристалл Северо-Востока' },
  ],
  turrets: [
    { id: 'crys_turret_w', x: -17, z: -36, hp: 210, fireRange: 36 },
    { id: 'crys_turret_e', x: 17, z: -36, hp: 210, fireRange: 36 },
  ],
  enemies: [
    // Vault & Temple Elites
    { id: 'crys_cap', name: 'Верховный Страж Руин', x: 0, z: -4, isElite: true, hasShield: true, scale: 1.62, hp: 520, damage: 24 },
    { id: 'crys_sent', name: 'Призматический Голем', x: 0, z: -18, isElite: true, hasShield: true, scale: 1.48, hp: 440, damage: 22 },
    // Shielded Wardens guarding plates
    { id: 'crys_g1', name: 'Щитоносец Храма', x: -22, z: 18, hasShield: true, scale: 1.24, hp: 210, damage: 19 },
    { id: 'crys_g2', name: 'Щитоносец Храма', x: 22, z: 18, hasShield: true, scale: 1.24, hp: 210, damage: 19 },
    { id: 'crys_g3', name: 'Кристальный Страж', x: -24, z: -26, hasShield: true, scale: 1.28, hp: 230, damage: 20 },
    { id: 'crys_g4', name: 'Кристальный Страж', x: 24, z: -26, hasShield: true, scale: 1.28, hp: 230, damage: 20 },
    // Ranged Prism Snipers
    { id: 'crys_s1', name: 'Призмо-Стрелок', x: -12, z: 10, isRanged: true, scale: 1.14, hp: 155, damage: 17 },
    { id: 'crys_s2', name: 'Призмо-Стрелок', x: 12, z: 10, isRanged: true, scale: 1.14, hp: 155, damage: 17 },
    { id: 'crys_s3', name: 'Лучевой Снайпер', x: 0, z: -32, isRanged: true, scale: 1.16, hp: 165, damage: 18 },
    // Flying Crystal Drones patrolling the sanctuary
    { id: 'crys_d1', name: 'Кристальный Дрон', x: -18, z: -4, y: 5.5, isFlying: true, isRanged: true, scale: 1.12, hp: 145, damage: 16 },
    { id: 'crys_d2', name: 'Кристальный Дрон', x: 18, z: -4, y: 5.8, isFlying: true, isRanged: true, scale: 1.12, hp: 145, damage: 16 },
    { id: 'crys_d3', name: 'Осколочный Охотник', x: 0, z: 22, y: 5.0, isFlying: true, scale: 1.18, hp: 160, damage: 18 },
  ],
  safariTargets: [],
  boss: null,
  props: [
    ...crystalProps,
    { x: -42, z: 30, scale: 1.6, rotY: 0.4, kind: 'crystal' },
    { x: 42, z: 28, scale: 1.6, rotY: 1.2, kind: 'crystal' },
    { x: -46, z: -10, scale: 1.9, rotY: 2.1, kind: 'crystal' },
    { x: 46, z: -10, scale: 1.8, rotY: 0.8, kind: 'crystal' },
    { x: 0, z: -48, scale: 2.4, rotY: 0.1, kind: 'spire' },
  ],
};

export default PLANET_CRYSTAL_RUINS_PUZZLE;
