import { createDeterministicRng } from '../core/adventureMode';

export const LABYRINTH_GRID_SIZE = 15;
export const LABYRINTH_CELL_SIZE = 7.5;
export const LABYRINTH_WALL_HEIGHT = 26.0;
export const LABYRINTH_FLY_CEILING_Y = 20.0;

export type LabyrinthTrapKind = 'floor_spikes' | 'wall_jet' | 'sliding_laser' | 'stun_mine';

export interface LabyrinthWallCell {
  col: number;
  row: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

export interface LabyrinthTrapSpec {
  id: string;
  kind: LabyrinthTrapKind;
  col: number;
  row: number;
  x: number;
  z: number;
  /** Corridor orientation for wall_jet and sliding_laser ('x' = spans along X, 'z' = spans along Z) */
  axis: 'x' | 'z';
  cycleSec: number;
  phaseOffset: number;
  radius: number;
}

export interface LabyrinthEnemySpec {
  id: string;
  name: string;
  col: number;
  row: number;
  x: number;
  z: number;
  isRanged: boolean;
  hasShield: boolean;
  isEliteKeyGuard: boolean;
  isVaultMiniBoss: boolean;
  hp: number;
  damage: number;
  scale: number;
}

export interface LabyrinthKeySpec {
  id: string;
  label: string;
  col: number;
  row: number;
  x: number;
  z: number;
  hidden: boolean;
}

export interface LabyrinthLayout {
  gridSize: number;
  cellSize: number;
  wallHeight: number;
  flyCeilingY: number;
  halfExtent: number;
  /** 1 = solid wall cell, 0 = walkable corridor/room cell; indexed [row * gridSize + col] */
  grid: Uint8Array;
  walls: LabyrinthWallCell[];
  dropshipPos: { x: number; z: number };
  playerSpawn: { x: number; z: number; yaw: number };
  relicPos: { x: number; z: number };
  keys: LabyrinthKeySpec[];
  traps: LabyrinthTrapSpec[];
  enemies: LabyrinthEnemySpec[];
}

export interface LabyrinthMinimapSnapshot {
  gridSize: number;
  /** Compact row-major string of length gridSize*gridSize: '?'=unexplored, '#'=wall, '.'=floor, 'K'=key, 'V'=vault, 'D'=dropship */
  cells: string;
  playerCol: number;
  playerRow: number;
  playerYaw: number;
  exploredCount: number;
  totalOpenCells: number;
}

export function labyrinthCellToWorld(
  col: number,
  row: number,
  gridSize = LABYRINTH_GRID_SIZE,
  cellSize = LABYRINTH_CELL_SIZE
): { x: number; z: number } {
  const half = (gridSize - 1) * 0.5;
  return {
    x: (col - half) * cellSize,
    z: (row - half) * cellSize,
  };
}

export function worldToLabyrinthCell(
  x: number,
  z: number,
  gridSize = LABYRINTH_GRID_SIZE,
  cellSize = LABYRINTH_CELL_SIZE
): { col: number; row: number } {
  const half = (gridSize - 1) * 0.5;
  return {
    col: Math.max(0, Math.min(gridSize - 1, Math.round(x / cellSize + half))),
    row: Math.max(0, Math.min(gridSize - 1, Math.round(z / cellSize + half))),
  };
}

/**
 * Generates a deterministic 15x15 labyrinth (~112.5 x 112.5 m) with 26m tall walls,
 * real forks & dead ends, 3 key halls, a central vault chamber with a mini-boss,
 * 12-18 varied enemies, and 4 cyclic trap types.
 */
export function generateAdventureLabyrinth(
  seed: number,
  difficulty: number,
  heroLevel: number
): LabyrinthLayout {
  const N = LABYRINTH_GRID_SIZE;
  const CS = LABYRINTH_CELL_SIZE;
  const rng = createDeterministicRng(seed ^ 0x51a7b3);
  const diff = Math.max(1, Math.min(10, Math.round(difficulty || 1)));
  const lvl = Math.max(1, Math.min(50, Math.round(heroLevel || 1)));
  const scaleMult = (1 + (diff - 1) * 0.22) * (1 + Math.max(0, lvl - 1) * 0.04);

  // Start filled with walls (1)
  const grid = new Uint8Array(N * N);
  grid.fill(1);
  const idx = (c: number, r: number) => r * N + c;
  const inInner = (c: number, r: number) => c > 0 && c < N - 1 && r > 0 && r < N - 1;

  // Recursive backtracker on odd cells (1,3,5,7,9,11,13)
  const stack: Array<[number, number]> = [[7, 13]];
  grid[idx(7, 13)] = 0;

  const dirs: Array<[number, number]> = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];

