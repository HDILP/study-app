import { useRef, useState } from "react";
import { SceneLayer } from "./SceneLayer";
import type { SceneQuality } from "./createScene";
import { SCENE_STATE_NAMES, isSceneStateName, type SceneStateName } from "./states";

/**
 * 场景层验证入口：?scene=<状态> 打开，?q=full|lean|plain|still 固定画质，?nogl=1 强制 CSS 降级。
 * 只为看画面与可读性，不属于产品界面。
 */
export function ScenePreview({
  initial,
  quality,
  forceFallback,
}: {
  readonly initial: SceneStateName;
  readonly quality: SceneQuality | "auto";
  readonly forceFallback: boolean;
}) {
  const [state, setState] = useState<SceneStateName>(initial);
  const [revealKey, setRevealKey] = useState(0);
  const contentRef = useRef<HTMLDivElement | null>(null);

  return (
    <>
      <SceneLayer
        state={state}
        revealKey={revealKey}
        contentRef={contentRef}
        quality={quality}
        forceFallback={forceFallback}
      />
      <div className="scene-content scene-preview" ref={contentRef}>
        <div className="scene-preview-bar">
          {SCENE_STATE_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={name === state ? "active" : undefined}
              onClick={() => setState(name)}
            >
              {name}
            </button>
          ))}
          <button type="button" onClick={() => setRevealKey((key) => key + 1)}>
            揭示
          </button>
        </div>
        <h1>噫吁嚱，危乎高哉</h1>
        <p>蜀道之难，难于上青天。蚕丛及鱼凫，开国何茫然。</p>
        <div className="scene-plate">
          <p>衬底上的文字：尔来四万八千岁，不与秦塞通人烟。</p>
        </div>
      </div>
    </>
  );
}

export function readScenePreview(search: string) {
  const params = new URLSearchParams(search);
  if (!params.has("scene")) return null;
  const raw = params.get("scene");
  const initial: SceneStateName = raw && isSceneStateName(raw) ? raw : "start";
  const qualityParam = params.get("q");
  const quality: SceneQuality | "auto" =
    qualityParam === "full" || qualityParam === "lean" || qualityParam === "plain" || qualityParam === "still"
      ? qualityParam
      : "auto";
  return { initial, quality, forceFallback: params.get("nogl") === "1" };
}
