import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addWorldStoneAmmo,
  consumeWeaponAmmo,
  craftWoodAmmo,
  createDefaultAmmoInventory,
  resupplyAmmoAtBase,
} from './ammoSystem';
import {
  buildCleanUrlAfterHandoff,
  createPresetSave,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  encodeDnaForUrl,
  exportSaveAsJson,
  extractDnaFromUrl,
  extractStage1HandoffFromUrl,
  parseSporeAnalogDna,
  sanitizeExternalHttpUrl,
} from './dnaContract';
import { PARTS_CATALOG, normalizeBodyPose } from './partsCatalog';
import { canAdvanceEra, getEraDefinition } from './erasCatalog';
import {
  TRIBE_MERCENARY_CATALOG,
  applyConquestDecision,
  computeFormationOffset,
  createDefaultFactions,
  evaluateDiplomacyAccess,
  getSquadRankTitle,
  getSquadRecruitCost,
  tickFactionsAI,
} from './factionsSystem';
import {
  BOSS_DEFINITIONS,
  createInitialBossState,
  isPointInChargeLane,
  stepBossAI,
} from './bossSystem';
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
  computeAimLaunchVelocity,
  computeMeleeComboHit,
  isTargetInMeleeCone,
  sampleBallisticArc,
} from './combatSystem';
import { computeVisionProfile } from './visionSystem';
import {
  VEHICLES_BY_ID,
  computeVehiclePerformance,
  craftOrRepairVehicle,
  damageVehicleState,
  evaluateVehicleAccess,
  repairDamagedVehicle,
} from './vehiclesSystem';
import {
  SolidWallCollider,
  computeWallSiegeDamage,
  findClosestWallAtPoint,
  getWalkableSurfaceHeightAt,
  resolveWallsCollision,
  separateActors2D,
} from './wallCollision';
import { SETTLEMENT_PADS, getBiomeAt, groundHeightAt } from '../three/terrain';
import { getSettlementRingSpec } from '../three/SettlementBuilder';
import {
  applyFoodEffect,
  applySleepRecovery,
  applyWaterEffect,
  awardPlayerXp,
  awardSkillXp,
  computeCombatDamage,
  computeCreatureStats,
  getEffectiveMaxStamina,
  spendStatPoint,
  tickNeeds,
} from './stats';
import {
  MQTT_TOPIC_PREFIX,
  buildMqttTopic,
  electRoomHost,
  generateMqttRoomCode,
  getBrokerDisplayLabel,
  isValidMqttRoomCode,
  normalizeMqttRoomCode,
  sanitizeIncomingMeta,
  sanitizeIncomingState,
  sanitizeMqttBrokerUrl,
} from '../net/mqttRoom';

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
  assert.equal(res.data.posture, 'upright');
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