  while (stack.length > 0) {
    const [cc, cr] = stack[stack.length - 1];
    const candidates: Array<[number, number, number, number]> = [];
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (inInner(nc, nr) && grid[idx(nc, nr)] === 1) {
        candidates.push([nc, nr, cc + dc / 2, cr + dr / 2]);
      }
    }
    if (candidates.length === 0) {
      stack.pop();
    } else {
      const pick = candidates[Math.floor(rng() * candidates.length)];
      grid[idx(pick[2], pick[3])] = 0;
      grid[idx(pick[0], pick[1])] = 0;
      stack.push([pick[0], pick[1]]);
    }
  }

  // Carve central 3x3 vault hall around (7, 7) with 2 guaranteed entrances
  for (let r = 6; r <= 8; r++) {
    for (let c = 6; c <= 8; c++) {
      grid[idx(c, r)] = 0;
    }
  }
  grid[idx(7, 5)] = 0;
  grid[idx(7, 9)] = 0;

  // Carve South entrance corridor leading out to the Dropship landing plaza
  grid[idx(7, 14)] = 0;
  grid[idx(7, 13)] = 0;
  grid[idx(6, 13)] = 0;
  grid[idx(8, 13)] = 0;

  // Carve 3 small Key Halls at far wings (NW, NE, and deep W/E) so keys feel like true destinations
  const keyHallCenters: Array<[number, number, string, boolean]> = [
    [1, 1, 'Энергоключ Альфа (Северо-Запад)', false],
    [13, 1, 'Энергоключ Бета (Северо-Восток)', true],
    [rng() > 0.5 ? 1 : 13, 9, 'Скрытый ключ Гамма', true],
  ];
  for (const [kc, kr] of keyHallCenters) {
    grid[idx(kc, kr)] = 0;
    if (kc === 1) grid[idx(2, kr)] = 0;
    if (kc === 13) grid[idx(12, kr)] = 0;
  }

  // Open ~12% extra internal walls to create tactical flanking loops without ruining maze depth
  for (let r = 2; r < N - 2; r++) {
    for (let c = 2; c < N - 2; c++) {
      if (grid[idx(c, r)] !== 1) continue;
      const horizPass = grid[idx(c - 1, r)] === 0 && grid[idx(c + 1, r)] === 0;
      const vertPass = grid[idx(c, r - 1)] === 0 && grid[idx(c, r + 1)] === 0;
      if ((horizPass !== vertPass) && rng() < 0.14) {
        grid[idx(c, r)] = 0;
      }
    }
  }

  // Build wall cells list
  const walls: LabyrinthWallCell[] = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[idx(c, r)] === 1) {
        const wPos = labyrinthCellToWorld(c, r, N, CS);
        walls.push({
          col: c,
          row: r,
          x: wPos.x,
          z: wPos.z,
          width: CS,
          depth: CS,
          height: LABYRINTH_WALL_HEIGHT,
        });
      }
    }
  }

  const keys: LabyrinthKeySpec[] = keyHallCenters.map(([kc, kr, label, hidden], i) => {
    const wp = labyrinthCellToWorld(kc, kr, N, CS);
    return {
      id: `lab_key_${i + 1}`,
      label,
      col: kc,
      row: kr,
      x: wp.x,
      z: wp.z,
      hidden,
    };
  });

  const relicPos = labyrinthCellToWorld(7, 7, N, CS);
  const entrancePos = labyrinthCellToWorld(7, 14, N, CS);
  const halfExtent = (N * CS) * 0.5;
  // Dropship sits laterally in the South Courtyard outside the tall maze gate (camera unobstructed!)
  const dropshipPos = { x: entrancePos.x - 11.5, z: halfExtent + 14.0 };
  const playerSpawn = { x: entrancePos.x, z: halfExtent + 5.0, yaw: Math.PI };

  // Collect open corridor cells (excluding spawn gate, vault, and key cells) for traps & enemies
  const keySet = new Set(keys.map((k) => `${k.col},${k.row}`));
  const openCorridors: Array<{ col: number; row: number; axis: 'x' | 'z' }> = [];
  for (let r = 1; r < N - 1; r++) {
    for (let c = 1; c < N - 1; c++) {
      if (grid[idx(c, r)] !== 0) continue;
      if (r >= 12 && c >= 5 && c <= 9) continue; // Keep spawn corridor safe
      if (r >= 6 && r <= 8 && c >= 6 && c <= 8) continue; // Vault hall
      if (keySet.has(`${c},${r}`)) continue;
      const wallLR = grid[idx(c - 1, r)] === 1 && grid[idx(c + 1, r)] === 1;
      const wallUD = grid[idx(c, r - 1)] === 1 && grid[idx(c, r + 1)] === 1;
      const axis: 'x' | 'z' = wallLR ? 'x' : wallUD ? 'z' : rng() > 0.5 ? 'x' : 'z';
      openCorridors.push({ col: c, row: r, axis });
    }
  }

  // Deterministic Fisher-Yates shuffle
  for (let i = openCorridors.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = openCorridors[i];
    openCorridors[i] = openCorridors[j];
    openCorridors[j] = tmp;
  }

  // Place 16 varied traps across all 4 cyclic types (floor_spikes, wall_jet, sliding_laser, stun_mine)
  const trapKinds: LabyrinthTrapKind[] = [
    'floor_spikes',
    'wall_jet',
    'sliding_laser',
    'stun_mine',
  ];
  const traps: LabyrinthTrapSpec[] = [];
  const usedTrapCells = new Set<string>();
  for (let i = 0; i < openCorridors.length && traps.length < 16; i++) {
    const cell = openCorridors[i];
    // Avoid clustering traps immediately adjacent to each other
    let tooClose = false;
    for (const prev of traps) {
      if (Math.abs(prev.col - cell.col) + Math.abs(prev.row - cell.row) <= 2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const kind = trapKinds[traps.length % trapKinds.length];
    const wp = labyrinthCellToWorld(cell.col, cell.row, N, CS);
    traps.push({
      id: `lab_trap_${traps.length + 1}`,
      kind,
      col: cell.col,
      row: cell.row,
      x: wp.x,
      z: wp.z,
      axis: cell.axis,
      cycleSec: kind === 'wall_jet' ? 3.5 : kind === 'floor_spikes' ? 3.4 : kind === 'sliding_laser' ? 3.2 : 4.0,
      phaseOffset: Number((rng() * 3.0).toFixed(2)),
      radius: kind === 'stun_mine' ? 4.0 : 2.9,
    });
    usedTrapCells.add(`${cell.col},${cell.row}`);
  }

  // Place 12-18 enemies: 1 Vault Mini-Boss (5x HP scaled!) + 3 Elite Key Guards + 11 Corridor Patrols/Shooters = 15 enemies!
  const enemies: LabyrinthEnemySpec[] = [];
  const miniBossHp = Math.round(
    (1750 + (Math.min(5, diff) - 1) * 610 + Math.max(0, diff - 5) * 420) *
      (1 + Math.min(0.08, Math.max(0, lvl - 1) * 0.005))
  );
  enemies.push({
    id: 'lab_vault_miniboss',
    name: 'Хранитель Хранилища (Мини-Босс)',
    col: 7,
    row: 6,
    x: relicPos.x,
    z: relicPos.z - 2.6,
    isRanged: false,
    hasShield: true,
    isEliteKeyGuard: false,
    isVaultMiniBoss: true,
    hp: miniBossHp,
    damage: Math.round(24 * Math.min(2.0, 0.85 + (diff - 1) * 0.14)),
    scale: 1.95,
  });

  keys.forEach((k, i) => {
    const offsetX = k.col === 1 ? 2.4 : -2.4;
    enemies.push({
      id: `lab_key_guard_${i + 1}`,
      name: `Элитный страж ключа #${i + 1}`,
      col: k.col,
      row: k.row,
      x: k.x + offsetX,
      z: k.z + 1.4,
      isRanged: i === 1,
      hasShield: i !== 1,
      isEliteKeyGuard: true,
      isVaultMiniBoss: false,
      hp: Math.round(310 * scaleMult),
      damage: Math.round(22 * Math.min(2.1, scaleMult)),
      scale: 1.48,
    });
  });

  const targetCorridorEnemies = 12;
  let placedCorridorEnemies = 0;
  for (let i = 0; i < openCorridors.length && placedCorridorEnemies < targetCorridorEnemies; i++) {
    const cell = openCorridors[i];
    if (usedTrapCells.has(`${cell.col},${cell.row}`)) continue;
    let tooClose = false;
    for (const e of enemies) {
      if (Math.abs(e.col - cell.col) + Math.abs(e.row - cell.row) <= 2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const isRanged = placedCorridorEnemies % 3 === 1;
    const hasShield = !isRanged && placedCorridorEnemies % 2 === 0;
    const wp = labyrinthCellToWorld(cell.col, cell.row, N, CS);
    enemies.push({
      id: `lab_patrol_${placedCorridorEnemies + 1}`,
      name: isRanged
        ? 'Стрелок лабиринта'
        : hasShield
          ? 'Щитоносец лабиринта'
          : 'Патрульный страж',
      col: cell.col,
      row: cell.row,
      x: wp.x,
      z: wp.z,
      isRanged,
      hasShield,
      isEliteKeyGuard: false,
      isVaultMiniBoss: false,
      hp: Math.round((isRanged ? 145 : hasShield ? 225 : 180) * scaleMult),
      damage: Math.round((isRanged ? 17 : 19) * Math.min(2.0, scaleMult)),
      scale: hasShield ? 1.28 : isRanged ? 1.12 : 1.2,
    });
    placedCorridorEnemies += 1;
  }

  return {
    gridSize: N,
    cellSize: CS,
    wallHeight: LABYRINTH_WALL_HEIGHT,
    flyCeilingY: LABYRINTH_FLY_CEILING_Y,
    halfExtent,
    grid,
    walls,
    dropshipPos,
    playerSpawn,
    relicPos,
    keys,
    traps,
    enemies,
  };
}

/**
 * Checks whether there is an unobstructed line of sight between (x1, z1) and (x2, z2) inside the 15x15 labyrinth grid.
 */
export function hasLabyrinthLineOfSight(
  layout: LabyrinthLayout,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.8) return true;
  const steps = Math.max(4, Math.ceil(dist / 1.8));
  const half = layout.halfExtent;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = x1 + dx * t;
    const sz = z1 + dz * t;
    if (Math.abs(sx) > half || Math.abs(sz) > half) continue;
    const { col, row } = worldToLabyrinthCell(sx, sz, layout.gridSize, layout.cellSize);
    if (layout.grid[row * layout.gridSize + col] === 1) {
      return false;
    }
  }
  return true;
}

/**
 * Reveals explored fog-of-war cells around player position on the labyrinth minimap.
 */
export function revealLabyrinthFog(
  layout: LabyrinthLayout,
  explored: Uint8Array,
  playerX: number,
  playerZ: number
): void {
  const { col, row } = worldToLabyrinthCell(playerX, playerZ, layout.gridSize, layout.cellSize);
  const N = layout.gridSize;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nc >= N || nr < 0 || nr >= N) continue;
      if (Math.abs(dr) + Math.abs(dc) <= 2) {
        explored[nr * N + nc] = 1;
      } else {
        const wp = labyrinthCellToWorld(nc, nr, N, layout.cellSize);
        if (hasLabyrinthLineOfSight(layout, playerX, playerZ, wp.x, wp.z)) {
          explored[nr * N + nc] = 1;
        }
      }
    }
  }
}

