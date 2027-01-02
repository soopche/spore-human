import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addWorldStoneAmmo,
  consumeWeaponAmmo,
  craftWoodAmmo,
  createDefaultAmmoInventory,
  getAmmoTypeForWeapon,
  resupplyAmmoAtBase,
} from './ammoSystem';
import {
  RESOURCE_PICKUP_RADIUS_M,
  TREE_GROWTH_TICK_SEC,
  TREE_RESPAWN_SEC,
  TREE_SAPLING_MIN_SCALE,
  TREE_SPECIES_CATALOG,
  computeSaplingScale,
  formatTreeRegrowStatus,
  pickBestResourceCandidate,
  resolveInteractPriority,
  selectTreeSpeciesForZone,
  stepHarvestStrike,
} from './interactPriority';
import {
  APPEARANCE_PATTERNS,
  buildCleanUrlAfterHandoff,
  createPresetSave,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  encodeDnaForUrl,
  exportSaveAsJson,
  extractDnaFromUrl,
  extractStage1HandoffFromUrl,
  normalizeAppearance,
  parseSporeAnalogDna,
  randomizeAppearance,
  sanitizeExternalHttpUrl,
} from './dnaContract';
import {
  DEFAULT_ORGAN_PLACEMENTS,
  INTERNAL_ORGANS_CATALOG,
  PARTS_BY_ID,
  PARTS_CATALOG,
  POSTURE_MIN_ERA,
  WEAPONS_BY_ID,
  getMaxInternalOrgansForEra,
  getMaxSpecialSlotsForEra,
  isPartEraLocked,
  isPostureUnlockedForEra,
  normalizeBodyPose,
  normalizeOrganPlacements,
  toggleSpecialPart,
} from './partsCatalog';
import {
  GRAPHICS_PRESETS,
  applyGraphicsPreset,
  computeDrawDistanceCaps,
  computeParticleCount,
  computeShadowMapSize,
  detectMatchingPreset,
  normalizeGraphicsSettings,
} from './graphicsSettings';
import {
  computeSafeFactionSpawnPos,
  generateFactionSpeciesBlueprint,
  pickFactionGatherTarget,
  resolveEnemyCombatPriority,
  resolveTargetSettlementBreachWaypoint,
  stepNpcUnstuck,
} from './factionSpecies';
import {
  ERAS_CATALOG,
  type EraIndex,
  canAdvanceEra,
  formatDurationMMSS,
  getEraDefinition,
  getEraTransitionDurationSeconds,
} from './erasCatalog';
import {
  ALL_SQUAD_CLASSES,
  COMMANDER_REVIVE_SECONDS,
  LOOT_SHIELD_SECONDS,
  MAX_ALLY_LEVEL,
  MAX_COMMANDER_LEVEL,
  MAX_SQUAD_HARD_CAP,
  SQUAD_CLASS_PROFILES,
  TREATY_DURATION_SECONDS,
  TRIBE_MERCENARY_CATALOG,
  BATTERING_RAM_CRAFT_SECONDS,
  BATTERING_RAM_DAMAGE_MULT,
  BATTERING_RAM_WOOD_COST,
  CITY_GUARD_TRAINING_DURATION_SEC,
  TRIBUTE_INTERVAL_SECONDS,
  TRIBUTE_MAX_COLLECTIONS,
  UNIT_TRAINING_DURATION_SEC,
  type RecruitQueueItem,
  applyConquestDecision,
  canSummonVassalLevy,
  collectFactionTribute,
  computeAllyArmorMitigation,
  computeAllyAttackCooldownMult,
  computeAllyDamageBonusMult,
  computeAllyMaxHp,
  computeAllyNextXp,
  computeAllyStats,
  computeCityGuardMaxHp,
  computeCommanderAttackDamage,
  computeEffectiveAllyXpGain,
  computeEffectiveMaxSquadSize,
  computeEraSquadProgression,
  computeFormationOffset,
  computeRaidCadenceForEra,
  computeSoftEffectiveGainedLevels,
  computeTributePayout,
  computeVassalBonusSquadSlots,
  createDefaultFactions,
  createInitialBatteringRamState,
  evaluateDiplomacyAccess,
  getAllyCarryCapacity,
  getAllyLevelUpgradeCost,
  getAllyMaxLevel,
  getAllyUpgradeCost,
  getAllyVisualTier,
  getSquadClassMultipliers,
  getSquadClassProfile,
  getSquadClassScale,
  getSquadRankTitle,
  getSquadRecruitCost,
  getUnitTrainingDurationSeconds,
  handleBatteringRamToggle,
  PLAYER_RAID_GRACE_SECONDS,
  tickBatteringRamCraft,
  tickFactionsAI,
  tickRecruitQueue,
  toggleSquadCombatStance,
} from './factionsSystem';
import {
  WILD_CITY_PERIMETER_BUFFER_M,
  clampWildSpawnOutsidePlayerCities,
  isPointInsidePlayerCity,
  pushWildOutOfPlayerCities,
} from './wildPerimeterGuard';
import {
  BOSS_DEFINITIONS,
  BOSS_PHASE2_HP_THRESHOLD,
  WORLD_ESCALATION_INTERVAL_SEC,
  WORLD_ESCALATION_MAX_TIERS,
  applyBossEscalation,
  computeBossHitVolume,
  computeWorldEscalation,
  createInitialBossState,
  getBossEffectiveVisualScale,
  getBossForDropPart,
  getBossWorldBaseY,
  hitTestBossBody,
  isJumpDodgingShockwave,
  isPointInChargeLane,
  rayHitBossBody,
  selectNextBossSkill,
  stepBossAI,
} from './bossSystem';
import {
  CARAVAN_CAPTURE_SECONDS,
  CARAVAN_INTERACT_RADIUS,
  CARAVAN_ROUTE_WAYPOINTS,
  RAID_TACTICS_CATALOG,
  WORLD_EVENT_ANCHORS,
  WORLD_EVENT_INITIAL_GRACE_SECONDS,
  computeAlphaBeastStats,
  createWorldEvent,
  getRaiderRoleForTactic,
  pickNextWorldEventKind,
  selectRaidTactic,
  shouldAutoSpawnWorldEvent,
  stepCaravanMovement,
  tickWorldEvent,
} from './worldEventsSystem';
import {
  FLIER_STALL_TIMEOUT_SEC,
  computeFlierCombatMove2D,
  computeFlierCombatRangeSpec,
  createFlierWatchdogState,
  stepFlierWatchdog,
} from './flierCombat';
import {
  MAX_SHARED_SAVE_BYTES,
  clampWorldCoord,
  isValidRoomCode,
  isValidSettlementId,
  sanitizePlayerName,
  sanitizeRoomCode,
  validateSharedSavePayload,
} from './multiplayerTypes';
import {
  ALLY_CARRY_RETURN_THRESHOLD,
  POISON_DEFAULT_DURATION_SEC,
  POISON_TICK_DAMAGE,
  STUN_DEFAULT_DURATION_SEC,
  STUN_IMMUNITY_SEC,
  addToAllyCarrySatchel,
  computeAimLaunchVelocity,
  computeAllyWallSpikeBacklash,
  computeGuardedIncomingDamage,
  GUARD_INVULN_DURATION_SEC,
  GUARD_COOLDOWN_SEC,
  createGuardShieldState,
  activateGuardShield,
  tickGuardShield,
  isGuardShieldActive,
  computeManualBallisticVelocity,
  computeMeleeComboHit,
  computeNpcProjectileShot,
  computeWildHitbox,
  computeWildKillFoodDrop,
  createEmptyAllyCarrySatchel,
  formatAllyCarrySummary,
  getAllyOverheadAlert,
  getProjectileGravityForWeapon,
  hitTestWildBody,
  isAllyCarrySatchelFull,
  isTargetInMeleeCone,
  nextGatherFocus,
  sampleBallisticArc,
  stepAllyHungerNeed,
} from './combatSystem';
import {
  FREE_CAM_MAX_HEIGHT,
  FREE_CAM_MAX_SPEED,
  FREE_CAM_MIN_SPEED,
  PLAYER_RESPAWN_DURATION_SEC,
  adjustSpectatorCameraSpeed,
  computeFreeCameraLookPoint,
  computeRestoredFollowCamera,
  enterPlayerRespawnMode,
  jumpFreeCameraToTarget,
  stepSpectatorFreeCamera,
  tickPlayerRespawn,
} from './respawnSystem';
import { computeVisionProfile } from './visionSystem';
import {
  VEHICLE_BUILD_DURATION_SEC,
  VEHICLES_BY_ID,
  computeVehiclePerformance,
  craftOrRepairVehicle,
  damageVehicleState,
  evaluateVehicleAccess,
  normalizeVehicleFleet,
  repairDamagedVehicle,
  resolveVehicleKeyAction,
  startVehicleBuild,
  tickVehicleBuilds,
} from './vehiclesSystem';
import {
  CITY_DEFENSE_TRIGGER_COOLDOWN_SEC,
  SettlementPerimeterZone,
  SolidWallCollider,
  WALL_REBUILD_DURATION_SEC,
  WALL_REPAIR_FULL_DURATION_SEC,
  WALL_REPAIR_IDLE_DELAY_SEC,
  computeCircularRingLayout,
  computeInteriorRampGeometry,
  computeMainBuildingMaxHp,
  computeRampSegmentAngles,
  computeSettlementGateWaypoint,
  computeWallAndGateMaxHp,
  computeWallSiegeDamage,
  distancePointToWallSurface2D,
  enforceUnbreachedSettlementPerimeter,
  findClosestWallAtPoint,
  getWalkableSurfaceHeightAt,
  isSegmentBlockedByIntactWall,
  isSettlementPerimeterBreached,
  resolveSiegePriorityTarget,
  resolveWallsCollision,
  separateActors2D,
  tickWallRepairState,
  tryTriggerCityDefense,
} from './wallCollision';
import {
  MINI_LAKES,
  SETTLEMENT_PADS,
  findMiniLakeAt,
  getBiomeAt,
  getWaterSurfaceHeightAt,
  groundHeightAt,
} from '../three/terrain';
import { getSettlementRingSpec } from '../three/SettlementBuilder';
import { computeAudioDistanceGain } from '../three/audio';
import {
  FLIGHT_FALL_STAMINA_THRESHOLD,
  applyFoodEffect,
  applySleepRecovery,
  applyWaterEffect,
  awardPlayerXp,
  awardSkillXp,
  computeCombatDamage,
  computeCreatureStats,
  getEffectiveMaxStamina,
  spendStatPoint,
  stepFlightExhaustion,
  tickNeeds,
} from './stats';
import {
  COOP_RECONNECT_GRACE_MS,
  DEFAULT_MQTT_COOP_SETTINGS,
  MAX_MQTT_PAYLOAD_BYTES,
  MQTT_TOPIC_PREFIX,
  applySettlementClaim,
  buildMqttPlayerMeta,
  buildMqttTopic,
  clearCoopReconnectCheckpoint,
  createDefaultMqttSettlements,
  electRoomHost,
  formatCountdownMmSs,
  generateMqttRoomCode,
  getBrokerDisplayLabel,
  getRemainingReconnectMs,
  isValidMqttRoomCode,
  loadCoopReconnectCheckpoint,
  markSettlementDisconnected,
  normalizeMqttRoomCode,
  pruneExpiredSettlementReservations,
  releasePlayerSettlement,
  sanitizeCoopSettings,
  sanitizeIncomingMeta,
  sanitizeIncomingState,
  sanitizeMqttBrokerUrl,
  sanitizeWorldSnapshotPayload,
  saveCoopReconnectCheckpoint,
} from '../net/mqttRoom';
import {
  TOUCH_CONTROLS_STORAGE_KEY,
  readTouchControlsEnabled,
  writeTouchControlsEnabled,
} from './touchControlsPref';

test('parseSporeAnalogDna migrates legacy v1 save safely to v3 without crashing', () => {
  const v1Save = JSON.stringify({
    version: 1,
    species: 'Старый Вид',
    diet: 'omnivore',
    palette: { primary: '#ef6b3b', secondary: '#2bb7b0', belly: '#f7c593', eyeIris: '#7a4424' },
    parts: [
      { slot: 'body', partId: 'body_amphibian_3', attachment: 'mid', scale: 1 },
      { slot: 'eyes', partId: 'eyes_stalk', attachment: 'top', scale: 1 },
      { slot: 'mouth', partId: 'mouth_omnivore_smile', attachment: 'front', scale: 1 },
      { slot: 'special', partId: 'special_glider_wings', attachment: 'mid', scale: 1 },
    ],
    era: 'tribe',
    dnaPoints: 110,
    squad: {
      command: 'follow',
      members: [{ id: 'a1', name: 'Риф', role: 'fighter', recruited: true, hp: 140, maxHp: 140 }],
    },
  });

  const res = parseSporeAnalogDna(v1Save);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.data.version, 3);
  assert.equal(res.data.eraIndex, 1);
  // Upright posture now unlocks at Era 2, so Era 1 legacy save falls back safely to aquatic
  assert.equal(res.data.posture, 'aquatic');
  assert.equal(createPresetSave('amphibian').posture, 'aquatic');
  assert.equal(res.data.factions.length, 4);
  assert.equal(res.data.squad.formation, 'wedge');
  assert.equal(res.data.squad.members[0].role, 'infantry');
  assert.ok(res.data.palette.limbs);
  assert.ok(res.data.palette.pattern);
  assert.ok(res.data.palette.eyeStyle);
  // Legacy special_glider_wings migrated cleanly into wings slot
  assert.ok(res.data.parts.some((p) => p.slot === 'wings' && p.partId === 'wings_membrane'));
});

test('visionSystem dynamically adjusts range, night fog, underwater clarity, and trajectory', () => {
  const base = createPresetSave('amphibian');
  const primParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_primitive' } : p));
  const owlParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_owl' } : p));
  const eagleParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_eagle_multi' } : p));

  const primNight = computeVisionProfile({
    parts: primParts,
    intellect: 5,
    eraIndex: 0,
    timeOfDay: 0.0, // Midnight
    isUnderwater: false,
    nearCampLight: false,
  });
  const owlNight = computeVisionProfile({
    parts: owlParts,
    intellect: 5,
    eraIndex: 0,
    timeOfDay: 0.0,
    isUnderwater: false,
    nearCampLight: false,
  });
  const eagleDay = computeVisionProfile({
    parts: eagleParts,
    intellect: 12,
    eraIndex: 3,
    timeOfDay: 0.5,
    isUnderwater: false,
    nearCampLight: false,
  });

  assert.ok(primNight.effectiveRangeMeters <= 18);
  assert.ok(primNight.vignetteIntensity > 0.3);
  assert.ok(owlNight.effectiveRangeMeters > primNight.effectiveRangeMeters * 2);
  assert.ok(eagleDay.effectiveRangeMeters >= 110);
  assert.equal(eagleDay.vignetteIntensity, 0);
  assert.ok(eagleDay.trajectoryRatio > primNight.trajectoryRatio);
  assert.ok(eagleDay.cameraFar > primNight.cameraFar);
});

test('combatSystem checks melee cone, 3-hit combo escalation, and ballistic trajectory', () => {
  const hitFront = isTargetInMeleeCone({ x: 0, y: 0, z: 0 }, 0, { x: 0.4, y: 0, z: 2.2 }, 3.2, 95);
  assert.equal(hitFront.hit, true);

  const missBehind = isTargetInMeleeCone({ x: 0, y: 0, z: 0 }, 0, { x: 0, y: 0, z: -2.2 }, 3.2, 95);
  assert.equal(missBehind.hit, false);

  const save = createPresetSave('amphibian');
  const metrics = computeCreatureStats(save.parts, save.diet);
  const hit1 = computeMeleeComboHit({ comboStep: 1, derived: metrics.derived, skills: save.skills, rngValue: 0.5 });
  const hit3 = computeMeleeComboHit({ comboStep: 3, derived: metrics.derived, skills: save.skills, rngValue: 0.5 });
  assert.ok(hit3.damage > hit1.damage);
  assert.ok(hit3.knockbackForce > hit1.knockbackForce);

  const vel = computeAimLaunchVelocity({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0.5, z: 16 }, 26, 13.5, 0.01);
  const arc = sampleBallisticArc({ x: 0, y: 1.4, z: 0 }, vel, 13.5, 1.0, () => 0);
  assert.ok(arc.points.length >= 4);
  assert.ok(arc.impactPoint !== null);
});

test('erasCatalog enforces two-step Sub-Stage fortification and Next Era (always 5 quests, complete any 3 of 5 + resources)', () => {
  // Step 0 -> Sub-Stage 1 blocked without enough resources
  const blocked = canAdvanceEra(0, 5, 1, { wood: 1, stone: 1, ore: 0 }, 0, {
    subStage: 0,
    squadCount: 0,
    physique: 10,
  });
  assert.equal(blocked.canAdvance, false);
  assert.equal(blocked.actionKind, 'substage');
  assert.equal(blocked.pathOptions.length, 5);
  assert.equal(blocked.requiredPathsCount, 3);
  assert.equal(blocked.resourceChecks.every((rc) => rc.met), false);
  assert.ok(blocked.resourceChecks.some((rc) => !rc.met));

  // Step 1: Era 0 Sub-Stage 0 -> 1 needs resources (wood: 22, stone: 12) + any 3 of 5 solo-achievable tasks
  const readySubStage = canAdvanceEra(
    0,
    10,
    3,
    { wood: 22, stone: 12, ore: 0 },
    0,
    { subStage: 0, squadCount: 0, physique: 14, leadership: 6, agility: 10 }
  );
  assert.equal(readySubStage.canAdvance, true);
  assert.equal(readySubStage.actionKind, 'substage');
  assert.equal(readySubStage.requiredPathsCount, 3);
  assert.ok(readySubStage.metPathsCount >= 3);

  // Step 2: Era 0 Sub-Stage 1 -> Era 1 needs resources (32/18/4) + 3 DIFFERENT tasks (of 5)
  const onlyTwoTasks = canAdvanceEra(
    0,
    12,
    4,
    { wood: 32, stone: 18, ore: 4 },
    0,
    { subStage: 1, squadCount: 0, physique: 12, leadership: 6, agility: 12 }
  );
  assert.equal(onlyTwoTasks.actionKind, 'next_era');
  assert.equal(onlyTwoTasks.requiredPathsCount, 3);
  assert.equal(onlyTwoTasks.metPathsCount, 2);
  assert.equal(onlyTwoTasks.canAdvance, false);

  const threeTasksReady = canAdvanceEra(
    0,
    12,
    4,
    { wood: 32, stone: 18, ore: 4 },
    0,
    { subStage: 1, squadCount: 0, physique: 16, leadership: 6, agility: 12 }
  );
  assert.equal(threeTasksReady.canAdvance, true);
  assert.equal(threeTasksReady.nextEra?.index, 1);
  assert.ok(threeTasksReady.metPathsCount >= 3);

  // Era 2 (subStage 1) -> Era 3 without forcing Intellect (Level 9 + Squad 3 + Physique 24 = 3 tasks)
  const readyStrengthEra3 = canAdvanceEra(
    2,
    6,
    9,
    { wood: 76, stone: 44, ore: 34 },
    0,
    { subStage: 1, squadCount: 3, physique: 24, leadership: 8, agility: 12 }
  );
  assert.equal(readyStrengthEra3.canAdvance, true);
  assert.equal(readyStrengthEra3.nextEra?.index, 3);
  assert.equal(getEraDefinition(5).unlockedMeleeWeaponId, 'melee_tactical_knife');
  assert.equal(getEraDefinition(6).unlockedMeleeWeaponId, 'melee_energy_blade');
});

test('Spore per-part morphing and posture dynamically control mass, wing lift, and flight capability', () => {
  const base = createPresetSave('amphibian');

  // Heavy morphed torso + small wings -> insufficient lift ratio -> glide_only
  const heavyBodySmallWings = [
    ...base.parts.map((p) =>
      p.slot === 'body' ? { ...p, scale: 1.45, width: 1.45, length: 1.35 } : p
    ),
    { slot: 'wings' as const, partId: 'wings_dragon', attachment: 'top' as const, scale: 0.72, length: 0.75 },
  ];
  const heavyMetrics = computeCreatureStats(heavyBodySmallWings, base.diet, undefined, 'aquatic');

  // Light body + huge wide wings -> high lift ratio -> true flight
  const lightBodyHugeWings = [
    ...base.parts.map((p) =>
      p.slot === 'body' ? { ...p, scale: 0.85, width: 0.85, length: 0.9 } : p
    ),
    { slot: 'wings' as const, partId: 'wings_dragon', attachment: 'top' as const, scale: 1.45, length: 1.45, width: 1.25 },
  ];
  const lightMetrics = computeCreatureStats(lightBodyHugeWings, base.diet, undefined, 'aquatic');

  assert.ok(heavyMetrics.derived.mass > lightMetrics.derived.mass);
  assert.ok(lightMetrics.derived.wingLift > heavyMetrics.derived.wingLift);
  assert.ok(lightMetrics.derived.flightLiftRatio > heavyMetrics.derived.flightLiftRatio);
  assert.equal(heavyMetrics.derived.flightCapability, 'glide_only');
  assert.equal(lightMetrics.derived.flightCapability, 'heavy_flight');

  const eagleLight = [
    ...base.parts.map((p) =>
      p.slot === 'body' ? { ...p, scale: 0.85, width: 0.85, length: 0.9 } : p
    ),
    { slot: 'wings' as const, partId: 'wings_eagle', attachment: 'top' as const, scale: 1.45, length: 1.45, width: 1.25 },
  ];
  assert.equal(computeCreatureStats(eagleLight, base.diet, undefined, 'aquatic').derived.flightCapability, 'flight');

  // Upright bipedal posture vs aquatic posture
  const uprightMetrics = computeCreatureStats(base.parts, base.diet, undefined, 'upright');
  const aquaticMetrics = computeCreatureStats(base.parts, base.diet, undefined, 'aquatic');
  assert.equal(uprightMetrics.derived.posture, 'upright');
  assert.ok(uprightMetrics.derived.walkSpeed >= aquaticMetrics.derived.walkSpeed);
  assert.ok(aquaticMetrics.derived.swimSpeed > uprightMetrics.derived.swimSpeed);
});

test('bossSystem stays passive until provoked or close, telegraphs dodgeable boulder & charge, then staggers', () => {
  const boss = createInitialBossState(BOSS_DEFINITIONS[0]);
  assert.equal(boss.state, 'passive_roam');
  assert.equal(boss.provoked, false);

  // Far player does not aggro boss
  stepBossAI(boss, 0.5, boss.x + 35, boss.z, true);
  assert.equal(boss.provoked, false);
  assert.equal(boss.state, 'passive_roam');

  // Close player (< aggroRadius) provokes boss
  stepBossAI(boss, 0.2, boss.x + 8, boss.z, true);
  assert.equal(boss.provoked, true);
  assert.equal(boss.state, 'chase');

  // Cooldown ready -> starts boulder telegraph first (lastSkill defaults to 'charge')
  boss.skillCooldown = 0;
  const startBoulder = stepBossAI(boss, 0.1, boss.x + 14, boss.z, true);
  assert.equal(startBoulder.telegraphStarted, 'boulder');
  assert.equal(boss.state, 'telegraph_boulder');

  // Finish boulder telegraph -> emits boulderImpact at telegraphed spot
  const impact = stepBossAI(boss, 2.0, boss.x + 25, boss.z, true);
  assert.ok(impact.boulderImpact !== undefined);
  assert.equal(boss.state, 'chase');

  // Next skill -> directional charge telegraph -> charging -> staggered punish window
  boss.skillCooldown = 0;
  const startCharge = stepBossAI(boss, 0.1, boss.x + 15, boss.z, true);
  assert.equal(startCharge.telegraphStarted, 'charge');
  assert.equal(boss.state, 'telegraph_charge');
  assert.equal(isPointInChargeLane(boss, boss.x + 10, boss.z), true);
  assert.equal(isPointInChargeLane(boss, boss.x + 10, boss.z + 10), false);

  // Finish charge windup -> enters charging
  stepBossAI(boss, 2.0, boss.x + 15, boss.z, true);
  assert.equal(boss.state, 'charging');

  // Finish rush -> enters staggered punish window
  const rushDone = stepBossAI(boss, 2.5, boss.x + 15, boss.z + 10, true);
  assert.equal(rushDone.staggeredStarted, true);
  assert.equal(boss.state, 'staggered');
});

test('factionsSystem diplomacy, formations, squad ranks, and living AI raids behave deterministically', () => {
  const lowInt = evaluateDiplomacyAccess({
    intellect: 6,
    hasSpeechMouth: false,
    eraIndex: 0,
    relation: 'neutral',
  });
  assert.equal(lowInt.canNegotiate, false);

  const speech = evaluateDiplomacyAccess({
    intellect: 6,
    hasSpeechMouth: true,
    eraIndex: 0,
    relation: 'neutral',
  });
  assert.equal(speech.canNegotiate, true);
  assert.equal(speech.canAlly, true);

  const w0 = computeFormationOffset('wedge', 0, 3, 0);
  const w1 = computeFormationOffset('wedge', 1, 3, 0);
  assert.ok(w0.dx !== w1.dx);
  assert.equal(getSquadRankTitle(4), 'Гвардеец');

  // Living AI factions: peaceful tribes develop faster & never attack unprovoked; aggressive tribes launch bot-vs-bot raids!
  const factions = createDefaultFactions();
  factions[0].growthProgress = 0; // neutral_trade (peaceful)
  factions[1].growthProgress = 0; // aggressive_raider (hostile)
  const growTick = tickFactionsAI(factions, 10, 1);
  assert.ok(growTick.updated[0].growthProgress > growTick.updated[1].growthProgress);
  assert.equal(growTick.events.some((e) => e.factionId === 'neutral_trade' && e.type === 'raid_launched'), false);

  // Aggressive bot-vs-bot raid targeting another AI tribe when raidTargetRoll < 0.55
  factions[1].growthProgress = 99;
  factions[1].raidCooldown = 1;
  const tickBotWar = tickFactionsAI(factions, 5, 1, { raidTargetRoll: 0.2 });
  const botRaid = tickBotWar.events.find((e) => e.type === 'raid_launched' && e.factionId === 'aggressive_raider');
  assert.ok(botRaid);
  assert.notEqual(botRaid?.targetId, 'player');

  // Conquest choices: loot, tribute, vassal + automatic tribute & vassal patrol events
  const looted = applyConquestDecision(factions[1], 'loot');
  assert.ok(looted.reward.dna >= 65 && looted.reward.wood > 0);
  const trib = applyConquestDecision(factions[1], 'tribute');
  assert.equal(trib.updated.relation, 'tributary');
  const vass = applyConquestDecision(factions[1], 'vassal');
  assert.equal(vass.updated.relation, 'vassal');

  const vassList = createDefaultFactions();
  vassList[1] = { ...vass.updated, vassalTimer: 1 };
  vassList[0] = { ...trib.updated, id: 'neutral_trade', vassalTimer: 1 };
  const tickSubj = tickFactionsAI(vassList, 3, 2);
  assert.ok(tickSubj.events.some((e) => e.type === 'vassal_patrol' && e.factionId === 'aggressive_raider'));
  assert.ok(tickSubj.events.some((e) => e.type === 'tribute_delivered' && e.factionId === 'neutral_trade'));

  // Harder squad recruitment requires DNA + camp resources & tribe mercenaries exist for all 4 tribes
  const infCost = getSquadRecruitCost('infantry', 1);
  assert.ok(infCost.dna >= 40 && infCost.wood > 0 && infCost.stone > 0);
  assert.ok(TRIBE_MERCENARY_CATALOG.neutral_trade.cost.dna > 0);
  assert.ok(TRIBE_MERCENARY_CATALOG.iron_bastion.cost.ore > 0);

  // Player-controlled co-op settlement is not overwritten by AI raid logic
  const factions2 = createDefaultFactions();
  factions2[1].raidCooldown = 0;
  const tickCoop = tickFactionsAI(factions2, 5, 1, { playerControlledFactionId: 'aggressive_raider' });
  assert.equal(tickCoop.events.some((e) => e.factionId === 'aggressive_raider'), false);
});

test('multiplayerTypes validators sanitize room codes, names, coordinates, and cap save payloads', () => {
  assert.equal(sanitizeRoomCode(' ab-12!c '), 'AB12C');
  assert.equal(isValidRoomCode('AB12C'), true);
  assert.equal(isValidRoomCode('X'), false);
  assert.equal(sanitizePlayerName('  <script>Вождь</script>  '), 'scriptВождь/script');
  assert.equal(sanitizePlayerName('   '), 'Игрок');
  assert.equal(isValidSettlementId('forest_hunters'), true);
  assert.equal(isValidSettlementId('unknown_camp'), false);
  assert.equal(clampWorldCoord(9999), 320);
  assert.equal(clampWorldCoord(Number.NaN, 12), 12);

  assert.equal(validateSharedSavePayload('').ok, true);
  assert.equal(validateSharedSavePayload('{"version":3}').ok, true);
  assert.equal(validateSharedSavePayload('not-json').ok, false);
  const oversized = JSON.stringify({ pad: 'a'.repeat(MAX_SHARED_SAVE_BYTES + 10) });
  assert.equal(validateSharedSavePayload(oversized).ok, false);
});

test('vehiclesSystem gates vehicles by era & relaxed intellect and scales performance with intellect', () => {
  const era1Low = evaluateVehicleAccess(1, 5);
  assert.equal(era1Low.some((v) => v.canDrive), false);

  const era2LowInt = evaluateVehicleAccess(2, 4);
  assert.equal(era2LowInt.find((v) => v.def.id === 'raft_boat')?.canDrive, false);

  const era2Ready = evaluateVehicleAccess(2, 7);
  assert.equal(era2Ready.find((v) => v.def.id === 'raft_boat')?.canDrive, true);

  const era5Genius = evaluateVehicleAccess(5, 18);
  assert.equal(
    era5Genius.filter((v) => v.def.requiredEra <= 5).every((v) => v.canDrive),
    true
  );
  assert.equal(
    era5Genius.filter((v) => v.def.requiredEra === 6).every((v) => !v.canDrive),
    true
  );

  const era6Genius = evaluateVehicleAccess(6, 18);
  assert.equal(era6Genius.every((v) => v.canDrive), true);

  const hoverSlow = computeVehiclePerformance(VEHICLES_BY_ID.hover_glider, 14);
  const hoverFast = computeVehiclePerformance(VEHICLES_BY_ID.hover_glider, 24);
  assert.ok(hoverFast.topSpeed > hoverSlow.topSpeed);
  assert.ok(hoverFast.turnRate > hoverSlow.turnRate);
});

test('wallCollision blocks solid walls/closed gates and opens passable breaches when broken or open', () => {
  const walls: SolidWallCollider[] = [
    {
      id: 'w1',
      ownerId: 'aggressive_raider',
      centerX: 10,
      centerZ: 0,
      halfWidth: 3,
      halfDepth: 0.7,
      yaw: 0,
      isGate: true,
      isOpen: false,
      destroyed: false,
      hp: 180,
      maxHp: 180,
    },
  ];

  // Blocked while closed & intact
  const blocked = resolveWallsCollision(10, 0.5, 0.85, walls, () => false);
  assert.equal(blocked.collided, true);
  assert.ok(blocked.z >= 1.5);
  assert.equal(blocked.hitWallId, 'w1');

  // Targetable by combat
  assert.equal(findClosestWallAtPoint(10, 1.8, 3.0, walls, 'player')?.id, 'w1');

  // Owner/ally NPCs pass straight through their own gate even when closed!
  assert.equal(resolveWallsCollision(10, 0.5, 0.85, walls, (id) => id === 'aggressive_raider').collided, false);

  // Enemies stay strictly blocked EVEN when the gate is visually lifted for an owner!
  walls[0].isOpen = true;
  assert.equal(resolveWallsCollision(10, 0.5, 0.85, walls, () => false).collided, true);

  // Passable to enemies only once destroyed
  walls[0].isOpen = false;
  walls[0].destroyed = true;
  assert.equal(resolveWallsCollision(10, 0.5, 0.85, walls, () => false).collided, false);

  // Era 1 low jumpable wooden palisade blocks walking (alt=0) but allows jumping over (alt=1.35)
  const lowWall: SolidWallCollider[] = [
    {
      id: 'pal_0',
      ownerId: 'aggressive_raider',
      centerX: 20,
      centerZ: 0,
      halfWidth: 3,
      halfDepth: 0.4,
      yaw: 0,
      isGate: false,
      isOpen: false,
      destroyed: false,
      hp: 75,
      maxHp: 75,
      wallHeight: 1.25,
      jumpable: true,
    },
  ];
  assert.equal(resolveWallsCollision(20, 0.4, 0.85, lowWall, () => false, 0).collided, true);
  assert.equal(resolveWallsCollision(20, 0.4, 0.85, lowWall, () => false, 1.35).collided, false);
});

test('expanded 4-biome terrain resolves deep sea, beach, forest, plains, and mountains', () => {
  assert.equal(getBiomeAt(-180, 0), 'deep_water');
  assert.equal(getBiomeAt(12, 0), 'beach');
  assert.equal(getBiomeAt(95, -108), 'forest');
  assert.equal(getBiomeAt(135, 102), 'mountains');
  assert.equal(getBiomeAt(130, 10), 'plains');
});

test('player progression, wings flight stamina, URL roundtrip, and needs work cleanly', () => {
  const save = createPresetSave('amphibian');
  const lvl = awardPlayerXp(save.progression, 70);
  assert.equal(lvl.leveledUp, true);
  assert.equal(lvl.updated.level, 2);
  assert.equal(lvl.updated.unspentStatPoints, 2);

  const spent = spendStatPoint(lvl.updated, 'intellect');
  assert.equal(spent.unspentStatPoints, 1);
  assert.equal(spent.bonusStats.intellect, 1);

  const dragonParts = [
    ...save.parts,
    { slot: 'wings' as const, partId: 'wings_dragon', attachment: 'top' as const, scale: 1.1 },
  ];
  const mDragon = computeCreatureStats(dragonParts, save.diet, spent.bonusStats);
  assert.equal(mDragon.derived.wingType, 'dragon');
  assert.equal(mDragon.derived.canDoubleJump, true);
  assert.ok(mDragon.derived.flightStaminaPerSec > 0);

  const encoded = encodeDnaForUrl(save);
  assert.equal(extractDnaFromUrl(`?dna=${encoded}`, ''), encoded);

  const shore = applyWaterEffect({ ...save.needs, waterReserve: 5, thirst: 40 }, 'shore_drink');
  assert.equal(shore.drank, true);
  assert.ok(applyFoodEffect(save.needs, 'fruit', 'herbivore', 160).nutrition > 30);
  assert.ok(getEffectiveMaxStamina(120, 90) < getEffectiveMaxStamina(120, 10));
  assert.equal(applySleepRecovery(save.needs, 160, 120).fatigue, 0);
  assert.ok(tickNeeds(save.needs, 2, mDragon.derived, { isSprinting: false, isSwimming: false, isUnderwater: false, isFlying: true }).stamina < save.needs.stamina);
  assert.ok(computeCombatDamage('melee', mDragon.derived, save.skills) >= 5);
  assert.equal(awardSkillXp(save.skills.melee, 40).leveledUp, true);

  // Early-game pacing starts calmer and scales faster with Agility investment
  const baseMetrics = computeCreatureStats(save.parts, save.diet);
  const agileMetrics = computeCreatureStats(save.parts, save.diet, {
    physique: 0,
    agility: 10,
    stamina: 0,
    health: 0,
    intellect: 0,
    leadership: 0,
  });
  assert.ok(baseMetrics.derived.walkSpeed < 5.2);
  assert.ok(agileMetrics.derived.walkSpeed > baseMetrics.derived.walkSpeed);
  assert.ok(agileMetrics.derived.attackSpeedMult > baseMetrics.derived.attackSpeedMult);
});

