export type AmmoType = 'stones' | 'javelins' | 'arrows' | 'bolts' | 'bullets' | 'plasma';

export type AmmoInventory = Record<AmmoType, number>;

export type AmmoReplenishSource = 'world_stone' | 'wood' | 'base_only';

export interface AmmoRule {
  type: AmmoType;
  name: string;
  shortName: string;
  icon: string;
  source: AmmoReplenishSource;
  maxStack: number;
  initialAmount: number;
  /** Number of rounds crafted per 1 wood (only for wood source). */
  craftPerWood?: number;
  /** Cost & yield when resupplying at base. */
  baseRefillBatch: number;
  baseCostWood: number;
  baseCostStone: number;
  baseCostOre: number;
  baseCostPearls: number;
  outOfAmmoHint: string;
}

export const AMMO_TYPES: AmmoType[] = ['stones', 'javelins', 'arrows', 'bolts', 'bullets', 'plasma'];

export const AMMO_RULES: Record<AmmoType, AmmoRule> = {
  stones: {
    type: 'stones',
    name: 'Камни',
    shortName: 'Камни',
    icon: 'stone',
    source: 'world_stone',
    maxStack: 40,
    initialAmount: 8,
    baseRefillBatch: 8,
    baseCostWood: 0,
    baseCostStone: 1,
    baseCostOre: 0,
    baseCostPearls: 0,
    outOfAmmoHint: 'Камни закончились! Подбирайте камни на земле (E) или пополните на базе.',
  },
  javelins: {
    type: 'javelins',
    name: 'Дротики',
    shortName: 'Дротики',
    icon: 'bow',
    source: 'wood',
    maxStack: 36,
    initialAmount: 10,
    craftPerWood: 4,
    baseRefillBatch: 6,
    baseCostWood: 1,
    baseCostStone: 0,
    baseCostOre: 0,
    baseCostPearls: 0,
    outOfAmmoHint: 'Дротики закончились! Смастерите из дерева или пополните на базе.',
  },
  arrows: {
    type: 'arrows',
    name: 'Стрелы',
    shortName: 'Стрелы',
    icon: 'bow',
    source: 'wood',
    maxStack: 50,
    initialAmount: 14,
    craftPerWood: 6,
    baseRefillBatch: 10,
    baseCostWood: 1,
    baseCostStone: 0,
    baseCostOre: 0,
    baseCostPearls: 0,
    outOfAmmoHint: 'Стрелы закончились! Смастерите из дерева или пополните на базе.',
  },
  bolts: {
    type: 'bolts',
    name: 'Болты',
    shortName: 'Болты',
    icon: 'aim',
    source: 'base_only',
    maxStack: 45,
    initialAmount: 14,
    baseRefillBatch: 10,
    baseCostWood: 1,
    baseCostStone: 0,
    baseCostOre: 1,
    baseCostPearls: 0,
    outOfAmmoHint: 'Болты закончились! Пополнить их можно только на базе в лагере.',
  },
  bullets: {
    type: 'bullets',
    name: 'Пули',
    shortName: 'Пули',
    icon: 'aim',
    source: 'base_only',
    maxStack: 60,
    initialAmount: 16,
    baseRefillBatch: 12,
    baseCostWood: 0,
    baseCostStone: 0,
    baseCostOre: 1,
    baseCostPearls: 0,
    outOfAmmoHint: 'Пули закончились! Пополнить боезапас можно только на базе.',
  },
  plasma: {
    type: 'plasma',
    name: 'Энергоячейки',
    shortName: 'Ячейки',
    icon: 'star',
    source: 'base_only',
    maxStack: 60,
    initialAmount: 18,
    baseRefillBatch: 14,
    baseCostWood: 0,
    baseCostStone: 0,
    baseCostOre: 1,
    baseCostPearls: 1,
    outOfAmmoHint: 'Энергоячейки разрядились! Зарядить их можно только на базе.',
  },
};

