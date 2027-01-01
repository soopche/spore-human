import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EyeIrisStyle, SkinPattern } from '../core/dnaContract';

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function isMobileOrTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const touchPoints = (navigator?.maxTouchPoints ?? 0) > 0;
    const narrow = Math.min(window.innerWidth || 1280, window.innerHeight || 720) <= 920;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
    return mobileUa || (coarse && touchPoints) || (touchPoints && narrow);
  } catch {
    return false;
  }
}

export function createStandardRenderer(
  container: HTMLElement,
  isSoftwareGl: boolean
): THREE.WebGLRenderer {
  const isMobile = isMobileOrTouchDevice();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl && !isMobile,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.25 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}

export function applyStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.45;
  pmremGenerator.dispose();
  return envTex;
}

export interface PacedLoopHandle {
  stop: () => void;
}

export function startPacedLoop(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  onTick: (dt: number, elapsed: number) => void,
  opts?: { getFpsCap?: () => number }
): PacedLoopHandle {
  let stopped = false;
  let rafId = 0;
  let timerId = 0;
  let lastTickTime = performance.now();
  let elapsed = 0;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      timerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (stopped) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);
  };

  const tick = () => {
    if (stopped) return;
    const now = performance.now();
    const fpsCap = opts?.getFpsCap ? opts.getFpsCap() : 0;
    if (!isSoftwareGl && fpsCap > 0) {
      const minMs = 1000 / fpsCap;
      if (now - lastTickTime < minMs * 0.92) {
        rafId = requestAnimationFrame(tick);
        return;
      }
    }
    const rawDt = (now - lastTickTime) / 1000;
    lastTickTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    elapsed += dt;

    onTick(dt, elapsed);

    if (stopped) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  rafId = requestAnimationFrame(tick);

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    },
  };
}

export interface OnDemandRendererHandle {
  requestRender: () => void;
  dispose: () => void;
}

export function createOnDemandRenderer(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  onRenderFrame: () => void
): OnDemandRendererHandle {
  let disposed = false;
  let renderBusy = false;
  let renderDirty = false;
  let rafId = 0;
  let timerId = 0;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      timerId = window.setTimeout(cb, 50);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 55);
      }
    };
    timerId = window.setTimeout(poll, 5);
  };

  const requestRender = () => {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    rafId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      onRenderFrame();
      const done = () => {
        if (disposed) return;
        renderBusy = false;
        if (renderDirty) requestRender();
      };
      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    });
  };

  return {
    requestRender,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    },
  };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface CachedCreatureSkinTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture | null;
  cacheKey: string;
}

const MAX_SKIN_TEXTURE_CACHE = 112;
const skinTextureCache = new Map<string, CachedCreatureSkinTextures>();

export function buildSkinTextureCacheKey(
  primaryHex: string,
  secondaryHex: string,
  patternColorHex: string,
  pattern: SkinPattern
): string {
  return `${primaryHex.toLowerCase()}_${secondaryHex.toLowerCase()}_${patternColorHex.toLowerCase()}_${pattern}`;
}

export function clearUnusedCreatureSkinTextureCache(): void {
  for (const entry of skinTextureCache.values()) {
    entry.map.dispose();
    entry.bumpMap.dispose();
    entry.emissiveMap?.dispose();
  }
  skinTextureCache.clear();
}

/**
 * Lightweight 256x256 Procedural Creature Skin Texture generator with LRU caching
 * keyed by `${primaryColor}_${secondaryColor}_${patternColor}_${pattern}` so GPU memory never leaks.
 * Supports solid, spots, stripes, gradient, biolum (with real emissiveMap), plus legacy scales/camo/tribal.
 */
