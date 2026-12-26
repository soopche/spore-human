import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  Download,
  Eye,
  Feather,
  HeartPulse,
  Lock,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AppearancePattern,
  CreatureAppearance,
  CreatureSaveData,
  EyeIrisStyle,
  Stage1TransferSummary,
  exportSaveAsJson,
  normalizeAppearance,
  normalizeAppearancePattern,
  randomizeAppearance,
  saveCreatureToStorage,
  syncPaletteWithAppearance,
} from '../core/dnaContract';
import { getEraDefinition } from '../core/erasCatalog';
import { HudActionIcon } from './GameIcons';
import {
  ATTACHMENT_LABELS,
  AttachmentPoint,
  BodyPoseConfig,
  BodyPosture,
  DEFAULT_BODY_POSE,
  DEFAULT_ORGAN_PLACEMENTS,
  DIET_LABELS,
  EquippedPart,
  INTERNAL_ORGANS_BY_ID,
  INTERNAL_ORGANS_CATALOG,
  InternalOrganDefinition,
  InternalOrganId,
  OrganPlacement,
  PARTS_BY_ID,
  PARTS_CATALOG,
  PartDefinition,
  PartSlot,
  SLOT_LABELS,
  WingFlightType,
  getMaxInternalOrgansForEra,
  getMaxSpecialSlotsForEra,
  getMinEraForPosture,
  isPartEraLocked,
  isPostureUnlockedForEra,
  normalizeBodyPose,
  normalizeOrganPlacements,
  toggleSpecialPart,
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

type EditorTab = PartSlot | 'organs';

const SLOTS_ORDER: { tab: EditorTab; tabLabel: string }[] = [
  { tab: 'body', tabLabel: 'Тело' },
  { tab: 'eyes', tabLabel: 'Глаза' },
  { tab: 'ears', tabLabel: 'Уши' },
  { tab: 'mouth', tabLabel: 'Рот' },
  { tab: 'arms', tabLabel: 'Руки' },
  { tab: 'hands', tabLabel: 'Кисти' },
  { tab: 'legs', tabLabel: 'Ноги' },
  { tab: 'wings', tabLabel: 'Крылья' },
  { tab: 'tail', tabLabel: 'Хвост' },
  { tab: 'special', tabLabel: 'Броня+' },
  { tab: 'organs', tabLabel: 'Органы' },
];

const WING_MODE_LABELS: Record<WingFlightType, string> = {
  none: 'Нет крыльев',
  membrane: 'Планирование',
  feathered: 'Дв. прыжок + план.',
  eagle: 'Парение и набор',
  dragon: 'Тяжёлый полёт',
  dragonfly: 'Зависание + рывок',
  jetpack: 'Реактивный полёт (джетпак)',
};

const FLIGHT_CAP_LABELS: Record<FlightCapability, { label: string; tone: string }> = {
  none: { label: 'Нет крыльев', tone: 'text-stone-400' },
  glide_only: { label: 'Только планирование (тяжёлое тело!)', tone: 'text-amber-300' },
  flight: { label: 'Свободный полёт и набор высоты', tone: 'text-emerald-300' },
  heavy_flight: { label: 'Мощный полёт (крупные крылья)', tone: 'text-teal-300' },
  hover: { label: 'Зависание в воздухе + рывок', tone: 'text-sky-300' },
  jetpack: { label: 'Реактивный ранец: долгий полёт + зависание', tone: 'text-cyan-300' },
};

const POSTURE_OPTIONS: { id: BodyPosture; label: string; minEra: number; hint: string }[] = [
  { id: 'aquatic', label: 'Рыба', minEra: getMinEraForPosture('aquatic'), hint: 'Горизонтальный обтекаемый силуэт (быстрее в воде)' },
  { id: 'quadruped', label: 'Зверь', minEra: getMinEraForPosture('quadruped'), hint: 'Устойчивая четвероногая посадка' },
  { id: 'raptor', label: 'Хищник', minEra: getMinEraForPosture('raptor'), hint: 'Наклонная двуногая спина (открывается в Эпохе 1)' },
  { id: 'arched', label: 'Изогнут.', minEra: getMinEraForPosture('arched'), hint: 'Выгнутая спина и высокая шея (открывается в Эпохе 1)' },
  { id: 'upright', label: 'Прямоход.', minEra: getMinEraForPosture('upright'), hint: 'Вертикальное прямохождение (открывается в Эпохе 2)' },
];

const QUICK_PALETTES: {
  name: string;
  primary: string;
  secondary: string;
  patternColor: string;
  pattern: AppearancePattern;
  eyeIris: string;
}[] = [
  { name: 'Коралл и бирюза', primary: '#e25628', secondary: '#1ca3a0', patternColor: '#2de1d8', pattern: 'spots', eyeIris: '#6e3a1c' },
  { name: 'Изумруд и янтарь', primary: '#2f9e66', secondary: '#f2b84b', patternColor: '#ffe07a', pattern: 'stripes', eyeIris: '#d97706' },
  { name: 'Глубоководный биолюм', primary: '#1d4f91', secondary: '#18a39c', patternColor: '#38f9ff', pattern: 'biolum', eyeIris: '#38bdf8' },
  { name: 'Закатный градиент', primary: '#c84b6b', secondary: '#f59e0b', patternColor: '#fde047', pattern: 'gradient', eyeIris: '#ef4444' },
  { name: 'Песчаная ящерица', primary: '#d98c45', secondary: '#4d7c4f', patternColor: '#6aa866', pattern: 'solid', eyeIris: '#10b981' },
];

const APPEARANCE_PATTERN_OPTIONS: { id: AppearancePattern; label: string }[] = [
  { id: 'solid', label: 'Однотонный' },
  { id: 'spots', label: 'Пятна' },
  { id: 'stripes', label: 'Полосы' },
  { id: 'gradient', label: 'Градиент' },
  { id: 'biolum', label: 'Биолюм' },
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
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [activeTab, setActiveTab] = useState<EditorTab>('eyes');
  const [openDrawer, setOpenDrawer] = useState<'none' | 'pose' | 'morph' | 'palette'>('none');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [manualOrganXray, setManualOrganXray] = useState(false);
  const [selectedOrganId, setSelectedOrganId] = useState<InternalOrganId | null>(null);
  const [selectedSpecialPartId, setSelectedSpecialPartId] = useState<string | null>(null);
  const bodyPose = useMemo(() => normalizeBodyPose(save.bodyPose), [save.bodyPose]);
  const maxOrgansForEra = useMemo(() => getMaxInternalOrgansForEra(save.eraIndex), [save.eraIndex]);
  const maxSpecialsForEra = useMemo(() => getMaxSpecialSlotsForEra(save.eraIndex), [save.eraIndex]);
  const equippedSpecials = useMemo(
    () => save.parts.filter((p) => p.slot === 'special'),
    [save.parts]
  );
  const equippedOrgans = useMemo<InternalOrganId[]>(
    () => (save.internalOrgans ?? []).filter((id) => Boolean(INTERNAL_ORGANS_BY_ID[id])),
    [save.internalOrgans]
  );
  const unlockedOrgans = useMemo<InternalOrganId[]>(
    () => save.unlockedOrgans ?? [],
    [save.unlockedOrgans]
  );
  const organPlacements = useMemo(
    () => normalizeOrganPlacements(save.organPlacements),
    [save.organPlacements]
  );
  const showOrganXray = activeTab === 'organs' || manualOrganXray;
  const activeSelectedOrganId: InternalOrganId | null =
    selectedOrganId && equippedOrgans.includes(selectedOrganId)
      ? selectedOrganId
      : equippedOrgans[0] ?? null;

  const saveRef = useRef(save);
  saveRef.current = save;
  const showOrganXrayRef = useRef(showOrganXray);
  showOrganXrayRef.current = showOrganXray;
  const selectedOrganRef = useRef<InternalOrganId | null>(activeSelectedOrganId);
  selectedOrganRef.current = activeSelectedOrganId;
  const onPlaceOrganRef = useRef<((organId: InternalOrganId, placement: OrganPlacement) => void) | null>(null);
  const currentAppearance = useMemo<CreatureAppearance>(
    () => normalizeAppearance(save.appearance, save.palette),
    [save.appearance, save.palette]
  );
  const resolvedPalette = useMemo(
    () => syncPaletteWithAppearance(save.palette, currentAppearance),
    [save.palette, currentAppearance]
  );

  const metrics = useMemo(
    () =>
      computeCreatureStats(
        save.parts,
        save.diet,
        save.progression?.bonusStats,
        save.posture ?? 'aquatic',
        equippedOrgans
      ),
    [save.parts, save.diet, save.progression, save.posture, equippedOrgans]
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

  const activePartSlot: PartSlot | null = activeTab === 'organs' ? null : activeTab;

  const equippedInSlot = useMemo(() => {
    if (!activePartSlot) return null;
    if (activePartSlot === 'special') {
      return (
        equippedSpecials.find((p) => p.partId === selectedSpecialPartId) ??
        equippedSpecials[0] ??
        null
      );
    }
    return save.parts.find((p) => p.slot === activePartSlot) ?? null;
  }, [save.parts, activePartSlot, equippedSpecials, selectedSpecialPartId]);

  const equippedDef = equippedInSlot ? PARTS_BY_ID[equippedInSlot.partId] : null;

  const slotParts = useMemo(
    () => (activePartSlot ? PARTS_CATALOG.filter((p) => p.slot === activePartSlot) : []),
    [activePartSlot]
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
      160
    );
    camera.position.set(3.8, 2.7, 5.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, 0);
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.7;
    controls.minDistance = 2.0;
    controls.maxDistance = 16.5;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI * 0.495;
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

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onCanvasPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onCanvasPointerUp = (e: PointerEvent) => {
      if (!showOrganXrayRef.current) return;
      const targetOrgan = selectedOrganRef.current;
      const rig = rigRef.current;
      if (!targetOrgan || !rig || !rig.organBodyTargets?.length || !rig.worldPointToOrganPlacement) return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // Ignore OrbitControls drag
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(rig.organBodyTargets, false);
      if (hits.length > 0) {
        const nextPlacement = rig.worldPointToOrganPlacement(hits[0].point);
        onPlaceOrganRef.current?.(targetOrgan, nextPlacement);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);

    const loop = startPacedLoop(renderer, isSoftwareGl, (_dt, elapsed) => {
      controls.update();
      if (rigRef.current) {
        const previewWings = rigRef.current.wingType !== 'none';
        const previewFlightPulse = previewWings && Math.sin(elapsed * 0.7) > 0.35;
        const isJetpackPulse = rigRef.current.wingType === 'jetpack' && previewFlightPulse;
        rigRef.current.update({
          moveSpeed: 0.35,
          walkPhase: elapsed * 1.8,
          isSwimming: false,
          isGrounded: !isJetpackPulse,
          isGliding: false,
          isFlying: previewFlightPulse,
          attackProgress: 0,
          hitFlash: 0,
          squashY: 1 + Math.sin(elapsed * 2.4) * 0.014,
          time: elapsed,
          equippedRangedWeapon: saveRef.current.skills.ranged.equippedWeaponId,
        });
      }
      renderer.render(scene, camera);
    });

    return () => {
      loop.stop();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      controls.dispose();
      cameraRef.current = null;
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

    const nextRig = buildCreatureRig(resolvedPalette, save.parts, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      meleeWeaponId: save.skills.melee.equippedWeaponId,
      rangedWeaponId: save.skills.ranged.equippedWeaponId,
      eraGearIndex: save.eraIndex,
      posture: save.posture ?? 'aquatic',
      bodyPose: normalizeBodyPose(save.bodyPose),
      editorOrgansVisual: showOrganXray
        ? {
            enabled: true,
            organs: equippedOrgans,
            placements: organPlacements,
            selectedOrganId: activeSelectedOrganId,
          }
        : undefined,
    });
    nextRig.root.scale.setScalar(1.14);
    scene.add(nextRig.root);
    rigRef.current = nextRig;

    // Auto-frame camera target & ensure full head-to-toe visibility (especially for upright / tall / winged creatures!)
    if (controlsRef.current) {
      nextRig.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(nextRig.root);
      const boxH = Math.max(1.4, box.max.y - box.min.y);
      const boxW = Math.max(1.2, Math.max(box.max.x - box.min.x, box.max.z - box.min.z));
      const idealTargetY = Math.max(0.95, Math.min(2.6, (box.min.y + box.max.y) * 0.52));
      const idealDist = Math.min(13.5, Math.max(5.8, Math.max(boxH * 2.15, boxW * 1.45) + 1.5));
      const ctrl = controlsRef.current;
      const offset = ctrl.object.position.clone().sub(ctrl.target);
      const curDist = offset.length() || idealDist;
      ctrl.target.y = idealTargetY;
      // Pull camera back automatically if the creature grew taller (e.g. switched to Upright posture) so head is never cropped!
      const nextDist = Math.max(curDist, idealDist);
      if (offset.lengthSq() < 0.001) {
        offset.set(3.8, 1.6, 5.6);
      }
      offset.normalize().multiplyScalar(nextDist);
      ctrl.object.position.copy(ctrl.target).add(offset);
      ctrl.update();
    }
    if (cameraRef.current) {
      renderer.render(scene, cameraRef.current);
    }
  }, [
    resolvedPalette,
    save.parts,
    save.skills.melee.equippedWeaponId,
    save.skills.ranged.equippedWeaponId,
    save.eraIndex,
    save.posture,
    save.bodyPose,
    showOrganXray,
    equippedOrgans,
    organPlacements,
    activeSelectedOrganId,
  ]);

  const commitSave = (next: CreatureSaveData) => {
    const eraOrganCap = getMaxInternalOrgansForEra(next.eraIndex);
    const nextOrgans = (next.internalOrgans ?? []).slice(0, eraOrganCap);
    const nextAppearance = normalizeAppearance(next.appearance, next.palette);
    const nextPalette = syncPaletteWithAppearance(next.palette, nextAppearance);
    const nextMetrics = computeCreatureStats(
      next.parts,
      next.diet,
      next.progression?.bonusStats,
      next.posture ?? 'aquatic',
      nextOrgans
    );
    const synced: CreatureSaveData = {
      ...next,
      appearance: nextAppearance,
      palette: nextPalette,
      internalOrgans: nextOrgans,
      unlockedOrgans: next.unlockedOrgans ?? [],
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

  const applyAppearanceChange = (
    partial: Partial<CreatureAppearance>,
    extraPalette?: Partial<CreatureSaveData['palette']>
  ) => {
    const nextAppearance = normalizeAppearance(
      { ...currentAppearance, ...partial },
      save.palette
    );
    const nextPalette = syncPaletteWithAppearance(
      { ...save.palette, ...extraPalette },
      nextAppearance
    );
    commitSave({
      ...save,
      appearance: nextAppearance,
      palette: nextPalette,
    });
  };

  const handleRandomizeAppearance = () => {
    soundEngine.play('pickup');
    const rnd = randomizeAppearance();
    const nextPalette = syncPaletteWithAppearance(save.palette, rnd);
    commitSave({
      ...save,
      appearance: rnd,
      palette: nextPalette,
    });
  };

  const handleOrganPlacementChange = (organId: InternalOrganId, partial: Partial<OrganPlacement>) => {
    const cur = organPlacements[organId] ?? DEFAULT_ORGAN_PLACEMENTS[organId] ?? { x: 0, y: 0, z: 0 };
    const nextPlacements = normalizeOrganPlacements({
      ...save.organPlacements,
      [organId]: {
        x: partial.x ?? cur.x,
        y: partial.y ?? cur.y,
        z: partial.z ?? cur.z,
      },
    });
    commitSave({
      ...save,
      organPlacements: nextPlacements,
    });
  };

  onPlaceOrganRef.current = (organId: InternalOrganId, placement: OrganPlacement) => {
    soundEngine.play('pickup');
    const curSave = saveRef.current;
    const nextPlacements = normalizeOrganPlacements({
      ...curSave.organPlacements,
      [organId]: placement,
    });
    commitSave({
      ...curSave,
      organPlacements: nextPlacements,
    });
  };

  const handleResetOrganPlacement = (organId: InternalOrganId) => {
    const def = DEFAULT_ORGAN_PLACEMENTS[organId] ?? { x: 0, y: 0, z: 0 };
    soundEngine.play('footstep');
    handleOrganPlacementChange(organId, def);
  };

  const handleSelectPart = (partDef: PartDefinition) => {
    const isUnlocked =
      partDef.unlockedByDefault || save.unlockedParts.includes(partDef.id);
    // Strict era lock: even if a boss dropped the blueprint early, equipping requires the era
    const eraLocked = isPartEraLocked(partDef, save.eraIndex);
    if (eraLocked) return;

    const autoPosture: BodyPosture | undefined =
      partDef.id === 'body_humanoid_upright' && isPostureUnlockedForEra('upright', save.eraIndex)
        ? 'upright'
        : undefined;

    if (partDef.slot === 'special') {
      if (!isUnlocked) {
        if (save.dnaPoints < partDef.dnaCost) return;
        soundEngine.play('dna');
        const nextUnlocked = Array.from(new Set([...save.unlockedParts, partDef.id]));
        const toggled = toggleSpecialPart(save.parts, partDef, save.eraIndex);
        if (toggled.action === 'equipped' || toggled.action === 'replaced') {
          setSelectedSpecialPartId(partDef.id);
        }
        commitSave({
          ...save,
          dnaPoints: save.dnaPoints - partDef.dnaCost,
          unlockedParts: nextUnlocked,
          parts: toggled.parts,
        });
        return;
      }

      const toggled = toggleSpecialPart(save.parts, partDef, save.eraIndex);
      if (toggled.action === 'at_limit') return;
      soundEngine.play(toggled.action === 'unequipped' ? 'footstep' : 'pickup');
      if (toggled.action === 'equipped' || toggled.action === 'replaced') {
        setSelectedSpecialPartId(partDef.id);
      } else if (selectedSpecialPartId === partDef.id) {
        const remaining = toggled.parts.filter((p) => p.slot === 'special');
        setSelectedSpecialPartId(remaining[0]?.partId ?? null);
      }
      commitSave({ ...save, parts: toggled.parts });
      return;
    }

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

  const handleToggleOrgan = (organ: InternalOrganDefinition) => {
    const eraLocked = organ.eraRequired !== undefined && save.eraIndex < organ.eraRequired;
    if (eraLocked) return;

    const isUnlocked = organ.unlockedByDefault || unlockedOrgans.includes(organ.id);
    const isEquipped = equippedOrgans.includes(organ.id);

    if (!isUnlocked) {
      if (save.dnaPoints < organ.dnaCost) return;
      soundEngine.play('dna');
      const nextUnlocked = Array.from(new Set([...unlockedOrgans, organ.id]));
      const canEquipNow = equippedOrgans.length < maxOrgansForEra;
      const nextEquipped = canEquipNow ? [...equippedOrgans, organ.id] : equippedOrgans;
      if (canEquipNow) setSelectedOrganId(organ.id);
      commitSave({
        ...save,
        dnaPoints: save.dnaPoints - organ.dnaCost,
        unlockedOrgans: nextUnlocked,
        internalOrgans: nextEquipped,
      });
      return;
    }

    if (isEquipped) {
      soundEngine.play('footstep');
      const remaining = equippedOrgans.filter((id) => id !== organ.id);
      if (selectedOrganId === organ.id) {
        setSelectedOrganId(remaining[0] ?? null);
      }
      commitSave({
        ...save,
        internalOrgans: remaining,
      });
      return;
    }

    if (equippedOrgans.length >= maxOrgansForEra) return;
    soundEngine.play('pickup');
    setSelectedOrganId(organ.id);
    commitSave({
      ...save,
      internalOrgans: [...equippedOrgans, organ.id],
    });
  };

  const handleRemoveOptionalSlot = (slot: 'wings' | 'special' | 'ears') => {
    soundEngine.play('footstep');
    commitSave({
      ...save,
      parts: save.parts.filter((p) => p.slot !== slot),
    });
  };

  const isMatchingEquippedTarget = (p: EquippedPart, target: EquippedPart) =>
    target.slot === 'special' ? p.slot === 'special' && p.partId === target.partId : p.slot === target.slot;

  const handleAttachmentChange = (att: AttachmentPoint) => {
    if (!equippedInSlot) return;
    soundEngine.play('footstep');
    const nextParts = save.parts.map((p) =>
      isMatchingEquippedTarget(p, equippedInSlot) ? { ...p, attachment: att } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handleScaleChange = (newScale: number) => {
    if (!equippedInSlot) return;
    const nextParts = save.parts.map((p) =>
      isMatchingEquippedTarget(p, equippedInSlot) ? { ...p, scale: newScale } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handlePartMorphChange = (
    field: 'length' | 'width' | 'posY' | 'posZ',
    val: number
  ) => {
    if (!equippedInSlot) return;
    const nextParts = save.parts.map((p) =>
      isMatchingEquippedTarget(p, equippedInSlot) ? { ...p, [field]: val } : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handleResetPartMorph = () => {
    if (!equippedInSlot || !equippedDef) return;
    const nextParts = save.parts.map((p) =>
      isMatchingEquippedTarget(p, equippedInSlot)
        ? { ...p, scale: equippedDef.defaultScale, length: 1, width: 1, posY: 0, posZ: 0 }
        : p
    );
    commitSave({ ...save, parts: nextParts });
  };

  const handlePostureChange = (posture: BodyPosture) => {
    if (!isPostureUnlockedForEra(posture, save.eraIndex)) return;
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
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    let idealTargetY = 1.15;
    let idealDist = 6.8;
    if (rigRef.current) {
      rigRef.current.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rigRef.current.root);
      const boxH = Math.max(1.4, box.max.y - box.min.y);
      const boxW = Math.max(1.2, Math.max(box.max.x - box.min.x, box.max.z - box.min.z));
      idealTargetY = Math.max(0.95, Math.min(2.6, (box.min.y + box.max.y) * 0.52));
      idealDist = Math.min(13.5, Math.max(6.2, Math.max(boxH * 2.25, boxW * 1.5) + 1.6));
    }
    ctrl.target.set(0, idealTargetY, 0);
    const dir = new THREE.Vector3(0.55, 0.28, 0.79).normalize();
    ctrl.object.position.copy(ctrl.target).addScaledVector(dir, idealDist);
    ctrl.update();
  };

  const zoomEditorCamera = (factor: number) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const offset = ctrl.object.position.clone().sub(ctrl.target);
    const curDist = offset.length() || 6.0;
    const nextDist = Math.max(ctrl.minDistance, Math.min(ctrl.maxDistance, curDist * factor));
    offset.normalize().multiplyScalar(nextDist);
    ctrl.object.position.copy(ctrl.target).add(offset);
    ctrl.update();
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

          <div className="flex items-center gap-1 rounded-xl bg-[#0f262b]/92 border border-white/15 p-1 shadow-lg">
            <button
              type="button"
              data-testid="editor-zoom-out"
              onClick={() => zoomEditorCamera(1.25)}
              aria-label="Отдалить камеру"
              title="Отдалить камеру (колёсико вниз)"
              className="rounded-lg p-1.5 text-stone-200 hover:bg-[#193b42] cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="editor-zoom-in"
              onClick={() => zoomEditorCamera(0.8)}
              aria-label="Приблизить камеру"
              title="Приблизить камеру (колёсико вверх)"
              className="rounded-lg p-1.5 text-stone-200 hover:bg-[#193b42] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="editor-zoom-reset"
              onClick={resetCamera}
              aria-label="Показать во весь рост"
              title="Показать во весь рост (сброс камеры)"
              className="rounded-lg p-1.5 text-stone-200 hover:bg-[#193b42] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="editor-toggle-xray"
              onClick={() => setManualOrganXray((v) => !v)}
              aria-label="Рентген внутренних органов (только в редакторе)"
              title="Прозрачная кожа и 3D-органы (только в редакторе, в игре скрыто ради FPS)"
              className={`rounded-lg px-2 py-1 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition ${
                showOrganXray
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-emerald-200 hover:bg-[#193b42]'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Органы 3D</span>
            </button>
          </div>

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
        {/* Body Posture Selector (Progressively Unlocked Across Eras) */}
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
              const unlocked = isPostureUnlockedForEra(opt.id, save.eraIndex);
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!unlocked}
                  title={unlocked ? opt.hint : `${opt.label}: откроется в Эпохе ${opt.minEra}`}
                  data-testid={`posture-${opt.id}`}
                  onClick={() => handlePostureChange(opt.id)}
                  className={`rounded-lg py-1 px-1 text-[9.5px] font-bold flex items-center justify-center gap-0.5 transition truncate ${
                    active
                      ? 'bg-teal-400 text-slate-950 cursor-pointer'
                      : unlocked
                        ? 'bg-white/8 text-stone-200 hover:bg-white/15 cursor-pointer'
                        : 'bg-black/35 text-stone-500 border border-white/5 opacity-70 cursor-not-allowed'
                  }`}
                >
                  {!unlocked && <Lock className="w-2.5 h-2.5 shrink-0 text-rose-300" />}
                  <span className="truncate">{unlocked ? opt.label : `Э${opt.minEra}`}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div role="tablist" aria-label="Слоты тела" className="grid grid-cols-4 gap-1 p-2 border-b border-white/10 bg-[#0b1d21]/90">
          {SLOTS_ORDER.map(({ tab, tabLabel }) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                role="tab"
                type="button"
                data-testid={`editor-tab-${tab}`}
                aria-selected={active}
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer truncate ${
                  active
                    ? tab === 'organs'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {activeTab === 'organs' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-emerald-200 inline-flex items-center gap-1.5">
                  <HeartPulse className="w-4 h-4 text-emerald-400" />
                  Внутренние органы
                </h2>
                <span
                  data-testid="organs-slot-counter"
                  className="font-mono-num text-[11px] font-bold text-emerald-300"
                >
                  {equippedOrgans.length} / {maxOrgansForEra}
                </span>
              </div>
              <p className="text-[10.5px] text-stone-300/90 leading-snug">
                3D-органы видны только в редакторе (в игре скрыты, чтобы не нагружать устройство). Лимит растёт с эпохами: 2 → 3 → 4 → 5.
              </p>

              {/* Editor-only 3D Organ Placement Inspector */}
              {equippedOrgans.length > 0 && activeSelectedOrganId && (() => {
                const selDef = INTERNAL_ORGANS_BY_ID[activeSelectedOrganId];
                const curPos = organPlacements[activeSelectedOrganId] ?? DEFAULT_ORGAN_PLACEMENTS[activeSelectedOrganId] ?? { x: 0, y: 0, z: 0 };
                return (
                  <div
                    data-testid="organ-placement-inspector"
                    className="rounded-xl bg-emerald-950/65 border border-emerald-400/40 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-emerald-200 truncate">
                        Позиция: {selDef?.name ?? activeSelectedOrganId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleResetOrganPlacement(activeSelectedOrganId)}
                        className="text-[10px] text-stone-300 hover:text-white underline cursor-pointer shrink-0"
                      >
                        Сбросить
                      </button>
                    </div>
                    {equippedOrgans.length > 1 && (
                      <div className="flex flex-wrap gap-1">
                        {equippedOrgans.map((oid) => {
                          const d = INTERNAL_ORGANS_BY_ID[oid];
                          const isSel = oid === activeSelectedOrganId;
                          return (
                            <button
                              key={oid}
                              type="button"
                              onClick={() => setSelectedOrganId(oid)}
                              className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer transition ${
                                isSel
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                              }`}
                            >
                              {d?.name ?? oid}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <p className="text-[9.5px] text-teal-200/90">
                      Кликните по телу существа в 3D или двигайте ползунки ниже, чтобы разместить орган.
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <div className="flex justify-between text-[9.5px] text-stone-300">
                          <label htmlFor="organ-pos-x">Бок</label>
                          <span className="font-mono-num text-emerald-300">{Math.round(curPos.x * 100)}</span>
                        </div>
                        <input
                          id="organ-pos-x"
                          data-testid="organ-slider-x"
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={curPos.x}
                          onChange={(e) => handleOrganPlacementChange(activeSelectedOrganId, { x: parseFloat(e.target.value) })}
                          className="evo-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9.5px] text-stone-300">
                          <label htmlFor="organ-pos-y">Высота</label>
                          <span className="font-mono-num text-emerald-300">{Math.round(curPos.y * 100)}</span>
                        </div>
                        <input
                          id="organ-pos-y"
                          data-testid="organ-slider-y"
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={curPos.y}
                          onChange={(e) => handleOrganPlacementChange(activeSelectedOrganId, { y: parseFloat(e.target.value) })}
                          className="evo-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9.5px] text-stone-300">
                          <label htmlFor="organ-pos-z">Вперёд</label>
                          <span className="font-mono-num text-emerald-300">{Math.round(curPos.z * 100)}</span>
                        </div>
                        <input
                          id="organ-pos-z"
                          data-testid="organ-slider-z"
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={curPos.z}
                          onChange={(e) => handleOrganPlacementChange(activeSelectedOrganId, { z: parseFloat(e.target.value) })}
                          className="evo-slider w-full"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2" data-testid="internal-organs-list">
                {INTERNAL_ORGANS_CATALOG.map((organ) => {
                  const eraLocked = organ.eraRequired !== undefined && save.eraIndex < organ.eraRequired;
                  const isUnlocked = organ.unlockedByDefault || unlockedOrgans.includes(organ.id);
                  const isEquipped = equippedOrgans.includes(organ.id);
                  const canAfford = save.dnaPoints >= organ.dnaCost;
                  const slotsFull = !isEquipped && isUnlocked && equippedOrgans.length >= maxOrgansForEra;

                  return (
                    <button
                      key={organ.id}
                      type="button"
                      data-testid={`organ-${organ.id}`}
                      onClick={() => handleToggleOrgan(organ)}
                      disabled={eraLocked || (!isUnlocked && !canAfford) || slotsFull}
                      className={`w-full rounded-xl p-2.5 text-left transition-colors border cursor-pointer ${
                        isEquipped
                          ? 'bg-emerald-950/85 border-emerald-400 text-white'
                          : eraLocked || slotsFull
                            ? 'bg-black/30 border-white/5 text-stone-400 opacity-70 cursor-not-allowed'
                            : isUnlocked
                              ? 'bg-white/5 border-white/10 hover:bg-white/10 text-stone-100'
                              : canAfford
                                ? 'bg-amber-950/60 border-amber-500/45 hover:bg-amber-900/60 text-amber-50'
                                : 'bg-black/25 border-white/5 text-stone-400 opacity-75 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold leading-snug block">{organ.name}</span>
                          {organ.stage1Origin && (
                            <span className="text-[9.5px] font-semibold text-teal-300">
                              Наследие этапа Рыбы
                            </span>
                          )}
                        </div>
                        {eraLocked ? (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-rose-300">
                            <Lock className="w-3 h-3" />
                            Эпоха {organ.eraRequired}
                          </span>
                        ) : !isUnlocked ? (
                          <span className="shrink-0 inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-amber-300">
                            {canAfford ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            {organ.dnaCost} ДНК
                          </span>
                        ) : isEquipped ? (
                          <span className="shrink-0 text-[11px] font-semibold text-emerald-300">
                            Активен
                          </span>
                        ) : slotsFull ? (
                          <span className="shrink-0 text-[10px] text-stone-400">
                            Лимит {maxOrgansForEra}/{maxOrgansForEra}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] text-teal-200/80">
                            Включить
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-stone-300/90 leading-snug">
                        {organ.description}
                      </p>
                      <p className="mt-1 text-[10.5px] font-medium text-emerald-300">
                        {organ.effectSummary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-amber-100">
                  {activePartSlot ? SLOT_LABELS[activePartSlot] : ''}
                </h2>
                <div className="flex items-center gap-2">
                  {activePartSlot === 'special' && (
                    <span
                      data-testid="special-slot-counter"
                      className="font-mono-num text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 rounded px-1.5 py-0.5"
                    >
                      {equippedSpecials.length} / {maxSpecialsForEra}
                    </span>
                  )}
                  {(activePartSlot === 'special' || activePartSlot === 'wings' || activePartSlot === 'ears') &&
                    equippedInSlot && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOptionalSlot(activePartSlot)}
                        className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                      >
                        {activePartSlot === 'special' && equippedSpecials.length > 1 ? 'Снять всё' : 'Снять'}
                      </button>
                    )}
                </div>
              </div>

              {activePartSlot === 'special' && (
                <div className="rounded-xl bg-white/5 border border-white/10 p-2 space-y-1.5">
                  <div className="text-[10.5px] text-stone-300 leading-snug whitespace-nowrap">
                    Слоты:{' '}
                    <span className="text-amber-200 font-semibold">Эп. 0–2: 1</span> ·{' '}
                    <span className="text-amber-200 font-semibold">Эп. 3–4: 2</span> ·{' '}
                    <span className="text-amber-200 font-semibold">Эп. 5–6: 3</span>
                  </div>
                  {equippedSpecials.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {equippedSpecials.map((sp) => {
                        const spDef = PARTS_BY_ID[sp.partId];
                        if (!spDef) return null;
                        const focused = equippedInSlot?.partId === sp.partId;
                        return (
                          <div
                            key={sp.partId}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] border ${
                              focused
                                ? 'bg-teal-900/90 border-amber-400 text-amber-100'
                                : 'bg-white/10 border-white/15 text-stone-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedSpecialPartId(sp.partId)}
                              className="cursor-pointer font-semibold"
                            >
                              {spDef.name}
                            </button>
                            <button
                              type="button"
                              aria-label={`Снять ${spDef.name}`}
                              onClick={() => handleSelectPart(spDef)}
                              className="text-rose-300 hover:text-rose-200 cursor-pointer pl-0.5"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {slotParts.map((part) => {
                  const isUnlocked =
                    part.unlockedByDefault || save.unlockedParts.includes(part.id);
                  const eraLocked = isPartEraLocked(part, save.eraIndex);
                  const isEquipped = save.parts.some((p) => p.partId === part.id);
                  const canAfford = save.dnaPoints >= part.dnaCost;
                  const specialSlotsFull =
                    part.slot === 'special' &&
                    !isEquipped &&
                    isUnlocked &&
                    maxSpecialsForEra >= 2 &&
                    equippedSpecials.length >= maxSpecialsForEra;

                  return (
                    <button
                      key={part.id}
                      type="button"
                      data-testid={`part-${part.id}`}
                      onClick={() => handleSelectPart(part)}
                      disabled={eraLocked || (!isUnlocked && !canAfford) || specialSlotsFull}
                      className={`w-full rounded-xl p-2.5 text-left transition-colors border cursor-pointer ${
                        isEquipped
                          ? 'bg-teal-900/80 border-amber-400 text-white'
                          : eraLocked || specialSlotsFull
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
                            {isUnlocked ? `Трофей · Эпоха ${part.eraRequired}` : `Эпоха ${part.eraRequired}`}
                          </span>
                        ) : !isUnlocked ? (
                          <span className="shrink-0 inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-amber-300">
                            {canAfford ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            {part.dnaCost} ДНК
                          </span>
                        ) : isEquipped ? (
                          <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                            {part.slot === 'special' ? 'Надето (снять)' : 'Установлено'}
                          </span>
                        ) : specialSlotsFull ? (
                          <span className="shrink-0 text-[10px] text-stone-400">
                            Лимит {maxSpecialsForEra}/{maxSpecialsForEra}
                          </span>
                        ) : part.slot === 'special' ? (
                          <span className="shrink-0 text-[10px] text-teal-200/85">
                            Надеть
                          </span>
                        ) : null}
                      </div>
                      {part.guardedByBossName && (
                        <div
                          data-testid={`boss-drop-badge-${part.id}`}
                          className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isUnlocked
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                              : 'bg-rose-500/20 text-amber-200 border border-rose-400/40'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            <HudActionIcon kind="sword" size={11} />
                            Трофей босса: {part.guardedByBossName}
                          </span>
                          {!isUnlocked && <span className="text-amber-300">(бесплатно за победу)</span>}
                        </div>
                      )}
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
            </>
          )}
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
              <span>Поза и руки</span>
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
              <span>Деталь</span>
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
          <div data-testid="appearance-drawer" className="space-y-2.5 max-h-[290px] overflow-y-auto pr-0.5 rounded-xl bg-white/5 border border-white/10 p-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-200 font-semibold">
              <span>Окрас и узор</span>
              <button
                type="button"
                data-testid="randomize-appearance-btn"
                onClick={handleRandomizeAppearance}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-500/20 border border-teal-400/45 px-2 py-1 text-[10px] font-bold text-teal-200 hover:bg-teal-500/35 cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                <span>Случайный окрас</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] text-stone-400">Пресеты:</span>
              <div className="flex items-center gap-1.5">
                {QUICK_PALETTES.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    title={p.name}
                    aria-label={`Палитра: ${p.name}`}
                    onClick={() =>
                      applyAppearanceChange(
                        {
                          primaryColor: p.primary,
                          secondaryColor: p.secondary,
                          patternColor: p.patternColor,
                          pattern: p.pattern,
                        },
                        { eyeIris: p.eyeIris }
                      )
                    }
                    className="w-5 h-5 rounded-full border border-white/60 cursor-pointer hover:scale-110 transition-transform"
                    style={{
                      background: `linear-gradient(135deg, ${p.primary} 48%, ${p.secondary} 48%, ${p.patternColor} 100%)`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[10px] text-stone-300 mb-1">Узор кожи</span>
              <div className="grid grid-cols-3 gap-1" data-testid="appearance-pattern-grid">
                {APPEARANCE_PATTERN_OPTIONS.map((pat) => {
                  const active = normalizeAppearancePattern(currentAppearance.pattern) === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      data-testid={`pattern-${pat.id}`}
                      onClick={() => applyAppearanceChange({ pattern: pat.id })}
                      className={`rounded-md py-1 px-1.5 text-[10px] font-semibold cursor-pointer transition ${
                        active
                          ? pat.id === 'biolum'
                            ? 'bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.45)]'
                            : 'bg-teal-400 text-slate-950'
                          : 'bg-white/8 text-stone-200 hover:bg-white/15'
                      }`}
                    >
                      {pat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col items-center justify-between gap-1 rounded-lg bg-white/6 px-1.5 py-1.5 text-[10px] cursor-pointer border border-white/10">
                <span className="text-stone-200 font-semibold">Основной</span>
                <input
                  type="color"
                  data-testid="color-primary"
                  aria-label="Основной цвет"
                  value={currentAppearance.primaryColor}
                  onChange={(e) => applyAppearanceChange({ primaryColor: e.target.value })}
                  className="w-full h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex flex-col items-center justify-between gap-1 rounded-lg bg-white/6 px-1.5 py-1.5 text-[10px] cursor-pointer border border-white/10">
                <span className="text-stone-200 font-semibold">Вторичный</span>
                <input
                  type="color"
                  data-testid="color-secondary"
                  aria-label="Вторичный цвет"
                  value={currentAppearance.secondaryColor}
                  onChange={(e) => applyAppearanceChange({ secondaryColor: e.target.value })}
                  className="w-full h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex flex-col items-center justify-between gap-1 rounded-lg bg-white/6 px-1.5 py-1.5 text-[10px] cursor-pointer border border-white/10">
                <span className="text-stone-200 font-semibold">Узор</span>
                <input
                  type="color"
                  data-testid="color-pattern"
                  aria-label="Цвет узора"
                  value={currentAppearance.patternColor}
                  onChange={(e) => applyAppearanceChange({ patternColor: e.target.value })}
                  className="w-full h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <div className="pt-1.5 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-stone-300">Глаза и зрачок</span>
                <label className="inline-flex items-center gap-1.5 text-[10px] text-stone-200 cursor-pointer">
                  <span>Радужка</span>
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

        {equippedOrgans.length > 0 && (
          <div
            data-testid="editor-equipped-organs"
            className="rounded-xl bg-[#081a1e]/90 border border-emerald-400/25 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200">
                <HeartPulse className="w-3.5 h-3.5 text-emerald-400" />
                Органы ({equippedOrgans.length}/{maxOrgansForEra})
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('organs')}
                className="text-[10px] text-teal-300 hover:text-teal-200 underline cursor-pointer"
              >
                Изменить
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {equippedOrgans.map((oid) => {
                const def = INTERNAL_ORGANS_BY_ID[oid];
                if (!def) return null;
                return (
                  <span
                    key={oid}
                    title={def.effectSummary}
                    className="rounded-md bg-emerald-950/90 border border-emerald-500/35 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-200"
                  >
                    {def.name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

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