test('ammoSystem enforces finite ammo for all ranged weapons, world stones, wood crafting, and base-only resupply', () => {
  let ammo = createDefaultAmmoInventory(2);

  // Stones deplete to 0 and refuse further shots
  const s1 = consumeWeaponAmmo(ammo, 'ranged_stone');
  assert.equal(s1.ok, true);
  const s2 = consumeWeaponAmmo(s1.nextAmmo, 'ranged_stone');
  assert.equal(s2.ok, true);
  assert.equal(s2.remaining, 0);
  const s3 = consumeWeaponAmmo(s2.nextAmmo, 'ranged_stone');
  assert.equal(s3.ok, false);

  // World stone pickup replenishes stone ammo
  const picked = addWorldStoneAmmo(s2.nextAmmo, 5);
  assert.equal(picked.added, 5);
  assert.equal(picked.nextAmmo.stones, 5);

  // Javelins & bow arrows can be crafted from wood anywhere (1 wood -> 6 arrows)
  const craftArrow = craftWoodAmmo(picked.nextAmmo, 'arrows', 4);
  assert.equal(craftArrow.ok, true);
  assert.equal(craftArrow.nextWood, 3);
  assert.equal(craftArrow.nextAmmo.arrows, picked.nextAmmo.arrows + 6);

  const craftJavNoWood = craftWoodAmmo(picked.nextAmmo, 'javelins', 0);
  assert.equal(craftJavNoWood.ok, false);

  // High-tier weapons (musket bullets, crossbow bolts, plasma cells) are finite and ONLY resupplied at Base!
  const bulletAmmo = { ...createDefaultAmmoInventory(), bullets: 1, plasma: 0 };
  const shotBullet = consumeWeaponAmmo(bulletAmmo, 'ranged_musket');
  assert.equal(shotBullet.ok, true);
  assert.equal(shotBullet.remaining, 0);
  assert.equal(consumeWeaponAmmo(shotBullet.nextAmmo, 'ranged_musket').ok, false);

  const awayResupply = resupplyAmmoAtBase(
    shotBullet.nextAmmo,
    'bullets',
    { wood: 20, stone: 20, ore: 20, pearls: 10 },
    false
  );
  assert.equal(awayResupply.ok, false);

  const atBaseBullets = resupplyAmmoAtBase(
    shotBullet.nextAmmo,
    'bullets',
    { wood: 20, stone: 20, ore: 20, pearls: 10 },
    true
  );
  assert.equal(atBaseBullets.ok, true);
  assert.ok(atBaseBullets.nextAmmo.bullets > 0);
  assert.ok(atBaseBullets.nextResources.ore < 20);

  const atBasePlasma = resupplyAmmoAtBase(
    atBaseBullets.nextAmmo,
    'plasma',
    { ...atBaseBullets.nextResources, pearls: 4 },
    true
  );
  assert.equal(atBasePlasma.ok, true);
  assert.ok(atBasePlasma.nextAmmo.plasma > 0);
  assert.equal(atBasePlasma.nextResources.pearls, 3);
});

test('bossSystem includes 5 total bosses (3 land + 2 aquatic in deep sea) with aquatic pearl rewards', () => {
  assert.equal(BOSS_DEFINITIONS.length, 5);
  const aquaticBosses = BOSS_DEFINITIONS.filter((b) => b.isAquatic);
  const landBosses = BOSS_DEFINITIONS.filter((b) => !b.isAquatic);
  assert.equal(aquaticBosses.length, 2);
  assert.equal(landBosses.length, 3);
  for (const ab of aquaticBosses) {
    assert.equal(getBiomeAt(ab.homeX, ab.homeZ), 'deep_water');
    assert.ok((ab.pearlReward ?? 0) >= 6);
    assert.ok((ab.fishReward ?? 0) >= 3);
  }
});

test('spine & head bodyPose, all 5 postures, pearls, and ammo round-trip cleanly through save JSON', () => {
  const save = createPresetSave('amphibian');
  save.posture = 'raptor';
  save.bodyPose = normalizeBodyPose({
    spinePitch: 24,
    spineCurve: -0.6,
    headHeight: 0.65,
    headForward: 0.4,
    headPitch: -18,
  });
  save.inventory.pearls = 7;
  save.ammo.arrows = 24;
  save.ammo.bullets = 9;

  const parsed = parseSporeAnalogDna(exportSaveAsJson(save));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.posture, 'raptor');
  assert.equal(parsed.data.bodyPose.spinePitch, 24);
  assert.equal(parsed.data.bodyPose.headHeight, 0.65);
  assert.equal(parsed.data.bodyPose.headPitch, -18);
  assert.equal(parsed.data.inventory.pearls, 7);
  assert.equal(parsed.data.ammo.arrows, 24);
  assert.equal(parsed.data.ammo.bullets, 9);

  // New postures (raptor & arched) produce distinct stat balances
  const raptorMetrics = computeCreatureStats(save.parts, save.diet, undefined, 'raptor');
  const archedMetrics = computeCreatureStats(save.parts, save.diet, undefined, 'arched');
  assert.equal(raptorMetrics.derived.posture, 'raptor');
  assert.equal(archedMetrics.derived.posture, 'arched');
  assert.ok(raptorMetrics.derived.sprintSpeed > archedMetrics.derived.sprintSpeed);
});

test('settlement plateaus are strictly flat across wall rings so circular walls never float or gap', () => {
  assert.equal(SETTLEMENT_PADS.length, 5);
  for (const pad of SETTLEMENT_PADS) {
    const centerY = groundHeightAt(pad.x, pad.z);
    assert.ok(Math.abs(centerY - pad.targetY) < 1e-6);
    // Sample 12 points around Era 5 max wall radius (14.5m) inside each settlement pad
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sampleY = groundHeightAt(pad.x + Math.cos(a) * 14.5, pad.z + Math.sin(a) * 14.5);
      assert.ok(
        Math.abs(sampleY - pad.targetY) < 1e-6,
        `Expected flat terrain at pad (${pad.x},${pad.z}) angle ${a}, got ${sampleY} vs ${pad.targetY}`
      );
    }
  }
});

test('circular wall specs expand every era from Era 0 and enable walkable ramparts + stairs from Era 2+', () => {
  const s0 = getSettlementRingSpec(0);
  const s1 = getSettlementRingSpec(1);
  const s2 = getSettlementRingSpec(2);
  const s3 = getSettlementRingSpec(3);
  const s5 = getSettlementRingSpec(5);

  // Era 0 already has circular low fragile walls
  assert.ok(s0.segmentCount >= 8 && s0.wallRadius >= 6 && s0.wallHp > 0);
  assert.equal(s0.walkableTop, false);
  // Every era widens city, thickens walls, and raises HP
  assert.ok(s1.wallRadius > s0.wallRadius && s1.wallDepth > s0.wallDepth && s1.wallHp > s0.wallHp);
  assert.ok(s2.wallRadius > s1.wallRadius && s2.wallDepth > s1.wallDepth && s2.wallHp > s1.wallHp);
  assert.ok(s3.wallRadius > s2.wallRadius && s3.wallDepth > s2.wallDepth && s3.wallHp > s2.wallHp);
  assert.ok(s5.wallRadius > s3.wallRadius && s5.wallDepth > s3.wallDepth && s5.wallHp > s3.wallHp);
  // Era 2+ walls are walkable ramparts with interior stairs and growing defensive bastions
  assert.equal(s2.walkableTop, true);
  assert.ok(s2.rampCount >= 2 && s2.defensePositions >= 2);
  assert.ok(s5.defensePositions > s2.defensePositions);

  // Upgrading a settlement to Sub-Stage II makes walls taller, thicker, and spiked!
  const s1Up = getSettlementRingSpec(1, 1);
  const s2Up = getSettlementRingSpec(2, 1);
  assert.ok(s1Up.wallHeight > s1.wallHeight && s1Up.wallDepth > s1.wallDepth && s1Up.hasSpikes);
  assert.ok(s2Up.wallHeight > s2.wallHeight && s2Up.wallDepth > s2.wallDepth && s2Up.hasSpikes);
  // Rebalanced Era stone requirements stay comfortably below wood across eras
  assert.ok(
    getEraDefinition(2).requirements.resources.stone <
      getEraDefinition(2).requirements.resources.wood
  );
  assert.ok(
    getEraDefinition(3).requirements.resources.stone <
      getEraDefinition(3).requirements.resources.wood
  );
});

test('wallCollision seals corners across 3 passes, supports walkable ramparts & stairs, and applies stone armor vs ram damage', () => {
  // Two angled walls meeting at a corner
  const cornerWalls: SolidWallCollider[] = [
    {
      id: 'cw1',
      ownerId: 'enemy',
      centerX: 0,
      centerZ: 5,
      halfWidth: 3.5,
      halfDepth: 0.7,
      yaw: 0,
      isGate: false,
      isOpen: false,
      destroyed: false,
      hp: 260,
      maxHp: 260,
      wallHeight: 2.8,
      walkableTop: true,
      eraIndex: 2,
    },
    {
      id: 'cw2',
      ownerId: 'enemy',
      centerX: 3.3,
      centerZ: 3.3,
      halfWidth: 3.5,
      halfDepth: 0.7,
      yaw: Math.PI / 4,
      isGate: false,
      isOpen: false,
      destroyed: false,
      hp: 260,
      maxHp: 260,
      wallHeight: 2.8,
      walkableTop: true,
      eraIndex: 2,
    },
    {
      id: 'ramp1',
      ownerId: 'player',
      centerX: 0,
      centerZ: 3.2,
      halfWidth: 0.9,
      halfDepth: 1.5,
      yaw: 0,
      isGate: false,
      isOpen: false,
      destroyed: false,
      hp: 999,
      maxHp: 999,
      wallHeight: 2.8,
      walkableTop: true,
      isRamp: true,
      eraIndex: 2,
    },
    {
      id: 'gate2',
      ownerId: 'enemy',
      centerX: -10,
      centerZ: 0,
      halfWidth: 2.4,
      halfDepth: 0.7,
      yaw: 0,
      isGate: true,
      isOpen: false,
      destroyed: false,
      hp: 210,
      maxHp: 210,
      wallHeight: 2.8,
      eraIndex: 2,
    },
  ];

  // Attempting to push into the corner junction at ground altitude must resolve outside
  const push = resolveWallsCollision(2.6, 4.4, 0.7, cornerWalls, () => false, 0);
  assert.equal(push.collided, true);

  // Standing atop Era 2 walkable rampart (altitude ~2.8m) is NOT pushed off
  const onTop = resolveWallsCollision(0, 5.0, 0.7, cornerWalls, () => false, 2.75);
  assert.equal(onTop.collided, false);

  // Ramp climbing smoothly returns intermediate height and rampart top returns full height
  const midRamp = getWalkableSurfaceHeightAt(0, 3.2, 0, 1.3, cornerWalls);
  assert.ok(midRamp.onRampart && midRamp.surfaceY > 0.8 && midRamp.surfaceY < 2.2);
  const topWall = getWalkableSurfaceHeightAt(0, 5.0, 0, 2.7, cornerWalls);
  assert.ok(topWall.onRampart && Math.abs(topWall.surfaceY - 2.8) < 0.05);

  // Era 2+ stone wall resists bare-hand melee, gate takes more, Battering Ram melts gate!
  const handOnStoneWall = computeWallSiegeDamage(20, cornerWalls[0], false);
  const handOnGate = computeWallSiegeDamage(20, cornerWalls[3], false);
  const ramOnGate = computeWallSiegeDamage(20, cornerWalls[3], true);
  assert.ok(handOnStoneWall <= 12);
  assert.ok(handOnGate > handOnStoneWall * 2);
  assert.ok(ramOnGate >= handOnGate * 3);
});

test('higher hunger demand, food healing, and expanded 11 arm/hand catalog varieties work cleanly', () => {
  const save = createPresetSave('amphibian');
  const metrics = computeCreatureStats(save.parts, save.diet);
  const after10s = tickNeeds(save.needs, 10, metrics.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
  });
  assert.ok(save.needs.hunger - after10s.hunger >= 5.5);

  const injuredNeeds = { ...save.needs, hp: 70, hunger: 55 };
  const eaten = applyFoodEffect(injuredNeeds, 'meat', 'omnivore', 160);
  // Eating food must NOT instantly burst HP; instead it queues gradual foodHealBuffer + short eatCooldown!
  assert.equal(eaten.needs.hp, 70);
  assert.ok((eaten.needs.foodHealBuffer ?? 0) >= 14 && (eaten.needs.foodHealBuffer ?? 0) <= 28);
  assert.ok((eaten.needs.eatCooldown ?? 0) >= 1.0);

  // Spam-eating caps foodHealBuffer at 28 so rapid clicks cannot burst full HP
  const spammed = applyFoodEffect(applyFoodEffect(eaten.needs, 'meat', 'omnivore', 160).needs, 'meat', 'omnivore', 160);
  assert.ok((spammed.needs.foodHealBuffer ?? 0) <= 28);

  // Over 4 seconds of tickNeeds, foodHealBuffer drains smoothly and heals HP gradually!
  const afterHealTick = tickNeeds(eaten.needs, 4, metrics.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
  });
  assert.ok(afterHealTick.hp > 80 && afterHealTick.hp < 95, `Expected smooth HoT heal, got ${afterHealTick.hp}`);
  assert.ok((afterHealTick.foodHealBuffer ?? 0) < (eaten.needs.foodHealBuffer ?? 0));

  const armParts = PARTS_CATALOG.filter((p) => p.slot === 'arms');
  assert.ok(armParts.length >= 11);
  for (const id of ['arms_webbed_palms', 'arms_pincer_claws', 'arms_mantis_blades', 'arms_bear_paws']) {
    assert.ok(armParts.some((p) => p.id === id), `Missing new arm part ${id}`);
  }
});

test('bodyPose arm placement controls normalize & round-trip in JSON saves', () => {
  const save = createPresetSave('amphibian');
  save.bodyPose = normalizeBodyPose({
    spinePitch: 24,
    spineCurve: 0.4,
    headHeight: 0.25,
    headForward: 0.15,
    headPitch: -12,
    armHeight: 0.22,
    armSpread: -0.18,
    armForward: 0.16,
  });
  const parsed = parseSporeAnalogDna(exportSaveAsJson(save));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.bodyPose.armHeight, 0.22);
    assert.equal(parsed.data.bodyPose.armSpread, -0.18);
    assert.equal(parsed.data.bodyPose.armForward, 0.16);
  }
});

test('separateActors2D keeps allies, enemies, and player from stacking on one spot', () => {
  const actors = [
    { x: 0, z: 0, radius: 0.72, immovable: true },
    { x: 0.1, z: 0.0, radius: 0.8 },
    { x: 0.1, z: 0.0, radius: 0.8 },
    { x: 0.12, z: 0.05, radius: 0.8 },
  ];
  const sepCount = separateActors2D(actors, 4);
  assert.ok(sepCount > 0);
  // Player anchor stayed put
  assert.equal(actors[0].x, 0);
  assert.equal(actors[0].z, 0);
  // All NPCs separated cleanly without overlapping the player or each other
  for (let i = 0; i < actors.length; i++) {
    for (let j = i + 1; j < actors.length; j++) {
      const d = Math.hypot(actors[j].x - actors[i].x, actors[j].z - actors[i].z);
      assert.ok(d >= actors[i].radius + actors[j].radius - 0.15, `Actors ${i} and ${j} still overlapped (${d})`);
    }
  }
});

test('hostile factions reliably launch periodic raids on the player and recover from expired raid flags', () => {
  const factions = createDefaultFactions();
  // Simulate a tribe whose previous raid timed out (isRaiding stuck true with raidCooldown=0)
  const stuck = factions.map((f) =>
    f.id === 'aggressive_raider' ? { ...f, isRaiding: true, raidCooldown: 0 } : f
  );
  const res = tickFactionsAI(stuck, 1, 2, { raidTargetRoll: 0.8 });
  const raidEv = res.events.find((e) => e.type === 'raid_launched' && e.factionId === 'aggressive_raider');
  assert.ok(raidEv, 'Hostile tribe must recover from expired raid state and launch a raid');
  assert.equal(raidEv?.targetId, 'player');
});

test('vehicles require crafting resources on first build, take hull damage until broken, and require repair resources', () => {
  // Insufficient wood blocks building raft_boat
  const failCraft = craftOrRepairVehicle({}, 'raft_boat', { wood: 5, stone: 0, ore: 0 });
  assert.equal(failCraft.ok, false);
  assert.equal(failCraft.action, 'insufficient');

  // Enough wood crafts raft_boat and deducts resources
  const built = craftOrRepairVehicle({}, 'raft_boat', { wood: 20, stone: 5, ore: 0 });
  assert.equal(built.ok, true);
  assert.equal(built.action, 'crafted');
  assert.equal(built.resources.wood, 6);
  assert.equal(built.fleet.raft_boat?.hp, VEHICLES_BY_ID.raft_boat.maxHp);

  // Subsequent mount is free while intact
  const remount = craftOrRepairVehicle(built.fleet, 'raft_boat', built.resources);
  assert.equal(remount.ok, true);
  assert.equal(remount.action, 'ready');
  assert.equal(remount.resources.wood, 6);

  // Heavy hits damage and break the boat at 0 HP
  let curFleet = built.fleet;
  let broken = false;
  for (let i = 0; i < 10; i++) {
    const hit = damageVehicleState(curFleet, 'raft_boat', 30);
    curFleet = hit.fleet;
    if (hit.destroyed) {
      broken = true;
      break;
    }
  }
  assert.equal(broken, true);
  assert.equal(curFleet.raft_boat?.hp, 0);

  // Broken boat cannot be mounted without repair wood, and repairs cleanly once wood is available
  const failRepair = craftOrRepairVehicle(curFleet, 'raft_boat', { wood: 2, stone: 0, ore: 0 });
  assert.equal(failRepair.ok, false);
  const repaired = repairDamagedVehicle(curFleet, 'raft_boat', { wood: 10, stone: 0, ore: 0 });
  assert.equal(repaired.ok, true);
  assert.equal(repaired.fleet.raft_boat?.hp, VEHICLES_BY_ID.raft_boat.maxHp);
  assert.equal(repaired.resources.wood, 4);
});

test('Era 3, 4, and 5 city progression requires substantially higher resources and 3 of 5 tasks for all steps', () => {
  const era3Check = canAdvanceEra(2, 21, 9, { wood: 30, stone: 15, ore: 14 }, 0, {
    subStage: 1,
    squadCount: 3,
    physique: 24,
  });
  assert.equal(era3Check.canAdvance, false);
  assert.equal(era3Check.requiredPathsCount, 3);
  assert.equal(era3Check.pathOptions.length, 5);
  assert.ok(era3Check.requiredResources.wood >= 70);
  assert.ok(era3Check.requiredResources.ore >= 30);

  const era3Stage2 = canAdvanceEra(3, 23, 10, { wood: 90, stone: 52, ore: 44 }, 0, {
    subStage: 0,
    squadCount: 4,
    leadership: 16,
  });
  assert.equal(era3Stage2.requiredPathsCount, 3);
  assert.equal(era3Stage2.pathOptions.length, 5);
  assert.equal(era3Stage2.canAdvance, true);

  const era5Check = canAdvanceEra(4, 32, 14, { wood: 150, stone: 86, ore: 98 }, 0, {
    subStage: 1,
    squadCount: 6,
    leadership: 22,
  });
  assert.equal(era5Check.requiredPathsCount, 3);
  assert.equal(era5Check.pathOptions.length, 5);
  assert.equal(era5Check.canAdvance, true);
});

test('Stage 1 UTF-8 Base64URL codec and omnivorous fish parser map Cyrillic names, traits, DNA bonus, and 3D parts safely', () => {
  const stage1Payload = {
    speciesName: 'Глубинный Щукарь',
    diet: 'carnivore',
    color: '#1b9aaa',
    secondaryColor: '#f4a261',
    dna: 120,
    speed: 9,
    constitution: 8,
    stamina: 7,
    health: 9,
    intelligence: 8,
    vision: 9,
    spikes: 8,
    room: 'KZ42',
    isHost: true,
  };
  const encoded = encodeBase64UrlUtf8(JSON.stringify(stage1Payload));
  assert.equal(encoded.includes('+'), false);
  assert.equal(encoded.includes('/'), false);
  assert.equal(encoded.includes('='), false);

  const decodedText = decodeBase64UrlUtf8(encoded);
  assert.ok(decodedText.includes('Глубинный Щукарь'));

  const res = parseSporeAnalogDna(encoded, {
    room: 'KZ42',
    name: 'Игрок Кирилл',
    fromUrl: 'https://spore-stage1.vercel.app',
    isHost: true,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.species, 'Глубинный Щукарь');
    assert.equal(res.data.diet, 'carnivore');
    assert.equal(res.data.palette.primary, '#1b9aaa');
    assert.equal(res.data.palette.secondary, '#f4a261');
    // DNA bonus converted from Stage 1 accumulated DNA
    assert.ok(res.data.dnaPoints > 65);
    assert.ok((res.transferSummary?.dnaBonus ?? 0) >= 50);
    assert.equal(res.data.posture, 'aquatic');
    assert.equal(res.data.eraIndex, 0);
    // Traits mapped to honest Era 0 fish-amphibian 3D parts & moderate stat bonuses
    assert.ok(res.data.parts.some((p) => p.slot === 'mouth' && p.partId === 'mouth_carnivore_fangs'));
    assert.ok(res.data.parts.some((p) => p.slot === 'tail' && p.partId === 'tail_fish_fan'));
    assert.ok(res.data.parts.some((p) => p.slot === 'eyes' && p.partId === 'eyes_primitive'));
    assert.ok(res.data.parts.some((p) => p.slot === 'ears' && p.partId === 'ears_none'));
    assert.ok(res.data.parts.some((p) => p.slot === 'arms' && p.partId === 'arms_broad_fins'));
    assert.ok(res.data.parts.some((p) => p.slot === 'hands' && p.partId === 'hands_webbed_flippers'));
    assert.ok(res.data.parts.some((p) => p.slot === 'legs' && p.partId === 'legs_webbed_hopper'));
    assert.ok(res.data.parts.some((p) => p.slot === 'special' && p.partId === 'special_gills_frill'));
    assert.ok(!res.data.parts.some((p) => p.slot === 'wings'));
    assert.ok(res.data.progression.bonusStats.agility > 0 && res.data.progression.bonusStats.agility <= 2);
    assert.ok(res.data.progression.bonusStats.physique > 0 && res.data.progression.bonusStats.physique <= 2);
    assert.ok(res.data.progression.bonusStats.intellect > 0 && res.data.progression.bonusStats.intellect <= 2);
    // Coop & Stage 1 session preserved
    assert.equal(res.data.stage1Session?.room, 'KZ42');
    assert.equal(res.data.stage1Session?.isHost, true);
    assert.equal(res.data.stage1Session?.playerName, 'Игрок Кирилл');
    assert.equal(res.data.stage1Session?.fromUrl, 'https://spore-stage1.vercel.app/');
  }

  // Minimal / missing-field Stage 1 payload never crashes and fills safe defaults
  const minimalEncoded = encodeBase64UrlUtf8(JSON.stringify({ name: 'Клетка-1' }));
  const minimalRes = parseSporeAnalogDna(minimalEncoded);
  assert.equal(minimalRes.ok, true);
  if (minimalRes.ok) {
    assert.equal(minimalRes.data.species, 'Клетка-1');
    assert.equal(minimalRes.data.diet, 'omnivore');
    assert.ok(minimalRes.data.parts.length >= 6);
  }
});

test('extractStage1HandoffFromUrl validates external URLs strictly and buildCleanUrlAfterHandoff strips #dna=', () => {
  const sampleDna = encodeBase64UrlUtf8(JSON.stringify({ name: 'Рыба' }));
  const handoff = extractStage1HandoffFromUrl(
    '?room=AB12&name=%D0%90%D0%BD%D0%BD%D0%B0&from=https%3A%2F%2Fcell-stage.vercel.app%2Fplay&isHost=1',
    `#dna=${sampleDna}`
  );
  assert.equal(handoff.dnaRaw, sampleDna);
  assert.equal(handoff.room, 'AB12');
  assert.equal(handoff.name, 'Анна');
  assert.equal(handoff.fromUrl, 'https://cell-stage.vercel.app/play');
  assert.equal(handoff.isHost, true);

  // Reject dangerous javascript: and data: schemes in ?from=
  assert.equal(sanitizeExternalHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  const unsafeHandoff = extractStage1HandoffFromUrl('?from=javascript:alert(1)', `#dna=${sampleDna}`);
  assert.equal(unsafeHandoff.fromUrl, null);

  // Clean URL strips #dna=, ?from=, room, host, isHost, and name from BOTH query and hash (preserving unrelated params)
  const cleaned = buildCleanUrlAfterHandoff(
    '/',
    '?room=AB12&host=1&isHost=true&name=%D0%90%D0%BD%D0%BD%D0%B0&from=https%3A%2F%2Fcell-stage.vercel.app',
    `#dna=${sampleDna}&room=51&host=1&isHost=1&name=Anna`
  );
  assert.equal(cleaned, '/');
  assert.equal(
    buildCleanUrlAfterHandoff('/', `?foo=1&room=51&host=1&dna=${sampleDna}`, `#name=Test&bar=2`),
    '/?foo=1#bar=2'
  );
  assert.equal(buildCleanUrlAfterHandoff('/', `?dna=${sampleDna}`, ''), '/');

  // Supports ?host=1 alias alongside ?isHost=1 for Stage 1 MQTT co-op handoff
  const mqttHandoff = extractStage1HandoffFromUrl('?room=51&host=1&name=%D0%9A%D0%B8%D1%80%D0%B8%D0%BB%D0%BB', '');
  assert.equal(mqttHandoff.room, '51');
  assert.equal(mqttHandoff.isHost, true);
  assert.equal(mqttHandoff.name, 'Кирилл');
});

test('parseSporeAnalogDna converts Stage 1 fish payload into honest Era 0 aquatic fish-amphibian with proportions, capped organs, and calibrated stats', () => {
  const stage1Fish = {
    species: 'Рифовая Щука',
    diet: 'carnivore',
    appearance: {
      primaryColor: '#0ea5e9',
      secondaryColor: '#f59e0b',
      patternColor: '#fde047',
      pattern: 'stripes',
    },
    traits: {
      speed: 280,
      health: 190,
      attack: 36,
      vision: 72,
      size: 6,
    },
    parts: {
      lengthScale: 1.28,
      widthScale: 0.86,
      snoutStyle: 'long',
      snoutScale: 1.16,
      tailFinStyle: 'wide_fan',
      counts: { fins: 3, tails: 2, arms: 2, legs: 1 },
      organs: [
        { id: 'regen_gland', type: 'regen_gland' },
        { id: 'chloroplast', type: 'chloroplast' },
        { id: 'bio_heart', type: 'bio_heart' },
        'air_sac',
      ],
    },
  };
  const encoded = encodeBase64UrlUtf8(JSON.stringify(stage1Fish));
  const res = parseSporeAnalogDna(encoded);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.posture, 'aquatic');
    assert.equal(res.data.eraIndex, 0);
    assert.equal(res.data.species, 'Рифовая Щука');
    assert.equal(res.data.diet, 'carnivore');
    assert.deepEqual(res.data.appearance, {
      primaryColor: '#0ea5e9',
      secondaryColor: '#f59e0b',
      patternColor: '#fde047',
      pattern: 'stripes',
    });

    const bySlot = new Map(res.data.parts.map((p) => [p.slot, p]));
    assert.equal(bySlot.get('body')?.partId, 'body_slim_2');
    assert.equal(bySlot.get('body')?.length, 1.28);
    assert.equal(bySlot.get('body')?.width, 0.86);
    assert.equal(bySlot.get('tail')?.partId, 'tail_fish_fan');
    assert.ok((bySlot.get('tail')?.scale ?? 0) >= 1.05 && (bySlot.get('tail')?.scale ?? 0) <= 1.3);
    assert.equal(bySlot.get('eyes')?.partId, 'eyes_stalk');
    assert.equal(bySlot.get('ears')?.partId, 'ears_none');
    assert.equal(bySlot.get('mouth')?.partId, 'mouth_carnivore_fangs');
    assert.equal(bySlot.get('mouth')?.scale, 1.16);
    assert.equal(bySlot.get('arms')?.partId, 'arms_clawed_fins');
    assert.equal(bySlot.get('hands')?.partId, 'hands_webbed_flippers');
    assert.equal(bySlot.get('legs')?.partId, 'legs_webbed_hopper');
    assert.ok((bySlot.get('legs')?.scale ?? 0) >= 0.82 && (bySlot.get('legs')?.scale ?? 0) <= 0.94);
    assert.equal(bySlot.get('special')?.partId, 'special_gills_frill');
    assert.equal(bySlot.has('wings'), false);

    // Forbidden high-era / non-fish parts must NEVER appear on Stage 1 fish import
    const forbiddenIds = new Set([
      'body_stout_4',
      'tail_spiked_club',
      'eyes_predator_hawk',
      'arms_razor_claws',
      'hands_razor_claws',
      'legs_sprinter',
      'special_shell_armor',
      'special_brain_crest',
    ]);
    for (const p of res.data.parts) {
      assert.equal(forbiddenIds.has(p.partId), false, `Forbidden Stage 1 part ${p.partId} appeared`);
    }

    // Max 2 equipped internal organs in Era 0, all 4 found Stage 1 organs unlocked
    assert.equal(res.data.internalOrgans.length, 2);
    assert.ok(res.data.unlockedOrgans?.includes('organ_regen_gland'));
    assert.ok(res.data.unlockedOrgans?.includes('organ_chloroplast'));
    assert.ok(res.data.unlockedOrgans?.includes('organ_bio_heart'));
    assert.ok(res.data.unlockedOrgans?.includes('organ_air_sac'));

    // Moderate calibrated Stage 1 stat bonuses (+1..+2 each)
    assert.ok(res.data.progression.bonusStats.agility >= 1 && res.data.progression.bonusStats.agility <= 2);
    assert.ok(res.data.progression.bonusStats.health >= 1 && res.data.progression.bonusStats.health <= 2);
    assert.ok(res.data.progression.bonusStats.physique >= 1 && res.data.progression.bonusStats.physique <= 2);
    assert.ok(res.data.progression.bonusStats.intellect >= 1 && res.data.progression.bonusStats.intellect <= 2);
  }

  // Test compact herbivore / low-vision / no-arms fish branch
  const compactHerbFish = {
    species: 'Карась-Травоед',
    diet: 'herbivore',
    traits: { vision: 20, speed: 120, health: 80, attack: 10, size: 2 },
    parts: {
      lengthScale: 0.95,
      widthScale: 1.25,
      snoutScale: 0.92,
      counts: { fins: 1, arms: 0, tails: 1 },
    },
  };
  const herbRes = parseSporeAnalogDna(encodeBase64UrlUtf8(JSON.stringify(compactHerbFish)));
  assert.equal(herbRes.ok, true);
  if (herbRes.ok) {
    const bySlot = new Map(herbRes.data.parts.map((p) => [p.slot, p]));
    assert.equal(bySlot.get('body')?.partId, 'body_amphibian_3');
    assert.equal(bySlot.get('eyes')?.partId, 'eyes_primitive');
    assert.equal(bySlot.get('mouth')?.partId, 'mouth_herbivore_beak');
    assert.equal(bySlot.get('arms')?.partId, 'arms_broad_fins');
    assert.equal(bySlot.get('hands')?.partId, 'hands_webbed_flippers');
  }

  // Test omnivore fish mouth -> mouth_amphibian_fish
  const omniFish = { species: 'Мальок-Всеяд', diet: 'omnivore' };
  const omniRes = parseSporeAnalogDna(encodeBase64UrlUtf8(JSON.stringify(omniFish)));
  assert.equal(omniRes.ok, true);
  if (omniRes.ok) {
    assert.ok(omniRes.data.parts.some((p) => p.slot === 'mouth' && p.partId === 'mouth_amphibian_fish'));
  }
});

test('mqttRoom validates 2-digit room codes (10-99), topics, broker URLs, host election/failover, and payload sanitization', () => {
  // 2-digit room codes 10..99
  assert.equal(normalizeMqttRoomCode('#51'), '51');
  assert.equal(isValidMqttRoomCode('51'), true);
  assert.equal(isValidMqttRoomCode('10'), true);
  assert.equal(isValidMqttRoomCode('99'), true);
  assert.equal(isValidMqttRoomCode('09'), false);
  assert.equal(isValidMqttRoomCode('5'), false);
  assert.equal(isValidMqttRoomCode('abc'), false);
  for (let i = 0; i < 20; i++) {
    const code = generateMqttRoomCode();
    assert.equal(isValidMqttRoomCode(code), true);
  }

  // Topic prefix isolation
  assert.equal(
    buildMqttTopic('51', 'world/snapshot'),
    `${MQTT_TOPIC_PREFIX}/room/51/world/snapshot`
  );
  assert.equal(MQTT_TOPIC_PREFIX, 'artur-spore-world-coop-v1');

  // Broker URL validation (wss/ws only)
  assert.equal(sanitizeMqttBrokerUrl('wss://broker.emqx.io:8084/mqtt'), 'wss://broker.emqx.io:8084/mqtt');
  assert.equal(sanitizeMqttBrokerUrl('http://evil.example/mqtt'), null);
  assert.equal(sanitizeMqttBrokerUrl('javascript:alert(1)'), null);
  assert.equal(getBrokerDisplayLabel('wss://broker.emqx.io:8084/mqtt'), 'EMQX');
  assert.equal(getBrokerDisplayLabel('wss://broker.hivemq.com:8884/mqtt'), 'HiveMQ');

  // Deterministic Host election & automatic failover when Host leaves
  const initialHost = electRoomHost([
    { playerId: 'p2', joinedAt: 2000, preferHost: false },
    { playerId: 'p1', joinedAt: 1000, preferHost: false },
    { playerId: 'p3', joinedAt: 3000, preferHost: true },
  ]);
  assert.equal(initialHost, 'p3'); // explicit host=1 wins

  // Host leaves -> earliest remaining joiner becomes new Host automatically
  const failoverHost = electRoomHost([
    { playerId: 'p2', joinedAt: 2000, preferHost: false },
    { playerId: 'p1', joinedAt: 1000, preferHost: false },
  ]);
  assert.equal(failoverHost, 'p1');

  // Untrusted public broker payload sanitization (clamps coordinates, strips invalid parts/XSS controls)
  const cleanMeta = sanitizeIncomingMeta({
    playerId: 'peer_42',
    name: '  Рыцарь\u0007 ',
    joinedAt: 12345,
    preferHost: true,
    diet: 'carnivore',
    palette: { primary: '#123456', secondary: 'invalid-color' },
    parts: [
      { slot: 'eyes', partId: 'eyes_predator_hawk', attachment: 'head', scale: 99 },
      { slot: 'eyes', partId: 'nonexistent_part', attachment: 'head', scale: 1 },
    ],
    eraIndex: 99,
    inEditor: true,
  });
  assert.ok(cleanMeta);
  assert.equal(cleanMeta.playerId, 'peer_42');
  assert.equal(cleanMeta.name, 'Рыцарь');
  assert.equal(cleanMeta.eraIndex, 6);
  assert.equal(cleanMeta.inEditor, true);
  assert.equal(cleanMeta.parts.length, 1);
  assert.ok(cleanMeta.parts[0].scale <= 1.8);

  const cleanState = sanitizeIncomingState({
    playerId: 'peer_42',
    x: 99999,
    y: -500,
    z: -99999,
    rotY: 1.5,
    hp: 999999,
    maxHp: 200,
    mode: 'fly',
    anim: 'melee',
    era: 3,
    inEditor: false,
  });
  assert.ok(cleanState);
  assert.ok(cleanState.x <= 500 && cleanState.x >= -500);
  assert.ok(cleanState.z <= 500 && cleanState.z >= -500);
  assert.equal(cleanState.hp, 200);
  assert.equal(cleanState.mode, 'fly');
  assert.equal(cleanState.anim, 'melee');
});

