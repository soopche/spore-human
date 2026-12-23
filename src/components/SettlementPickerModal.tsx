import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Crown, MapPin, Settings2, Shield, Swords, Users, X } from 'lucide-react';
import { PLAYABLE_SETTLEMENTS, PlayableSettlementId } from '../core/factionsSystem';
import { MqttCoopSettings, MqttSettlementRecord, formatCountdownMmSs } from '../net/mqttRoom';
import { NEST_POS, WORLD_PLAY_RADIUS } from '../three/terrain';
import { MAP_PX, getBiomeBaseCanvas } from './WorldMapModal';

interface SettlementPickerModalProps {
  open: boolean;
  roomCode: string;
  localPlayerId: string;
  isHost: boolean;
  playerCount: number;
  currentSettlementId: PlayableSettlementId | null;
  settlements: MqttSettlementRecord[];
  coopSettings: MqttCoopSettings;
  canCancel?: boolean;
  onCancel?: () => void;
  onSelectSettlement: (settlementId: PlayableSettlementId) => void;
  onUpdateCoopSettings: (partial: Partial<MqttCoopSettings>) => void;
}

export const SettlementPickerModal: React.FC<SettlementPickerModalProps> = ({
  open,
  roomCode,
  localPlayerId,
  isHost,
  playerCount,
  currentSettlementId,
  settlements,
  coopSettings,
  canCancel = false,
  onCancel,
  onSelectSettlement,
  onUpdateCoopSettings,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredId, setHoveredId] = useState<PlayableSettlementId | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(getBiomeBaseCanvas(), 0, 0);
  }, [open]);

  if (!open) return null;

  const span = WORLD_PLAY_RADIUS * 2;
  const toPct = (w: number) => Math.max(7, Math.min(93, ((w / span) + 0.5) * 100));

  const recById = new Map<PlayableSettlementId, MqttSettlementRecord>();
  for (const s of settlements) recById.set(s.id, s);

  const hoveredSlot = hoveredId
    ? PLAYABLE_SETTLEMENTS.find((s) => s.id === hoveredId) ?? null
    : null;
  const hoveredRec = hoveredId ? recById.get(hoveredId) ?? null : null;

  return (
    <div
      data-testid="settlement-picker-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Выбор поселения в кооперативе"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#041015]/88 backdrop-blur-sm p-3"
    >
      <div className="w-full max-w-[680px] max-h-[94dvh] overflow-y-auto rounded-2xl bg-[#0a1f26] border border-sky-400/40 p-3.5 sm:p-4 text-stone-100 shadow-2xl">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-amber-50 leading-tight">
                Выберите поселение на карте
              </h2>
              <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[11px] font-bold text-sky-200 font-mono-num">
                {isHost ? <Crown className="w-3 h-3 text-amber-300" /> : <Users className="w-3 h-3" />}
                #{roomCode} · {playerCount}/4
              </span>
            </div>
            <p className="text-[11px] text-teal-200/85 mt-0.5 leading-snug">
              1 клик по любому свободному поселению ботов — оно обнулится до Эпохи 0 и станет вашей базой в общем мире.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="picker-copy-link-btn"
              onClick={() => {
                const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              }}
              title="Скопировать ссылку-приглашение"
              className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-2 py-1.5 text-[10px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Скопировано' : 'Ссылка'}</span>
            </button>
            <button
              type="button"
              data-testid="picker-settings-toggle"
              onClick={() => setSettingsOpen((o) => !o)}
              title="Настройки кооператива"
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition ${
                settingsOpen
                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-stone-100'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Настройки</span>
            </button>
            {canCancel && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Закрыть выбор поселения"
                className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Co-op Settings Strip */}
        {settingsOpen && (
          <div
            data-testid="picker-coop-settings"
            className="mb-2.5 rounded-xl bg-[#07161b] border border-sky-400/30 p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-sky-200">Настройки кооператива</span>
              {!isHost && (
                <span className="text-[10px] text-stone-400">Изменяет хост комнаты</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
              <label className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 cursor-pointer">
                <span className="text-stone-200">Общие ресурсы на карте</span>
                <input
                  type="checkbox"
                  checked={coopSettings.sharedWorldResources}
                  disabled={!isHost}
                  onChange={(e) => onUpdateCoopSettings({ sharedWorldResources: e.target.checked })}
                  className="accent-teal-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 cursor-pointer">
                <span className="text-stone-200">Своя база и эпоха у каждого</span>
                <input
                  type="checkbox"
                  checked={coopSettings.separateSettlements}
                  disabled={!isHost}
                  onChange={(e) => onUpdateCoopSettings({ separateSettlements: e.target.checked })}
                  className="accent-teal-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 cursor-pointer">
                <span className="text-stone-200 flex items-center gap-1">
                  <Swords className="w-3 h-3 text-rose-300" /> Дружественный огонь (PvP)
                </span>
                <input
                  type="checkbox"
                  checked={coopSettings.friendlyFire}
                  disabled={!isHost}
                  onChange={(e) => onUpdateCoopSettings({ friendlyFire: e.target.checked })}
                  className="accent-rose-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 cursor-pointer">
                <span className="text-stone-200">Метки игроков на карте</span>
                <input
                  type="checkbox"
                  checked={coopSettings.showTeammatesOnMap}
                  disabled={!isHost}
                  onChange={(e) => onUpdateCoopSettings({ showTeammatesOnMap: e.target.checked })}
                  className="accent-sky-400 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* Interactive 1-Click Minimap + Side Legend */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,380px)_1fr] gap-3 items-start">
          <div className="relative w-full aspect-square max-w-[380px] mx-auto rounded-xl overflow-hidden border border-white/20 bg-slate-900 shadow-inner">
            <canvas
              ref={canvasRef}
              width={MAP_PX}
              height={MAP_PX}
              className="w-full h-full block"
            />
            {PLAYABLE_SETTLEMENTS.map((slot) => {
              const wx = slot.id === 'player' ? NEST_POS.x : slot.posX;
              const wz = slot.id === 'player' ? NEST_POS.z : slot.posZ;
              const leftPct = toPct(wx);
              const topPct = toPct(wz);
              const rec = recById.get(slot.id);
              const reservationExpired = Boolean(rec?.reservedUntil != null && rec.reservedUntil <= nowTs);
              const isReservedOffline = Boolean(
                rec?.ownerId &&
                  rec.ownerId !== localPlayerId &&
                  rec.disconnectedAt != null &&
                  rec.reservedUntil != null &&
                  rec.reservedUntil > nowTs
              );
              const occupiedByOther = Boolean(
                rec?.ownerId && rec.ownerId !== localPlayerId && !reservationExpired
              );
              const isMine = currentSettlementId === slot.id || rec?.ownerId === localPlayerId;

              return (
                <button
                  key={slot.id}
                  type="button"
                  data-testid={`pick-settlement-${slot.id}`}
                  disabled={occupiedByOther}
                  onMouseEnter={() => setHoveredId(slot.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === slot.id ? null : prev))}
                  onClick={() => {
                    if (!occupiedByOther) onSelectSettlement(slot.id);
                  }}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    occupiedByOther ? 'cursor-not-allowed z-10' : 'cursor-pointer z-20 hover:z-30'
                  }`}
                >
                  <span
                    className={`relative flex items-center justify-center w-7 h-7 rounded-full border-2 shadow-lg transition-transform ${
                      isReservedOffline
                        ? 'bg-amber-600/85 border-amber-200 text-white opacity-90'
                        : occupiedByOther
                          ? 'bg-sky-600/90 border-sky-200 text-white opacity-90'
                          : isMine
                            ? 'bg-teal-400 border-white text-slate-950 scale-110'
                            : 'bg-amber-400 hover:bg-emerald-400 border-slate-950 text-slate-950 group-hover:scale-125'
                    }`}
                  >
                    {occupiedByOther ? (
                      <Crown className="w-3.5 h-3.5" />
                    ) : isMine ? (
                      <Shield className="w-3.5 h-3.5" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-md text-[9px] leading-tight font-bold whitespace-nowrap shadow-md border ${
                      isReservedOffline
                        ? 'bg-amber-950/95 border-amber-300/60 text-amber-100'
                        : occupiedByOther
                          ? 'bg-sky-950/92 border-sky-300/60 text-sky-100'
                          : isMine
                            ? 'bg-teal-950/95 border-teal-300/70 text-teal-100'
                            : 'bg-[#07181e]/92 border-amber-300/60 text-amber-100 group-hover:bg-emerald-950 group-hover:border-emerald-300 group-hover:text-emerald-100'
                    }`}
                  >
                    {isReservedOffline
                      ? `⏳ ${rec?.ownerName ?? 'Игрок'} · ${formatCountdownMmSs((rec?.reservedUntil ?? nowTs) - nowTs)}`
                      : occupiedByOther
                        ? `${rec?.ownerName ?? 'Игрок'} · Эп.${rec?.eraIndex ?? 0}`
                        : slot.id === 'player'
                          ? 'Бухта'
                          : slot.id === 'iron_bastion'
                            ? 'Бастион'
                            : slot.id === 'forest_hunters'
                              ? 'Крона'
                              : slot.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Compact Settlement Quick List (mirrors minimap for clarity & accessibility) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-stone-300 mb-1">
              Поселения на карте (1 клик):
            </div>
            {PLAYABLE_SETTLEMENTS.map((slot) => {
              const rec = recById.get(slot.id);
              const reservationExpired = Boolean(rec?.reservedUntil != null && rec.reservedUntil <= nowTs);
              const isReservedOffline = Boolean(
                rec?.ownerId &&
                  rec.ownerId !== localPlayerId &&
                  rec.disconnectedAt != null &&
                  rec.reservedUntil != null &&
                  rec.reservedUntil > nowTs
              );
              const occupiedByOther = Boolean(
                rec?.ownerId && rec.ownerId !== localPlayerId && !reservationExpired
              );
              const isMine = currentSettlementId === slot.id || rec?.ownerId === localPlayerId;
              const isHovered = hoveredId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={occupiedByOther}
                  onMouseEnter={() => setHoveredId(slot.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === slot.id ? null : prev))}
                  onClick={() => {
                    if (!occupiedByOther) onSelectSettlement(slot.id);
                  }}
                  className={`w-full text-left rounded-xl border px-2.5 py-2 transition ${
                    occupiedByOther
                      ? 'bg-sky-950/35 border-sky-400/25 text-stone-400 cursor-not-allowed'
                      : isMine
                        ? 'bg-teal-950/60 border-teal-400/60 text-teal-50 cursor-pointer'
                        : isHovered
                          ? 'bg-emerald-950/65 border-emerald-400/65 text-white cursor-pointer'
                          : 'bg-[#07161b]/90 border-white/12 hover:border-amber-300/55 text-stone-100 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: isReservedOffline ? '#f59e0b' : occupiedByOther ? '#38bdf8' : slot.primaryColor }}
                      />
                      <span className="truncate">{slot.name}</span>
                    </span>
                    {isReservedOffline ? (
                      <span className="shrink-0 rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 font-mono-num">
                        ⏳ {rec?.ownerName ?? 'Игрок'} · {formatCountdownMmSs((rec?.reservedUntil ?? nowTs) - nowTs)}
                      </span>
                    ) : occupiedByOther ? (
                      <span className="shrink-0 rounded bg-sky-500/25 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                        👑 {rec?.ownerName ?? 'Игрок'} · Эп.{rec?.eraIndex ?? 0}
                      </span>
                    ) : isMine ? (
                      <span className="shrink-0 rounded bg-teal-400/25 px-1.5 py-0.5 text-[9px] font-bold text-teal-200">
                        Ваша база
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                        Бот → Эп. 0
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    {slot.biomeLabel}
                  </div>
                </button>
              );
            })}

            {hoveredSlot && (
              <div className="rounded-xl bg-white/5 border border-white/10 p-2 text-[10px] text-stone-300 leading-snug">
                <span className="font-bold text-amber-200">{hoveredSlot.name}: </span>
                {hoveredRec?.ownerId &&
                hoveredRec.ownerId !== localPlayerId &&
                !(hoveredRec.reservedUntil != null && hoveredRec.reservedUntil <= nowTs)
                  ? hoveredRec.disconnectedAt != null && hoveredRec.reservedUntil != null
                    ? `Забронировано за отключившимся игроком ${hoveredRec.ownerName} ещё на ${formatCountdownMmSs(hoveredRec.reservedUntil - nowTs)} (Эп.${hoveredRec.eraIndex}).`
                    : `Занято игроком ${hoveredRec.ownerName} (Эпоха ${hoveredRec.eraIndex}). Выберите другое поселение.`
                  : `${hoveredSlot.description} При выборе боты исчезнут, а лагерь начнёт с Эпохи 0.`}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
