import React, { useEffect, useRef } from 'react';
import { Compass, MapPin, X } from 'lucide-react';
import { FactionCampState, PLAYABLE_SETTLEMENTS, PlayableSettlementId, getSettlementSlot } from '../core/factionsSystem';
import { MqttSettlementRecord } from '../net/mqttRoom';
import { BIOME_LABELS, BiomeType, MINI_LAKES, NEST_POS, WORLD_PLAY_RADIUS, getBiomeAt } from '../three/terrain';

export interface MapMarkerEntity {
  x: number;
  z: number;
  label: string;
  dropLabel?: string;
  color: string;
  kind: 'ally' | 'enemy' | 'vehicle' | 'boss' | 'coop_player';
  isAquatic?: boolean;
  defeated?: boolean;
}

interface WorldMapModalProps {
  open: boolean;
  onClose: () => void;
  playerX: number;
  playerZ: number;
  playerYawDeg: number;
  visionMeters: number;
  currentBiome: BiomeType;
  homeSettlementId?: PlayableSettlementId;
  roomSettlements?: MqttSettlementRecord[];
  localPlayerId?: string | null;
  factions: FactionCampState[];
  entities: MapMarkerEntity[];
}

// Cached offscreen terrain bitmap so opening M map is instantaneous (0ms)!
let cachedBiomeCanvas: HTMLCanvasElement | null = null;
export const MAP_PX = 420;

