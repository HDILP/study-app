import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createScene, type SceneController, type SceneFrame, type SceneQuality } from "./createScene";
import { SCENE_STATES, scrimTier, type ContentShift, type SceneStateName } from "./states";

export interface SceneLayerProps {
  /** 当前页面对应的场景状态 */
  readonly state: SceneStateName;
  /** 变化时在 revealAt 处亮一下（揭示答案） */
  readonly revealKey?: string | number;
  /** 揭示亮光的位置，视口归一化坐标，y 向下 */
  readonly revealAt?: { readonly x: number; readonly y: number };
  /** 跟随镜头位移与缩放的内容层 */
  readonly contentRef?: RefObject<HTMLElement | null>;
  /** 强制退化为 CSS 渐变（验证用） */
  readonly forceFallback?: boolean;
  /** 固定画质档位；默认按帧间隔自动降档 */
  readonly quality?: SceneQuality | "auto";
}

const NO_SHIFT: ContentShift = { x: 0, y: 0, scale: 1, blur: 0 };

function isMoving(shift: ContentShift): boolean {
  return shift.x !== 0 || shift.y !== 0 || shift.scale !== 1 || shift.blur !== 0;
}

/**
 * 全局场景层：一块画布贯穿所有页面。
 * 画布与遮罩固定铺满视口，内容层是普通 DOM，通过 CSS 变量随镜头位移与缩放。
 * 没有 WebGL 时退化为 CSS 静态渐变；减少动态效果时画面静止、切换瞬时；页面隐藏时暂停。
 */
export function SceneLayer({
  state,
  revealKey,
  revealAt,
  contentRef,
  forceFallback = false,
  quality = "auto",
}: SceneLayerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const stateRef = useRef(state);
  const revealKeyRef = useRef(revealKey);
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

    let lastShift = "";
    let lastScrim = "";
    let wasMoving = false;
    const onFrame = (frame: SceneFrame) => {
      const scrim = frame.state.scrim.toFixed(3);
      if (scrim !== lastScrim) {
        lastScrim = scrim;
        root.style.setProperty("--scene-scrim", scrim);
      }
      const content = contentRef?.current;
      if (!content) return;
      const moving = isMoving(frame.shift);
      if (!moving && !wasMoving) return;
      wasMoving = moving;
      const key = moving
        ? `${frame.shift.x.toFixed(2)},${frame.shift.y.toFixed(2)},${frame.shift.scale.toFixed(4)},${frame.shift.blur.toFixed(2)}`
        : "";
      if (key === lastShift) return;
      lastShift = key;
      const shift = moving ? frame.shift : NO_SHIFT;
      content.style.setProperty("--scene-shift-x", `${shift.x.toFixed(2)}px`);
      content.style.setProperty("--scene-shift-y", `${shift.y.toFixed(2)}px`);
      content.style.setProperty("--scene-shift-scale", shift.scale.toFixed(4));
      content.style.setProperty("--scene-shift-blur", `${shift.blur.toFixed(2)}px`);
      content.dataset.sceneMoving = moving ? "true" : "false";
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
  }, [forceFallback, quality, contentRef]);

  useEffect(() => {
    controllerRef.current?.setState(state);
  }, [state]);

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
