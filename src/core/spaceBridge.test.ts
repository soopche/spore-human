import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AMPHIBIAN_PARTS,
  STORAGE_KEY,
  createPresetSave,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
} from './dnaContract';
import {
  ADVENTURE_SESSION_STORAGE_KEY,
  APPLIED_HOME_VISIT_ID_STORAGE_KEY,
  BOARDED_SQUAD_IDS_STORAGE_KEY,
  STAGE3_URL,
  SpaceToAdventureMission,
  buildAdventureResultUrl,
  buildCleanUrlAfterMissionHandoff,
  buildHomeResupplyResult,
  buildStage2ToSpacePayload,
  buildStage3HandoffUrl,
  clampShipCrewCapacity,
  compactHeroPartsSnapshot,
  computeDefaultBoardedSquadSelection,
  extractMissionFromUrl,
  launchToSpace,
  parseSpaceMissionPayload,
  syncHomeSaveFromSpaceVisit,
} from './spaceBridge';
import {
  ADVENTURE_PLANET_IDS,
  loadAdventurePlanet,
  resolvePlanetTemplateId,
} from '../adventures/planetRegistry';
import { getAdventurePlanetGroundHeightAt } from '../adventures/planetTypes';
import {
  ADVENTURE_BIOME_CONFIGS,
  ADVENTURE_QUEST_META,
  buildAdventureResultPayload,
  buildAdventureTempSave,
  computeAdventureGravityPhysics,
  createRandomTestMission,
  createTargetedTestMission,
  generateAdventureArenaLayout,
} from './adventureMode';
import {
  awardPlayerXp,
  computeCreatureStats,
  getNextXpForLevel,
  normalizeProgression,
  tickNeeds,
} from './stats';
import {
  ADVENTURE_BOSS_ARCHETYPES,
  applyDamageToAdventureBoss,
  computeAdventureBossMaxHp,
  createAdventureBossRuntime,
  getAdventureBossMaxPhases,
  getAdventureBossPhase,
  resolveAdventureBossArchetype,
  stepAdventureBoss,
} from '../adventures/adventureBossSystem';
import {
  LABYRINTH_FLY_CEILING_Y,
  LABYRINTH_WALL_HEIGHT,
  buildLabyrinthMinimapSnapshot,
  generateAdventureLabyrinth,
  hasLabyrinthLineOfSight,
  revealLabyrinthFog,
} from '../adventures/labyrinthGenerator';
import {
  SAFARI_WAVE_INTERVAL_SEC,
  buildSafariWaveEnemies,
  computeSafariWaveBonusLoot,
  createInitialSafariWaveState,
} from '../adventures/safariWaveSystem';

test('STAGE3_URL defaults cleanly to https://spore-space.vercel.app without trailing slash', () => {
  assert.equal(STAGE3_URL, 'https://spore-space.vercel.app');
  assert.equal(ADVENTURE_SESSION_STORAGE_KEY, 'evo_shore_adventure_session_v1');
  assert.notEqual(ADVENTURE_SESSION_STORAGE_KEY, STORAGE_KEY);
});

test('buildStage3HandoffUrl encodes exact Stage2ToSpacePayload via Base64URL with Cyrillic species, recruited squad, and co-op room', () => {
  const save = createPresetSave('amphibian');
  save.species = 'Звёздный Прыгун';
  save.eraIndex = 6;
  save.dnaPoints = 777;
  save.inventory.pearls = 14;
  save.progression.level = 12;
  save.squad.members = [
    {
      id: 'cmd_1',
      name: 'Полководец Гроза',
      role: 'infantry',
      recruited: true,
      level: 8,
      xp: 10,
      nextXp: 100,
      hp: 260,
      maxHp: 280,
      isCommander: true,
      customColor: '#f59e0b',
      upgradeTier: 2,
    },
    {
      id: 'unrecruited_1',
      name: 'Ожидающий',
      role: 'archer',
      recruited: false,
      level: 1,
      xp: 0,
      nextXp: 60,
      hp: 100,
      maxHp: 100,
    },
    {
      id: 'flier_1',
      name: 'Сокол',
      role: 'flier',
      recruited: true,
      level: 5,
      xp: 0,
      nextXp: 120,
      hp: 150,
      maxHp: 165,
      upgradeTier: 1,
    },
  ];

  const payload = buildStage2ToSpacePayload(
    save,
    { room: '42', isHost: true, playerName: 'Капитан' },
    'https://stage2.example.com'
  );
  assert.equal(payload.source, 'evo_shore_stage2');
  assert.equal(payload.species, 'Звёздный Прыгун');
  assert.equal(payload.heroLevel, 12);
  assert.equal(payload.dnaPoints, 777);
  assert.equal(payload.pearls, 14);
  assert.equal(payload.eraIndex, 6);
  assert.equal(payload.room, '42');
  assert.equal(payload.isHost, true);
  assert.equal(payload.playerName, 'Капитан');
  assert.equal(payload.fromUrl, 'https://stage2.example.com');
  assert.equal(payload.squad.length, 2, 'only recruited squad members should be exported');
  assert.equal(payload.squad[0].isCommander, true);
  assert.equal(payload.squad[0].customColor, '#f59e0b');
  assert.equal(payload.squad[0].upgradeTier, 2);
  assert.equal(payload.heroPartsSnapshot.length, save.parts.length);

  const url = buildStage3HandoffUrl(
    save,
    { room: '42', isHost: true, playerName: 'Капитан' },
    'https://stage2.example.com'
  );
  assert.ok(url.startsWith(`${STAGE3_URL}/#dna=`));
  const encodedPart = url.split('#dna=')[1];
  const decoded = JSON.parse(decodeBase64UrlUtf8(encodedPart));
  assert.equal(decoded.species, 'Звёздный Прыгун');
  assert.equal(decoded.absoluteDna, 777);
  assert.equal(decoded.dnaPoints, 777);
  assert.equal(decoded.fromUrl, 'https://stage2.example.com');
  assert.equal(decoded.squad.length, 2);
  assert.equal(decoded.eraIndex, 6);
});

