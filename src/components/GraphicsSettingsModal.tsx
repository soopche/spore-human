import React from 'react';
import { Cpu, Monitor, Sliders, Sparkles, X } from 'lucide-react';
import {
  DrawDistanceTier,
  EffectsDetail,
  FpsCapOption,
  GRAPHICS_PRESETS,
  GraphicsSettings,
  ShadowQuality,
  applyGraphicsPreset,
  detectMatchingPreset,
  writeGraphicsSettings,
} from '../core/graphicsSettings';

interface GraphicsSettingsModalProps {
  open: boolean;
  settings: GraphicsSettings;
  onChange: (next: GraphicsSettings) => void;
  onClose: () => void;
}

const DRAW_OPTIONS: { id: DrawDistanceTier; label: string }[] = [
  { id: 'near', label: 'Близко' },
  { id: 'medium', label: 'Средне' },
  { id: 'far', label: 'Далеко' },
  { id: 'ultra', label: 'Макс' },
];

const SHADOW_OPTIONS: { id: ShadowQuality; label: string }[] = [
  { id: 'off', label: 'Выкл' },
  { id: 'low', label: 'Низк.' },
  { id: 'medium', label: 'Средн.' },
  { id: 'high', label: 'Выс.' },
];

const EFFECTS_OPTIONS: { id: EffectsDetail; label: string }[] = [
  { id: 'minimal', label: 'Мин.' },
  { id: 'low', label: 'Низк.' },
  { id: 'medium', label: 'Средн.' },
  { id: 'high', label: 'Выс.' },
];

const FPS_OPTIONS: { id: FpsCapOption; label: string }[] = [
  { id: 30, label: '30 FPS' },
  { id: 45, label: '45 FPS' },
  { id: 60, label: '60 FPS' },
  { id: 0, label: 'Макс' },
];

