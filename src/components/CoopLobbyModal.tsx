import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileJson,
  RefreshCw,
  Shield,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  CreatureSaveData,
  exportSaveAsJson,
  parseSporeAnalogDna,
} from '../core/dnaContract';
import {
  PLAYABLE_SETTLEMENTS,
  PlayableSettlementId,
} from '../core/factionsSystem';
import {
  apiCreateRoom,
  apiFetchRooms,
  apiGetRoom,
} from '../core/multiplayerClient';
import {
  CoopSessionConfig,
  RoomSummary,
  isValidRoomCode,
  sanitizePlayerName,
  sanitizeRoomCode,
} from '../core/multiplayerTypes';
import {
  MqttCoopSessionConfig,
  generateMqttRoomCode,
  isValidMqttRoomCode,
  normalizeMqttRoomCode,
} from '../net/mqttRoom';

interface CoopLobbyModalProps {
  open: boolean;
  initialRoomCode?: string | null;
  defaultPlayerName: string;
  currentSave: CreatureSaveData;
  onClose: () => void;
  onJoinSession: (config: CoopSessionConfig, loadedSave?: CreatureSaveData) => void;
  onJoinMqttCoop?: (config: MqttCoopSessionConfig) => void;
}

export const CoopLobbyModal: React.FC<CoopLobbyModalProps> = ({
  open,
  initialRoomCode,
  defaultPlayerName,
  currentSave,
  onClose,
  onJoinSession,
  onJoinMqttCoop,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState(defaultPlayerName || 'Вожак');
  const [settlementId, setSettlementId] = useState<PlayableSettlementId>('player');
  const [saveMode, setSaveMode] = useState<'fresh' | 'current' | 'upload'>('fresh');
  const [uploadedSaveJson, setUploadedSaveJson] = useState<string | null>(null);
  const [uploadedSaveLabel, setUploadedSaveLabel] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState(sanitizeRoomCode(initialRoomCode ?? ''));
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const [inspectedRoom, setInspectedRoom] = useState<RoomSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdRoom, setCreatedRoom] = useState<RoomSummary | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const refreshRooms = async () => {
    const rooms = await apiFetchRooms();
    setOpenRooms(rooms);
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setCreatedRoom(null);
    setPlayerName((prev) => (prev.trim() ? prev : defaultPlayerName || 'Вожак'));
    refreshRooms();

    if (initialRoomCode) {
      const code = sanitizeRoomCode(initialRoomCode);
      setTab('join');
      setJoinCode(code);
      if (isValidRoomCode(code)) {
        apiGetRoom(code).then((res) => {
          if (res.ok) {
            setInspectedRoom(res.room);
            const free = PLAYABLE_SETTLEMENTS.find(
              (s) => !res.room.takenSettlements.includes(s.id)
            );
            if (free) setSettlementId(free.id);
          }
        });
      }
    }
  }, [open, initialRoomCode, defaultPlayerName]);

  if (!open) return null;

  const takenSet = new Set<PlayableSettlementId>(
    tab === 'join' && inspectedRoom ? inspectedRoom.takenSettlements : []
  );

  const handleUploadSaveFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseSporeAnalogDna(text);
      if (!parsed.ok) {
        setErrorMsg(parsed.error);
        return;
      }
      setUploadedSaveJson(exportSaveAsJson(parsed.data));
      setUploadedSaveLabel(`${file.name} (${parsed.data.species}, Эп.${parsed.data.eraIndex})`);
      setSaveMode('upload');
      setErrorMsg(null);
    };
    reader.readAsText(file);
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);
    const cleanName = sanitizePlayerName(playerName);
    if (onJoinMqttCoop) {
      const code = generateMqttRoomCode();
      setCreatedRoom({
        code,
        hostName: cleanName,
        createdAt: Date.now(),
        hasSharedSave: false,
        maxPlayers: 4,
        players: [{ playerId: 'self', name: cleanName, settlementId: 'player' }],
        takenSettlements: ['player'],
      });
      return;
    }

    setLoading(true);
    let sharedSaveJson: string | null = null;
    if (saveMode === 'current') {
      sharedSaveJson = exportSaveAsJson(currentSave);
    } else if (saveMode === 'upload') {
      if (!uploadedSaveJson) {
        setLoading(false);
        setErrorMsg('Сначала выберите файл сохранения (.json).');
        return;
      }
      sharedSaveJson = uploadedSaveJson;
    }

    const res = await apiCreateRoom(cleanName, sharedSaveJson);
    setLoading(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setCreatedRoom(res.room);
  };

  const handleEnterCreatedRoom = () => {
    if (!createdRoom) return;
    const cleanName = sanitizePlayerName(playerName);
    if (onJoinMqttCoop && isValidMqttRoomCode(createdRoom.code)) {
      onJoinMqttCoop({
        roomCode: createdRoom.code,
        playerName: cleanName,
        preferHost: true,
      });
      return;
    }
    let loadedSave: CreatureSaveData | undefined;
    let sharedSaveJson: string | null = null;

    if (saveMode === 'current') {
      loadedSave = currentSave;
      sharedSaveJson = exportSaveAsJson(currentSave);
    } else if (saveMode === 'upload' && uploadedSaveJson) {
      const parsed = parseSporeAnalogDna(uploadedSaveJson);
      if (parsed.ok) loadedSave = parsed.data;
      sharedSaveJson = uploadedSaveJson;
    }

    onJoinSession(
      {
        roomCode: createdRoom.code,
        playerName: cleanName,
        settlementId,
        sharedSaveJson,
        isHost: true,
      },
      loadedSave
    );
  };

  const handleInspectCode = async (rawCode: string) => {
    const code = sanitizeRoomCode(rawCode);
    setJoinCode(code);
    setErrorMsg(null);
    if (!isValidRoomCode(code)) {
      setInspectedRoom(null);
      return;
    }
    const res = await apiGetRoom(code);
    if (res.ok) {
      setInspectedRoom(res.room);
      if (res.room.takenSettlements.includes(settlementId)) {
        const free = PLAYABLE_SETTLEMENTS.find(
          (s) => !res.room.takenSettlements.includes(s.id)
        );
        if (free) setSettlementId(free.id);
      }
    } else {
      setInspectedRoom(null);
    }
  };

  const handleJoinExisting = async () => {
    setErrorMsg(null);
    const mqttCode = normalizeMqttRoomCode(joinCode);
    if (onJoinMqttCoop && isValidMqttRoomCode(mqttCode)) {
      onJoinMqttCoop({
        roomCode: mqttCode,
        playerName: sanitizePlayerName(playerName),
        preferHost: false,
      });
      return;
    }

    const code = sanitizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) {
      setErrorMsg('Введите двухзначный код комнаты MQTT (10–99).');
      return;
    }

    setLoading(true);
    const res = await apiGetRoom(code);
    setLoading(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    let chosenSettlement = settlementId;
    if (res.room.takenSettlements.includes(chosenSettlement)) {
      const free = PLAYABLE_SETTLEMENTS.find(
        (s) => !res.room.takenSettlements.includes(s.id)
      );
      if (!free) {
        setErrorMsg('Все 5 поселений в этой комнате уже заняты.');
        return;
      }
      chosenSettlement = free.id;
    }

    let loadedSave: CreatureSaveData | undefined;
    if (res.sharedSaveJson) {
      const parsed = parseSporeAnalogDna(res.sharedSaveJson);
      if (parsed.ok) {
        loadedSave = parsed.data;
      }
    }

    onJoinSession(
      {
        roomCode: res.room.code,
        playerName: sanitizePlayerName(playerName),
        settlementId: chosenSettlement,
        sharedSaveJson: res.sharedSaveJson,
      },
      loadedSave
    );
  };

  const handleCopyInvite = () => {
    if (!createdRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${createdRoom.code}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Онлайн кооператив · Сессионная комната"
      data-testid="coop-lobby-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0d2429] border border-sky-400/35 p-5 text-stone-100 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-sky-500/20 border border-sky-400/40 p-2 text-sky-300">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-amber-50">
                Онлайн кооператив · Сессионная комната
              </h2>
              <p className="text-[11px] text-stone-300">
                Разовая сессия без аккаунтов или совместная загрузка сохранения. До 5 поселений на острове.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно кооператива"
            className="rounded-lg bg-white/10 p-1.5 text-stone-300 hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Created room confirmation card */}
        {createdRoom ? (
          <div className="rounded-2xl bg-emerald-950/55 border border-emerald-400/45 p-5 space-y-4 text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" /> Комната создана!
            </div>
            <div>
              <div className="text-xs text-stone-300 mb-1">Код комнаты для друга</div>
              <div
                data-testid="created-room-code"
                className="font-mono-num text-4xl font-extrabold tracking-[0.2em] text-amber-300"
              >
                {createdRoom.code}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2 text-xs font-semibold text-stone-100 cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4 text-sky-300" />}
                <span>{copiedCode ? 'Ссылка скопирована' : 'Скопировать ссылку-приглашение'}</span>
              </button>
              <button
                type="button"
                data-testid="coop-enter-world-btn"
                onClick={handleEnterCreatedRoom}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer shadow-lg"
              >
                <Shield className="w-4 h-4" />
                <span>Войти в мир</span>
              </button>
            </div>
            <p className="text-[11px] text-stone-300">
              Вы начнёте в поселении:{' '}
              <strong className="text-teal-200">
                {PLAYABLE_SETTLEMENTS.find((s) => s.id === settlementId)?.name}
              </strong>
              . Друзья смогут выбрать любое другое свободное поселение.
            </p>
          </div>
        ) : (
          <>
            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#07161a] p-1 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setTab('create');
                  setErrorMsg(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold cursor-pointer transition ${
                  tab === 'create'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-stone-300 hover:bg-white/5'
                }`}
              >
                Создать комнату
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  setErrorMsg(null);
                  refreshRooms();
                }}
                className={`rounded-lg py-2 text-xs font-bold cursor-pointer transition ${
                  tab === 'join'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-stone-300 hover:bg-white/5'
                }`}
              >
                Войти по коду ({openRooms.length})
              </button>
            </div>

            {/* Player Name */}
            <div>
              <label htmlFor="coop-player-name" className="block text-xs font-semibold text-stone-300 mb-1">
                Имя игрока в сессии
              </label>
              <input
                id="coop-player-name"
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Например: Вожак Рифа"
                className="w-full rounded-xl bg-[#07161a] border border-white/15 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            {tab === 'create' ? (
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <FileJson className="w-4 h-4" /> Мир для этой сессии
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveMode('fresh')}
                    className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer transition ${
                      saveMode === 'fresh'
                        ? 'bg-teal-500/20 border-teal-300 text-white'
                        : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-bold">Разовая игра</div>
                    <div className="text-[10px] text-stone-300 mt-0.5">
                      Новый мир с чистого листа, поиграли и разошлись
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaveMode('current')}
                    className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer transition ${
                      saveMode === 'current'
                        ? 'bg-teal-500/20 border-teal-300 text-white'
                        : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-bold">Текущий мир</div>
                    <div className="text-[10px] text-stone-300 mt-0.5">
                      Раздать {currentSave.species} (Эп.{currentSave.eraIndex}) всем
                    </div>
                  </button>
                  <label
                    className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer transition block ${
                      saveMode === 'upload'
                        ? 'bg-teal-500/20 border-teal-300 text-white'
                        : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5 text-amber-300" /> Загрузить JSON
                    </div>
                    <div className="text-[10px] text-stone-300 mt-0.5 truncate">
                      {uploadedSaveLabel || 'Совместная загрузка файла'}
                    </div>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleUploadSaveFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => handleInspectCode(e.target.value)}
                    placeholder="Код комнаты (например A7K2P)"
                    data-testid="coop-join-code-input"
                    className="flex-1 rounded-xl bg-[#07161a] border border-white/15 px-3 py-2 font-mono-num text-sm uppercase tracking-widest text-amber-300 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={refreshRooms}
                    title="Обновить список комнат"
                    className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-stone-200 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {inspectedRoom && (
                  <div className="rounded-xl bg-sky-950/50 border border-sky-400/35 px-3 py-2 text-xs flex items-center justify-between">
                    <span>
                      Комната <strong className="text-amber-300">{inspectedRoom.code}</strong> · Хост: {inspectedRoom.hostName}
                      {inspectedRoom.hasSharedSave ? ' · Есть общее сохранение' : ''}
                    </span>
                    <span className="font-mono-num text-sky-300">
                      {inspectedRoom.players.length}/{inspectedRoom.maxPlayers} игр.
                    </span>
                  </div>
                )}

                {openRooms.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-stone-400">Активные комнаты сейчас:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                      {openRooms.map((r) => (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => handleInspectCode(r.code)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                            joinCode === r.code
                              ? 'bg-sky-500/25 border-sky-300 text-white'
                              : 'bg-white/5 border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          <span className="font-mono-num font-bold text-amber-300">{r.code}</span>
                          <span className="truncate mx-2 text-[11px] text-stone-300">{r.hostName}</span>
                          <span className="font-mono-num text-[10px] text-teal-300">
                            {r.players.length}/{r.maxPlayers}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Settlement Picker (All 5 settlements on the island!) */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-teal-200">
                Выберите поселение для старта (можно играть за любое племя острова)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PLAYABLE_SETTLEMENTS.map((slot) => {
                  const isTaken = takenSet.has(slot.id);
                  const selected = settlementId === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={isTaken}
                      data-testid={`coop-settlement-${slot.id}`}
                      onClick={() => setSettlementId(slot.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        isTaken
                          ? 'bg-black/30 border-white/5 opacity-50 cursor-not-allowed'
                          : selected
                            ? 'bg-amber-400/20 border-amber-300 text-white cursor-pointer'
                            : 'bg-white/5 border-white/10 hover:bg-white/10 text-stone-200 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-xs font-bold">
                          <span
                            className="w-3 h-3 rounded-full border border-white/60 shrink-0"
                            style={{ backgroundColor: slot.primaryColor }}
                          />
                          {slot.name}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            isTaken ? 'text-rose-300' : selected ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {isTaken ? 'Занято' : selected ? 'Выбрано' : 'Свободно'}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-400 mt-0.5">
                        {slot.biomeLabel} — {slot.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="rounded-lg bg-rose-950/70 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-stone-300 hover:bg-white/10 cursor-pointer"
              >
                Отмена
              </button>
              {tab === 'create' ? (
                <button
                  type="button"
                  disabled={loading}
                  data-testid="coop-create-btn"
                  onClick={handleCreateRoom}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
                >
                  <Users className="w-4 h-4" />
                  <span>{loading ? 'Создание...' : 'Создать комнату'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  data-testid="coop-join-submit-btn"
                  onClick={handleJoinExisting}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-400 hover:bg-sky-300 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
                >
                  <Users className="w-4 h-4" />
                  <span>{loading ? 'Подключение...' : 'Войти в сессию'}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