test('extractMissionFromUrl, parseSpaceMissionPayload, and buildCleanUrlAfterMissionHandoff handle #mission= and ?mission=', () => {
  const sampleMission: SpaceToAdventureMission = {
    mode: 'adventure',
    missionInstanceId: 'mis_9001',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'pl_crystal_7',
    planetName: 'Кристалия VII',
    seed: 55123,
    biome: 'crystal',
    gravity: 0.65,
    skyColor: '#3b2d6b',
    questType: 'puzzle_ruins',
    difficulty: 4,
    hero: {
      species: 'Астро-Ящер',
      diet: 'carnivore',
      appearance: {
        primaryColor: '#2563eb',
        secondaryColor: '#1d4ed8',
        patternColor: '#38bdf8',
        pattern: 'biolum',
      },
      heroLevel: 9,
      stats: { physique: 22, agility: 19, stamina: 18, health: 24, intellect: 20, leadership: 15 },
      heroPartsSnapshot: [],
    },
    squad: [
      {
        id: 'cmd_x',
        name: 'Воевода',
        role: 'infantry',
        level: 6,
        maxHp: 240,
        isCommander: true,
        customColor: '#f59e0b',
        upgradeTier: 2,
      },
    ],
    room: '55',
    isHost: false,
    playerName: 'Пилот',
  };

  const encoded = encodeBase64UrlUtf8(JSON.stringify(sampleMission));
  const rawHash = extractMissionFromUrl('', `#mission=${encoded}`);
  assert.equal(rawHash, encoded);

  const rawQuery = extractMissionFromUrl(`?mission=${encoded}&foo=1`, '');
  assert.equal(rawQuery, encoded);

  const parsed = parseSpaceMissionPayload(rawHash!);
  assert.ok(parsed);
  assert.equal(parsed.mode, 'adventure');
  assert.equal(parsed.planetName, 'Кристалия VII');
  assert.equal(parsed.biome, 'crystal');
  assert.equal(parsed.gravity, 0.65);
  assert.equal(parsed.questType, 'puzzle_ruins');
  assert.equal(parsed.room, '55');
  assert.equal(parsed.squad.length, 1);
  assert.equal(parsed.squad[0].isCommander, true);

  const clean = buildCleanUrlAfterMissionHandoff('/', '?foo=1&mission=abc', `#mission=${encoded}`);
  assert.equal(clean, '/?foo=1');
});

test('buildAdventureTempSave falls back to DEFAULT_AMPHIBIAN_PARTS when heroPartsSnapshot is empty and restores Commander + squad', () => {
  const mission: SpaceToAdventureMission = {
    mode: 'adventure',
    missionInstanceId: 'mis_temp_1',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'pl_volc',
    planetName: 'Вулкан II',
    seed: 777,
    biome: 'volcanic',
    gravity: 1.3,
    skyColor: '#5a241c',
    questType: 'super_boss',
    difficulty: 3,
    hero: {
      species: 'Огненный Следопыт',
      diet: 'omnivore',
      appearance: {
        primaryColor: '#dc2626',
        secondaryColor: '#991b1b',
        patternColor: '#fbbf24',
        pattern: 'stripes',
      },
      heroLevel: 11,
      stats: { physique: 25, agility: 20, stamina: 21, health: 28, intellect: 18, leadership: 14 },
      heroPartsSnapshot: [],
    },
    squad: [
      {
        id: 'c1',
        name: 'Командир Пламени',
        role: 'infantry',
        level: 7,
        maxHp: 300,
        isCommander: true,
        customColor: '#fbbf24',
        upgradeTier: 3,
      },
      {
        id: 'a1',
        name: 'Снайпер',
        role: 'archer',
        level: 5,
        maxHp: 150,
        isCommander: false,
        upgradeTier: 1,
      },
    ],
    room: '33',
    isHost: true,
    playerName: 'Игрок1',
  };

  const tempSave = buildAdventureTempSave(mission);
  assert.equal(tempSave.species, 'Огненный Следопыт');
  assert.equal(tempSave.parts.length, DEFAULT_AMPHIBIAN_PARTS.length);
  assert.equal(tempSave.progression.level, 11);
  assert.equal(tempSave.squad.members.length, 2);
  assert.equal(tempSave.squad.members[0].isCommander, true);
  assert.equal(tempSave.squad.members[0].recruited, true);
  assert.equal(tempSave.squad.members[1].role, 'archer');
  assert.equal(tempSave.stage1Session?.room, '33');
});

test('All 6 biomes, 5 quest types, deterministic seed layout, and gravity physics work consistently', () => {
  const biomes = ['lush', 'volcanic', 'ice', 'desert', 'toxic', 'crystal'] as const;
  const quests = ['labyrinth', 'super_boss', 'puzzle_ruins', 'base_assault', 'safari_capture'] as const;

  for (const b of biomes) {
    assert.ok(ADVENTURE_BIOME_CONFIGS[b].safariSpecies.length === 3);
    assert.ok(ADVENTURE_BIOME_CONFIGS[b].relicName.length > 3);
  }
  for (const q of quests) {
    assert.ok(ADVENTURE_QUEST_META[q].title.length > 3);
  }

  const lowG = computeAdventureGravityPhysics(0.55);
  const highG = computeAdventureGravityPhysics(1.35);
  assert.ok(lowG.jumpVelocity > highG.jumpVelocity, 'lower gravity must give higher jump velocity');
  assert.ok(lowG.fallAccel < highG.fallAccel, 'lower gravity must fall slower');
  assert.ok(lowG.flightLiftMult > highG.flightLiftMult, 'lower gravity must boost wing/jetpack lift');

  const save = createPresetSave('amphibian');
  for (const q of quests) {
    const m1 = createRandomTestMission(save, { questType: q, biome: 'lush', seed: 424242 });
    const m2 = createRandomTestMission(save, { questType: q, biome: 'lush', seed: 424242 });
    const l1 = generateAdventureArenaLayout(m1);
    const l2 = generateAdventureArenaLayout(m2);
    assert.deepEqual(l1, l2, `layout for ${q} must be 100% deterministic for co-op sync`);

    if (q === 'labyrinth') {
      assert.equal(l1.keys.length, 3);
      assert.ok(l1.relicPos);
      assert.ok(l1.traps.length >= 3);
    } else if (q === 'super_boss') {
      assert.ok(l1.superBossDef);
      assert.ok(l1.superBossDef.maxHp > 1000);
    } else if (q === 'puzzle_ruins') {
      assert.equal(l1.puzzlePlates.length, 4);
      assert.ok(l1.relicPos);
    } else if (q === 'base_assault') {
      assert.equal(l1.turrets.length, 4);
      assert.ok(l1.flagPos);
      assert.ok(l1.enemies.some((e) => e.isCommander));
    } else if (q === 'safari_capture') {
      assert.equal(l1.safariTargets.length, 3);
    }
  }
});

test('buildAdventureResultUrl encodes #result= receipt with safe returnUrl fallback', () => {
  const save = createPresetSave('amphibian');
  const mission = createRandomTestMission(save, {
    questType: 'safari_capture',
    biome: 'ice',
    seed: 999,
    returnUrl: 'javascript:alert(1)',
  });
  const result = buildAdventureResultPayload({
    mission,
    status: 'victory',
    kills: 4,
    objectiveCompleted: true,
    relics: ['Крио-Призма Вечной Мерзлоты'],
    capturedCreatures: ['Снежный Гривач', 'Ледяной Хрустальник', 'Полярный Бегун'],
    planetConquered: false,
    survivingSquad: mission.squad,
  });

  assert.equal(result.status, 'victory');
  assert.equal(result.capturedCreatures.length, 3);
  assert.equal(result.squadSurvivors[0].level, mission.squad[0].level + 1);

  const returnUrl = buildAdventureResultUrl(mission, result);
  assert.ok(
    returnUrl.startsWith(`${STAGE3_URL}/#result=`),
    'unsafe returnUrl must sanitize and fall back to STAGE3_URL'
  );
  const decoded = JSON.parse(decodeBase64UrlUtf8(returnUrl.split('#result=')[1]));
  assert.equal(decoded.missionInstanceId, mission.missionInstanceId);
  assert.equal(decoded.planetId, mission.planetId);
  assert.equal(decoded.capturedCreatures.length, 3);
  assert.equal(decoded.status, 'victory');
});