export function createDefaultAmmoInventory(initialStones = 8): AmmoInventory {
  return {
    stones: Math.max(0, Math.min(AMMO_RULES.stones.maxStack, Math.round(initialStones))),
    javelins: AMMO_RULES.javelins.initialAmount,
    arrows: AMMO_RULES.arrows.initialAmount,
    bolts: AMMO_RULES.bolts.initialAmount,
    bullets: AMMO_RULES.bullets.initialAmount,
    plasma: AMMO_RULES.plasma.initialAmount,
  };
}

export function normalizeAmmoInventory(raw: unknown, fallbackStones = 8): AmmoInventory {
  const defaults = createDefaultAmmoInventory(fallbackStones);
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const clampCount = (type: AmmoType, fb: number): number => {
    const val = obj[type];
    if (typeof val !== 'number' || !Number.isFinite(val)) return fb;
    return Math.max(0, Math.min(AMMO_RULES[type].maxStack, Math.round(val)));
  };
  return {
    stones: clampCount('stones', defaults.stones),
    javelins: clampCount('javelins', defaults.javelins),
    arrows: clampCount('arrows', defaults.arrows),
    bolts: clampCount('bolts', defaults.bolts),
    bullets: clampCount('bullets', defaults.bullets),
    plasma: clampCount('plasma', defaults.plasma),
  };
}

export function getAmmoTypeForWeapon(rangedWeaponId: string): AmmoType {
  switch (rangedWeaponId) {
    case 'ranged_stone':
      return 'stones';
    case 'ranged_javelin':
      return 'javelins';
    case 'ranged_bow':
      return 'arrows';
    case 'ranged_crossbow':
      return 'bolts';
    case 'ranged_musket':
    case 'ranged_sniper':
      return 'bullets';
    case 'ranged_plasma':
      return 'plasma';
    default:
      return 'stones';
  }
}

export function getAmmoRuleForWeapon(rangedWeaponId: string): AmmoRule {
  return AMMO_RULES[getAmmoTypeForWeapon(rangedWeaponId)];
}

export function getAmmoCountForWeapon(ammo: AmmoInventory, rangedWeaponId: string): number {
  const type = getAmmoTypeForWeapon(rangedWeaponId);
  return Math.max(0, ammo[type] ?? 0);
}

export function consumeWeaponAmmo(
  ammo: AmmoInventory,
  rangedWeaponId: string
): { ok: true; nextAmmo: AmmoInventory; remaining: number; type: AmmoType } | { ok: false; type: AmmoType; hint: string } {
  const type = getAmmoTypeForWeapon(rangedWeaponId);
  const current = ammo[type] ?? 0;
  if (current <= 0) {
    return { ok: false, type, hint: AMMO_RULES[type].outOfAmmoHint };
  }
  const nextAmmo: AmmoInventory = { ...ammo, [type]: current - 1 };
  return { ok: true, nextAmmo, remaining: current - 1, type };
}

export function addWorldStoneAmmo(ammo: AmmoInventory, amount = 3): { nextAmmo: AmmoInventory; added: number } {
  const cur = ammo.stones ?? 0;
  const max = AMMO_RULES.stones.maxStack;
  const next = Math.min(max, cur + Math.max(1, Math.round(amount)));
  return {
    nextAmmo: { ...ammo, stones: next },
    added: next - cur,
  };
}

export interface CraftWoodAmmoResult {
  ok: boolean;
  nextAmmo: AmmoInventory;
  nextWood: number;
  added: number;
  message: string;
}

/**
 * Field or base crafting of wooden projectiles (javelins / arrows) from wood.
 * Base-only ammo (bolts, bullets, plasma) and world stones cannot be field-crafted from wood.
 */
