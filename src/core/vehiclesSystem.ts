import { CampResources, EraIndex } from './erasCatalog';

export type VehicleId =
  | 'raft_boat'
  | 'mount_cart'
  | 'sail_boat'
  | 'armored_transport'
  | 'hover_glider'
  | 'modern_tank'
  | 'modern_boat';

export type VehicleDomain = 'water' | 'land' | 'hover';

export interface VehicleDefinition {
  id: VehicleId;
  name: string;
  shortName: string;
  description: string;
  requiredEra: EraIndex;
  minIntellect: number;
  domain: VehicleDomain;
  baseSpeed: number;
  baseTurnRate: number;
  cargoMult: number;
  armorBonus: number;
  ramDamage: number;
  visionBonusMeters: number;
  hasReconCam: boolean;
  canDeepSeaFish: boolean;
  maxHp: number;
  craftCost: CampResources;
  repairCost: CampResources;
  primaryColor: string;
  accentColor: string;
}

export const VEHICLE_BUILD_DURATION_SEC = 30;

export interface VehicleInstanceState {
  crafted: boolean;
  hp: number;
  /** Countdown in seconds while the vehicle is being built (30s -> 0s). */
  buildingRemainingSec?: number;
}

export type VehicleFleetState = Partial<Record<VehicleId, VehicleInstanceState>>;

export const VEHICLES_CATALOG: VehicleDefinition[] = [
  {
    id: 'raft_boat',
    name: 'Вёсельная лодка / плот',
    shortName: 'Лодка',
    description: 'Эпоха 2: плавание по глубокому морю и ловля крупной глубоководной рыбы.',
    requiredEra: 2,
    minIntellect: 5,
    domain: 'water',
    baseSpeed: 9.2,
    baseTurnRate: 2.0,
    cargoMult: 1.35,
    armorBonus: 2,
    ramDamage: 8,
    visionBonusMeters: 6,
    hasReconCam: false,
    canDeepSeaFish: true,
    maxHp: 110,
    craftCost: { wood: 14, stone: 0, ore: 0 },
    repairCost: { wood: 6, stone: 0, ore: 0 },
    primaryColor: '#8d5b34',
    accentColor: '#d9b57e',
  },
  {
    id: 'mount_cart',
    name: 'Ездовой зверь и повозка',
    shortName: 'Повозка',
    description: 'Эпоха 3: уверенный сухопутный ход и двойной сбор ресурсов с большим грузом.',
    requiredEra: 3,
    minIntellect: 6,
    domain: 'land',
    baseSpeed: 12.6,
    baseTurnRate: 2.2,
    cargoMult: 2.0,
    armorBonus: 5,
    ramDamage: 16,
    visionBonusMeters: 8,
    hasReconCam: false,
    canDeepSeaFish: false,
    maxHp: 180,
    craftCost: { wood: 22, stone: 6, ore: 4 },
    repairCost: { wood: 9, stone: 2, ore: 2 },
    primaryColor: '#7a4f2d',
    accentColor: '#c28b42',
  },
  {
    id: 'sail_boat',
    name: 'Парусный бот',
    shortName: 'Парусник',
    description: 'Эпоха 4: морской парусник для дальних рейдов и крупного улова.',
    requiredEra: 4,
    minIntellect: 7,
    domain: 'water',
    baseSpeed: 14.2,
    baseTurnRate: 1.9,
    cargoMult: 2.2,
    armorBonus: 7,
    ramDamage: 18,
    visionBonusMeters: 16,
    hasReconCam: false,
    canDeepSeaFish: true,
    maxHp: 260,
    craftCost: { wood: 34, stone: 8, ore: 10 },
    repairCost: { wood: 14, stone: 3, ore: 4 },
    primaryColor: '#5c3c24',
    accentColor: '#f3ede0',
  },
  {
    id: 'armored_transport',
    name: 'Бронированный транспорт',
    shortName: 'Броневик',
    description: 'Эпоха 4: тяжёлый таран для штурма стен и ворот, высокая броня и грузоподъёмность.',
    requiredEra: 4,
    minIntellect: 8,
    domain: 'land',
    baseSpeed: 11.4,
    baseTurnRate: 1.7,
    cargoMult: 2.5,
    armorBonus: 16,
    ramDamage: 40,
    visionBonusMeters: 12,
    hasReconCam: false,
    canDeepSeaFish: false,
    maxHp: 420,
    craftCost: { wood: 26, stone: 22, ore: 28 },
    repairCost: { wood: 10, stone: 8, ore: 12 },
    primaryColor: '#475569',
    accentColor: '#d97706',
  },
  {
    id: 'modern_tank',
    name: 'Современный танк',
    shortName: 'Танк',
    description: 'Эпоха 5: гусеничный основной танк с мощной бронёй, тяжёлым тараном стен и высоким запасом прочности.',
    requiredEra: 5,
    minIntellect: 11,
    domain: 'land',
    baseSpeed: 13.8,
    baseTurnRate: 1.85,
    cargoMult: 3.0,
    armorBonus: 28,
    ramDamage: 74,
    visionBonusMeters: 28,
    hasReconCam: false,
    canDeepSeaFish: false,
    maxHp: 760,
    craftCost: { wood: 24, stone: 36, ore: 64 },
    repairCost: { wood: 10, stone: 14, ore: 24 },
    primaryColor: '#4b5548',
    accentColor: '#334155',
  },
  {
    id: 'modern_boat',
    name: 'Современная лодка (катер)',
    shortName: 'Катер',
    description: 'Эпоха 5: скоростной современный катер с двойным мотором, тонированным стеклом и глубоководной рыбалкой.',
    requiredEra: 5,
    minIntellect: 10,
    domain: 'water',
    baseSpeed: 20.5,
    baseTurnRate: 2.35,
    cargoMult: 2.8,
    armorBonus: 12,
    ramDamage: 26,
    visionBonusMeters: 26,
    hasReconCam: false,
    canDeepSeaFish: true,
    maxHp: 380,
    craftCost: { wood: 28, stone: 16, ore: 38 },
    repairCost: { wood: 10, stone: 6, ore: 14 },
    primaryColor: '#f8fafc',
    accentColor: '#1e3a5f',
  },
  {
    id: 'hover_glider',
    name: 'Ховер-глайдер / Разведмашина',
    shortName: 'Ховер',
    description: 'Эпоха 6 (Будущее): парит над сушей и морем, оснащён бортовой камерой (+35м обзор).',
    requiredEra: 6,
    minIntellect: 12,
    domain: 'hover',
    baseSpeed: 19.5,
    baseTurnRate: 2.6,
    cargoMult: 2.8,
    armorBonus: 16,
    ramDamage: 34,
    visionBonusMeters: 35,
    hasReconCam: true,
    canDeepSeaFish: true,
    maxHp: 420,
    craftCost: { wood: 22, stone: 24, ore: 54 },
    repairCost: { wood: 8, stone: 10, ore: 20 },
    primaryColor: '#e2e8f0',
    accentColor: '#0ea5e9',
  },
];