test('mode: home_visit parses cleanly, syncs orbital casualties + DNA/XP without wiping home city, and returns status: home_resupply', () => {
  const homeSave = createPresetSave('amphibian');
  homeSave.species = 'Земноводный Владыка';
  homeSave.eraIndex = 6;
  homeSave.dnaPoints = 400;
  homeSave.campResources = { wood: 180, stone: 140, ore: 95 };
  homeSave.squad.members = [
    {
      id: 'cmd_1',
      name: 'Полководец',
      role: 'infantry',
      recruited: true,
      level: 7,
      xp: 10,
      nextXp: 100,
      hp: 250,
      maxHp: 280,
      isCommander: true,
      customColor: '#f59e0b',
      upgradeTier: 2,
    },
    {
      id: 'archer_dead',
      name: 'Павший Лучник',
      role: 'archer',
      recruited: true,
      level: 5,
      xp: 0,
      nextXp: 90,
      hp: 120,
      maxHp: 120,
    },
    {
      id: 'flier_alive',
      name: 'Сокол Неба',
      role: 'flier',
      recruited: true,
      level: 4,
      xp: 0,
      nextXp: 90,
      hp: 110,
      maxHp: 140,
    },
  ];

  const visitRaw = {
    mode: 'home_visit',
    missionInstanceId: 'visit_42',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'home_planet',
    planetName: 'Родной Остров',
    seed: 1,
    biome: 'lush',
    gravity: 1,
    skyColor: '#87ceeb',
    questType: 'labyrinth',
    difficulty: 1,
    dnaPoints: 150,
    xp: 90,
    hero: {
      species: homeSave.species,
      diet: homeSave.diet,
      appearance: homeSave.appearance,
      heroLevel: 6,
      stats: { physique: 15, agility: 15, stamina: 15, health: 15, intellect: 15, leadership: 15 },
      heroPartsSnapshot: [],
    },
    // Only cmd_1 and flier_alive survived in space; archer_dead fell!
    squad: [
      { id: 'cmd_1', name: 'Полководец', role: 'infantry', level: 8, hp: 220, maxHp: 300, isCommander: true },
      { id: 'flier_alive', name: 'Сокол Неба', role: 'flier', level: 5, hp: 130, maxHp: 160, isCommander: false },
    ],
  };

  const encoded = encodeBase64UrlUtf8(JSON.stringify(visitRaw));
  const parsed = parseSpaceMissionPayload(encoded);
  assert.ok(parsed);
  assert.equal(parsed.mode, 'home_visit');
  assert.equal(parsed.dnaPoints, 150);
  assert.equal(parsed.xp, 90);

  const syncOut = syncHomeSaveFromSpaceVisit(homeSave, parsed);
  const synced = syncOut.save;
  assert.equal(syncOut.summary.fallenCount, 1, 'fallenCount must reflect archer_dead');
  assert.equal(syncOut.summary.survivingCount, 2);
  assert.equal(synced.eraIndex, 6, 'home era must stay intact');
  assert.deepEqual(synced.campResources, { wood: 180, stone: 140, ore: 95 }, 'home city resources must stay intact');
  assert.equal(synced.dnaPoints, 400, 'home_visit without absoluteDna/stage2DnaReserve must keep save.dnaPoints unchanged (NEVER +=)');
  assert.equal(syncOut.summary.addedDna, 0, 'home_visit must never add DNA with +=');
  assert.ok(
    synced.progression.level > homeSave.progression.level || synced.progression.xp > homeSave.progression.xp,
    'incoming orbital XP must be applied'
  );
  assert.equal(synced.squad.members.length, 2, 'fallen archer_dead must be removed from active squad');
  assert.equal(synced.squad.members.find((m) => m.id === 'cmd_1')?.level, 8);
  assert.equal(synced.squad.members.find((m) => m.id === 'flier_alive')?.level, 5);

  const receipt = buildHomeResupplyResult(synced, parsed);
  assert.equal(receipt.status, 'home_resupply');
  assert.ok(receipt.resupplyId?.startsWith('res_'));
  assert.equal(receipt.missionInstanceId, receipt.resupplyId);
  assert.equal(receipt.squadSurvivors.length, 2);
  assert.equal(receipt.dnaPoints, 400);
  assert.equal(receipt.absoluteDna, 400);
  assert.equal(receipt.dnaLoot, 0);
  assert.ok(receipt.hero);
  assert.equal(receipt.hero?.species, 'Земноводный Владыка');

  const returnUrl = buildAdventureResultUrl(parsed, receipt);
  assert.ok(returnUrl.startsWith('https://spore-space.vercel.app/#result='));
  assert.equal(returnUrl.includes('?'), false, 'home_resupply return URL must have zero query parameters');
  const decoded = JSON.parse(decodeBase64UrlUtf8(returnUrl.split('#result=')[1]));
  assert.equal(decoded.status, 'home_resupply');
  assert.equal(decoded.squadSurvivors.length, 2);
  assert.equal(decoded.absoluteDna, 400);
  assert.equal(decoded.dnaPoints, 400);
  assert.equal(decoded.dnaLoot, 0);
  assert.ok(String(decoded.resupplyId).startsWith('res_'));
  assert.equal(decoded.missionInstanceId, decoded.resupplyId);
  assert.equal(decoded.hero.species, 'Земноводный Владыка');
});