test('co-op settlement claiming replaces bot with Era 0 reset, preserves earlier player progress, sanitizes settings, and skips all human bases in faction AI', () => {
  let table = createDefaultMqttSettlements();
  const findSlot = (arr: typeof table, id: string) => arr.find((s) => s.id === id);

  // Player 1 claims 'player' and advances to Era 2
  const claim1 = applySettlementClaim(table, {
    settlementId: 'player',
    ownerId: 'p1',
    ownerName: 'Артур',
    primaryColor: '#e25628',
    secondaryColor: '#1ca3a0',
    eraIndex: 0,
    eraSubStage: 0,
    resetToEra0: true,
  });
  assert.equal(claim1.accepted, true);
  table = claim1.next.map((s) =>
    s.id === 'player' ? { ...s, eraIndex: 2, eraSubStage: 1 } : s
  );

  // Player 2 tries to claim Player 1's occupied settlement -> rejected
  const blocked = applySettlementClaim(table, {
    settlementId: 'player',
    ownerId: 'p2',
    ownerName: 'Второй',
    primaryColor: '#38bdf8',
    secondaryColor: '#0ea5e9',
    eraIndex: 0,
    eraSubStage: 0,
    resetToEra0: true,
  });
  assert.equal(blocked.accepted, false);
  assert.equal(findSlot(blocked.next, 'player')?.ownerId, 'p1');
  assert.equal(findSlot(blocked.next, 'player')?.eraIndex, 2);

  // Player 2 (late joiner from Fish stage) claims bot settlement 'neutral_trade' -> reset to Era 0 while Player 1 stays Era 2!
  table = table.map((s) =>
    s.id === 'neutral_trade' ? { ...s, eraIndex: 3, eraSubStage: 1 } : s
  );
  const claim2 = applySettlementClaim(table, {
    settlementId: 'neutral_trade',
    ownerId: 'p2',
    ownerName: 'Второй',
    primaryColor: '#38bdf8',
    secondaryColor: '#0ea5e9',
    eraIndex: 2,
    eraSubStage: 1,
    resetToEra0: true,
  });
  assert.equal(claim2.accepted, true);
  table = claim2.next;
  assert.equal(findSlot(table, 'neutral_trade')?.ownerId, 'p2');
  assert.equal(findSlot(table, 'neutral_trade')?.eraIndex, 0);
  assert.equal(findSlot(table, 'neutral_trade')?.eraSubStage, 0);
  assert.equal(findSlot(table, 'player')?.ownerId, 'p1');
  assert.equal(findSlot(table, 'player')?.eraIndex, 2);

  // Player 2 switches to 'forest_hunters' -> previous 'neutral_trade' slot is released cleanly
  const moved = applySettlementClaim(table, {
    settlementId: 'forest_hunters',
    ownerId: 'p2',
    ownerName: 'Второй',
    primaryColor: '#38bdf8',
    secondaryColor: '#0ea5e9',
    eraIndex: 0,
    eraSubStage: 0,
    resetToEra0: true,
  });
  assert.equal(moved.accepted, true);
  assert.equal(findSlot(moved.next, 'neutral_trade')?.ownerId, null);
  assert.equal(findSlot(moved.next, 'forest_hunters')?.ownerId, 'p2');

  // Releasing disconnected player frees their settlement slot
  const released = releasePlayerSettlement(moved.next, 'p2');
  assert.equal(findSlot(released, 'forest_hunters')?.ownerId, null);
  assert.equal(findSlot(released, 'player')?.ownerId, 'p1');

  // sanitizeIncomingMeta preserves chosen settlementId & settlementClaimed instead of hardcoding 'player'
  const cleanGuestMeta = sanitizeIncomingMeta({
    playerId: 'peer_02',
    name: 'Рыба-2',
    joinedAt: 5000,
    parts: [{ slot: 'eyes', partId: 'eyes_predator_hawk', attachment: 'head', scale: 1 }],
    settlementId: 'neutral_trade',
    settlementClaimed: true,
    eraIndex: 1,
    eraSubStage: 1,
  });
  assert.ok(cleanGuestMeta);
  assert.equal(cleanGuestMeta.settlementId, 'neutral_trade');
  assert.equal(cleanGuestMeta.settlementClaimed, true);
  assert.equal(cleanGuestMeta.eraSubStage, 1);

  // sanitizeCoopSettings enforces boolean defaults & merges overrides safely
  const customSettings = sanitizeCoopSettings({
    friendlyFire: true,
    sharedWorldResources: false,
    showTeammatesOnMap: 'invalid' as unknown as boolean,
  });
  assert.equal(customSettings.friendlyFire, true);
  assert.equal(customSettings.sharedWorldResources, false);
  assert.equal(customSettings.separateSettlements, DEFAULT_MQTT_COOP_SETTINGS.separateSettlements);
  assert.equal(customSettings.showTeammatesOnMap, true);

  // tickFactionsAI with multiple human-controlled settlements skips ALL human bases while ticking remaining bot tribes
  const factions = createDefaultFactions().map((f) => ({
    ...f,
    growthProgress: 0,
    raidCooldown: 0,
  }));
  const aiRes = tickFactionsAI(factions, 10, 2, {
    playerControlledFactionIds: ['player', 'neutral_trade', 'aggressive_raider'],
    raidTargetRoll: 0.9,
  });
  const nt = aiRes.updated.find((f) => f.id === 'neutral_trade');
  const ar = aiRes.updated.find((f) => f.id === 'aggressive_raider');
  const fh = aiRes.updated.find((f) => f.id === 'forest_hunters');
  assert.equal(nt?.growthProgress, 0);
  assert.equal(ar?.growthProgress, 0);
  assert.ok((fh?.growthProgress ?? 0) > 0);
  assert.equal(aiRes.events.some((e) => e.factionId === 'aggressive_raider'), false);
});

test('DNA appearance reception preserves exact Stage-1 colors/pattern, handles legacy fallback to solid, and transfers 4 Stage-1 internal organs', () => {
  // 1. Stage-1 payload with full appearance + 4 Stage-1 organs from screenshot
  const stage1Payload = {
    speciesName: 'Акваспора',
    diet: 'herbivore',
    dna: 1441,
    appearance: {
      primaryColor: '#1f7a8c',
      secondaryColor: '#bfdbf7',
      patternColor: '#38f9ff',
      pattern: 'biolum',
    },
    organs: ['Железа регенерации', 'chloroplast', 'bio_heart', 'Воздушный мешок'],
  };
  const b64 = encodeBase64UrlUtf8(JSON.stringify(stage1Payload));
  const parsed = parseSporeAnalogDna(b64);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.data.appearance.primaryColor, '#1f7a8c');
  assert.equal(parsed.data.appearance.secondaryColor, '#bfdbf7');
  assert.equal(parsed.data.appearance.patternColor, '#38f9ff');
  assert.equal(parsed.data.appearance.pattern, 'biolum');
  assert.equal(parsed.data.palette.primary, '#1f7a8c');
  assert.equal(parsed.data.palette.secondary, '#bfdbf7');
  assert.equal(parsed.data.palette.patternColor, '#38f9ff');
  assert.equal(parsed.data.palette.pattern, 'biolum');

  // Era 0 equips max 2 Stage-1 internal organs, while all 4 found Stage-1 organs are unlocked!
  assert.deepEqual(parsed.data.internalOrgans.sort(), [
    'organ_chloroplast',
    'organ_regen_gland',
  ]);
  for (const oid of [
    'organ_air_sac',
    'organ_bio_heart',
    'organ_chloroplast',
    'organ_regen_gland',
  ] as const) {
    assert.ok(parsed.data.unlockedOrgans.includes(oid));
  }
  assert.ok(parsed.transferSummary?.traits.some((t) => t.includes('Железа регенерации')));
  assert.ok(parsed.transferSummary?.traits.some((t) => t.includes('Хлоропласт')));

  // JSON & URL roundtrip preserve appearance and internalOrgans
  const roundtrip = parseSporeAnalogDna(exportSaveAsJson(parsed.data));
  assert.equal(roundtrip.ok, true);
  if (roundtrip.ok) {
    assert.deepEqual(roundtrip.data.appearance, parsed.data.appearance);
    assert.deepEqual(roundtrip.data.internalOrgans, parsed.data.internalOrgans);
  }

  // 2. Legacy save without `appearance` safely falls back to primary/secondary + pattern: 'solid'
  const legacyNoAppearance = JSON.stringify({
    speciesName: 'Древняя Амфибия',
    primaryColor: '#d9534f',
    secondaryColor: '#5bc0de',
  });
  const parsedLegacy = parseSporeAnalogDna(legacyNoAppearance);
  assert.equal(parsedLegacy.ok, true);
  if (parsedLegacy.ok) {
    assert.equal(parsedLegacy.data.appearance.primaryColor, '#d9534f');
    assert.equal(parsedLegacy.data.appearance.secondaryColor, '#5bc0de');
    assert.equal(parsedLegacy.data.appearance.pattern, 'solid');
    assert.equal(parsedLegacy.data.palette.pattern, 'solid');
  }

  // 3. Randomizer produces valid hex colors and one of the 5 canonical patterns
  const rnd = randomizeAppearance(() => 0.42);
  assert.ok(APPEARANCE_PATTERNS.includes(rnd.pattern));
  assert.match(rnd.primaryColor, /^#[0-9a-fA-F]{6}$/);
  assert.match(rnd.secondaryColor, /^#[0-9a-fA-F]{6}$/);
  assert.match(rnd.patternColor, /^#[0-9a-fA-F]{6}$/);
  const norm = normalizeAppearance({ pattern: 'unknown_pattern' });
  assert.equal(norm.pattern, 'solid');
});

test('new mouths, ears slot, 12 internal organs gameplay mechanics, and MQTT appearance sync work cleanly', () => {
  // Verify catalog additions: 4 new mouths, 6 ears, 12 internal organs (4 Stage-1 + 8 Land)
  for (const mid of ['mouth_viper_fangs', 'mouth_tusked_boar', 'mouth_proboscis', 'mouth_croc_jaws']) {
    assert.ok(PARTS_CATALOG.some((p) => p.id === mid && p.slot === 'mouth'), `Missing mouth ${mid}`);
  }
  const earsCatalog = PARTS_CATALOG.filter((p) => p.slot === 'ears');
  assert.ok(earsCatalog.length >= 6);
  assert.equal(INTERNAL_ORGANS_CATALOG.length, 12);
  assert.equal(INTERNAL_ORGANS_CATALOG.filter((o) => o.stage1Origin).length, 4);

  const save = createPresetSave('amphibian');
  const baseStats = computeCreatureStats(save.parts, save.diet, undefined, 'quadruped', []);

  // Bio-heart (+42 HP, -22% fatigue), Hollow bones (-22% mass, +22% lift), Venom sac (+20% damage), Iron stomach (-30% hunger, +35% food)
  const dragonParts = [
    ...save.parts,
    { slot: 'wings' as const, partId: 'wings_feathered_small', attachment: 'top' as const, scale: 1.0 },
    { slot: 'ears' as const, partId: 'ears_bat_radar', attachment: 'top' as const, scale: 1.0 },
  ];
  const baseWingStats = computeCreatureStats(dragonParts, save.diet, undefined, 'quadruped', []);
  const boostedStats = computeCreatureStats(dragonParts, save.diet, undefined, 'quadruped', [
    'organ_bio_heart',
    'organ_hollow_bones',
    'organ_venom_sac',
    'organ_iron_stomach',
  ]);
  assert.ok(boostedStats.derived.maxHp >= baseWingStats.derived.maxHp + 42);
  assert.ok(boostedStats.derived.fatigueDrainMult < 0.8);
  assert.ok(boostedStats.derived.mass < baseWingStats.derived.mass * 0.82);
  assert.ok(boostedStats.derived.wingLift > baseWingStats.derived.wingLift * 1.18);
  assert.ok(boostedStats.derived.organDamageMult >= 1.2);
  assert.ok(boostedStats.derived.hungerDrainMult <= 0.72);
  assert.ok(boostedStats.derived.foodBenefitMult >= 1.3);

  // Iron stomach increases food nutrition
  const eatenNormal = applyFoodEffect({ ...save.needs, hunger: 30 }, 'fruit', 'omnivore', 160, 0, 1);
  const eatenIron = applyFoodEffect(
    { ...save.needs, hunger: 30 },
    'fruit',
    'omnivore',
    160,
    0,
    boostedStats.derived.foodBenefitMult
  );
  assert.ok(eatenIron.nutrition > eatenNormal.nutrition);

  // Chloroplast photosynthesis heals & restores stamina during daytime
  const chloroStats = computeCreatureStats(save.parts, save.diet, undefined, 'quadruped', ['organ_chloroplast']);
  assert.equal(chloroStats.derived.dayPhotosynthesis, true);
  const injured = { ...save.needs, hp: 60, stamina: 40, hunger: 80, thirst: 80 };
  const afterDay = tickNeeds(injured, 4, chloroStats.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isDaytime: true,
  });
  const afterNight = tickNeeds(injured, 4, chloroStats.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isDaytime: false,
  });
  assert.ok(afterDay.hp > afterNight.hp);

  // Bat radar ears enhance night vision, rear danger sense, and target highlighting
  const baseVision = computeVisionProfile({
    parts: save.parts,
    intellect: baseStats.core.intellect,
    eraIndex: 0,
    timeOfDay: 0.05,
    isUnderwater: false,
    nearCampLight: false,
  });
  const batVision = computeVisionProfile({
    parts: dragonParts,
    intellect: baseStats.core.intellect,
    eraIndex: 0,
    timeOfDay: 0.05,
    isUnderwater: false,
    nearCampLight: false,
  });
  assert.equal(batVision.hasRearDangerSense, true);
  assert.equal(batVision.hasTargetHighlight, true);
  assert.ok(batVision.nightVisionPct > baseVision.nightVisionPct);

  // MQTT player meta transmits & sanitizes full appearance + ears part + internalOrgans
  save.appearance = {
    primaryColor: '#4c1d95',
    secondaryColor: '#ec4899',
    patternColor: '#38f9ff',
    pattern: 'stripes',
  };
  save.parts = dragonParts;
  save.internalOrgans = ['organ_chloroplast', 'organ_bio_heart'];
  const builtMeta = buildMqttPlayerMeta('peer_visual_1', 'Яркий', 1000, false, save, false, 'player', true);
  const sanitized = sanitizeIncomingMeta(JSON.parse(JSON.stringify(builtMeta)));
  assert.ok(sanitized);
  assert.deepEqual(sanitized.appearance, save.appearance);
  assert.equal(sanitized.palette.pattern, 'stripes');
  assert.equal(sanitized.palette.patternColor, '#38f9ff');
  assert.ok(sanitized.parts.some((p) => p.partId === 'ears_bat_radar'));
  assert.deepEqual(sanitized.internalOrgans, ['organ_chloroplast', 'organ_bio_heart']);
});

test('active guard (X) grants 1s full invulnerability (0 damage) with 6s cooldown and blocks melee, ranged, and boss hits', () => {
  assert.equal(GUARD_INVULN_DURATION_SEC, 1.0);
  assert.equal(GUARD_COOLDOWN_SEC, 6.0);

  // Guard state machine: ready -> activate -> 1s active -> 6s cooldown -> ready
  let shield = createGuardShieldState();
  assert.equal(isGuardShieldActive(shield), false);

  const act1 = activateGuardShield(shield);
  assert.equal(act1.activated, true);
  shield = act1.state;
  assert.equal(isGuardShieldActive(shield), true);
  assert.equal(shield.activeRemainingSec, 1.0);

  // Cannot re-trigger while active
  const actWhileActive = activateGuardShield(shield);
  assert.equal(actWhileActive.activated, false);

  // Unblocked melee hit vs invulnerable melee/ranged/boss hits -> 0 damage
  const unguardedMelee = computeGuardedIncomingDamage(40, {
    blockReduction: 0,
    isGuarding: false,
    attackKind: 'melee',
    currentStamina: 50,
  });
  const guardedMelee = computeGuardedIncomingDamage(40, {
    blockReduction: 0,
    isGuarding: isGuardShieldActive(shield),
    attackKind: 'melee',
    currentStamina: 0,
  });
  const guardedRanged = computeGuardedIncomingDamage(30, {
    blockReduction: 0.2,
    isGuarding: isGuardShieldActive(shield),
    attackKind: 'ranged',
    currentStamina: 0,
  });
  const guardedBoss = computeGuardedIncomingDamage(120, {
    blockReduction: 0,
    isGuarding: isGuardShieldActive(shield),
    attackKind: 'boss',
    currentStamina: 0,
  });
  assert.equal(unguardedMelee.blocked, false);
  assert.equal(unguardedMelee.finalDamage, 40);
  assert.equal(guardedMelee.blocked, true);
  assert.equal(guardedMelee.finalDamage, 0);
  assert.equal(guardedMelee.staminaCost, 0);
  assert.equal(guardedRanged.blocked, true);
  assert.equal(guardedRanged.finalDamage, 0);
  assert.equal(guardedBoss.blocked, true);
  assert.equal(guardedBoss.finalDamage, 0);

  // After 0.6s, still invulnerable (0.4s left)
  shield = tickGuardShield(shield, 0.6);
  assert.equal(isGuardShieldActive(shield), true);
  assert.ok(Math.abs(shield.activeRemainingSec - 0.4) < 1e-6);

  // After another 0.4s (total 1.0s), invulnerability expires and 6.0s cooldown begins
  shield = tickGuardShield(shield, 0.4);
  assert.equal(isGuardShieldActive(shield), false);
  assert.equal(shield.activeRemainingSec, 0);
  assert.ok(Math.abs(shield.cooldownRemainingSec - 6.0) < 1e-6);

  // Cannot re-activate during cooldown
  assert.equal(activateGuardShield(shield).activated, false);
  shield = tickGuardShield(shield, 5.5);
  assert.ok(shield.cooldownRemainingSec > 0.4);
  assert.equal(activateGuardShield(shield).activated, false);

  // After remaining 0.5s cooldown expires, shield is ready again
  shield = tickGuardShield(shield, 0.5);
  assert.equal(shield.cooldownRemainingSec, 0);
  assert.equal(activateGuardShield(shield).activated, true);

  // Gather focus cycle (3 + E) moves cleanly all -> wood -> stone -> ore -> food -> all
  assert.equal(nextGatherFocus('all'), 'wood');
  assert.equal(nextGatherFocus('wood'), 'stone');
  assert.equal(nextGatherFocus('stone'), 'ore');
  assert.equal(nextGatherFocus('ore'), 'food');
  assert.equal(nextGatherFocus('food'), 'all');
});

test('all 5 boss POIs guard valid epic relic body parts and late-tier parts have clear stat & DNA progression gaps', () => {
  assert.equal(BOSS_DEFINITIONS.length, 5);
  const seenParts = new Set<string>();
  for (const boss of BOSS_DEFINITIONS) {
    assert.ok(boss.poiName.length > 4, `Boss ${boss.id} must have a POI name`);
    const part = PARTS_BY_ID[boss.dropPartId];
    assert.ok(part, `Boss ${boss.id} dropPartId ${boss.dropPartId} must exist in PARTS_BY_ID`);
    assert.equal(part.guardedByBossId, boss.id);
    assert.equal(part.guardedByBossName, boss.name);
    assert.ok(part.dnaCost >= 250, `Boss-guarded relic ${part.id} should be expensive (${part.dnaCost} DNA)`);
    seenParts.add(boss.dropPartId);
  }
  assert.equal(seenParts.size, 5, 'Each boss POI guards a unique rare body part');
  assert.equal(getBossForDropPart('wings_dragon')?.id, 'volcanic_colossus');
  assert.equal(getBossForDropPart('wings_eagle')?.id, 'forest_golem');

  // Clear stat differentiation between starter and late/elite parts
  const starterWings = PARTS_BY_ID['wings_membrane'];
  const dragonWings = PARTS_BY_ID['wings_dragon'];
  assert.ok((dragonWings.wingLift ?? 0) >= (starterWings.wingLift ?? 0) * 3.5);
  assert.ok(dragonWings.dnaCost >= 350);

  const starterMouth = PARTS_BY_ID['mouth_carnivore_fangs'];
  const crocMouth = PARTS_BY_ID['mouth_croc_jaws'];
  assert.ok((crocMouth.modifiers.meleeBase ?? 0) >= (starterMouth.modifiers.meleeBase ?? 0) * 1.8);
  assert.ok(crocMouth.dnaCost >= 250);

  const starterEyes = PARTS_BY_ID['eyes_primitive'];
  const eagleEyes = PARTS_BY_ID['eyes_eagle_multi'];
  assert.ok((eagleEyes.modifiers.visionRange ?? 0) >= (starterEyes.modifiers.visionRange ?? 0) * 8);
  assert.ok(eagleEyes.dnaCost >= 290);
});

test('era-gated squad progression starts solo, unlocks City Guard at Era 0★, Commander at Era 1, and caps at 6', () => {
  const starter = createPresetSave('amphibian');
  assert.equal(starter.squad.members.filter((m) => m.recruited).length, 0);

  const e00 = computeEraSquadProgression(0, 0, 10);
  assert.equal(e00.maxSquadSize, 0);
  assert.equal(e00.hasCityGuard, false);

  const e01 = computeEraSquadProgression(0, 1, 10);
  assert.equal(e01.maxSquadSize, 0);
  assert.equal(e01.hasCityGuard, true);

  const e1 = computeEraSquadProgression(1, 0, 10);
  assert.equal(e1.maxSquadSize, 1);
  assert.equal(e1.hasCityGuard, true);

  assert.equal(computeEraSquadProgression(2, 0, 10).maxSquadSize, 2);
  assert.equal(computeEraSquadProgression(2, 1, 10).maxSquadSize, 3);
  assert.equal(computeEraSquadProgression(3, 0, 10).maxSquadSize, 4);
  assert.equal(computeEraSquadProgression(3, 1, 10).maxSquadSize, 5);
  assert.equal(computeEraSquadProgression(4, 0, 25).maxSquadSize, MAX_SQUAD_HARD_CAP);
  assert.equal(computeEraSquadProgression(5, 1, 30).maxSquadSize, MAX_SQUAD_HARD_CAP);
  assert.equal(MAX_SQUAD_HARD_CAP, 6);
  assert.equal(COMMANDER_REVIVE_SECONDS, 60);
});

test('ally HP/XP rebalance makes Lv1 allies fragile, throttles over-leveling, scales upgrades/visual tiers, and syncs MQTT Commander', () => {
  const regInfHp = computeAllyMaxHp(1, 1, 'infantry', { isCommander: false, upgradeTier: 0 });
  const cmdInfHp = computeAllyMaxHp(1, 1, 'infantry', { isCommander: true, upgradeTier: 0 });
  const cmdTier3Hp = computeAllyMaxHp(1, 1, 'infantry', { isCommander: true, upgradeTier: 3 });
  assert.ok(regInfHp >= 55 && regInfHp <= 90, `Lv1 regular infantry HP should be modest, got ${regInfHp}`);
  assert.ok(cmdInfHp > regInfHp * 1.12, 'Commander must have higher HP than regular ally');
  assert.ok(cmdTier3Hp > cmdInfHp + 55, 'Upgrade Tier 3 must meaningfully increase HP');

  assert.ok(
    computeAllyDamageBonusMult(1, 2, true) > computeAllyDamageBonusMult(1, 0, false) * 1.4
  );

  assert.ok(computeAllyNextXp(1) >= 90);
  assert.ok(computeAllyNextXp(5) > computeAllyNextXp(1) * 3.5);
  assert.equal(computeEffectiveAllyXpGain(20, 1, 1), 20);
  assert.ok(computeEffectiveAllyXpGain(20, 2, 1) <= 6, 'Ally ahead of player should gain heavily reduced XP');
  assert.ok(computeEffectiveAllyXpGain(20, 4, 1) <= 3);

  assert.equal(getAllyVisualTier(1, 0), 0);
  assert.equal(getAllyVisualTier(1, 1), 1);
  assert.equal(getAllyVisualTier(1, 2), 2);
  assert.equal(getAllyVisualTier(1, 3), 3);
  assert.equal(getAllyVisualTier(7, 1), 3);
  assert.ok(getAllyUpgradeCost(0, true)!.dna > getAllyUpgradeCost(0, false)!.dna);
  assert.equal(getAllyUpgradeCost(3, true), null);

  const save = createPresetSave('amphibian');
  save.squad.members = [
    {
      id: 'cmd_1',
      name: 'Полководец',
      role: 'guardian',
      recruited: true,
      isCommander: true,
      customColor: '#a855f7',
      upgradeTier: 2,
      level: 3,
      xp: 0,
      nextXp: computeAllyNextXp(3),
      hp: 150,
      maxHp: 150,
    },
  ];
  const meta = buildMqttPlayerMeta('peer_cmd_1', 'Капитан', 1000, true, save, false, 'player', true);
  assert.ok(meta.commander);
  assert.equal(meta.commander.color, '#a855f7');
  assert.equal(meta.commander.upgradeTier, 2);
  const sanMeta = sanitizeIncomingMeta(JSON.parse(JSON.stringify(meta)));
  assert.ok(sanMeta?.commander);
  assert.equal(sanMeta.commander.color, '#a855f7');
  assert.equal(sanMeta.commander.upgradeTier, 2);
  const sanState = sanitizeIncomingState({
    playerId: 'peer_cmd_1',
    x: 42,
    y: 2,
    z: 10,
    rotY: 1.2,
    hp: 120,
    maxHp: 120,
    mode: 'walk',
    anim: 'move',
    era: 1,
    vehicleId: null,
    inEditor: false,
    commander: { x: 44, z: 12, yaw: 1.1, alive: true },
    ts: Date.now(),
  });
  assert.ok(sanState?.commander);
  assert.equal(sanState.commander.x, 44);
  assert.equal(sanState.commander.alive, true);
});

test('era transition research timer starts at 60s for Era 1 and adds +30s per subsequent era, and combat stance toggles cleanly', () => {
  assert.equal(getEraTransitionDurationSeconds(1, 'next_era'), 60);
  assert.equal(getEraTransitionDurationSeconds(2, 'next_era'), 90);
  assert.equal(getEraTransitionDurationSeconds(3, 'next_era'), 120);
  assert.equal(getEraTransitionDurationSeconds(4, 'next_era'), 150);
  assert.equal(getEraTransitionDurationSeconds(5, 'next_era'), 180);

  assert.equal(getEraTransitionDurationSeconds(0, 'substage'), 30);
  assert.equal(getEraTransitionDurationSeconds(1, 'substage'), 45);
  assert.equal(getEraTransitionDurationSeconds(2, 'substage'), 60);

  assert.equal(formatDurationMMSS(60), '01:00');
  assert.equal(formatDurationMMSS(90), '01:30');
  assert.equal(formatDurationMMSS(125), '02:05');
  assert.equal(formatDurationMMSS(0), '00:00');

  assert.equal(toggleSquadCombatStance('melee'), 'ranged');
  assert.equal(toggleSquadCombatStance('ranged'), 'melee');
});

test('main building HP is 5x stronger: starts at 4000 on Level 0 and increases by +750 per upgrade level', () => {
  assert.equal(computeMainBuildingMaxHp(0, 0), 4000);
  assert.equal(computeMainBuildingMaxHp(0, 1), 4750);
  assert.equal(computeMainBuildingMaxHp(1, 0), 5500);
  assert.equal(computeMainBuildingMaxHp(1, 1), 6250);
  assert.equal(computeMainBuildingMaxHp(2, 0), 7000);
  assert.equal(computeMainBuildingMaxHp(2, 1), 7750);
  assert.equal(computeMainBuildingMaxHp(3, 0), 8500);
  assert.equal(computeMainBuildingMaxHp(3, 1), 9250);
  assert.equal(computeMainBuildingMaxHp(4, 0), 10000);
  assert.equal(computeMainBuildingMaxHp(4, 1), 10750);
  assert.equal(computeMainBuildingMaxHp(5, 0), 11500);
  assert.equal(computeMainBuildingMaxHp(5, 1), 12250);
});

test('expensive flight drains stamina 3x faster, blocks mid-air regen, and immediately forces a fall at <= 10 stamina', () => {
  const save = createPresetSave('amphibian');
  save.parts.push({ slot: 'wings', partId: 'wings_dragon', attachment: 'top', scale: 1.0 });
  const metrics = computeCreatureStats(save.parts, save.diet, undefined, save.posture);
  assert.ok(metrics.derived.flightStaminaPerSec >= 52, `Expected 3x flight drain >= 52/s, got ${metrics.derived.flightStaminaPerSec}`);
  assert.ok(metrics.derived.glideStaminaPerSec >= 28, `Expected glide drain >= 28/s, got ${metrics.derived.glideStaminaPerSec}`);
  assert.equal(FLIGHT_FALL_STAMINA_THRESHOLD, 10);

  // Active flight depletes stamina fast in tickNeeds
  const flyingAfter1s = tickNeeds(
    { hp: 100, stamina: 100, hunger: 80, thirst: 80, waterReserve: 80, fatigue: 0 },
    1.0,
    metrics.derived,
    { isSprinting: false, isSwimming: false, isUnderwater: false, isFlying: true, isAirborne: true }
  );
  assert.ok(flyingAfter1s.stamina <= 48, `Expected 3x stamina drop after 1s flight, got ${flyingAfter1s.stamina}`);

  // Zero passive stamina regen while airborne (closes Space-tapping infinite flight!)
  const midAirNoRegen = tickNeeds(
    { hp: 100, stamina: 35, hunger: 80, thirst: 80, waterReserve: 80, fatigue: 0 },
    2.0,
    metrics.derived,
    { isSprinting: false, isSwimming: false, isUnderwater: false, isFlying: false, isAirborne: true }
  );
  assert.equal(midAirNoRegen.stamina, 35);

  // Above threshold (15) still allows flight; at or below 10 immediately forces a fall!
  const above10 = stepFlightExhaustion({
    stamina: 15,
    isGrounded: false,
    isSwimming: false,
    wasExhausted: false,
    hasWings: true,
    wantRise: true,
    capability: 'flight',
  });
  assert.equal(above10.exhausted, false);
  assert.equal(above10.canFly, true);

  const at10 = stepFlightExhaustion({
    stamina: 10,
    isGrounded: false,
    isSwimming: false,
    wasExhausted: false,
    hasWings: true,
    wantRise: true,
    capability: 'flight',
  });
  assert.equal(at10.exhausted, true);
  assert.equal(at10.canFly, false);
  assert.equal(at10.canGlide, false);
  assert.equal(at10.triggeredFall, true);

  // Touching ground resets exhaustion cleanly
  const landed = stepFlightExhaustion({
    stamina: 15,
    isGrounded: true,
    isSwimming: false,
    wasExhausted: true,
    hasWings: true,
    wantRise: false,
    capability: 'flight',
  });
  assert.equal(landed.exhausted, false);
});

test('smart West Gate router smoothly guides NPCs out of and back into circular walled cities from any direction', () => {
  const spec = getSettlementRingSpec(3, 0);
  const wallR = spec.wallRadius;
  const ringLayout = computeCircularRingLayout(wallR, spec.segmentCount, spec.wallDepth);

  const walls: SolidWallCollider[] = [];
  for (const seg of ringLayout.segments) {
    const a = seg.angle;
    const isGate = seg.isGate;
    walls.push({
      id: isGate ? 'gate_w' : `w_${seg.index}`,
      ownerId: 'player',
      centerX: Math.cos(a) * wallR,
      centerZ: Math.sin(a) * wallR,
      halfWidth: seg.width * 0.54 + (isGate ? 0.12 : 0.22),
      halfDepth: (isGate ? Math.min(spec.wallDepth, 0.95) : spec.wallDepth) * 0.52 + 0.22,
      yaw: -a + Math.PI / 2,
      hp: 300,
      maxHp: 300,
      isGate,
      isOpen: false,
      destroyed: false,
      wallHeight: spec.wallHeight,
      walkableTop: !isGate,
    });
  }

  // 1) Simulate exiting from far East interior (+6.5, +1.5) to far East exterior (+28, +1.5)
  let x = 6.5;
  let z = 1.5;
  const dt = 0.08;
  const spd = 6.5;
  for (let step = 0; step < 260; step++) {
    const wp = computeSettlementGateWaypoint(x, z, 28, 1.5, 0, 0, wallR);
    const dx = wp.x - x;
    const dz = wp.z - z;
    const d = Math.hypot(dx, dz);
    if (d > 0.25) {
      x += (dx / d) * spd * dt;
      z += (dz / d) * spd * dt;
      const col = resolveWallsCollision(x, z, 0.72, walls, (o) => o === 'player');
      x = col.x;
      z = col.z;
    }
  }
  assert.ok(Math.hypot(x, z) > wallR + 2, `Expected NPC to exit city cleanly, ended at (${x.toFixed(2)}, ${z.toFixed(2)})`);

  // 2) Simulate entering from far East exterior (+22, +1.0) back inside courtyard (+2.0, 0)
  x = 22;
  z = 1.0;
  for (let step = 0; step < 360; step++) {
    const wp = computeSettlementGateWaypoint(x, z, 2.0, 0, 0, 0, wallR);
    const dx = wp.x - x;
    const dz = wp.z - z;
    const d = Math.hypot(dx, dz);
    if (d > 0.3) {
      x += (dx / d) * spd * dt;
      z += (dz / d) * spd * dt;
      const col = resolveWallsCollision(x, z, 0.72, walls, (o) => o === 'player');
      x = col.x;
      z = col.z;
    }
  }
  assert.ok(Math.hypot(x, z) < wallR - 2.0, `Expected NPC to orbit around walls & enter via West Gate, ended at (${x.toFixed(2)}, ${z.toFixed(2)})`);
});

