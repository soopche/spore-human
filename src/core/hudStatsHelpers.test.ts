import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCreatureStats } from './stats';
import {
  areVisibleTopBannersCollapsed,
  buildCoreStatRows,
  createInitialBannerCollapseState,
  syncWorldEventIdChange,
  toggleAllTopBannersCollapse,
  toggleRaidBannerCollapse,
  toggleWorldEventBannerCollapse,
} from './hudStatsHelpers';

test('buildCoreStatRows returns all 6 CoreStats with accurate live bonus readouts', () => {
  const baseMetrics = computeCreatureStats([], 'omnivore', {
    physique: 10,
    agility: 14,
    stamina: 6,
    health: 12,
    intellect: 11,
    leadership: 10,
  });
  const rows = buildCoreStatRows(baseMetrics, 38);

  assert.equal(rows.length, 6);
  assert.deepEqual(
    rows.map((r) => r.key),
    ['physique', 'agility', 'stamina', 'health', 'intellect', 'leadership']
  );

  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));

  assert.equal(byKey.physique.value, baseMetrics.core.physique);
  assert.match(byKey.physique.summary, /Ближ\.\s+\d+/);
  assert.match(byKey.physique.summary, new RegExp(`\\+${baseMetrics.core.physique * 2} HP`));
  assert.match(byKey.physique.summary, new RegExp(`броня ${baseMetrics.derived.armor}`));

  const expectedCritPct = (baseMetrics.derived.critChance * 100).toFixed(1).replace(/\.0+$/, '');
  assert.match(byKey.agility.summary, new RegExp(`крит ${expectedCritPct}%`));

  assert.match(byKey.stamina.summary, new RegExp(`Запас ${Math.round(baseMetrics.derived.maxStamina)}`));

  const expectedFoodPct = Math.round((baseMetrics.derived.foodBenefitMult - 1) * 100);
  assert.match(byKey.health.summary, new RegExp(`Макс\\. ${Math.round(baseMetrics.derived.maxHp)} HP`));
  assert.match(byKey.health.summary, new RegExp(`еда \\+${expectedFoodPct}%`));

  const expectedHeroXpPct = Math.round((baseMetrics.derived.heroXpMult - 1) * 100);
  assert.match(byKey.intellect.summary, new RegExp(`опыт \\+${expectedHeroXpPct}%`));
  assert.match(byKey.intellect.summary, /радар 38м/);

  const expectedSquadXpPct = Math.round((baseMetrics.derived.squadXpMult - 1) * 100);
  const expectedSquadHpPct = Math.round((baseMetrics.derived.squadHpMult - 1) * 100);
  assert.match(byKey.leadership.summary, new RegExp(`Опыт отряда \\+${expectedSquadXpPct}%`));
  assert.match(byKey.leadership.summary, new RegExp(`здоровье отряда \\+${expectedSquadHpPct}%`));
});

test('top banner collapse state handles individual toggles, collapse-all, and new event IDs', () => {
  let state = createInitialBannerCollapseState();
  state = syncWorldEventIdChange(state, 'evt-1');
  assert.equal(state.worldEventCollapsed, false);
  assert.equal(state.raidCollapsed, false);

  // Manual collapse of world event stays collapsed while same event ID is active
  state = toggleWorldEventBannerCollapse(state);
  assert.equal(state.worldEventCollapsed, true);
  assert.equal(state.allCollapsed, false);
  state = syncWorldEventIdChange(state, 'evt-1');
  assert.equal(state.worldEventCollapsed, true);

  // New event expands when user did NOT click "Collapse all"
  state = syncWorldEventIdChange(state, 'evt-2');
  assert.equal(state.worldEventCollapsed, false);

  // Collapse all collapses both banners and keeps subsequent new event IDs collapsed
  state = toggleAllTopBannersCollapse(state, { hasWorldEvent: true, hasRaid: true });
  assert.equal(state.allCollapsed, true);
  assert.equal(state.worldEventCollapsed, true);
  assert.equal(state.raidCollapsed, true);
  assert.equal(areVisibleTopBannersCollapsed(state, { hasWorldEvent: true, hasRaid: true }), true);

  state = syncWorldEventIdChange(state, 'evt-3');
  assert.equal(state.worldEventCollapsed, true);

  // Manually expanding raid banner clears allCollapsed while keeping world event collapsed
  state = toggleRaidBannerCollapse(state);
  assert.equal(state.raidCollapsed, false);
  assert.equal(state.allCollapsed, false);
  assert.equal(state.worldEventCollapsed, true);
  assert.equal(areVisibleTopBannersCollapsed(state, { hasWorldEvent: true, hasRaid: true }), false);
});
