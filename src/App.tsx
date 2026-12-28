import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CreatureSaveData,
  Stage1TransferSummary,
  buildCleanUrlAfterHandoff,
  createPresetSave,
  extractStage1HandoffFromUrl,
  loadCreatureFromStorage,
  loadStage1Session,
  parseSporeAnalogDna,
  resolveStage1BackUrl,
  saveCreatureToStorage,
  saveStage1BackUrl,
  saveStage1Session,
} from './core/dnaContract';
import { CoopSessionConfig, isValidRoomCode, sanitizeRoomCode } from './core/multiplayerTypes';
import { PlayableSettlementId } from './core/factionsSystem';
import {
  CoopReconnectCheckpoint,
  DEFAULT_MQTT_COOP_SETTINGS,
  MqttCoopSessionConfig,
  MqttCoopSettings,
  MqttRoomClient,
  MqttRoomStatusSnapshot,
  MqttSettlementRecord,
  buildMqttPlayerMeta,
  clearCoopReconnectCheckpoint,
  clearMqttCoopSession,
  createDefaultMqttSettlements,
  isValidMqttRoomCode,
  loadCoopReconnectCheckpoint,
  loadMqttCoopSession,
  normalizeMqttRoomCode,
  saveMqttCoopSession,
} from './net/mqttRoom';
import { StartScreen } from './components/StartScreen';
import type { CoopReconnectRestoreTarget } from './components/WorldScene';
import {
  SpaceToAdventureMission,
  buildAdventureResultUrl,
  buildCleanUrlAfterMissionHandoff,
  buildHomeResupplyResult,
  clearAdventureSession,
  extractMissionFromUrl,
  hasAppliedHomeVisitId,
  loadAdventureSession,
  loadBoardedSquadIds,
  markAppliedHomeVisitId,
  navigateToSpaceUrl,
  parseSpaceMissionPayload,
  saveAdventureSession,
  saveBoardedSquadIds,
  saveShipCrewCapacity,
  syncHomeSaveFromSpaceVisit,
} from './core/spaceBridge';
import {
  buildAdventureTempSave,
  createRandomTestMission,
  createTargetedTestMission,
} from './core/adventureMode';
import type { AdventurePlanetDefinition } from './adventures/planetTypes';
import { loadAdventurePlanet } from './adventures/planetRegistry';
const CoopLobbyModal = lazy(() =>
  import('./components/CoopLobbyModal').then((m) => ({ default: m.CoopLobbyModal }))
);
const CreatureBuilder = lazy(() =>
  import('./components/CreatureBuilder').then((m) => ({ default: m.CreatureBuilder }))
);
const SettlementPickerModal = lazy(() =>
  import('./components/SettlementPickerModal').then((m) => ({ default: m.SettlementPickerModal }))
);
const WorldScene = lazy(() =>
  import('./components/WorldScene').then((m) => ({ default: m.WorldScene }))
);

function ScreenLoadingFallback({ label }: { label: string }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-[#0e2629] text-stone-100">
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-white/15 border-t-amber-400" />
      <p className="text-sm font-semibold text-amber-100">{label}</p>
    </div>
  );
}

type AppScreen = 'title' | 'editor' | 'world' | 'adventure';

