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
  STAGE3_URL,
  SpaceToAdventureMission,
  buildAdventureResultUrl,
  buildCleanUrlAfterMissionHandoff,
  buildHomeResupplyResult,
  buildStage2ToSpacePayload,
  buildStage3HandoffUrl,
  extractMissionFromUrl,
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
  generateAdventureArenaLayout,
} from './adventureMode';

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
  assert.ok(url.startsWith(`${STAGE3_URL}/?from=${encodeURIComponent('https://stage2.example.com')}#dna=`));
  const encodedPart = url.split('#dna=')[1];
  const decoded = JSON.parse(decodeBase64UrlUtf8(encodedPart));
  assert.equal(decoded.species, 'Звёздный Прыгун');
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
  assert.equal(synced.dnaPoints, 550, 'incoming orbital DNA must be added');
  assert.ok(
    synced.progression.level > homeSave.progression.level || synced.progression.xp > homeSave.progression.xp,
    'incoming orbital XP must be applied'
  );
  assert.equal(synced.squad.members.length, 2, 'fallen archer_dead must be removed from active squad');
  assert.equal(synced.squad.members.find((m) => m.id === 'cmd_1')?.level, 8);
  assert.equal(synced.squad.members.find((m) => m.id === 'flier_alive')?.level, 5);

  const receipt = buildHomeResupplyResult(synced, parsed);
  assert.equal(receipt.status, 'home_resupply');
  assert.equal(receipt.missionInstanceId, 'visit_42');
  assert.equal(receipt.squadSurvivors.length, 2);
  assert.equal(receipt.dnaPoints, 550);
  assert.ok(receipt.hero);
  assert.equal(receipt.hero?.species, 'Земноводный Владыка');

  const returnUrl = buildAdventureResultUrl(parsed, receipt);
  const decoded = JSON.parse(decodeBase64UrlUtf8(returnUrl.split('#result=')[1]));
  assert.equal(decoded.status, 'home_resupply');
  assert.equal(decoded.squadSurvivors.length, 2);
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
  assert.ok(skyPlanet.platforms.length >= 6);
  // Spawn island surface at (0, 26) should be >= 0
  const spawnFloor = getAdventurePlanetGroundHeightAt(skyPlanet, 0, 26, 1.0);
  assert.ok(spawnFloor >= -0.05 && spawnFloor <= 0.5, `expected spawn island surface near y=0, got ${spawnFloor}`);
  // Open sky void between islands should drop to voidFloorY
  const voidFloor = getAdventurePlanetGroundHeightAt(skyPlanet, 45, 45, 1.0);
  assert.equal(voidFloor, skyPlanet.voidFloorY ?? -14);
});

