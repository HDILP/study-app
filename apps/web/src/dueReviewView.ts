import type { ContentPack } from "@study-app/core";
import type { VocabKindSelection } from "./dueQueue";
import { formatScopeSummary } from "./scopeSelection";
import type { SceneStateName } from "./scene/states";

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface RectLike {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface RevealPoint {
  readonly x: number;
  readonly y: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

/** 把答案元素在视口里的矩形换算成 SceneLayer 的揭示坐标：中心点，视口归一化，y 向下。 */
export function revealPoint(rect: RectLike, viewport: ViewportSize): RevealPoint {
  if (viewport.width <= 0 || viewport.height <= 0) return { x: 0.5, y: 0.5 };
  return {
    x: clamp01((rect.left + rect.width / 2) / viewport.width),
    y: clamp01((rect.top + rect.height / 2) / viewport.height),
  };
}

/** 复习页的场景状态：未揭示用最暗的 review，揭示答案时用 revealed 亮一下。 */
export function reviewSceneState(revealed: boolean): SceneStateName {
  return revealed ? "revealed" : "review";
}

/** 范围抽屉上的一句话摘要：范围 + 英语题型。 */
export function scopeSummaryText(
  pack: ContentPack,
  selectedUnits: readonly string[],
  vocabKind: VocabKindSelection,
): string {
  const units = formatScopeSummary(pack, selectedUnits);
  const vocab =
    vocabKind === "word" ? "只复习单词" : vocabKind === "phrase" ? "只复习短语" : null;
  if (vocab === null) return units;
  return units === "全部" ? vocab : `${units} · ${vocab}`;
}