test('360-degree rampart ring and all interior stairs across Eras 2-5 (SubStages 0 & 1) have ZERO fall-through gaps or stair pushback', () => {
  const eras = [2, 3, 4, 5] as const;
  const subStages = [0, 1] as const;
  const groundY = 4.0;

  for (const era of eras) {
    for (const sub of subStages) {
      const spec = getSettlementRingSpec(era, sub);
      const wallR = spec.wallRadius;
      const ringLayout = computeCircularRingLayout(wallR, spec.segmentCount, spec.wallDepth);
      const gateIdx = ringLayout.gateIdx;

      const walls: SolidWallCollider[] = [];
      for (const seg of ringLayout.segments) {
        const a = seg.angle;
        const wx = Math.cos(a) * wallR;
        const wz = Math.sin(a) * wallR;
        const yaw = -a + Math.PI / 2;
        const isGate = seg.isGate;
        walls.push({
          id: isGate ? 'gate_w' : `w_${seg.index}`,
          ownerId: 'player',
          centerX: wx,
          centerZ: wz,
          halfWidth: seg.width * 0.54 + (isGate ? 0.12 : 0.22),
          halfDepth: (isGate ? Math.min(spec.wallDepth, 0.95) : spec.wallDepth) * 0.52 + 0.22,
          yaw,
          hp: spec.wallHp,
          maxHp: spec.wallHp,
          isGate,
          isOpen: false,
          destroyed: false,
          wallHeight: spec.wallHeight,
          walkableTop: !isGate && spec.walkableTop,
        });
        if (isGate && spec.walkableTop) {
          walls.push({
            id: 'gate_bridge',
            ownerId: 'player',
            centerX: wx,
            centerZ: wz,
            halfWidth: ringLayout.gateWidth * 0.56 + 0.48,
            halfDepth: spec.wallDepth * 0.65 + 0.62,
            yaw,
            hp: 9999,
            maxHp: 9999,
            isGate: false,
            isOpen: false,
            destroyed: false,
            wallHeight: spec.wallHeight,
            walkableTop: true,
            isGateBridge: true,
          });
        }
      }

      const rampAngles = computeRampSegmentAngles(spec.segmentCount, gateIdx, spec.rampCount);
      assert.equal(rampAngles.length, spec.rampCount);
      for (let r = 0; r < rampAngles.length; r++) {
        const g = computeInteriorRampGeometry(wallR, spec.wallHeight, spec.wallDepth, rampAngles[r]);
        walls.push({
          id: `ramp_${r}`,
          ownerId: 'player',
          centerX: g.lx,
          centerZ: g.lz,
          halfWidth: g.rampWidth * 0.54,
          halfDepth: g.rampLen * 0.5 + 0.25,
          yaw: g.yaw,
          hp: 9999,
          maxHp: 9999,
          isGate: false,
          isOpen: false,
          destroyed: false,
          wallHeight: spec.wallHeight,
          walkableTop: false,
          isRamp: true,
        });
      }

      // A) Sweep 144 angles around full 360° rampart ring (including straight over wide West Gate!)
      let curY = groundY + spec.wallHeight;
      for (let k = 0; k < 144; k++) {
        const a = (k / 144) * Math.PI * 2;
        const px = Math.cos(a) * wallR;
        const pz = Math.sin(a) * wallR;
        const surf = getWalkableSurfaceHeightAt(px, pz, groundY, curY, walls, 1.22);
        assert.equal(
          surf.onRampart,
          true,
          `Gap found on Era ${era}.${sub} rampart ring at angle ${((a * 180) / Math.PI).toFixed(1)}°`
        );
        assert.ok(
          surf.surfaceY >= groundY + spec.wallHeight - 0.05,
          `Drop found on Era ${era}.${sub} rampart at angle ${((a * 180) / Math.PI).toFixed(1)}°: ${surf.surfaceY} vs ${groundY + spec.wallHeight}`
        );
        curY = surf.surfaceY;
      }

      // B) Walk smoothly up EVERY interior staircase onto the circular wall deck with ZERO pushback or drop!
      for (const ra of rampAngles) {
        const g = computeInteriorRampGeometry(wallR, spec.wallHeight, spec.wallDepth, ra);
        const startR = g.radialCenter - g.rampLen * 0.5;
        const endR = wallR;
        let climbY = groundY;
        const steps = 32;
        for (let s = 0; s <= steps; s++) {
          const rad = startR + (s / steps) * (endR - startR);
          const px = Math.cos(ra) * rad;
          const pz = Math.sin(ra) * rad;
          const pre = getWalkableSurfaceHeightAt(px, pz, groundY, climbY, walls, 1.22);
          const alt = Math.max(0, Math.max(climbY, pre.surfaceY) - groundY);
          const col = resolveWallsCollision(px, pz, 0.82, walls, (o) => o === 'player', alt);
          // Must NEVER be shoved backwards off the stairs by the wall OBB!
          assert.ok(
            Math.hypot(col.x - px, col.z - pz) < 0.05,
            `Stair pushback on Era ${era}.${sub} step ${s}/${steps} (alt=${alt.toFixed(2)}, h=${spec.wallHeight})`
          );
          const after = getWalkableSurfaceHeightAt(col.x, col.z, groundY, climbY, walls, 1.22);
          assert.ok(
            after.surfaceY >= climbY - 0.05,
            `Unexpected drop mid-stair on Era ${era}.${sub} step ${s}/${steps}`
          );
          climbY = after.surfaceY;
        }
        assert.ok(
          climbY >= groundY + spec.wallHeight - 0.05,
          `Failed to reach full wall height on Era ${era}.${sub}: ${climbY} vs ${groundY + spec.wallHeight}`
        );
      }
    }
  }
});

test('computeAudioDistanceGain smoothly attenuates distant world sounds and silences far-away combat', () => {
  assert.equal(computeAudioDistanceGain(0, 32, 5.5), 1);
  assert.equal(computeAudioDistanceGain(5.5, 32, 5.5), 1);
  const mid = computeAudioDistanceGain(16, 32, 5.5);
  assert.ok(mid > 0.15 && mid < 0.65, `Expected smooth mid-range falloff, got ${mid}`);
  const farNearMax = computeAudioDistanceGain(29, 32, 5.5);
  assert.ok(farNearMax > 0 && farNearMax < mid, `Expected quiet near maxDist, got ${farNearMax}`);
  assert.equal(computeAudioDistanceGain(32, 32, 5.5), 0);
  assert.equal(computeAudioDistanceGain(85, 32, 5.5), 0);
});

test('AllyCarrySatchel accumulates up to 5 items before returning home and formats clean Russian summaries', () => {
  assert.equal(ALLY_CARRY_RETURN_THRESHOLD, 5);
  let satchel = createEmptyAllyCarrySatchel();
  assert.equal(satchel.totalUnits, 0);
  assert.equal(isAllyCarrySatchelFull(satchel), false);

  satchel = addToAllyCarrySatchel(satchel, 'wood', 2);
  assert.equal(satchel.totalUnits, 2);
  assert.equal(isAllyCarrySatchelFull(satchel), false);

  satchel = addToAllyCarrySatchel(satchel, 'ore', 2);
  assert.equal(satchel.totalUnits, 4);
  assert.equal(isAllyCarrySatchelFull(satchel), false);

  satchel = addToAllyCarrySatchel(satchel, 'fruit', 1);
  assert.equal(satchel.totalUnits, 5);
  assert.equal(isAllyCarrySatchelFull(satchel), true);

  const summary = formatAllyCarrySummary(satchel);
  assert.ok(summary.includes('+2 дерева'));
  assert.ok(summary.includes('+2 руды'));
  assert.ok(summary.includes('+1 плодов'));
  assert.equal(/[🪵🪨⛏🍖]/.test(summary), false);
});

test('computeCircularRingLayout builds wide West Gates with expanded pass-through lanes across Eras 0-5', () => {
  for (const era of [0, 1, 2, 3, 4, 5] as const) {
    const spec = getSettlementRingSpec(era, 0);
    const layout = computeCircularRingLayout(spec.wallRadius, spec.segmentCount, spec.wallDepth);
    const stdSeg = layout.segments[0];
    assert.ok(
      layout.gateWidth >= stdSeg.width * 1.45,
      `Era ${era} gate (${layout.gateWidth.toFixed(2)}) should be >= 1.45x standard segment (${stdSeg.width.toFixed(2)})`
    );
    if (era >= 2) {
      assert.ok(layout.gateWidth >= 5.2, `Era ${era} gate width should be >= 5.2m, got ${layout.gateWidth.toFixed(2)}`);
    }
    if (era >= 3) {
      assert.ok(layout.gateWidth >= 6.0, `Era ${era} gate width should be >= 6.0m, got ${layout.gateWidth.toFixed(2)}`);
    }
  }
  // Wide gate lane lets NPCs lined up within 3.2m of gate centerline head directly through the gate
  const wp = computeSettlementGateWaypoint(-14, 3.2, 0, 0, 0, 0, 12);
  assert.ok(wp.x < -5, `Expected direct gate entry waypoint, got (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)})`);
});

test('isSettlementPerimeterBreached blocks Main Hall damage while walls & gate are intact, and opens on any breach', () => {
  const mkWall = (id: string, isGate: boolean, isMainHall: boolean, destroyed: boolean): SolidWallCollider => ({
    id,
    ownerId: 'aggressive_raider',
    centerX: 0,
    centerZ: 0,
    halfWidth: 2,
    halfDepth: 0.6,
    yaw: 0,
    hp: destroyed ? 0 : 400,
    maxHp: 400,
    isGate,
    isMainHall,
    isStructure: isMainHall,
    isOpen: false,
    destroyed,
  });

  const intact = [
    mkWall('w1', false, false, false),
    mkWall('w2', false, false, false),
    mkWall('gate', true, false, false),
    mkWall('hall', false, true, false),
  ];
  assert.equal(isSettlementPerimeterBreached('aggressive_raider', intact), false);

  // Destroying the gate immediately breaches the perimeter
  const gateBroken = intact.map((w) => (w.id === 'gate' ? { ...w, destroyed: true, hp: 0 } : w));
  assert.equal(isSettlementPerimeterBreached('aggressive_raider', gateBroken), true);

  // Or destroying any single perimeter wall segment also breaches the perimeter
  const wallBroken = intact.map((w) => (w.id === 'w2' ? { ...w, destroyed: true, hp: 0 } : w));
  assert.equal(isSettlementPerimeterBreached('aggressive_raider', wallBroken), true);
});

test('conquest rules enforce 3-min loot shield, 2-loot permanent destruction, and 4x tribute (max 3x, 2-min cd, 8-min expiry)', () => {
  const fac = createDefaultFactions()[1]; // aggressive_raider

  // 1st Loot: grants loot + sets 3-min (180s) shield, not yet destroyed
  const loot1 = applyConquestDecision(fac, 'loot');
  assert.equal(loot1.updated.lootCount, 1);
  assert.equal(loot1.updated.conquestShieldTimer, LOOT_SHIELD_SECONDS);
  assert.equal(LOOT_SHIELD_SECONDS, 180);
  assert.notEqual(loot1.updated.relation, 'destroyed');

  // 2nd Loot: permanently destroys the settlement
  const loot2 = applyConquestDecision(loot1.updated, 'loot');
  assert.equal(loot2.updated.lootCount, 2);
  assert.equal(loot2.updated.relation, 'destroyed');
  assert.equal(loot2.updated.garrisonSize, 0);

  // 4x Tribute: max 3 collections, 2-min cooldown, 8-min total treaty
  const trib = applyConquestDecision(fac, 'tribute');
  assert.equal(trib.updated.relation, 'tributary');
  assert.equal(trib.updated.tributeCollectionsLeft, TRIBUTE_MAX_COLLECTIONS);
  assert.equal(TRIBUTE_MAX_COLLECTIONS, 3);
  assert.equal(trib.updated.treatyTimer, TREATY_DURATION_SECONDS);
  assert.equal(TREATY_DURATION_SECONDS, 480);

  const payout = computeTributePayout(fac.eraIndex);
  assert.ok(payout.dna >= 80, `Expected 4x tribute DNA >= 80, got ${payout.dna}`);

  // Immediate collection blocked by 2-min (120s) interval right after imposing tribute; after cooldown expires it succeeds!
  const colEarly = collectFactionTribute(trib.updated);
  assert.equal(colEarly.ok, false);

  const readyToCollect = { ...trib.updated, tributeCooldown: 0 };
  const col1 = collectFactionTribute(readyToCollect);
  assert.equal(col1.ok, true);
  assert.equal(col1.updated.tributeCollectionsLeft, 2);
  assert.equal(col1.updated.tributeCooldown, TRIBUTE_INTERVAL_SECONDS);
  assert.equal(TRIBUTE_INTERVAL_SECONDS, 120);

  // Immediate 2nd attempt blocked by cooldown
  const colBlocked = collectFactionTribute(col1.updated);
  assert.equal(colBlocked.ok, false);

  // After 8 minutes (480s), tributary treaty expires and kingdom becomes independent again
  const expired = tickFactionsAI([trib.updated], 485, 2);
  assert.equal(expired.updated[0].relation, 'hostile');
  assert.ok(expired.events.some((e) => e.type === 'treaty_expired' && e.expiredKind === 'tributary'));
});

test('vassal treaty lasts 8 min, grants +1 over-limit squad slot (e.g. 6->7), allows max 1 levy per kingdom, and recalls on expiry', () => {
  const allFactions = createDefaultFactions();
  const fac = allFactions[2]; // forest_hunters
  const vas = applyConquestDecision(fac, 'vassal');
  assert.equal(vas.updated.relation, 'vassal');
  assert.equal(vas.updated.treatyTimer, 480);

  const factionsWithOneVassal = allFactions.map((f) => (f.id === fac.id ? vas.updated : f));
  assert.equal(computeVassalBonusSquadSlots(factionsWithOneVassal), 1);
  assert.equal(computeEffectiveMaxSquadSize(6, factionsWithOneVassal), 7);

  // Diplomacy access grants vassal levy permission
  const access = evaluateDiplomacyAccess({
    intellect: 6,
    hasSpeechMouth: false,
    eraIndex: 2,
    relation: vas.updated.relation,
  });
  assert.equal(access.canSummonVassalLevy, true);

  // Allowed when player has squad slot & no levy borrowed yet
  const okCheck = canSummonVassalLevy(vas.updated, [], 6, factionsWithOneVassal);
  assert.equal(okCheck.ok, true);

  // Allowed EVEN when base squad limit (6/6) is full — vassal grants +1 bonus slot (7th warrior)!
  const fullBaseSquad = Array.from({ length: 6 }, () => ({ recruited: true }));
  const seventhAllowed = canSummonVassalLevy(vas.updated, fullBaseSquad, 6, factionsWithOneVassal);
  assert.equal(seventhAllowed.ok, true);

  // Blocked once the +1 vassal bonus slot is also filled (7/7)
  const fullWithVassalSlot = Array.from({ length: 7 }, () => ({ recruited: true }));
  assert.equal(canSummonVassalLevy(vas.updated, fullWithVassalSlot, 6, factionsWithOneVassal).ok, false);

  // With 2 vassals, base 6 -> 8 slots allowed!
  const vas2 = applyConquestDecision(allFactions[1], 'vassal');
  const factionsWithTwoVassals = factionsWithOneVassal.map((f) => (f.id === allFactions[1].id ? vas2.updated : f));
  assert.equal(computeVassalBonusSquadSlots(factionsWithTwoVassals), 2);
  assert.equal(computeEffectiveMaxSquadSize(6, factionsWithTwoVassals), 8);
  assert.equal(canSummonVassalLevy(vas2.updated, fullWithVassalSlot, 6, factionsWithTwoVassals).ok, true);

  // Non-vassal allied kingdom still respects base squad limit without over-limit bonus
  const alliedFac = { ...fac, relation: 'allied' as const };
  assert.equal(canSummonVassalLevy(alliedFac, fullBaseSquad, 6, allFactions).ok, false);

  // Blocked if already borrowed 1 warrior from this kingdom
  const alreadyHasLevy = [{ recruited: true, vassalFactionId: vas.updated.id }];
  assert.equal(canSummonVassalLevy(vas.updated, alreadyHasLevy, 6, factionsWithOneVassal).ok, false);

  // Vassal expires cleanly after 8 minutes emitting treaty_expired (vassal)
  const expired = tickFactionsAI([{ ...vas.updated, vassalLevyLoaned: true }], 485, 2);
  assert.equal(expired.updated[0].vassalLevyLoaned, false);
  assert.notEqual(expired.updated[0].relation, 'vassal');
  assert.ok(expired.events.some((e) => e.type === 'treaty_expired' && e.expiredKind === 'vassal'));
});

test('tryTriggerCityDefense triggers on first attack, respects 2-min cooldown for player override, then re-arms', () => {
  assert.equal(CITY_DEFENSE_TRIGGER_COOLDOWN_SEC, 120);
  const t1 = tryTriggerCityDefense(-999, 10, 120);
  assert.equal(t1.triggered, true);
  assert.equal(t1.nextLastTriggerElapsed, 10);

  // Within 120s cooldown: does NOT re-trigger so player squad commands stay in control
  const t2 = tryTriggerCityDefense(t1.nextLastTriggerElapsed, 75, 120);
  assert.equal(t2.triggered, false);
  assert.equal(t2.cooldownRemaining, 55);

  // After 120s cooldown: re-arms and triggers again
  const t3 = tryTriggerCityDefense(t1.nextLastTriggerElapsed, 131, 120);
  assert.equal(t3.triggered, true);
  assert.equal(t3.nextLastTriggerElapsed, 131);
});

test('every Era (0..5) and SubStage (0..1) upgrade always offers 5 achievable quests requiring any 3 of 5 within squad cap', () => {
  const eras = [0, 1, 2, 3, 4, 5] as const;
  const subs = [0, 1] as const;
  let checkedSteps = 0;

  for (const era of eras) {
    for (const sub of subs) {
      if (era === 5 && sub === 1) continue; // Final state
      checkedSteps += 1;
      const maxCapAtStage = computeEraSquadProgression(era, sub, 99).maxSquadSize;
      const res = canAdvanceEra(era, 1, 1, { wood: 999, stone: 999, ore: 999 }, 0, {
        subStage: sub,
        squadCount: 0,
        physique: 1,
        leadership: 1,
        agility: 1,
      });
      assert.equal(
        res.pathOptions.length,
        5,
        `Era ${era}.${sub} must have 5 quests, got ${res.pathOptions.length}`
      );
      assert.equal(
        res.requiredPathsCount,
        3,
        `Era ${era}.${sub} must require 3 of 5 quests, got ${res.requiredPathsCount}`
      );

      // Verify NO quest demands more squad members than possible at that stage!
      for (const po of res.pathOptions) {
        const missingStr = po.missing.join(' ');
        const squadMatch = missingStr.match(/отряд\s+(\d+)\+/i);
        if (squadMatch) {
          const reqSquad = Number(squadMatch[1]);
          assert.ok(
            reqSquad <= maxCapAtStage,
            `Era ${era}.${sub} quest "${po.label}" asks for ${reqSquad}+ squad, but maxSquadSize at this stage is ${maxCapAtStage}!`
          );
        }
      }
    }
  }
  assert.equal(checkedSteps, 11);
});

test('warriors & City Guard scale with soft diminishing curve up to Lv 20 and immortal Commander up to Lv 30', () => {
  assert.equal(MAX_ALLY_LEVEL, 20);
  assert.equal(MAX_COMMANDER_LEVEL, 30);
  assert.equal(getAllyMaxLevel(false), 20);
  assert.equal(getAllyMaxLevel(true), 30);

  // Starting Lv1 Era0 Tier0 HP stays identical to baseline (Commander uses softer 1.16x mult)
  const infLv1 = computeAllyMaxHp(1, 0, 'infantry', { isCommander: false, upgradeTier: 0 });
  const guardLv1 = computeCityGuardMaxHp(1, 0);
  const cmdLv1 = computeAllyMaxHp(1, 0, 'infantry', { isCommander: true, upgradeTier: 0 });
  assert.equal(infLv1, 70);
  assert.equal(guardLv1, 92);
  assert.equal(cmdLv1, Math.round(70 * 1.16));

  // Soft diminishing per-level HP gain: Lv 1-10 (+18/lvl) > Lv 11-20 (+13/lvl) > Lv 21-30 (+9/lvl)
  const infLv2 = computeAllyMaxHp(2, 0, 'infantry', { isCommander: false, upgradeTier: 0 });
  const infLv10 = computeAllyMaxHp(10, 0, 'infantry', { isCommander: false, upgradeTier: 0 });
  const infLv11 = computeAllyMaxHp(11, 0, 'infantry', { isCommander: false, upgradeTier: 0 });
  const infLv20 = computeAllyMaxHp(20, 0, 'infantry', { isCommander: false, upgradeTier: 0 });
  assert.ok(infLv2 - infLv1 > infLv11 - infLv10, 'Lv 11+ HP gain per level should be softer than Lv 1-10');
  assert.ok(infLv20 > infLv10 && infLv20 < 600, `Lv 20 infantry HP should be healthy without quadratic bloat, got ${infLv20}`);

  // Regular warriors cap at Lv 20 (passing 25 clamps to 20)
  assert.equal(
    computeAllyMaxHp(25, 0, 'infantry', { isCommander: false, upgradeTier: 0 }),
    infLv20
  );

  // City Guard scales smoothly up to Lv 20
  const guardLv20 = computeCityGuardMaxHp(20, 3);
  assert.ok(guardLv20 >= 440 && guardLv20 <= 600, `Lv 20 City Guard HP should be solid without bloat, got ${guardLv20}`);
  assert.equal(computeCityGuardMaxHp(25, 3), guardLv20);

  // Immortal Commander scales all the way to Lv 30 with diminishing gains!
  const cmdLv20 = computeAllyMaxHp(20, 5, 'infantry', { isCommander: true, upgradeTier: 3 });
  const cmdLv21 = computeAllyMaxHp(21, 5, 'infantry', { isCommander: true, upgradeTier: 3 });
  const cmdLv30 = computeAllyMaxHp(30, 5, 'infantry', { isCommander: true, upgradeTier: 3 });
  const cmdLv11 = computeAllyMaxHp(11, 5, 'infantry', { isCommander: true, upgradeTier: 3 });
  const cmdLv10 = computeAllyMaxHp(10, 5, 'infantry', { isCommander: true, upgradeTier: 3 });
  assert.ok(cmdLv30 > cmdLv20 && cmdLv21 - cmdLv20 < cmdLv11 - cmdLv10, 'Commander Lv 21-30 gain should be softer than Lv 11-20');
  assert.equal(getSquadRankTitle(30), 'Бессмертный Полководец');

  // Level upgrade costs stop at Lv 20 for regular/guard and Lv 30 for Commander
  assert.ok(getAllyLevelUpgradeCost(19, false) !== null);
  assert.equal(getAllyLevelUpgradeCost(20, false), null);
  assert.ok(getAllyLevelUpgradeCost(29, true) !== null);
  assert.equal(getAllyLevelUpgradeCost(30, true), null);
});

test('Commander-only Battering Ram costs 10 wood, crafts in 30s, toggles equip/drop on key 8, and deals 2x damage', () => {
  assert.equal(BATTERING_RAM_WOOD_COST, 10);
  assert.equal(BATTERING_RAM_CRAFT_SECONDS, 30);
  assert.equal(BATTERING_RAM_DAMAGE_MULT, 2.0);

  let ram = createInitialBatteringRamState();
  // Blocked without an alive Commander (regular warriors cannot carry it!)
  const noCmd = handleBatteringRamToggle(ram, false, 50);
  assert.equal(noCmd.ok, false);
  assert.equal(noCmd.action, 'blocked');

  // Blocked if wood < 10
  const lowWood = handleBatteringRamToggle(ram, true, 9);
  assert.equal(lowWood.ok, false);
  assert.equal(lowWood.woodSpent, 0);

  // First press starts 30s craft spending 10 wood
  const started = handleBatteringRamToggle(ram, true, 14);
  assert.equal(started.ok, true);
  assert.equal(started.action, 'started_craft');
  assert.equal(started.woodSpent, 10);
  assert.equal(started.nextRam.craftingRemaining, 30);
  assert.equal(started.nextRam.crafted, false);
  ram = started.nextRam;

  // Pressing again mid-craft stays blocked
  const midPress = handleBatteringRamToggle(ram, true, 20);
  assert.equal(midPress.ok, false);
  assert.equal(midPress.action, 'blocked');

  // 20s tick -> still crafting (10s left)
  const tick1 = tickBatteringRamCraft(ram, 20, true);
  assert.equal(tick1.justCompleted, false);
  assert.equal(tick1.nextRam.craftingRemaining, 10);
  ram = tick1.nextRam;

  // Remaining 10s -> crafted & automatically equipped in Commander's hands!
  const tick2 = tickBatteringRamCraft(ram, 10, true);
  assert.equal(tick2.justCompleted, true);
  assert.equal(tick2.nextRam.crafted, true);
  assert.equal(tick2.nextRam.equippedOnCommander, true);
  ram = tick2.nextRam;

  // Second press of [8] drops the ram from Commander's hands
  const dropped = handleBatteringRamToggle(ram, true, 0);
  assert.equal(dropped.ok, true);
  assert.equal(dropped.action, 'dropped');
  assert.equal(dropped.nextRam.equippedOnCommander, false);
  assert.equal(dropped.nextRam.crafted, true);
  ram = dropped.nextRam;

  // Next press of [8] equips it back in Commander's hands (no extra wood!)
  const reEquipped = handleBatteringRamToggle(ram, true, 0);
  assert.equal(reEquipped.ok, true);
  assert.equal(reEquipped.action, 'equipped');
  assert.equal(reEquipped.woodSpent, 0);
  assert.equal(reEquipped.nextRam.equippedOnCommander, true);

  // Commander attacks deal strictly 2x damage while holding the ram!
  assert.equal(computeCommanderAttackDamage(28, false), 28);
  assert.equal(computeCommanderAttackDamage(28, true), 56);
});

test('timed unit training enforces exact build times (Guard 60s, Infantry/Archer 45s, Gatherer 30s) and sequential queue completion', () => {
  assert.equal(UNIT_TRAINING_DURATION_SEC.guardian, 60);
  assert.equal(UNIT_TRAINING_DURATION_SEC.archer, 45);
  assert.equal(UNIT_TRAINING_DURATION_SEC.infantry, 45);
  assert.equal(UNIT_TRAINING_DURATION_SEC.gatherer, 30);
  assert.equal(CITY_GUARD_TRAINING_DURATION_SEC, 60);
  assert.equal(getUnitTrainingDurationSeconds('guardian'), 60);
  assert.equal(getUnitTrainingDurationSeconds('archer'), 45);
  assert.equal(getUnitTrainingDurationSeconds('infantry'), 45);
  assert.equal(getUnitTrainingDurationSeconds('gatherer'), 30);

  let queue: RecruitQueueItem[] = [
    { id: 'q1', role: 'gatherer', name: 'Собиратель #1', isCommander: false, totalSeconds: 30, remainingSeconds: 30 },
    { id: 'q2', role: 'infantry', name: 'Пехотинец #2', isCommander: false, totalSeconds: 45, remainingSeconds: 45 },
    { id: 'q3', role: 'guardian', name: 'Страж #3', isCommander: false, totalSeconds: 60, remainingSeconds: 60 },
  ];

  // After 20s: none finished yet!
  const step1 = tickRecruitQueue(queue, 20);
  assert.equal(step1.completed.length, 0);
  assert.equal(step1.remaining[0].remainingSeconds, 10);
  assert.equal(step1.remaining[1].remainingSeconds, 45);
  queue = step1.remaining;

  // After another 15s (35s total): Gatherer finishes (at 30s), Infantry ticks down by leftover 5s -> 40s left
  const step2 = tickRecruitQueue(queue, 15);
  assert.equal(step2.completed.length, 1);
  assert.equal(step2.completed[0].id, 'q1');
  assert.equal(step2.remaining.length, 2);
  assert.equal(step2.remaining[0].id, 'q2');
  assert.equal(step2.remaining[0].remainingSeconds, 40);
  queue = step2.remaining;

  // After 100s more: Infantry (40s) + Guardian (60s) both complete cleanly
  const step3 = tickRecruitQueue(queue, 100);
  assert.equal(step3.completed.length, 2);
  assert.equal(step3.remaining.length, 0);
});

test('enforceUnbreachedSettlementPerimeter strictly blocks intruders even when enemy gate is open until a wall or gate is destroyed', () => {
  const zones: SettlementPerimeterZone[] = [
    { ownerId: 'aggressive_raider', centerX: 100, centerZ: 0, wallRadius: 12, wallHeight: 3.0 },
  ];
  const walls: SolidWallCollider[] = [
    {
      id: 'aggressive_raider_gate_w',
      ownerId: 'aggressive_raider',
      centerX: 88,
      centerZ: 0,
      halfWidth: 2.5,
      halfDepth: 0.5,
      yaw: Math.PI / 2,
      hp: 250,
      maxHp: 250,
      isGate: true,
      isOpen: true, // Visually opened for enemy's own bots!
      destroyed: false,
      wallHeight: 3.0,
    },
    {
      id: 'aggressive_raider_wall_0',
      ownerId: 'aggressive_raider',
      centerX: 112,
      centerZ: 0,
      halfWidth: 3.0,
      halfDepth: 0.7,
      yaw: -Math.PI / 2,
      hp: 400,
      maxHp: 400,
      isGate: false,
      isOpen: false,
      destroyed: false,
      wallHeight: 3.0,
    },
  ];

  // Intruder trying to walk through the open enemy gate on the ground is STRICTLY pushed outside!
  const blocked = enforceUnbreachedSettlementPerimeter(
    91,
    0,
    0.82,
    0,
    zones,
    walls,
    (id) => id === 'player'
  );
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.blockedOwnerId, 'aggressive_raider');
  assert.ok(Math.hypot(blocked.x - 100, blocked.z - 0) >= 12.82, 'Intruder must stay outside intact wallRadius + radius');

  // Own settlement allows entry freely!
  const ownPass = enforceUnbreachedSettlementPerimeter(
    91,
    0,
    0.82,
    0,
    zones,
    walls,
    (id) => id === 'aggressive_raider'
  );
  assert.equal(ownPass.blocked, false);

  // High-altitude winged flight clearing wallHeight + 0.55 can fly over walls!
  const flyingOver = enforceUnbreachedSettlementPerimeter(
    95,
    0,
    0.82,
    4.0,
    zones,
    walls,
    (id) => id === 'player'
  );
  assert.equal(flyingOver.blocked, false);

  // Once the gate OR any wall is destroyed, ground entry immediately unlocks!
  walls[0].destroyed = true;
  const breachedPass = enforceUnbreachedSettlementPerimeter(
    91,
    0,
    0.82,
    0,
    zones,
    walls,
    (id) => id === 'player'
  );
  assert.equal(breachedPass.blocked, false);
});

test('computeWallAndGateMaxHp makes gates exactly 2x weaker than Main Building across all eras and sub-stages', () => {
  const eras = [0, 1, 2, 3, 4, 5] as const;
  for (const era of eras) {
    for (const subStage of [0, 1] as const) {
      const mainHp = computeMainBuildingMaxHp(era, subStage);
      const { wallHp, gateHp } = computeWallAndGateMaxHp(era, subStage);
      assert.equal(gateHp, Math.round(mainHp * 0.5), `Era ${era}.${subStage} gate must be 1/2 of Main Hall (${mainHp})`);
      assert.equal(wallHp, Math.round(mainHp * 0.6), `Era ${era}.${subStage} wall must be 60% of Main Hall (${mainHp})`);
      const ring = getSettlementRingSpec(era, subStage);
      assert.equal(ring.gateHp, gateHp);
      assert.equal(ring.wallHp, wallHp);
    }
  }
});

test('tickWallRepairState freezes during active siege/occupancy, waits 1 min after peace, heals 99% in 2 min, and rebuilds destroyed gates over 3 min', () => {
  assert.equal(WALL_REPAIR_IDLE_DELAY_SEC, 60);
  assert.equal(WALL_REPAIR_FULL_DURATION_SEC, 120);
  assert.equal(WALL_REBUILD_DURATION_SEC, 180);

  const gate: SolidWallCollider = {
    id: 'test_gate',
    ownerId: 'aggressive_raider',
    centerX: 10,
    centerZ: 0,
    halfWidth: 2.5,
    halfDepth: 0.5,
    yaw: 0,
    hp: 10, // 99% damaged (1% HP remaining)
    maxHp: 1000,
    isGate: true,
    isOpen: false,
    destroyed: false,
    wallHeight: 3.0,
    timeSinceDamaged: 0,
    destroyedElapsed: 0,
  };

  // While city is under attack or player is inside the city: ZERO healing even after 5 minutes!
  const besieged = tickWallRepairState(gate, 300, true, true);
  assert.equal(besieged.healed, false);
  assert.equal(gate.hp, 10);
  assert.equal(gate.timeSinceDamaged, 0);

  // After leaving & stopping attacks: first 59.5s (under 1 minute) -> STILL NO healing
  const early = tickWallRepairState(gate, 59.5, true, false);
  assert.equal(early.healed, false);
  assert.equal(gate.hp, 10);

  // Pass 60s (1 minute) mark (+1s): healing starts smoothly
  const startHeal = tickWallRepairState(gate, 1.0, true, false);
  assert.equal(startHeal.healed, true);
  assert.ok(gate.hp > 10 && gate.hp < 30);

  // Remaining 119.5s (total 120s of healing): recovers full 99% back to 1000 HP!
  const fullHeal = tickWallRepairState(gate, 119.5, true, false);
  assert.equal(fullHeal.healed, true);
  assert.equal(gate.hp, 1000);

  // Lighter damage (10% missing) heals proportionally faster (~12.2s after 60s delay)
  gate.hp = 900;
  gate.timeSinceDamaged = 60;
  tickWallRepairState(gate, 13, true, false);
  assert.equal(gate.hp, 1000);

  // Destroyed gate: ZERO rebuild progress while player is still inside or attacking the city!
  gate.destroyed = true;
  gate.hp = 0;
  gate.destroyedElapsed = 0;
  const blockedRebuild = tickWallRepairState(gate, 240, true, true);
  assert.equal(blockedRebuild.rebuilt, false);
  assert.equal(blockedRebuild.rebuildProgress, 0);
  assert.equal(gate.destroyed, true);

  // Once attackers leave: rebuilds gradually over 180s (3 minutes)
  const halfway = tickWallRepairState(gate, 90, true, false);
  assert.equal(halfway.rebuilt, false);
  assert.ok(Math.abs(halfway.rebuildProgress - 0.5) < 0.01);

  const at180 = tickWallRepairState(gate, 90, true, false);
  assert.equal(at180.rebuilt, true);
  assert.equal(at180.rebuildProgress, 1);
  assert.equal(gate.destroyed, false);
  assert.equal(gate.hp, 1000);

  // Enemy main hall with allowAutoRebuild=false stays destroyed after 3+ minutes
  const enemyHall: SolidWallCollider = {
    ...gate,
    id: 'enemy_hall',
    ownerId: 'aggressive_raider',
    isGate: false,
    isMainHall: true,
    destroyed: true,
    hp: 0,
    destroyedElapsed: 0,
  };
  const noRebuild = tickWallRepairState(enemyHall, 300, false, false);
  assert.equal(noRebuild.rebuilt, false);
  assert.equal(enemyHall.destroyed, true);
});