test('planetRegistry resolves planetTemplateId & seed % 6 deterministically and lazy-loads all 6 handcrafted planets', async () => {
  assert.equal(ADVENTURE_PLANET_IDS.length, 6);
  assert.equal(resolvePlanetTemplateId({ planetTemplateId: 'p06_sky_islands_wings', seed: 1 }), 'p06_sky_islands_wings');
  assert.equal(resolvePlanetTemplateId({ seed: 0 }), ADVENTURE_PLANET_IDS[0]);
  assert.equal(resolvePlanetTemplateId({ seed: 5 }), ADVENTURE_PLANET_IDS[5]);
  assert.equal(resolvePlanetTemplateId({ seed: 11 }), ADVENTURE_PLANET_IDS[5]);

  for (const id of ADVENTURE_PLANET_IDS) {
    const planet = await loadAdventurePlanet(id);
    assert.equal(planet.id, id);
    assert.ok(planet.title.length > 3);
    assert.ok(planet.arenaRadius >= 55);
  }

  const skyPlanet = await loadAdventurePlanet('p06_sky_islands_wings');
  assert.equal(skyPlanet.isSkyWorld, true);
  assert.ok(skyPlanet.platforms.length >= 11, `expected >= 11 sky islands, got ${skyPlanet.platforms.length}`);
  assert.ok((skyPlanet.updrafts?.length ?? 0) >= 4, 'sky islands must have thermal updraft columns');
  // Spawn island surface at playerSpawn should be y = 0
  const spawnFloor = getAdventurePlanetGroundHeightAt(
    skyPlanet,
    skyPlanet.playerSpawn.x,
    skyPlanet.playerSpawn.z,
    1.0
  );
  assert.ok(spawnFloor >= -0.05 && spawnFloor <= 0.5, `expected spawn island surface near y=0, got ${spawnFloor}`);
  // Open sky void between islands should drop to voidFloorY
  const voidFloor = getAdventurePlanetGroundHeightAt(skyPlanet, 68, 68, 1.0);
  assert.equal(voidFloor, skyPlanet.voidFloorY ?? -16);
});

test('Part I: getNextXpForLevel & normalizeProgression prevent nextXp=60 reset on high-level saves and home_visit syncs stage2DnaReserve', () => {
  assert.equal(getNextXpForLevel(1), 60);
  assert.ok(getNextXpForLevel(15) >= 10000, `lvl 15 nextXp expected >=10000, got ${getNextXpForLevel(15)}`);
  assert.ok(getNextXpForLevel(17) >= 20000, `lvl 17 nextXp expected >=20000, got ${getNextXpForLevel(17)}`);

  const corrupted = normalizeProgression({
    level: 17,
    xp: 520,
    nextXp: 60,
    unspentStatPoints: 3,
    bonusStats: { physique: 5, agility: 4, stamina: 4, health: 6, intellect: 3, leadership: 2 },
  });
  assert.equal(corrupted.level, 17);
  assert.equal(corrupted.nextXp, getNextXpForLevel(17));
  assert.equal(corrupted.xp, 520);

  // Killing a single mob (+25 XP) must NOT auto-level from 17 -> 18!
  const afterKill = awardPlayerXp(corrupted, 25);
  assert.equal(afterKill.leveledUp, false);
  assert.equal(afterKill.updated.level, 17);
  assert.equal(afterKill.updated.xp, 545);
  assert.equal(afterKill.updated.nextXp, getNextXpForLevel(17));

  // home_visit with stage2DnaReserve replaces stale dnaPoints AND preserves native level 17 progression
  const homeSave = createPresetSave('amphibian');
  homeSave.dnaPoints = 999;
  homeSave.progression = {
    level: 17,
    xp: 400,
    nextXp: 60, // intentionally corrupted input
    unspentStatPoints: 2,
    bonusStats: { physique: 8, agility: 5, stamina: 6, health: 7, intellect: 4, leadership: 3 },
  };
  const visitMission = parseSpaceMissionPayload(
    encodeBase64UrlUtf8(
      JSON.stringify({
        mode: 'home_visit',
        missionInstanceId: 'visit_dna_sync',
        returnUrl: 'https://spore-space.vercel.app',
        planetId: 'home',
        planetName: 'Дом',
        seed: 7,
        biome: 'lush',
        gravity: 1,
        skyColor: '#87ceeb',
        questType: 'labyrinth',
        difficulty: 1,
        stage2DnaReserve: 420,
        hero: {
          species: homeSave.species,
          diet: homeSave.diet,
          appearance: homeSave.appearance,
          heroLevel: 1, // must NOT overwrite native level 17!
          stats: homeSave.stats,
          heroPartsSnapshot: [],
        },
        squad: [],
      })
    )
  );
  assert.ok(visitMission);
  assert.equal(visitMission.stage2DnaReserve, 420);

  const synced = syncHomeSaveFromSpaceVisit(homeSave, visitMission).save;
  assert.equal(synced.dnaPoints, 420, 'stage2DnaReserve must sync into save.dnaPoints');
  assert.equal(synced.progression.level, 17, 'home_visit must never reset native level');
  assert.equal(synced.progression.nextXp, getNextXpForLevel(17), 'nextXp must be repaired on home_visit');

  const receipt = buildHomeResupplyResult(synced, visitMission);
  assert.equal(receipt.dnaPoints, 420);

  // buildAdventureTempSave also normalizes nextXp for heroLevel
  const advMission = createTargetedTestMission(homeSave, 'boss');
  const advSave = buildAdventureTempSave(advMission);
  assert.equal(advSave.progression.level, 17);
  assert.equal(advSave.progression.nextXp, getNextXpForLevel(17));
});

test('Part II: adventureBossSystem scales HP x5, cycles 4 archetypes, enforces 66%/33% phases and Artillery Phase 2 melee shield', () => {
  const seenArchetypes = new Set<string>();
  for (let s = 0; s < 4; s++) {
    seenArchetypes.add(resolveAdventureBossArchetype(1000 + s, 'ice'));
  }
  assert.equal(seenArchetypes.size, 4, 'all 4 boss archetypes must be deterministically reachable');
  assert.equal(Object.keys(ADVENTURE_BOSS_ARCHETYPES).length, 4);

  const hpDiff3 = computeAdventureBossMaxHp(1400, 3, 10);
  const hpDiff5 = computeAdventureBossMaxHp(1400, 5, 16);
  assert.ok(hpDiff3 >= 5000, `expected 5x super-boss HP >= 5000, got ${hpDiff3}`);
  assert.ok(hpDiff5 > hpDiff3, 'higher difficulty & hero level must increase boss HP');

  // Artillery Leviathan Phase 2 melee shield (-40% melee damage)
  const artBoss = createAdventureBossRuntime({
    id: 'boss_art',
    name: 'Артиллерийский Левиафан',
    biome: 'ice',
    seed: 1002,
    difficulty: 3,
    heroLevel: 10,
    baseHp: 1400,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'artillery_leviathan',
  });
  assert.equal(getAdventureBossPhase(artBoss.hp, artBoss.maxHp), 1);
  // Drop boss to 55% HP -> Phase 2
  const dropDmg = Math.round(artBoss.maxHp * 0.45);
  applyDamageToAdventureBoss(artBoss, dropDmg, 'ranged');
  assert.equal(artBoss.phase, 2);
  assert.equal(artBoss.meleeShieldActive, true, 'Artillery Leviathan must activate melee shield in Phase 2');

  const hpBeforeMelee = artBoss.hp;
  const dealtMelee = applyDamageToAdventureBoss(artBoss, 100, 'melee');
  assert.equal(dealtMelee.applied, 60, 'melee shield must reduce melee damage by 40%');
  assert.equal(artBoss.hp, hpBeforeMelee - 60);

  const hpBeforeRanged = artBoss.hp;
  const dealtRanged = applyDamageToAdventureBoss(artBoss, 100, 'ranged');
  assert.equal(dealtRanged.applied, 100, 'ranged attacks bypass melee shield');
  assert.equal(artBoss.hp, hpBeforeRanged - 100);

  // Drop boss below 33% -> Phase 3
  applyDamageToAdventureBoss(artBoss, Math.round(artBoss.maxHp * 0.3), 'ranged');
  assert.equal(artBoss.phase, 3);

  // Stepping boss spawns cast warnings / telegraphs / projectiles cleanly
  let spawnedAbility = false;
  let rngState = 42;
  const rng = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0xffffffff;
  };
  for (let i = 0; i < 60; i++) {
    const out = stepAdventureBoss(
      artBoss,
      0.1,
      { id: 'player', x: 10, y: 0, z: 0, isPlayer: true },
      3,
      72,
      () => 0,
      rng
    );
    if (
      artBoss.telegraphs.length > 0 ||
      out.projectiles.length > 0 ||
      out.areaImpacts.length > 0
    ) {
      spawnedAbility = true;
      break;
    }
  }
  assert.equal(spawnedAbility, true, 'boss AI must emit fair telegraphed or artillery attacks');
});

