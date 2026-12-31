import { ComputedCreatureMetrics, CoreStats } from './stats';

export interface CoreStatHudRow {
  key: keyof CoreStats;
  label: string;
  value: number;
  summary: string;
}

function formatPercent(value: number, maxDecimals = 1): string {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  const fixed = safe.toFixed(maxDecimals);
  return fixed.replace(/\.0+$/, '');
}

/**
 * Builds the 6 player CoreStats rows with exact live derived bonus breakdowns
 * matching src/core/stats.ts formulas.
 */
export function buildCoreStatRows(
  metrics: ComputedCreatureMetrics,
  visionRangeMeters: number
): CoreStatHudRow[] {
  const { core, derived } = metrics;
  const physiqueHpBonus = core.physique * 2;
  const critPct = formatPercent(derived.critChance * 100, 1);
  const foodBonusPct = Math.max(0, Math.round((derived.foodBenefitMult - 1) * 100));
  const heroXpBonusPct = Math.max(0, Math.round((derived.heroXpMult - 1) * 100));
  const squadXpBonusPct = Math.max(0, Math.round((derived.squadXpMult - 1) * 100));
  const squadHpBonusPct = Math.max(0, Math.round((derived.squadHpMult - 1) * 100));
  const flightPart =
    derived.flightStaminaPerSec > 0
      ? `полёт ${Math.round(derived.flightStaminaPerSec)}/с`
      : 'экономия полёта';

  return [
    {
      key: 'physique',
      label: 'Телосложение',
      value: core.physique,
      summary: `Ближ. ${derived.meleeBaseDamage} · +${physiqueHpBonus} HP · броня ${derived.armor} · отброс ×${derived.knockbackMult.toFixed(2)}`,
    },
    {
      key: 'agility',
      label: 'Ловкость',
      value: core.agility,
      summary: `Бег ${derived.sprintSpeed.toFixed(1)} · атака ×${derived.attackSpeedMult.toFixed(2)} · прыж. ${derived.jumpForce.toFixed(1)} · дальн. ${derived.rangedBaseDamage} · крит ${critPct}%`,
    },
    {
      key: 'stamina',
      label: 'Выносливость',
      value: core.stamina,
      summary: `Запас ${Math.round(derived.maxStamina)} · реген +${derived.staminaRegenPerSec.toFixed(1)}/с · ${flightPart}`,
    },
    {
      key: 'health',
      label: 'Здоровье',
      value: core.health,
      summary: `Макс. ${Math.round(derived.maxHp)} HP · реген +${derived.hpRegenPerSec.toFixed(1)}/с · еда +${foodBonusPct}%`,
    },
    {
      key: 'intellect',
      label: 'Интеллект',
      value: core.intellect,
      summary: `Дальн. ${derived.rangedBaseDamage} · опыт +${heroXpBonusPct}% · радар ${Math.round(visionRangeMeters)}м · транспорт и дипл.`,
    },
    {
      key: 'leadership',
      label: 'Лидерство',
      value: core.leadership,
      summary: `Опыт отряда +${squadXpBonusPct}% · здоровье отряда +${squadHpBonusPct}%`,
    },
  ];
}

export interface TopBannersCollapseState {
  allCollapsed: boolean;
  worldEventCollapsed: boolean;
  raidCollapsed: boolean;
  lastWorldEventId: string | null;
}

export function createInitialBannerCollapseState(): TopBannersCollapseState {
  return {
    allCollapsed: false,
    worldEventCollapsed: false,
    raidCollapsed: false,
    lastWorldEventId: null,
  };
}

export function toggleWorldEventBannerCollapse(
  state: TopBannersCollapseState
): TopBannersCollapseState {
  const nextCollapsed = !state.worldEventCollapsed;
  return {
    ...state,
    worldEventCollapsed: nextCollapsed,
    allCollapsed: nextCollapsed ? state.allCollapsed : false,
  };
}

export function toggleRaidBannerCollapse(
  state: TopBannersCollapseState
): TopBannersCollapseState {
  const nextCollapsed = !state.raidCollapsed;
  return {
    ...state,
    raidCollapsed: nextCollapsed,
    allCollapsed: nextCollapsed ? state.allCollapsed : false,
  };
}

export function areVisibleTopBannersCollapsed(
  state: TopBannersCollapseState,
  active: { hasWorldEvent: boolean; hasRaid: boolean }
): boolean {
  if (!active.hasWorldEvent && !active.hasRaid) return state.allCollapsed;
  return (
    (!active.hasWorldEvent || state.worldEventCollapsed) &&
    (!active.hasRaid || state.raidCollapsed)
  );
}

export function toggleAllTopBannersCollapse(
  state: TopBannersCollapseState,
  active: { hasWorldEvent: boolean; hasRaid: boolean }
): TopBannersCollapseState {
  const nextCollapsed = !areVisibleTopBannersCollapsed(state, active);
  return {
    ...state,
    allCollapsed: nextCollapsed,
    worldEventCollapsed: nextCollapsed,
    raidCollapsed: nextCollapsed,
  };
}

/**
 * Syncs world event banner collapse state when a new event ID spawns:
 * - Same event ID: preserves user's manual expand/collapse choice.
 * - New event ID: stays collapsed if user enabled "Collapse all", otherwise expands neatly.
 */
export function syncWorldEventIdChange(
  state: TopBannersCollapseState,
  nextEventId: string | null
): TopBannersCollapseState {
  if (nextEventId === state.lastWorldEventId) {
    return state;
  }
  if (!nextEventId) {
    return {
      ...state,
      lastWorldEventId: null,
    };
  }
  return {
    ...state,
    lastWorldEventId: nextEventId,
    worldEventCollapsed: state.allCollapsed,
  };
}