test('enforceUnbreachedSettlementPerimeter never ejects an actor already inside a city while still blocking ground entry from outside', () => {
  const zones: SettlementPerimeterZone[] = [
    { ownerId: 'aggressive_raider', centerX: 100, centerZ: 0, wallRadius: 12, wallHeight: 3.0 },
  ];
  const walls: SolidWallCollider[] = [
    {
      id: 'raider_gate',
      ownerId: 'aggressive_raider',
      centerX: 88,
      centerZ: 0,
      halfWidth: 2.5,
      halfDepth: 0.5,
      yaw: Math.PI / 2,
      hp: 2000,
      maxHp: 2000,
      isGate: true,
      isOpen: true,
      destroyed: false,
      wallHeight: 3.0,
    },
  ];

  // Approaching from outside (prevX=86 -> x=89.5): strictly blocked outside wall!
  const fromOutside = enforceUnbreachedSettlementPerimeter(
    89.5,
    0,
    0.82,
    0,
    zones,
    walls,
    (id) => id === 'player',
    86,
    0
  );
  assert.equal(fromOutside.blocked, true);

  // Already inside the city (e.g. flew over walls and landed at prevX=94 -> x=95): NEVER flung outside!
  const alreadyInside = enforceUnbreachedSettlementPerimeter(
    95,
    0,
    0.82,
    0,
    zones,
    walls,
    (id) => id === 'player',
    94,
    0
  );
  assert.equal(alreadyInside.blocked, false);
  assert.equal(alreadyInside.x, 95);
});

test('separate arms and hands slots provide distinct progression bonuses and auto-migrate legacy saves cleanly', () => {
  const handParts = PARTS_CATALOG.filter((p) => p.slot === 'hands');
  assert.ok(handParts.length >= 8, `Expected >= 8 selectable hand types, got ${handParts.length}`);

  const baseSave = createPresetSave('amphibian');
  assert.ok(baseSave.parts.some((p) => p.slot === 'arms'));
  assert.ok(baseSave.parts.some((p) => p.slot === 'hands'));

  // Swapping ONLY hands (keeping the exact same arms!) produces distinct progression/stat bonuses!
  const withArtisan = baseSave.parts.map((p) =>
    p.slot === 'hands' ? { ...p, partId: 'hands_artisan_fingers' } : p
  );
  const withKnuckles = baseSave.parts.map((p) =>
    p.slot === 'hands' ? { ...p, partId: 'hands_heavy_knuckles' } : p
  );
  const withBlades = baseSave.parts.map((p) =>
    p.slot === 'hands' ? { ...p, partId: 'hands_mantis_blades' } : p
  );

  const artisanStats = computeCreatureStats(withArtisan, baseSave.diet);
  const knuckleStats = computeCreatureStats(withKnuckles, baseSave.diet);
  const bladeStats = computeCreatureStats(withBlades, baseSave.diet);

  assert.ok(artisanStats.core.intellect > knuckleStats.core.intellect);
  assert.ok(artisanStats.derived.techBonus > knuckleStats.derived.techBonus);
  assert.ok(knuckleStats.derived.armor > artisanStats.derived.armor);
  assert.ok(knuckleStats.derived.blockReduction > artisanStats.derived.blockReduction);
  assert.ok(bladeStats.derived.meleeBaseDamage > artisanStats.derived.meleeBaseDamage);
  assert.ok(bladeStats.derived.bleedChance > knuckleStats.derived.bleedChance);

  // Legacy save without 'hands' auto-migrates to matching hands from equipped arms
  const legacyNoHands = {
    ...baseSave,
    parts: baseSave.parts
      .filter((p) => p.slot !== 'hands')
      .map((p) => (p.slot === 'arms' ? { ...p, partId: 'arms_pincer_claws' } : p)),
  };
  const parsed = parseSporeAnalogDna(JSON.stringify(legacyNoHands));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.parts.find((p) => p.slot === 'hands')?.partId, 'hands_pincer_claws');
  }
});

test('resolveSiegePriorityTarget enforces breach-first (wall/gate) while sealed and auto-pivots to Main Hall once breached', () => {
  const walls: SolidWallCollider[] = [
    {
      id: 'raider_gate',
      ownerId: 'aggressive_raider',
      centerX: 88,
      centerZ: 0,
      halfWidth: 2.5,
      halfDepth: 0.6,
      yaw: 0,
      hp: 1550,
      maxHp: 1550,
      isGate: true,
      isOpen: false,
      destroyed: false,
      wallHeight: 3.0,
    },
    {
      id: 'raider_wall_1',
      ownerId: 'aggressive_raider',
      centerX: 112,
      centerZ: 0,
      halfWidth: 3.0,
      halfDepth: 0.7,
      yaw: 0,
      hp: 1850,
      maxHp: 1850,
      isGate: false,
      isOpen: false,
      destroyed: false,
      wallHeight: 3.0,
    },
    {
      id: 'raider_hall',
      ownerId: 'aggressive_raider',
      centerX: 100,
      centerZ: 0,
      halfWidth: 2.5,
      halfDepth: 2.5,
      yaw: 0,
      hp: 5500,
      maxHp: 5500,
      isGate: false,
      isMainHall: true,
      isOpen: false,
      destroyed: false,
      wallHeight: 4.5,
    },
  ];

  // Even if player aimed directly at raider_hall while sealed, priority MUST target perimeter wall/gate first!
  const sealed = resolveSiegePriorityTarget('aggressive_raider', 80, 0, walls, {
    preferGate: false,
    preferredWallId: 'raider_hall',
  });
  assert.equal(sealed.stage, 'breach_wall');
  assert.equal(sealed.targetWall?.id, 'raider_gate');

  // If player clicked a specific intact wall segment (and not ram-prefer-gate), honor that wall segment
  const explicitWall = resolveSiegePriorityTarget('aggressive_raider', 80, 0, walls, {
    preferGate: false,
    preferredWallId: 'raider_wall_1',
  });
  assert.equal(explicitWall.stage, 'breach_wall');
  assert.equal(explicitWall.targetWall?.id, 'raider_wall_1');

  // The moment ANY wall or gate breaks, auto-pivot straight to the Main Hall!
  walls[0].destroyed = true;
  walls[0].hp = 0;
  const breached = resolveSiegePriorityTarget('aggressive_raider', 80, 0, walls, {
    preferGate: true,
    preferredWallId: 'raider_wall_1',
  });
  assert.equal(breached.stage, 'attack_hall');
  assert.equal(breached.targetWall?.id, 'raider_hall');
});

test('3x base boss power and 10-minute world escalation (max 8 tiers, +20% stats/XP, larger size) scale live bosses accurately', () => {
  assert.equal(WORLD_ESCALATION_INTERVAL_SEC, 600);
  assert.equal(WORLD_ESCALATION_MAX_TIERS, 8);

  // All 5 bosses have 3x base HP and damage
  const krakenDef = BOSS_DEFINITIONS.find((b) => b.id === 'kraken_crab')!;
  const titanDef = BOSS_DEFINITIONS.find((b) => b.id === 'volcanic_colossus')!;
  assert.equal(krakenDef.maxHp, 2040);
  assert.equal(krakenDef.meleeDamage, 54);
  assert.equal(krakenDef.boulderDamage, 84);
  assert.equal(krakenDef.chargeDamage, 102);
  assert.equal(titanDef.maxHp, 2880);
  assert.equal(titanDef.meleeDamage, 72);

  // Escalation tiers every 600s, strictly capped at 8
  const t0 = computeWorldEscalation(0);
  assert.equal(t0.tier, 0);
  assert.equal(t0.statMult, 1);
  assert.equal(t0.rewardMult, 1);
  assert.equal(t0.sizeMult, 1);
  assert.equal(t0.nextUpgradeInSec, 600);

  const t1 = computeWorldEscalation(600);
  assert.equal(t1.tier, 1);
  assert.equal(t1.statMult, 1.2);
  assert.equal(t1.rewardMult, 1.2);
  assert.equal(t1.sizeMult, 1.1);

  const t8 = computeWorldEscalation(600 * 8);
  assert.equal(t8.tier, 8);
  assert.equal(t8.statMult, 2.6);
  assert.equal(t8.rewardMult, 2.6);
  assert.equal(t8.sizeMult, 1.8);
  assert.equal(t8.nextUpgradeInSec, 0);

  // Beyond 80 minutes MUST stay capped at tier 8!
  const t20 = computeWorldEscalation(600 * 20);
  assert.equal(t20.tier, 8);
  assert.equal(t20.statMult, 2.6);
  assert.equal(t20.sizeMult, 1.8);

  // Applying escalation to a 50%-HP live boss preserves HP ratio and scales attack damage
  const boss = createInitialBossState(krakenDef);
  boss.hp = Math.round(boss.maxHp * 0.5);
  applyBossEscalation(boss, t1);
  assert.equal(boss.escalationTier, 1);
  assert.equal(boss.maxHp, Math.round(2040 * 1.2));
  assert.equal(boss.hp, Math.round(boss.maxHp * 0.5));
  assert.equal(boss.damageMult, 1.2);
  assert.equal(boss.rewardMult, 1.2);
  assert.equal(boss.sizeMult, 1.1);
});

test('5 inland MINI_LAKES are safely separated from all settlements, carve drinkable basins, and stock freshwater fish', () => {
  assert.equal(MINI_LAKES.length, 5);
  for (const lake of MINI_LAKES) {
    assert.ok(lake.fishCount >= 3, `${lake.id} must have >= 3 freshwater fish`);
    assert.ok(lake.radius >= 8 && lake.depth >= 1.2, `${lake.id} must have proper basin size`);
    // Ensure safe clearance from every settlement pad
    for (const pad of SETTLEMENT_PADS) {
      const dist = Math.hypot(lake.x - pad.x, lake.z - pad.z);
      assert.ok(
        dist >= pad.flatRadius + lake.radius + 8,
        `${lake.id} is too close to settlement pad (${pad.x},${pad.z}): dist=${dist.toFixed(1)}`
      );
    }
    // Center of each lake is carved below its water surface!
    const centerGround = groundHeightAt(lake.x, lake.z);
    assert.ok(
      centerGround < lake.waterY - 0.5,
      `${lake.id} center ground (${centerGround.toFixed(2)}) must sit below waterY (${lake.waterY})`
    );
    assert.equal(findMiniLakeAt(lake.x, lake.z)?.id, lake.id);
    assert.equal(findMiniLakeAt(lake.x + lake.radius + 1.5, lake.z, 2.5)?.id, lake.id);
    assert.equal(getWaterSurfaceHeightAt(lake.x, lake.z), lake.waterY);
  }
});

test('progressive ranged gravity decreases across eras and Era 5 plasma flies 100% straight along aim line', () => {
  const g0 = getProjectileGravityForWeapon('ranged_stone', 0);
  const g1 = getProjectileGravityForWeapon('ranged_javelin', 1);
  const g2 = getProjectileGravityForWeapon('ranged_bow', 2);
  const g3 = getProjectileGravityForWeapon('ranged_crossbow', 3);
  const g4 = getProjectileGravityForWeapon('ranged_musket', 4);
  const g5 = getProjectileGravityForWeapon('ranged_plasma', 5);

  assert.ok(g0 > g1 && g1 > g2 && g2 > g3 && g3 > g4 && g4 > g5);
  assert.equal(g5, 0);

  // Era 5 Plasma: verify 100% straight-line trajectory (zero drop!)
  const origin = { x: 0, y: 2.0, z: 0 };
  const target = { x: 40, y: 5.0, z: 0 };
  const plasmaVel = computeAimLaunchVelocity(origin, target, 50, g5, 0);
  const plasmaDist = Math.hypot(target.x - origin.x, target.y - origin.y, target.z - origin.z);
  const tHit = plasmaDist / 50;
  const hitX = origin.x + plasmaVel.x * tHit;
  const hitY = origin.y + plasmaVel.y * tHit - 0.5 * g5 * tHit * tHit;
  const hitZ = origin.z + plasmaVel.z * tHit;
  assert.ok(Math.hypot(hitX - target.x, hitY - target.y, hitZ - target.z) < 0.05);

  // Era 2 Bow: verify exact ballistic intercept hits target dead-on!
  const bowTarget = { x: 26, y: 3.2, z: -8 };
  const bowVel = computeAimLaunchVelocity(origin, bowTarget, 23, g2, 0);
  const bowT = Math.hypot(bowTarget.x - origin.x, bowTarget.y - origin.y, bowTarget.z - origin.z) / 23;
  const bHitX = origin.x + bowVel.x * bowT;
  const bHitY = origin.y + bowVel.y * bowT - 0.5 * g2 * bowT * bowT;
  const bHitZ = origin.z + bowVel.z * bowT;
  assert.ok(Math.hypot(bHitX - bowTarget.x, bHitY - bowTarget.y, bHitZ - bowTarget.z) < 0.12);
});

test('20% enlarged settlements across ALL 6 eras have watertight 360° perimeters, always-passable owner gates, and continuous walkable ramparts', () => {
  const expectedMinRadii = [7.5, 9.2, 11.3, 13.2, 14.9, 16.5];

  for (let era = 0; era <= 5; era++) {
    const spec = getSettlementRingSpec(era as 0 | 1 | 2 | 3 | 4 | 5, 0);
    assert.ok(
      spec.wallRadius >= expectedMinRadii[era],
      `Era ${era} wallRadius (${spec.wallRadius}) must be enlarged by ~20%`
    );

    const { segments, gateWidth } = computeCircularRingLayout(spec.wallRadius, spec.segmentCount, spec.wallDepth);
    const colliders: SolidWallCollider[] = segments.map((s) => ({
      id: s.isGate ? `e${era}_gate` : `e${era}_wall_${s.index}`,
      ownerId: 'faction_test',
      centerX: s.wx,
      centerZ: s.wz,
      halfWidth: s.width * 0.5,
      halfDepth: (s.isGate ? Math.min(spec.wallDepth, 0.95) : spec.wallDepth) * 0.5,
      yaw: s.yaw,
      hp: s.isGate ? spec.gateHp : spec.wallHp,
      maxHp: s.isGate ? spec.gateHp : spec.wallHp,
      isGate: s.isGate,
      isOpen: false,
      destroyed: false,
      wallHeight: spec.wallHeight,
      walkableTop: !s.isGate && spec.walkableTop,
      eraIndex: era,
    }));

    // Add gate bridge for walkable eras (Era 2-5)
    if (spec.walkableTop) {
      const gateSeg = segments.find((s) => s.isGate)!;
      colliders.push({
        id: `e${era}_gate_bridge`,
        ownerId: 'faction_test',
        centerX: gateSeg.wx,
        centerZ: gateSeg.wz,
        halfWidth: gateWidth * 0.56 + 0.48,
        halfDepth: spec.wallDepth * 0.65 + 0.62,
        yaw: gateSeg.yaw,
        hp: 9999,
        maxHp: 9999,
        isGate: false,
        isOpen: false,
        destroyed: false,
        wallHeight: spec.wallHeight,
        walkableTop: true,
        isGateBridge: true,
        eraIndex: era,
      });
    }

    // 1) Owner unit passes freely straight through the West Gate (-wallRadius, 0)
    const gateSeg = segments.find((s) => s.isGate)!;
    const ownerPass = resolveWallsCollision(gateSeg.wx, gateSeg.wz, 0.75, colliders, (id) => id === 'faction_test');
    assert.equal(ownerPass.collided, false, `Era ${era} owner must always pass freely through their own gate`);

    // 2) Enemy is strictly blocked at EVERY angle around the 360° perimeter (zero gaps!)
    for (let deg = 0; deg < 360; deg += 4) {
      const rad = (deg * Math.PI) / 180;
      const testR = Math.abs(rad - Math.PI) < 0.25 ? gateSeg.radialDist : spec.wallRadius;
      const tx = Math.cos(rad) * testR;
      const tz = Math.sin(rad) * testR;
      const enemyHit = resolveWallsCollision(tx, tz, 0.82, colliders, () => false);
      assert.equal(
        enemyHit.collided,
        true,
        `Era ${era} perimeter gap detected for enemies at angle ${deg}° (${tx.toFixed(2)}, ${tz.toFixed(2)})`
      );

      // 3) Walkable Era 2-5 ramparts have ZERO holes all 360° around the ring!
      if (spec.walkableTop) {
        const surf = getWalkableSurfaceHeightAt(tx, tz, 0, spec.wallHeight + 0.2, colliders, 1.22);
        assert.ok(
          surf.onRampart && Math.abs(surf.surfaceY - spec.wallHeight) < 0.2,
          `Era ${era} walkable rampart hole at angle ${deg}° (surfaceY=${surf.surfaceY})`
        );
      }
    }
  }
});

test('allies take zero silent wall-spike self-damage, have food-only hunger needs, and emit transparent overhead alerts', () => {
  assert.equal(computeAllyWallSpikeBacklash(), 0);

  // Healthy & fed ally -> no alert
  assert.equal(getAllyOverheadAlert(100, 100, 80), null);
  // Hungry ally -> 'hungry' badge
  assert.equal(getAllyOverheadAlert(100, 100, 25), 'hungry');
  // Starving ally -> 'starving' badge
  assert.equal(getAllyOverheadAlert(100, 100, 3), 'starving');
  // Low HP takes top priority even when hungry!
  assert.equal(getAllyOverheadAlert(30, 100, 20), 'low_hp');

  // Step food-only hunger: decays in the field, auto-eats near camp, slow HP drain only at 0 hunger
  const fieldTick = stepAllyHungerNeed({
    hunger: 80,
    hp: 100,
    maxHp: 100,
    dt: 0.5,
    nearCamp: false,
    campFoodAvailable: true,
    healingOrder: false,
  });
  assert.ok(fieldTick.hunger < 80);
  assert.equal(fieldTick.hpDelta, 0);
  assert.equal(fieldTick.consumedCampFood, false);

  const campMeal = stepAllyHungerNeed({
    hunger: 40,
    hp: 100,
    maxHp: 100,
    dt: 0.2,
    nearCamp: true,
    campFoodAvailable: true,
    healingOrder: false,
  });
  assert.equal(campMeal.hunger, 100);
  assert.equal(campMeal.consumedCampFood, true);

  const starvingTick = stepAllyHungerNeed({
    hunger: 0,
    hp: 50,
    maxHp: 100,
    dt: 0.5,
    nearCamp: false,
    campFoodAvailable: false,
    healingOrder: false,
  });
  assert.ok(starvingTick.hpDelta < 0 && starvingTick.hpDelta > -1.0);
});

test('sanitizeWorldSnapshotPayload preserves co-op world escalation, factions, and damaged wall deltas safely', () => {
  assert.equal(sanitizeWorldSnapshotPayload(null), null);
  assert.equal(sanitizeWorldSnapshotPayload({}), null);

  const clean = sanitizeWorldSnapshotPayload({
    hostId: 'host_player_1',
    ts: 1700000000,
    timeOfDay: 0.62,
    dayCount: 4,
    worldEscalationSec: 1260,
    worldEscalationTier: 2,
    eraIndex: 3,
    eraSubStage: 1,
    campResources: { wood: 10, stone: 5, ore: 8 },
    factions: [
      {
        id: 'crimson_fang',
        eraIndex: 2,
        eraSubStage: 1,
        relation: 'hostile',
        lootCount: 1,
        conquestShieldTimer: 120,
        tributeRemainingTimer: 0,
        vassalTimer: 0,
        damagedWalls: [{ id: 'crimson_fang_gate_w', hp: 0, destroyed: true }],
      },
    ],
    wild: [],
    fishAliveMask: [],
    fruitsMask: [],
    stonesCollectedMask: [],
    resourcesCollectedMask: [],
  });

  assert.ok(clean);
  assert.equal(clean!.worldEscalationSec, 1260);
  assert.equal(clean!.worldEscalationTier, 2);
  assert.equal(clean!.factions?.length, 1);
  assert.equal(clean!.factions?.[0].damagedWalls[0].destroyed, true);
  assert.equal(clean!.factions?.[0].damagedWalls[0].hp, 0);
});

test('aquatic bosses sit deeper in water and ALL bosses have full-body enlarged hitboxes (head, chest, flanks, tail)', () => {
  const WATER = 0.0;
  for (const def of BOSS_DEFINITIONS) {
    const boss = createInitialBossState(def);
    boss.yaw = 0;
    const visScale = getBossEffectiveVisualScale(def, boss.sizeMult);
    assert.ok(visScale > 2.5, `Boss ${def.id} visual scale should be > 2.5, got ${visScale}`);

    const seabedY = def.isAquatic ? -10.5 : 3.2;
    const baseY = getBossWorldBaseY(def, seabedY, WATER, boss.sizeMult);
    if (def.isAquatic) {
      assert.ok(
        baseY < WATER - visScale * 1.1,
        `Aquatic boss ${def.id} baseY (${baseY.toFixed(2)}) must sit deeply submerged below water (${WATER})`
      );
      assert.ok(baseY >= seabedY + 0.3, `Aquatic boss ${def.id} must stay clear of seabed`);
    } else {
      assert.ok(Math.abs(baseY - seabedY) < 0.05);
    }

    const vol = computeBossHitVolume(boss, baseY);
    const height = vol.maxY - vol.minY;
    assert.ok(height >= visScale * 2.2, `Boss ${def.id} hitbox height must cover full body`);
    assert.ok(vol.halfWidth >= visScale * 1.5, `Boss ${def.id} hitbox halfWidth must cover torso & limbs`);

    assert.equal(hitTestBossBody(boss, baseY, boss.x, vol.centerY, boss.z, 0.3), true, `${def.id} chest hit`);
    assert.equal(hitTestBossBody(boss, baseY, boss.x, vol.maxY - 0.35, boss.z, 0.3), true, `${def.id} head hit`);
    assert.equal(
      hitTestBossBody(boss, baseY, boss.x + vol.halfWidth * 0.85, vol.centerY, boss.z, 0.3),
      true,
      `${def.id} right flank hit`
    );
    assert.equal(
      hitTestBossBody(boss, baseY, boss.x, vol.centerY, boss.z + vol.halfLength * 0.85, 0.3),
      true,
      `${def.id} front/snout hit`
    );

    const rayHit = rayHitBossBody(
      boss,
      baseY,
      boss.x,
      vol.centerY + height * 0.2,
      boss.z - 42,
      0,
      0,
      1,
      80
    );
    assert.ok(rayHit !== null && rayHit > 5 && rayHit < 45, `Ray should hit ${def.id} upper chest`);
    assert.equal(hitTestBossBody(boss, baseY, boss.x + 40, vol.centerY, boss.z, 0.3), false);
  }
});

test('ranged projectiles are +20% faster across all 6 eras and manual ballistic aiming removes elevation auto-compensation', () => {
  const expectedSpeeds: Array<[string, number]> = [
    ['ranged_stone', 18.6],
    ['ranged_javelin', 22.2],
    ['ranged_bow', 27.6],
    ['ranged_crossbow', 34.8],
    ['ranged_musket', 46.8],
    ['ranged_sniper', 74.0],
    ['ranged_plasma', 78.0],
  ];
  for (const [id, speed] of expectedSpeeds) {
    const w = WEAPONS_BY_ID[id];
    assert.ok(w, `Missing weapon ${id}`);
    assert.equal(w.projectileSpeed, speed, `${id} projectileSpeed must be +20% (${speed})`);
  }

  const origin = { x: 0, y: 2.0, z: 0 };
  const target = { x: 0, y: 2.0, z: 25 };
  const autoVel = computeAimLaunchVelocity(origin, target, 27.6, getProjectileGravityForWeapon('ranged_bow', 2), 0);
  const manualVel = computeManualBallisticVelocity({ x: 0, y: 0, z: 1 }, 27.6, 0);

  assert.ok(autoVel.y > 1.5, 'Auto-aim should elevate to compensate for gravity');
  assert.ok(Math.abs(manualVel.y) < 0.001, 'Manual ballistic aim must NOT auto-elevate');
  assert.ok(Math.abs(Math.hypot(manualVel.x, manualVel.y, manualVel.z) - 27.6) < 0.01);
});

test('wild neutral kills always yield guaranteed extra food and poison/stun constants are well-defined', () => {
  const smallLand = computeWildKillFoodDrop(0.7, false);
  const giantLand = computeWildKillFoodDrop(2.1, false);
  const fishDrop = computeWildKillFoodDrop(1.1, true);

  assert.ok(smallLand.foodUnits >= 1 && smallLand.kind === 'meat');
  assert.ok(giantLand.foodUnits > smallLand.foodUnits);
  assert.ok(fishDrop.foodUnits >= 1 && fishDrop.kind === 'fish');

  assert.ok(POISON_DEFAULT_DURATION_SEC >= 4 && POISON_TICK_DAMAGE >= 4);
  assert.ok(STUN_DEFAULT_DURATION_SEC >= 1.2 && STUN_IMMUNITY_SEC > STUN_DEFAULT_DURATION_SEC);
});

test('Era 1-5 walls are +25% taller and Era 3-5 cities have +25% larger circumference with watertight rings', () => {
  const e0 = getSettlementRingSpec(0, 0);
  const e1 = getSettlementRingSpec(1, 0);
  const e2 = getSettlementRingSpec(2, 0);
  const e3 = getSettlementRingSpec(3, 0);
  const e4 = getSettlementRingSpec(4, 0);
  const e5 = getSettlementRingSpec(5, 0);

  assert.equal(e0.wallHeight, 0.95);
  assert.ok(e1.wallHeight >= 1.85 && e2.wallHeight >= 3.2 && e3.wallHeight >= 3.95 && e4.wallHeight >= 4.65 && e5.wallHeight >= 5.15);

  assert.ok(e3.wallRadius >= 16.7, `Era 3 wallRadius expected >= 16.7, got ${e3.wallRadius}`);
  assert.ok(e4.wallRadius >= 18.8, `Era 4 wallRadius expected >= 18.8, got ${e4.wallRadius}`);
  assert.ok(e5.wallRadius >= 20.9, `Era 5 wallRadius expected >= 20.9, got ${e5.wallRadius}`);
});

test('30s live-world respawn mode supports free-roam camera flight, bounds clamping, base jump, and exact pre-death camera restoration', () => {
  assert.equal(PLAYER_RESPAWN_DURATION_SEC, 30);

  const flatGround = () => 2.0;
  const resp = enterPlayerRespawnMode({
    deathPos: { x: 40, y: 2, z: -25 },
    camPos: { x: 46, y: 7, z: -18 },
    camYaw: 0.72,
    camPitch: 0.31,
    camDist: 10.4,
    reconCamActive: true,
    groundYAtCam: 2.0,
    waterLevel: 0,
  });

  assert.equal(resp.active, true);
  assert.equal(resp.remainingSec, 30);
  assert.equal(resp.totalSec, 30);
  assert.equal(resp.savedCamera.camYaw, 0.72);
  assert.equal(resp.savedCamera.camPitch, 0.31);
  assert.equal(resp.savedCamera.camDist, 10.4);
  assert.equal(resp.savedCamera.reconCamActive, true);
  assert.ok(resp.freeCam.y >= 10.0);

  // Flying forward + ascending moves the free camera cleanly and respects altitude & world radius clamps
  const moved = stepSpectatorFreeCamera(resp.freeCam, {
    moveForward: 1,
    moveRight: 0.5,
    moveUp: 1,
    dt: 0.1,
    worldRadius: 240,
    sampleGroundY: flatGround,
    waterLevel: 0,
  });
  assert.ok(Math.hypot(moved.x - resp.freeCam.x, moved.z - resp.freeCam.z) > 1.0);
  assert.ok(moved.y <= FREE_CAM_MAX_HEIGHT);

  // Trying to fly deep underground clamps safely above ground + 2.2m
  const lowCam = stepSpectatorFreeCamera(
    { ...resp.freeCam, y: 2.5 },
    { moveForward: 0, moveRight: 0, moveUp: -1, dt: 0.15, sampleGroundY: flatGround, waterLevel: 0 }
  );
  assert.ok(lowCam.y >= 4.2 - 0.01);

  // Wheel speed scaling clamps between min and max
  assert.ok(adjustSpectatorCameraSpeed(resp.freeCam.speed, -120) > resp.freeCam.speed);
  assert.equal(adjustSpectatorCameraSpeed(FREE_CAM_MIN_SPEED, 120), FREE_CAM_MIN_SPEED);
  assert.equal(adjustSpectatorCameraSpeed(FREE_CAM_MAX_SPEED, -120), FREE_CAM_MAX_SPEED);

  // Jump to base aims directly toward home camp
  const atBase = jumpFreeCameraToTarget(moved, -12, 18, flatGround, 0);
  const lookPt = computeFreeCameraLookPoint(atBase, 25);
  assert.ok(lookPt.x > atBase.x && lookPt.z < atBase.z, 'Base jump camera should look toward home camp');

  // Countdown ticks down accurately to 0 and signals readyToRespawn
  const mid = tickPlayerRespawn(resp, 18);
  assert.equal(mid.readyToRespawn, false);
  assert.equal(mid.next.remainingSec, 12);
  const done = tickPlayerRespawn(mid.next, 12.1);
  assert.equal(done.readyToRespawn, true);
  assert.equal(done.next.remainingSec, 0);

  // Instant follow-camera restoration matches pre-death yaw, pitch, dist, and top-down mode exactly
  const restored = computeRestoredFollowCamera({ x: -16, y: 2, z: 22 }, resp.savedCamera, flatGround);
  assert.equal(restored.camYaw, 0.72);
  assert.equal(restored.camPitch, 0.31);
  assert.equal(restored.camDist, 10.4);
  assert.equal(restored.reconCamActive, true);
  assert.equal(restored.lookTarget.x, -16);
  assert.equal(restored.lookTarget.z, 22);
  assert.ok(restored.cameraPos.y > 10);
});

test('ally and faction archer synchronized ballistic solver hits targets accurately across all 6 eras (0..5)', () => {
  const origin = { x: 0, y: 1.25, z: 0 };
  const target = { x: 18, y: 2.1, z: 9 };
  const weapons = ['ranged_stone', 'ranged_javelin', 'ranged_bow', 'ranged_crossbow', 'ranged_musket', 'ranged_plasma'];

  for (let era = 0; era <= 5; era++) {
    const shot = computeNpcProjectileShot({
      origin,
      target,
      eraIndex: era,
      weaponId: weapons[era],
      spreadRad: 0,
      randA: 0.5,
      randB: 0.5,
    });

    // Simulate projectile with EXACT same Euler integration used in WorldScene loop (dt = 0.01)
    let px = origin.x;
    let py = origin.y;
    let pz = origin.z;
    let vx = shot.velocity.x;
    let vy = shot.velocity.y;
    let vz = shot.velocity.z;
    let minMiss = Infinity;
    for (let step = 0; step < 300; step++) {
      const dt = 0.01;
      if (shot.gravity > 0.001) vy -= shot.gravity * dt;
      px += vx * dt;
      py += vy * dt;
      pz += vz * dt;
      const d = Math.hypot(px - target.x, py - target.y, pz - target.z);
      if (d < minMiss) minMiss = d;
    }
    assert.ok(
      minMiss < 0.35,
      `Era ${era} (${weapons[era]}) synchronized ally shot missed by ${minMiss.toFixed(2)}m (gravity=${shot.gravity})`
    );
  }
});

test('wild neutral full-body hitboxes cover torso, head, and flying wingspan while rejecting far misses', () => {
  const landPos = { x: 10, y: 2.0, z: -6 };
  const landBox = computeWildHitbox({ posY: landPos.y, baseScale: 1.65 });
  assert.ok(landBox.radiusXZ >= 2.4 && landBox.maxY - landBox.minY >= 3.5);
  // Head/upper torso hit registers (previously missed when distance was checked to feet!)
  assert.equal(hitTestWildBody(landPos, 1.65, 10.6, landPos.y + 3.2, -5.5), true);
  // Far miss rejected
  assert.equal(hitTestWildBody(landPos, 1.65, 16.0, landPos.y + 1.5, -6.0), false);

  // Flying neutral wingspan hit registers cleanly
  const flyPos = { x: -20, y: 8.5, z: 12 };
  assert.equal(hitTestWildBody(flyPos, 1.55, -17.8, 9.4, 12.2, { isFlying: true }), true);
  assert.equal(hitTestWildBody(flyPos, 1.55, -20, 2.0, 12, { isFlying: true }), false);
});