export function buildLabyrinthMinimapSnapshot(
  layout: LabyrinthLayout,
  explored: Uint8Array,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  collectedKeyIds: Set<string>
): LabyrinthMinimapSnapshot {
  const N = layout.gridSize;
  const keyMap = new Map<string, boolean>();
  for (const k of layout.keys) {
    if (!collectedKeyIds.has(k.id)) {
      keyMap.set(`${k.col},${k.row}`, true);
    }
  }
  let cells = '';
  let exploredCount = 0;
  let totalOpenCells = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const isWall = layout.grid[r * N + c] === 1;
      if (!isWall) totalOpenCells += 1;
      const seen = explored[r * N + c] === 1;
      if (!seen) {
        cells += '?';
        continue;
      }
      if (!isWall) exploredCount += 1;
      if (r === 7 && c === 7) {
        cells += 'V';
      } else if (keyMap.has(`${c},${r}`)) {
        cells += 'K';
      } else if (r === 14 && c === 7) {
        cells += 'D';
      } else {
        cells += isWall ? '#' : '.';
      }
    }
  }
  const { col, row } = worldToLabyrinthCell(playerX, playerZ, N, layout.cellSize);
  return {
    gridSize: N,
    cells,
    playerCol: col,
    playerRow: row,
    playerYaw,
    exploredCount,
    totalOpenCells,
  };
}