test('Part II: 15x15 labyrinthGenerator produces 26m walls, 20m fly ceiling, 12-18 enemies, 4 trap types, LOS walls, and fog-of-war minimap', () => {
  const lab = generateAdventureLabyrinth(7777, 3, 10);
  assert.equal(lab.gridSize, 15);
  assert.equal(LABYRINTH_WALL_HEIGHT, 26);
  assert.equal(LABYRINTH_FLY_CEILING_Y, 20);
  assert.equal(lab.keys.length, 3);
  assert.ok(
    lab.enemies.length >= 12 && lab.enemies.length <= 18,
    `expected 12..18 labyrinth enemies, got ${lab.enemies.length}`
  );
  assert.equal(lab.enemies.filter((e) => e.isVaultMiniBoss).length, 1);
  assert.equal(lab.enemies.filter((e) => e.isEliteKeyGuard).length, 3);

  const trapKinds = new Set(lab.traps.map((t) => t.kind));
  assert.ok(trapKinds.has('floor_spikes'), 'must include floor_spikes trap');
  assert.ok(trapKinds.has('wall_jet'), 'must include wall_jet trap');
  assert.ok(trapKinds.has('sliding_laser'), 'must include sliding_laser trap');
  assert.ok(trapKinds.has('stun_mine'), 'must include stun_mine trap');

  // LOS across any solid interior labyrinth wall must return false
  const innerWall = lab.walls.find((w) => w.col >= 2 && w.col <= 12 && w.row >= 2 && w.row <= 12);
  assert.ok(innerWall, 'labyrinth must contain solid interior walls');
  assert.equal(
    hasLabyrinthLineOfSight(
      lab,
      innerWall.x - lab.cellSize,
      innerWall.z,
      innerWall.x + lab.cellSize,
      innerWall.z
    ),
    false,
    'LOS across a solid labyrinth wall must be blocked'
  );

  // Fog-of-war minimap starts mostly hidden and reveals cells near player
  const explored = new Uint8Array(lab.gridSize * lab.gridSize);
  revealLabyrinthFog(lab, explored, lab.playerSpawn.x, lab.playerSpawn.z);
  const mini = buildLabyrinthMinimapSnapshot(
    lab,
    explored,
    lab.playerSpawn.x,
    lab.playerSpawn.z,
    0,
    new Set()
  );
  assert.equal(mini.gridSize, 15);
  assert.equal(mini.cells.length, 15 * 15);
  assert.ok(mini.exploredCount > 0 && mini.exploredCount < mini.totalOpenCells / 2);
});

test('Part II: safariWaveSystem escalates Wave 1 -> 2 -> 3 with Elite Alpha and grants wave bonus loot', () => {
  assert.equal(SAFARI_WAVE_INTERVAL_SEC, 30);
  const wState = createInitialSafariWaveState();
  assert.equal(wState.waveNumber, 0);

  let rngSeed = 101;
  const rng = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 0xffffffff;
  };
  const wave1 = buildSafariWaveEnemies({
    waveNumber: 1,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });
  const wave2 = buildSafariWaveEnemies({
    waveNumber: 2,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });
  const wave3 = buildSafariWaveEnemies({
    waveNumber: 3,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });

  assert.equal(wave1.length, 3);
  assert.equal(wave2.length, 5);
  assert.ok(wave2.some((e) => e.isRanged), 'Wave 2 must include ranged enemies');
  assert.ok(wave3.length >= 5);
  assert.ok(wave3.some((e) => e.isEliteAlpha), 'Wave 3+ must include an Elite Alpha');

  const bonus = computeSafariWaveBonusLoot(
    {
      ...wState,
      waveNumber: 3,
      wavesSurvived: 3,
      elitesKilled: 1,
      totalWaveKills: 12,
    },
    2
  );
  assert.ok(bonus.bonusDna > 0);
  assert.ok(bonus.bonusCredits > 0);
});