export const VEHICLES_BY_ID: Record<VehicleId, VehicleDefinition> = Object.fromEntries(
  VEHICLES_CATALOG.map((v) => [v.id, v])
) as Record<VehicleId, VehicleDefinition>;

export function formatResourceCostLabel(cost: CampResources): string {
  const parts: string[] = [];
  if (cost.wood > 0) parts.push(`${cost.wood} дер.`);
  if (cost.stone > 0) parts.push(`${cost.stone} кам.`);
  if (cost.ore > 0) parts.push(`${cost.ore} руды`);
  return parts.join(' · ');
}

export function canAffordCampCost(have: CampResources, cost: CampResources): boolean {
  return have.wood >= cost.wood && have.stone >= cost.stone && have.ore >= cost.ore;
}

export function normalizeVehicleFleet(raw: unknown): VehicleFleetState {
  const out: VehicleFleetState = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const def of VEHICLES_CATALOG) {
    const entry = obj[def.id];
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const crafted = Boolean(rec.crafted);
      const buildingRemainingSec =
        typeof rec.buildingRemainingSec === 'number' && Number.isFinite(rec.buildingRemainingSec)
          ? Math.max(0, Math.min(VEHICLE_BUILD_DURATION_SEC, rec.buildingRemainingSec))
          : 0;
      const hp =
        typeof rec.hp === 'number' && Number.isFinite(rec.hp)
          ? Math.max(0, Math.min(def.maxHp, Math.round(rec.hp)))
          : crafted
            ? def.maxHp
            : 0;
      if (crafted || buildingRemainingSec > 0) {
        out[def.id] = {
          crafted,
          hp,
          ...(buildingRemainingSec > 0 ? { buildingRemainingSec } : {}),
        };
      }
    }
  }
  return out;
}

/**
 * Starts a 30-second construction timer for an unbuilt or destroyed vehicle:
 * - Already crafted & alive (`hp > 0`): returns `ready` immediately (exact HP preserved, zero build wait!).
 * - Currently under construction: returns `building` with remaining seconds.
 * - Unbuilt or destroyed (`hp <= 0`): deducts resources and starts a 30-second build countdown!
 */