export const GraphicsSettingsModal: React.FC<GraphicsSettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const commit = (partial: Partial<Omit<GraphicsSettings, 'preset'>>) => {
    const core: Omit<GraphicsSettings, 'preset'> = {
      resolutionScale: partial.resolutionScale ?? settings.resolutionScale,
      drawDistance: partial.drawDistance ?? settings.drawDistance,
      shadows: partial.shadows ?? settings.shadows,
      simplifiedAnimations: partial.simplifiedAnimations ?? settings.simplifiedAnimations,
      effectsDetail: partial.effectsDetail ?? settings.effectsDetail,
      showFoliageDecor: partial.showFoliageDecor ?? settings.showFoliageDecor,
      animateTreeGrowth: partial.animateTreeGrowth ?? settings.animateTreeGrowth,
      fpsCap: partial.fpsCap ?? settings.fpsCap,
    };
    const next = writeGraphicsSettings({
      preset: detectMatchingPreset(core),
      ...core,
    });
    onChange(next);
  };

  const handlePreset = (presetId: 'potato' | 'low' | 'medium' | 'high') => {
    const next = writeGraphicsSettings(applyGraphicsPreset(presetId));
    onChange(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="graphics-modal-title"
      data-testid="graphics-settings-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0d252b] border border-teal-400/35 p-4 sm:p-5 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2
              id="graphics-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-amber-50 flex items-center gap-2"
            >
              <Monitor className="w-5 h-5 text-teal-300" />
              Настройки графики и FPS
            </h2>
            <p className="text-xs text-stone-300 mt-0.5">
              Применяются сразу без перезапуска. Для планшетов и слабых ноутбуков в кооперативе выберите «Минимум» или «Низкая».
            </p>
          </div>
          <button
            type="button"
            data-testid="graphics-close-btn"
            aria-label="Закрыть настройки графики"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Presets */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-teal-200 mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Готовые профили качества
            </span>
            {settings.preset === 'custom' && (
              <span className="text-[10px] font-bold text-amber-300">Свой профиль</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['potato', 'low', 'medium', 'high'] as const).map((id) => {
              const info = GRAPHICS_PRESETS[id];
              const active = settings.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`graphics-preset-${id}`}
                  onClick={() => handlePreset(id)}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    active
                      ? 'bg-teal-500/25 border-amber-400 text-white shadow-md'
                      : 'bg-white/5 border-white/10 hover:bg-white/10 text-stone-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{info.label}</span>
                    {active && <span className="text-[10px] font-bold text-amber-300">Активно</span>}
                  </div>
                  <p className="text-[10px] text-stone-300/90 mt-1 leading-snug">{info.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine controls */}
        <div className="space-y-3 rounded-xl bg-[#081a1f]/90 border border-white/10 p-3">
          <div className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-teal-300" />
            Тонкая настройка
          </div>

          {/* Resolution Scale */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label htmlFor="gfx-res-scale" className="text-stone-200 font-medium">
                Масштаб разрешения (главное для планшетов)
              </label>
              <span className="font-mono-num text-amber-300 font-bold">
                {Math.round(settings.resolutionScale * 100)}%
              </span>
            </div>
            <input
              id="gfx-res-scale"
              data-testid="graphics-resolution-slider"
              type="range"
              min={0.6}
              max={2.0}
              step={0.05}
              value={settings.resolutionScale}
              onChange={(e) => commit({ resolutionScale: parseFloat(e.target.value) })}
              className="evo-slider w-full"
            />
            <div className="flex justify-between text-[9.5px] text-stone-400 mt-0.5">
              <span>60% (быстрее всего)</span>
              <span>100%</span>
              <span>200% (чётко)</span>
            </div>
          </div>

          {/* Draw Distance */}
          <div>
            <div className="text-xs text-stone-200 font-medium mb-1">Дальность прорисовки мира</div>
            <div className="grid grid-cols-4 gap-1.5">
              {DRAW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`graphics-draw-${opt.id}`}
                  onClick={() => commit({ drawDistance: opt.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    settings.drawDistance === opt.id
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shadows */}
          <div>
            <div className="text-xs text-stone-200 font-medium mb-1">Тени от солнца</div>
            <div className="grid grid-cols-4 gap-1.5">
              {SHADOW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`graphics-shadows-${opt.id}`}
                  onClick={() => commit({ shadows: opt.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    settings.shadows === opt.id
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Effects Detail */}
          <div>
            <div className="text-xs text-stone-200 font-medium mb-1">Частицы и эффекты (удары, вода)</div>
            <div className="grid grid-cols-4 gap-1.5">
              {EFFECTS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`graphics-effects-${opt.id}`}
                  onClick={() => commit({ effectsDetail: opt.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    settings.effectsDetail === opt.id
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* FPS Cap */}
          <div>
            <div className="text-xs text-stone-200 font-medium mb-1">Ограничение FPS (экономия батареи и нагрева)</div>
            <div className="grid grid-cols-4 gap-1.5">
              {FPS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`graphics-fps-${opt.id}`}
                  onClick={() => commit({ fpsCap: opt.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    settings.fpsCap === opt.id
                      ? 'bg-teal-400 text-slate-950 font-bold'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              data-testid="graphics-toggle-simple-anim"
              onClick={() => commit({ simplifiedAnimations: !settings.simplifiedAnimations })}
              className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                settings.simplifiedAnimations
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>Упрощённые анимации</span>
                <span>{settings.simplifiedAnimations ? 'ВКЛ' : 'ВЫКЛ'}</span>
              </div>
              <p className="text-[10px] opacity-80 mt-0.5 leading-snug">
                Реже анимирует дальних существ и воду — сильно ускоряет кооператив.
              </p>
            </button>

            <button
              type="button"
              data-testid="graphics-toggle-foliage"
              onClick={() => commit({ showFoliageDecor: !settings.showFoliageDecor })}
              className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                !settings.showFoliageDecor
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>Декор берега и камни</span>
                <span>{settings.showFoliageDecor ? 'ВКЛ' : 'ВЫКЛ'}</span>
              </div>
              <p className="text-[10px] opacity-80 mt-0.5 leading-snug">
                Убирает лишние декоративные валуны и камыши, оставляя все ресурсы.
              </p>
            </button>

            <button
              type="button"
              data-testid="graphics-toggle-tree-growth"
              onClick={() => commit({ animateTreeGrowth: !settings.animateTreeGrowth })}
              className={`sm:col-span-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                settings.animateTreeGrowth
                  ? 'bg-teal-500/20 border-teal-400/50 text-teal-100'
                  : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>Плавный рост деревьев</span>
                <span>{settings.animateTreeGrowth ? 'ВКЛ' : 'ВЫКЛ'}</span>
              </div>
              <p className="text-[10px] opacity-80 mt-0.5 leading-snug">
                Саженцы плавно растут 3 мин (выкл = быстрее FPS)
              </p>
            </button>
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-3">
          <span className="text-[10.5px] text-teal-200/85 inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 shrink-0 text-teal-300" />
            Настройки сохраняются автоматически
          </span>
          <button
            type="button"
            data-testid="graphics-done-btn"
            onClick={onClose}
            className="rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
