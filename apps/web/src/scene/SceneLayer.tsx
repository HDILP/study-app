import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { TransitionTimeline } from "../transition/timeline";
import { createScene, type SceneController, type SceneFrame, type SceneQuality } from "./createScene";
import { SCENE_STATES, scrimTier, type SceneStateName } from "./states";

export interface SceneLayerProps {
  /** 当前页面对应的场景状态 */
  readonly state: SceneStateName;
  /** 变化时在 revealAt 处亮一下（揭示答案） */
  readonly revealKey?: string | number;
  /** 揭示亮光的位置，视口归一化坐标，y 向下 */
  readonly revealAt?: { readonly x: number; readonly y: number };
  /** 本次路由变化的过渡时间线；页面过渡的镜头补间与页面图层共用它 */
  readonly transition?: TransitionTimeline | null;
  /** 强制退化为 CSS 渐变（验证用） */
  readonly forceFallback?: boolean;
  /** 固定画质档位；默认按帧间隔自动降档 */
  readonly quality?: SceneQuality | "auto";
}

/**
 * 全局场景层：一块画布贯穿所有页面。
 * 画布与遮罩固定铺满视口；内容层是普通 DOM，位移与模糊由页面过渡负责。
 * 没有 WebGL 时退化为 CSS 静态渐变；减少动态效果时画面静止、切换瞬时；页面隐藏时暂停。
 */
export function SceneLayer({
  state,
  revealKey,
  revealAt,
  transition = null,
  forceFallback = false,
  quality = "auto",
}: SceneLayerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const stateRef = useRef(state);
  const revealKeyRef = useRef(revealKey);
  const consumedTransitionRef = useRef<number | null>(null);
  const [fallback, setFallback] = useState(forceFallback);
  const [tier, setTier] = useState<SceneQuality | "css">(forceFallback ? "css" : "full");

  stateRef.current = state;

  useEffect(() => {
    if (forceFallback) {
      setFallback(true);
      setTier("css");
      return;
    }
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    root.dataset.reducedMotion = motionQuery.matches ? "true" : "false";

    let lastScrim = "";
    const onFrame = (frame: SceneFrame) => {
      const scrim = frame.state.scrim.toFixed(3);
      if (scrim !== lastScrim) {
        lastScrim = scrim;
        root.style.setProperty("--scene-scrim", scrim);
      }
    };

    const controller = createScene(canvas, {
      state: stateRef.current,
      reducedMotion: motionQuery.matches,
      quality,
      onFrame,
      onQualityChange: setTier,
      onContextLost: () => setFallback(true),
    });
    controllerRef.current = controller;
    if (!controller) {
      setFallback(true);
      setTier("css");
      return;
    }

    let raf = 0;
    const tick = (now: number) => {
      controller.frame(now);
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (raf === 0) raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    const onMotionChange = (event: MediaQueryListEvent) => {
      root.dataset.reducedMotion = event.matches ? "true" : "false";
      controller.setReducedMotion(event.matches);
    };
    const observer = new ResizeObserver(() => controller.resize());

    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotionChange);
    observer.observe(root);
    if (!document.hidden) start();

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
      observer.disconnect();
      controller.dispose();
      controllerRef.current = null;
    };
  }, [forceFallback, quality]);

  // 状态切换与页面换层必须在同一次提交里起跑：放在 layout effect 里，
  // 不然镜头比页面晚一拍。页面过渡带时间线时用共享的起点、时长与进度函数。
  useLayoutEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const isPageTransition = transition !== null && transition.id !== consumedTransitionRef.current;
    if (isPageTransition) consumedTransitionRef.current = transition.id;
    controller.setState(state, isPageTransition && transition ? { tween: transition } : {});
  }, [state, transition]);

  useEffect(() => {
    if (revealKey === undefined || revealKey === revealKeyRef.current) return;
    revealKeyRef.current = revealKey;
    const at = revealAt ?? { x: 0.5, y: 0.5 };
    controllerRef.current?.pulseReveal(at.x, at.y);
  }, [revealKey, revealAt]);

  const params = SCENE_STATES[state];
  return (
    <div
      className="scene-root"
      ref={rootRef}
      data-state={state}
      data-tier={scrimTier(state)}
      data-quality={fallback ? "css" : tier}
      aria-hidden="true"
    >
      {fallback ? (
        <div
          className="scene-fallback"
          style={
            {
              "--scene-fallback-warm": String(params.warm),
              "--scene-fallback-dim": String(params.dim),
            } as CSSProperties
          }
        />
      ) : (
        <canvas className="scene-canvas" ref={canvasRef} />
      )}
      <div className="scene-scrim" />
    </div>
  );
}
