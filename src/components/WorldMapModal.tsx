import React, { useEffect, useRef } from 'react';
import { X, Compass, MapPin } from 'lucide-react';
import { BiomeType, getBiomeAt } from '../three/terrain';
import { ERAS_CATALOG } from '../core/erasCatalog';
import type { EraIndex } from '../core/erasCatalog';
import { PLAYABLE_SETTLEMENTS } from '../core/factionsSystem';
import type { FactionCampState, FactionId, PlayableSettlementId } from '../core/factionsSystem';
import type { MqttSettlementRecord } from '../net/mqttRoom';

export interface MapMarkerEntity {
  x: number;
  z: number;
  kind: 'ally' | 'enemy' | 'boss' | 'coop_player' | 'event';
  label: string;
  dropLabel?: string;
  color: string;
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
  currentBiome?: BiomeType;
  factions: FactionCampState[];
  entities: MapMarkerEntity[];
  homeSettlementId?: PlayableSettlementId;
  roomSettlements?: MqttSettlementRecord[];
  localPlayerId?: string | null;
}

const WORLD_MIN = -220;
const WORLD_MAX = 250;
const WORLD_SPAN = WORLD_MAX - WORLD_MIN;
export const MAP_PX = 520;
const MAP_RES = MAP_PX;

let cachedBiomeCanvas: HTMLCanvasElement | null = null;