export function startVehicleBuild(
  fleet: VehicleFleetState,
  vehicleId: VehicleId,
  resources: CampResources,
  buildDurationSec = VEHICLE_BUILD_DURATION_SEC
): {
  ok: boolean;
  action: 'ready' | 'started' | 'building' | 'insufficient';
  fleet: VehicleFleetState;
  resources: CampResources;
  message: string;
} {
  const def = VEHICLES_BY_ID[vehicleId];
  const cur = fleet[vehicleId];

  // Already built & alive -> instant summon with preserved HP!
  if (cur?.crafted && cur.hp > 0 && !(cur.buildingRemainingSec && cur.buildingRemainingSec > 0)) {
    return {
      ok: true,
      action: 'ready',
      fleet,
      resources,
      message: `Транспорт: ${def.name} (${cur.hp}/${def.maxHp} HP)`,
    };
  }

  // Already being built -> report live remaining time
  if (cur?.buildingRemainingSec && cur.buildingRemainingSec > 0) {
    const secs = Math.ceil(cur.buildingRemainingSec);
    return {
      ok: false,
      action: 'building',
      fleet,
      resources,
      message: `«${def.shortName}» ещё строится — осталось ${secs} сек`,
    };
  }

  const isRebuild = Boolean(cur?.crafted && cur.hp <= 0);
  const cost = isRebuild ? def.repairCost : def.craftCost;
  if (!canAffordCampCost(resources, cost)) {
    const missing: string[] = [];
    if (resources.wood < cost.wood) missing.push(`Дерево ${resources.wood}/${cost.wood}`);
    if (resources.stone < cost.stone) missing.push(`Камень ${resources.stone}/${cost.stone}`);
    if (resources.ore < cost.ore) missing.push(`Руда ${resources.ore}/${cost.ore}`);
    return {
      ok: false,
      action: 'insufficient',
      fleet,
      resources,
      message: `${isRebuild ? 'Для восстановления' : 'Для постройки'} «${def.shortName}» нужно: ${missing.join(', ')}`,
    };
  }

  const nextResources: CampResources = {
    wood: resources.wood - cost.wood,
    stone: resources.stone - cost.stone,
    ore: resources.ore - cost.ore,
  };
  const nextFleet: VehicleFleetState = {
    ...fleet,
    [vehicleId]: {
      crafted: false,
      hp: 0,
      buildingRemainingSec: Math.max(1, buildDurationSec),
    },
  };
  return {
    ok: true,
    action: 'started',
    fleet: nextFleet,
    resources: nextResources,
    message: `Строительство «${def.shortName}» начато (${Math.round(buildDurationSec)} сек · ${formatResourceCostLabel(cost)})`,
  };
}

/**
 * Advances all active 30-second vehicle construction timers by `dt` seconds.
 * When a build finishes, the vehicle becomes `crafted: true` at full `maxHp` and persists until destroyed!
 */
export function tickVehicleBuilds(
  fleet: VehicleFleetState,
  dt: number
): {
  fleet: VehicleFleetState;
  completed: VehicleId[];
  changed: boolean;
} {
  if (dt <= 0) return { fleet, completed: [], changed: false };
  let changed = false;
  const completed: VehicleId[] = [];
  let nextFleet: VehicleFleetState = fleet;

  for (const def of VEHICLES_CATALOG) {
    const inst = fleet[def.id];
    if (!inst || !inst.buildingRemainingSec || inst.buildingRemainingSec <= 0) continue;
    if (!changed) {
      nextFleet = { ...fleet };
      changed = true;
    }
    const rem = inst.buildingRemainingSec - dt;
    if (rem <= 0) {
      nextFleet[def.id] = { crafted: true, hp: def.maxHp };
      completed.push(def.id);
    } else {
      nextFleet[def.id] = { crafted: false, hp: 0, buildingRemainingSec: rem };
    }
  }

  return { fleet: nextFleet, completed, changed };
}

