import React, { useRef, useState } from 'react';
import { Crosshair, Hand, Shield, Sword, ArrowUp, Eye } from 'lucide-react';

export interface TouchControlsOverlayProps {
  isAiming: boolean;
  isGuarding: boolean;
  reconCamActive: boolean;
  hasContextHint: boolean;
  onJoystick: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onAttack: () => void;
  onToggleAim: () => void;
  onJump: () => void;
  onRiseHold: (held: boolean) => void;
  onGuardHold: (held: boolean) => void;
  onInteract: () => void;
  onToggleReconCam: () => void;
}

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  isAiming,
  isGuarding,
  reconCamActive,
  hasContextHint,
  onJoystick,
  onLook,
  onAttack,
  onToggleAim,
  onJump,
  onRiseHold,
  onGuardHold,
  onInteract,
  onToggleReconCam,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lookPrev = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0.001) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    // Screen Y down is backward (-moveF), Screen Y up is forward (+moveF)
    const normX = Math.max(-1, Math.min(1, dx / maxR));
    const normY = Math.max(-1, Math.min(1, -dy / maxR));
    onJoystick(Math.abs(normX) < 0.08 ? 0 : normX, Math.abs(normY) < 0.08 ? 0 : normY);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  return (
    <div data-testid="touch-controls" className="fixed inset-0 pointer-events-none z-20 select-none">
      {/* Right-half touch camera look surface (behind action buttons) */}
      <div
        aria-label="Поворот камеры касанием"
        className="pointer-events-auto fixed top-16 bottom-28 right-0 w-[48vw] touch-none"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lookPrev.current = { x: e.clientX, y: e.clientY };
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lookPrev.current.x;
          const dy = e.clientY - lookPrev.current.y;
          lookPrev.current = { x: e.clientX, y: e.clientY };
          onLook(dx, dy);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
      />

      {/* Left Virtual Movement Thumbstick */}
      <div
        ref={joyBaseRef}
        data-testid="touch-joystick"
        aria-label="Джойстик движения"
        className="pointer-events-auto fixed bottom-[84px] left-3 sm:bottom-[92px] sm:left-5 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#091c22]/55 border-2 border-white/25 backdrop-blur-xs flex items-center justify-center touch-none shadow-xl"
        onPointerDown={(e) => {
          if (joyPointerId.current !== null) return;
          joyPointerId.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyPointerId.current !== e.pointerId) return;
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
        onPointerCancel={(e) => {
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
      >
        <div
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-400/85 border-2 border-white/80 shadow-md pointer-events-none"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Buttons Cluster */}
      <div className="pointer-events-auto fixed bottom-[82px] right-3 sm:bottom-[90px] sm:right-5 flex flex-col items-end gap-2 touch-none">
        {/* Compact utility row: Guard (hold) + Top-Down camera */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="touch-guard-btn"
            aria-label="Защита (удерживать)"
            onPointerDown={(e) => {
              e.stopPropagation();
              onGuardHold(true);
            }}
            onPointerUp={() => onGuardHold(false)}
            onPointerLeave={() => onGuardHold(false)}
            onPointerCancel={() => onGuardHold(false)}
            className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-lg active:scale-95 transition ${
              isGuarding
                ? 'bg-sky-400 text-slate-950 border-white'
                : 'bg-[#091c22]/80 text-sky-200 border-white/25'
            }`}
          >
            <Shield className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="touch-topdown-btn"
            aria-label="Вид сверху"
            onClick={(e) => {
              e.stopPropagation();
              onToggleReconCam();
            }}
            className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-lg active:scale-95 transition ${
              reconCamActive
                ? 'bg-sky-400 text-slate-950 border-white'
                : 'bg-[#091c22]/80 text-stone-200 border-white/25'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="touch-interact-btn"
            aria-label="Взаимодействие (E)"
            onClick={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className={`w-11 h-11 rounded-full border flex items-center justify-center shadow-lg active:scale-95 transition ${
              hasContextHint
                ? 'bg-emerald-400 text-slate-950 border-white animate-pulse'
                : 'bg-[#091c22]/80 text-emerald-200 border-white/25'
            }`}
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>

        {/* Primary combat row: Aim Toggle + Jump/Fly + Big Attack/Fire */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="touch-aim-btn"
            aria-label={isAiming ? 'Выключить прицел' : 'Включить прицел'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleAim();
            }}
            className={`w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-lg active:scale-95 transition ${
              isAiming
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-[#091c22]/82 text-amber-200 border-amber-400/45'
            }`}
          >
            <Crosshair className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-testid="touch-jump-btn"
            aria-label="Прыжок и полёт"
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
              onRiseHold(true);
            }}
            onPointerUp={() => onRiseHold(false)}
            onPointerLeave={() => onRiseHold(false)}
            onPointerCancel={() => onRiseHold(false)}
            className="w-12 h-12 rounded-full bg-[#091c22]/82 text-teal-200 border-2 border-teal-400/45 flex items-center justify-center shadow-lg active:scale-95 transition"
          >
            <ArrowUp className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-testid="touch-attack-btn"
            aria-label={isAiming ? 'Выстрел' : 'Атака'}
            onClick={(e) => {
              e.stopPropagation();
              onAttack();
            }}
            className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center shadow-xl active:scale-95 transition font-bold text-[10px] ${
              isAiming
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-rose-500/90 text-white border-rose-200'
            }`}
          >
            {isAiming ? <Crosshair className="w-6 h-6" /> : <Sword className="w-6 h-6" />}
            <span>{isAiming ? 'Огонь' : 'Удар'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
