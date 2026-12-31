import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
  awardPlayerXp,
  getNextXpForLevel,
  normalizeProgression,
} from './stats';
import {
  MQTT_ECO_PRESENCE_INTERVAL_MS,
  buildEcoPresencePayload,
  buildEcoPresenceTopic,
} from '../net/mqttRoom';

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

test('extractMissionFromUrl, parseSpaceMissionPayload, and buildCleanUrlAfterMissionHandoff accept home_visit and ignore removed alien adventure mode', () => {
  const sampleHomeVisit: SpaceToAdventureMission = {
    mode: 'home_visit',
    missionInstanceId: 'visit_9001',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'home_planet',
    planetName: 'Родная Планета',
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

  const encoded = encodeBase64UrlUtf8(JSON.stringify(sampleHomeVisit));
  const rawHash = extractMissionFromUrl('', `#mission=${encoded}`);
  assert.equal(rawHash, encoded);

  const rawQuery = extractMissionFromUrl(`?mission=${encoded}&foo=1`, '');
  assert.equal(rawQuery, encoded);

  const parsed = parseSpaceMissionPayload(rawHash!);
  assert.ok(parsed);
  assert.equal(parsed.mode, 'home_visit');
  assert.equal(parsed.planetName, 'Родная Планета');
  assert.equal(parsed.room, '55');
  assert.equal(parsed.squad.length, 1);
  assert.equal(parsed.squad[0].isCommander, true);

  // Legacy alien-planet quest mode moved to Site 4 and must be ignored cleanly
  const legacyAlien = encodeBase64UrlUtf8(
    JSON.stringify({
      ...sampleHomeVisit,
      mode: 'adventure',
      planetId: 'pl_crystal_7',
    })
  );
  assert.equal(parseSpaceMissionPayload(legacyAlien), null);

  const clean = buildCleanUrlAfterMissionHandoff('/', '?foo=1&mission=abc', `#mission=${encoded}`);
  assert.equal(clean, '/?foo=1');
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
    questType: 'home',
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
        questType: 'home',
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
});

test('Targeted Patch: shipCrewCapacity (1..6), selective boarding export, and safe home_visit sync preserving non-boarded warriors', () => {
  assert.equal(BOARDED_SQUAD_IDS_STORAGE_KEY, 'evo_shore_boarded_squad_ids_v1');
  assert.equal(clampShipCrewCapacity(undefined), 3);
  assert.equal(clampShipCrewCapacity(0), 1);
  assert.equal(clampShipCrewCapacity(1), 1);
  assert.equal(clampShipCrewCapacity(2), 2);
  assert.equal(clampShipCrewCapacity(3), 3);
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
      questType: 'home',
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
        questType: 'home',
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

test('Co-op 2 <-> 3 mini-patch: 1..3 crew capacity, room/isHost/playerName in home_resupply, and eco presence beacon', () => {
  const save = createPresetSave('amphibian');
  save.dnaPoints = 888;
  save.squad.members = [1, 2, 3, 4].map((idx) => ({
    id: `u_${idx}`,
    name: `Воин ${idx}`,
    role: 'infantry',
    recruited: true,
    level: idx,
    xp: 0,
    nextXp: 100,
    hp: 120,
    maxHp: 120,
    isCommander: idx === 1,
    upgradeTier: 1,
    reviveTimer: 0,
  }));

  // 1) home_visit with co-op shipCrewCapacity = 1 or 2 parses cleanly without bumping to 3
  const visitCap1 = parseSpaceMissionPayload(
    encodeBase64UrlUtf8(
      JSON.stringify({
        mode: 'home_visit',
        missionInstanceId: 'visit_coop_1',
        returnUrl: STAGE3_URL,
        planetId: 'home_planet',
        planetName: 'Родная планета',
        shipCrewCapacity: 1,
        room: '47',
        isHost: false,
        playerName: 'Пилот-2',
        absoluteDna: 888,
        hero: {
          species: save.species,
          diet: save.diet,
          appearance: save.appearance,
          heroLevel: 5,
          stats: save.stats,
          heroPartsSnapshot: [],
        },
        squad: [],
      })
    )
  );
  assert.ok(visitCap1);
  assert.equal(visitCap1.shipCrewCapacity, 1);
  assert.equal(visitCap1.room, '47');
  assert.equal(visitCap1.isHost, false);
  assert.equal(visitCap1.playerName, 'Пилот-2');

  const pick1 = computeDefaultBoardedSquadSelection(save.squad.members, visitCap1.shipCrewCapacity!, null);
  assert.equal(pick1.length, 1);
  assert.equal(pick1[0], 'u_1');

  const pick2 = computeDefaultBoardedSquadSelection(save.squad.members, 2, null);
  assert.equal(pick2.length, 2);

  // 2) buildHomeResupplyResult & launchToSpace preserve room/isHost/playerName from homeVisitMission
  const resFromMission = buildHomeResupplyResult(save, visitCap1, ['u_1'], 888);
  assert.equal(resFromMission.room, '47');
  assert.equal(resFromMission.isHost, false);
  assert.equal(resFromMission.playerName, 'Пилот-2');

  // activeCoop overrides live host/name while keeping room
  const resFromActiveCoopUrl = launchToSpace({
    mode: 'home_resupply',
    save,
    liveDna: 910,
    selectedSquadIds: ['u_1'],
    homeVisitMission: visitCap1,
    activeCoop: { room: '47', isHost: true, playerName: 'Капитан-47' },
  });
  const decodedResupply = JSON.parse(decodeBase64UrlUtf8(resFromActiveCoopUrl.split('#result=')[1]));
  assert.equal(decodedResupply.status, 'home_resupply');
  assert.equal(decodedResupply.room, '47');
  assert.equal(decodedResupply.isHost, true);
  assert.equal(decodedResupply.playerName, 'Капитан-47');
  assert.equal(decodedResupply.absoluteDna, 910);
  assert.equal(decodedResupply.squadSurvivors.length, 1);

  // 3) Cross-ecosystem presence beacon topic & payload format
  assert.equal(MQTT_ECO_PRESENCE_INTERVAL_MS, 3000);
  assert.equal(buildEcoPresenceTopic('47'), 'artur-spore-eco-v1/room/47/presence');
  const beacon = buildEcoPresencePayload('peer_abc', 'Капитан-47', 1700000000000);
  assert.deepEqual(beacon, {
    peerId: 'peer_abc',
    playerName: 'Капитан-47',
    site: 'shore',
    location: 'Родная планета',
    ts: 1700000000000,
  });
});