test('erasCatalog enforces two-step Sub-Stage fortification (1 task) then Next Era (2 different tasks + resources)', () => {
  // Step 0 -> Sub-Stage 1 blocked without enough resources
  const blocked = canAdvanceEra(0, 5, 1, { wood: 1, stone: 1, ore: 0 }, 0, {
    subStage: 0,
    squadCount: 2,
    physique: 10,
  });
  assert.equal(blocked.canAdvance, false);
  assert.equal(blocked.actionKind, 'substage');
  assert.equal(blocked.resourceChecks.every((rc) => rc.met), false);
  assert.ok(blocked.resourceChecks.some((rc) => !rc.met));

  // Step 1: Era 0 Sub-Stage 0 -> 1 needs resources (wood: 9, stone: 4) + 1 task
  const readySubStage = canAdvanceEra(
    0,
    5,
    2,
    { wood: 9, stone: 4, ore: 0 },
    0,
    { subStage: 0, squadCount: 2, physique: 8, leadership: 5, agility: 8 }
  );
  assert.equal(readySubStage.canAdvance, true);
  assert.equal(readySubStage.actionKind, 'substage');
  assert.equal(readySubStage.requiredPathsCount, 1);

  // Step 2: Era 0 Sub-Stage 1 -> Era 1 needs resources + 2 DIFFERENT tasks
  const onlyOneTask = canAdvanceEra(
    0,
    5,
    3,
    { wood: 14, stone: 7, ore: 0 },
    0,
    { subStage: 1, squadCount: 1, physique: 6, leadership: 5, agility: 6 }
  );
  assert.equal(onlyOneTask.actionKind, 'next_era');
  assert.equal(onlyOneTask.requiredPathsCount, 2);
  assert.equal(onlyOneTask.canAdvance, false);

  const twoTasksReady = canAdvanceEra(
    0,
    5,
    3,
    { wood: 14, stone: 7, ore: 0 },
    0,
    { subStage: 1, squadCount: 2, physique: 10, leadership: 5, agility: 10 }
  );
  assert.equal(twoTasksReady.canAdvance, true);
  assert.equal(twoTasksReady.nextEra?.index, 1);
  assert.ok(twoTasksReady.metPathsCount >= 2);

  // Era 2 (subStage 1) -> Era 3 without forcing Intellect (Level + Pack + Strength = 3 tasks)
  const readyStrengthEra3 = canAdvanceEra(
    2,
    6,
    6,
    { wood: 54, stone: 28, ore: 30 },
    0,
    { subStage: 1, squadCount: 4, physique: 20, leadership: 8, agility: 12 }
  );
  assert.equal(readyStrengthEra3.canAdvance, true);
  assert.equal(readyStrengthEra3.nextEra?.index, 3);
  assert.equal(getEraDefinition(5).unlockedMeleeWeaponId, 'melee_energy_blade');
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
  assert.equal(era5Genius.every((v) => v.canDrive), true);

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
  // Rebalanced Era stone requirements stay comfortably below wood (while Era 3+ is harder overall)
  assert.ok(getEraDefinition(2).requirements.resources.stone <= 12);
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
  assert.ok(handOnStoneWall <= 7);
  assert.ok(handOnGate > handOnStoneWall * 3);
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

test('Era 3, 4, and 5 city progression requires substantially higher resources and 3 tasks for Era advances', () => {
  const era3Check = canAdvanceEra(2, 17, 6, { wood: 30, stone: 15, ore: 14 }, 0, {
    subStage: 1,
    squadCount: 4,
    physique: 20,
  });
  assert.equal(era3Check.canAdvance, false);
  assert.equal(era3Check.requiredPathsCount, 3);
  assert.ok(era3Check.requiredResources.wood >= 50);
  assert.ok(era3Check.requiredResources.ore >= 25);

  const era3Stage2 = canAdvanceEra(3, 19, 7, { wood: 70, stone: 36, ore: 40 }, 0, {
    subStage: 0,
    squadCount: 4,
    leadership: 11,
  });
  assert.equal(era3Stage2.requiredPathsCount, 2);
  assert.equal(era3Stage2.canAdvance, true);

  const era5Check = canAdvanceEra(4, 28, 10, { wood: 130, stone: 68, ore: 86 }, 0, {
    subStage: 1,
    squadCount: 6,
    leadership: 17,
  });
  assert.equal(era5Check.requiredPathsCount, 3);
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
    // Traits mapped to real 3D parts & stat bonuses
    assert.ok(res.data.parts.some((p) => p.slot === 'mouth' && p.partId === 'mouth_carnivore_fangs'));
    assert.ok(res.data.parts.some((p) => p.slot === 'tail' && p.partId === 'tail_fish_fan'));
    assert.ok(res.data.parts.some((p) => p.slot === 'eyes' && p.partId === 'eyes_predator_hawk'));
    assert.ok(res.data.parts.some((p) => p.slot === 'arms' && p.partId === 'arms_razor_claws'));
    assert.ok(res.data.progression.bonusStats.agility > 0);
    assert.ok(res.data.progression.bonusStats.physique > 0);
    assert.ok(res.data.progression.bonusStats.intellect > 0);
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

  // Clean URL strips long #dna= and ?from= while keeping clean path/room
  const cleaned = buildCleanUrlAfterHandoff(
    '/',
    '?room=AB12&from=https%3A%2F%2Fcell-stage.vercel.app',
    `#dna=${sampleDna}`
  );
  assert.equal(cleaned, '/?room=AB12');
  assert.equal(buildCleanUrlAfterHandoff('/', `?dna=${sampleDna}`, ''), '/');

  // Supports ?host=1 alias alongside ?isHost=1 for Stage 1 MQTT co-op handoff
  const mqttHandoff = extractStage1HandoffFromUrl('?room=51&host=1&name=%D0%9A%D0%B8%D1%80%D0%B8%D0%BB%D0%BB', '');
  assert.equal(mqttHandoff.room, '51');
  assert.equal(mqttHandoff.isHost, true);
  assert.equal(mqttHandoff.name, 'Кирилл');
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
  assert.equal(cleanMeta.eraIndex, 5);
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