export function getBiomeBaseCanvas(): HTMLCanvasElement {
  if (cachedBiomeCanvas) return cachedBiomeCanvas;
  const c = document.createElement('canvas');
  c.width = MAP_PX;
  c.height = MAP_PX;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(MAP_PX, MAP_PX);
  const data = img.data;

  const palette: Record<BiomeType, [number, number, number]> = {
    deep_water: [17, 68, 94],
    shallow_water: [26, 138, 152],
    beach: [218, 187, 122],
    plains: [118, 174, 72],
    forest: [47, 114, 52],
    mountains: [112, 116, 124],
  };

  const span = WORLD_PLAY_RADIUS * 2;
  for (let py = 0; py < MAP_PX; py++) {
    const wz = (py / MAP_PX - 0.5) * span;
    for (let px = 0; px < MAP_PX; px++) {
      const wx = (px / MAP_PX - 0.5) * span;
      const b = getBiomeAt(wx, wz);
      const [r, g, bl] = palette[b];
      const idx = (py * MAP_PX + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = bl;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle biome labels
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  const toPx = (v: number) => ((v / span) + 0.5) * MAP_PX;
  ctx.fillText('МОРЕ', toPx(-145), toPx(0));
  ctx.fillText('ЛЕС', toPx(148), toPx(-175));
  ctx.fillText('РАВНИНА', toPx(195), toPx(42));
  ctx.fillText('ГОРЫ И СКАЛЫ', toPx(135), toPx(172));

  cachedBiomeCanvas = c;
  return c;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  open,
  onClose,
  playerX,
  playerZ,
  playerYawDeg,
  visionMeters,
  currentBiome,
  homeSettlementId = 'player',
  roomSettlements,
  localPlayerId = null,
  factions,
  entities,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const base = getBiomeBaseCanvas();
    ctx.drawImage(base, 0, 0);

    const span = WORLD_PLAY_RADIUS * 2;
    const toX = (wx: number) => ((wx / span) + 0.5) * MAP_PX;
    const toY = (wz: number) => ((wz / span) + 0.5) * MAP_PX;
    const pxPerMeter = MAP_PX / span;

    // Player vision range circle
    const ppx = toX(playerX);
    const ppy = toY(playerZ);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ppx, ppy, Math.max(12, visionMeters * pxPerMeter), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();

    const roomById = new Map<PlayableSettlementId, MqttSettlementRecord>();
    if (roomSettlements) {
      for (const rs of roomSettlements) roomById.set(rs.id, rs);
    }

    // Draw 5 inland freshwater mini-lakes (drinkable water + freshwater fish!)
    for (const lake of MINI_LAKES) {
      const lx = toX(lake.x);
      const ly = toY(lake.z);
      const lr = Math.max(5.5, lake.radius * pxPerMeter);
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 184, 166, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.strokeText('Озеро', lx, ly - lr - 3);
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('Озеро', lx, ly - lr - 3);
      ctx.restore();
    }

    // Own camp marker (supports ANY of the 5 settlements!)
    const ownSlot = getSettlementSlot(homeSettlementId);
    const ownX = homeSettlementId === 'player' ? NEST_POS.x : ownSlot.posX;
    const ownZ = homeSettlementId === 'player' ? NEST_POS.z : ownSlot.posZ;
    const nx = toX(ownX);
    const ny = toY(ownZ);
    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
    ctx.textAlign = 'center';
    ctx.strokeText(`Ваш лагерь`, nx, ny - 10);
    ctx.fillStyle = '#99f6e4';
    ctx.fillText(`Ваш лагерь`, nx, ny - 10);

    // If local player chose another settlement, still draw the 'player' bay slot if another player owns it!
    if (homeSettlementId !== 'player') {
      const bayRec = roomById.get('player');
      const bx = toX(NEST_POS.x);
      const by = toY(NEST_POS.z);
      const isHumanPeer = Boolean(bayRec?.ownerId && bayRec.ownerId !== localPlayerId);
      ctx.fillStyle = isHumanPeer ? '#38bdf8' : '#94a3b8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(bx - 5.5, by - 5.5, 11, 11);
      ctx.strokeRect(bx - 5.5, by - 5.5, 11, 11);
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      const bayLabel = isHumanPeer
        ? `★ ${bayRec?.ownerName ?? 'Игрок'} (Эп.${bayRec?.eraIndex ?? 0})`
        : `${PLAYABLE_SETTLEMENTS[0].name}`;
      ctx.strokeText(bayLabel, bx, by - 9);
      ctx.fillStyle = isHumanPeer ? '#bae6fd' : '#cbd5e1';
      ctx.fillText(bayLabel, bx, by - 9);
    }

    // 4 Biome settlements (either AI bot tribe or another co-op player's base!)
    for (const f of factions) {
      if (f.id === homeSettlementId) continue;
      const fx = toX(f.posX);
      const fy = toY(f.posZ);
      const rs = roomById.get(f.id);
      const isHumanPeer = Boolean(rs?.ownerId && rs.ownerId !== localPlayerId);
      const col = isHumanPeer
        ? '#38bdf8'
        : f.relation === 'captured' || f.relation === 'vassal'
          ? '#4ade80'
          : f.relation === 'allied' || f.relation === 'tributary'
            ? '#38bdf8'
            : f.relation === 'hostile'
              ? '#fb7185'
              : '#fbbf24';
      ctx.fillStyle = col;
      ctx.strokeStyle = isHumanPeer ? '#e0f2fe' : '#0f172a';
      ctx.lineWidth = 2;
      if (isHumanPeer) {
        ctx.beginPath();
        ctx.arc(fx, fy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(fx - 5.5, fy - 5.5, 11, 11);
        ctx.strokeRect(fx - 5.5, fy - 5.5, 11, 11);
      }

      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      const eraBadge = isHumanPeer
        ? `★ ${rs?.ownerName ?? 'Игрок'} (Эп.${rs?.eraIndex ?? 0}${rs?.eraSubStage === 1 ? '★' : ''})`
        : `${f.name} (Эп.${f.eraIndex}${f.eraSubStage === 1 ? '★' : ''})`;
      ctx.strokeText(eraBadge, fx, fy - 10);
      ctx.fillStyle = isHumanPeer ? '#bae6fd' : '#ffffff';
      ctx.fillText(eraBadge, fx, fy - 10);
    }

    // Entities (squad, vehicles, detected predators, colossal bosses, co-op players)
    for (const ent of entities) {
      const ex = toX(ent.x);
      const ey = toY(ent.z);
      if (ent.kind === 'boss') {
        const isWaterBoss = Boolean(ent.isAquatic);
        ctx.save();
        ctx.globalAlpha = ent.defeated ? 0.55 : 1.0;
        // Subtle outer danger halo
        ctx.beginPath();
        ctx.arc(ex, ey, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = isWaterBoss ? 'rgba(6, 182, 212, 0.25)' : 'rgba(220, 38, 38, 0.24)';
        ctx.fill();
        ctx.strokeStyle = isWaterBoss ? '#67e8f9' : '#fca5a5';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.translate(ex, ey);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = ent.color;
        ctx.strokeStyle = isWaterBoss ? '#e0f2fe' : '#fef08a';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.restore();

        ctx.font = 'bold 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
        const bossTitle = ent.defeated ? `${ent.label} (возр.)` : ent.label;
        const titleHalfW = ctx.measureText(bossTitle).width * 0.5;
        const titleX = Math.max(titleHalfW + 6, Math.min(MAP_PX - titleHalfW - 6, ex));
        ctx.strokeText(bossTitle, titleX, ey + 19);
        ctx.fillStyle = isWaterBoss ? '#67e8f9' : '#fde047';
        ctx.fillText(bossTitle, titleX, ey + 19);
        if (ent.dropLabel) {
          ctx.font = 'bold 8.5px system-ui, sans-serif';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
          const shortRelic = ent.dropLabel
            .replace('Перепончатые драконьи крылья', 'Крылья дракона')
            .replace('Широкие орлиные крылья', 'Орлиные крылья')
            .replace('Панцирь и костяная чешуя', 'Костяной панцирь');
          const relicLine = `★ ${shortRelic}`;
          const relicHalfW = ctx.measureText(relicLine).width * 0.5;
          const relicX = Math.max(relicHalfW + 6, Math.min(MAP_PX - relicHalfW - 6, ex));
          ctx.strokeText(relicLine, relicX, ey + 30);
          ctx.fillStyle = '#fef08a';
          ctx.fillText(relicLine, relicX, ey + 30);
        }
      } else if (ent.kind === 'coop_player') {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.fillStyle = '#bae6fd';
        ctx.textAlign = 'center';
        ctx.fillText(ent.label, ex, ey - 8);
      } else {
        ctx.fillStyle = ent.color;
        ctx.beginPath();
        ctx.arc(ex, ey, ent.kind === 'vehicle' ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player directional triangle
    const rad = ((playerYawDeg + 180) * Math.PI) / 180;
    ctx.save();
    ctx.translate(ppx, ppy);
    ctx.rotate(rad);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [open, playerX, playerZ, playerYawDeg, visionMeters, homeSettlementId, roomSettlements, localPlayerId, factions, entities]);

  if (!open) return null;

  return (
    <div
      data-testid="world-map-modal"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#061317]/80 p-4"
    >
      <div className="w-full max-w-[490px] rounded-2xl bg-[#0c2228] border border-white/15 p-4 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-teal-300" />
            <div>
              <h2 className="font-display text-base font-bold leading-tight">Карта острова</h2>
              <p className="text-[11px] text-teal-200/80">
                Биом: {BIOME_LABELS[currentBiome]} · Обзор глаз: {visionMeters} м
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть карту"
            className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-white/15 bg-slate-900">
          <canvas
            ref={canvasRef}
            width={MAP_PX}
            height={MAP_PX}
            className="w-full h-auto block"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-stone-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-400 inline-block" /> Лагерь
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Нейтрал.
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Враги
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rotate-45 bg-red-600 border border-yellow-300 inline-block" /> Босс (суша)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rotate-45 bg-cyan-500 border border-sky-100 inline-block" /> Босс (вода)
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-stone-400">
            <MapPin className="w-3 h-3" /> M / Esc — закрыть
          </span>
        </div>
      </div>
    </div>
  );
};