export function getCachedCreatureSkinTextures(
  primaryHex: string,
  secondaryHex: string,
  patternColorHex: string,
  pattern: SkinPattern = 'solid',
  maxAnisotropy = 4
): CachedCreatureSkinTextures {
  const safePrimary = primaryHex || '#e25628';
  const safeSecondary = secondaryHex || '#c8421f';
  const safePatternColor = patternColorHex || safeSecondary;
  const cacheKey = buildSkinTextureCacheKey(safePrimary, safeSecondary, safePatternColor, pattern);

  const cached = skinTextureCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    skinTextureCache.delete(cacheKey);
    skinTextureCache.set(cacheKey, cached);
    return cached;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  let emissiveCanvas: HTMLCanvasElement | null = null;
  let eCtx: CanvasRenderingContext2D | null = null;
  if (pattern === 'biolum') {
    emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = size;
    emissiveCanvas.height = size;
    eCtx = emissiveCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);
  }

  // Base coat with natural dorsal-to-belly countershading gradient
  if (pattern === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, safePrimary);
    grad.addColorStop(0.42, safePrimary);
    grad.addColorStop(0.76, safeSecondary);
    grad.addColorStop(1.0, safeSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, safePrimary);
    grad.addColorStop(0.68, safePrimary);
    grad.addColorStop(0.88, safeSecondary);
    grad.addColorStop(1.0, safeSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle darkened dorsal spine band & pale soft belly countershading for 3D readability
    const dorsalShade = ctx.createLinearGradient(0, 0, 0, size * 0.24);
    dorsalShade.addColorStop(0, 'rgba(10, 14, 24, 0.22)');
    dorsalShade.addColorStop(1, 'rgba(10, 14, 24, 0)');
    ctx.fillStyle = dorsalShade;
    ctx.fillRect(0, 0, size, size * 0.24);

    const bellySoft = ctx.createLinearGradient(0, size * 0.72, 0, size);
    bellySoft.addColorStop(0, 'rgba(255, 248, 232, 0)');
    bellySoft.addColorStop(1, 'rgba(255, 248, 232, 0.26)');
    ctx.fillStyle = bellySoft;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);
  }

  const rand = seededRandom(4217 + pattern.length * 131);

  // Subtle organic skin mottling (keeps silhouettes dimensional, never flat plastic)
  for (let i = 0; i < 28; i++) {
    const x = rand() * size;
    const y = rand() * size * 0.72;
    const r = 10 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(255, 240, 210, 0.16)');
    g.addColorStop(1, 'rgba(255, 240, 210, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pattern layer
  if (pattern === 'solid') {
    // Soft dorsal sheen highlight for volumetric solid coat
    const sheen = ctx.createLinearGradient(0, 0, 0, size * 0.45);
    sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size * 0.45);
  } else if (pattern === 'gradient') {
    // Subtle iridescent dorsal shimmer band in patternColor
    const shimmer = ctx.createLinearGradient(0, size * 0.14, 0, size * 0.56);
    shimmer.addColorStop(0, 'rgba(0,0,0,0)');
    shimmer.addColorStop(0.5, safePatternColor);
    shimmer.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = shimmer;
    ctx.fillRect(0, size * 0.14, size, size * 0.42);
    ctx.globalAlpha = 1;
  } else if (pattern === 'spots') {
    for (let i = 0; i < 62; i++) {
      const x = rand() * size;
      const y = 8 + rand() * (size * 0.66);
      const rx = 4.5 + rand() * 11;
      const ry = rx * (0.72 + rand() * 0.48);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = safePatternColor;
      ctx.globalAlpha = 0.78 + rand() * 0.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rx > 8) {
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.2, -ry * 0.2, rx * 0.4, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (pattern === 'stripes') {
    ctx.fillStyle = safePatternColor;
    for (let s = 0; s < 10; s++) {
      const sx = (s / 10) * size;
      ctx.globalAlpha = 0.84;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.bezierCurveTo(sx + 18, size * 0.26, sx - 12, size * 0.52, sx + 8, size * 0.78);
      ctx.lineTo(sx - 7, size * 0.78);
      ctx.bezierCurveTo(sx - 25, size * 0.52, sx + 4, size * 0.26, sx - 13, 0);
      ctx.closePath();
      ctx.fill();
    }
  } else if (pattern === 'biolum') {
    // Deepen base slightly so bioluminescent nodes pop strongly both day and night
    ctx.fillStyle = 'rgba(6, 12, 24, 0.22)';
    ctx.fillRect(0, 0, size, size * 0.76);

    for (let i = 0; i < 52; i++) {
      const x = rand() * size;
      const y = 8 + rand() * (size * 0.68);
      const r = 5.5 + rand() * 12;

      const g = ctx.createRadialGradient(x, y, 0.8, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.32, safePatternColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.94;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      if (eCtx) {
        const eg = eCtx.createRadialGradient(x, y, 0.8, x, y, r * 1.15);
        eg.addColorStop(0, '#ffffff');
        eg.addColorStop(0.42, safePatternColor);
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        eCtx.fillStyle = eg;
        eCtx.beginPath();
        eCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
        eCtx.fill();
      }
    }
  } else if (pattern === 'scales') {
    const step = 20;
    for (let row = 0; row < 11; row++) {
      const y = row * 16;
      const off = (row % 2) * (step / 2);
      for (let col = -1; col < 15; col++) {
        const x = col * step + off;
        ctx.fillStyle = safePatternColor;
        ctx.globalAlpha = 0.48 + (row % 3) * 0.1;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  } else if (pattern === 'camo') {
    for (let i = 0; i < 28; i++) {
      const x = rand() * size;
      const y = rand() * size * 0.75;
      const rx = 14 + rand() * 26;
      const ry = 9 + rand() * 18;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = i % 3 === 0 ? safeSecondary : safePatternColor;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (pattern === 'tribal') {
    ctx.strokeStyle = safePatternColor;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.85;
    for (let row = 0; row < 5; row++) {
      const y = 26 + row * 34;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        ctx.lineTo(x, y + (x % 48 === 0 ? -10 : 10));
      }
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(16 + i * 16, 18 + (i % 3) * 52, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Lightweight 128x128 organic pore/scale bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 128;
  bumpCanvas.height = 128;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 128);
  if (pattern === 'scales') {
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 2;
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 10; col++) {
        bCtx.beginPath();
        bCtx.arc(col * 14 + (row % 2) * 7, row * 11, 7, 0, Math.PI);
        bCtx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 140; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const r = 1.5 + rand() * 3.2;
      bCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.34)' : 'rgba(50,50,50,0.28)';
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  let emissiveMap: THREE.CanvasTexture | null = null;
  if (emissiveCanvas) {
    emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
    emissiveMap.anisotropy = Math.min(8, maxAnisotropy);
  }

  const entry: CachedCreatureSkinTextures = {
    map,
    bumpMap,
    emissiveMap,
    cacheKey,
  };

  // LRU eviction: dispose oldest unused textures to prevent GPU memory leaks
  if (skinTextureCache.size >= MAX_SKIN_TEXTURE_CACHE) {
    const oldestKey = skinTextureCache.keys().next().value;
    if (oldestKey) {
      const evicted = skinTextureCache.get(oldestKey);
      skinTextureCache.delete(oldestKey);
      if (evicted) {
        evicted.map.dispose();
        evicted.bumpMap.dispose();
        evicted.emissiveMap?.dispose();
      }
    }
  }
  skinTextureCache.set(cacheKey, entry);
  return entry;
}

export function createCreatureSkinTexture(
  primaryHex: string,
  secondaryHex: string,
  bellyOrPatternHex: string,
  pattern: SkinPattern = 'spots',
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture | null } {
  const cached = getCachedCreatureSkinTextures(
    primaryHex,
    secondaryHex,
    secondaryHex || bellyOrPatternHex,
    pattern,
    maxAnisotropy
  );
  return { map: cached.map, bumpMap: cached.bumpMap, emissiveMap: cached.emissiveMap };
}

export function createSpottedSkinTexture(
  primaryHex: string,
  secondaryHex: string,
  bellyHex: string,
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  return createCreatureSkinTexture(primaryHex, secondaryHex, bellyHex, 'spots', maxAnisotropy);
}

/**
 * Rich procedural Eye Iris Texture (round, cat slit, glowing neon, or ringed iris).
 */
export function createEyeIrisTexture(
  irisHex: string,
  style: EyeIrisStyle = 'round',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Radial iris base
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
  grad.addColorStop(0, style === 'glow' ? '#ffffff' : irisHex);
  grad.addColorStop(0.55, irisHex);
  grad.addColorStop(0.88, '#1a1110');
  grad.addColorStop(1.0, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Radial fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 36; i++) {
    ctx.rotate((Math.PI * 2) / 36);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(54, 0);
    ctx.stroke();
  }
  ctx.restore();

  if (style === 'ringed') {
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pupil shape
  ctx.fillStyle = '#09090c';
  if (style === 'slit') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 9, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'glow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy specular catchlight
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 14, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 12, cy + 12, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

const eyeIrisTextureCache = new Map<string, THREE.CanvasTexture>();

export function getCachedEyeIrisTexture(
  irisHex: string,
  style: EyeIrisStyle = 'round',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `${irisHex.toLowerCase()}_${style}`;
  const existing = eyeIrisTextureCache.get(key);
  if (existing) return existing;
  const tex = createEyeIrisTexture(irisHex, style, maxAnisotropy);
  eyeIrisTextureCache.set(key, tex);
  return tex;
}

/**
 * Procedural Carved Castle Ashlar Masonry Texture (color + bump) for fortified settlements.
 */
export function createCastleStoneTexture(
  baseHex = '#8d949e',
  mortarHex = '#4b525c',
  mossHex = '#4f7a3e'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRandom(7731);
  const baseCol = new THREE.Color(baseHex);
  const tmpCol = new THREE.Color();
  const rows = 8;
  const rowH = size / rows;

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 2;
      const by = r * rowH + 2;
      const bw = colW - 4;
      const bh = rowH - 4;

      const shade = 0.84 + rand() * 0.3;
      tmpCol.copy(baseCol).multiplyScalar(shade);
      ctx.fillStyle = `#${tmpCol.getHexString()}`;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle bevel highlight & shadow on stone edge
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(bx, by + bh - 3, bw, 3);

      // Chisel speckles
      for (let s = 0; s < 10; s++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(bx + rand() * bw, by + rand() * bh, 3 + rand() * 5, 2 + rand() * 4);
      }

      // Bump height per stone block
      const bVal = Math.floor(175 + rand() * 55);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }

  // Subtle moss patches near bottom courses
  for (let m = 0; m < 18; m++) {
    const mx = rand() * size;
    const my = size * 0.58 + rand() * size * 0.42;
    const mr = 6 + rand() * 14;
    const g = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    g.addColorStop(0, mossHex);
    g.addColorStop(1, 'rgba(79,122,62,0)');
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Procedural Timber Plank Texture (palisades, gates, ships, piers, huts).
 */
export function createWoodPlankTexture(
  baseHex = '#7c5132',
  darkHex = '#482c18'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRandom(5519);
  const planks = 6;
  const pw = size / planks;

  for (let p = 0; p < planks; p++) {
    const px = p * pw;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, 0, pw, size);

    // Wood grain streaks
    for (let g = 0; g < 16; g++) {
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(40,20,8,0.22)' : 'rgba(255,220,175,0.12)';
      ctx.lineWidth = 1 + rand() * 2;
      const gx = px + 3 + rand() * (pw - 6);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + (rand() - 0.5) * 6, size * 0.35, gx + (rand() - 0.5) * 6, size * 0.7, gx, size);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = darkHex;
    ctx.fillRect(px, 0, 3, size);
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(px, 0, 3, size);

    // Iron studs near top/bottom
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(px + pw * 0.5, 22, 3.5, 0, Math.PI * 2);
    ctx.arc(px + pw * 0.5, size - 22, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Procedural Terracotta / Slate Roof Shingle Texture.
 */
export function createRoofTileTexture(baseHex = '#a8462c'): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const baseCol = new THREE.Color(baseHex);
  const tmpCol = new THREE.Color();
  const rand = seededRandom(8841);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tx = c * cw + off;
      const ty = r * rh;
      tmpCol.copy(baseCol).multiplyScalar(0.82 + rand() * 0.34);
      ctx.fillStyle = `#${tmpCol.getHexString()}`;
      ctx.beginPath();
      ctx.roundRect(tx + 1, ty + 1, cw - 2, rh - 2, [0, 0, 8, 8]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      bCtx.fillStyle = '#d4d4d4';
      bCtx.beginPath();
      bCtx.roundRect(tx + 2, ty + 2, cw - 4, rh - 4, [0, 0, 7, 7]);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Procedural Era 5 Sci-Fi Ceramic & Energy Conduit Panel Texture.
 */
export function createSciFiPanelTexture(
  baseHex = '#cbd5e1',
  glowHex = '#38bdf8'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 4;

  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    ctx.strokeRect(p + 3, 3, 58, 122);
    ctx.strokeRect(p + 3, 131, 58, 122);
    bCtx.strokeRect(p + 3, 3, 58, 122);
    bCtx.strokeRect(p + 3, 131, 58, 122);
  }

  // Glowing tech conduit line
  ctx.fillStyle = glowHex;
  ctx.fillRect(0, 124, size, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(0, 126, size, 2);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

export function createGroundDetailTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRandom(9911);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.4;
    const v = Math.floor(90 + rand() * 75);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  return tex;
}

export function createWaterRippleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7e7e7e';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const nx = (x / size) * Math.PI * 4;
      const ny = (y / size) * Math.PI * 4;
      const wave =
        Math.sin(nx * 2 + Math.cos(ny)) * 0.45 +
        Math.cos(ny * 3 - Math.sin(nx * 1.5)) * 0.35 +
        Math.sin((nx + ny) * 2) * 0.2;
      const lum = Math.floor(128 + wave * 64);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(18, 28, 30, 0.58)');
  grad.addColorStop(0.55, 'rgba(18, 28, 30, 0.28)');
  grad.addColorStop(1, 'rgba(18, 28, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
