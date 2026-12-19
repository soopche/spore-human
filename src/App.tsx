import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { CoopLobbyModal } from './components/CoopLobbyModal';
import { CreatureBuilder } from './components/CreatureBuilder';
import { StartScreen } from './components/StartScreen';
import { WorldScene } from './components/WorldScene';

type AppScreen = 'title' | 'editor' | 'world';

export default function App() {
  const boot = useMemo(() => {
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
    const directRawRoom = sanitizeRoomCode(handoff.room ?? '');
    const directUrlRoomCode = isValidRoomCode(directRawRoom) ? directRawRoom : null;
    const savedRawRoom = sanitizeRoomCode(handoff.room ?? storedSession?.room ?? '');
    const urlRoomCode = isValidRoomCode(savedRawRoom) ? savedRawRoom : null;
    const stage1BackUrl = resolveStage1BackUrl(
      handoff.fromUrl ?? importedFromUrl?.stage1Session?.fromUrl ?? storedSession?.fromUrl
    );
    const preferredPlayerName =
      handoff.name ?? importedFromUrl?.stage1Session?.playerName ?? storedSession?.playerName ?? null;

    return {
      autostart,
      handoff,
      importedFromUrl,
      initialTransferBanner,
      urlImportErrorRaw,
      directUrlRoomCode,
      urlRoomCode,
      stage1BackUrl,
      preferredPlayerName,
    };
  }, []);

  // Clean long #dna=... / ?dna=... from the address bar without breaking history
  useEffect(() => {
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

  const [existingSave, setExistingSave] = useState<CreatureSaveData | null>(() =>
    loadCreatureFromStorage()
  );

  const [activeSave, setActiveSave] = useState<CreatureSaveData>(() => {
    if (boot.importedFromUrl) return boot.importedFromUrl;
    const stored = loadCreatureFromStorage();
    if (boot.autostart && stored) return stored;
    return createPresetSave('amphibian');
  });

  const [transferBanner, setTransferBanner] = useState<Stage1TransferSummary | null>(
    () => boot.initialTransferBanner
  );

  const [screen, setScreen] = useState<AppScreen>(() => {
    if (boot.autostart) return 'world';
    if (boot.importedFromUrl) return 'editor';
    return 'title';
  });

  const [coopSession, setCoopSession] = useState<CoopSessionConfig | null>(null);
  const [coopModalOpen, setCoopModalOpen] = useState<boolean>(() =>
    Boolean(boot.directUrlRoomCode && !boot.importedFromUrl)
  );

  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
      setExistingSave(loadCreatureFromStorage());
    } else if (screen === 'editor') {
      document.body.dataset.state = 'editor';
    }
  }, [screen]);

  const handleStartAmphibian = useCallback(() => {
    const preset = createPresetSave('amphibian');
    saveCreatureToStorage(preset);
    setCoopSession(null);
    setTransferBanner(null);
    setActiveSave(preset);
    setScreen('editor');
  }, []);

  const handleStartScratch = useCallback(() => {
    const scratch = createPresetSave('scratch');
    saveCreatureToStorage(scratch);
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
      setCoopSession(null);
      setTransferBanner(null);
      setActiveSave(stored);
      setScreen('world');
    }
  }, []);

  const handleEnterWorld = useCallback((finalSave: CreatureSaveData) => {
    saveCreatureToStorage(finalSave);
    setTransferBanner(null);
    setActiveSave(finalSave);
    setScreen('world');
  }, []);

  const handleOpenEditorFromWorld = useCallback((currentSave: CreatureSaveData) => {
    setTransferBanner(null);
    setActiveSave(currentSave);
    setScreen('editor');
  }, []);

  const handleBackToMenu = useCallback((currentSave?: CreatureSaveData) => {
    if (currentSave) {
      setActiveSave(currentSave);
    }
    setTransferBanner(null);
    setCoopSession(null);
    setScreen('title');
  }, []);

  const handleJoinCoopSession = useCallback(
    (config: CoopSessionConfig, loadedSave?: CreatureSaveData) => {
      if (loadedSave) {
        setActiveSave(loadedSave);
      } else if (screen === 'title') {
        setActiveSave(existingSave ?? createPresetSave('amphibian'));
      }
      setCoopSession(config);
      setCoopModalOpen(false);
      setScreen('world');
    },
    [existingSave, screen]
  );

  const handleLeaveCoop = useCallback(() => {
    setCoopSession(null);
  }, []);

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0e2629]">
      {screen === 'title' && (
        <StartScreen
          urlDnaRaw={boot.urlImportErrorRaw}
          stage1Url={boot.stage1BackUrl}
          existingSave={existingSave}
          onImportDna={handleImportDna}
          onStartAmphibian={handleStartAmphibian}
          onStartScratch={handleStartScratch}
          onResumeSaved={handleResumeSaved}
          onOpenCoopModal={() => setCoopModalOpen(true)}
        />
      )}

      {screen === 'editor' && (
        <CreatureBuilder
          save={activeSave}
          transferBanner={transferBanner}
          onDismissTransferBanner={() => setTransferBanner(null)}
          onChangeSave={setActiveSave}
          onEnterWorld={handleEnterWorld}
          onBackToMenu={() => handleBackToMenu(activeSave)}
        />
      )}

      {screen === 'world' && (
        <WorldScene
          save={activeSave}
          coopSession={coopSession}
          onSyncSave={setActiveSave}
          onOpenEditor={handleOpenEditorFromWorld}
          onBackToMenu={handleBackToMenu}
          onOpenCoopModal={() => setCoopModalOpen(true)}
          onLeaveCoop={handleLeaveCoop}
        />
      )}

      <CoopLobbyModal
        open={coopModalOpen}
        initialRoomCode={boot.urlRoomCode}
        defaultPlayerName={boot.preferredPlayerName ?? activeSave.species}
        currentSave={activeSave}
        onClose={() => setCoopModalOpen(false)}
        onJoinSession={handleJoinCoopSession}
      />
    </div>
  );
}
