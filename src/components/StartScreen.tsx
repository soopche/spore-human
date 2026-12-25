import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Copy,
  Upload,
  Dna,
  Sparkles,
  Plus,
  Play,
  RotateCcw,
  X,
  Check,
  Users,
  Maximize2,
  Minimize2,
  Sliders,
} from 'lucide-react';
import {
  CreatureSaveData,
  Stage1TransferSummary,
  createPresetSave,
  parseSporeAnalogDna,
} from '../core/dnaContract';
import {
  GraphicsSettings,
  computeShadowMapSize,
  readGraphicsSettings,
} from '../core/graphicsSettings';
import { PLAYABLE_SETTLEMENTS } from '../core/factionsSystem';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import {
  CoopReconnectCheckpoint,
  MqttCoopSessionConfig,
  formatCountdownMmSs,
  generateMqttRoomCode,
  getRemainingReconnectMs,
  isValidMqttRoomCode,
  normalizeMqttRoomCode,
} from '../net/mqttRoom';
import { buildCreatureRig } from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  startPacedLoop,
} from '../three/glUtils';
import { buildTerrainMesh, buildWaterMesh, groundHeightAt } from '../three/terrain';
import { buildWorldProps } from '../three/worldProps';

interface StartScreenProps {
  urlDnaRaw: string | null;
  stage1Url?: string | null;
  existingSave: CreatureSaveData | null;
  defaultPlayerName?: string;
  reconnectCheckpoint?: CoopReconnectCheckpoint | null;
  onRejoinCoopCheckpoint?: (cp: CoopReconnectCheckpoint) => void;
  onDismissCoopCheckpoint?: () => void;
  onImportDna: (save: CreatureSaveData, summary?: Stage1TransferSummary) => void;
  onStartAmphibian: () => void;
  onStartScratch: () => void;
  onResumeSaved: () => void;
  onJoinMqttCoop: (config: MqttCoopSessionConfig) => void;
  onOpenCoopModal: () => void;
}

const SAMPLE_SPORE_ANALOG_JSON = JSON.stringify(
  {
    speciesName: 'Аква-Искатель',
    dietType: 'omnivore',
    primaryColor: '#ef6b3b',
    spotsColor: '#2bb7b0',
    dna: 65,
    segments: 3,
    parts: [{ type: 'flagella' }, { type: 'jaw' }],
  },
  null,
  2
);