test('3-player co-op MQTT sync sanitizes player squads, host-authoritative faction warriors, and fits comfortably within payload ceiling', () => {
  // 1. Incoming player state preserves recruited squad + city guard (capped at 16) and clamps malicious fields
  const rawSquad = Array.from({ length: 20 }, (_, i) => ({
    id: i === 0 ? 'city_guard' : `ally_${i}`,
    role: i % 4 === 0 ? 'guardian' : i % 4 === 1 ? 'archer' : i % 4 === 2 ? 'infantry' : 'invalid_role',
    x: i === 1 ? 9999 : 12.5 + i,
    z: i === 1 ? -9999 : -8.2 - i,
    yaw: 1.25,
    hp: 450,
    maxHp: 300,
    alive: true,
    isGuard: i === 0,
    isCmd: i === 2,
    color: i === 3 ? 'javascript:bad' : '#38bdf8',
    tier: 9,
  }));
  const cleanState = sanitizeIncomingState({
    playerId: 'daughter_p2',
    x: 24,
    y: 2,
    z: -14,
    rotY: 0.5,
    hp: 180,
    maxHp: 220,
    mode: 'walk',
    anim: 'move',
    era: 2,
    inEditor: false,
    squad: rawSquad,
  });
  assert.ok(cleanState);
  assert.ok(Array.isArray(cleanState.squad));
  assert.equal(cleanState.squad.length, 16);
  assert.equal(cleanState.squad[0].id, 'city_guard');
  assert.equal(cleanState.squad[0].isGuard, true);
  assert.equal(cleanState.squad[0].tier, 3);
  assert.ok(cleanState.squad[1].x <= 500 && cleanState.squad[1].z >= -500);
  assert.equal(cleanState.squad[1].hp, 300); // clamped to maxHp
  assert.equal(cleanState.squad[2].isCmd, true);
  assert.equal(cleanState.squad[3].role, 'infantry'); // invalid role falls back safely
  assert.equal(cleanState.squad[3].color, undefined); // unsafe color stripped

  // 2. Host world snapshot sanitizes factionWarriors (up to 64) and strips broken items
  const rawWarriors = Array.from({ length: 70 }, (_, i) => ({
    id: i === 0 ? '' : `forest_w${i}`,
    fid: 'forest_hunters',
    role: i % 3 === 0 ? 'archer' : 'guardian',
    x: 80 + i,
    z: -40 - i,
    yaw: 2.1,
    hp: 250,
    maxHp: 200,
    alive: i % 5 !== 0,
    raider: i % 4 === 0,
    vassal: i % 7 === 0,
    cmd: i === 1,
    lvl: 25,
  }));
  const fullSnapInput = {
    hostId: 'host_p1',
    ts: Date.now(),
    timeOfDay: 0.42,
    dayCount: 4,
    eraIndex: 3,
    eraSubStage: 1,
    campResources: { wood: 85, stone: 44, ore: 28 },
    settlements: createDefaultMqttSettlements(),
    factions: createDefaultFactions().map((f) => ({
      id: f.id,
      eraIndex: f.eraIndex,
      eraSubStage: f.eraSubStage ?? 0,
      relation: f.relation,
      lootCount: 0,
      conquestShieldTimer: 0,
      tributeRemainingTimer: 0,
      vassalTimer: 0,
      damagedWalls: [],
    })),
    factionWarriors: rawWarriors,
    bosses: BOSS_DEFINITIONS.map((b) => ({ id: b.id, x: b.homeX, z: b.homeZ, hp: b.maxHp, state: 'idle' })),
    wild: Array.from({ length: 38 }, (_, i) => ({
      id: `wild_${i}`,
      x: i * 4 - 70,
      y: 2,
      z: i * 3 - 50,
      hp: 140,
      state: 'wander',
    })),
    fishAliveMask: Array.from({ length: 48 }, () => true),
    fruitsMask: Array.from({ length: 48 }, () => true),
    stonesCollectedMask: Array.from({ length: 32 }, () => false),
    resourcesCollectedMask: Array.from({ length: 40 }, () => false),
  };
  const cleanSnap = sanitizeWorldSnapshotPayload(fullSnapInput);
  assert.ok(cleanSnap);
  assert.ok(Array.isArray(cleanSnap.factionWarriors));
  // 64 slice minus 1 empty-id item at index 0 => 63 valid warriors
  assert.equal(cleanSnap.factionWarriors.length, 63);
  assert.equal(cleanSnap.factionWarriors[0].id, 'forest_w1');
  assert.equal(cleanSnap.factionWarriors[0].cmd, true);
  assert.equal(cleanSnap.factionWarriors[0].hp, 200);
  assert.equal(cleanSnap.factionWarriors[0].lvl, 10); // clamped to 1..10

  // 3. Full 3-player world snapshot JSON size fits comfortably under MAX_MQTT_PAYLOAD_BYTES (never silently dropped!)
  const serializedBytes = new TextEncoder().encode(JSON.stringify(cleanSnap)).byteLength;
  assert.ok(
    serializedBytes < MAX_MQTT_PAYLOAD_BYTES * 0.5,
    `World snapshot (${serializedBytes} B) should stay well below MAX_MQTT_PAYLOAD_BYTES (${MAX_MQTT_PAYLOAD_BYTES} B)`
  );
});

test('touch controls default strictly to OFF and persist across editor roundtrips only when toggled in Settings', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  // Fresh install / no saved setting: MUST stay OFF (never auto-enable!)
  assert.equal(readTouchControlsEnabled(mockStorage), false);
  assert.equal(readTouchControlsEnabled(null), false);

  // Explicit enable in Settings persists across remounts (e.g. Creature Editor -> World)
  assert.equal(writeTouchControlsEnabled(true, mockStorage), true);
  assert.equal(backing.get(TOUCH_CONTROLS_STORAGE_KEY), '1');
  assert.equal(readTouchControlsEnabled(mockStorage), true);

  // Explicit disable in Settings persists and stays OFF after returning from Creature Editor
  assert.equal(writeTouchControlsEnabled(false, mockStorage), false);
  assert.equal(backing.get(TOUCH_CONTROLS_STORAGE_KEY), '0');
  assert.equal(readTouchControlsEnabled(mockStorage), false);

  // Corrupted/unexpected values safely fall back to OFF
  backing.set(TOUCH_CONTROLS_STORAGE_KEY, 'true');
  assert.equal(readTouchControlsEnabled(mockStorage), false);
});

test('10-minute co-op reconnect grace period reserves disconnected city, blocks thieves, restores returning owner without era reset, and expires cleanly', () => {
  assert.equal(COOP_RECONNECT_GRACE_MS, 10 * 60 * 1000);
  const t0 = 1_700_000_000_000;
  let settlements = createDefaultMqttSettlements();

  // Player 1 claims iron_bastion and progresses to Era 3 substage 1
  const c1 = applySettlementClaim(
    settlements,
    {
      settlementId: 'iron_bastion',
      ownerId: 'p1_alpha',
      ownerName: 'Рифовый Вожак',
      primaryColor: '#ef6b3b',
      secondaryColor: '#2bb7b0',
      eraIndex: 3,
      eraSubStage: 1,
      resetToEra0: false,
    },
    t0
  );
  assert.equal(c1.accepted, true);
  settlements = c1.next;

  // Player 1 disconnects (network drop / kicked) -> slot is reserved for 10 minutes!
  const reserved = markSettlementDisconnected(settlements, 'p1_alpha', t0 + 5_000);
  const slotReserved = reserved.find((s) => s.id === 'iron_bastion')!;
  assert.equal(slotReserved.ownerId, 'p1_alpha');
  assert.equal(slotReserved.eraIndex, 3);
  assert.equal(slotReserved.eraSubStage, 1);
  assert.equal(slotReserved.disconnectedAt, t0 + 5_000);
  assert.equal(slotReserved.reservedUntil, t0 + 5_000 + COOP_RECONNECT_GRACE_MS);

  // Another player CANNOT steal the reserved city during the 10-minute window
  const stealAttempt = applySettlementClaim(
    reserved,
    {
      settlementId: 'iron_bastion',
      ownerId: 'p2_stranger',
      ownerName: 'Чужак',
      primaryColor: '#38bdf8',
      secondaryColor: '#ffffff',
      eraIndex: 0,
      eraSubStage: 0,
      resetToEra0: true,
    },
    t0 + 60_000
  );
  assert.equal(stealAttempt.accepted, false);

  // Returning owner (even with a new playerId on a fresh browser tab, matching name case-insensitively!)
  // reclaims their exact city and preserves Era 3 substage 1 while clearing reservation timers
  const reclaim = applySettlementClaim(
    reserved,
    {
      settlementId: 'iron_bastion',
      ownerId: 'p1_reconnected_id',
      ownerName: 'рифовый вожак',
      primaryColor: '#ef6b3b',
      secondaryColor: '#2bb7b0',
      eraIndex: 3,
      eraSubStage: 1,
      resetToEra0: false,
    },
    t0 + 180_000
  );
  assert.equal(reclaim.accepted, true);
  const slotReclaimed = reclaim.next.find((s) => s.id === 'iron_bastion')!;
  assert.equal(slotReclaimed.ownerId, 'p1_reconnected_id');
  assert.equal(slotReclaimed.eraIndex, 3);
  assert.equal(slotReclaimed.eraSubStage, 1);
  assert.equal(slotReclaimed.disconnectedAt, null);
  assert.equal(slotReclaimed.reservedUntil, null);

  // If owner does NOT return within 10 minutes, pruneExpiredSettlementReservations releases the slot back to bots
  const stillHeld = pruneExpiredSettlementReservations(reserved, t0 + 5_000 + COOP_RECONNECT_GRACE_MS - 1_000);
  assert.equal(stillHeld.changed, false);
  assert.equal(stillHeld.next.find((s) => s.id === 'iron_bastion')?.ownerId, 'p1_alpha');

  const expired = pruneExpiredSettlementReservations(reserved, t0 + 5_000 + COOP_RECONNECT_GRACE_MS + 1_000);
  assert.equal(expired.changed, true);
  const slotFreed = expired.next.find((s) => s.id === 'iron_bastion')!;
  assert.equal(slotFreed.ownerId, null);
  assert.equal(slotFreed.reservedUntil, null);

  // Countdown formatting helper
  assert.equal(formatCountdownMmSs(COOP_RECONNECT_GRACE_MS), '10:00');
  assert.equal(formatCountdownMmSs(125_000), '2:05');
  assert.equal(formatCountdownMmSs(0), '0:00');
});

test('co-op reconnect checkpoint persists full save (including 7+ vassal squad members) and expires after 10 minutes', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  (globalThis as Record<string, unknown>).window = { localStorage: mockLocalStorage };
  try {
    const save = createPresetSave('amphibian');
    save.eraIndex = 4;
    save.eraSubStage = 1;
    save.dnaPoints = 420;
    save.campResources = { wood: 95, stone: 60, ore: 35 };
    save.squad = {
      command: 'follow',
      formation: 'wedge',
      members: Array.from({ length: 7 }, (_, i) => ({
        id: `ally_${i}`,
        name: `Боец ${i + 1}`,
        role: i === 6 ? ('guardian' as const) : ('infantry' as const),
        recruited: true,
        hp: 160,
        maxHp: 160,
        level: 4,
        xp: 25,
        nextXp: 100,
        upgradeTier: 2,
        isCommander: i === 0,
        ...(i === 6 ? { vassalFactionId: 'forest_hunters' as const } : {}),
      })),
    };

    // Export & re-import save: MUST preserve all 7 squad members (not truncate at 6!)
    const exportedJson = exportSaveAsJson(save);
    const reparsed = parseSporeAnalogDna(exportedJson);
    assert.equal(reparsed.ok, true);
    if (reparsed.ok) {
      assert.equal(reparsed.data.squad?.members.length, 7);
      assert.equal(reparsed.data.squad?.members[6]?.vassalFactionId, 'forest_hunters');
    }

    const now = 1_700_000_000_000;
    saveCoopReconnectCheckpoint({
      roomCode: '42',
      playerId: 'p1_saved',
      playerName: 'Капитан',
      preferHost: true,
      settlementId: 'iron_bastion',
      savedAt: now,
      expiresAt: now + COOP_RECONNECT_GRACE_MS,
      playerPos: { x: 44.5, y: 3.2, z: -28.1, yaw: 1.4 },
      activeVehicleId: 'hover_glider',
      save,
    });

    // Valid load within 10 minutes
    const loaded = loadCoopReconnectCheckpoint('42', now + 120_000);
    assert.ok(loaded);
    assert.equal(loaded.settlementId, 'iron_bastion');
    assert.equal(loaded.activeVehicleId, 'hover_glider');
    assert.equal(loaded.save.eraIndex, 4);
    assert.equal(loaded.save.eraSubStage, 1);
    assert.equal(loaded.save.squad?.members.length, 7);
    assert.equal(getRemainingReconnectMs(loaded, now + 120_000), COOP_RECONNECT_GRACE_MS - 120_000);

    // Different room returns null without wiping room 42
    assert.equal(loadCoopReconnectCheckpoint('77', now + 120_000), null);
    assert.ok(loadCoopReconnectCheckpoint('42', now + 120_000));

    // After 10 minutes: automatically expires and clears storage
    assert.equal(loadCoopReconnectCheckpoint('42', now + COOP_RECONNECT_GRACE_MS + 1), null);
    clearCoopReconnectCheckpoint();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('MQTT world snapshot and peer state preserve full boss timers/telegraphs, wild actors, remote vehicles, and friend city substage', () => {
  // Remote player state preserves hovercraft/boat vehicleId, eraSubStage, and settlementId
  const peerHover = sanitizeIncomingState({
    playerId: 'p2_friend',
    x: 18,
    y: 4.5,
    z: -12,
    rotY: 1.1,
    hp: 150,
    maxHp: 180,
    mode: 'fly',
    anim: 'move',
    era: 3,
    eraSubStage: 1,
    settlementId: 'forest_hunters',
    vehicleId: 'hover_glider',
    inEditor: false,
  });
  assert.ok(peerHover);
  assert.equal(peerHover.vehicleId, 'hover_glider');
  assert.equal(peerHover.era, 3);
  assert.equal(peerHover.eraSubStage, 1);
  assert.equal(peerHover.settlementId, 'forest_hunters');

  const peerBoat = sanitizeIncomingState({
    playerId: 'p3_sailor',
    x: -30,
    y: 0.4,
    z: 22,
    rotY: -0.4,
    hp: 120,
    maxHp: 120,
    mode: 'swim',
    anim: 'move',
    era: 2,
    eraSubStage: 0,
    settlementId: 'iron_bastion',
    vehicleId: 'sail_boat',
    inEditor: false,
  });
  assert.ok(peerBoat);
  assert.equal(peerBoat.vehicleId, 'sail_boat');

  // Boss & Wild snapshot sanitization preserves exact boss respawnTimer, telegraph coords, charge vector, and escalation tier
  const snap = sanitizeWorldSnapshotPayload({
    hostId: 'host_1',
    ts: Date.now(),
    timeOfDay: 0.35,
    dayCount: 2,
    eraIndex: 3,
    eraSubStage: 1,
    campResources: { wood: 10, stone: 10, ore: 5 },
    settlements: createDefaultMqttSettlements(),
    bosses: [
      {
        id: 'abyssal_leviathan',
        x: -140,
        z: 105,
        yaw: 1.75,
        hp: 420,
        maxHp: 900,
        state: 'telegraph_charge',
        provoked: true,
        respawnTimer: 0,
        stateTimer: 0.85,
        stateDuration: 1.5,
        telegraphX: -125,
        telegraphZ: 98,
        chargeDirX: 0.8,
        chargeDirZ: -0.6,
        chargeStartX: -140,
        chargeStartZ: 105,
        tier: 2,
      },
      {
        id: 'forest_golem',
        x: 110,
        z: -80,
        yaw: 0,
        hp: 0,
        maxHp: 1100,
        state: 'dead',
        provoked: false,
        respawnTimer: 94.5,
        tier: 1,
      },
    ],
    wild: [
      { id: 'wild_0', x: 12, y: 1.5, z: -20, hp: 75, state: 'chase' },
      { id: 'wild_1', x: -30, y: 0.2, z: 18, hp: 0, state: 'ko' },
    ],
  });
  assert.ok(snap);
  assert.ok(snap.bosses);
  assert.equal(snap.bosses.length, 2);
  assert.equal(snap.bosses[0].state, 'telegraph_charge');
  assert.equal(snap.bosses[0].provoked, true);
  assert.equal(snap.bosses[0].telegraphX, -125);
  assert.equal(snap.bosses[0].chargeDirX, 0.8);
  assert.equal(snap.bosses[0].tier, 2);
  assert.equal(snap.bosses[1].state, 'dead');
  assert.equal(snap.bosses[1].respawnTimer, 94.5);
  assert.equal(snap.wild.length, 2);
  assert.equal(snap.wild[0].state, 'chase');
  assert.equal(snap.wild[1].state, 'ko');
});

test('graphicsSettings presets, normalization, draw distance caps, shadow sizes and particle scaling work cleanly', () => {
  const potato = applyGraphicsPreset('potato');
  assert.equal(potato.preset, 'potato');
  assert.equal(potato.shadows, 'off');
  assert.equal(potato.simplifiedAnimations, true);
  assert.equal(potato.showFoliageDecor, false);
  assert.equal(potato.fpsCap, 30);
  assert.ok(potato.resolutionScale <= 0.75);

  const high = applyGraphicsPreset('high');
  assert.equal(high.preset, 'high');
  assert.equal(high.shadows, 'high');
  assert.equal(high.simplifiedAnimations, false);
  assert.equal(high.fpsCap, 0);

  const custom = normalizeGraphicsSettings({
    ...GRAPHICS_PRESETS.low.settings,
    resolutionScale: 1.55,
  });
  assert.equal(custom.preset, 'custom');
  assert.equal(detectMatchingPreset(GRAPHICS_PRESETS.medium.settings), 'medium');

  const clamped = normalizeGraphicsSettings({
    resolutionScale: 99,
    drawDistance: 'invalid',
    shadows: 'ultra_broken',
    fpsCap: 144,
  });
  assert.equal(clamped.resolutionScale, 2.0);
  assert.equal(clamped.drawDistance, 'far');
  assert.equal(clamped.shadows, 'medium');
  assert.equal(clamped.fpsCap, 60);

  const nearCaps = computeDrawDistanceCaps('near', true);
  const ultraCaps = computeDrawDistanceCaps('ultra', false);
  assert.ok(nearCaps.maxFogFar < ultraCaps.maxFogFar);
  assert.ok(nearCaps.entityCullDist < ultraCaps.entityCullDist);
  assert.ok(nearCaps.animIntervalSec > 0);
  assert.equal(ultraCaps.animIntervalSec, 0);

  assert.equal(computeShadowMapSize('off'), 0);
  assert.equal(computeShadowMapSize('low'), 512);
  assert.equal(computeShadowMapSize('high'), 2048);
  assert.ok(computeParticleCount(20, 'minimal') < computeParticleCount(20, 'high'));
});

test('posture progression locks upright until Era 2 and raptor/arched until Era 1', () => {
  assert.equal(POSTURE_MIN_ERA.aquatic, 0);
  assert.equal(POSTURE_MIN_ERA.quadruped, 0);
  assert.equal(POSTURE_MIN_ERA.raptor, 1);
  assert.equal(POSTURE_MIN_ERA.arched, 1);
  assert.equal(POSTURE_MIN_ERA.upright, 2);

  assert.equal(isPostureUnlockedForEra('aquatic', 0), true);
  assert.equal(isPostureUnlockedForEra('quadruped', 0), true);
  assert.equal(isPostureUnlockedForEra('raptor', 0), false);
  assert.equal(isPostureUnlockedForEra('upright', 0), false);
  assert.equal(isPostureUnlockedForEra('upright', 1), false);
  assert.equal(isPostureUnlockedForEra('raptor', 1), true);
  assert.equal(isPostureUnlockedForEra('upright', 2), true);
});

test('wings have zero free/Era-0 options and boss drops still respect eraRequired strictly', () => {
  const wings = PARTS_CATALOG.filter((p) => p.slot === 'wings');
  assert.ok(wings.length >= 4);
  for (const w of wings) {
    assert.equal(w.unlockedByDefault, false, `Wing ${w.id} must not be free at start`);
    assert.ok((w.eraRequired ?? 0) >= 1, `Wing ${w.id} must require Era >= 1`);
  }

  // Boss-dropped high-tier wings cannot be equipped before their required era
  const dragonWings = PARTS_BY_ID['wings_dragon'];
  assert.ok(dragonWings);
  assert.equal(isPartEraLocked(dragonWings, 0), true);
  assert.equal(isPartEraLocked(dragonWings, 3), true);
  assert.equal(isPartEraLocked(dragonWings, 4), false);

  const eagleWings = PARTS_BY_ID['wings_eagle'];
  assert.ok(eagleWings);
  assert.equal(isPartEraLocked(eagleWings, 1), true);
  assert.equal(isPartEraLocked(eagleWings, 3), false);

  // Reduced starter free parts: core slots have at most 2 free options
  for (const slot of ['body', 'eyes', 'mouth', 'arms', 'legs', 'tail'] as const) {
    const freeCount = PARTS_CATALOG.filter((p) => p.slot === slot && p.unlockedByDefault).length;
    assert.ok(freeCount >= 1 && freeCount <= 2, `Slot ${slot} should have 1..2 free starter parts, got ${freeCount}`);
  }
});

test('Era 6 special_jetpack grants jetpack flight + hover with longer endurance than regular wings', () => {
  const jetpack = PARTS_BY_ID['special_jetpack'];
  assert.ok(jetpack);
  assert.equal(jetpack.slot, 'special');
  assert.equal(jetpack.eraRequired, 6);
  assert.equal(jetpack.wingType, 'jetpack');

  const base = createPresetSave('amphibian');
  const withJetpack = [
    ...base.parts.filter((p) => p.slot !== 'special' && p.slot !== 'wings'),
    { slot: 'special' as const, partId: 'special_jetpack', attachment: 'mid' as const, scale: 1.0 },
  ];
  const withEagle = [
    ...base.parts.filter((p) => p.slot !== 'special' && p.slot !== 'wings'),
    { slot: 'wings' as const, partId: 'wings_eagle', attachment: 'mid' as const, scale: 1.0 },
  ];

  const jetMetrics = computeCreatureStats(withJetpack, base.diet, undefined, 'upright');
  const eagleMetrics = computeCreatureStats(withEagle, base.diet, undefined, 'upright');

  assert.equal(jetMetrics.derived.hasJetpack, true);
  assert.equal(jetMetrics.derived.wingType, 'jetpack');
  assert.equal(jetMetrics.derived.flightCapability, 'jetpack');
  assert.equal(jetMetrics.derived.canHover, true);
  assert.equal(jetMetrics.derived.canDoubleJump, true);
  assert.ok(
    jetMetrics.derived.flightStaminaPerSec < eagleMetrics.derived.flightStaminaPerSec * 0.65,
    `Jetpack drain (${jetMetrics.derived.flightStaminaPerSec}) should be much lower than eagle wings (${eagleMetrics.derived.flightStaminaPerSec})`
  );
});

test('internal organ capacity scales from 2 in Era 0 up to 5 in Era 5, and placements normalize safely', () => {
  assert.equal(getMaxInternalOrgansForEra(0), 2);
  assert.equal(getMaxInternalOrgansForEra(1), 3);
  assert.equal(getMaxInternalOrgansForEra(2), 3);
  assert.equal(getMaxInternalOrgansForEra(3), 4);
  assert.equal(getMaxInternalOrgansForEra(4), 4);
  assert.equal(getMaxInternalOrgansForEra(5), 5);

  const normalized = normalizeOrganPlacements({
    organ_bio_heart: { x: 9.5, y: -5.0, z: 0.42 },
  });
  assert.deepEqual(normalized.organ_bio_heart, { x: 1, y: -1, z: 0.42 });
  assert.ok(DEFAULT_ORGAN_PLACEMENTS.organ_bio_heart);
});

test('new human eyes and two new tails exist in catalog and compute valid stats', () => {
  const humanEyes = PARTS_BY_ID['eyes_human'];
  const fluffyTail = PARTS_BY_ID['tail_fluffy_plume'];
  const scorpionTail = PARTS_BY_ID['tail_scorpion_stinger'];

  assert.ok(humanEyes && humanEyes.slot === 'eyes' && humanEyes.visualStyle === 'eyes_human');
  assert.ok(fluffyTail && fluffyTail.slot === 'tail' && fluffyTail.visualStyle === 'tail_fluffy_plume');
  assert.ok(scorpionTail && scorpionTail.slot === 'tail' && scorpionTail.visualStyle === 'tail_scorpion_stinger');

  const base = createPresetSave('amphibian');
  const upgraded = base.parts.map((p) => {
    if (p.slot === 'eyes') return { ...p, partId: 'eyes_human' };
    if (p.slot === 'tail') return { ...p, partId: 'tail_scorpion_stinger' };
    return p;
  });
  const m = computeCreatureStats(upgraded, base.diet);
  assert.ok(m.derived.meleeBaseDamage > 0);
  assert.ok(m.core.intellect > 0);
});

test('generateFactionSpeciesBlueprint creates independent randomized fat, giant, winged & armored enemy species without copying player parts', () => {
  const factionIds = ['neutral_trade', 'aggressive_raider', 'forest_hunters', 'iron_bastion'] as const;
  const roles = ['guardian', 'archer', 'infantry'] as const;
  const seenArchetypes = new Set<string>();
  const tribeSignatures = new Set<string>();

  for (const fid of factionIds) {
    let tribeSig = '';
    for (let wi = 0; wi < 8; wi++) {
      const bp = generateFactionSpeciesBlueprint({
        worldSeed: 424242,
        factionId: fid,
        eraIndex: 2,
        role: roles[wi % roles.length],
        warriorIndex: wi,
        isCommander: wi === 0,
      });
      seenArchetypes.add(bp.archetype);
      if (wi === 0) tribeSig = `${bp.palette.primary}:${bp.palette.pattern}:${bp.parts.map((p) => p.partId).join(',')}`;
      assert.ok(bp.parts.length >= 6, 'Enemy creature must have complete anatomical parts');
      for (const p of bp.parts) {
        assert.ok(PARTS_BY_ID[p.partId], `Invalid generated partId ${p.partId}`);
      }
      if (bp.archetype === 'winged_flier') {
        assert.equal(bp.hasWings, true);
        assert.ok(bp.flightAltitude >= 2.5);
        assert.ok(bp.parts.some((p) => p.slot === 'wings'));
      }
      if (bp.archetype === 'fat_brute') {
        const body = bp.parts.find((p) => p.slot === 'body');
        assert.ok(body && (body.width ?? 1) >= 1.45, 'Fat brute should have wide body girth');
        assert.ok(bp.hpMult > 1.3);
      }
      if (bp.archetype === 'tall_giant') {
        assert.ok(bp.scaleMult >= 1.25, 'Tall giant should have towering scale');
      }
    }
    tribeSignatures.add(tribeSig);
  }

  // Diverse archetypes generated across tribes
  assert.ok(seenArchetypes.has('fat_brute'), 'Should generate fat_brute enemies');
  assert.ok(seenArchetypes.has('tall_giant'), 'Should generate tall_giant enemies');
  assert.ok(seenArchetypes.has('winged_flier'), 'Should generate winged_flier enemies');
  assert.ok(tribeSignatures.size >= 3, 'Each tribe should look visually distinct');

  // Different world seeds produce different species for the same faction
  const s1 = generateFactionSpeciesBlueprint({
    worldSeed: 1001,
    factionId: 'aggressive_raider',
    eraIndex: 1,
    role: 'infantry',
    warriorIndex: 0,
  });
  const s2 = generateFactionSpeciesBlueprint({
    worldSeed: 987654,
    factionId: 'aggressive_raider',
    eraIndex: 1,
    role: 'infantry',
    warriorIndex: 0,
  });
  assert.notEqual(
    `${s1.palette.primary}:${s1.parts.map((p) => p.partId).join(',')}`,
    `${s2.palette.primary}:${s2.parts.map((p) => p.partId).join(',')}`
  );
});

test('computeSafeFactionSpawnPos never spawns warriors inside circular wall rings across eras', () => {
  const campX = 110;
  const campZ = -60;
  for (const wallRadius of [11.5, 13.5, 15.5, 18.0, 21.0]) {
    for (let i = 0; i < 6; i++) {
      const inside = computeSafeFactionSpawnPos(campX, campZ, wallRadius, i, 6, false);
      const distIn = Math.hypot(inside.x - campX, inside.z - campZ);
      assert.ok(distIn <= wallRadius - 3.0, `Courtyard spawn dist ${distIn} too close to wall ${wallRadius}`);
      assert.ok(distIn >= 3.0, `Courtyard spawn dist ${distIn} too close to central hall`);

      const outside = computeSafeFactionSpawnPos(campX, campZ, wallRadius, i, 6, true);
      const distOut = Math.hypot(outside.x - campX, outside.z - campZ);
      assert.ok(distOut >= wallRadius + 3.5, `External spawn dist ${distOut} must clear wall ${wallRadius}`);
    }
  }
});

test('stepNpcUnstuck recovers stalled city warriors and resolveTargetSettlementBreachWaypoint routes through breaches', () => {
  const st = {
    stuckTimer: 0,
    lastCheckX: 102,
    lastCheckZ: 0,
    unstuckTimer: 0,
    unstuckDirX: -1,
    unstuckDirZ: 0,
    consecutiveStucks: 0,
  };
  // Stall inside own city trying to exit outside walls
  let res = stepNpcUnstuck(st, {
    posX: 102,
    posZ: 0.1,
    goalX: 50,
    goalZ: 0,
    intendedSpeed: 2.5,
    dt: 0.6,
    ownCampX: 100,
    ownCampZ: 0,
    ownWallRadius: 14,
  });
  assert.equal(res.overrideDirX, null);

  // Exceed 1.05s stalled -> triggers gate-aligned unstuck vector
  res = stepNpcUnstuck(st, {
    posX: 102.05,
    posZ: 0.1,
    goalX: 50,
    goalZ: 0,
    intendedSpeed: 2.5,
    dt: 0.6,
    ownCampX: 100,
    ownCampZ: 0,
    ownWallRadius: 14,
  });
  assert.ok(res.overrideDirX !== null && res.overrideDirX < -0.5, 'Unstuck should steer toward West Gate');
  assert.equal(res.teleportToOwnGateExit, false);

  // Advance past unstuck burst still trapped inside own walls -> second stall cleanly steps to outer West Gate lane
  st.unstuckTimer = 0;
  res = stepNpcUnstuck(st, {
    posX: 102.1,
    posZ: 0.1,
    goalX: 50,
    goalZ: 0,
    intendedSpeed: 2.5,
    dt: 1.2,
    ownCampX: 100,
    ownCampZ: 0,
    ownWallRadius: 14,
  });
  assert.equal(res.teleportToOwnGateExit, true);
  assert.ok(res.teleportX < 100 - 14 - 2.5);

  // Target settlement breach routing: routes ground attackers straight to destroyed wall segment, while winged fliers fly directly
  const walls = [
    {
      id: 'w1',
      ownerId: 'player',
      centerX: 0,
      centerZ: 14,
      halfWidth: 2,
      halfDepth: 0.6,
      yaw: 0,
      hp: 0,
      maxHp: 500,
      isGate: false,
      isOpen: false,
      destroyed: true,
    },
    {
      id: 'w2',
      ownerId: 'player',
      centerX: 14,
      centerZ: 0,
      halfWidth: 2,
      halfDepth: 0.6,
      yaw: 0,
      hp: 500,
      maxHp: 500,
      isGate: false,
      isOpen: false,
      destroyed: false,
    },
  ];
  const groundRoute = resolveTargetSettlementBreachWaypoint(18, 12, 0, 0, 0, 0, 14, walls, 'player', false);
  assert.equal(groundRoute.routing, true);
  assert.equal(groundRoute.x, 0);
  assert.equal(groundRoute.z, 14);

  const flierRoute = resolveTargetSettlementBreachWaypoint(18, 12, 0, 0, 0, 0, 14, walls, 'player', true);
  assert.equal(flierRoute.routing, false);
  assert.equal(flierRoute.x, 0);
  assert.equal(flierRoute.z, 0);
});

test('pickFactionGatherTarget picks real resource nodes strictly outside faction walls for ambushable patrols', () => {
  const candidates = [
    { index: 0, kind: 'wood' as const, x: 105, z: 0, available: true }, // inside wall (dist 5) -> skip
    { index: 1, kind: 'stone' as const, x: 132, z: 6, available: true }, // outside wall (dist ~32.5) -> valid
    { index: 2, kind: 'ore' as const, x: 145, z: -12, available: true }, // outside wall (dist ~46.5) -> valid
    { index: 3, kind: 'fruit' as const, x: 220, z: 0, available: true }, // too far (dist 120) -> skip
    { index: 4, kind: 'wood' as const, x: 125, z: 0, available: false }, // already collected -> skip
  ];
  const picked = pickFactionGatherTarget(100, 0, 14, candidates, 3);
  assert.ok(picked !== null);
  assert.ok(picked.index === 1 || picked.index === 2);
  const dist = Math.hypot(picked.x - 100, picked.z - 0);
  assert.ok(dist >= 19 && dist <= 78);
});

test('vehicles take 30 seconds to build initially, persist exact HP across stow/summon cycles, and require 30s rebuild only when destroyed', () => {
  assert.equal(VEHICLE_BUILD_DURATION_SEC, 30);
  let fleet = normalizeVehicleFleet(undefined);
  let resources = { wood: 50, stone: 40, ore: 30 };

  // 1. Insufficient resources blocks build without starting timer
  const poorAttempt = startVehicleBuild(fleet, 'mount_cart', { wood: 1, stone: 0, ore: 0 });
  assert.equal(poorAttempt.ok, false);
  assert.equal(poorAttempt.action, 'insufficient');
  assert.equal(poorAttempt.fleet.mount_cart?.buildingRemainingSec ?? 0, 0);

  // 2. Starting first build deducts resources and starts 30s countdown
  const startRes = startVehicleBuild(fleet, 'mount_cart', resources);
  assert.equal(startRes.ok, true);
  assert.equal(startRes.action, 'started');
  fleet = startRes.fleet;
  resources = startRes.resources;
  assert.equal(fleet.mount_cart?.crafted, false);
  assert.equal(fleet.mount_cart?.buildingRemainingSec, 30);
  assert.equal(resources.wood, 50 - VEHICLES_BY_ID.mount_cart.craftCost.wood);
  assert.equal(resources.stone, 40 - VEHICLES_BY_ID.mount_cart.craftCost.stone);

  // 3. Re-clicking while building reports remaining seconds without double-charging
  const dupClick = startVehicleBuild(fleet, 'mount_cart', resources);
  assert.equal(dupClick.ok, false);
  assert.equal(dupClick.action, 'building');
  assert.equal(dupClick.resources.wood, resources.wood);

  // 4. evaluateVehicleAccess reports live building progress
  const midTick = tickVehicleBuilds(fleet, 12);
  assert.equal(midTick.changed, true);
  assert.deepEqual(midTick.completed, []);
  fleet = midTick.fleet;
  const midAccess = evaluateVehicleAccess(2, 16, fleet).find((v) => v.def.id === 'mount_cart')!;
  assert.equal(midAccess.building, true);
  assert.equal(Math.ceil(midAccess.buildingRemainingSec), 18);
  assert.equal(midAccess.crafted, false);

  // 5. Completing remaining 18s finishes build at full maxHp
  const doneTick = tickVehicleBuilds(fleet, 18.5);
  assert.equal(doneTick.changed, true);
  assert.deepEqual(doneTick.completed, ['mount_cart']);
  fleet = doneTick.fleet;
  assert.equal(fleet.mount_cart?.crafted, true);
  assert.equal(fleet.mount_cart?.hp, VEHICLES_BY_ID.mount_cart.maxHp);
  assert.equal(fleet.mount_cart?.buildingRemainingSec ?? 0, 0);

  // 6. Taking damage lowers HP; stowing and re-summoning preserves EXACT HP instantly (0s, 0 cost)
  const dmgRes = damageVehicleState(fleet, 'mount_cart', 60);
  assert.equal(dmgRes.destroyed, false);
  fleet = dmgRes.fleet;
  const damagedHp = fleet.mount_cart?.hp ?? 0;
  assert.ok(damagedHp > 0 && damagedHp < VEHICLES_BY_ID.mount_cart.maxHp);

  const resummon = startVehicleBuild(fleet, 'mount_cart', { wood: 0, stone: 0, ore: 0 });
  assert.equal(resummon.ok, true);
  assert.equal(resummon.action, 'ready');
  assert.equal(resummon.fleet.mount_cart?.hp, damagedHp, 'Re-summoning stowed vehicle must preserve exact remaining HP');

  // 7. Once destroyed (hp === 0), vehicle must be rebuilt for 30s again
  const killRes = damageVehicleState(fleet, 'mount_cart', 999);
  assert.equal(killRes.destroyed, true);
  fleet = killRes.fleet;
  assert.equal(fleet.mount_cart?.hp, 0);

  const rebuildRes = startVehicleBuild(fleet, 'mount_cart', { wood: 50, stone: 50, ore: 50 });
  assert.equal(rebuildRes.ok, true);
  assert.equal(rebuildRes.action, 'started');
  assert.equal(rebuildRes.fleet.mount_cart?.buildingRemainingSec, 30);
  assert.equal(rebuildRes.fleet.mount_cart?.crafted, false);
});

test('V key quick-toggles chosen vehicle (summon/stow) and opens switcher modal only on first choice, destruction, or via Alt', () => {
  const readyFleet = {
    mount_cart: { crafted: true, hp: 142 },
    raft_boat: { crafted: true, hp: 110 },
  };

  // 1. No chosen vehicle yet -> V opens selection modal
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: false,
      activeVehicleId: null,
      selectedVehicleId: null,
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'open_modal' }
  );

  // 2. Modal already open -> V closes modal
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: true,
      altHeldOrCursorFree: false,
      activeVehicleId: null,
      selectedVehicleId: 'mount_cart',
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'close_modal' }
  );

  // 3. Chosen vehicle is stowed & ready -> V immediately summons it without modal
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: false,
      activeVehicleId: null,
      selectedVehicleId: 'mount_cart',
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'summon', vehicleId: 'mount_cart' }
  );

  // 4. Currently riding vehicle -> V immediately stows/dismounts it without modal
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: false,
      activeVehicleId: 'mount_cart',
      selectedVehicleId: 'mount_cart',
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'dismount', vehicleId: 'mount_cart' }
  );

  // 5. Alt held or free-cursor mode active (even when riding or with chosen vehicle!) -> opens modal to pick another vehicle
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: true,
      activeVehicleId: 'mount_cart',
      selectedVehicleId: 'mount_cart',
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'open_modal' }
  );
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: true,
      activeVehicleId: null,
      selectedVehicleId: 'mount_cart',
      fleet: readyFleet,
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'open_modal' }
  );

  // 6. Chosen vehicle is currently under 30s build -> shows live countdown notice without interrupting view
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: false,
      activeVehicleId: null,
      selectedVehicleId: 'mount_cart',
      fleet: { mount_cart: { crafted: false, hp: 0, buildingRemainingSec: 17.2 } },
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'building_notice', vehicleId: 'mount_cart', remainingSec: 18 }
  );

  // 7. Chosen vehicle was destroyed (hp === 0) -> V opens modal so player can rebuild or pick another
  assert.deepEqual(
    resolveVehicleKeyAction({
      modalOpen: false,
      altHeldOrCursorFree: false,
      activeVehicleId: null,
      selectedVehicleId: 'mount_cart',
      fleet: { mount_cart: { crafted: true, hp: 0 } },
      eraIndex: 3,
      intellect: 10,
    }),
    { action: 'open_modal' }
  );
});