export function craftOrRepairVehicle(
  fleet: VehicleFleetState,
  vehicleId: VehicleId,
  resources: CampResources
): {
  ok: boolean;
  action: 'ready' | 'crafted' | 'repaired' | 'insufficient';
  fleet: VehicleFleetState;
  resources: CampResources;
  message: string;
} {
  const def = VEHICLES_BY_ID[vehicleId];
  const cur = fleet[vehicleId];

  // Already crafted & healthy -> ready to ride immediately!
  if (cur?.crafted && cur.hp > 0) {
    return {
      ok: true,
      action: 'ready',
      fleet,
      resources,
      message: `Транспорт: ${def.name} (V — выбор / выйти)`,
    };
  }

  const isRepair = Boolean(cur?.crafted && cur.hp <= 0);
  const cost = isRepair ? def.repairCost : def.craftCost;
  if (!canAffordCampCost(resources, cost)) {
    const missing: string[] = [];
    if (resources.wood < cost.wood) missing.push(`Дерево ${resources.wood}/${cost.wood}`);
    if (resources.stone < cost.stone) missing.push(`Камень ${resources.stone}/${cost.stone}`);
    if (resources.ore < cost.ore) missing.push(`Руда ${resources.ore}/${cost.ore}`);
    return {
      ok: false,
      action: 'insufficient',
      fleet,
      resources,
      message: `${isRepair ? 'Для починки' : 'Для постройки'} «${def.shortName}» нужно: ${missing.join(', ')}`,
    };
  }

  const nextResources: CampResources = {
    wood: resources.wood - cost.wood,
    stone: resources.stone - cost.stone,
    ore: resources.ore - cost.ore,
  };
  const nextFleet: VehicleFleetState = {
    ...fleet,
    [vehicleId]: { crafted: true, hp: def.maxHp },
  };
  return {
    ok: true,
    action: isRepair ? 'repaired' : 'crafted',
    fleet: nextFleet,
    resources: nextResources,
    message: isRepair
      ? `🔧 «${def.shortName}» отремонтирован (${formatResourceCostLabel(cost)})!`
      : `🛠️ Построен транспорт «${def.name}» (${formatResourceCostLabel(cost)})!`,
  };
}

export function repairDamagedVehicle(
  fleet: VehicleFleetState,
  vehicleId: VehicleId,
  resources: CampResources
): {
  ok: boolean;
  fleet: VehicleFleetState;
  resources: CampResources;
  message: string;
} {
  const def = VEHICLES_BY_ID[vehicleId];
  const cur = fleet[vehicleId];
  if (!cur?.crafted) {
    return { ok: false, fleet, resources, message: 'Сначала постройте этот транспорт' };
  }
  if (cur.hp >= def.maxHp) {
    return { ok: false, fleet, resources, message: `«${def.shortName}» уже в полном порядке` };
  }
  const cost = def.repairCost;
  if (!canAffordCampCost(resources, cost)) {
    return {
      ok: false,
      fleet,
      resources,
      message: `Для починки «${def.shortName}» нужно: ${formatResourceCostLabel(cost)}`,
    };
  }
  return {
    ok: true,
    fleet: { ...fleet, [vehicleId]: { crafted: true, hp: def.maxHp } },
    resources: {
      wood: resources.wood - cost.wood,
      stone: resources.stone - cost.stone,
      ore: resources.ore - cost.ore,
    },
    message: `🔧 «${def.shortName}» полностью отремонтирован (${formatResourceCostLabel(cost)})`,
  };
}

export function damageVehicleState(
  fleet: VehicleFleetState,
  vehicleId: VehicleId,
  incomingDamage: number
): {
  fleet: VehicleFleetState;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  vehicleDamage: number;
  riderDamage: number;
} {
  const def = VEHICLES_BY_ID[vehicleId];
  const curHp = fleet[vehicleId]?.hp ?? def.maxHp;
  const hullReduction = Math.max(0.45, 1 - def.armorBonus * 0.022);
  const vehicleDamage = Math.max(2, Math.round(incomingDamage * 0.78 * hullReduction));
  const riderDamage = Math.max(1, Math.round(incomingDamage * 0.25 * hullReduction));
  const nextHp = Math.max(0, curHp - vehicleDamage);
  const destroyed = nextHp <= 0;

  return {
    fleet: {
      ...fleet,
      [vehicleId]: { crafted: true, hp: nextHp },
    },
    hp: nextHp,
    maxHp: def.maxHp,
    destroyed,
    vehicleDamage,
    riderDamage,
  };
}

export interface VehicleAccessStatus {
  def: VehicleDefinition;
  unlockedByEra: boolean;
  canDrive: boolean;
  crafted: boolean;
  broken: boolean;
  building: boolean;
  buildingRemainingSec: number;
  hp: number;
  maxHp: number;
  missingReason: string | null;
}