export const StartScreen: React.FC<StartScreenProps> = ({
  urlDnaRaw,
  stage1Url,
  existingSave,
  defaultPlayerName,
  reconnectCheckpoint,
  onRejoinCoopCheckpoint,
  onDismissCoopCheckpoint,
  onImportDna,
  onStartAmphibian,
  onStartScratch,
  onResumeSaved,
  onJoinMqttCoop,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [menuMode, setMenuMode] = useState<'solo' | 'coop'>('solo');
  const [mqttName, setMqttName] = useState(defaultPlayerName || existingSave?.species || 'Вожак');
  const [mqttJoinCode, setMqttJoinCode] = useState('');
  const [createdMqttRoom, setCreatedMqttRoom] = useState<string | null>(null);
  const [copiedMqttLink, setCopiedMqttLink] = useState(false);
  const [mqttError, setMqttError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(document.fullscreenElement));
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() => readGraphicsSettings());
  const graphicsSettingsRef = useRef<GraphicsSettings>(graphicsSettings);
  graphicsSettingsRef.current = graphicsSettings;
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const startRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const startSunRef = useRef<THREE.DirectionalLight | null>(null);
  const startPropsRef = useRef<{ setDecorVisible: (visible: boolean) => void } | null>(null);
  const startSoftGlRef = useRef<boolean>(false);
  const [reconnectRemainingMs, setReconnectRemainingMs] = useState<number>(() =>
    getRemainingReconnectMs(reconnectCheckpoint ?? null)
  );

  useEffect(() => {
    setReconnectRemainingMs(getRemainingReconnectMs(reconnectCheckpoint ?? null));
    if (!reconnectCheckpoint) return;
    const timer = window.setInterval(() => {
      const rem = getRemainingReconnectMs(reconnectCheckpoint);
      setReconnectRemainingMs(rem);
      if (rem <= 0) {
        onDismissCoopCheckpoint?.();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [reconnectCheckpoint, onDismissCoopCheckpoint]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };
  const [importOpen, setImportOpen] = useState(Boolean(urlDnaRaw));
  const [rawText, setRawText] = useState(urlDnaRaw ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [urlDetectedMsg, setUrlDetectedMsg] = useState<string | null>(
    urlDnaRaw ? 'Обнаружен код ДНК в адресной строке — можно сразу импортировать.' : null
  );

  // Enter / Space shortcut to start primary path when modal is closed and in Solo mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (importOpen || graphicsOpen || menuMode === 'coop') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartAmphibian();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [importOpen, graphicsOpen, menuMode, onStartAmphibian]);

  // Apply live graphics changes to StartScreen showcase renderer
  useEffect(() => {
    const renderer = startRendererRef.current;
    const container = mountRef.current;
    if (!renderer || !container) return;
    const isSoft = startSoftGlRef.current;
    const dpr = isSoft ? 1 : Math.min(window.devicePixelRatio || 1, graphicsSettings.resolutionScale);
    renderer.setPixelRatio(Math.max(0.55, dpr));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    const shadowSize = isSoft ? 0 : computeShadowMapSize(graphicsSettings.shadows);
    renderer.shadowMap.enabled = shadowSize > 0;
    if (startSunRef.current) {
      startSunRef.current.castShadow = shadowSize > 0;
      if (shadowSize > 0 && startSunRef.current.shadow.mapSize.x !== shadowSize) {
        startSunRef.current.shadow.mapSize.set(shadowSize, shadowSize);
        startSunRef.current.shadow.map?.dispose();
        startSunRef.current.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
    startPropsRef.current?.setDecorVisible(graphicsSettings.showFoliageDecor);
  }, [graphicsSettings]);

  // Live 3D Coastal Showcase matching the reference artwork
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    startSoftGlRef.current = isSoftwareGl;
    const initGfx = graphicsSettingsRef.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createStandardRenderer(container, isSoftwareGl);
      if (!isSoftwareGl) {
        renderer.setPixelRatio(Math.max(0.55, Math.min(window.devicePixelRatio || 1, initGfx.resolutionScale)));
      }
      startRendererRef.current = renderer;
    } catch (err) {
      console.warn('[StartScreen] WebGL unavailable, using static backdrop:', err);
      return;
    }

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#8ed1f5');
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2('#9ad5f2', 0.011);

    let envTex: THREE.Texture | null = null;
    try {
      envTex = applyStudioEnvironment(renderer, scene);
    } catch {
      envTex = null;
    }

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      260
    );

    // Warm golden sunlight + cool sky/ground fill
    const hemi = new THREE.HemisphereLight('#a8e0ff', '#5b7d38', 0.68);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffefd0', 1.65);
    sun.position.set(24, 34, 18);
    const initShadowSize = isSoftwareGl ? 0 : computeShadowMapSize(initGfx.shadows);
    renderer.shadowMap.enabled = initShadowSize > 0;
    if (initShadowSize > 0) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(initShadowSize, initShadowSize);
      sun.shadow.camera.left = -26;
      sun.shadow.camera.right = 26;
      sun.shadow.camera.top = 26;
      sun.shadow.camera.bottom = -26;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    startSunRef.current = sun;
    scene.add(sun);

    const terrain = buildTerrainMesh();
    scene.add(terrain);

    const water = buildWaterMesh(isSoftwareGl);
    scene.add(water.mesh);

    const props = buildWorldProps({ compact: true });
    props.setDecorVisible(initGfx.showFoliageDecor);
    startPropsRef.current = props;
    scene.add(props.group);

    // Hero amphibian standing right at the shoreline, emerging from turquoise water!
    const preset = createPresetSave('amphibian');
    const heroRig = buildCreatureRig(preset.palette, preset.parts, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
    });
    const hx = 2.8;
    const hz = 1.8;
    heroRig.root.position.set(hx, groundHeightAt(hx, hz), hz);
    heroRig.root.rotation.y = -0.65;
    heroRig.root.scale.setScalar(1.22);
    scene.add(heroRig.root);

    // 2 allied creatures of the same species on the grassy hill behind hero (just like reference)
    const ally1 = buildCreatureRig(preset.palette, preset.parts, { maxAnisotropy: 2 });
    ally1.root.position.set(12.2, groundHeightAt(12.2, -5.2), -5.2);
    ally1.root.rotation.y = -1.1;
    ally1.root.scale.setScalar(0.95);
    scene.add(ally1.root);

    const ally2 = buildCreatureRig(preset.palette, preset.parts, { maxAnisotropy: 2 });
    ally2.root.position.set(15.2, groundHeightAt(15.2, -2.5), -2.5);
    ally2.root.rotation.y = -1.7;
    ally2.root.scale.setScalar(0.92);
    scene.add(ally2.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const loop = startPacedLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      water.update(elapsed, 1.0);
      props.updateFish(dt, elapsed);

      // Gentle breathing & shoreline idle motion
      heroRig.update({
        moveSpeed: 0.25,
        walkPhase: elapsed * 1.4,
        isSwimming: false,
        isGrounded: true,
        isGliding: false,
        attackProgress: 0,
        hitFlash: 0,
        squashY: 1 + Math.sin(elapsed * 2.2) * 0.015,
        time: elapsed,
      });

      ally1.update({
        moveSpeed: 0.15,
        walkPhase: elapsed * 1.1 + 1.2,
        isSwimming: false,
        isGrounded: true,
        isGliding: false,
        attackProgress: 0,
        hitFlash: 0,
        squashY: 1,
        time: elapsed + 1.5,
      });
      ally2.update({
        moveSpeed: 0.15,
        walkPhase: elapsed * 1.1 + 2.6,
        isSwimming: false,
        isGrounded: true,
        isGliding: false,
        attackProgress: 0,
        hitFlash: 0,
        squashY: 1,
        time: elapsed + 3.1,
      });

      // Smooth panoramic coastal framing with hero in right-center, calm negative space on left for title/buttons
      const pan = Math.sin(elapsed * 0.22) * 0.65;
      camera.position.set(-4.6 + pan * 0.4, 2.75 + Math.sin(elapsed * 0.35) * 0.14, 7.6 + pan * 0.5);
      camera.lookAt(1.3, 1.45, 0.2);

      renderer.render(scene, camera);
    }, { getFpsCap: () => graphicsSettingsRef.current.fpsCap });

    return () => {
      startRendererRef.current = null;
      startSunRef.current = null;
      startPropsRef.current = null;
      loop.stop();
      window.removeEventListener('resize', onResize);
      heroRig.dispose();
      ally1.dispose();
      ally2.dispose();
      props.dispose();
      terrain.geometry.dispose();
      (terrain.material as THREE.Material).dispose();
      water.mesh.geometry.dispose();
      water.material.dispose();
      water.rippleTex.dispose();
      envTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleConfirmImport = () => {
    const res = parseSporeAnalogDna(rawText);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setErrorMsg(null);
    onImportDna(res.data, res.transferSummary);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setRawText(content);
      setErrorMsg(null);
      setUrlDetectedMsg(`Загружен файл: ${file.name}`);
    };
    reader.readAsText(file);
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} data-testid="title-canvas" className="absolute inset-0 z-0" />

      {/* Measured left-side contrast scrim for typography legibility over sunny sky */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'linear-gradient(105deg, rgba(10, 30, 36, 0.84) 0%, rgba(10, 30, 36, 0.58) 38%, rgba(10, 30, 36, 0.08) 72%, rgba(10, 30, 36, 0.0) 100%)',
        }}
      />

      {/* Top-right Graphics Settings & Fullscreen toggles */}
      <div className="pointer-events-auto fixed top-3 right-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          data-testid="start-graphics-btn"
          onClick={() => setGraphicsOpen(true)}
          title="Настройки графики (для слабых ноутбуков и планшетов)"
          aria-label="Настройки графики"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0d272c]/88 border border-teal-400/35 hover:border-amber-300/60 px-2.5 py-1.5 text-[11px] font-semibold text-teal-100 shadow-lg cursor-pointer transition"
        >
          <Sliders className="w-3.5 h-3.5 text-amber-300" />
          <span>Графика</span>
        </button>
        <button
          type="button"
          data-testid="start-fullscreen-btn"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Выйти из полноэкранного режима (Esc)' : 'Развернуть на весь экран (F11)'}
          aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'Развернуть на весь экран'}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0d272c]/85 border border-white/15 hover:border-amber-300/50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-100 shadow-lg cursor-pointer transition"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-300" /> : <Maximize2 className="w-3.5 h-3.5 text-teal-300" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Окно' : 'Весь экран'}</span>
        </button>
      </div>

      {/* Title & Entry Actions anchored in calm left third — sized to fit even compact 600px browser viewports cleanly */}
      <main className="relative z-20 flex h-full w-full flex-col justify-between gap-2 px-5 py-3 sm:px-8 sm:py-4 lg:px-11 lg:py-5 pointer-events-none">
        <div className="max-w-md w-full min-h-0 flex-1 flex flex-col overflow-y-auto pr-1 pointer-events-auto">
          <div className="my-auto py-1">
          {stage1Url && (
            <div className="mb-2">
              <a
                href={stage1Url}
                data-testid="back-to-stage1-link"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d272c]/90 border border-teal-400/35 px-2.5 py-1 text-[11px] font-semibold text-teal-100 hover:bg-[#143a42] hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3 h-3 text-teal-300" />
                <span>Этап Клетки / Рыбы</span>
              </a>
            </div>
          )}

          {/* Custom inline SVG biological evolution emblem + Title lockup */}
          <div className="flex items-center gap-3 mb-2.5">
            <svg
              viewBox="0 0 64 64"
              className="w-11 h-11 sm:w-12 sm:h-12 shrink-0"
              aria-hidden="true"
            >
              <circle cx="32" cy="32" r="30" fill="#11363c" stroke="#f59e0b" strokeWidth="2.5" />
              <path
                d="M19 44 C22 28, 30 22, 45 20 C42 36, 34 42, 19 44 Z"
                fill="#ef6b3b"
                stroke="#fff7ed"
                strokeWidth="2"
              />
              <circle cx="35" cy="28" r="5" fill="#2bb7b0" />
              <circle cx="27" cy="36" r="3" fill="#2bb7b0" />
              <circle cx="43" cy="21" r="4.5" fill="#fdfaf5" stroke="#11363c" strokeWidth="1.5" />
              <circle cx="44" cy="21" r="2" fill="#1e1b18" />
            </svg>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-teal-200/90">
                Этап II · Выход на сушу и стая
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-amber-50 leading-[1.06] [text-wrap:balance]">
                Эволюция: Берег и Стая
              </h1>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-stone-200/95 leading-snug mb-3.5 max-w-md">
            Продолжите вид из «spore-аналог» или соберите амфибию в 3D-редакторе. Плавайте в
            бирюзовой бухте, собирайте плоды и камни, ведите отряд и открывайте новые гены.
          </p>

          {urlDetectedMsg && !importOpen && (
            <div className="mb-2.5 rounded-xl bg-teal-900/90 border border-teal-400/40 px-3 py-2 text-xs text-teal-100 flex items-center justify-between gap-2.5">
              <span>{urlDetectedMsg}</span>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="shrink-0 rounded-lg bg-teal-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-teal-400 cursor-pointer"
              >
                Открыть
              </button>
            </div>
          )}

          {/* 10-minute Co-op Reconnect Grace Card */}
          {reconnectCheckpoint && reconnectRemainingMs > 0 && onRejoinCoopCheckpoint && (() => {
            const settlementMeta = PLAYABLE_SETTLEMENTS.find((s) => s.id === reconnectCheckpoint.settlementId);
            const settlementName = settlementMeta?.name ?? reconnectCheckpoint.settlementId;
            return (
              <div
                data-testid="coop-reconnect-banner"
                className="mb-2.5 max-w-md rounded-xl bg-emerald-950/92 border border-emerald-400/55 px-3 py-2.5 shadow-xl"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 flex-wrap">
                      <span>Бронь города в кооперативе #{reconnectCheckpoint.roomCode}</span>
                      <span
                        data-testid="coop-reconnect-countdown"
                        className="rounded bg-emerald-500/25 border border-emerald-300/40 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-200"
                      >
                        {formatCountdownMmSs(reconnectRemainingMs)}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-200 truncate mt-0.5">
                      «{settlementName}» · Эп.{reconnectCheckpoint.save.eraIndex}
                      {reconnectCheckpoint.save.eraSubStage === 1 ? '★' : ''} · {reconnectCheckpoint.save.dnaPoints} ДНК · прогресс сохранён
                    </div>
                  </div>
                  {onDismissCoopCheckpoint && (
                    <button
                      type="button"
                      aria-label="Сбросить возврат в комнату"
                      onClick={onDismissCoopCheckpoint}
                      className="rounded-md p-1 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="rejoin-coop-checkpoint-btn"
                  onClick={() => onRejoinCoopCheckpoint(reconnectCheckpoint)}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-2 text-xs font-extrabold text-slate-950 shadow cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Вернуться в комнату #{reconnectCheckpoint.roomCode} прямо в свой город</span>
                </button>
              </div>
            );
          })()}

          {/* Solo | Co-op (MQTT) Mode Switch */}
          <div
            role="tablist"
            aria-label="Режим игры"
            className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0c2126]/90 border border-white/15 p-1 max-w-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={menuMode === 'solo'}
              data-testid="mode-solo-btn"
              onClick={() => {
                setMenuMode('solo');
                setMqttError(null);
              }}
              className={`rounded-lg py-1.5 px-3 text-xs font-bold transition cursor-pointer ${
                menuMode === 'solo'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-stone-200 hover:bg-white/10'
              }`}
            >
              Одиночная
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={menuMode === 'coop'}
              data-testid="mode-coop-mqtt-btn"
              onClick={() => {
                setMenuMode('coop');
                setMqttError(null);
              }}
              className={`rounded-lg py-1.5 px-3 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                menuMode === 'coop'
                  ? 'bg-sky-400 text-slate-950 shadow'
                  : 'text-sky-100 hover:bg-white/10'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Кооператив (MQTT)</span>
            </button>
          </div>

          {menuMode === 'solo' ? (
            <div className="flex flex-col gap-2 max-w-md">
              <button
                type="button"
                data-start="true"
                onClick={onStartAmphibian}
                className="group flex items-center justify-between gap-3 rounded-xl bg-amber-500 px-4 py-2.5 text-left text-sm sm:text-base font-bold text-slate-950 shadow-lg hover:bg-amber-400 active:scale-[0.99] transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-200"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Слегка доработать заготовку (амфибия)</span>
                </span>
                <span className="text-[11px] font-mono-num opacity-75 whitespace-nowrap">Enter</span>
              </button>

              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#102e34]/95 border border-teal-300/35 px-4 py-2.5 text-left text-sm font-semibold text-teal-50 hover:bg-[#173f47] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-300"
              >
                <span className="flex items-center gap-2.5">
                  <Dna className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>Продолжить из spore-аналог</span>
                </span>
                <span className="text-[11px] text-teal-200/80 whitespace-nowrap">JSON / URL</span>
              </button>

              <button
                type="button"
                onClick={onStartScratch}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#142529]/90 border border-stone-400/25 px-4 py-2.5 text-left text-sm font-semibold text-stone-100 hover:bg-[#1d343a] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-200"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Создать существо с нуля</span>
                </span>
              </button>

              {existingSave && (
                <button
                  type="button"
                  onClick={onResumeSaved}
                  className="flex items-center justify-between gap-3 rounded-xl bg-emerald-800/90 border border-emerald-400/40 px-4 py-2.5 text-left text-sm font-semibold text-emerald-50 hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Play className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      Продолжить сохранение: {existingSave.species}
                    </span>
                  </span>
                  <span className="font-mono-num text-xs text-emerald-200 whitespace-nowrap">
                    {existingSave.dnaPoints} ДНК
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div
              data-testid="mqtt-coop-panel"
              className="max-w-md rounded-2xl bg-[#0c2329]/95 border border-sky-400/35 p-3 text-stone-100 shadow-2xl space-y-2.5"
            >
              <div>
                <label htmlFor="mqtt-player-name" className="block text-[11px] font-semibold text-sky-200 mb-1">
                  Ваше имя в комнате (2–4 игрока)
                </label>
                <input
                  id="mqtt-player-name"
                  data-testid="mqtt-name-input"
                  type="text"
                  maxLength={24}
                  value={mqttName}
                  onChange={(e) => setMqttName(e.target.value)}
                  placeholder="Например: Рифовый Страж"
                  className="w-full rounded-xl bg-[#071519] border border-white/15 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              {createdMqttRoom ? (
                <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/40 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-emerald-200 font-semibold">Комната создана:</span>
                    <span
                      data-testid="mqtt-created-room-code"
                      className="font-mono-num text-xl font-extrabold text-amber-300 leading-none"
                    >
                      #{createdMqttRoom}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      data-testid="mqtt-copy-link-btn"
                      onClick={() => {
                        const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${createdMqttRoom}`;
                        navigator.clipboard?.writeText(inviteUrl).catch(() => {});
                        setCopiedMqttLink(true);
                        window.setTimeout(() => setCopiedMqttLink(false), 2000);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-sky-100 cursor-pointer"
                    >
                      {copiedMqttLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-sky-300" />
                      )}
                      <span>{copiedMqttLink ? 'Скопировано' : 'Скопировать ссылку'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="mqtt-enter-created-btn"
                      onClick={() =>
                        onJoinMqttCoop({
                          roomCode: createdMqttRoom,
                          playerName: mqttName.trim() || 'Вожак',
                          preferHost: true,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Войти</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="mqtt-create-room-btn"
                  onClick={() => {
                    setMqttError(null);
                    setCreatedMqttRoom(generateMqttRoomCode());
                    setCopiedMqttLink(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-sm font-bold text-slate-950 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    <span>Создать комнату (10–99)</span>
                  </span>
                  <span className="text-[11px] font-mono-num opacity-80">Хост</span>
                </button>
              )}

              <div className="border-t border-white/10 pt-2 space-y-1.5">
                <label htmlFor="mqtt-join-code" className="block text-[11px] font-semibold text-stone-300">
                  Войти по коду комнаты (10–99)
                </label>
                <div className="flex gap-2">
                  <input
                    id="mqtt-join-code"
                    data-testid="mqtt-join-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    value={mqttJoinCode}
                    onChange={(e) => {
                      setMqttJoinCode(normalizeMqttRoomCode(e.target.value));
                      setMqttError(null);
                    }}
                    placeholder="51"
                    className="w-20 rounded-xl bg-[#071519] border border-white/15 px-2.5 py-1.5 font-mono-num text-center text-sm font-bold text-amber-300 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="mqtt-join-btn"
                    onClick={() => {
                      const clean = normalizeMqttRoomCode(mqttJoinCode);
                      if (!isValidMqttRoomCode(clean)) {
                        setMqttError('Введите двухзначный код комнаты от 10 до 99.');
                        return;
                      }
                      onJoinMqttCoop({
                        roomCode: clean,
                        playerName: mqttName.trim() || 'Напарник',
                        preferHost: false,
                      });
                    }}
                    className="flex-1 rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 cursor-pointer transition"
                  >
                    Войти в комнату
                  </button>
                </div>
              </div>

              {mqttError && (
                <p role="alert" className="text-xs font-medium text-rose-300">
                  {mqttError}
                </p>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Clean single-line borderless control hint in bottom safe margin */}
        <footer className="shrink-0 text-[11px] sm:text-xs text-stone-100/90 [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
          WASD Движение · Мышь Обзор · Пробел Прыжок / Всплытие · Shift Рывок · Ctrl Нырнуть · E Действие · 1–4 Отряд
        </footer>
      </main>

      {/* DNA Import Modal (spore-analog contract) */}
      {importOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Импорт ДНК из spore-аналог"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#10262b] border border-teal-400/35 p-5 sm:p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-amber-50">
                  Импорт ДНК из «spore-аналог»
                </h2>
                <p className="text-xs text-stone-300 mt-0.5">
                  Вставьте JSON, base64-строку из URL (?dna= / #dna=) или загрузите файл сохранения.
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно импорта"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-2 text-stone-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {urlDetectedMsg && (
              <p className="mb-3 rounded-lg bg-teal-900/70 px-3 py-2 text-xs text-teal-100">
                {urlDetectedMsg}
              </p>
            )}

            <label htmlFor="dna-input" className="block text-xs font-semibold text-stone-300 mb-1.5">
              Данные ДНК (JSON или Base64)
            </label>
            <textarea
              id="dna-input"
              rows={7}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setErrorMsg(null);
              }}
              placeholder='{"speciesName": "Пловец", "dietType": "omnivore", "primaryColor": "#ef6b3b", "dna": 60}'
              className="w-full rounded-xl bg-[#09181c] border border-stone-600/50 p-3 font-mono text-xs text-teal-100 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
            />

            {errorMsg && (
              <p role="alert" className="mt-2 text-xs font-medium text-rose-300">
                {errorMsg}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-white/15 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Загрузить .json</span>
                  <input
                    type="file"
                    accept=".json,application/json,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_SPORE_ANALOG_JSON);
                    setErrorMsg(null);
                  }}
                  className="rounded-lg bg-white/5 border border-white/15 px-3 py-2 text-xs font-medium text-stone-200 hover:bg-white/10 cursor-pointer"
                >
                  Пример ДНК
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-stone-300 hover:bg-white/10 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Перенести вид</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <GraphicsSettingsModal
        open={graphicsOpen}
        settings={graphicsSettings}
        onChange={setGraphicsSettings}
        onClose={() => setGraphicsOpen(false)}
      />
    </div>
  );
};