test('Rebalance: Boss HP scales from ~3500 (Diff 1, 1 phase) to ~11000 (Diff 5, 3 phases)', () => {
  assert.equal(getAdventureBossMaxPhases(1), 1);
  assert.equal(getAdventureBossMaxPhases(2), 2);
  assert.equal(getAdventureBossMaxPhases(3), 3);
  assert.equal(getAdventureBossMaxPhases(5), 3);

  const hpDiff1Lvl1 = computeAdventureBossMaxHp(1450, 1, 1);
  const hpDiff1Lvl12 = computeAdventureBossMaxHp(1450, 1, 12);
  const hpDiff2 = computeAdventureBossMaxHp(1450, 2, 10);
  const hpDiff3 = computeAdventureBossMaxHp(1450, 3, 10);
  const hpDiff5Lvl1 = computeAdventureBossMaxHp(1450, 5, 1);
  const hpDiff5Lvl12 = computeAdventureBossMaxHp(1450, 5, 12);

  assert.ok(hpDiff1Lvl1 >= 3400 && hpDiff1Lvl1 <= 3650, `Diff 1 Lvl 1 HP expected ~3500, got ${hpDiff1Lvl1}`);
  assert.ok(hpDiff1Lvl12 >= 3450 && hpDiff1Lvl12 <= 3750, `Diff 1 Lvl 12 HP expected ~3600, got ${hpDiff1Lvl12}`);
  assert.ok(hpDiff2 > hpDiff1Lvl12 && hpDiff3 > hpDiff2, 'HP must grow cleanly with difficulty');
  assert.ok(hpDiff5Lvl1 >= 10800 && hpDiff5Lvl1 <= 11200, `Diff 5 Lvl 1 HP expected ~11000, got ${hpDiff5Lvl1}`);
  assert.ok(hpDiff5Lvl12 >= 11000 && hpDiff5Lvl12 <= 11700, `Diff 5 Lvl 12 HP expected ~11360, got ${hpDiff5Lvl12}`);

  // Difficulty 1 boss must stay permanently in Phase 1 (maxPhases = 1)
  const diff1Boss = createAdventureBossRuntime({
    id: 'boss_d1',
    name: 'Крио-Колосс',
    biome: 'ice',
    seed: 1002,
    difficulty: 1,
    heroLevel: 10,
    baseHp: 1450,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'artillery_leviathan',
  });
  assert.equal(diff1Boss.maxPhases, 1);
  applyDamageToAdventureBoss(diff1Boss, Math.round(diff1Boss.maxHp * 0.8), 'ranged');
  assert.equal(diff1Boss.phase, 1, 'Difficulty 1 boss must never enter Phase 2');
  assert.equal(diff1Boss.meleeShieldActive, false, 'Difficulty 1 Artillery boss must not trigger Phase 2 shield');

  // Difficulty 2 boss has 2 phases and transitions at <= 50% HP
  const diff2Boss = createAdventureBossRuntime({
    id: 'boss_d2',
    name: 'Крио-Колосс',
    biome: 'ice',
    seed: 1002,
    difficulty: 2,
    heroLevel: 10,
    baseHp: 1450,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'berserker_titan',
  });
  assert.equal(diff2Boss.maxPhases, 2);
  applyDamageToAdventureBoss(diff2Boss, Math.round(diff2Boss.maxHp * 0.4), 'ranged');
  assert.equal(diff2Boss.phase, 1, 'Diff 2 boss stays Phase 1 at 60% HP');
  applyDamageToAdventureBoss(diff2Boss, Math.round(diff2Boss.maxHp * 0.25), 'ranged');
  assert.equal(diff2Boss.phase, 2, 'Diff 2 boss enters Phase 2 at 35% HP');
  applyDamageToAdventureBoss(diff2Boss, Math.round(diff2Boss.maxHp * 0.25), 'ranged');
  assert.equal(diff2Boss.phase, 2, 'Diff 2 boss caps at Phase 2');
});

test('Rebalance: Expanded Fortress Siege & Distinct Variety Across All 6 Handcrafted Planets', async () => {
  const fortress = await loadAdventurePlanet('p04_toxic_fortress');
  assert.ok(fortress.arenaRadius >= 105, `Fortress arenaRadius must be large (>=105), got ${fortress.arenaRadius}`);
  assert.equal(fortress.shieldGenerators?.length, 2, 'Fortress must have 2 destructible shield generators');
  assert.ok(fortress.turrets.length >= 6, `Fortress must have >= 6 turrets, got ${fortress.turrets.length}`);
  assert.ok(fortress.enemies.length >= 16, `Fortress must have >= 16 garrison units, got ${fortress.enemies.length}`);
  assert.ok(fortress.walls.filter((w) => w.isGate).length >= 2, 'Fortress must have outer and inner gates');

  const ruins = await loadAdventurePlanet('p03_crystal_ruins_puzzle');
  assert.ok(ruins.arenaRadius >= 80);
  assert.ok(ruins.enemies.length >= 10, `Crystal Ruins must have >= 10 guards, got ${ruins.enemies.length}`);
  assert.ok(ruins.turrets.length >= 2, 'Crystal Ruins must include defense turrets');
  assert.ok(ruins.traps.length >= 4, 'Crystal Ruins must include pulse traps');

  const safari = await loadAdventurePlanet('p05_desert_safari');
  assert.ok(safari.arenaRadius >= 90);
  assert.ok(safari.enemies.length >= 6, 'Desert Safari must have >= 6 initial predators');
  assert.ok(safari.traps.length >= 3, 'Desert Safari must include sand geyser hazards');

  const sky = await loadAdventurePlanet('p06_sky_islands_wings');
  assert.ok(sky.arenaRadius >= 88);
  assert.ok(sky.platforms.length >= 11, 'Sky Islands must have >= 11 floating islands');
  assert.ok((sky.updrafts?.length ?? 0) >= 4, 'Sky Islands must have thermal updrafts');
  assert.ok(sky.turrets.length >= 2, 'Sky Islands must include sky turrets');
  assert.ok(sky.enemies.length >= 10, 'Sky Islands must have >= 10 enemies');

  const bossArena = await loadAdventurePlanet('p02_ice_boss_arena');
  assert.ok(bossArena.arenaRadius >= 72);
  assert.ok(bossArena.traps.length >= 3, 'Ice Boss Arena must include cryo-geyser hazards');

  // Verify targeted dev-test missions set intended difficulties & templates
  const save = createPresetSave('amphibian');
  const mBoss1 = createTargetedTestMission(save, 'boss');
  const mBoss5 = createTargetedTestMission(save, 'boss5');
  const mFort = createTargetedTestMission(save, 'fortress');
  assert.equal(mBoss1.difficulty, 1);
  assert.equal(mBoss5.difficulty, 5);
  assert.equal(mFort.planetTemplateId, 'p04_toxic_fortress');
  assert.equal(mFort.questType, 'base_assault');
});

test('Targeted Patch: adventure defeat receipt zeroes all loot & trophies while keeping earned XP', () => {
  const save = createPresetSave('amphibian');
  const mission = createRandomTestMission(save);
  const receipt = buildAdventureResultPayload({
    mission,
    status: 'defeat',
    objectiveCompleted: false,
    kills: 8,
    relics: ['Реликвия Бездны'],
    capturedCreatures: ['Крио-Зверь'],
    planetConquered: true,
    survivingSquad: [],
    bonusDnaLoot: 450,
    bonusCreditsLoot: 900,
    bossDefeated: true,
  });

  assert.equal(receipt.status, 'defeat');
  assert.ok(receipt.xpGained > 0, `defeat must preserve positive XP, got ${receipt.xpGained}`);
  assert.equal(receipt.dnaLoot, 0, 'defeat must yield 0 dnaLoot');
  assert.equal(receipt.creditsLoot, 0, 'defeat must yield 0 creditsLoot');
  assert.deepEqual(receipt.relics, [], 'defeat must yield empty relics');
  assert.deepEqual(receipt.capturedCreatures, [], 'defeat must yield empty capturedCreatures');
  assert.equal(receipt.planetConquered, false, 'defeat must never conquer planet');
});