export function evaluateVehicleAccess(
  eraIndex: EraIndex,
  intellect: number,
  fleet?: VehicleFleetState
): VehicleAccessStatus[] {
  return VEHICLES_CATALOG.map((def) => {
    const unlockedByEra = eraIndex >= def.requiredEra;
    const hasInt = intellect >= def.minIntellect || eraIndex > def.requiredEra;
    const inst = fleet?.[def.id];
    const buildingRemainingSec = Math.max(0, inst?.buildingRemainingSec ?? 0);
    const building = buildingRemainingSec > 0;
    const crafted = Boolean(inst?.crafted) && !building;
    const hp = crafted ? Math.max(0, inst?.hp ?? 0) : 0;
    const broken = crafted && hp <= 0;
    let missingReason: string | null = null;
    if (!unlockedByEra) {
      missingReason = `Нужна Эпоха ${def.requiredEra}`;
    } else if (!hasInt) {
      missingReason = `Нужен Интеллект ${def.minIntellect}+ (сейчас ${intellect})`;
    }
    return {
      def,
      unlockedByEra,
      canDrive: unlockedByEra && hasInt,
      crafted,
      broken,
      building,
      buildingRemainingSec,
      hp,
      maxHp: def.maxHp,
      missingReason,
    };
  });
}

export interface ComputedVehiclePerf {
  topSpeed: number;
  turnRate: number;
  cargoMult: number;
  ramDamage: number;
  visionBonusMeters: number;
  intellectEfficiencyPct: number;
}

export function computeVehiclePerformance(
  def: VehicleDefinition,
  intellect: number
): ComputedVehiclePerf {
  const extraInt = Math.max(0, intellect - def.minIntellect);
  // Intellect directly improves steering precision, speed, cargo routing & optics
  const speedMult = 1 + Math.min(0.45, extraInt * 0.032);
  const turnMult = 1 + Math.min(0.5, extraInt * 0.035);
  const cargoBonus = Math.min(1.0, extraInt * 0.06);
  const visionExtra = Math.min(20, Math.round(extraInt * 1.4));

  return {
    topSpeed: Math.round(def.baseSpeed * speedMult * 10) / 10,
    turnRate: Math.round(def.baseTurnRate * turnMult * 100) / 100,
    cargoMult: Math.round((def.cargoMult + cargoBonus) * 100) / 100,
    ramDamage: Math.round(def.ramDamage * (1 + extraInt * 0.025)),
    visionBonusMeters: def.visionBonusMeters + visionExtra,
    intellectEfficiencyPct: Math.round(speedMult * 100),
  };
}

export type VehicleKeyActionResult =
  | { action: 'close_modal' }
  | { action: 'open_modal' }
  | { action: 'dismount'; vehicleId: VehicleId }
  | { action: 'summon'; vehicleId: VehicleId }
  | { action: 'building_notice'; vehicleId: VehicleId; remainingSec: number };

/**
 * Resolves pressing the [V] key during gameplay:
 * - If the vehicle modal is open -> closes it and returns to normal look mode.
 * - If Alt is held or free-cursor mode (Alt) is active -> opens the selector modal to switch vehicles.
 * - If currently riding a vehicle -> immediately stows/dismounts it (preserving HP and chosen vehicle).
 * - If a chosen vehicle is ready (crafted & alive) -> immediately summons/mounts it without opening the modal.
 * - If the chosen vehicle is currently under 30s construction -> reports remaining time without disrupting view.
 * - Otherwise (no vehicle selected yet, or destroyed/unbuilt) -> opens the selector modal.
 */
export function resolveVehicleKeyAction(params: {
  modalOpen: boolean;
  altHeldOrCursorFree: boolean;
  activeVehicleId: VehicleId | null;
  selectedVehicleId: VehicleId | null;
  fleet: VehicleFleetState;
  eraIndex: EraIndex;
  intellect: number;
}): VehicleKeyActionResult {
  if (params.modalOpen) {
    return { action: 'close_modal' };
  }
  if (params.altHeldOrCursorFree) {
    return { action: 'open_modal' };
  }
  if (params.activeVehicleId) {
    return { action: 'dismount', vehicleId: params.activeVehicleId };
  }
  if (params.selectedVehicleId) {
    const access = evaluateVehicleAccess(params.eraIndex, params.intellect, params.fleet);
    const chosen = access.find((v) => v.def.id === params.selectedVehicleId);
    if (chosen && chosen.canDrive) {
      if (chosen.building && chosen.buildingRemainingSec > 0) {
        return {
          action: 'building_notice',
          vehicleId: params.selectedVehicleId,
          remainingSec: Math.ceil(chosen.buildingRemainingSec),
        };
      }
      if (chosen.crafted && !chosen.broken && chosen.hp > 0) {
        return { action: 'summon', vehicleId: params.selectedVehicleId };
      }
    }
  }
  return { action: 'open_modal' };
}