export function craftWoodAmmo(
  ammo: AmmoInventory,
  ammoType: AmmoType,
  availableWood: number
): CraftWoodAmmoResult {
  const rule = AMMO_RULES[ammoType];
  if (rule.source !== 'wood' || !rule.craftPerWood) {
    return {
      ok: false,
      nextAmmo: ammo,
      nextWood: availableWood,
      added: 0,
      message: `${rule.name} нельзя сделать в поле из дерева — пополните на базе.`,
    };
  }
  const current = ammo[ammoType] ?? 0;
  if (current >= rule.maxStack) {
    return {
      ok: false,
      nextAmmo: ammo,
      nextWood: availableWood,
      added: 0,
      message: `${rule.name}: запас уже полный (${current}/${rule.maxStack}).`,
    };
  }
  if (availableWood < 1) {
    return {
      ok: false,
      nextAmmo: ammo,
      nextWood: availableWood,
      added: 0,
      message: `Недостаточно дерева (нужно 1 дер.) для создания «${rule.name}».`,
    };
  }
  const nextCount = Math.min(rule.maxStack, current + rule.craftPerWood);
  const added = nextCount - current;
  return {
    ok: true,
    nextAmmo: { ...ammo, [ammoType]: nextCount },
    nextWood: availableWood - 1,
    added,
    message: `Сделано из дерева: +${added} ${rule.name} (${nextCount}/${rule.maxStack})`,
  };
}

export interface BaseResupplyResources {
  wood: number;
  stone: number;
  ore: number;
  pearls: number;
}

export interface BaseResupplyResult {
  ok: boolean;
  nextAmmo: AmmoInventory;
  nextResources: BaseResupplyResources;
  added: number;
  message: string;
}

/**
 * Replenish any ammo type at the player's base/camp.
 * Base-only munitions (bolts, bullets, plasma) can ONLY be replenished through this function while at base.
 */
export function resupplyAmmoAtBase(
  ammo: AmmoInventory,
  ammoType: AmmoType,
  resources: BaseResupplyResources,
  isAtBase: boolean
): BaseResupplyResult {
  const rule = AMMO_RULES[ammoType];
  if (!isAtBase) {
    return {
      ok: false,
      nextAmmo: ammo,
      nextResources: resources,
      added: 0,
      message: `Вернитесь на базу, чтобы пополнить «${rule.name}»!`,
    };
  }
  const current = ammo[ammoType] ?? 0;
  if (current >= rule.maxStack) {
    return {
      ok: false,
      nextAmmo: ammo,
      nextResources: resources,
      added: 0,
      message: `${rule.name}: боезапас уже полон (${current}/${rule.maxStack}).`,
    };
  }
  if (
    resources.wood < rule.baseCostWood ||
    resources.stone < rule.baseCostStone ||
    resources.ore < rule.baseCostOre ||
    resources.pearls < rule.baseCostPearls
  ) {
    const parts: string[] = [];
    if (rule.baseCostWood > 0) parts.push(`${rule.baseCostWood} дер.`);
    if (rule.baseCostStone > 0) parts.push(`${rule.baseCostStone} кам.`);
    if (rule.baseCostOre > 0) parts.push(`${rule.baseCostOre} руды`);
    if (rule.baseCostPearls > 0) parts.push(`${rule.baseCostPearls} жемч.`);
    return {
      ok: false,
      nextAmmo: ammo,
      nextResources: resources,
      added: 0,
      message: `На базе не хватает ресурсов (${parts.join(', ')}) для «${rule.name}».`,
    };
  }

  const nextCount = Math.min(rule.maxStack, current + rule.baseRefillBatch);
  const added = nextCount - current;
  return {
    ok: true,
    nextAmmo: { ...ammo, [ammoType]: nextCount },
    nextResources: {
      wood: resources.wood - rule.baseCostWood,
      stone: resources.stone - rule.baseCostStone,
      ore: resources.ore - rule.baseCostOre,
      pearls: resources.pearls - rule.baseCostPearls,
    },
    added,
    message: `База: +${added} ${rule.name} (${nextCount}/${rule.maxStack})`,
  };
}