test('Targeted Patch: shipCrewCapacity (3..6), selective boarding export, and safe home_visit sync preserving non-boarded warriors', () => {
  assert.equal(BOARDED_SQUAD_IDS_STORAGE_KEY, 'evo_shore_boarded_squad_ids_v1');
  assert.equal(clampShipCrewCapacity(undefined), 3);
  assert.equal(clampShipCrewCapacity(1), 3);
  assert.equal(clampShipCrewCapacity(4), 4);
  assert.equal(clampShipCrewCapacity(6), 6);
  assert.equal(clampShipCrewCapacity(9), 6);

  // Build home save with 6 recruited warriors
  const homeSave = createPresetSave('amphibian');
  homeSave.eraIndex = 6;
  homeSave.squad.members = [1, 2, 3, 4, 5, 6].map((idx) => ({
    id: `w_${idx}`,
    name: `Боец ${idx}`,
    role: idx === 1 ? 'guardian' : idx % 2 === 0 ? 'archer' : 'infantry',
    recruited: true,
    level: idx === 2 ? 5 : 2,
    xp: 10,
    nextXp: 150,
    hp: 120,
    maxHp: 120,
    isCommander: idx === 1,
    upgradeTier: 1,
    reviveTimer: 0,
  }));

  // Default boarding selection with capacity 3 prioritizes Commander then highest level
  const defaultPick3 = computeDefaultBoardedSquadSelection(homeSave.squad.members, 3, null);
  assert.equal(defaultPick3.length, 3);
  assert.equal(defaultPick3[0], 'w_1', 'Commander should be prioritized first');
  assert.equal(defaultPick3[1], 'w_2', 'Highest-level warrior should be picked second');

  // Selective Stage 2 -> Stage 3 payload sends ONLY selected 3 warriors
  const selectedForFlight = ['w_1', 'w_2', 'w_3'];
  const stage3Payload = buildStage2ToSpacePayload(
    homeSave,
    undefined,
    'https://home.example',
    selectedForFlight
  );
  assert.deepEqual(
    stage3Payload.squad.map((m) => m.id),
    selectedForFlight,
    'Only selected boarded warriors must be sent to Stage 3'
  );

  // Return from Stage 3 in home_visit with shipCrewCapacity=4:
  // w_1 and w_3 survived (w_1 leveled up to 4), w_2 DIED in space; w_4, w_5, w_6 stayed home!
  const encodedVisit = encodeBase64UrlUtf8(
    JSON.stringify({
      mode: 'home_visit',
      missionInstanceId: 'visit_cap4',
      returnUrl: STAGE3_URL,
      planetId: 'home_planet',
      planetName: 'Родная планета',
      shipCrewCapacity: 4,
      hero: {
        species: homeSave.species,
        diet: homeSave.diet,
        appearance: homeSave.appearance,
        heroLevel: 6,
        stats: homeSave.stats,
        heroPartsSnapshot: homeSave.parts,
      },
      squad: [
        { id: 'w_1', name: 'Боец 1', role: 'guardian', level: 4, maxHp: 160, isCommander: true, upgradeTier: 2 },
        { id: 'w_3', name: 'Боец 3', role: 'infantry', level: 3, maxHp: 140, isCommander: false, upgradeTier: 1 },
      ],
    })
  );
  const parsedVisit = parseSpaceMissionPayload(encodedVisit);
  assert.ok(parsedVisit);
  assert.equal(parsedVisit.shipCrewCapacity, 4);

  const synced = syncHomeSaveFromSpaceVisit(homeSave, parsedVisit, selectedForFlight);
  assert.equal(synced.summary.fallenCount, 1, 'Only w_2 (who actually boarded and fell) counts as fallen');
  const remainingIds = synced.save.squad.members.filter((m) => m.recruited).map((m) => m.id);
  assert.deepEqual(
    remainingIds,
    ['w_1', 'w_3', 'w_4', 'w_5', 'w_6'],
    'Staying-home warriors w_4, w_5, w_6 MUST NOT be deleted when returning from space'
  );
  const updatedW1 = synced.save.squad.members.find((m) => m.id === 'w_1');
  assert.equal(updatedW1?.level, 4, 'Surviving boarded warrior w_1 must keep orbital level-up');
  assert.equal(updatedW1?.maxHp, 160);

  // Returning to orbit with 4 selected warriors (after capacity upgraded to 4) sends strictly those 4
  const resupply = buildHomeResupplyResult(synced.save, parsedVisit, ['w_1', 'w_3', 'w_4', 'w_5']);
  assert.deepEqual(
    resupply.squadSurvivors.map((m) => m.id),
    ['w_1', 'w_3', 'w_4', 'w_5']
  );

  // Edge case: player launched solo (boardedIds = []), returns with empty squad -> ALL home warriors stay alive!
  const soloVisit = syncHomeSaveFromSpaceVisit(
    homeSave,
    { ...parsedVisit, squad: [] },
    []
  );
  assert.equal(soloVisit.summary.fallenCount, 0);
  assert.equal(soloVisit.save.squad.members.filter((m) => m.recruited).length, 6);
});

test('Adventure Mode isolation: tickNeeds freezes hunger, thirst, and fatigue while keeping stamina & HP regen active', () => {
  const save = createPresetSave('amphibian');
  const metrics = computeCreatureStats(save.parts, save.diet);
  const initialNeeds = {
    hp: 60,
    stamina: 80,
    hunger: 75,
    thirst: 68,
    waterReserve: 100,
    fatigue: 22,
    foodHealBuffer: 15,
    eatCooldown: 0,
  };

  // Adventure Mode (freezeSurvivalNeeds: true) while sprinting
  const advSprint = tickNeeds(initialNeeds, 2.0, metrics.derived, {
    isSprinting: true,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isGliding: false,
    isAirborne: false,
    isDaytime: true,
    freezeSurvivalNeeds: true,
  });
  assert.equal(advSprint.hunger, 75, 'Adventure Mode must freeze hunger completely');
  assert.equal(advSprint.thirst, 68, 'Adventure Mode must freeze thirst completely');
  assert.equal(advSprint.fatigue, 22, 'Adventure Mode must freeze fatigue completely');
  assert.ok(advSprint.stamina < 80, 'Stamina must still drain while sprinting in Adventure Mode');
  assert.ok(advSprint.hp > 60, 'Passive + foodHealBuffer HP regen must still work in Adventure Mode');

  // Adventure Mode idle regenerates stamina while keeping survival needs frozen
  const advIdle = tickNeeds({ ...advSprint }, 2.0, metrics.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isGliding: false,
    isAirborne: false,
    isDaytime: true,
    freezeSurvivalNeeds: true,
  });
  assert.equal(advIdle.hunger, 75);
  assert.equal(advIdle.thirst, 68);
  assert.equal(advIdle.fatigue, 22);
  assert.ok(advIdle.stamina > advSprint.stamina, 'Stamina must still recover when idle in Adventure Mode');

  // Home Island default (freezeSurvivalNeeds omitted/false) must still drain hunger/thirst/fatigue normally
  const homeTick = tickNeeds(initialNeeds, 10.0, metrics.derived, {
    isSprinting: true,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isGliding: false,
    isAirborne: false,
    isDaytime: true,
  });
  assert.ok(homeTick.hunger < 75, 'Home Island must still drain hunger normally');
  assert.ok(homeTick.thirst < 68, 'Home Island must still drain thirst normally');
  assert.ok(homeTick.fatigue > 22, 'Home Island must still accumulate fatigue normally');
});

