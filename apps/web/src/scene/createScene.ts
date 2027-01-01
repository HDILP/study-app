import {
  HalfFloatType,
  type IUniform,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { BLUR_FRAG, COMPOSITE_FRAG, SCENE_FRAG, THRESHOLD_FRAG, VERT } from "./shaders";
import {
  SCENE_STATES,
  SCENE_DEFAULT_TWEEN_MS,
  blendSceneStates,
  easeInOutCubic,
  type SceneState,
  type SceneStateName,
} from "./states";

/**
 * 画质档位。auto 时按帧间隔逐级降档，只降不升：
 * full → lean（降场景分辨率）→ plain（关辉光）→ still（冻结时间，只在变化时重绘）。
 */
export type SceneQuality = "full" | "lean" | "plain" | "still";

export interface SceneFrame {
  /** 当前（可能正在补间中的）场景参数 */
  readonly state: SceneState;
  readonly quality: SceneQuality;
}

/**
 * 一次场景补间的时间线：起点、时长与进度函数都由外部给。
 * 页面过渡传入共享的时间线，镜头与页面图层才是同一个动作。
 */
export interface SceneTween {
  /** 起点（毫秒，与 requestAnimationFrame 时间戳同一基准）；null 表示还没盖章 */
  startedAt: number | null;
  readonly durationMs: number;
  readonly progress: (k: number) => number;
}

export interface CreateSceneOptions {
  readonly state?: SceneStateName;
  /** 减少动态效果：时间冻结、切换瞬时、不做揭示亮光 */
  readonly reducedMotion?: boolean;
  readonly quality?: SceneQuality | "auto";
  /** 起始时间（秒）：让首屏不是 t=0 的空场 */
  readonly time?: number;
  readonly onFrame?: (frame: SceneFrame) => void;
  readonly onQualityChange?: (quality: SceneQuality) => void;
  readonly onContextLost?: () => void;
}

export interface SceneController {
  /** 切到新状态并补间；tween 缺省时用默认时长与缓动（非页面过渡的状态切换） */
  setState(name: SceneStateName, options?: { instant?: boolean; tween?: SceneTween }): void;
  /** 在视口归一化坐标（0..1，y 向下）处亮一下，用于揭示答案 */
  pulseReveal(x: number, y: number): void;
  setReducedMotion(reduced: boolean): void;
  /** 推进并渲染一帧；now 为 requestAnimationFrame 时间戳 */
  frame(now: number): void;
  resize(): void;
  dispose(): void;
  readonly state: SceneState;
  readonly quality: SceneQuality;
  /** 最近一帧的渲染耗时（毫秒），仅作诊断 */
  readonly frameMs: number;
  readonly tweening: boolean;
}

const QUALITY_ORDER: readonly SceneQuality[] = ["full", "lean", "plain", "still"];

const QUALITY: Readonly<Record<SceneQuality, { sceneScale: number; bloom: boolean; maxPixelRatio: number }>> = {
  full: { sceneScale: 0.5, bloom: true, maxPixelRatio: 2 },
  lean: { sceneScale: 0.35, bloom: true, maxPixelRatio: 1.5 },
  plain: { sceneScale: 0.25, bloom: false, maxPixelRatio: 1 },
  still: { sceneScale: 0.5, bloom: true, maxPixelRatio: 2 },
};

const REVEAL_RISE_MS = 140;
const REVEAL_FALL_MS = 1100;
/** 帧间隔中位数超过这个值（约 28 帧/秒以下）就降一档；30Hz 屏不会误降 */
const SLOW_FRAME_MS = 36;
const SAMPLE_WINDOW = 40;
const WARMUP_FRAMES = 20;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return k * k * (3 - 2 * k);
}