test('Boss AI 2.0 transitions to Phase 2 enrage at <= 55% HP and executes dodgeable Shockwave Ring and 3-Zone Barrage skills', () => {
  const boss = createInitialBossState(BOSS_DEFINITIONS[0]);
  boss.provoked = true;
  boss.state = 'chase';
  assert.equal(boss.phase, 1);

  // Close target -> Phase 1 triggers jump-dodgeable Shockwave Ring!
  boss.skillCooldown = 0;
  boss.lastSkill = 'boulder';
  const shockStart = stepBossAI(boss, 0.1, boss.x + 6, boss.z, true);
  assert.equal(shockStart.telegraphStarted, 'shockwave');
  assert.equal(boss.state, 'telegraph_shockwave');

  // Jump-dodge helper lets airborne players clear the ground shockwave
  assert.equal(isJumpDodgingShockwave(0.3), false);
  assert.equal(isJumpDodgingShockwave(1.4), true);

  // Completing shockwave telegraph fires shockwaveImpact
  const shockHit = stepBossAI(boss, boss.stateDuration + 0.05, boss.x + 6, boss.z, true);
  assert.ok(shockHit.shockwaveImpact);
  assert.equal(shockHit.shockwaveImpact!.radius, boss.shockwaveRadius);
  assert.ok(shockHit.shockwaveImpact!.damage > 0);
  assert.equal(boss.state, 'chase');

  // Drop boss HP to 50% -> enters Phase 2 Enrage and unlocks 3-zone Triple Barrage!
  boss.hp = Math.round(boss.maxHp * (BOSS_PHASE2_HP_THRESHOLD - 0.05));
  boss.skillCooldown = 0;
  boss.lastSkill = 'shockwave';
  boss.skillCycleIndex = 0;
  const phase2Res = stepBossAI(boss, 0.1, boss.x + 15, boss.z, true);
  assert.equal(phase2Res.phaseChanged, 2);
  assert.equal(boss.phase, 2);
  assert.equal(phase2Res.telegraphStarted, 'barrage');
  assert.equal(boss.state, 'telegraph_barrage');
  assert.equal(boss.barragePoints.length, 3);

  const barrageHit = stepBossAI(boss, boss.stateDuration + 0.05, boss.x + 15, boss.z, true);
  assert.ok(barrageHit.barrageImpact);
  assert.equal(barrageHit.barrageImpact!.points.length, 3);
  assert.equal(boss.barragePoints.length, 0);

  // Skill selector varies across skills without repeating immediately
  const nextSkill = selectNextBossSkill({ phase: 2, lastSkill: 'barrage', skillCycleIndex: 1, shockwaveRadius: 10 }, 16);
  assert.notEqual(nextSkill, 'barrage');
});

test('Tactical raid variants rotate across Siege Breach, Flank Ambush, Archer Volley, and Warlord Assault with distinct combat bonuses', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const t = selectRaidTactic('aggressive_raider', 2, i);
    seen.add(t.kind);
  }
  assert.equal(seen.size, 4, 'All 4 raid tactics must rotate cleanly');

  // Era 0 first raid avoids Warlord Assault so new players aren't overwhelmed immediately
  const era0First = selectRaidTactic('iron_bastion', 0, 0);
  assert.notEqual(era0First.kind, 'warlord_assault');

  // Siege Breach hits walls harder; Flank Ambush runs faster; Warlord Assault spawns a Captain!
  assert.ok(RAID_TACTICS_CATALOG.siege_breach.wallDamageMult >= 1.5);
  assert.ok(RAID_TACTICS_CATALOG.flank_ambush.speedMult >= 1.15);
  assert.ok(RAID_TACTICS_CATALOG.flank_ambush.flankSpreadRad >= 0.6);
  assert.equal(RAID_TACTICS_CATALOG.warlord_assault.hasCaptain, true);
  assert.ok(RAID_TACTICS_CATALOG.warlord_assault.captainHpMult >= 1.5);
  assert.equal(getRaiderRoleForTactic(RAID_TACTICS_CATALOG.archer_volley, 0), 'archer');
});

test('Dynamic random world events spawn outside all settlements, scale rewards by era, enforce guardian/channel rules, and expire cleanly', () => {
  // All world event anchors stay strictly outside all 5 settlement pads
  for (const anchor of WORLD_EVENT_ANCHORS) {
    for (const pad of SETTLEMENT_PADS) {
      const d = Math.hypot(anchor.x - pad.x, anchor.z - pad.z);
      assert.ok(d >= 26, `Event anchor (${anchor.x},${anchor.z}) too close to pad (${pad.x},${pad.z}) (dist=${d})`);
    }
  }

  // Event picker never repeats the exact same event back-to-back
  for (const roll of [0, 0.33, 0.66, 0.99]) {
    assert.notEqual(pickNextWorldEventKind('meteor_relic', roll), 'meteor_relic');
  }

  // Era scaling increases DNA & resource rewards
  const e0 = createWorldEvent('meteor_relic', 0, 1, 0);
  const e4 = createWorldEvent('meteor_relic', 4, 2, 0);
  assert.ok(e4.dnaReward > e0.dnaReward * 1.8);
  assert.ok(e4.resourceReward.ore > e0.resourceReward.ore);

  // Meteor relic is blocked while guardians are alive, then completes smoothly when guardians are cleared!
  const blocked = tickWorldEvent(e0, 1.5, 3.0, 2);
  assert.equal(blocked.blockedByGuardians, true);
  assert.equal(e0.progress, 0);

  const channeling = tickWorldEvent(e0, 1.25, 3.0, 0);
  assert.equal(channeling.isChanneling, true);
  assert.ok(e0.progress > 0.4 && e0.progress < 1);

  const done = tickWorldEvent(e0, 2.0, 3.0, 0);
  assert.equal(done.completedNow, true);
  assert.equal(e0.completed, true);

  // Ancient Obelisk channels slower while guardians alive, faster when clear
  const obelisk = createWorldEvent('ancient_obelisk', 2, 3, 2);
  tickWorldEvent(obelisk, 2.0, 4.0, 2);
  const contestedProg = obelisk.progress;
  assert.ok(contestedProg > 0 && contestedProg < 0.2);

  // Alpha Hunt completes when alpha beast is defeated
  const alpha = createWorldEvent('alpha_hunt', 1, 4, 1);
  assert.equal(tickWorldEvent(alpha, 1.0, 4.0, 1, false).completedNow, false);
  assert.equal(tickWorldEvent(alpha, 0.1, 4.0, 0, true).completedNow, true);

  // Expiry triggers cleanly when remainingSec hits 0
  const expiring = createWorldEvent('golden_caravan', 0, 5, 3);
  const expRes = tickWorldEvent(expiring, expiring.totalDurationSec + 1, 80, 2);
  assert.equal(expRes.expiredNow, true);
  assert.equal(expiring.expired, true);
});

test('warrior classes have Russian descriptions, distinct sizes & speeds, Commander is largest, and gatherers carry 10 vs 5', () => {
  assert.equal(ALL_SQUAD_CLASSES.length, 5);
  for (const role of ALL_SQUAD_CLASSES) {
    const p = getSquadClassProfile(role);
    assert.ok(p.label.length >= 3, `${role} must have label`);
    assert.ok(p.description.length >= 25, `${role} must have descriptive Russian summary`);
    assert.ok(p.sizeTag.length >= 4, `${role} must have sizeTag`);
    assert.ok(p.growthSummary.length >= 10, `${role} must have growthSummary`);
  }

  // Size ordering: Gatherer < Archer < Infantry < Guardian < Commander (Commander strictly largest of all!)
  const gScale = getSquadClassScale('gatherer', false);
  const aScale = getSquadClassScale('archer', false);
  const fScale = getSquadClassScale('flier', false);
  const iScale = getSquadClassScale('infantry', false);
  const grdScale = getSquadClassScale('guardian', false);
  assert.ok(gScale < aScale, `gatherer (${gScale}) must be smaller than archer (${aScale})`);
  assert.ok(aScale < iScale, `archer (${aScale}) must be smaller than infantry (${iScale})`);
  assert.ok(fScale < iScale, `flier (${fScale}) must be smaller than infantry (${iScale})`);
  assert.ok(iScale < grdScale, `infantry (${iScale}) must be smaller than guardian (${grdScale})`);
  for (const role of ALL_SQUAD_CLASSES) {
    const cmdScale = getSquadClassScale(role, true);
    assert.ok(cmdScale > grdScale, `Commander (${role}: ${cmdScale}) must be strictly larger than even guardian (${grdScale})`);
    assert.ok(cmdScale >= 1.38, `Commander scale (${cmdScale}) must be >= 1.38`);
  }

  // Speed ordering: Gatherer fastest; Archer faster than Infantry; Guardian slowest
  assert.ok(SQUAD_CLASS_PROFILES.gatherer.speedMult > SQUAD_CLASS_PROFILES.archer.speedMult);
  assert.ok(SQUAD_CLASS_PROFILES.archer.speedMult > SQUAD_CLASS_PROFILES.infantry.speedMult);
  assert.ok(SQUAD_CLASS_PROFILES.infantry.speedMult > SQUAD_CLASS_PROFILES.guardian.speedMult);

  // Backpack capacities: Gatherer carries 10; everyone else carries 5
  assert.equal(getAllyCarryCapacity('gatherer'), 10);
  assert.equal(getAllyCarryCapacity('archer'), 5);
  assert.equal(getAllyCarryCapacity('infantry'), 5);
  assert.equal(getAllyCarryCapacity('guardian'), 5);
  assert.equal(getAllyCarryCapacity('flier'), 5);
});

test('warrior classes have unique base stats & per-level growth, and Flier is an expensive continuously-flying ranged class', () => {
  const archer8 = computeAllyStats('archer', 8, 2);
  const infantry8 = computeAllyStats('infantry', 8, 2);
  const guardian8 = computeAllyStats('guardian', 8, 2);
  const gatherer8 = computeAllyStats('gatherer', 8, 2);
  const flier8 = computeAllyStats('flier', 8, 2);
  const cmdInfantry8 = computeAllyStats('infantry', 8, 2, { isCommander: true });

  // Distinct role stat identities at Level 8:
  assert.ok(archer8.agility > infantry8.agility * 1.8, 'Archer must grow much higher agility than Infantry');
  assert.ok(infantry8.strength > archer8.strength * 1.5, 'Infantry must grow much higher strength than Archer');
  assert.ok(guardian8.armor > infantry8.armor && guardian8.endurance > infantry8.endurance, 'Guardian must lead armor & endurance');
  assert.ok(gatherer8.gatherPower > infantry8.gatherPower * 2, 'Gatherer must lead gatherPower');
  assert.ok(flier8.agility > archer8.agility, 'Flier must have top agility');
  assert.ok(cmdInfantry8.strength > infantry8.strength && cmdInfantry8.endurance > infantry8.endurance, 'Commander gets +35% stats');

  // Armor mitigation & agility attack cooldown reflect class stats
  assert.ok(computeAllyArmorMitigation(guardian8.armor) < computeAllyArmorMitigation(gatherer8.armor));
  assert.ok(computeAllyAttackCooldownMult('archer', 8) < computeAllyAttackCooldownMult('infantry', 8));
  assert.ok(computeAllyAttackCooldownMult('flier', 8) < computeAllyAttackCooldownMult('guardian', 8));

  // Class-specific melee vs ranged damage scaling
  assert.ok(
    computeAllyDamageBonusMult(8, 0, false, 'infantry', 'melee') >
      computeAllyDamageBonusMult(8, 0, false, 'archer', 'melee')
  );
  assert.ok(
    computeAllyDamageBonusMult(8, 0, false, 'archer', 'ranged') >
      computeAllyDamageBonusMult(8, 0, false, 'infantry', 'ranged')
  );

  // Flier class properties & higher cost
  const flierMult = getSquadClassMultipliers('flier');
  assert.equal(flierMult.isFlying, true);
  assert.ok(flierMult.flightAltitude >= 2.5);
  assert.equal(flierMult.prefersRanged, true);

  for (const era of [1, 3, 5] as const) {
    const flierCost = getSquadRecruitCost('flier', era);
    for (const other of ['gatherer', 'archer', 'infantry', 'guardian'] as const) {
      const otherCost = getSquadRecruitCost(other, era);
      assert.ok(flierCost.dna > otherCost.dna, `Flier DNA cost at era ${era} must exceed ${other}`);
      assert.ok(flierCost.wood > otherCost.wood, `Flier wood cost at era ${era} must exceed ${other}`);
    }
  }
});

test('Era 5 (Наше время) & Era 6 (Будущее) swap visuals/gear cleanly while keeping 6th stage + 6th substage progression', () => {
  assert.equal(ERAS_CATALOG.length, 7);
  const era5 = getEraDefinition(5);
  const era6 = getEraDefinition(6);
  assert.equal(era5.index, 5);
  assert.equal(era6.index, 6);
  assert.ok(era5.name.includes('Наше время'), `Expected Era 5 name to include Наше время, got ${era5.name}`);
  assert.ok(era6.name.includes('Будущее'), `Expected Era 6 name to include Будущее, got ${era6.name}`);

  // Progression continues past 5★ -> 6 -> 6★ -> max
  const from5Star = canAdvanceEra(5, 99, 99, { wood: 999, stone: 999, ore: 999 }, 5000, {
    subStage: 1,
    squadCount: 6,
    physique: 50,
    leadership: 50,
    agility: 50,
  });
  assert.equal(from5Star.nextEra?.index, 6);
  assert.equal(from5Star.actionKind, 'next_era');
  assert.equal(from5Star.pathOptions.length, 5);

  const from6Base = canAdvanceEra(6, 99, 99, { wood: 999, stone: 999, ore: 999 }, 5000, {
    subStage: 0,
    squadCount: 6,
    physique: 50,
    leadership: 50,
    agility: 50,
  });
  assert.equal(from6Base.nextEra?.index, 6);
  assert.equal(from6Base.actionKind, 'substage');
  assert.equal(from6Base.pathOptions.length, 5);

  const at6Star = canAdvanceEra(6, 99, 99, { wood: 999, stone: 999, ore: 999 }, 5000, {
    subStage: 1,
    squadCount: 6,
    physique: 50,
    leadership: 50,
    agility: 50,
  });
  assert.equal(at6Star.nextEra, null);
  assert.equal(at6Star.canAdvance, false);
  assert.equal(at6Star.actionKind, 'max');
  assert.equal(getEraTransitionDurationSeconds(6, 'next_era'), 210);
  assert.equal(getMaxInternalOrgansForEra(6), 5);

  // Era 5 (Наше время) weapons & Era 6 (Будущее) weapons
  const knife = WEAPONS_BY_ID['melee_tactical_knife'];
  const sniper = WEAPONS_BY_ID['ranged_sniper'];
  const blade = WEAPONS_BY_ID['melee_energy_blade'];
  const plasma = WEAPONS_BY_ID['ranged_plasma'];
  assert.ok(knife && knife.category === 'melee' && knife.eraRequired === 5);
  assert.ok(sniper && sniper.category === 'ranged' && sniper.eraRequired === 5);
  assert.ok(blade && blade.category === 'melee' && blade.eraRequired === 6);
  assert.ok(plasma && plasma.category === 'ranged' && plasma.eraRequired === 6);
  assert.ok(blade.damage > knife.damage);
  assert.ok(plasma.damage > sniper.damage);
  assert.ok(sniper.range >= 32);
  assert.equal(getAmmoTypeForWeapon('ranged_sniper'), 'bullets');
  assert.ok(getProjectileGravityForWeapon('ranged_sniper') <= 0.15);

  // Tinted Sunglasses part gated to Era 5 (Наше время)
  const shades = PARTS_BY_ID['eyes_sunglasses'];
  assert.ok(shades && shades.slot === 'eyes' && shades.eraRequired === 5);
  assert.equal(isPartEraLocked(shades, 4), true);
  assert.equal(isPartEraLocked(shades, 5), false);

  // Modern Tank & Modern Speedboat in Era 5, Hover Glider in Era 6 (Future)
  const tank = VEHICLES_BY_ID['modern_tank'];
  const boat = VEHICLES_BY_ID['modern_boat'];
  const hover = VEHICLES_BY_ID['hover_glider'];
  assert.ok(tank && tank.requiredEra === 5 && tank.domain === 'land');
  assert.ok(boat && boat.requiredEra === 5 && boat.domain === 'water');
  assert.ok(hover && hover.requiredEra === 6 && hover.domain === 'hover');
  assert.ok(tank.maxHp >= 700 && tank.armorBonus >= 20);
  assert.ok(boat.baseSpeed >= 15 && boat.maxHp >= 350);

  // 30s build timer & HP persistence work seamlessly for Era 6 vehicles
  let fleet = normalizeVehicleFleet(undefined);
  const started = startVehicleBuild(fleet, 'modern_tank', { wood: 300, stone: 300, ore: 300 });
  assert.equal(started.ok, true);
  assert.equal(started.action, 'started');
  fleet = started.fleet;
  const done = tickVehicleBuilds(fleet, VEHICLE_BUILD_DURATION_SEC + 1);
  assert.ok(done.completed.includes('modern_tank'));
  const damaged = damageVehicleState(done.fleet, 'modern_tank', 120);
  const tankHpAfter = damaged.fleet.modern_tank?.hp ?? 0;
  assert.ok(tankHpAfter < tank.maxHp && tankHpAfter > tank.maxHp - 120, `Tank armor should mitigate 120 dmg (got HP ${tankHpAfter}/${tank.maxHp})`);
  assert.equal(damaged.destroyed, false);
});

test('Era 6 Modern Metropolis is the largest city in progression with widest perimeter, tallest walls, and highest HQ HP', () => {
  const era5Base = getSettlementRingSpec(5, 0);
  const era5Spec = getSettlementRingSpec(5, 1);
  const era6Base = getSettlementRingSpec(6, 0);
  const era6Star = getSettlementRingSpec(6, 1);

  assert.ok(era6Base.wallRadius > era5Spec.wallRadius, `Era 6 wallRadius (${era6Base.wallRadius}) must exceed Era 5 (${era5Spec.wallRadius})`);
  assert.ok(era6Base.wallRadius >= 24, `Era 6 wallRadius should be >= 24, got ${era6Base.wallRadius}`);
  assert.ok(era6Base.wallHeight > era5Base.wallHeight);
  assert.ok(era6Star.wallHeight > era5Spec.wallHeight);
  assert.ok(era6Base.defensePositions > era5Spec.defensePositions);
  assert.ok(era6Star.wallHp > era5Spec.wallHp);
  assert.ok(computeMainBuildingMaxHp(6, 0) > computeMainBuildingMaxHp(5, 1));
  assert.ok(computeMainBuildingMaxHp(6, 1) > computeMainBuildingMaxHp(6, 0));

  // Wide West Gate layout works cleanly on Era 6 ring
  const layout = computeCircularRingLayout(era6Base.wallRadius, era6Base.segmentCount, era6Base.wallDepth);
  assert.ok(layout.gateWidth >= 6.5, `Era 6 gate width should be >= 6.5m, got ${layout.gateWidth.toFixed(2)}`);
});

test('Alpha Hunt event boss is dramatically stronger across every era with armor, poison, large scale, and pack escorts', () => {
  const alphaEra0 = computeAlphaBeastStats(0);
  const alphaEra3 = computeAlphaBeastStats(3);
  const alphaEra6 = computeAlphaBeastStats(6);

  // Much stronger than old 255 HP / 17 dmg version
  assert.ok(alphaEra0.maxHp >= 750, `Era 0 Alpha HP (${alphaEra0.maxHp}) must be >= 750`);
  assert.ok(alphaEra0.damage >= 35, `Era 0 Alpha damage (${alphaEra0.damage}) must be >= 35`);
  assert.ok(alphaEra0.armor >= 14, `Era 0 Alpha armor (${alphaEra0.armor}) must be >= 14`);
  assert.ok(alphaEra0.baseScale >= 2.1, `Alpha baseScale (${alphaEra0.baseScale}) must be >= 2.1`);
  assert.equal(alphaEra0.appliesPoison, true);
  assert.equal(alphaEra0.escortCount, 2);

  // Steep scaling through mid & late eras
  assert.ok(alphaEra3.maxHp > alphaEra0.maxHp * 2.0);
  assert.ok(alphaEra6.maxHp >= 2700, `Era 6 Alpha HP (${alphaEra6.maxHp}) must be >= 2700`);
  assert.ok(alphaEra6.damage > alphaEra3.damage && alphaEra3.damage > alphaEra0.damage);
  assert.ok(alphaEra6.armor > alphaEra0.armor);
});

test('all 4 world events have clear Russian descriptions and Golden Caravan moves smoothly along an open route with 20s capture', () => {
  const kinds = ['meteor_relic', 'golden_caravan', 'alpha_hunt', 'ancient_obelisk'] as const;
  for (const kind of kinds) {
    const ev = createWorldEvent(kind, 3, 1, 0);
    assert.ok(ev.title.length >= 4);
    assert.ok(ev.description.length >= 25, `${kind} must have a clear Russian description`);
  }

  // Golden Caravan configuration: 20s capture, generous follow radius, route clear of all 5 settlement pads
  assert.equal(CARAVAN_CAPTURE_SECONDS, 20.0);
  assert.ok(CARAVAN_INTERACT_RADIUS >= 11.0);
  assert.ok(CARAVAN_ROUTE_WAYPOINTS.length >= 5);
  for (const wp of CARAVAN_ROUTE_WAYPOINTS) {
    for (const pad of SETTLEMENT_PADS) {
      const dist = Math.hypot(wp.x - pad.x, wp.z - pad.z);
      assert.ok(
        dist >= 30,
        `Caravan waypoint (${wp.x}, ${wp.z}) too close to settlement pad (${pad.x}, ${pad.z}) (${dist.toFixed(1)}m)`
      );
    }
  }

  // Caravan rolls along its route, rotates yaw, spins wheels, and slows slightly when player walks alongside
  const caravan = createWorldEvent('golden_caravan', 4, 2, 0);
  assert.equal(caravan.channelSec, 20.0);
  assert.equal(caravan.interactRadius, CARAVAN_INTERACT_RADIUS);
  const startX = caravan.x;
  const startZ = caravan.z;

  const moveFree = stepCaravanMovement(caravan, 2.0, false);
  const distFree = Math.hypot(caravan.x - startX, caravan.z - startZ);
  assert.ok(distFree >= 6.0 && moveFree.movedDist >= 6.0, `Expected caravan to roll >= 6m in 2s, moved ${distFree.toFixed(2)}m`);
  assert.ok(caravan.wheelPhase > 0);
  assert.ok(Number.isFinite(caravan.yaw));

  const midX = caravan.x;
  const midZ = caravan.z;
  stepCaravanMovement(caravan, 2.0, true);
  const distInZone = Math.hypot(caravan.x - midX, caravan.z - midZ);
  assert.ok(distInZone > 3.0 && distInZone < distFree, 'Caravan should keep moving smoothly while slightly slower when contested');

  // Capture progress: 45% rate while guards alive, 100% rate (20s total) when guards cleared, gentle decay when leaving
  const capEv = createWorldEvent('golden_caravan', 4, 3, 1);
  tickWorldEvent(capEv, 4.0, 5.0, 2); // 2 guards alive -> +4 * 0.45 = 1.8s / 20s = 0.09
  assert.ok(capEv.progress > 0.07 && capEv.progress < 0.12, `Expected ~9% progress with guards alive, got ${capEv.progress}`);

  // Walking away gently decays progress
  const beforeDecay = capEv.progress;
  tickWorldEvent(capEv, 2.0, 30.0, 2);
  assert.ok(capEv.progress < beforeDecay && capEv.progress > 0);

  // With guards cleared, 20s inside the moving zone completes capture
  const cleanEv = createWorldEvent('golden_caravan', 4, 4, 2);
  assert.equal(tickWorldEvent(cleanEv, 10.0, 6.0, 0).completedNow, false);
  assert.ok(Math.abs(cleanEv.progress - 0.5) < 0.02);
  assert.equal(tickWorldEvent(cleanEv, 10.2, 6.0, 0).completedNow, true);
  assert.equal(cleanEv.completed, true);
});

test('Multi-slot Armor+ scales 1/2/3 by Era, persists all 3 armors in DNA, and includes 2 late-era armors', () => {
  // Slot limits: Eras 0-2 -> 1, Eras 3-4 -> 2, Eras 5-6 -> 3
  assert.equal(getMaxSpecialSlotsForEra(0), 1);
  assert.equal(getMaxSpecialSlotsForEra(1), 1);
  assert.equal(getMaxSpecialSlotsForEra(2), 1);
  assert.equal(getMaxSpecialSlotsForEra(3), 2);
  assert.equal(getMaxSpecialSlotsForEra(4), 2);
  assert.equal(getMaxSpecialSlotsForEra(5), 3);
  assert.equal(getMaxSpecialSlotsForEra(6), 3);

  // Two new late-era armors after Era 3 exist with strong stats
  const knight = PARTS_BY_ID['special_knight_plate'];
  const vest = PARTS_BY_ID['special_tactical_vest'];
  assert.ok(knight && knight.slot === 'special' && knight.eraRequired === 4);
  assert.ok(vest && vest.slot === 'special' && vest.eraRequired === 5);
  assert.ok((knight.modifiers.armor ?? 0) >= 24 && (knight.modifiers.blockBonus ?? 0) >= 0.3);
  assert.ok((vest.modifiers.armor ?? 0) >= 28 && (vest.modifiers.rangedBase ?? 0) >= 10);

  const shell = PARTS_BY_ID['special_shell_armor'];
  const horns = PARTS_BY_ID['special_ram_horns'];
  const jetpack = PARTS_BY_ID['special_jetpack'];
  assert.ok(shell && horns && jetpack);

  // Era 2 (max 1): equipping a 2nd replaces the 1st cleanly
  const baseParts = createPresetSave('amphibian').parts.filter((p) => p.slot !== 'special');
  let res = toggleSpecialPart(baseParts, shell, 2);
  assert.equal(res.action, 'equipped');
  assert.equal(res.parts.filter((p) => p.slot === 'special').length, 1);
  res = toggleSpecialPart(res.parts, horns, 2);
  assert.equal(res.action, 'replaced');
  assert.deepEqual(
    res.parts.filter((p) => p.slot === 'special').map((p) => p.partId),
    ['special_ram_horns']
  );

  // Era 4 (max 2): equips 2 simultaneously, blocks 3rd with at_limit, unequips on re-click
  res = toggleSpecialPart(res.parts, knight, 4);
  assert.equal(res.action, 'equipped');
  assert.equal(res.parts.filter((p) => p.slot === 'special').length, 2);
  const blocked = toggleSpecialPart(res.parts, shell, 4);
  assert.equal(blocked.action, 'at_limit');
  assert.equal(blocked.parts.filter((p) => p.slot === 'special').length, 2);

  // Era 6 (max 3): equips 3 armors simultaneously and stacks stats + survives DNA serialization!
  const third = toggleSpecialPart(res.parts, vest, 6);
  assert.equal(third.action, 'equipped');
  const threeSpecialIds = third.parts.filter((p) => p.slot === 'special').map((p) => p.partId);
  assert.deepEqual(threeSpecialIds, ['special_ram_horns', 'special_knight_plate', 'special_tactical_vest']);

  const stats0 = computeCreatureStats(baseParts, 'omnivore');
  const stats3 = computeCreatureStats(third.parts, 'omnivore');
  assert.ok(
    stats3.derived.armor >= stats0.derived.armor + 55,
    `Expected 3 stacked armors to boost armor by >=55, got ${stats0.derived.armor} -> ${stats3.derived.armor}`
  );
  assert.ok(stats3.derived.rangedBaseDamage > stats0.derived.rangedBaseDamage);

  // DNA save/load preserves all 3 distinct special armors
  const save6 = { ...createPresetSave('amphibian'), eraIndex: 6 as const, parts: third.parts };
  const parsed = parseSporeAnalogDna(exportSaveAsJson(save6));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(
      parsed.data.parts.filter((p) => p.slot === 'special').map((p) => p.partId),
      threeSpecialIds
    );
  }

  // Clicking an already-equipped armor unequips it cleanly
  const unequipped = toggleSpecialPart(third.parts, knight, 6);
  assert.equal(unequipped.action, 'unequipped');
  assert.deepEqual(
    unequipped.parts.filter((p) => p.slot === 'special').map((p) => p.partId),
    ['special_ram_horns', 'special_tactical_vest']
  );
});

test('Tailless option (tail_none) is unlocked by default, grants agility/sprint/jump bonuses, and lowers mass', () => {
  const noTail = PARTS_BY_ID['tail_none'];
  assert.ok(noTail, 'tail_none must exist in PARTS_BY_ID');
  assert.equal(noTail.slot, 'tail');
  assert.equal(noTail.visualStyle, 'tail_none');
  assert.equal(noTail.unlockedByDefault, true);
  assert.equal(noTail.dnaCost, 0);
  assert.ok((noTail.modifiers.agility ?? 0) >= 4);
  assert.ok((noTail.modifiers.sprintEfficiency ?? 0) > 0);
  assert.ok((noTail.modifiers.jumpBonus ?? 0) > 0);

  const baseParts = createPresetSave('amphibian').parts;
  const tailedStats = computeCreatureStats(
    baseParts.map((p) => (p.slot === 'tail' ? { ...p, partId: 'tail_spiked_club' } : p)),
    'omnivore'
  );
  const taillessStats = computeCreatureStats(
    baseParts.map((p) => (p.slot === 'tail' ? { ...p, partId: 'tail_none' } : p)),
    'omnivore'
  );
  assert.ok(
    taillessStats.derived.mass < tailedStats.derived.mass,
    `Expected tailless build mass (${taillessStats.derived.mass}) < tailed mass (${tailedStats.derived.mass})`
  );
  assert.ok(taillessStats.derived.walkSpeed > tailedStats.derived.walkSpeed);
  assert.ok(taillessStats.derived.jumpForce > tailedStats.derived.jumpForce);
});

test('Enemy AI immediately retaliates on player/squad hit and follows strict Player/Squad > Gate > Main Hall priority', () => {
  const mkWall = (
    id: string,
    cx: number,
    cz: number,
    isGate: boolean,
    isMainHall: boolean,
    destroyed = false
  ): SolidWallCollider => ({
    id,
    ownerId: 'player',
    centerX: cx,
    centerZ: cz,
    halfWidth: isMainHall ? 3.5 : 2.2,
    halfDepth: isMainHall ? 3.5 : 0.7,
    yaw: 0,
    hp: destroyed ? 0 : 400,
    maxHp: 400,
    isGate,
    isMainHall,
    isStructure: false,
    isOpen: false,
    destroyed,
  });

  const sealedCityWalls = [
    mkWall('wall_n', 0, -14, false, false),
    mkWall('gate_w', -14, 0, true, false),
    mkWall('wall_s', 0, 14, false, false),
    mkWall('main_hall', 0, 0, false, true),
  ];

  // 1) Sniped from 48m away -> provoked enemy IMMEDIATELY targets player instead of ignoring or hitting gate!
  const provokedShot = resolveEnemyCombatPriority({
    posX: -20,
    posZ: 0,
    provokedTimer: 10.0,
    provokedTargetKind: 'player',
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: -68, z: 0, alive: true }],
    engageRadius: 26,
    siegeTargetOwnerId: 'player',
    walls: sealedCityWalls,
  });
  assert.equal(provokedShot.kind, 'player');
  assert.equal(provokedShot.targetId, 'player');

  // 2) Raider standing right beside the gate while squad ally is within combat range ALWAYS fights ally FIRST!
  const allyDefense = resolveEnemyCombatPriority({
    posX: -16,
    posZ: 0,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [
      { id: 'player', kind: 'player', x: 60, z: 60, alive: true },
      { id: 'ally_1', kind: 'ally', x: -10, z: 2, alive: true },
    ],
    engageRadius: 26,
    siegeTargetOwnerId: 'player',
    walls: sealedCityWalls,
  });
  assert.equal(allyDefense.kind, 'ally');
  assert.equal(allyDefense.targetId, 'ally_1');

  // 3) Raider approaching sealed city with NO defender in range targets the CITY GATE FIRST (even if side wall is closer!)
  const gatePriority = resolveEnemyCombatPriority({
    posX: -2,
    posZ: -20,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: 80, z: 80, alive: true }],
    engageRadius: 26,
    siegeTargetOwnerId: 'player',
    walls: sealedCityWalls,
  });
  assert.equal(gatePriority.kind, 'gate');
  assert.equal(gatePriority.targetId, 'gate_w');

  // 4) Once the Gate is destroyed, raider immediately targets the MAIN HALL to storm inside the city!
  const breachedCityWalls = sealedCityWalls.map((w) =>
    w.id === 'gate_w' ? { ...w, destroyed: true, hp: 0 } : w
  );
  const hallPriority = resolveEnemyCombatPriority({
    posX: -16,
    posZ: 0,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: 80, z: 80, alive: true }],
    engageRadius: 26,
    siegeTargetOwnerId: 'player',
    walls: breachedCityWalls,
  });
  assert.equal(hallPriority.kind, 'main_hall');
  assert.equal(hallPriority.targetId, 'main_hall');

  // 5) Even after gate is breached, if player/ally attacks them on the way to Main Hall, they immediately peel off to fight!
  const peelOff = resolveEnemyCombatPriority({
    posX: -10,
    posZ: 0,
    provokedTimer: 9.0,
    provokedTargetKind: 'ally',
    provokedAllyId: 'ally_2',
    defenders: [{ id: 'ally_2', kind: 'ally', x: -35, z: 0, alive: true }],
    engageRadius: 26,
    siegeTargetOwnerId: 'player',
    walls: breachedCityWalls,
  });
  assert.equal(peelOff.kind, 'ally');
  assert.equal(peelOff.targetId, 'ally_2');
});