test('DNA-SYNC Stage2: launch & home_resupply emit exact absoluteDna/dnaPoints/resupplyId/dnaLoot=0, and home_visit uses strict assignment (=) without doubling', () => {
  assert.equal(APPLIED_HOME_VISIT_ID_STORAGE_KEY, 'evo_shore_applied_home_visit_id');

  const homeSave = createPresetSave('amphibian');
  homeSave.eraIndex = 6;
  homeSave.dnaPoints = 1350;

  // 1) Launch to Stage 3 (#dna=) carries BOTH absoluteDna and dnaPoints with exact live value
  const payload = buildStage2ToSpacePayload(homeSave);
  assert.equal(payload.absoluteDna, 1350);
  assert.equal(payload.dnaPoints, 1350);

  const launchUrl = buildStage3HandoffUrl(homeSave);
  const launchDecoded = JSON.parse(decodeBase64UrlUtf8(launchUrl.split('#dna=')[1]));
  assert.equal(launchDecoded.absoluteDna, 1350);
  assert.equal(launchDecoded.dnaPoints, 1350);

  // 2) home_visit with absoluteDna assigns (=) strictly and NEVER doubles even if legacy dnaPoints is also set
  const rawVisitAbs = encodeBase64UrlUtf8(
    JSON.stringify({
      mode: 'home_visit',
      missionInstanceId: 'visit_abs_100',
      returnUrl: 'https://spore-space.vercel.app',
      planetId: 'home_planet',
      planetName: 'Родной Остров',
      seed: 1,
      biome: 'lush',
      gravity: 1,
      skyColor: '#87ceeb',
      questType: 'labyrinth',
      difficulty: 1,
      absoluteDna: 1350,
      stage2DnaReserve: 900,
      dnaPoints: 1350,
      hero: {
        species: homeSave.species,
        diet: homeSave.diet,
        appearance: homeSave.appearance,
        heroLevel: 6,
        stats: homeSave.stats,
        heroPartsSnapshot: [],
      },
      squad: [],
    })
  );
  const parsedAbs = parseSpaceMissionPayload(rawVisitAbs);
  assert.ok(parsedAbs);
  assert.equal(parsedAbs.absoluteDna, 1350);
  assert.equal(parsedAbs.stage2DnaReserve, 900);

  const syncedAbs = syncHomeSaveFromSpaceVisit(homeSave, parsedAbs).save;
  assert.equal(
    syncedAbs.dnaPoints,
    1350,
    'absoluteDna takes priority and assigns (=) 1350 instead of doubling to 2700'
  );

  // 3) home_visit with explicit absoluteDna: 0 assigns 0 strictly
  const parsedZero = parseSpaceMissionPayload(
    encodeBase64UrlUtf8(
      JSON.stringify({
        mode: 'home_visit',
        missionInstanceId: 'visit_zero_101',
        returnUrl: 'https://spore-space.vercel.app',
        planetId: 'home_planet',
        planetName: 'Родной Остров',
        seed: 1,
        biome: 'lush',
        gravity: 1,
        skyColor: '#87ceeb',
        questType: 'labyrinth',
        difficulty: 1,
        absoluteDna: 0,
        hero: {
          species: homeSave.species,
          diet: homeSave.diet,
          appearance: homeSave.appearance,
          heroLevel: 6,
          stats: homeSave.stats,
          heroPartsSnapshot: [],
        },
        squad: [],
      })
    )
  );
  assert.ok(parsedZero);
  assert.equal(parsedZero.absoluteDna, 0);
  assert.equal(syncHomeSaveFromSpaceVisit(homeSave, parsedZero).save.dnaPoints, 0);

  // 4) home_resupply receipt overrides stale save.dnaPoints with liveDnaPoints, keeps dnaLoot=0, and adds res_ resupplyId
  const staleSave = { ...homeSave, dnaPoints: 200 };
  const resupply = buildHomeResupplyResult(staleSave, parsedAbs, undefined, 1780);
  assert.equal(resupply.status, 'home_resupply');
  assert.equal(resupply.dnaLoot, 0);
  assert.equal(resupply.absoluteDna, 1780);
  assert.equal(resupply.dnaPoints, 1780);
  assert.ok(typeof resupply.resupplyId === 'string' && resupply.resupplyId.startsWith('res_'));
  assert.equal(resupply.missionInstanceId, resupply.resupplyId);

  // 5) compactHeroPartsSnapshot strips extra morph keys so URL stays compact
  const compact = compactHeroPartsSnapshot([
    { slot: 'body', partId: 'body_amphibian_3', attachment: 'mid', scale: 1.1234, length: 1.4, width: 1.2, posY: 0.1, posZ: -0.2 },
  ]);
  assert.deepEqual(Object.keys(compact[0]).sort(), ['attachment', 'partId', 'scale', 'slot']);
  assert.equal(compact[0].scale, 1.12);

  // 6) unified launchToSpace builds clean #dna= and #result= URLs with live DNA and never strips hash
  const launchOutUrl = launchToSpace({
    mode: 'launch',
    save: staleSave,
    liveDna: 2450,
  });
  assert.ok(launchOutUrl.startsWith(`${STAGE3_URL}/#dna=`));
  const launchJson = JSON.parse(decodeBase64UrlUtf8(launchOutUrl.split('#dna=')[1]));
  assert.equal(launchJson.absoluteDna, 2450);
  assert.equal(launchJson.dnaPoints, 2450);
  assert.deepEqual(Object.keys(launchJson.heroPartsSnapshot[0]).sort(), ['attachment', 'partId', 'scale', 'slot']);

  const resupplyOutUrl = launchToSpace({
    mode: 'home_resupply',
    save: staleSave,
    liveDna: 3120,
    homeVisitMission: {
      missionInstanceId: 'old_visit_9',
      planetId: 'home',
      returnUrl: 'https://spore-space.vercel.app/?stale=1#old',
    },
  });
  assert.ok(resupplyOutUrl.startsWith('https://spore-space.vercel.app/#result='));
  assert.equal(resupplyOutUrl.includes('?'), false, 'returnUrl query params must be stripped before #result=');
  const resupplyJson = JSON.parse(decodeBase64UrlUtf8(resupplyOutUrl.split('#result=')[1]));
  assert.equal(resupplyJson.status, 'home_resupply');
  assert.equal(resupplyJson.absoluteDna, 3120);
  assert.equal(resupplyJson.dnaPoints, 3120);
  assert.equal(resupplyJson.dnaLoot, 0);
  assert.ok(String(resupplyJson.resupplyId).startsWith('res_'));
  assert.equal(resupplyJson.missionInstanceId, resupplyJson.resupplyId);
  assert.deepEqual(Object.keys(resupplyJson.hero.heroPartsSnapshot[0]).sort(), ['attachment', 'partId', 'scale', 'slot']);
});




