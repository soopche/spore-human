import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CreatureSaveData,
  createPresetSave,
  extractDnaFromUrl,
  loadCreatureFromStorage,
  parseSporeAnalogDna,
  saveCreatureToStorage,
} from './core/dnaContract';
import { CoopSessionConfig, isValidRoomCode, sanitizeRoomCode } from './core/multiplayerTypes';
import { CoopLobbyModal } from './components/CoopLobbyModal';
import { CreatureBuilder } from './components/CreatureBuilder';
import { StartScreen } from './components/StartScreen';
import { WorldScene } from './components/WorldScene';

type AppScreen = 'title' | 'editor' | 'world';

export default function App() {
  const urlInfo = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const urlDnaRaw = extractDnaFromUrl(window.location.search, window.location.hash);
    const rawRoom = sanitizeRoomCode(params.get('room') ?? '');
    const urlRoomCode = isValidRoomCode(rawRoom) ? rawRoom : null;
    return { autostart, urlDnaRaw, urlRoomCode };
  }, []);

  const [existingSave, setExistingSave] = useState<CreatureSaveData | null>(() =>
    loadCreatureFromStorage()
  );

  const [activeSave, setActiveSave] = useState<CreatureSaveData>(() => {
    if (urlInfo.urlDnaRaw) {
      const parsed = parseSporeAnalogDna(urlInfo.urlDnaRaw);
      if (parsed.ok) return parsed.data;
    }
    const stored = loadCreatureFromStorage();
    if (urlInfo.autostart && stored) return stored;
    return createPresetSave('amphibian');
  });

  const [screen, setScreen] = useState<AppScreen>(() =>
    urlInfo.autostart ? 'world' : 'title'
  );

  const [coopSession, setCoopSession] = useState<CoopSessionConfig | null>(null);
  const [coopModalOpen, setCoopModalOpen] = useState<boolean>(() => Boolean(urlInfo.urlRoomCode));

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
    setActiveSave(preset);
    setScreen('editor');
  }, []);

  const handleStartScratch = useCallback(() => {
    const scratch = createPresetSave('scratch');
    saveCreatureToStorage(scratch);
    setCoopSession(null);
    setActiveSave(scratch);
    setScreen('editor');
  }, []);

  const handleImportDna = useCallback((imported: CreatureSaveData) => {
    saveCreatureToStorage(imported);
    setCoopSession(null);
    setActiveSave(imported);
    setScreen('editor');
  }, []);

  const handleResumeSaved = useCallback(() => {
    const stored = loadCreatureFromStorage();
    if (stored) {
      setCoopSession(null);
      setActiveSave(stored);
      setScreen('world');
    }
  }, []);

  const handleEnterWorld = useCallback((finalSave: CreatureSaveData) => {
    saveCreatureToStorage(finalSave);
    setActiveSave(finalSave);
    setScreen('world');
  }, []);

  const handleOpenEditorFromWorld = useCallback((currentSave: CreatureSaveData) => {
    setActiveSave(currentSave);
    setScreen('editor');
  }, []);

  const handleBackToMenu = useCallback((currentSave?: CreatureSaveData) => {
    if (currentSave) {
      setActiveSave(currentSave);
    }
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
          urlDnaRaw={urlInfo.urlDnaRaw}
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
        initialRoomCode={urlInfo.urlRoomCode}
        defaultPlayerName={activeSave.species}
        currentSave={activeSave}
        onClose={() => setCoopModalOpen(false)}
        onJoinSession={handleJoinCoopSession}
      />
    </div>
  );
}