test('Era 4-6 raids become progressively more active without being nonstop, and AI factions advance up to Era 6', () => {
  const c2 = computeRaidCadenceForEra(2, 2);
  const c3 = computeRaidCadenceForEra(3, 3);
  const c4 = computeRaidCadenceForEra(4, 4);
  const c5 = computeRaidCadenceForEra(5, 5);
  const c6 = computeRaidCadenceForEra(6, 6);

  assert.equal(c2.cooldownSec, 145);
  assert.equal(c3.cooldownSec, 145);
  assert.ok(c4.cooldownSec < c3.cooldownSec && c4.cooldownSec >= 60);
  assert.ok(c5.cooldownSec < c4.cooldownSec && c5.cooldownSec >= 60);
  assert.ok(c6.cooldownSec < c5.cooldownSec && c6.cooldownSec >= 60);

  assert.ok(c4.playerTargetChance > c3.playerTargetChance);
  assert.ok(c6.playerTargetChance >= c5.playerTargetChance);
  assert.ok(c4.maxRaiders >= 5 && c6.maxRaiders >= 6);

  // Verify tickFactionsAI schedules faster Era 6 raid cooldown and allows Era 6 faction progression
  const factions = createDefaultFactions().map((f, idx) =>
    idx === 0
      ? {
          ...f,
          relation: 'hostile' as const,
          eraIndex: 5 as const,
          eraSubStage: 1 as const,
          garrisonSize: 6,
          growthProgress: 99.5,
          raidCooldown: 0.5,
          isRaiding: false,
        }
      : f
  );
  const tickRes = tickFactionsAI(factions, 1.0, 6);
  const updatedF0 = tickRes.updated[0];
  assert.equal(updatedF0.eraIndex, 6, 'AI faction should be able to advance to Era 6');
  const raidEv = tickRes.events.find((e) => e.type === 'raid_launched' && e.factionId === updatedF0.id);
  assert.ok(raidEv, 'Hostile faction with expired raidCooldown should launch a raid');
  assert.ok(
    updatedF0.raidCooldown <= 75 && updatedF0.raidCooldown >= 60,
    `Expected Era 6 raid cooldown in 60..75s range, got ${updatedF0.raidCooldown}`
  );
});

test('Rebalance Part 1: all 13 Era 0-6 progression steps match exact resource and quest thresholds', () => {
  const expectedResources: Array<{ era: EraIndex; sub: 0 | 1; wood: number; stone: number; ore: number }> = [
    { era: 0, sub: 0, wood: 11, stone: 6, ore: 0 },
    { era: 0, sub: 1, wood: 16, stone: 9, ore: 2 },
    { era: 1, sub: 0, wood: 42, stone: 24, ore: 10 },
    { era: 1, sub: 1, wood: 54, stone: 30, ore: 16 },
    { era: 2, sub: 0, wood: 64, stone: 36, ore: 24 },
    { era: 2, sub: 1, wood: 76, stone: 44, ore: 34 },
    { era: 3, sub: 0, wood: 90, stone: 52, ore: 44 },
    { era: 3, sub: 1, wood: 105, stone: 60, ore: 60 },
    { era: 4, sub: 0, wood: 125, stone: 72, ore: 76 },
    { era: 4, sub: 1, wood: 150, stone: 86, ore: 98 },
    { era: 5, sub: 0, wood: 185, stone: 104, ore: 124 },
    { era: 5, sub: 1, wood: 200, stone: 118, ore: 140 },
    { era: 6, sub: 0, wood: 235, stone: 140, ore: 165 },
  ];

  for (const step of expectedResources) {
    const check = canAdvanceEra(step.era, 1, 1, { wood: 0, stone: 0, ore: 0 }, 0, {
      subStage: step.sub,
      squadCount: 0,
      physique: 1,
      leadership: 1,
      agility: 1,
    });
    assert.deepEqual(check.requiredResources, { wood: step.wood, stone: step.stone, ore: step.ore });
    assert.equal(check.requiredPathsCount, 3);
    assert.equal(check.pathOptions.length, 5);
  }
});

test('Rebalance Part 1: all 6 CoreStats grant late-game derived bonuses and feed squad/combat/XP formulas', () => {
  const base = createPresetSave('amphibian');
  const lowStats = computeCreatureStats(base.parts, base.diet, {
    physique: 0,
    agility: 0,
    stamina: 0,
    health: 0,
    intellect: 0,
    leadership: 0,
  });
  const highStats = computeCreatureStats(base.parts, base.diet, {
    physique: 20,
    agility: 30,
    stamina: 15,
    health: 20,
    intellect: 25,
    leadership: 25,
  });

  // Leadership -> squadXpMult (+5% per point above 4) & squadHpMult (+1.8% up to +45%)
  assert.ok(highStats.derived.squadXpMult > lowStats.derived.squadXpMult + 1.0);
  assert.ok(highStats.derived.squadHpMult > lowStats.derived.squadHpMult);
  assert.ok(highStats.derived.squadHpMult <= 1.45);

  // Intellect -> heroXpMult (+2% per point above 6, capped at +50%)
  assert.ok(highStats.derived.heroXpMult > lowStats.derived.heroXpMult);
  assert.ok(highStats.derived.heroXpMult <= 1.5);

  // Agility -> critChance (+0.6% per point above 10, capped at 25%) and x1.5 melee crit
  assert.ok(highStats.derived.critChance > lowStats.derived.critChance);
  assert.ok(highStats.derived.critChance <= 0.25);
  const skills = base.skills;
  const agiCrit = computeMeleeComboHit({
    comboStep: 1,
    derived: highStats.derived,
    skills,
    targetArmor: 0,
    rngValue: 0.01,
  });
  const nonCrit = computeMeleeComboHit({
    comboStep: 1,
    derived: highStats.derived,
    skills,
    targetArmor: 0,
    rngValue: 0.9,
  });
  assert.equal(agiCrit.isCrit, true);
  assert.ok(agiCrit.damage >= Math.round(nonCrit.damage * 1.45), 'Agility crit should deal ~1.5x damage');

  // Physique -> bonus armor; Health -> foodBenefitMult
  assert.ok(highStats.derived.armor >= lowStats.derived.armor + 6, 'High physique should add armor');
  assert.ok(highStats.derived.foodBenefitMult > lowStats.derived.foodBenefitMult + 0.2, 'High health should improve food efficiency');

  // Leadership multipliers wire into ally XP, ally HP, and City Guard HP
  assert.ok(
    computeEffectiveAllyXpGain(20, 1, 1, false, highStats.derived.squadXpMult) >
      computeEffectiveAllyXpGain(20, 1, 1, false, 1)
  );
  assert.ok(
    computeAllyMaxHp(10, 2, 'infantry', { leadershipHpMult: highStats.derived.squadHpMult }) >
      computeAllyMaxHp(10, 2, 'infantry', { leadershipHpMult: 1 })
  );
  assert.ok(
    computeCityGuardMaxHp(10, 2, highStats.derived.squadHpMult) >
      computeCityGuardMaxHp(10, 2, 1)
  );
});

test('Rebalance Part 1: soft effective gained levels and save compatibility for Lv 20 allies / Lv 30 Commander / Lv 20 guard', () => {
  assert.equal(computeSoftEffectiveGainedLevels(9), 9);
  assert.ok(Math.abs(computeSoftEffectiveGainedLevels(19) - 14.5) < 0.001);
  assert.ok(Math.abs(computeSoftEffectiveGainedLevels(29) - 18.0) < 0.001);

  const save = createPresetSave('amphibian');
  save.cityGuardLevel = 20;
  save.squad.members = [
    {
      id: 'cmd_30',
      name: 'Полководец',
      role: 'infantry',
      recruited: true,
      isCommander: true,
      level: 30,
      xp: 0,
      nextXp: 1200,
      hp: 800,
      maxHp: 800,
    },
    {
      id: 'ally_20',
      name: 'Боец',
      role: 'archer',
      recruited: true,
      level: 20,
      xp: 0,
      nextXp: 800,
      hp: 400,
      maxHp: 400,
    },
  ];
  const parsed = parseSporeAnalogDna(JSON.stringify(save));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data?.cityGuardLevel, 20);
  assert.equal(parsed.data?.squad.members[0].level, 30);
  assert.equal(parsed.data?.squad.members[1].level, 20);
});

test('15-minute (900s) raid grace period blocks AI raids on player cities while keeping bot-vs-bot raids and post-900s raids working', () => {
  assert.equal(PLAYER_RAID_GRACE_SECONDS, 900);

  const defaults = createDefaultFactions();
  const raider = defaults.find((f) => f.id === 'aggressive_raider');
  const bastion = defaults.find((f) => f.id === 'iron_bastion');
  assert.equal(raider?.raidCooldown, 900);
  assert.equal(bastion?.raidCooldown, 960);

  // Even if raidCooldown hits 0 early (e.g. legacy save), raids targeting 'player' are strictly blocked while worldElapsedSec < 900
  const readyToRaid = defaults.map((f) =>
    f.id === 'aggressive_raider' ? { ...f, raidCooldown: 0, isRaiding: false, garrisonSize: 4 } : f
  );
  const duringGracePlayerRoll = tickFactionsAI(readyToRaid, 1.0, 2, {
    raidTargetRoll: 0.9, // would target 'player'
    worldElapsedSec: 450,
  });
  assert.equal(
    duringGracePlayerRoll.events.some((e) => e.type === 'raid_launched' && e.targetId === 'player'),
    false,
    'AI factions must NOT raid player during first 900 seconds'
  );
  assert.equal(
    duringGracePlayerRoll.updated.find((f) => f.id === 'aggressive_raider')?.isRaiding,
    false
  );

  // During grace period, AI factions may still raid another non-human AI tribe (never a human-claimed co-op settlement)
  const duringGraceBotRoll = tickFactionsAI(readyToRaid, 1.0, 2, {
    raidTargetRoll: 0.05,
    worldElapsedSec: 450,
    playerControlledFactionIds: ['player', 'neutral_trade'],
  });
  const botRaid = duringGraceBotRoll.events.find((e) => e.type === 'raid_launched');
  if (botRaid) {
    assert.notEqual(botRaid.targetId, 'player');
    assert.notEqual(botRaid.targetId, 'neutral_trade');
  }

  // Once 15 minutes (900s) have elapsed, hostile AI factions resume raiding the player city normally
  const afterGrace = tickFactionsAI(readyToRaid, 1.0, 2, {
    raidTargetRoll: 0.9,
    worldElapsedSec: 900,
  });
  const playerRaid = afterGrace.events.find((e) => e.type === 'raid_launched' && e.targetId === 'player');
  assert.ok(playerRaid, 'Hostile AI faction should launch raid on player once worldElapsedSec >= 900');
});

test('wildPerimeterGuard blocks spawning and pushes both ground and flying wild mobs strictly outside player and co-op cities', () => {
  assert.equal(WILD_CITY_PERIMETER_BUFFER_M, 2.5);
  const zones = [
    { centerX: 36, centerZ: 4, radius: 10.5 },
    { centerX: 46, centerZ: 68, radius: 14.0 },
  ];

  // Point inside local player city & co-op teammate city detected accurately
  assert.equal(isPointInsidePlayerCity(36, 4, zones), true);
  assert.equal(isPointInsidePlayerCity(42, 4, zones), true);
  assert.equal(isPointInsidePlayerCity(46, 75, zones), true);
  assert.equal(isPointInsidePlayerCity(0, 0, zones), false);

  // Spawn clamping pushes interior spawn points outside perimeter + margin
  const clamped = clampWildSpawnOutsidePlayerCities(38, 4, zones, 3.0);
  assert.equal(clamped.moved, true);
  assert.ok(Math.hypot(clamped.x - 36, clamped.z - 4) >= 13.5);
  assert.equal(isPointInsidePlayerCity(clamped.x, clamped.z, zones), false);

  // Wild/flying mob crossing perimeter inward is pushed strictly outside along outward normal & velocity flipped outward
  const pushed = pushWildOutOfPlayerCities(44, 4, -5, 0, -Math.PI / 2, zones, 0.8);
  assert.equal(pushed.pushed, true);
  assert.ok(pushed.x >= 36 + 10.5 + 0.8, `Expected mob pushed outside radius, got x=${pushed.x}`);
  assert.ok(pushed.vx > 0, `Expected inward velocity flipped outward (+x), got vx=${pushed.vx}`);
  assert.ok(Math.sin(pushed.yaw) > 0.9, 'Expected yaw turned outward away from city');

  // Mob already outside perimeter is untouched
  const outside = pushWildOutOfPlayerCities(10, 10, 2, -1, 0.5, zones, 0.8);
  assert.equal(outside.pushed, false);
  assert.equal(outside.x, 10);
  assert.equal(outside.z, 10);
});

test('distancePointToWallSurface2D measures exact OBB surface reach on wide and rotated gates/walls', () => {
  const wideGate: SolidWallCollider = {
    id: 'gate_wide',
    ownerId: 'player',
    centerX: 0,
    centerZ: 0,
    halfWidth: 4.5,
    halfDepth: 0.8,
    yaw: 0,
    hp: 600,
    maxHp: 600,
    isGate: true,
    isOpen: false,
    destroyed: false,
  };
  // Enemy collides with front face near the corner of a wide gate: center distance is ~4.7m, surface distance is only 0.9m!
  const cornerHit = distancePointToWallSurface2D(4.2, 1.7, wideGate);
  assert.ok(Math.hypot(4.2, 1.7) > 4.5, 'Center distance should exceed 4.5m');
  assert.ok(Math.abs(cornerHit.dist - 0.9) < 1e-6, `Expected surface dist 0.9m, got ${cornerHit.dist}`);
  assert.ok(Math.abs(cornerHit.nearestX - 4.2) < 1e-6);
  assert.ok(Math.abs(cornerHit.nearestZ - 0.8) < 1e-6);

  // Rotated wall (yaw = PI/2): local X runs along world -Z, local Z runs along world +X
  const rotatedWall: SolidWallCollider = {
    ...wideGate,
    id: 'wall_rot',
    yaw: Math.PI / 2,
  };
  const rotHit = distancePointToWallSurface2D(1.8, -3.0, rotatedWall);
  assert.ok(Math.abs(rotHit.dist - 1.0) < 1e-5, `Expected rotated surface dist 1.0m, got ${rotHit.dist}`);
  assert.ok(Math.abs(rotHit.nearestX - 0.8) < 1e-5);
  assert.ok(Math.abs(rotHit.nearestZ - -3.0) < 1e-5);
});

test('ground raiders target intact Gate/Wall when defender is behind intact wall or raider is stuck, then immediately pivot after breach', () => {
  const mkWall = (id: string, cx: number, cz: number, isGate: boolean, isMainHall: boolean, destroyed = false): SolidWallCollider => ({
    id,
    ownerId: 'player',
    centerX: cx,
    centerZ: cz,
    halfWidth: isMainHall ? 3.5 : 4.2,
    halfDepth: isMainHall ? 3.5 : 0.8,
    yaw: isGate ? Math.PI / 2 : 0,
    hp: destroyed ? 0 : 500,
    maxHp: 500,
    isGate,
    isMainHall,
    isStructure: false,
    isOpen: false,
    destroyed,
  });

  const sealedWalls = [
    mkWall('gate_w', -14, 0, true, false),
    mkWall('wall_n', 0, -14, false, false),
    mkWall('main_hall', 0, 0, false, true),
  ];

  // Segment from outside (-18, 0) to player inside (-6, 0) is blocked by intact west gate
  assert.equal(isSegmentBlockedByIntactWall(-18, 0, -6, 0, sealedWalls, 'player'), true);
  // Segment to player standing OUTSIDE the gate (-24, 0) has clear LOS
  assert.equal(isSegmentBlockedByIntactWall(-18, 0, -24, 0, sealedWalls, 'player'), false);

  // 1) Ground melee raider outside sealed city while player hides behind intact gate -> targets Gate FIRST!
  const behindWall = resolveEnemyCombatPriority({
    posX: -17,
    posZ: 0,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: -8, z: 0, alive: true }],
    engageRadius: 28,
    siegeTargetOwnerId: 'player',
    walls: sealedWalls,
    canFly: false,
    isRanged: false,
    respectIntactWallBlocking: true,
    stuckAgainstPerimeter: false,
  });
  assert.equal(behindWall.kind, 'gate');
  assert.equal(behindWall.targetId, 'gate_w');

  // 2) Player steps OUTSIDE the wall within 15m (clear LOS) -> raider immediately switches to player!
  const clearLosPlayer = resolveEnemyCombatPriority({
    posX: -17,
    posZ: 0,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: -29, z: 2, alive: true }],
    engageRadius: 28,
    siegeTargetOwnerId: 'player',
    walls: sealedWalls,
    canFly: false,
    isRanged: false,
    respectIntactWallBlocking: true,
    stuckAgainstPerimeter: true,
  });
  assert.equal(clearLosPlayer.kind, 'player');
  assert.equal(clearLosPlayer.targetId, 'player');

  // 3) Raider stuck against perimeter with no clear-LOS defender nearby -> immediately targets Gate!
  const stuckRaider = resolveEnemyCombatPriority({
    posX: 0,
    posZ: -16,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: 0, z: -6, alive: true }],
    engageRadius: 28,
    siegeTargetOwnerId: 'player',
    walls: sealedWalls,
    canFly: false,
    isRanged: false,
    respectIntactWallBlocking: true,
    stuckAgainstPerimeter: true,
  });
  assert.equal(stuckRaider.kind, 'gate');
  assert.equal(stuckRaider.targetId, 'gate_w');

  // 4) Once gate is destroyed, LOS is open and raider immediately targets player inside!
  const breachedWalls = sealedWalls.map((w) => (w.id === 'gate_w' ? { ...w, destroyed: true, hp: 0 } : w));
  assert.equal(isSegmentBlockedByIntactWall(-18, 0, -6, 0, breachedWalls, 'player'), false);
  const afterBreach = resolveEnemyCombatPriority({
    posX: -16,
    posZ: 0,
    provokedTimer: 0,
    provokedTargetKind: null,
    provokedAllyId: null,
    defenders: [{ id: 'player', kind: 'player', x: -6, z: 0, alive: true }],
    engageRadius: 28,
    siegeTargetOwnerId: 'player',
    walls: breachedWalls,
    canFly: false,
    isRanged: false,
    respectIntactWallBlocking: true,
    stuckAgainstPerimeter: false,
  });
  assert.equal(afterBreach.kind, 'player');
  assert.equal(afterBreach.targetId, 'player');
});

test('flierCombat enforces 2D XZ stopDistance <= 0.85 * attackRange, smooth circling, and 1.5s anti-freeze watchdog', () => {
  const rangedSpec = computeFlierCombatRangeSpec('ranged', 17.5);
  const meleeSpec = computeFlierCombatRangeSpec('melee', 3.2);
  assert.ok(rangedSpec.stopDistance <= rangedSpec.attackRange * 0.85);
  assert.ok(meleeSpec.stopDistance <= meleeSpec.attackRange * 0.85);

  const out = { vx: 0, vz: 0, dist2D: 0, inAttackRange: false, isOrbiting: false };
  // Inside ranged sweet spot: still inAttackRange AND actively orbiting (never frozen at vx=0, vz=0)
  computeFlierCombatMove2D(out, {
    posX: 12,
    posZ: 0,
    targetX: 0,
    targetZ: 0,
    spec: rangedSpec,
    speed: 6.0,
    strafeSign: 1,
    nudgeActive: false,
    mode: 'ranged',
  });
  assert.equal(out.inAttackRange, true);
  assert.equal(out.isOrbiting, true);
  assert.ok(Math.hypot(out.vx, out.vz) > 1.5, 'Ranged flier must smoothly orbit instead of halting at zero velocity');

  // Watchdog triggers recovery after > 1.5s of stall with active target and zero attacks
  assert.equal(FLIER_STALL_TIMEOUT_SEC, 1.5);
  const wdState = createFlierWatchdogState(10, 10, 0);
  const initialSign = wdState.strafeSign;
  let res = stepFlierWatchdog(wdState, { posX: 10.05, posZ: 10.02, hasTarget: true, attackedThisTick: false, dt: 1.0 });
  assert.equal(res.unstuckTriggered, false);
  res = stepFlierWatchdog(wdState, { posX: 10.08, posZ: 10.05, hasTarget: true, attackedThisTick: false, dt: 0.6 });
  assert.equal(res.unstuckTriggered, true);
  assert.equal(res.resetAttackCd, true);
  assert.equal(res.nudgeActive, true);
  assert.equal(res.strafeSign, -initialSign);
});

test('automatic world events respect 10-minute (600s) initial grace period before auto-spawning', () => {
  assert.equal(WORLD_EVENT_INITIAL_GRACE_SECONDS, 600);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 0, hasActiveEvent: false, cooldownTimer: 0 }), false);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 300, hasActiveEvent: false, cooldownTimer: 0 }), false);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 599.9, hasActiveEvent: false, cooldownTimer: 0 }), false);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 600, hasActiveEvent: false, cooldownTimer: 0 }), true);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 650, hasActiveEvent: true, cooldownTimer: 0 }), false);
  assert.equal(shouldAutoSpawnWorldEvent({ worldElapsedSec: 650, hasActiveEvent: false, cooldownTimer: 12 }), false);
});

test('resolveInteractPriority enforces strict [E] hierarchy so resources near water ALWAYS beat drinking water', () => {
  // Stone or pearl right next to a lake/shore MUST beat drinking water and fish!
  const stoneAtLake = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: false,
    hasDiplomacyNpc: false,
    nearestResource: { kind: 'stone', distance: 2.1, id: 'stone_lake' },
    hasFish: true,
    hasLakeWater: true,
    hasShoreWater: true,
  });
  assert.equal(stoneAtLake.category, 'resource');
  assert.equal(stoneAtLake.resource.kind, 'stone');

  const pearlInBay = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: false,
    hasDiplomacyNpc: false,
    nearestResource: { kind: 'pearl', distance: 3.1, id: 'pearl_0' },
    hasFish: true,
    hasLakeWater: false,
    hasShoreWater: true,
  });
  assert.equal(pearlInBay.category, 'resource');
  assert.equal(pearlInBay.resource.kind, 'pearl');

  // Camp / diplomacy / revive strictly beat resources
  const campBeatsRes = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: true,
    hasDiplomacyNpc: false,
    nearestResource: { kind: 'tree', distance: 1.5, id: 'tree_0' },
    hasFish: false,
    hasLakeWater: true,
    hasShoreWater: false,
  });
  assert.equal(campBeatsRes.category, 'camp');

  // Fish beats water when no resource is within 3.4m
  const fishBeatsWater = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: false,
    hasDiplomacyNpc: false,
    nearestResource: { kind: 'stone', distance: RESOURCE_PICKUP_RADIUS_M + 0.5, id: 'stone_far' },
    hasFish: true,
    hasLakeWater: true,
    hasShoreWater: true,
  });
  assert.equal(fishBeatsWater.category, 'fish');

  // Drink water ONLY triggers when NO resource, NO fish, and NO priority-1 object is in range
  const drinkLake = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: false,
    hasDiplomacyNpc: false,
    nearestResource: null,
    hasFish: false,
    hasLakeWater: true,
    hasShoreWater: true,
  });
  assert.equal(drinkLake.category, 'drink_lake');

  const drinkShore = resolveInteractPriority({
    hasReviveAlly: false,
    hasBossDrop: false,
    hasSpaceport: false,
    hasOwnCamp: false,
    hasDiplomacyNpc: false,
    nearestResource: null,
    hasFish: false,
    hasLakeWater: false,
    hasShoreWater: true,
  });
  assert.equal(drinkShore.category, 'drink_shore');

  // pickBestResourceCandidate selects closest within radius and favors rarer pickups on close ties
  const best = pickBestResourceCandidate([
    { kind: 'tree', distance: 2.0, id: 't1' },
    { kind: 'pearl', distance: 2.08, id: 'p1' },
    { kind: 'stone', distance: 4.5, id: 's_far' },
  ]);
  assert.equal(best?.id, 'p1');
});

test('TREE_SPECIES_CATALOG has >= 10 distinct species with small/medium/large hit & wood yield graduation and multi-hit chopping', () => {
  assert.ok(TREE_SPECIES_CATALOG.length >= 10, `Expected >= 10 tree species, got ${TREE_SPECIES_CATALOG.length}`);
  const uniqueIds = new Set(TREE_SPECIES_CATALOG.map((s) => s.id));
  assert.equal(uniqueIds.size, TREE_SPECIES_CATALOG.length);

  const byClass = new Set(TREE_SPECIES_CATALOG.map((s) => s.sizeClass));
  assert.equal(byClass.has('small'), true);
  assert.equal(byClass.has('medium'), true);
  assert.equal(byClass.has('large'), true);

  for (const spec of TREE_SPECIES_CATALOG) {
    assert.ok(spec.respawnSec >= 100, `Tree ${spec.id} respawnSec should be >= 100s (3x slower), got ${spec.respawnSec}`);
    if (spec.sizeClass === 'small') {
      assert.equal(spec.maxHits, 2);
      assert.equal(spec.woodYield, 2);
    } else if (spec.sizeClass === 'medium') {
      assert.equal(spec.maxHits, 3);
      assert.equal(spec.woodYield, 3);
    } else {
      assert.ok(spec.maxHits === 4 || spec.maxHits === 5, `Large tree ${spec.id} must require 4-5 hits`);
      assert.equal(spec.woodYield, 4);
    }
  }

  // Multi-hit step progression for a 3-hit medium tree
  const h1 = stepHarvestStrike(0, 3);
  assert.equal(h1.depleted, false);
  assert.equal(h1.hitsTaken, 1);
  const h2 = stepHarvestStrike(h1.hitsTaken, 3);
  assert.equal(h2.depleted, false);
  assert.equal(h2.hitsTaken, 2);
  const h3 = stepHarvestStrike(h2.hitsTaken, 3);
  assert.equal(h3.depleted, true);
  assert.equal(h3.hitsTaken, 3);
});

test('AllyCarrySatchel cleanly tracks and formats gathered pearls alongside wood/stone/ore', () => {
  let satchel = addToAllyCarrySatchel(null, 'wood', 2);
  satchel = addToAllyCarrySatchel(satchel, 'pearl', 1);
  assert.equal(satchel.wood, 2);
  assert.equal(satchel.pearl, 1);
  assert.equal(satchel.totalUnits, 3);
  const summary = formatAllyCarrySummary(satchel);
  assert.ok(summary.includes('+2 дерева'));
  assert.ok(summary.includes('+1 жемчуга'));
});

test('selectTreeSpeciesForZone creates cohesive biome groves (beach palms, lakeside willows, separated inland forests)', () => {
  // Sandy beaches strictly spawn palms
  assert.equal(
    selectTreeSpeciesForZone({ x: 4, z: 20, biome: 'beach', elevation: 1.0, nearMiniLake: false, edgeJitter: 0.5 }),
    'palm',
  );
  // Inland mini-lake shores strictly spawn weeping willows
  assert.equal(
    selectTreeSpeciesForZone({ x: 86, z: -28, biome: 'plains', elevation: 3.4, nearMiniLake: true, edgeJitter: 0.5 }),
    'willow',
  );
  // Water returns null
  assert.equal(
    selectTreeSpeciesForZone({ x: -12, z: 0, biome: 'shallow_water', elevation: -1.0, nearMiniLake: false }),
    null,
  );
  // Distinct cohesive inland groves instead of random mixed scatter
  assert.equal(
    selectTreeSpeciesForZone({ x: 40, z: -50, biome: 'forest', elevation: 4.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'birch',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 100, z: -70, biome: 'forest', elevation: 5.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'oak',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 165, z: -75, biome: 'forest', elevation: 5.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'maple',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 150, z: 10, biome: 'plains', elevation: 5.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'sakura',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 52, z: 42, biome: 'plains', elevation: 4.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'cypress',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 180, z: 60, biome: 'plains', elevation: 6.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'baobab',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 145, z: 120, biome: 'mountains', elevation: 15.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'spruce',
  );
  assert.equal(
    selectTreeSpeciesForZone({ x: 118, z: 78, biome: 'mountains', elevation: 10.0, nearMiniLake: false, edgeJitter: 0.2 }),
    'pine',
  );
});

test('Tree regrowth takes exactly 180s across all 10 species with compact M:SS tooltip and smooth 0.18->1.0 sapling curve', () => {
  assert.equal(TREE_RESPAWN_SEC, 180);
  assert.equal(TREE_SAPLING_MIN_SCALE, 0.18);
  assert.equal(TREE_GROWTH_TICK_SEC, 0.25);

  for (const spec of TREE_SPECIES_CATALOG) {
    assert.equal(spec.respawnSec, 180, `Tree ${spec.id} must regrow in exactly 180s`);
  }

  assert.equal(formatTreeRegrowStatus(180), 'Вырастет · 3:00');
  assert.equal(formatTreeRegrowStatus(164.2), 'Вырастет · 2:45');
  assert.equal(formatTreeRegrowStatus(5), 'Вырастет · 0:05');
  assert.equal(formatTreeRegrowStatus(0), 'Вырастет · 0:00');

  assert.ok(Math.abs(computeSaplingScale(180, 180) - 0.18) < 1e-6);
  assert.ok(Math.abs(computeSaplingScale(90, 180) - 0.59) < 1e-6);
  assert.ok(Math.abs(computeSaplingScale(0, 180) - 1.0) < 1e-6);
});

test('animateTreeGrowth defaults to false across all 4 graphics presets and persists through normalization', () => {
  for (const id of ['potato', 'low', 'medium', 'high'] as const) {
    assert.equal(GRAPHICS_PRESETS[id].settings.animateTreeGrowth, false, `Preset ${id} must default animateTreeGrowth to false`);
    assert.equal(applyGraphicsPreset(id).animateTreeGrowth, false);
  }

  // Legacy saved settings without animateTreeGrowth safely default to false and match preset
  const legacyMedium = normalizeGraphicsSettings({
    resolutionScale: 1.25,
    drawDistance: 'far',
    shadows: 'medium',
    simplifiedAnimations: false,
    effectsDetail: 'medium',
    showFoliageDecor: true,
    fpsCap: 60,
  });
  assert.equal(legacyMedium.animateTreeGrowth, false);
  assert.equal(legacyMedium.preset, 'medium');

  // Enabling animateTreeGrowth preserves true and marks preset as custom
  const customEnabled = normalizeGraphicsSettings({
    ...applyGraphicsPreset('medium'),
    animateTreeGrowth: true,
  });
  assert.equal(customEnabled.animateTreeGrowth, true);
  assert.equal(customEnabled.preset, 'custom');
  assert.equal(detectMatchingPreset(customEnabled), 'custom');
});

test('Commander level upgrades require Pearls and scale noticeably steeper after Lv 15 while regular allies need 0 Pearls', () => {
  // Regular warriors require 0 pearls at all levels
  for (const lvl of [1, 5, 14, 15, 19]) {
    const regCost = getAllyLevelUpgradeCost(lvl, false);
    assert.ok(regCost !== null);
    assert.equal(regCost.pearl ?? 0, 0, `Regular ally Lv ${lvl} must not require pearls`);
  }

  // Commanders require Pearls on every level-up (1..29)
  const cmdLv1 = getAllyLevelUpgradeCost(1, true)!;
  const cmdLv10 = getAllyLevelUpgradeCost(10, true)!;
  const cmdLv14 = getAllyLevelUpgradeCost(14, true)!;
  const cmdLv15 = getAllyLevelUpgradeCost(15, true)!;
  const cmdLv20 = getAllyLevelUpgradeCost(20, true)!;
  const cmdLv29 = getAllyLevelUpgradeCost(29, true)!;

  assert.ok((cmdLv1.pearl ?? 0) >= 1, 'Commander Lv 1->2 must require at least 1 pearl');
  assert.ok((cmdLv10.pearl ?? 0) > (cmdLv1.pearl ?? 0), 'Commander pearl cost should grow with level');
  assert.ok((cmdLv15.pearl ?? 0) > (cmdLv14.pearl ?? 0), 'Commander Lv 15->16 must increase pearl requirement');

  // Steep post-Lv15 resource ramp: step jump 14->15->16 and 15->20->29 must be significantly steeper than pre-15
  const pre15WoodJump = cmdLv14.wood - getAllyLevelUpgradeCost(13, true)!.wood;
  const post15WoodJump = cmdLv15.wood - cmdLv14.wood;
  assert.ok(
    post15WoodJump > pre15WoodJump * 2,
    `Expected post-Lv15 wood step jump (${post15WoodJump}) to exceed 2x pre-15 jump (${pre15WoodJump})`
  );
  assert.ok(cmdLv20.wood >= cmdLv14.wood * 2.5, 'Commander Lv 20->21 wood cost should be much steeper after Lv 15');
  assert.ok(cmdLv20.stone >= cmdLv14.stone * 2.5, 'Commander Lv 20->21 stone cost should be much steeper after Lv 15');
  assert.ok(cmdLv20.ore >= cmdLv14.ore * 2.5, 'Commander Lv 20->21 ore cost should be much steeper after Lv 15');
  assert.ok((cmdLv29.pearl ?? 0) >= 15, `Commander Lv 29->30 pearl cost should be substantial, got ${cmdLv29.pearl}`);
  assert.ok(cmdLv29.wood >= 150 && cmdLv29.ore >= 100, 'Commander Lv 29->30 should be a demanding late-game upgrade');
});
