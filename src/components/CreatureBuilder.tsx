import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  Download,
  Eye,
  Feather,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import {
  CreatureSaveData,
  EyeIrisStyle,
  SkinPattern,
  Stage1TransferSummary,
  exportSaveAsJson,
  saveCreatureToStorage,
} from '../core/dnaContract';
import { getEraDefinition } from '../core/erasCatalog';
import {
  ATTACHMENT_LABELS,
  AttachmentPoint,
  BodyPoseConfig,
  BodyPosture,
  DEFAULT_BODY_POSE,
  DIET_LABELS,
  EquippedPart,
  PARTS_BY_ID,
  PARTS_CATALOG,
  PartDefinition,
  PartSlot,
  SLOT_LABELS,
  WingFlightType,
  normalizeBodyPose,
} from '../core/partsCatalog';
import { FlightCapability, computeCreatureStats } from '../core/stats';
import { computeVisionProfile } from '../core/visionSystem';
import { soundEngine } from '../three/audio';
import { CreatureRig, buildCreatureRig } from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  startPacedLoop,
} from '../three/glUtils';

interface CreatureBuilderProps {
  save: CreatureSaveData;
  transferBanner?: Stage1TransferSummary | null;
  onDismissTransferBanner?: () => void;
  onChangeSave: (next: CreatureSaveData) => void;
  onEnterWorld: (finalSave: CreatureSaveData) => void;
  onBackToMenu: () => void;
}

const SLOTS_ORDER: { slot: PartSlot; tabLabel: string }[] = [
  { slot: 'body', tabLabel: 'Тело' },
  { slot: 'eyes', tabLabel: 'Глаза' },
  { slot: 'mouth', tabLabel: 'Рот' },
  { slot: 'arms', tabLabel: 'Руки' },
  { slot: 'legs', tabLabel: 'Ноги' },
  { slot: 'wings', tabLabel: 'Крылья' },
  { slot: 'tail', tabLabel: 'Хвост' },
  { slot: 'special', tabLabel: 'Броня+' },
];

const WING_MODE_LABELS: Record<WingFlightType, string> = {
  none: 'Нет крыльев',
  membrane: 'Планирование',
  feathered: 'Дв. прыжок + план.',
  eagle: 'Парение и набор',
  dragon: 'Тяжёлый полёт',
  dragonfly: 'Зависание + рывок',
};

const FLIGHT_CAP_LABELS: Record<FlightCapability, { label: string; tone: string }> = {
  none: { label: 'Нет крыльев', tone: 'text-stone-400' },
  glide_only: { label: 'Только планирование (тяжёлое тело!)', tone: 'text-amber-300' },
  flight: { label: 'Свободный полёт и набор высоты', tone: 'text-emerald-300' },
  heavy_flight: { label: 'Мощный полёт (крупные крылья)', tone: 'text-teal-300' },
  hover: { label: 'Зависание в воздухе + рывок', tone: 'text-sky-300' },
};

const POSTURE_OPTIONS: { id: BodyPosture; label: string; minEra: number; hint: string }[] = [
  { id: 'aquatic', label: 'Рыба', minEra: 0, hint: 'Горизонтальный обтекаемый силуэт (быстрее в воде)' },
  { id: 'quadruped', label: 'Зверь', minEra: 0, hint: 'Устойчивая четвероногая посадка' },
  { id: 'raptor', label: 'Хищник', minEra: 0, hint: 'Наклонная двуногая спина (~36°, быстрее бег и прыжки)' },
  { id: 'arched', label: 'Изогнут.', minEra: 0, hint: 'Выгнутая спина и высокая шея (лучше обзор)' },
  { id: 'upright', label: 'Прямоход.', minEra: 0, hint: 'Вертикальная осанка (сильнее оружие и лидерство)' },
];

const QUICK_PALETTES = [
  { name: 'Коралл и бирюза', primary: '#e25628', secondary: '#1ca3a0', belly: '#f0b882', limbs: '#c8421f', eyeIris: '#6e3a1c' },
  { name: 'Изумруд и янтарь', primary: '#3fa36c', secondary: '#f2b84b', belly: '#d7f0c4', limbs: '#266d48', eyeIris: '#d97706' },
  { name: 'Лазурный риф', primary: '#2b88c9', secondary: '#ff8a5b', belly: '#cbe9f6', limbs: '#1b5f96', eyeIris: '#f59e0b' },
  { name: 'Лиловый хищник', primary: '#8e44ad', secondary: '#f1c40f', belly: '#ebd6f5', limbs: '#5b2275', eyeIris: '#ef4444' },
  { name: 'Песчаная ящерица', primary: '#d98c45', secondary: '#4d7c4f', belly: '#f7e4bc', limbs: '#9e5c24', eyeIris: '#10b981' },
];

const SKIN_PATTERNS: { id: SkinPattern; label: string }[] = [
  { id: 'spots', label: 'Пятна' },
  { id: 'stripes', label: 'Полосы' },
  { id: 'scales', label: 'Чешуя' },
  { id: 'camo', label: 'Камуфляж' },
  { id: 'tribal', label: 'Узор' },
  { id: 'biolum', label: 'Неон' },
];

const EYE_STYLES: { id: EyeIrisStyle; label: string }[] = [
  { id: 'round', label: 'Круглый' },
  { id: 'slit', label: 'Хищный' },
  { id: 'ringed', label: 'Кольцо' },
  { id: 'glow', label: 'Свечение' },
];

