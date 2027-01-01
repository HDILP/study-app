import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Route } from "../route";
import { motionBlur } from "./blur";
import {
  REST,
  isLayerDone,
  layerFrame,
  planLayers,
  type LayerFrame,
  type LayerMotion,
  type LayerPlan,
  type LayerSnapshot,
  type LayerVisual,
} from "./layers";

interface Pending {
  readonly plan: LayerPlan;
  /** 这次换层是不是路由变化引起的：只有路由变化才把滚动位置归到顶部 */
  readonly routeChanged: boolean;
}
import type { TransitionTimeline } from "./timeline";

export interface PageTransitionStageProps {
  readonly route: Route;
  /** 路由的 href：同一路由不重复过渡 */
  readonly routeKey: string;
  /** 本次路由变化的时间线：与场景镜头共用，页面过渡在提交时给它盖章 */
  readonly transition?: TransitionTimeline | null;
  readonly renderPage: (route: Route) => ReactNode;
}

const LEAVING_FILTER_ID = "page-transition-blur-leaving";
const ENTERING_FILTER_ID = "page-transition-blur-entering";
/**
 * 参与过渡的两页：停掉挂载时自带的 rise 动画，由过渡独占 opacity / transform。
 * 标记只加不删：摘掉后 animation 从 none 变回 rise 会重新播一遍。
 */
const NO_MOUNT_ANIMATION_CLASS = "page-layer-static";

type Velocity = { readonly x: number; readonly y: number };

function applyVisual(el: HTMLElement, visual: LayerVisual): void {
  el.style.transform = `translate3d(${visual.x.toFixed(2)}px, ${visual.y.toFixed(2)}px, 0)`;
  el.style.opacity = visual.opacity.toFixed(3);
}

function clearLayerEffects(el: HTMLElement): void {
  el.style.transform = "";
  el.style.opacity = "";
  el.style.filter = "";
  el.style.willChange = "";
}