export default function App() {
  const boot = useMemo(() => {
    // 0) CRITICAL: Check Stage 3 -> Stage 2 Mission (#mission= / ?mission= or sessionStorage)
    // - mode === 'adventure': NEVER touch localStorage['evo_shore_pack_save_v1']!
    // - mode === 'home_visit': load home planet save, sync orbital squad/DNA/XP once, and enter home world.
    const rawUrlMission = extractMissionFromUrl(window.location.search, window.location.hash);
    const parsedUrlMission = rawUrlMission ? parseSpaceMissionPayload(rawUrlMission) : null;
    if (parsedUrlMission) {
      saveAdventureSession(parsedUrlMission);
    }
    const activeSpaceMission: SpaceToAdventureMission | null =
      parsedUrlMission ?? loadAdventureSession();

    if (activeSpaceMission && activeSpaceMission.mode === 'home_visit') {
      if (typeof activeSpaceMission.shipCrewCapacity === 'number') {
        saveShipCrewCapacity(activeSpaceMission.shipCrewCapacity);
      }
      const baseHomeSave = loadCreatureFromStorage() ?? createPresetSave('amphibian');
      let syncedHomeSave = baseHomeSave;
      let storedVisitMission = activeSpaceMission;
      const alreadyApplied =
        Boolean(activeSpaceMission.homeSyncApplied) ||
        hasAppliedHomeVisitId(activeSpaceMission.missionInstanceId);
      if (!alreadyApplied) {
        const boardedIds = loadBoardedSquadIds();
        syncedHomeSave = syncHomeSaveFromSpaceVisit(
          baseHomeSave,
          activeSpaceMission,
          boardedIds
        ).save;
        saveCreatureToStorage(syncedHomeSave);
        markAppliedHomeVisitId(activeSpaceMission.missionInstanceId);
        storedVisitMission = { ...activeSpaceMission, homeSyncApplied: true };
        saveAdventureSession(storedVisitMission);
        console.log('[DNA-SYNC Stage2]', {
          event: 'home_visit_landed',
          missionInstanceId: activeSpaceMission.missionInstanceId,
          prevDna: baseHomeSave.dnaPoints,
          incomingDna: activeSpaceMission.absoluteDna ?? activeSpaceMission.stage2DnaReserve ?? null,
          finalDna: syncedHomeSave.dnaPoints,
        });
      } else {
        console.log('[DNA-SYNC Stage2]', {
          event: 'home_visit_skipped_duplicate',
          missionInstanceId: activeSpaceMission.missionInstanceId,
          currentDna: baseHomeSave.dnaPoints,
        });
      }

      const visitRoom = isValidMqttRoomCode(storedVisitMission.room)
        ? normalizeMqttRoomCode(storedVisitMission.room)
        : null;
      const initialMqttCoop: MqttCoopSessionConfig | null = visitRoom
        ? {
            roomCode: visitRoom,
            playerName: storedVisitMission.playerName ?? syncedHomeSave.species ?? 'Вожак',
            preferHost: Boolean(storedVisitMission.isHost),
          }
        : null;

      return {
        autostart: false,
        handoff: { dnaRaw: null, room: null, name: null, fromUrl: null, isHost: false },
        importedFromUrl: null as CreatureSaveData | null,
        initialTransferBanner: null as Stage1TransferSummary | null,
        urlImportErrorRaw: null as string | null,
        initialMqttCoop,
        bootReconnectCp: null as CoopReconnectCheckpoint | null,
        hadExplicitMqttUrl: Boolean(visitRoom),
        restoredMqtt: false,
        directUrlRoomCode: null as string | null,
        urlRoomCode: null as string | null,
        stage1BackUrl: null as string | null,
        preferredPlayerName: storedVisitMission.playerName ?? syncedHomeSave.species,
        adventureMission: null as SpaceToAdventureMission | null,
        homeVisitMission: storedVisitMission,
        homeVisitSave: syncedHomeSave,
        adventureFromUrl: Boolean(parsedUrlMission),
        adventureTempSave: null as CreatureSaveData | null,
      };
    }

    if (activeSpaceMission) {
      const adventureTempSave = buildAdventureTempSave(activeSpaceMission);
      const advRoom = isValidMqttRoomCode(activeSpaceMission.room)
        ? normalizeMqttRoomCode(activeSpaceMission.room)
        : null;
      const initialMqttCoop: MqttCoopSessionConfig | null = advRoom
        ? {
            roomCode: advRoom,
            playerName:
              activeSpaceMission.playerName ??
              activeSpaceMission.hero.species ??
              'Вожак',
            preferHost: Boolean(activeSpaceMission.isHost),
          }
        : null;

      return {
        autostart: false,
        handoff: { dnaRaw: null, room: null, name: null, fromUrl: null, isHost: false },
        importedFromUrl: null as CreatureSaveData | null,
        initialTransferBanner: null as Stage1TransferSummary | null,
        urlImportErrorRaw: null as string | null,
        initialMqttCoop,
        bootReconnectCp: null as CoopReconnectCheckpoint | null,
        hadExplicitMqttUrl: Boolean(advRoom),
        restoredMqtt: false,
        directUrlRoomCode: null as string | null,
        urlRoomCode: null as string | null,
        stage1BackUrl: null as string | null,
        preferredPlayerName:
          activeSpaceMission.playerName ?? activeSpaceMission.hero.species,
        adventureMission: activeSpaceMission,
        homeVisitMission: null as SpaceToAdventureMission | null,
        homeVisitSave: null as CreatureSaveData | null,
        adventureFromUrl: Boolean(parsedUrlMission),
        adventureTempSave,
      };
    }

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const handoff = extractStage1HandoffFromUrl(window.location.search, window.location.hash);

    if (handoff.fromUrl) {
      saveStage1BackUrl(handoff.fromUrl);
    }

    let importedFromUrl: CreatureSaveData | null = null;
    let initialTransferBanner: Stage1TransferSummary | null = null;
    let urlImportErrorRaw: string | null = null;

    if (handoff.dnaRaw) {
      const parsed = parseSporeAnalogDna(handoff.dnaRaw, {
        room: handoff.room,
        name: handoff.name,
        fromUrl: handoff.fromUrl,
        isHost: handoff.isHost,
      });
      if (parsed.ok) {
        importedFromUrl = parsed.data;
        initialTransferBanner = parsed.transferSummary ?? null;
        // Persist immediately so reloading the page (F5) never loses the transferred creature
        saveCreatureToStorage(parsed.data);
        if (parsed.data.stage1Session) {
          saveStage1Session(parsed.data.stage1Session);
          if (parsed.data.stage1Session.fromUrl) {
            saveStage1BackUrl(parsed.data.stage1Session.fromUrl);
          }
        }
      } else {
        urlImportErrorRaw = handoff.dnaRaw;
      }
    } else if (handoff.room || handoff.name || handoff.fromUrl) {
      saveStage1Session({
        room: handoff.room,
        isHost: handoff.isHost,
        playerName: handoff.name,
        fromUrl: handoff.fromUrl,
      });
    }

    const storedSession = loadStage1Session();
    const restoredMqtt = loadMqttCoopSession();

    // Check MQTT 2-digit room (10..99) in BOTH decoded #dna= JSON AND URL query params, then sessionStorage!
    const roomFromUrl = isValidMqttRoomCode(handoff.room) ? normalizeMqttRoomCode(handoff.room) : null;
    const roomFromDna = isValidMqttRoomCode(importedFromUrl?.stage1Session?.room)
      ? normalizeMqttRoomCode(importedFromUrl?.stage1Session?.room)
      : null;
    const autoMqttRoomCode = roomFromUrl ?? roomFromDna ?? restoredMqtt?.roomCode ?? null;
    const hadExplicitMqttUrl = Boolean(roomFromUrl || roomFromDna);
    const bootReconnectCp = autoMqttRoomCode ? loadCoopReconnectCheckpoint(autoMqttRoomCode) : null;

    const preferredPlayerName =
      handoff.name ??
      importedFromUrl?.stage1Session?.playerName ??
      bootReconnectCp?.playerName ??
      restoredMqtt?.playerName ??
      storedSession?.playerName ??
      null;

    const preferHostFlag = Boolean(
      handoff.isHost ||
        importedFromUrl?.stage1Session?.isHost ||
        (!hadExplicitMqttUrl && (bootReconnectCp?.preferHost || restoredMqtt?.preferHost))
    );

    const initialMqttCoop: MqttCoopSessionConfig | null = autoMqttRoomCode
      ? {
          roomCode: autoMqttRoomCode,
          playerName: preferredPlayerName ?? importedFromUrl?.species ?? 'Вожак',
          preferHost: preferHostFlag,
          playerId:
            bootReconnectCp?.playerId ??
            (restoredMqtt && restoredMqtt.roomCode === autoMqttRoomCode
              ? restoredMqtt.playerId
              : undefined),
        }
      : null;

    if (initialMqttCoop) {
      saveMqttCoopSession(initialMqttCoop);
    }

    // Legacy 4-6 char room fallback (non-MQTT)
    const directRawRoom = sanitizeRoomCode(handoff.room ?? '');
    const directUrlRoomCode =
      !autoMqttRoomCode && isValidRoomCode(directRawRoom) ? directRawRoom : null;
    const savedRawRoom = sanitizeRoomCode(handoff.room ?? storedSession?.room ?? '');
    const urlRoomCode = isValidRoomCode(savedRawRoom) ? savedRawRoom : null;
    const stage1BackUrl = resolveStage1BackUrl(
      handoff.fromUrl ?? importedFromUrl?.stage1Session?.fromUrl ?? storedSession?.fromUrl
    );

    return {
      autostart,
      handoff,
      importedFromUrl,
      initialTransferBanner,
      urlImportErrorRaw,
      initialMqttCoop,
      bootReconnectCp,
      hadExplicitMqttUrl,
      restoredMqtt: Boolean(restoredMqtt && !hadExplicitMqttUrl),
      directUrlRoomCode,
      urlRoomCode,
      stage1BackUrl,
      preferredPlayerName,
      adventureMission: null as SpaceToAdventureMission | null,
      homeVisitMission: null as SpaceToAdventureMission | null,
      homeVisitSave: null as CreatureSaveData | null,
      adventureFromUrl: false,
      adventureTempSave: null as CreatureSaveData | null,
    };
  }, []);

  // Clean long #mission= / #dna= / ?dna= from the address bar via replaceState
  useEffect(() => {
    if (boot.adventureFromUrl) {
      const cleanUrl = buildCleanUrlAfterMissionHandoff(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (cleanUrl !== currentUrl) {
        try {
          window.history.replaceState(null, '', cleanUrl);
        } catch {
          // Ignore sandboxed history errors
        }
      }
      return;
    }
    if (boot.importedFromUrl || boot.handoff.fromUrl) {
      const cleanUrl = buildCleanUrlAfterHandoff(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (cleanUrl !== currentUrl) {
        try {
          window.history.replaceState(null, '', cleanUrl);
        } catch {
          // Ignore sandboxed history errors
        }
      }
    }
  }, [boot]);

  // Automatically enter browser fullscreen (like F11) on the user's very first click/tap/keypress
  useEffect(() => {
    let finished = false;
    let inFlight = false;

    const cleanup = () => {
      window.removeEventListener('pointerdown', onFirstInteraction, true);
      window.removeEventListener('click', onFirstInteraction, true);
      window.removeEventListener('keydown', onFirstInteraction, true);
    };

    const onFirstInteraction = (e: Event) => {
      if (finished || inFlight) return;
      if (document.fullscreenElement) {
        finished = true;
        cleanup();
        return;
      }

      if (e instanceof KeyboardEvent) {
        if (
          e.key === 'Escape' ||
          e.key === 'F11' ||
          e.key === 'Tab' ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey
        ) {
          return;
        }
      }

      const target = e.target instanceof Element ? e.target : null;
      // Don't hijack external navigation links or double-toggle the dedicated fullscreen button
      if (target?.closest('a[href]') || target?.closest('[data-testid="start-fullscreen-btn"]')) {
        return;
      }

      const rootEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const reqFs = rootEl.requestFullscreen?.bind(rootEl) ?? rootEl.webkitRequestFullscreen?.bind(rootEl);
      if (!reqFs) {
        finished = true;
        cleanup();
        return;
      }

      inFlight = true;
      try {
        const res = reqFs();
        if (res && typeof (res as Promise<void>).then === 'function') {
          (res as Promise<void>)
            .then(() => {
              finished = true;
              cleanup();
            })
            .catch(() => {
              inFlight = false;
              // If pointerdown was rejected by browser gesture policy, allow click/keydown one fallback attempt
              if (e.type === 'click' || e.type === 'keydown') {
                finished = true;
                cleanup();
              }
            });
        } else {
          finished = true;
          cleanup();
        }
      } catch {
        inFlight = false;
        if (e.type === 'click' || e.type === 'keydown') {
          finished = true;
          cleanup();
        }
      }
    };

    window.addEventListener('pointerdown', onFirstInteraction, true);
    window.addEventListener('click', onFirstInteraction, true);
    window.addEventListener('keydown', onFirstInteraction, true);
    return cleanup;
  }, []);

  const [adventureMission, setAdventureMission] = useState<SpaceToAdventureMission | null>(
    () => boot.adventureMission
  );
  const [adventurePlanet, setAdventurePlanet] = useState<AdventurePlanetDefinition | null>(null);
  const [homeVisitMission, setHomeVisitMission] = useState<SpaceToAdventureMission | null>(
    () => boot.homeVisitMission
  );

  // Lazy-load the selected handcrafted planet module only when an adventure mission is active
  useEffect(() => {
    if (!adventureMission) {
      setAdventurePlanet(null);
      return;
    }
    let cancelled = false;
    setAdventurePlanet(null);
    loadAdventurePlanet(adventureMission).then((loaded) => {
      if (!cancelled) setAdventurePlanet(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [adventureMission?.missionInstanceId, adventureMission?.planetTemplateId, adventureMission?.seed]);

  const adventureTempSave = useMemo(
    () => (adventureMission ? buildAdventureTempSave(adventureMission) : null),
    [adventureMission]
  );

  const [existingSave, setExistingSave] = useState<CreatureSaveData | null>(() =>
    loadCreatureFromStorage()
  );

  const [activeSave, setActiveSave] = useState<CreatureSaveData>(() => {
    if (boot.homeVisitSave) return boot.homeVisitSave;
    if (boot.adventureTempSave) return boot.adventureTempSave;
    if (boot.importedFromUrl) return boot.importedFromUrl;
    if (boot.bootReconnectCp) return boot.bootReconnectCp.save;
    const stored = loadCreatureFromStorage();
    if ((boot.autostart || boot.initialMqttCoop) && stored) return stored;
    return createPresetSave('amphibian');
  });

  const activeSaveRef = useRef<CreatureSaveData>(activeSave);
  activeSaveRef.current = activeSave;

  const [transferBanner, setTransferBanner] = useState<Stage1TransferSummary | null>(
    () => boot.initialTransferBanner
  );

  const [screen, setScreen] = useState<AppScreen>(() => {
    if (boot.adventureMission) return 'adventure';
    if (boot.homeVisitMission) return 'world';
    if (boot.autostart) return 'world';
    if (boot.importedFromUrl) return 'editor';
    if (boot.initialMqttCoop) return 'world';
    return 'title';
  });

  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;

  // Also handle live same-tab #mission= hash navigation from Stage 3 (both adventure & home_visit!)
  useEffect(() => {
    const onHashChange = () => {
      const rawUrlMission = extractMissionFromUrl(window.location.search, window.location.hash);
      if (!rawUrlMission) return;
      const parsed = parseSpaceMissionPayload(rawUrlMission);
      if (!parsed) return;
      if (parsed.mode === 'home_visit') {
        if (typeof parsed.shipCrewCapacity === 'number') {
          saveShipCrewCapacity(parsed.shipCrewCapacity);
        }
        const baseHome = loadCreatureFromStorage() ?? createPresetSave('amphibian');
        let synced = baseHome;
        if (!hasAppliedHomeVisitId(parsed.missionInstanceId)) {
          const boardedIds = loadBoardedSquadIds();
          synced = syncHomeSaveFromSpaceVisit(baseHome, parsed, boardedIds).save;
          saveCreatureToStorage(synced);
          markAppliedHomeVisitId(parsed.missionInstanceId);
          console.log('[DNA-SYNC Stage2]', {
            event: 'home_visit_landed_hash',
            missionInstanceId: parsed.missionInstanceId,
            prevDna: baseHome.dnaPoints,
            incomingDna: parsed.absoluteDna ?? parsed.stage2DnaReserve ?? null,
            finalDna: synced.dnaPoints,
          });
        } else {
          console.log('[DNA-SYNC Stage2]', {
            event: 'home_visit_skipped_duplicate_hash',
            missionInstanceId: parsed.missionInstanceId,
            currentDna: baseHome.dnaPoints,
          });
        }
        const stamped: SpaceToAdventureMission = { ...parsed, homeSyncApplied: true };
        saveAdventureSession(stamped);
        setAdventureMission(null);
        setHomeVisitMission(stamped);
        setActiveSave(synced);
        setScreen('world');
      } else {
        saveAdventureSession(parsed);
        setHomeVisitMission(null);
        setAdventureMission(parsed);
        setScreen('adventure');
      }
      const cleanUrl = buildCleanUrlAfterMissionHandoff(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      try {
        window.history.replaceState(null, '', cleanUrl);
      } catch {
        // Ignore sandboxed history errors
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Lazy MQTT Co-op Room Session (only active when player is in a 2-digit MQTT room!)
  const [mqttCoopConfig, setMqttCoopConfig] = useState<MqttCoopSessionConfig | null>(
    () => boot.initialMqttCoop
  );
  const [mqttClient, setMqttClient] = useState<MqttRoomClient | null>(null);
  const [mqttStatus, setMqttStatus] = useState<MqttRoomStatusSnapshot | null>(null);
  const [claimedSettlementId, setClaimedSettlementId] = useState<PlayableSettlementId | null>(
    () => boot.bootReconnectCp?.settlementId ?? null
  );
  const claimedSettlementRef = useRef<PlayableSettlementId | null>(null);
  claimedSettlementRef.current = claimedSettlementId;
  const [reconnectRestore, setReconnectRestore] = useState<CoopReconnectRestoreTarget | null>(() =>
    boot.bootReconnectCp
      ? {
          roomCode: boot.bootReconnectCp.roomCode,
          settlementId: boot.bootReconnectCp.settlementId,
          playerPos: boot.bootReconnectCp.playerPos,
          activeVehicleId: boot.bootReconnectCp.activeVehicleId,
        }
      : null
  );
  const [reconnectCheckpoint, setReconnectCheckpoint] = useState<CoopReconnectCheckpoint | null>(
    () => loadCoopReconnectCheckpoint()
  );
  const [settlementPickerOpen, setSettlementPickerOpen] = useState<boolean>(() =>
    Boolean(
      !boot.adventureMission &&
        !boot.homeVisitMission &&
        boot.initialMqttCoop &&
        !boot.importedFromUrl &&
        !boot.bootReconnectCp
    )
  );
  const [roomSettlements, setRoomSettlements] = useState<MqttSettlementRecord[]>(() =>
    createDefaultMqttSettlements()
  );
  const [coopSettings, setCoopSettings] = useState<MqttCoopSettings>(() => ({
    ...DEFAULT_MQTT_COOP_SETTINGS,
  }));

  const [coopSession, setCoopSession] = useState<CoopSessionConfig | null>(null);
  const [coopModalOpen, setCoopModalOpen] = useState<boolean>(() =>
    Boolean(boot.directUrlRoomCode && !boot.importedFromUrl)
  );

  // Lazy lifecycle for MqttRoomClient: connects ONLY when mqttCoopConfig is set, cleans up cleanly on leave/unmount!
  useEffect(() => {
    if (!mqttCoopConfig) {
      setMqttClient(null);
      setMqttStatus(null);
      setClaimedSettlementId(null);
      setSettlementPickerOpen(false);
      setRoomSettlements(createDefaultMqttSettlements());
      setCoopSettings({ ...DEFAULT_MQTT_COOP_SETTINGS });
      return;
    }

    const client = new MqttRoomClient(mqttCoopConfig);
    saveMqttCoopSession({
      roomCode: client.roomCode,
      playerName: client.playerName,
      preferHost: client.preferHost,
      playerId: client.playerId,
    });
    setMqttClient(client);

    // Check 10-minute reconnect checkpoint for this room: restore city, era, position & full progress automatically!
    const reconnectCp = loadCoopReconnectCheckpoint(client.roomCode);
    let pendingReclaimPublished = false;

    if (reconnectCp) {
      claimedSettlementRef.current = reconnectCp.settlementId;
      setClaimedSettlementId(reconnectCp.settlementId);
      setSettlementPickerOpen(false);
      setReconnectRestore({
        roomCode: reconnectCp.roomCode,
        settlementId: reconnectCp.settlementId,
        playerPos: reconnectCp.playerPos,
        activeVehicleId: reconnectCp.activeVehicleId,
      });
      // Immediately reserve locally (no resetToEra0!) so local scene & HUD know our city right away
      client.claimSettlement({
        settlementId: reconnectCp.settlementId,
        primaryColor: reconnectCp.save.palette.primary,
        secondaryColor: reconnectCp.save.palette.secondary,
        eraIndex: reconnectCp.save.eraIndex,
        eraSubStage: reconnectCp.save.eraSubStage ?? 0,
        resetToEra0: false,
      });
    } else {
      claimedSettlementRef.current = null;
      setClaimedSettlementId(null);
      setReconnectRestore(null);
      if (screenRef.current === 'world') {
        setSettlementPickerOpen(true);
      }
    }

    const unsub = client.subscribe({
      onStatus: (snap) => {
        setMqttStatus(snap);
        setRoomSettlements(snap.settlements);
        setCoopSettings(snap.coopSettings);
        // Once MQTT finishes connecting, broadcast our restored settlement claim + progress to all peers!
        if (snap.status === 'connected' && reconnectCp && !pendingReclaimPublished) {
          pendingReclaimPublished = true;
          const liveSave = activeSaveRef.current;
          const ok = client.claimSettlement({
            settlementId: reconnectCp.settlementId,
            primaryColor: liveSave.palette.primary,
            secondaryColor: liveSave.palette.secondary,
            eraIndex: liveSave.eraIndex,
            eraSubStage: liveSave.eraSubStage ?? 0,
            resetToEra0: false,
          });
          if (!ok) {
            // Only if someone else took the slot after 10 minutes expired, open picker as fallback
            claimedSettlementRef.current = null;
            setClaimedSettlementId(null);
            setSettlementPickerOpen(true);
          }
        }
      },
      onSettlementsChanged: (list) => {
        setRoomSettlements(list);
      },
      onSettingsChanged: (settings) => {
        setCoopSettings(settings);
      },
    });

    const initialMeta = buildMqttPlayerMeta(
      client.playerId,
      client.playerName,
      client.joinedAt,
      client.preferHost,
      reconnectCp ? reconnectCp.save : activeSaveRef.current,
      screenRef.current === 'editor',
      claimedSettlementRef.current ?? 'player',
      Boolean(claimedSettlementRef.current)
    );
    void client.connect(initialMeta);

    const onBeforeUnload = () => {
      client.disconnect({ permanent: false });
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      unsub();
      client.disconnect({ permanent: false });
      setMqttClient(null);
      setMqttStatus(null);
    };
  }, [mqttCoopConfig?.roomCode, mqttCoopConfig?.playerName, mqttCoopConfig?.preferHost]);

  // Keep teammates updated when entering/exiting 3D Editor (inEditor: true/false + real 3D parts/colors + claimed settlement!)
  useEffect(() => {
    if (!mqttClient) return;
    if (screen === 'editor' || screen === 'world') {
      const meta = buildMqttPlayerMeta(
        mqttClient.playerId,
        mqttClient.playerName,
        mqttClient.joinedAt,
        mqttClient.preferHost,
        activeSave,
        screen === 'editor',
        claimedSettlementId ?? 'player',
        Boolean(claimedSettlementId)
      );
      mqttClient.publishMeta(meta);
    }
  }, [
    mqttClient,
    screen,
    claimedSettlementId,
    activeSave.species,
    activeSave.palette,
    activeSave.appearance,
    activeSave.parts,
    activeSave.internalOrgans,
    activeSave.posture,
    activeSave.eraIndex,
    activeSave.eraSubStage,
  ]);

  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
      setExistingSave(loadCreatureFromStorage());
      setReconnectCheckpoint(loadCoopReconnectCheckpoint());
    } else if (screen === 'editor') {
      document.body.dataset.state = 'editor';
    }
  }, [screen]);

  const handleStartAmphibian = useCallback(() => {
    const preset = createPresetSave('amphibian');
    saveCreatureToStorage(preset);
    clearMqttCoopSession();
    setMqttCoopConfig(null);
    setCoopSession(null);
    setTransferBanner(null);
    setActiveSave(preset);
    setScreen('editor');
  }, []);

  const handleStartScratch = useCallback(() => {
    const scratch = createPresetSave('scratch');
    saveCreatureToStorage(scratch);
    clearMqttCoopSession();
    setMqttCoopConfig(null);
    setCoopSession(null);
    setTransferBanner(null);
    setActiveSave(scratch);
    setScreen('editor');
  }, []);

  const handleImportDna = useCallback(
    (imported: CreatureSaveData, summary?: Stage1TransferSummary) => {
      saveCreatureToStorage(imported);
      if (imported.stage1Session) {
        saveStage1Session(imported.stage1Session);
      }
      const importedRoom = isValidMqttRoomCode(imported.stage1Session?.room)
        ? normalizeMqttRoomCode(imported.stage1Session?.room)
        : null;
      if (importedRoom) {
        const cfg: MqttCoopSessionConfig = {
          roomCode: importedRoom,
          playerName: imported.stage1Session?.playerName ?? imported.species,
          preferHost: Boolean(imported.stage1Session?.isHost),
        };
        saveMqttCoopSession(cfg);
        setMqttCoopConfig(cfg);
      } else {
        setMqttCoopConfig(null);
      }
      setCoopSession(null);
      setTransferBanner(summary ?? null);
      setActiveSave(imported);
      setScreen('editor');
    },
    []
  );

  const handleResumeSaved = useCallback(() => {
    const stored = loadCreatureFromStorage();
    if (stored) {
      clearMqttCoopSession();
      setMqttCoopConfig(null);
      setCoopSession(null);
      setTransferBanner(null);
      setActiveSave(stored);
      setScreen('world');
    }
  }, []);

  const handleJoinMqttCoop = useCallback(
    (config: MqttCoopSessionConfig, startInEditor = false) => {
      const cleanRoom = normalizeMqttRoomCode(config.roomCode);
      if (!isValidMqttRoomCode(cleanRoom)) return;
      const cp = loadCoopReconnectCheckpoint(cleanRoom);
      const normalized: MqttCoopSessionConfig = {
        roomCode: cleanRoom,
        playerName: config.playerName.trim() || cp?.playerName || activeSaveRef.current.species,
        preferHost: Boolean(config.preferHost || cp?.preferHost),
        playerId: config.playerId ?? cp?.playerId,
      };
      saveMqttCoopSession(normalized);
      setCoopSession(null);
      setCoopModalOpen(false);
      if (cp) {
        setActiveSave(cp.save);
        saveCreatureToStorage(cp.save);
        setClaimedSettlementId(cp.settlementId);
        setReconnectRestore({
          roomCode: cp.roomCode,
          settlementId: cp.settlementId,
          playerPos: cp.playerPos,
          activeVehicleId: cp.activeVehicleId,
        });
        setSettlementPickerOpen(false);
      } else {
        setClaimedSettlementId(null);
        setReconnectRestore(null);
        setSettlementPickerOpen(!startInEditor);
        if (screenRef.current === 'title') {
          const baseSave = existingSave ?? createPresetSave('amphibian');
          setActiveSave(baseSave);
        }
      }
      setMqttCoopConfig(normalized);
      setScreen(startInEditor ? 'editor' : 'world');
    },
    [existingSave]
  );

  const handleRejoinCoopCheckpoint = useCallback(
    (cp: CoopReconnectCheckpoint) => {
      handleJoinMqttCoop(
        {
          roomCode: cp.roomCode,
          playerName: cp.playerName,
          preferHost: cp.preferHost,
          playerId: cp.playerId,
        },
        false
      );
    },
    [handleJoinMqttCoop]
  );

  const handleDismissCoopCheckpoint = useCallback(() => {
    clearCoopReconnectCheckpoint();
    setReconnectCheckpoint(null);
    setReconnectRestore(null);
  }, []);

  const handleEnterWorld = useCallback(
    (finalSave: CreatureSaveData) => {
      saveCreatureToStorage(finalSave);
      setTransferBanner(null);
      setActiveSave(finalSave);
      if (mqttClient) {
        mqttClient.publishMeta(
          buildMqttPlayerMeta(
            mqttClient.playerId,
            mqttClient.playerName,
            mqttClient.joinedAt,
            mqttClient.preferHost,
            finalSave,
            false,
            claimedSettlementRef.current ?? 'player',
            Boolean(claimedSettlementRef.current)
          )
        );
        // When exiting 3D Editor into a co-op room without a claimed settlement yet (e.g. after Stage 1 Fish!),
        // open the 1-click Settlement Picker Minimap so the player replaces a bot settlement!
        if (!claimedSettlementRef.current) {
          setSettlementPickerOpen(true);
        }
      }
      setScreen('world');
    },
    [mqttClient]
  );

  const handleSelectCoopSettlement = useCallback(
    (settlementId: PlayableSettlementId) => {
      if (!mqttClient) return;
      const ok = mqttClient.claimSettlement({
        settlementId,
        primaryColor: activeSaveRef.current.palette.primary,
        secondaryColor: activeSaveRef.current.palette.secondary,
        eraIndex: 0,
        eraSubStage: 0,
        resetToEra0: true,
      });
      if (!ok) return;
      // Reset local settlement era & camp resources to fresh Era 0 when taking over a bot settlement,
      // while keeping the player's customized creature parts, colors, and Stage 1 DNA bonus!
      const resetSave: CreatureSaveData = {
        ...activeSaveRef.current,
        eraIndex: 0,
        eraSubStage: 0,
        campResources: { wood: 0, stone: 0, ore: 0 },
      };
      setActiveSave(resetSave);
      saveCreatureToStorage(resetSave);
      setClaimedSettlementId(settlementId);
      setSettlementPickerOpen(false);
    },
    [mqttClient]
  );

  const handleUpdateCoopSettings = useCallback(
    (partial: Partial<MqttCoopSettings>) => {
      if (!mqttClient) return;
      mqttClient.updateCoopSettings(partial);
    },
    [mqttClient]
  );

  const handleOpenEditorFromWorld = useCallback(
    (currentSave: CreatureSaveData) => {
      setTransferBanner(null);
      setActiveSave(currentSave);
      if (mqttClient) {
        mqttClient.publishMeta(
          buildMqttPlayerMeta(
            mqttClient.playerId,
            mqttClient.playerName,
            mqttClient.joinedAt,
            mqttClient.preferHost,
            currentSave,
            true,
            claimedSettlementRef.current ?? 'player',
            Boolean(claimedSettlementRef.current)
          )
        );
      }
      setScreen('editor');
    },
    [mqttClient]
  );

  const handleBackToMenu = useCallback((currentSave?: CreatureSaveData) => {
    if (currentSave) {
      setActiveSave(currentSave);
    }
    setTransferBanner(null);
    // Keep CoopReconnectCheckpoint intact so the player can return to their city within 10 minutes from StartScreen!
    clearMqttCoopSession();
    setMqttCoopConfig(null);
    setCoopSession(null);
    setReconnectCheckpoint(loadCoopReconnectCheckpoint());
    setScreen('title');
  }, []);

  const handleJoinCoopSession = useCallback(
    (config: CoopSessionConfig, loadedSave?: CreatureSaveData) => {
      if (loadedSave) {
        setActiveSave(loadedSave);
      } else if (screen === 'title') {
        setActiveSave(existingSave ?? createPresetSave('amphibian'));
      }
      if (isValidMqttRoomCode(config.roomCode)) {
        handleJoinMqttCoop({
          roomCode: config.roomCode,
          playerName: config.playerName,
          preferHost: Boolean(config.isHost),
        });
        return;
      }
      setCoopSession(config);
      setCoopModalOpen(false);
      setScreen('world');
    },
    [existingSave, screen, handleJoinMqttCoop]
  );

  const handleLeaveCoop = useCallback(() => {
    mqttClient?.disconnect({ permanent: true });
    clearCoopReconnectCheckpoint();
    setReconnectCheckpoint(null);
    setReconnectRestore(null);
    clearMqttCoopSession();
    setMqttCoopConfig(null);
    setCoopSession(null);
  }, [mqttClient]);

  // Dev Panel: launch a handcrafted planetary adventure mission without overwriting home-island localStorage
  const handleDevTestAdventure = useCallback((currentSave: CreatureSaveData) => {
    const testMission = createRandomTestMission(currentSave);
    saveAdventureSession(testMission);
    setHomeVisitMission(null);
    setAdventureMission(testMission);
    setScreen('adventure');
  }, []);

  const handleDevTestAdventureMode = useCallback(
    (
      currentSave: CreatureSaveData,
      mode: 'boss' | 'boss5' | 'fortress' | 'labyrinth' | 'ruins' | 'safari' | 'sky'
    ) => {
      const testMission = createTargetedTestMission(currentSave, mode);
      saveAdventureSession(testMission);
      setHomeVisitMission(null);
      setAdventureMission(testMission);
      setScreen('adventure');
    },
    []
  );

  const handleExitLocalDevTest = useCallback(() => {
    clearAdventureSession();
    setAdventureMission(null);
    const stored = loadCreatureFromStorage();
    if (stored) {
      setActiveSave(stored);
    }
    setScreen('world');
  }, []);

  const handleReturnFromHomeVisit = useCallback(
    (currentSave: CreatureSaveData, selectedSquadIds?: string[], liveDnaPoints?: number) => {
      const liveDna = Math.max(
        0,
        Math.round(
          typeof liveDnaPoints === 'number' && Number.isFinite(liveDnaPoints)
            ? liveDnaPoints
            : currentSave.dnaPoints ?? 0
        )
      );
      const freshSave: CreatureSaveData = {
        ...currentSave,
        dnaPoints: liveDna,
      };
      saveCreatureToStorage(freshSave);
      setActiveSave(freshSave);
      if (!homeVisitMission) return;
      const result = buildHomeResupplyResult(freshSave, homeVisitMission, selectedSquadIds, liveDna);
      saveBoardedSquadIds(result.squadSurvivors.map((m) => m.id));
      console.log('[DNA-SYNC Stage2]', {
        event: 'home_resupply_launch',
        missionInstanceId: result.missionInstanceId,
        resupplyId: result.resupplyId,
        liveDna,
        absoluteDna: result.absoluteDna,
        dnaPoints: result.dnaPoints,
        dnaLoot: result.dnaLoot,
        squadCount: result.squadSurvivors.length,
      });
      const url = buildAdventureResultUrl(homeVisitMission, result);
      clearAdventureSession();
      setHomeVisitMission(null);
      navigateToSpaceUrl(url);
    },
    [homeVisitMission]
  );

  return (
    <div className="w-screen h-dvh overflow-hidden bg-[#0e2629]">
      {screen === 'adventure' && adventureMission && (
        adventurePlanet && adventureTempSave ? (
          <Suspense fallback={<ScreenLoadingFallback label="Высадка на планету…" />}>
            <WorldScene
              key={`adv_${adventureMission.missionInstanceId}_${adventurePlanet.id}`}
              save={adventureTempSave}
              coopSession={null}
              mqttClient={mqttClient}
              mqttStatus={mqttStatus}
              onSyncSave={() => {}}
              onOpenEditor={() => {}}
              onBackToMenu={handleExitLocalDevTest}
              onOpenCoopModal={() => {}}
              onLeaveCoop={handleLeaveCoop}
              adventureMission={adventureMission}
              adventurePlanet={adventurePlanet}
              onExitLocalDevTest={handleExitLocalDevTest}
            />
          </Suspense>
        ) : (
          <ScreenLoadingFallback label="Загрузка ландшафта планеты…" />
        )
      )}

      {screen === 'title' && (
        <StartScreen
          urlDnaRaw={boot.urlImportErrorRaw}
          stage1Url={boot.stage1BackUrl}
          existingSave={existingSave}
          defaultPlayerName={boot.preferredPlayerName ?? existingSave?.species ?? 'Вожак'}
          reconnectCheckpoint={reconnectCheckpoint}
          onRejoinCoopCheckpoint={handleRejoinCoopCheckpoint}
          onDismissCoopCheckpoint={handleDismissCoopCheckpoint}
          onImportDna={handleImportDna}
          onStartAmphibian={handleStartAmphibian}
          onStartScratch={handleStartScratch}
          onResumeSaved={handleResumeSaved}
          onJoinMqttCoop={(cfg) => handleJoinMqttCoop(cfg, false)}
          onOpenCoopModal={() => setCoopModalOpen(true)}
        />
      )}

      {screen === 'editor' && (
        <Suspense fallback={<ScreenLoadingFallback label="Загрузка 3D-редактора существа…" />}>
          <CreatureBuilder
            save={activeSave}
            transferBanner={transferBanner}
            onDismissTransferBanner={() => setTransferBanner(null)}
            onChangeSave={setActiveSave}
            onEnterWorld={handleEnterWorld}
            onBackToMenu={() => handleBackToMenu(activeSave)}
          />
        </Suspense>
      )}

      {screen === 'world' && (
        <Suspense fallback={<ScreenLoadingFallback label="Загрузка 3D-мира и поселений…" />}>
          <WorldScene
            key={homeVisitMission ? `home_${homeVisitMission.missionInstanceId}` : 'campaign'}
            save={activeSave}
            coopSession={coopSession}
            mqttClient={mqttClient}
            mqttStatus={mqttStatus}
            mqttSettlementId={claimedSettlementId}
            reconnectRestore={reconnectRestore}
            onReconnectRestored={() => setReconnectRestore(null)}
            settlementPickerOpen={settlementPickerOpen}
            roomSettlements={roomSettlements}
            coopSettings={coopSettings}
            onOpenSettlementPicker={() => setSettlementPickerOpen(true)}
            onUpdateCoopSettings={handleUpdateCoopSettings}
            onSyncSave={setActiveSave}
            onOpenEditor={handleOpenEditorFromWorld}
            onBackToMenu={handleBackToMenu}
            onOpenCoopModal={() => setCoopModalOpen(true)}
            onLeaveCoop={handleLeaveCoop}
            onDevTestAdventure={handleDevTestAdventure}
            onDevTestAdventureMode={handleDevTestAdventureMode}
            homeVisitMission={homeVisitMission}
            onReturnFromHomeVisit={homeVisitMission ? handleReturnFromHomeVisit : undefined}
          />
        </Suspense>
      )}

      {screen === 'world' && mqttClient && settlementPickerOpen && (
        <Suspense fallback={null}>
          <SettlementPickerModal
            open={settlementPickerOpen}
            roomCode={mqttClient.roomCode}
            localPlayerId={mqttClient.playerId}
            isHost={Boolean(mqttStatus?.isHost ?? mqttClient.isHost())}
            playerCount={mqttStatus?.playerCount ?? 1}
            currentSettlementId={claimedSettlementId}
            settlements={roomSettlements}
            coopSettings={coopSettings}
            canCancel={Boolean(claimedSettlementId)}
            onCancel={() => setSettlementPickerOpen(false)}
            onSelectSettlement={handleSelectCoopSettlement}
            onUpdateCoopSettings={handleUpdateCoopSettings}
          />
        </Suspense>
      )}

      {coopModalOpen && (
        <Suspense fallback={null}>
          <CoopLobbyModal
            open={coopModalOpen}
            initialRoomCode={mqttCoopConfig?.roomCode ?? boot.urlRoomCode}
            defaultPlayerName={boot.preferredPlayerName ?? activeSave.species}
            currentSave={activeSave}
            onClose={() => setCoopModalOpen(false)}
            onJoinSession={handleJoinCoopSession}
            onJoinMqttCoop={(cfg) => handleJoinMqttCoop(cfg, false)}
          />
        </Suspense>
      )}
    </div>
  );
}