export function getBiomeBaseCanvas(): HTMLCanvasElement {
  if (cachedBiomeCanvas) return cachedBiomeCanvas;
  const c = document.createElement('canvas');
  c.width = MAP_RES;
  c.height = MAP_RES;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(MAP_RES, MAP_RES);
  const data = img.data;

  for (let py = 0; py < MAP_RES; py++) {
    const wz = WORLD_MIN + (py / MAP_RES) * WORLD_SPAN;
    for (let px = 0; px < MAP_RES; px++) {
      const wx = WORLD_MIN + (px / MAP_RES) * WORLD_SPAN;
      // Ignore inland mini-lakes on the map bitmap so lakes don't clutter the world map
      const b = getBiomeAt(wx, wz, true);
      let r = 80;
      let g = 145;
      let bl = 75;
      if (b === 'deep_water') {
        r = 14;
        g = 76;
        bl = 114;
      } else if (b === 'shallow_water') {
        r = 38;
        g = 152;
        bl = 178;
      } else if (b === 'beach') {
        r = 224;
        g = 198;
        bl = 136;
      } else if (b === 'plains') {
        r = 128;
        g = 178;
        bl = 84;
      } else if (b === 'forest') {
        r = 56;
        g = 124;
        bl = 64;
      } else if (b === 'mountains') {
        r = 132;
        g = 130;
        bl = 136;
      }
      const idx = (py * MAP_RES + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = bl;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedBiomeCanvas = c;
  return c;
}

function worldToMap(x: number, z: number): { mx: number; my: number } {
  return {
    mx: ((x - WORLD_MIN) / WORLD_SPAN) * MAP_RES,
    my: ((z - WORLD_MIN) / WORLD_SPAN) * MAP_RES,
  };
}

/**
 * Short 1-word boss names for crisp, clutter-free map badges.
 */
function getShortBossLabel(rawLabel: string): string {
  const lower = rawLabel.toLowerCase();
  if (lower.includes('краб') || lower.includes('кракен')) return 'Краб';
  if (lower.includes('голем')) return 'Голем';
  if (lower.includes('колосс')) return 'Колосс';
  if (lower.includes('левиафан')) return 'Левиафан';
  if (lower.includes('мегалодон')) return 'Мегалодон';
  const parts = rawLabel.trim().split(/[\s-]+/);
  return parts[parts.length - 1] || rawLabel;
}

/**
 * Draw a crisp, unmistakable fortified city emblem (shield/citadel shape + halo + bold title)
 */
function drawCityMarker(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  opts: {
    fillColor: string;
    borderColor: string;
    label: string;
    subBadge?: string;
    isOwn?: boolean;
    destroyed?: boolean;
  }
) {
  const r = opts.isOwn ? 13 : 11;

  ctx.save();
  // Soft outer contrast ring so cities stand out immediately against any biome
  ctx.beginPath();
  ctx.arc(mx, my, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = opts.isOwn ? 'rgba(250, 204, 21, 0.24)' : 'rgba(6, 18, 22, 0.42)';
  ctx.fill();

  // Fortified octagon/citadel badge
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const px = mx + Math.cos(a) * r;
    const py = my + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = opts.destroyed ? '#475569' : opts.fillColor;
  ctx.fill();
  ctx.strokeStyle = opts.borderColor;
  ctx.lineWidth = opts.isOwn ? 2.8 : 2.2;
  ctx.stroke();

  // Inner castle/tower silhouette (3 battlements)
  ctx.fillStyle = '#071317';
  const bw = opts.isOwn ? 11 : 9;
  const bh = opts.isOwn ? 8 : 7;
  ctx.fillRect(mx - bw / 2, my - bh / 2 + 2, bw, bh - 2);
  const toothW = bw / 5;
  ctx.fillRect(mx - bw / 2, my - bh / 2 - 1, toothW, 3);
  ctx.fillRect(mx - toothW / 2, my - bh / 2 - 1, toothW, 3);
  ctx.fillRect(mx + bw / 2 - toothW, my - bh / 2 - 1, toothW, 3);

  // Crisp dark label backdrop below the city emblem
  ctx.font = opts.isOwn ? 'bold 11.5px system-ui, sans-serif' : 'bold 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const titleText = opts.subBadge ? `${opts.label} (${opts.subBadge})` : opts.label;
  const textW = ctx.measureText(titleText).width;
  const boxX = mx - textW / 2 - 5;
  const boxY = my + r + 4;
  ctx.fillStyle = 'rgba(5, 16, 20, 0.88)';
  ctx.fillRect(boxX, boxY, textW + 10, 16);
  ctx.strokeStyle = opts.isOwn ? 'rgba(250, 204, 21, 0.65)' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX, boxY, textW + 10, 16);

  ctx.fillStyle = opts.destroyed ? '#94a3b8' : opts.isOwn ? '#fef08a' : '#f8fafc';
  ctx.fillText(titleText, mx, boxY + 11.5);
  ctx.restore();
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  open,
  onClose,
  playerX,
  playerZ,
  playerYawDeg,
  visionMeters,
  factions,
  entities,
  homeSettlementId = 'player',
  roomSettlements = [],
  localPlayerId = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Cached biome base (without inland mini-lakes)
    ctx.drawImage(getBiomeBaseCanvas(), 0, 0);

    // 2. Subtle compass grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const p = (MAP_RES / 6) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, MAP_RES);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(MAP_RES, p);
      ctx.stroke();
    }

    // 3. Minimal biome labels (keep clear of city spots)
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    const biomeTags: { x: number; z: number; text: string }[] = [
      { x: -120, z: 0, text: 'ОКЕАН' },
      { x: 108, z: -160, text: 'ЛЕС' },
      { x: 146, z: 146, text: 'ГОРЫ' },
    ];
    for (const lb of biomeTags) {
      const p = worldToMap(lb.x, lb.z);
      ctx.fillText(lb.text, p.mx, p.my);
    }

    // 4. Player eye-vision circle (subtle)
    const playerP = worldToMap(playerX, playerZ);
    const visionPx = (visionMeters / WORLD_SPAN) * MAP_RES;
    ctx.beginPath();
    ctx.arc(playerP.mx, playerP.my, visionPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.setLineDash([]);

    // 5. Cities / Settlements — unmistakable fortified markers
    const claimedByMap = new Map<PlayableSettlementId, MqttSettlementRecord>();
    for (const rec of roomSettlements) {
      if (rec.ownerId) claimedByMap.set(rec.id, rec);
    }

    // Local player's own home city
    const ownSettlement =
      PLAYABLE_SETTLEMENTS.find((s) => s.id === homeSettlementId) ?? PLAYABLE_SETTLEMENTS[0];
    const homeP = worldToMap(ownSettlement.posX, ownSettlement.posZ);
    drawCityMarker(ctx, homeP.mx, homeP.my, {
      fillColor: '#facc15',
      borderColor: '#ffffff',
      label: 'Ваш город',
      isOwn: true,
    });

    // If local player settled elsewhere in co-op, show 'player' bay if another human claimed it
    if (homeSettlementId !== 'player') {
      const baySettlement = PLAYABLE_SETTLEMENTS[0];
      const bayClaim = claimedByMap.get('player');
      if (bayClaim && bayClaim.ownerId && bayClaim.ownerId !== localPlayerId) {
        const bp = worldToMap(baySettlement.posX, baySettlement.posZ);
        drawCityMarker(ctx, bp.mx, bp.my, {
          fillColor: '#38bdf8',
          borderColor: '#e0f2fe',
          label: bayClaim.ownerName || baySettlement.name,
          subBadge: 'Игрок',
        });
      }
    }

    // Neighboring cities & tribes
    for (const f of factions) {
      if (f.id === (homeSettlementId as FactionId)) continue;
      const fp = worldToMap(f.posX, f.posZ);
      const claim = claimedByMap.get(f.id);
      if (claim && claim.ownerId && claim.ownerId !== localPlayerId) {
        drawCityMarker(ctx, fp.mx, fp.my, {
          fillColor: '#38bdf8',
          borderColor: '#e0f2fe',
          label: claim.ownerName || f.name,
          subBadge: 'Игрок',
        });
        continue;
      }

      const eraEntry = ERAS_CATALOG[f.eraIndex as EraIndex];
      const eraLabel = `Эп.${eraEntry?.index ?? f.eraIndex}`;
      const col =
        f.relation === 'destroyed'
          ? '#64748b'
          : f.relation === 'allied'
            ? '#22c55e'
            : f.relation === 'vassal'
              ? '#a855f7'
              : f.relation === 'hostile'
                ? '#ef4444'
                : f.primaryColor;
      drawCityMarker(ctx, fp.mx, fp.my, {
        fillColor: col,
        borderColor: f.relation === 'hostile' ? '#fecaca' : '#f8fafc',
        label: f.name,
        subBadge: f.relation === 'destroyed' ? 'Руины' : eraLabel,
        destroyed: f.relation === 'destroyed',
      });
    }

    // 6. Entities: ONLY bosses (short 1-word label), squad allies, and co-op teammates — NO regular wild mobs!
    for (const ent of entities) {
      if (ent.kind === 'enemy') continue;

      const ep = worldToMap(ent.x, ent.z);
      if (ent.kind === 'boss') {
        const shortName = getShortBossLabel(ent.label);
        const bossCol = ent.defeated ? '#64748b' : ent.isAquatic ? '#06b6d4' : '#ef4444';

        // Crisp boss diamond icon
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ep.mx, ep.my - 8);
        ctx.lineTo(ep.mx + 8, ep.my);
        ctx.lineTo(ep.mx, ep.my + 8);
        ctx.lineTo(ep.mx - 8, ep.my);
        ctx.closePath();
        ctx.fillStyle = bossCol;
        ctx.fill();
        ctx.strokeStyle = ent.defeated ? '#cbd5e1' : '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Short 1-word boss tag (no full titles, no relic drop subtitle)
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const tag = ent.defeated ? `${shortName} ✓` : shortName;
        const tw = ctx.measureText(tag).width;
        ctx.fillStyle = 'rgba(7, 17, 22, 0.84)';
        ctx.fillRect(ep.mx - tw / 2 - 4, ep.my - 23, tw + 8, 13);
        ctx.fillStyle = ent.defeated ? '#94a3b8' : ent.isAquatic ? '#a5f3fc' : '#fecaca';
        ctx.fillText(tag, ep.mx, ep.my - 13);
        ctx.restore();
      } else if (ent.kind === 'coop_player') {
        ctx.beginPath();
        ctx.arc(ep.mx, ep.my, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(ent.label, ep.mx, ep.my - 9);
      } else if (ent.kind === 'event') {
        ctx.save();
        // Outer luminous halo so active World Events jump out on the map
        ctx.beginPath();
        ctx.arc(ep.mx, ep.my, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.fill();
        ctx.strokeStyle = ent.color || '#facc15';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Crisp 4-point star emblem
        ctx.beginPath();
        for (let si = 0; si < 8; si++) {
          const ang = (si * Math.PI) / 4 - Math.PI / 2;
          const rad = si % 2 === 0 ? 9 : 3.8;
          const sx = ep.mx + Math.cos(ang) * rad;
          const sy = ep.my + Math.sin(ang) * rad;
          if (si === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = ent.color || '#facc15';
        ctx.fill();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Concise event label pill above star
        ctx.font = 'bold 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const tag = `★ ${ent.label}`;
        const tw = ctx.measureText(tag).width;
        ctx.fillStyle = 'rgba(7, 17, 22, 0.9)';
        ctx.fillRect(ep.mx - tw / 2 - 5, ep.my - 25, tw + 10, 14);
        ctx.strokeStyle = ent.color || '#facc15';
        ctx.lineWidth = 1;
        ctx.strokeRect(ep.mx - tw / 2 - 5, ep.my - 25, tw + 10, 14);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(tag, ep.mx, ep.my - 14.5);
        ctx.restore();
      } else if (ent.kind === 'ally') {
        ctx.beginPath();
        ctx.arc(ep.mx, ep.my, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#4ade80';
        ctx.fill();
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 7. Player directional arrow
    const rad = (playerYawDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(playerP.mx, playerP.my);
    ctx.rotate(-rad);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }, [
    open,
    playerX,
    playerZ,
    playerYawDeg,
    visionMeters,
    factions,
    entities,
    homeSettlementId,
    roomSettlements,
    localPlayerId,
  ]);

  if (!open) return null;

  return (
    <div
      data-testid="world-map-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#041014]/82 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] rounded-2xl bg-[#0c2329] border border-teal-400/35 p-4 text-stone-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-bold leading-tight">Карта мира</h2>
          </div>
          <button
            type="button"
            data-testid="close-world-map-btn"
            onClick={onClose}
            className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-white/15 bg-[#092836]">
          <canvas
            ref={canvasRef}
            width={MAP_RES}
            height={MAP_RES}
            className="w-full h-auto block"
          />
          <div className="absolute top-2 left-2 rounded-md bg-[#041014]/85 px-2 py-0.5 text-[10px] font-bold text-stone-200 border border-white/10">
            С ↑
          </div>
        </div>

        {/* Clean concise legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" /> Вы
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-yellow-400 inline-block" /> Ваш город
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 border border-white/50 inline-block" /> Города
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-red-500 border border-yellow-200 inline-block" /> Боссы
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-amber-400 border border-yellow-100 inline-block" /> Событие
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Стая
            </span>
          </div>
          <span className="text-[10px] text-stone-400 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-amber-300" /> M / Esc
          </span>
        </div>
      </div>
    </div>
  );
};
