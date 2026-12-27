import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const toxicProps: AdventurePropSpec[] = [];
for (let i = 0; i < 54; i++) {
  const a = (i / 54) * Math.PI * 2;
  const r = 102 + (i % 4) * 3.8;
  toxicProps.push({
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    scale: 1.8 + (i % 4) * 0.55,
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
  shortGoal: 'Уничтожьте 2 генератора, 6 турелей и командира цитадели',
  description:
    'Огромный укреплённый город-крепость с внешним и внутренним периметром, двумя энергогенераторами щита, шестью турелями и крупным гарнизоном. Уничтожьте оба генератора в боковых отсеках, чтобы снять -40% броню с командира, прорвитесь в цитадель и захватите планету!',
  mechanicsTag: 'Гигантская база · 2 генератора · 6 турелей · Подкрепления',
  arenaRadius: 112,
  dropshipPos: { x: -18, z: 76 },
  playerSpawn: { x: 0, z: 66, yaw: Math.PI },
  relicPos: null,
  flagPos: { x: 0, z: -48 },
  platforms: [
    // Forward sniper mounds outside the Outer Bastion Gate
    { id: 'tox_mound_sw', x: -30, z: 42, topY: 2.0, thickness: 2.0, shape: 'circle', radius: 5.2, color: '#4c5f33', rimColor: '#a3e635' },
    { id: 'tox_mound_se', x: 30, z: 42, topY: 2.0, thickness: 2.0, shape: 'circle', radius: 5.2, color: '#4c5f33', rimColor: '#a3e635' },
    // Mid-courtyard tactical artillery bunkers overlooking the Generator Compounds
    { id: 'tox_bunker_w', x: -15, z: 8, topY: 2.3, thickness: 2.3, shape: 'circle', radius: 4.8, color: '#3f5129', rimColor: '#84cc16' },
    { id: 'tox_bunker_e', x: 15, z: 8, topY: 2.3, thickness: 2.3, shape: 'circle', radius: 4.8, color: '#3f5129', rimColor: '#84cc16' },
  ],
  walls: [
    // OUTER BASTION RING (z = 26, spanning x = -46..46)
    { id: 'base_gate', x: 0, z: 26, width: 9.5, depth: 2.6, height: 5.8, destructible: true, isGate: true, maxHp: 540 },
    { id: 'base_s_l1', x: -14.5, z: 26, width: 19.5, depth: 2.6, height: 6.2, destructible: true, maxHp: 460 },
    { id: 'base_s_l2', x: -35.5, z: 26, width: 22.0, depth: 2.6, height: 6.2, destructible: true, maxHp: 460 },
    { id: 'base_s_r1', x: 14.5, z: 26, width: 19.5, depth: 2.6, height: 6.2, destructible: true, maxHp: 460 },
    { id: 'base_s_r2', x: 35.5, z: 26, width: 22.0, depth: 2.6, height: 6.2, destructible: true, maxHp: 460 },
    // Outer West / East / North Fortress Walls
    { id: 'base_w_s', x: -46, z: 5, width: 2.6, depth: 42, height: 6.4, destructible: true, maxHp: 520 },
    { id: 'base_w_n', x: -46, z: -37, width: 2.6, depth: 42, height: 6.4, destructible: true, maxHp: 520 },
    { id: 'base_e_s', x: 46, z: 5, width: 2.6, depth: 42, height: 6.4, destructible: true, maxHp: 520 },
    { id: 'base_e_n', x: 46, z: -37, width: 2.6, depth: 42, height: 6.4, destructible: true, maxHp: 520 },
    { id: 'base_n_l', x: -23, z: -58, width: 46, depth: 2.6, height: 6.6, destructible: true, maxHp: 560 },
    { id: 'base_n_r', x: 23, z: -58, width: 46, depth: 2.6, height: 6.6, destructible: true, maxHp: 560 },
    // West & East Shield Generator Compound Front Shields
    { id: 'gen_wall_w', x: -24, z: -4, width: 2.2, depth: 14, height: 4.6, destructible: true, maxHp: 360 },
    { id: 'gen_wall_e', x: 24, z: -4, width: 2.2, depth: 14, height: 4.6, destructible: true, maxHp: 360 },
    // INNER CITADEL FORTIFICATION (z = -24)
    { id: 'citadel_gate', x: 0, z: -24, width: 8.8, depth: 2.5, height: 5.6, destructible: true, isGate: true, maxHp: 480 },
    { id: 'citadel_w', x: -16.5, z: -24, width: 24, depth: 2.5, height: 6.0, destructible: true, maxHp: 460 },
    { id: 'citadel_e', x: 16.5, z: -24, width: 24, depth: 2.5, height: 6.0, destructible: true, maxHp: 460 },
  ],
  keys: [],
  traps: [
    // Acid hazard pools guarding outer approach & flank lanes
    { id: 'acid_pool_1', x: -12, z: 35, radius: 3.0, cycleSec: 3.6, phaseOffset: 0.4 },
    { id: 'acid_pool_2', x: 12, z: 35, radius: 3.0, cycleSec: 3.6, phaseOffset: 2.0 },
    { id: 'acid_pool_3', x: -32, z: 12, radius: 3.0, cycleSec: 3.8, phaseOffset: 1.1 },
    { id: 'acid_pool_4', x: 32, z: 12, radius: 3.0, cycleSec: 3.8, phaseOffset: 2.7 },
    { id: 'acid_pool_5', x: 0, z: -12, radius: 3.2, cycleSec: 3.5, phaseOffset: 0.7 },
  ],
  puzzlePlates: [],
  shieldGenerators: [
    { id: 'gen_west', name: 'Западный Генератор Щита', x: -34, z: -4, hp: 520 },
    { id: 'gen_east', name: 'Восточный Генератор Щита', x: 34, z: -4, hp: 520 },
  ],
  turrets: [
    // 2 Outer Bastion Gate Turrets
    { id: 'turret_outer_sw', x: -16, z: 22, hp: 220, fireRange: 38 },
    { id: 'turret_outer_se', x: 16, z: 22, hp: 220, fireRange: 38 },
    // 2 Generator Bay Defense Turrets
    { id: 'turret_gen_w', x: -38, z: -15, hp: 235, fireRange: 36 },
    { id: 'turret_gen_e', x: 38, z: -15, hp: 235, fireRange: 36 },
    // 2 Heavy Inner Citadel Turrets
    { id: 'turret_cit_nw', x: -20, z: -46, hp: 265, fireRange: 40 },
    { id: 'turret_cit_ne', x: 20, z: -46, hp: 265, fireRange: 40 },
  ],
  enemies: [
    // Fortress Commander in the Inner Citadel (protected by -40% armor while Shield Generators stand!)
    {
      id: 'base_commander',
      name: 'Командир Кислотной Цитадели',
      x: 0,
      z: -41,
      isCommander: true,
      hasShield: true,
      scale: 2.15,
      hp: 2150,
      damage: 30,
    },
    // Outer Gate Vanguard (4 units)
    { id: 'base_v1', name: 'Авангардный Щитоносец', x: -5, z: 33, hasShield: true, scale: 1.24, hp: 220, damage: 18 },
    { id: 'base_v2', name: 'Авангардный Щитоносец', x: 5, z: 33, hasShield: true, scale: 1.24, hp: 220, damage: 18 },
    { id: 'base_v3', name: 'Плазма-Снайпер Стены', x: -22, z: 32, isRanged: true, scale: 1.14, hp: 155, damage: 17 },
    { id: 'base_v4', name: 'Плазма-Снайпер Стены', x: 22, z: 32, isRanged: true, scale: 1.14, hp: 155, damage: 17 },
    // Courtyard Patrol & Bunker Defenders (4 units)
    { id: 'base_c1', name: 'Штурмовик Гарнизона', x: -12, z: 14, scale: 1.2, hp: 185, damage: 19 },
    { id: 'base_c2', name: 'Штурмовик Гарнизона', x: 12, z: 14, scale: 1.2, hp: 185, damage: 19 },
    { id: 'base_c3', name: 'Плазма-Стрелок Двора', x: -15, z: 8, y: 2.3, isRanged: true, scale: 1.15, hp: 165, damage: 18 },
    { id: 'base_c4', name: 'Плазма-Стрелок Двора', x: 15, z: 8, y: 2.3, isRanged: true, scale: 1.15, hp: 165, damage: 18 },
    // West & East Shield Generator Compound Guards (2 Bunker Captains + 2 Snipers)
    { id: 'base_gw1', name: 'Капитан Западного Сектора', x: -33, z: 2, isElite: true, hasShield: true, scale: 1.48, hp: 420, damage: 23 },
    { id: 'base_gw2', name: 'Техник-Стрелок Сектора', x: -36, z: -10, isRanged: true, scale: 1.14, hp: 165, damage: 18 },
    { id: 'base_ge1', name: 'Капитан Восточного Сектора', x: 33, z: 2, isElite: true, hasShield: true, scale: 1.48, hp: 420, damage: 23 },
    { id: 'base_ge2', name: 'Техник-Стрелок Сектора', x: 36, z: -10, isRanged: true, scale: 1.14, hp: 165, damage: 18 },
    // Inner Citadel Elite Guard (2 Shielded Guard + 3 Aerial Patrol Drones)
    { id: 'base_in1', name: 'Гвардеец Цитадели', x: -11, z: -34, hasShield: true, scale: 1.32, hp: 270, damage: 21 },
    { id: 'base_in2', name: 'Гвардеец Цитадели', x: 11, z: -34, hasShield: true, scale: 1.32, hp: 270, damage: 21 },
    { id: 'base_air1', name: 'Боевой Дрон Периметра', x: -24, z: 16, y: 6.4, isFlying: true, isRanged: true, scale: 1.14, hp: 150, damage: 16 },
    { id: 'base_air2', name: 'Боевой Дрон Периметра', x: 24, z: 16, y: 6.4, isFlying: true, isRanged: true, scale: 1.14, hp: 150, damage: 16 },
    { id: 'base_air3', name: 'Тяжёлый Дрон Цитадели', x: 0, z: -30, y: 7.4, isFlying: true, isRanged: true, scale: 1.24, hp: 190, damage: 19 },
  ],
  safariTargets: [],
  boss: null,
  props: [
    ...toxicProps,
    { x: -58, z: 46, scale: 1.6, rotY: 0.4, kind: 'flora' },
    { x: 58, z: 44, scale: 1.7, rotY: 1.6, kind: 'flora' },
    { x: -64, z: -8, scale: 1.8, rotY: 2.5, kind: 'boulder' },
    { x: 64, z: -12, scale: 1.9, rotY: 0.9, kind: 'flora' },
    { x: -56, z: -56, scale: 2.0, rotY: 1.2, kind: 'spire' },
    { x: 56, z: -56, scale: 2.0, rotY: 2.8, kind: 'spire' },
  ],
};

export default PLANET_TOXIC_FORTRESS;