export const CreatureBuilder: React.FC<CreatureBuilderProps> = ({
  save,
  transferBanner,
  onDismissTransferBanner,
  onChangeSave,
  onEnterWorld,
  onBackToMenu,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CreatureRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [activeSlot, setActiveSlot] = useState<PartSlot>('eyes');
  const [openDrawer, setOpenDrawer] = useState<'none' | 'pose' | 'morph' | 'palette'>('none');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const bodyPose = useMemo(() => normalizeBodyPose(save.bodyPose), [save.bodyPose]);

  const metrics = useMemo(
    () =>
      computeCreatureStats(
        save.parts,
        save.diet,
        save.progression?.bonusStats,
        save.posture ?? 'aquatic'
      ),
    [save.parts, save.diet, save.progression, save.posture]
  );

  const vision = useMemo(
    () =>
      computeVisionProfile({
        parts: save.parts,
        intellect: metrics.core.intellect,
        eraIndex: save.eraIndex,
        timeOfDay: 0.48,
        isUnderwater: false,
        nearCampLight: false,
        rangedSkillLevel: save.skills.ranged.level,
      }),
    [save.parts, metrics.core.intellect, save.eraIndex, save.skills.ranged.level]
  );

  const eraDef = useMemo(() => getEraDefinition(save.eraIndex), [save.eraIndex]);

  const equippedInSlot = useMemo(
    () => save.parts.find((p) => p.slot === activeSlot) ?? null,
    [save.parts, activeSlot]
  );

  const equippedDef = equippedInSlot ? PARTS_BY_ID[equippedInSlot.partId] : null;

  const slotParts = useMemo(
    () => PARTS_CATALOG.filter((p) => p.slot === activeSlot),
    [activeSlot]
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStandardRenderer(container, isSoftwareGl);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7ec8eb');
    scene.fog = new THREE.FogExp2('#88cde9', 0.022);
    sceneRef.current = scene;

    const envTex = applyStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      120
    );
    camera.position.set(3.0, 2.1, 4.3);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 7.8;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.update();
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight('#b2e4ff', '#62873d', 0.68);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffefd0', 1.62);
    key.position.set(6, 10, 7);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -4;
      key.shadow.camera.right = 4;
      key.shadow.camera.top = 4;
      key.shadow.camera.bottom = -4;
      key.shadow.bias = -0.0004;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight('#38d1cc', 0.62);
    rim.position.set(-6, 4, -5);
    scene.add(rim);

    const waterPlane = new THREE.Mesh(
      new THREE.CircleGeometry(46, 36).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: '#109da3',
        roughness: 0.22,
        clearcoat: 0.45,
        transparent: true,
        opacity: 0.88,
      })
    );
    waterPlane.position.y = -0.35;
    scene.add(waterPlane);

    const podiumBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.65, 0.52, 32),
      new THREE.MeshStandardMaterial({ color: '#d9b879', roughness: 0.88 })
    );
    podiumBase.position.y = -0.26;
    podiumBase.receiveShadow = true;
    scene.add(podiumBase);

    const mossRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.12, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#5c9c36', roughness: 0.85 })
    );
    mossRing.rotation.x = Math.PI / 2;
    mossRing.position.y = -0.02;
    scene.add(mossRing);

    const pebMat = new THREE.MeshStandardMaterial({ color: '#7c7669', roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 1), pebMat);
      peb.scale.set(1.2, 0.65, 1.0);
      peb.position.set(Math.cos(ang) * 1.85, 0.03, Math.sin(ang) * 1.85);
      peb.receiveShadow = true;
      scene.add(peb);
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

    const loop = startPacedLoop(renderer, isSoftwareGl, (_dt, elapsed) => {
      controls.update();
      if (rigRef.current) {
        const previewWings = rigRef.current.wingType !== 'none';
        rigRef.current.update({
          moveSpeed: 0.35,
          walkPhase: elapsed * 1.8,
          isSwimming: false,
          isGrounded: true,
          isGliding: false,
          isFlying: previewWings && Math.sin(elapsed * 0.7) > 0.35,
          attackProgress: 0,
          hitFlash: 0,
          squashY: 1 + Math.sin(elapsed * 2.4) * 0.014,
          time: elapsed,
          equippedRangedWeapon: save.skills.ranged.equippedWeaponId,
        });
      }
      renderer.render(scene, camera);
    });

    return () => {
      loop.stop();
      window.removeEventListener('resize', onResize);
      controls.dispose();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }

    const nextRig = buildCreatureRig(save.palette, save.parts, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      meleeWeaponId: save.skills.melee.equippedWeaponId,
      rangedWeaponId: save.skills.ranged.equippedWeaponId,
      eraGearIndex: save.eraIndex,
      posture: save.posture ?? 'aquatic',
      bodyPose: normalizeBodyPose(save.bodyPose),
    });
    nextRig.root.scale.setScalar(1.14);
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [
    save.palette,
    save.parts,
    save.skills.melee.equippedWeaponId,
    save.skills.ranged.equippedWeaponId,
    save.eraIndex,
    save.posture,
    save.bodyPose,
  ]);

  const commitSave = (next: CreatureSaveData) => {
    const nextMetrics = computeCreatureStats(
      next.parts,
      next.diet,
      next.progression?.bonusStats,
      next.posture ?? 'aquatic'
    );
    const synced: CreatureSaveData = {
      ...next,
      diet: nextMetrics.derived.diet,
      stats: nextMetrics.core,
      era: getEraDefinition(next.eraIndex).legacyId,
      needs: {
        ...next.needs,
        hp: Math.min(nextMetrics.derived.maxHp, Math.max(next.needs.hp, nextMetrics.derived.maxHp * 0.8)),
        stamina: nextMetrics.derived.maxStamina,
      },
    };
    saveCreatureToStorage(synced);
    onChangeSave(synced);
  };

  const handleSelectPart = (partDef: PartDefinition) => {
    const eraLocked = partDef.eraRequired !== undefined && save.eraIndex < partDef.eraRequired;
    if (eraLocked) return;

    const isUnlocked =
      partDef.unlockedByDefault || save.unlockedParts.includes(partDef.id);

    const autoPosture: BodyPosture | undefined =
      partDef.id === 'body_humanoid_upright' ? 'upright' : undefined;

    if (!isUnlocked) {
      if (save.dnaPoints < partDef.dnaCost) return;
      soundEngine.play('dna');
      const nextUnlocked = Array.from(new Set([...save.unlockedParts, partDef.id]));
      const nextParts = upsertPart(save.parts, partDef);
      commitSave({
        ...save,
        posture: autoPosture ?? save.posture,
        dnaPoints: save.dnaPoints - partDef.dnaCost,
        unlockedParts: nextUnlocked,
        parts: nextParts,
      });
      return;
    }

    soundEngine.play('pickup');
    const nextParts = upsertPart(save.parts, partDef);
    commitSave({ ...save, posture: autoPosture ?? save.posture, parts: nextParts });
  };

  const handleRemoveOptionalSlot = (slot: 'wings' | 'special') => {
    soundEngine.play('footstep');
    commitSave({
      ...save,
      parts: save.parts.filter((p) => p.slot !== slot),
    });
  };

  const handleAttachmentChange = (att: AttachmentPoint) => {
    if (!equippedInSlot) return;
    soundEngine.play('footstep');
    const nextParts = save.parts.map((p) =>
      p.slot === equippedInSlot.slot ? { ...p, attachment: att } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handleScaleChange = (newScale: number) => {
    if (!equippedInSlot) return;
    const nextParts = save.parts.map((p) =>
      p.slot === equippedInSlot.slot ? { ...p, scale: newScale } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handlePartMorphChange = (
    field: 'length' | 'width' | 'posY' | 'posZ',
    val: number
  ) => {
    if (!equippedInSlot) return;
    const nextParts = save.parts.map((p) =>
      p.slot === equippedInSlot.slot ? { ...p, [field]: val } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handleResetPartMorph = () => {
    if (!equippedInSlot || !equippedDef) return;
    const nextParts = save.parts.map((p) =>
      p.slot === equippedInSlot.slot
        ? { ...p, scale: equippedDef.defaultScale, length: 1, width: 1, posY: 0, posZ: 0 }
        : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handlePostureChange = (posture: BodyPosture) => {
    soundEngine.play('pickup');
    commitSave({ ...save, posture });
  };

  const handleBodyPoseChange = (field: keyof BodyPoseConfig, val: number) => {
    const nextPose: BodyPoseConfig = {
      ...bodyPose,
      [field]: val,
    };
    commitSave({ ...save, bodyPose: nextPose });
  };

  const handleResetBodyPose = () => {
    soundEngine.play('pickup');
    commitSave({ ...save, bodyPose: { ...DEFAULT_BODY_POSE } });
  };

  const handleExportJson = () => {
    const json = exportSaveAsJson(save);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${save.species.replace(/\s+/g, '_').toLowerCase()}_dna.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice('ДНК сохранена в JSON и скопирована');
    window.setTimeout(() => setExportNotice(null), 2600);
  };

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.object.position.set(3.0, 2.1, 4.3);
      controlsRef.current.target.set(0, 0.9, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} data-testid="editor-canvas" className="absolute inset-0 z-0" />

      {/* Top Header Strip */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-4 py-3">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[#0f262b]/92 border border-white/15 px-3.5 py-2 shadow-lg">
          <button
            type="button"
            onClick={onBackToMenu}
            aria-label="Вернуться в меню"
            className="rounded-lg p-1.5 text-stone-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex flex-col">
            <label htmlFor="species-name" className="sr-only">
              Название вида
            </label>
            <input
              id="species-name"
              type="text"
              value={save.species}
              maxLength={28}
              onChange={(e) => commitSave({ ...save, species: e.target.value })}
              className="bg-transparent font-display text-base font-bold text-amber-50 focus:outline-none border-b border-transparent focus:border-amber-400 w-44 sm:w-56"
            />
            <span className="text-[11px] text-teal-200/85">
              {eraDef.name} · Вращайте подиум мышью
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="rounded-xl bg-[#0f262b]/92 border border-amber-400/35 px-4 py-2 text-right shadow-lg">
            <span className="text-[10px] font-semibold text-amber-200/80 block">Очки ДНК</span>
            <span className="font-mono-num text-lg font-bold text-amber-300">
              {save.dnaPoints}
            </span>
          </div>

          <button
            type="button"
            onClick={resetCamera}
            aria-label="Сбросить камеру"
            title="Сбросить камеру"
            className="rounded-xl bg-[#0f262b]/92 border border-white/15 p-2.5 text-stone-200 hover:bg-[#193b42] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            aria-label="Экспорт ДНК в JSON"
            title="Экспорт ДНК JSON"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#0f262b]/92 border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-stone-100 hover:bg-[#193b42] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-teal-300" />
            <span>Экспорт ДНК</span>
          </button>

          <button
            type="button"
            data-enter-world="true"
            onClick={() => onEnterWorld(save)}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-400 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Выйти на берег</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-emerald-800/95 px-4 py-2 text-xs font-semibold text-emerald-50 shadow-lg">
          {exportNotice}
        </div>
      )}

      {transferBanner && (
        <section
          role="status"
          data-testid="stage1-transfer-banner"
          className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-30 w-[min(460px,calc(100vw-680px))] min-w-[290px] rounded-2xl bg-[#0c272e]/95 border border-teal-400/45 px-4 py-3 text-stone-100 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="font-display text-xs sm:text-sm font-bold text-amber-100 leading-snug">
                  Эволюция завершена! Существо перенесено из этапа Рыбы
                </h2>
                <p className="text-[11px] text-teal-200/90 mt-0.5 leading-snug">
                  Диета: <strong className="text-white">{DIET_LABELS[transferBanner.diet]}</strong>
                  {transferBanner.dnaBonus > 0 ? (
                    <>
                      {' · '}Бонус ДНК:{' '}
                      <strong className="text-amber-300 font-mono-num">
                        +{transferBanner.dnaBonus}
                      </strong>
                    </>
                  ) : null}
                  {transferBanner.room ? (
                    <>
                      {' · '}Кооп: <strong className="text-sky-300">{transferBanner.room}</strong>
                    </>
                  ) : null}
                </p>
              </div>
            </div>
            {onDismissTransferBanner && (
              <button
                type="button"
                aria-label="Скрыть баннер переноса"
                onClick={onDismissTransferBanner}
                className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {(transferBanner.traits.length > 0 ||
            Object.keys(transferBanner.statBonuses).length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-stone-200 border-t border-white/10 pt-2">
              {transferBanner.traits.slice(0, 5).map((trait) => (
                <span key={trait} className="text-teal-200">
                  • {trait}
                </span>
              ))}
              {transferBanner.statBonuses.physique ? (
                <span className="font-mono-num text-amber-200">
                  Телосл. +{transferBanner.statBonuses.physique}
                </span>
              ) : null}
              {transferBanner.statBonuses.agility ? (
                <span className="font-mono-num text-amber-200">
                  Ловк. +{transferBanner.statBonuses.agility}
                </span>
              ) : null}
              {transferBanner.statBonuses.stamina ? (
                <span className="font-mono-num text-amber-200">
                  Выносл. +{transferBanner.statBonuses.stamina}
                </span>
              ) : null}
              {transferBanner.statBonuses.health ? (
                <span className="font-mono-num text-amber-200">
                  Здор. +{transferBanner.statBonuses.health}
                </span>
              ) : null}
              {transferBanner.statBonuses.intellect ? (
                <span className="font-mono-num text-amber-200">
                  Интелл. +{transferBanner.statBonuses.intellect}
                </span>
              ) : null}
            </div>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[10px] text-stone-300">
              Доработайте 3D-детали или сразу выходите на сушу
            </span>
            <button
              type="button"
              data-testid="transfer-banner-go-shore"
              onClick={() => onEnterWorld(save)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>На берег!</span>
            </button>
          </div>
        </section>
      )}

      {/* Left Parts & Palette Panel */}
      <aside
        aria-label="Панель деталей существа"
        className="fixed left-4 top-20 bottom-4 z-20 w-[312px] sm:w-[334px] max-w-[44vw] flex flex-col rounded-2xl bg-[#0f262b]/92 border border-white/15 text-stone-100 shadow-2xl overflow-hidden"
      >
        {/* Body Posture Selector (5 Distinct Spine Stances Unlocked From Start) */}
        <div
          data-testid="posture-selector"
          className="px-2.5 py-2 border-b border-white/10 bg-[#09181c]/95 space-y-1.5"
        >
          <div className="flex items-center justify-between text-[10px] text-stone-300">
            <span className="font-semibold">Спина и осанка</span>
            <button
              type="button"
              data-testid="open-spine-head-drawer"
              onClick={() => setOpenDrawer((cur) => (cur === 'pose' ? 'none' : 'pose'))}
              className="text-teal-300 hover:text-teal-200 underline cursor-pointer"
            >
              Настроить спину и голову
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {POSTURE_OPTIONS.map((opt) => {
              const active = (save.posture ?? 'aquatic') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.hint}
                  data-testid={`posture-${opt.id}`}
                  onClick={() => handlePostureChange(opt.id)}
                  className={`rounded-lg py-1 px-1 text-[9.5px] font-bold flex items-center justify-center transition truncate cursor-pointer ${
                    active
                      ? 'bg-teal-400 text-slate-950'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div role="tablist" aria-label="Слоты тела" className="grid grid-cols-4 gap-1 p-2 border-b border-white/10 bg-[#0b1d21]/90">
          {SLOTS_ORDER.map(({ slot, tabLabel }) => {
            const active = activeSlot === slot;
            return (
              <button
                key={slot}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveSlot(slot)}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-amber-100">
              {SLOT_LABELS[activeSlot]}
            </h2>
            {(activeSlot === 'special' || activeSlot === 'wings') && equippedInSlot && (
              <button
                type="button"
                onClick={() => handleRemoveOptionalSlot(activeSlot)}
                className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                Снять
              </button>
            )}
          </div>

          <div className="space-y-2">
            {slotParts.map((part) => {
              const eraLocked = part.eraRequired !== undefined && save.eraIndex < part.eraRequired;
              const isUnlocked =
                part.unlockedByDefault || save.unlockedParts.includes(part.id);
              const isEquipped = save.parts.some((p) => p.partId === part.id);
              const canAfford = save.dnaPoints >= part.dnaCost;

              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => handleSelectPart(part)}
                  disabled={eraLocked || (!isUnlocked && !canAfford)}
                  className={`w-full rounded-xl p-2.5 text-left transition-colors border cursor-pointer ${
                    isEquipped
                      ? 'bg-teal-900/80 border-amber-400 text-white'
                      : eraLocked
                        ? 'bg-black/30 border-white/5 text-stone-400 opacity-70 cursor-not-allowed'
                        : isUnlocked
                          ? 'bg-white/5 border-white/10 hover:bg-white/10 text-stone-100'
                          : canAfford
                            ? 'bg-amber-950/60 border-amber-500/45 hover:bg-amber-900/60 text-amber-50'
                            : 'bg-black/25 border-white/5 text-stone-400 opacity-75 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold leading-snug">{part.name}</span>
                    {eraLocked ? (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-rose-300">
                        <Lock className="w-3 h-3" />
                        Эпоха {part.eraRequired}
                      </span>
                    ) : !isUnlocked ? (
                      <span className="shrink-0 inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-amber-300">
                        {canAfford ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {part.dnaCost} ДНК
                      </span>
                    ) : isEquipped ? (
                      <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                        Установлено
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[11px] text-stone-300/90 leading-snug">
                    {part.description}
                  </p>
                  {part.unlocksSkill && (
                    <p className="mt-1 text-[11px] font-medium text-teal-300">
                      Эффект: {part.unlocksSkill}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-stone-300 font-mono-num">
                    {part.modifiers.visionRange ? <span className="text-sky-300">Обзор {part.modifiers.visionRange}м</span> : null}
                    {part.modifiers.physique ? <span>Телослож. +{part.modifiers.physique}</span> : null}
                    {part.modifiers.agility ? <span>Ловк. {part.modifiers.agility > 0 ? `+${part.modifiers.agility}` : part.modifiers.agility}</span> : null}
                    {part.modifiers.stamina ? <span>Выносл. +{part.modifiers.stamina}</span> : null}
                    {part.modifiers.health ? <span>Здоровье +{part.modifiers.health}</span> : null}
                    {part.modifiers.intellect ? <span>Интелл. +{part.modifiers.intellect}</span> : null}
                    {part.modifiers.leadership ? <span>Лидерство +{part.modifiers.leadership}</span> : null}
                    {part.modifiers.armor ? <span>Броня +{part.modifiers.armor}</span> : null}
                    {part.modifiers.swimBonus ? <span>Плавание +{part.modifiers.swimBonus}</span> : null}
                    {part.modifiers.meleeBase ? <span>Ближн. +{part.modifiers.meleeBase}</span> : null}
                    {part.modifiers.rangedBase ? <span>Дальн. +{part.modifiers.rangedBase}</span> : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Collapsible Bottom Drawer Controls (Maximizes Parts List Visibility!) */}
        <div className="border-t border-white/10 bg-[#08171b]/95 p-2 space-y-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="editor-toggle-pose-drawer"
              onClick={() => setOpenDrawer((cur) => (cur === 'pose' ? 'none' : 'pose'))}
              className={`rounded-lg py-1.5 px-1.5 text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                openDrawer === 'pose'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-white/10 text-sky-100 hover:bg-white/18'
              }`}
            >
              <span>🦴 Поза и руки</span>
              <span className="text-[9px] opacity-80">{openDrawer === 'pose' ? '▼' : '▲'}</span>
            </button>
            <button
              type="button"
              data-testid="editor-toggle-morph-drawer"
              onClick={() => setOpenDrawer((cur) => (cur === 'morph' ? 'none' : 'morph'))}
              className={`rounded-lg py-1.5 px-1.5 text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                openDrawer === 'morph'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-amber-100 hover:bg-white/18'
              }`}
            >
              <span>⚙ Деталь</span>
              <span className="text-[9px] opacity-80">{openDrawer === 'morph' ? '▼' : '▲'}</span>
            </button>
            <button
              type="button"
              data-testid="editor-toggle-palette-drawer"
              onClick={() => setOpenDrawer((cur) => (cur === 'palette' ? 'none' : 'palette'))}
              className={`rounded-lg py-1.5 px-1.5 text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                openDrawer === 'palette'
                  ? 'bg-teal-400 text-slate-950'
                  : 'bg-white/10 text-teal-100 hover:bg-white/18'
              }`}
            >
              <span>🎨 Окрас</span>
              <span className="text-[9px] opacity-80">{openDrawer === 'palette' ? '▼' : '▲'}</span>
            </button>
          </div>

          {openDrawer === 'pose' && (
            <div data-testid="spine-head-controls" className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5 rounded-xl bg-white/5 border border-white/10 p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-sky-200">Положение спины и головы</span>
                <button
                  type="button"
                  onClick={handleResetBodyPose}
                  className="text-[10px] text-stone-300 hover:text-white underline cursor-pointer"
                >
                  Сброс
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <label htmlFor="pose-spine-pitch" className="text-stone-300">Наклон спины</label>
                  <span className="font-mono-num text-sky-300">{bodyPose.spinePitch}°</span>
                </div>
                <input
                  id="pose-spine-pitch"
                  type="range"
                  min={-30}
                  max={50}
                  step={2}
                  value={bodyPose.spinePitch}
                  onChange={(e) => handleBodyPoseChange('spinePitch', parseFloat(e.target.value))}
                  className="evo-slider w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <label htmlFor="pose-spine-curve" className="text-stone-300">Изгиб спины</label>
                  <span className="font-mono-num text-sky-300">{Math.round(bodyPose.spineCurve * 100)}%</span>
                </div>
                <input
                  id="pose-spine-curve"
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={bodyPose.spineCurve}
                  onChange={(e) => handleBodyPoseChange('spineCurve', parseFloat(e.target.value))}
                  className="evo-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <label htmlFor="pose-head-height" className="text-stone-300">Высота головы</label>
                    <span className="font-mono-num text-amber-200">{Math.round(bodyPose.headHeight * 100)}</span>
                  </div>
                  <input
                    id="pose-head-height"
                    type="range"
                    min={-0.45}
                    max={0.75}
                    step={0.05}
                    value={bodyPose.headHeight}
                    onChange={(e) => handleBodyPoseChange('headHeight', parseFloat(e.target.value))}
                    className="evo-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <label htmlFor="pose-head-forward" className="text-stone-300">Вынос головы</label>
                    <span className="font-mono-num text-amber-200">{Math.round(bodyPose.headForward * 100)}</span>
                  </div>
                  <input
                    id="pose-head-forward"
                    type="range"
                    min={-0.35}
                    max={0.55}
                    step={0.05}
                    value={bodyPose.headForward}
                    onChange={(e) => handleBodyPoseChange('headForward', parseFloat(e.target.value))}
                    className="evo-slider w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <label htmlFor="pose-head-pitch" className="text-stone-300">Наклон головы</label>
                  <span className="font-mono-num text-amber-200">{bodyPose.headPitch}°</span>
                </div>
                <input
                  id="pose-head-pitch"
                  type="range"
                  min={-35}
                  max={35}
                  step={2}
                  value={bodyPose.headPitch}
                  onChange={(e) => handleBodyPoseChange('headPitch', parseFloat(e.target.value))}
                  className="evo-slider w-full"
                />
              </div>

              <div className="pt-1.5 border-t border-white/10 space-y-2">
                <div className="text-[11px] font-bold text-emerald-200">Положение рук</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="pose-arm-spread" className="text-stone-300">К телу / шире</label>
                      <span className="font-mono-num text-emerald-300">{Math.round(bodyPose.armSpread * 100)}</span>
                    </div>
                    <input
                      id="pose-arm-spread"
                      data-testid="arm-spread-slider"
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.02}
                      value={bodyPose.armSpread}
                      onChange={(e) => handleBodyPoseChange('armSpread', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="pose-arm-height" className="text-stone-300">Высота рук</label>
                      <span className="font-mono-num text-emerald-300">{Math.round(bodyPose.armHeight * 100)}</span>
                    </div>
                    <input
                      id="pose-arm-height"
                      data-testid="arm-height-slider"
                      type="range"
                      min={-0.45}
                      max={0.45}
                      step={0.02}
                      value={bodyPose.armHeight}
                      onChange={(e) => handleBodyPoseChange('armHeight', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <label htmlFor="pose-arm-forward" className="text-stone-300">Руки вперёд / назад</label>
                    <span className="font-mono-num text-emerald-300">{Math.round(bodyPose.armForward * 100)}</span>
                  </div>
                  <input
                    id="pose-arm-forward"
                    data-testid="arm-forward-slider"
                    type="range"
                    min={-0.4}
                    max={0.4}
                    step={0.02}
                    value={bodyPose.armForward}
                    onChange={(e) => handleBodyPoseChange('armForward', parseFloat(e.target.value))}
                    className="evo-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {openDrawer === 'morph' && equippedInSlot && equippedDef && (
            <div className="space-y-2 max-h-[250px] overflow-y-auto pr-0.5">
              {equippedDef.allowedAttachments.length > 1 && (
                <div>
                  <span className="block text-[10px] font-semibold text-stone-300 mb-1">
                    Точка крепления
                  </span>
                  <div className="flex gap-1.5">
                    {equippedDef.allowedAttachments.map((att) => (
                      <button
                        key={att}
                        type="button"
                        onClick={() => handleAttachmentChange(att)}
                        className={`flex-1 rounded-lg py-1 text-[10px] font-semibold cursor-pointer ${
                          equippedInSlot.attachment === att
                            ? 'bg-teal-500 text-slate-950'
                            : 'bg-white/10 text-stone-200 hover:bg-white/15'
                        }`}
                      >
                        {ATTACHMENT_LABELS[att]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Spore-style Per-Part Morph Sliders */}
              <div data-testid="part-morph-controls" className="space-y-2 rounded-xl bg-white/5 border border-white/10 p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-amber-200">
                    Форма: {SLOT_LABELS[equippedInSlot.slot]}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPartMorph}
                    className="text-[10px] text-teal-300 hover:text-teal-200 cursor-pointer"
                  >
                    Сброс
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <label htmlFor="part-scale" className="text-stone-300">Размер</label>
                    <span className="font-mono-num text-amber-300">{Math.round(equippedInSlot.scale * 100)}%</span>
                  </div>
                  <input
                    id="part-scale"
                    type="range"
                    min={equippedDef.minScale}
                    max={equippedDef.maxScale}
                    step={0.05}
                    value={equippedInSlot.scale}
                    onChange={(e) => handleScaleChange(parseFloat(e.target.value))}
                    className="evo-slider w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="part-length" className="text-stone-300">
                        {equippedInSlot.slot === 'wings' ? 'Размах' : 'Длина'}
                      </label>
                      <span className="font-mono-num text-teal-300">
                        {Math.round((equippedInSlot.length ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      id="part-length"
                      data-testid="part-length-slider"
                      type="range"
                      min={0.65}
                      max={1.65}
                      step={0.05}
                      value={equippedInSlot.length ?? 1}
                      onChange={(e) => handlePartMorphChange('length', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="part-width" className="text-stone-300">
                        {equippedInSlot.slot === 'body' ? 'Масса/Шир.' : 'Ширина'}
                      </label>
                      <span className="font-mono-num text-teal-300">
                        {Math.round((equippedInSlot.width ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      id="part-width"
                      data-testid="part-width-slider"
                      type="range"
                      min={0.65}
                      max={1.65}
                      step={0.05}
                      value={equippedInSlot.width ?? 1}
                      onChange={(e) => handlePartMorphChange('width', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="part-posy" className="text-stone-300">Высота Y</label>
                      <span className="font-mono-num text-stone-300">
                        {Math.round((equippedInSlot.posY ?? 0) * 100)}
                      </span>
                    </div>
                    <input
                      id="part-posy"
                      type="range"
                      min={-0.28}
                      max={0.28}
                      step={0.04}
                      value={equippedInSlot.posY ?? 0}
                      onChange={(e) => handlePartMorphChange('posY', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <label htmlFor="part-posz" className="text-stone-300">Сдвиг Z</label>
                      <span className="font-mono-num text-stone-300">
                        {Math.round((equippedInSlot.posZ ?? 0) * 100)}
                      </span>
                    </div>
                    <input
                      id="part-posz"
                      type="range"
                      min={-0.28}
                      max={0.28}
                      step={0.04}
                      value={equippedInSlot.posZ ?? 0}
                      onChange={(e) => handlePartMorphChange('posZ', parseFloat(e.target.value))}
                      className="evo-slider w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {openDrawer === 'palette' && (
          <div className="space-y-2 max-h-[250px] overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between text-[11px] text-stone-300 font-semibold">
              <span>Окрас и текстура</span>
              <div className="flex items-center gap-1.5">
                {QUICK_PALETTES.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    title={p.name}
                    aria-label={`Палитра: ${p.name}`}
                    onClick={() =>
                      commitSave({
                        ...save,
                        palette: {
                          ...save.palette,
                          primary: p.primary,
                          secondary: p.secondary,
                          belly: p.belly,
                          limbs: p.limbs,
                          eyeIris: p.eyeIris,
                        },
                      })
                    }
                    className="w-4 h-4 rounded-full border border-white/60 cursor-pointer"
                    style={{ background: `linear-gradient(135deg, ${p.primary} 55%, ${p.secondary} 55%)` }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {SKIN_PATTERNS.map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, pattern: pat.id },
                    })
                  }
                  className={`rounded-md py-1 text-[10px] font-semibold cursor-pointer transition ${
                    (save.palette.pattern ?? 'spots') === pat.id
                      ? 'bg-teal-500 text-slate-950'
                      : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  {pat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center justify-between gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] cursor-pointer">
                <span>Тело</span>
                <input
                  type="color"
                  aria-label="Основной цвет"
                  value={save.palette.primary}
                  onChange={(e) =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, primary: e.target.value },
                    })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] cursor-pointer">
                <span>Узор</span>
                <input
                  type="color"
                  aria-label="Вторичный цвет"
                  value={save.palette.secondary}
                  onChange={(e) =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, secondary: e.target.value },
                    })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] cursor-pointer">
                <span>Лапы</span>
                <input
                  type="color"
                  aria-label="Цвет лап и рук"
                  value={save.palette.limbs || save.palette.primary}
                  onChange={(e) =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, limbs: e.target.value },
                    })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] cursor-pointer">
                <span>Глаза</span>
                <input
                  type="color"
                  aria-label="Цвет глаз"
                  value={save.palette.eyeIris || '#6e3a1c'}
                  onChange={(e) =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, eyeIris: e.target.value },
                    })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {EYE_STYLES.map((es) => (
                <button
                  key={es.id}
                  type="button"
                  onClick={() =>
                    commitSave({
                      ...save,
                      palette: { ...save.palette, eyeStyle: es.id },
                    })
                  }
                  className={`rounded-md py-0.5 text-[9px] font-semibold cursor-pointer transition ${
                    (save.palette.eyeStyle ?? 'round') === es.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/8 text-stone-300 hover:bg-white/15'
                  }`}
                >
                  {es.label}
                </button>
              ))}
            </div>
          </div>
          )}
        </div>
      </aside>

      {/* Right Real-Time Stats & Vision Panel */}
      <aside
        aria-label="Характеристики существа"
        className="fixed right-4 top-20 bottom-4 z-20 w-[264px] sm:w-[286px] rounded-2xl bg-[#0f262b]/92 border border-white/15 p-4 text-stone-100 shadow-2xl hidden md:flex flex-col gap-3 overflow-y-auto"
      >
        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-amber-100">
              Характеристики
            </h2>
            <span className="text-xs font-semibold text-teal-300">
              {DIET_LABELS[metrics.derived.diet]}
            </span>
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Ур. {save.progression.level} · Пересчёт от деталей
          </p>
        </div>

        <div className="space-y-1.5">
          <StatRow label="Телосложение" value={metrics.core.physique} max={32} color="#ef6b3b" />
          <StatRow label="Ловкость" value={metrics.core.agility} max={32} color="#2dd4bf" />
          <StatRow label="Выносливость" value={metrics.core.stamina} max={32} color="#f59e0b" />
          <StatRow label="Здоровье" value={metrics.core.health} max={32} color="#4ade80" />
          <StatRow label="Интеллект" value={metrics.core.intellect} max={28} color="#60a5fa" />
          <StatRow label="Лидерство" value={metrics.core.leadership} max={22} color="#c084fc" />
        </div>

        {/* Live Vision System Readout */}
        <div
          data-testid="editor-vision-panel"
          className="rounded-xl bg-[#081a1e]/90 border border-sky-400/25 p-3 space-y-1.5"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-sky-200">
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              Дальность обзора
            </span>
            <span className="font-mono-num font-bold text-sky-300">
              {vision.effectiveRangeMeters} м
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
            <div className="rounded-lg bg-white/5 py-1 px-1">
              <span className="block text-[9px] text-stone-400">Ночное зрение</span>
              <span className="font-mono-num text-[11px] font-bold text-amber-300">
                {vision.nightVisionPct}%
              </span>
            </div>
            <div className="rounded-lg bg-white/5 py-1 px-1">
              <span className="block text-[9px] text-stone-400">Зрение в воде</span>
              <span className="font-mono-num text-[11px] font-bold text-teal-300">
                {vision.waterVisionPct}%
              </span>
            </div>
            <div className="rounded-lg bg-white/5 py-1 px-1">
              <span className="block text-[9px] text-stone-400">Точность прицела</span>
              <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                {vision.aimAccuracyPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Derived Combat, Armor & Flight Readout */}
        <div className="border-t border-white/10 pt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          <div>
            <span className="text-[10px] text-stone-400 block">Макс. HP / Броня</span>
            <span className="font-mono-num font-bold text-emerald-300">
              {metrics.derived.maxHp} / {metrics.derived.armor}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-stone-400 block">Отряд (макс.)</span>
            <span className="font-mono-num font-bold text-purple-300">
              {metrics.derived.maxSquadSize} бойц.
            </span>
          </div>
          <div>
            <span className="text-[10px] text-stone-400 block">Суша / Вода</span>
            <span className="font-mono-num font-semibold text-stone-100">
              {metrics.derived.walkSpeed.toFixed(1)} / {metrics.derived.swimSpeed.toFixed(1)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-stone-400 block">Ближн. / Дальн.</span>
            <span className="font-mono-num font-semibold text-amber-300">
              {metrics.derived.meleeBaseDamage} / {metrics.derived.rangedBaseDamage}
            </span>
          </div>
          {/* Mass vs Wing Lift Flight Physics Readout */}
          <div
            data-testid="editor-flight-panel"
            className="col-span-2 rounded-xl bg-[#081a1e]/90 border border-amber-400/25 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-200">
                <Feather className="w-3.5 h-3.5 text-amber-300" />
                Масса и Полёт
              </span>
              <span className="font-mono-num text-[10px] text-stone-300">
                Вес {metrics.derived.mass.toFixed(1)} · Тяга {metrics.derived.wingLift.toFixed(1)}
              </span>
            </div>
            <div className={`text-[10px] font-bold ${FLIGHT_CAP_LABELS[metrics.derived.flightCapability].tone}`}>
              {FLIGHT_CAP_LABELS[metrics.derived.flightCapability].label}
            </div>
            {metrics.derived.wingType !== 'none' && (
              <div className="space-y-0.5">
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      metrics.derived.flightLiftRatio >= 0.85 ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(metrics.derived.flightLiftRatio * 75))}%` }}
                  />
                </div>
                <div className="text-[9px] text-stone-400">
                  {WING_MODE_LABELS[metrics.derived.wingType]} · Коэф. подъёма {metrics.derived.flightLiftRatio.toFixed(2)}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-white/10 pt-2 text-[11px] text-stone-300">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 font-semibold text-teal-200">
              <Sparkles className="w-3.5 h-3.5" />
              {eraDef.shortName}
            </span>
            <span className="text-[10px] text-stone-400">{eraDef.settlementTitle}</span>
          </div>
        </div>
      </aside>
    </div>
  );
};

function upsertPart(parts: EquippedPart[], def: PartDefinition): EquippedPart[] {
  const existing = parts.find((p) => p.slot === def.slot);
  const nextItem: EquippedPart = {
    slot: def.slot,
    partId: def.id,
    attachment:
      existing && def.allowedAttachments.includes(existing.attachment)
        ? existing.attachment
        : def.defaultAttachment,
    scale: existing
      ? Math.max(def.minScale, Math.min(def.maxScale, existing.scale))
      : def.defaultScale,
    length: existing?.length ?? 1,
    width: existing?.width ?? 1,
    posY: existing?.posY ?? 0,
    posZ: existing?.posZ ?? 0,
  };

  if (existing) {
    return parts.map((p) => (p.slot === def.slot ? nextItem : p));
  }
  return [...parts, nextItem];
}

const StatRow: React.FC<{ label: string; value: number; max: number; color: string }> = ({
  label,
  value,
  max,
  color,
}) => {
  const pct = Math.min(100, Math.max(8, Math.round((value / max) * 100)));
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-0.5">
        <span className="text-stone-200">{label}</span>
        <span className="font-mono-num font-bold text-white">{value}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};