/** 给一层挂方向性模糊：速度为 0（过渡两端）或半径太小就摘掉滤镜。 */
function applyBlur(
  el: HTMLElement,
  fe: SVGFEGaussianBlurElement | null,
  filterId: string,
  velocity: Velocity,
): void {
  const blur = motionBlur(velocity.x, velocity.y);
  if (fe === null || blur === null) {
    if (el.style.filter !== "") el.style.filter = "";
    return;
  }
  fe.setAttribute("stdDeviation", `${blur.sx.toFixed(2)} ${blur.sy.toFixed(2)}`);
  const next = `url(#${filterId})`;
  if (el.style.filter !== next) el.style.filter = next;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function snapshotOf(layer: LayerMotion, visual: LayerVisual): LayerSnapshot {
  return { id: layer.id, key: layer.key, route: layer.route, visual };
}

/**
 * 页面过渡舞台：路由变化时旧页退场、新页进场，两页同时在场并交叉淡化，
 * 整页沿镜头行进的反方向滑一小段，位移最快时带方向性动态模糊。
 *
 * 只在路由变化时过渡；页面内的状态变化（揭示答案、下一句、抽屉）不碰。
 * 过渡中途再切页立刻打断、从当前状态重新出发，更早的退场页快速淡出，最多三页同时在场。
 * 减少动态效果时瞬时切换、不加模糊；没有 WebGL 时照常（纯 DOM）。
 */
export function PageTransitionStage({
  route,
  routeKey,
  transition = null,
  renderPage,
}: PageTransitionStageProps) {
  const reducedMotion = useReducedMotion();
  const [layers, setLayers] = useState<readonly LayerMotion[]>(
    () => planLayers([], { key: routeKey, route }).layers,
  );
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const transitionRef = useRef(transition);
  transitionRef.current = transition;
  const elementsRef = useRef(new Map<number, HTMLDivElement>());
  const scrollersRef = useRef(new Map<number, HTMLDivElement>());
  /** 各层最近一帧写进 DOM 的视觉值：打断时从它接着走 */
  const visualsRef = useRef(new Map<number, LayerVisual>());
  const rafRef = useRef(0);
  /** 当前这组图层是为哪个路由、哪种动态效果设置的 */
  const [plannedFor, setPlannedFor] = useState(() => ({ key: routeKey, reducedMotion }));
  const pendingRef = useRef<Pending | null>(null);
  const frozenScrollRef = useRef(0);
  const leavingBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const enteringBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);

  function stopAnimation(): void {
    if (rafRef.current !== 0) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }

  useEffect(() => () => stopAnimation(), []);

  // 路由变化，或减少动态效果中途打开：在渲染期就换图层（不等 passive effect），
  // 否则被打断的页会从零重播。减少动态效果下只留新页在原位，提交时把半途的位移与滤镜收干净。
  const routeChanged = plannedFor.key !== routeKey;
  if (routeChanged || plannedFor.reducedMotion !== reducedMotion) {
    setPlannedFor({ key: routeKey, reducedMotion });
    const snapshots = layersRef.current.map((layer) =>
      snapshotOf(layer, visualsRef.current.get(layer.id) ?? REST),
    );
    const plan = planLayers(snapshots, { key: routeKey, route }, { reducedMotion });
    // 旧页此刻的滚动位置：DOM 还没改，读到的是它真实的偏移
    frozenScrollRef.current = typeof window === "undefined" ? 0 : window.scrollY;
    pendingRef.current = { plan, routeChanged };
    if (!plan.animated) visualsRef.current.clear();
    setLayers(plan.layers);
  }

  // 提交后开跑：旧页冻结在原滚动位置退场，新页从顶部开始。
  useLayoutEffect(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    stopAnimation();
    for (const el of elementsRef.current.values()) clearLayerEffects(el);
    visualsRef.current.clear();
    if (pending === null) return;
    const { plan } = pending;
    if (pending.routeChanged) window.scrollTo(0, 0);
    if (!plan.animated) return;

    const entering = plan.layers[plan.layers.length - 1];
    if (entering === undefined || elementsRef.current.get(entering.id) === undefined) {
      // 找不到图层（例如连续两次切页挤进同一次提交）：直接落到新页，不留半途状态
      setLayers((prev) => (prev === plan.layers ? plan.layers.slice(-1) : prev));
      return;
    }

    const startedAt = performance.now();
    // 场景镜头与页面图层共用这条时间线：同一次提交里盖章，同一个进度函数
    const timeline = transitionRef.current;
    if (timeline !== null) timeline.startedAt = startedAt;

    // 刚离开的页此前在文档流里：把它冻结成停在原滚动位置的一层
    const leaving = plan.layers.find((layer) => layer.role === "leaving");
    const leavingScroller = leaving === undefined ? undefined : scrollersRef.current.get(leaving.id);
    if (leavingScroller !== undefined) {
      leavingScroller.style.transform = `translateY(${-frozenScrollRef.current}px)`;
    }

    // 快速淡出的页只改透明度、不位移，不挂模糊
    const blurOf = (layer: LayerMotion) =>
      layer.role === "leaving"
        ? { fe: leavingBlurRef.current, id: LEAVING_FILTER_ID }
        : layer.role === "entering"
          ? { fe: enteringBlurRef.current, id: ENTERING_FILTER_ID }
          : { fe: null, id: "" };
    const applyFrame = (layer: LayerMotion, el: HTMLElement, frame: LayerFrame) => {
      applyVisual(el, frame.visual);
      const blur = blurOf(layer);
      applyBlur(el, blur.fe, blur.id, frame.velocity);
    };

    for (const layer of plan.layers) {
      const el = elementsRef.current.get(layer.id);
      if (el === undefined) continue;
      el.classList.add(NO_MOUNT_ANIMATION_CLASS);
      // 各层隔离成合成层：滤镜只重绘这几层，不牵连整页；过渡结束就摘掉
      el.style.willChange = "transform, opacity, filter";
      const frame = layerFrame(layer, 0);
      applyFrame(layer, el, frame);
      visualsRef.current.set(layer.id, frame.visual);
    }

    const tick = (now: number) => {
      rafRef.current = 0;
      const elapsed = now - startedAt;
      let done = true;
      for (const layer of plan.layers) {
        const el = elementsRef.current.get(layer.id);
        if (el === undefined) continue;
        const frame = layerFrame(layer, elapsed);
        applyFrame(layer, el, frame);
        visualsRef.current.set(layer.id, frame.visual);
        if (!isLayerDone(layer, elapsed)) done = false;
      }
      if (done) {
        // 两页各归其位：摘掉滤镜与 will-change，只留新页，没有任何残留
        for (const layer of plan.layers) {
          const el = elementsRef.current.get(layer.id);
          if (el !== undefined) clearLayerEffects(el);
        }
        visualsRef.current.clear();
        // 只有这次过渡的图层还在场时才收尾：被更新的过渡取代后，这条迟到的更新不能再动新图层
        setLayers((prev) => (prev === plan.layers ? prev.filter((layer) => layer.id === entering.id) : prev));
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [layers]);

  return (
    <>
      {/* 方向性模糊用的内联滤镜：退场页与进场页各一个，各写各的半径 */}
      <svg
        className="page-transition-filters"
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
      >
        <filter
          id={LEAVING_FILTER_ID}
          x="-3%"
          y="-3%"
          width="106%"
          height="106%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur ref={leavingBlurRef} stdDeviation="0 0" />
        </filter>
        <filter
          id={ENTERING_FILTER_ID}
          x="-3%"
          y="-3%"
          width="106%"
          height="106%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur ref={enteringBlurRef} stdDeviation="0 0" />
        </filter>
      </svg>
      <div className="app-root page-stage">
        {layers.map((layer) => (
          <div
            key={layer.id}
            className={`page-layer page-layer-${layer.role}`}
            ref={(el) => {
              if (el) elementsRef.current.set(layer.id, el);
              else elementsRef.current.delete(layer.id);
            }}
            aria-hidden={layer.role === "entering" ? undefined : true}
            inert={layer.role === "entering" ? undefined : true}
          >
            <div
              className="page-layer-scroll"
              ref={(el) => {
                if (el) scrollersRef.current.set(layer.id, el);
                else scrollersRef.current.delete(layer.id);
              }}
            >
              {renderPage(layer.route)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