/** 创建场景控制器。WebGL 不可用时返回 null，由调用方退化为 CSS 渐变。 */
export function createScene(canvas: HTMLCanvasElement, options: CreateSceneOptions = {}): SceneController | null {
  // 先自己探测上下文再交给 three：没有 WebGL 时 three 会打一条控制台错误，直接返回 null 更干净。
  const attrs: WebGLContextAttributes = {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  };
  let context: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  try {
    context =
      (canvas.getContext("webgl2", attrs) as WebGL2RenderingContext | null) ??
      (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);
  } catch {
    context = null;
  }
  if (!context) return null;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      context,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.autoClear = false;

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry);
  mesh.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(mesh);

  const material = (fragmentShader: string, uniforms: Record<string, IUniform>) =>
    new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

  const uScene = {
    uRes: { value: new Vector2(2, 2) },
    uTime: { value: 0 },
    uAurora: { value: 1 },
    uSide: { value: 0 },
    uTrails: { value: 1 },
    uStars: { value: 1 },
    uWarm: { value: 0 },
    uDim: { value: 0 },
    uZoom: { value: 1 },
    uCam: { value: new Vector2() },
    uPole: { value: new Vector2(0.3, 0.78) },
    uPx: { value: 0.002 },
    uWide: { value: 0 },
  };
  const uThresh = {
    uTex: { value: null as Texture | null },
    uTexel: { value: new Vector2() },
    uThreshold: { value: 0.22 },
    uKnee: { value: 0.45 },
  };
  const uBlur = { uTex: { value: null as Texture | null }, uDir: { value: new Vector2() } };
  const uComp = {
    uScene: { value: null as Texture | null },
    uBloom1: { value: null as Texture | null },
    uBloom2: { value: null as Texture | null },
    uRes: { value: new Vector2(2, 2) },
    uTime: { value: 0 },
    uGrain: { value: 0.045 },
    uVignette: { value: 0.55 },
    uReveal: { value: 0 },
    uRevealPos: { value: new Vector2(0.5, 0.5) },
    uBloom: { value: 0.55 },
    uExposure: { value: 1.0 },
  };

  const sceneMat = material(SCENE_FRAG, uScene);
  const threshMat = material(THRESHOLD_FRAG, uThresh);
  const blurMat = material(BLUR_FRAG, uBlur);
  const compMat = material(COMPOSITE_FRAG, uComp);

  // 浮点渲染目标在少数设备上不可用，退回 8 位：只是没有高光余量，画面结构不变。
  const canFloat =
    renderer.capabilities.isWebGL2 &&
    (renderer.extensions.has("EXT_color_buffer_float") ||
      renderer.extensions.has("EXT_color_buffer_half_float"));
  const target = () =>
    new WebGLRenderTarget(2, 2, {
      type: canFloat ? HalfFloatType : UnsignedByteType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

  const rtScene = target();
  const rtB1 = target();
  const rtB1t = target();
  const rtB2 = target();
  const rtB2t = target();

  const auto = (options.quality ?? "auto") === "auto";
  let quality: SceneQuality = auto ? "full" : (options.quality as SceneQuality);
  let reducedMotion = options.reducedMotion ?? false;

  let targetName: SceneStateName = options.state ?? "start";
  let current: SceneState = SCENE_STATES[targetName];
  let from: SceneState | null = null;
  let to: SceneState | null = null;
  let tween: SceneTween | null = null;
  let time = options.time ?? 42;
  let revealStart = -1;
  let reveal = 0;
  let lastNow: number | null = null;
  let frameMs = 0;
  let dirty = true;
  let disposed = false;

  const samples: number[] = [];
  let warmup = WARMUP_FRAMES;

  function pass(mat: ShaderMaterial, rt: WebGLRenderTarget | null) {
    mesh.material = mat;
    renderer.setRenderTarget(rt);
    renderer.render(quadScene, camera);
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const tier = QUALITY[quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.maxPixelRatio));
    renderer.setSize(width, height, false);
    const dpr = renderer.getPixelRatio();
    const fullW = Math.max(2, Math.round(width * dpr));
    const fullH = Math.max(2, Math.round(height * dpr));
    const sceneW = Math.max(2, Math.round(fullW * tier.sceneScale));
    const sceneH = Math.max(2, Math.round(fullH * tier.sceneScale));
    rtScene.setSize(sceneW, sceneH);
    rtB1.setSize(Math.max(2, sceneW >> 1), Math.max(2, sceneH >> 1));
    rtB1t.setSize(Math.max(2, sceneW >> 1), Math.max(2, sceneH >> 1));
    rtB2.setSize(Math.max(2, sceneW >> 2), Math.max(2, sceneH >> 2));
    rtB2t.setSize(Math.max(2, sceneW >> 2), Math.max(2, sceneH >> 2));
    uScene.uRes.value.set(sceneW, sceneH);
    uScene.uWide.value = smoothstep(1.15, 2.1, fullW / fullH);
    uComp.uRes.value.set(fullW, fullH);
    uComp.uBloom.value = tier.bloom ? 0.55 : 0;
    dirty = true;
  }

  function applyQuality(next: SceneQuality) {
    if (next === quality) return;
    quality = next;
    samples.length = 0;
    warmup = WARMUP_FRAMES;
    resize();
    options.onQualityChange?.(next);
  }

  function measure(dtMs: number) {
    if (!auto || quality === "still" || reducedMotion) return;
    if (warmup > 0) {
      warmup -= 1;
      return;
    }
    samples.push(dtMs);
    if (samples.length < SAMPLE_WINDOW) return;
    const sorted = [...samples].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1] ?? 0;
    samples.length = 0;
    if (median > SLOW_FRAME_MS) {
      const index = QUALITY_ORDER.indexOf(quality);
      const next = QUALITY_ORDER[index + 1];
      if (next) applyQuality(next);
    }
  }

  function setState(
    name: SceneStateName,
    stateOptions: { instant?: boolean; tween?: SceneTween } = {},
  ) {
    if (name === targetName) return;
    targetName = name;
    const next = SCENE_STATES[name];
    if (stateOptions.instant || reducedMotion) {
      current = next;
      from = null;
      to = null;
      tween = null;
      dirty = true;
      return;
    }
    from = current;
    to = next;
    tween = stateOptions.tween ?? {
      startedAt: performance.now(),
      durationMs: SCENE_DEFAULT_TWEEN_MS,
      progress: easeInOutCubic,
    };
    dirty = true;
  }

  function pulseReveal(x: number, y: number) {
    if (reducedMotion) return;
    uComp.uRevealPos.value.set(x, 1 - y);
    revealStart = performance.now();
    dirty = true;
  }

  function setReducedMotion(reduced: boolean) {
    if (reduced === reducedMotion) return;
    reducedMotion = reduced;
    if (reduced) {
      // 立刻落到目标状态，不留半途的镜头
      if (to) current = to;
      from = null;
      to = null;
      tween = null;
      revealStart = -1;
      reveal = 0;
    }
    samples.length = 0;
    warmup = WARMUP_FRAMES;
    dirty = true;
  }

  function revealAt(now: number): number {
    if (revealStart < 0) return 0;
    const elapsed = now - revealStart;
    if (elapsed < REVEAL_RISE_MS) return Math.max(0, elapsed) / REVEAL_RISE_MS;
    const fall = (elapsed - REVEAL_RISE_MS) / REVEAL_FALL_MS;
    if (fall >= 1) {
      revealStart = -1;
      return 0;
    }
    return Math.pow(1 - fall, 2.2);
  }

  function render(now: number) {
    const started = performance.now();
    uScene.uTime.value = time;
    uScene.uAurora.value = current.aurora;
    uScene.uSide.value = current.side;
    uScene.uTrails.value = current.trails;
    uScene.uStars.value = current.stars;
    uScene.uWarm.value = current.warm;
    uScene.uDim.value = current.dim;
    uScene.uZoom.value = current.zoom;
    uScene.uCam.value.set(current.cam[0], current.cam[1]);
    uScene.uPx.value = 1 / (uScene.uRes.value.y * current.zoom);

    pass(sceneMat, rtScene);

    if (QUALITY[quality].bloom) {
      uThresh.uTex.value = rtScene.texture;
      uThresh.uTexel.value.set(1 / rtScene.width, 1 / rtScene.height);
      uThresh.uThreshold.value = 0.22;
      pass(threshMat, rtB1);
      uBlur.uTex.value = rtB1.texture;
      uBlur.uDir.value.set(1 / rtB1.width, 0);
      pass(blurMat, rtB1t);
      uBlur.uTex.value = rtB1t.texture;
      uBlur.uDir.value.set(0, 1 / rtB1.height);
      pass(blurMat, rtB1);

      uThresh.uTex.value = rtB1.texture;
      uThresh.uTexel.value.set(1 / rtB1.width, 1 / rtB1.height);
      uThresh.uThreshold.value = 0;
      pass(threshMat, rtB2);
      uBlur.uTex.value = rtB2.texture;
      uBlur.uDir.value.set(1 / rtB2.width, 0);
      pass(blurMat, rtB2t);
      uBlur.uTex.value = rtB2t.texture;
      uBlur.uDir.value.set(0, 1 / rtB2.height);
      pass(blurMat, rtB2);
    }

    uComp.uScene.value = rtScene.texture;
    uComp.uBloom1.value = rtB1.texture;
    uComp.uBloom2.value = rtB2.texture;
    uComp.uTime.value = time;
    reveal = revealAt(now);
    uComp.uReveal.value = reveal;
    pass(compMat, null);

    frameMs = performance.now() - started;
  }

  function frame(now: number) {
    if (disposed) return;
    const dtMs = lastNow === null ? 1000 / 60 : now - lastNow;
    lastNow = now;

    if (to && from && tween) {
      // 页面过渡没盖章时（过渡没跑）自己盖，避免镜头停在起点
      if (tween.startedAt === null) tween.startedAt = now;
      const k = (now - tween.startedAt) / tween.durationMs;
      if (k >= 1) {
        current = to;
        from = null;
        to = null;
        tween = null;
      } else {
        current = blendSceneStates(from, to, tween.progress(k));
      }
      dirty = true;
    }

    const frozen = reducedMotion || quality === "still";
    if (!frozen) {
      time += Math.min(dtMs, 100) / 1000;
      if (dtMs > 0 && dtMs < 250) measure(dtMs);
    }

    const animating = !frozen || to !== null || revealStart >= 0;
    if (dirty || animating) {
      render(now);
      dirty = false;
    }

    options.onFrame?.({ state: current, quality });
  }

  function handleContextLost(event: Event) {
    event.preventDefault();
    options.onContextLost?.();
  }

  canvas.addEventListener("webglcontextlost", handleContextLost);
  resize();

  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener("webglcontextlost", handleContextLost);
    geometry.dispose();
    sceneMat.dispose();
    threshMat.dispose();
    blurMat.dispose();
    compMat.dispose();
    rtScene.dispose();
    rtB1.dispose();
    rtB1t.dispose();
    rtB2.dispose();
    rtB2t.dispose();
    renderer.dispose();
  }

  return {
    setState,
    pulseReveal,
    setReducedMotion,
    frame,
    resize,
    dispose,
    get state() {
      return current;
    },
    get quality() {
      return quality;
    },
    get frameMs() {
      return frameMs;
    },
    get tweening() {
      return to !== null;
    },
  };
}
