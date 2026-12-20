import {
  recordCharacterErrors,
  removeCharacterErrors,
  resolveUnit,
  type ContentPack,
  type LearningState,
} from "@study-app/core";

export function isCharacterMarked(
  state: LearningState,
  sentenceUnitId: string,
  charIndex: number,
): boolean {
  return (state.characterErrors ?? []).some(
    (error) => error.sentenceUnitId === sentenceUnitId && error.charIndex === charIndex,
  );
}

/** 答案视图对应的可标记句子：只有句子复习单元本身可以标记错字。 */
export function sentenceUnitIdForItem(pack: ContentPack, itemUnitId: string): string | null {
  const unit = resolveUnit(pack, itemUnitId);
  return unit?.kind === "sentence" ? unit.unitId : null;
}

/** 点击一次切换该字的错字标记：未标记则标记，已标记则取消。 */
export function toggleCharacterError(
  pack: ContentPack,
  state: LearningState,
  sentenceUnitId: string,
  charIndex: number,
  markedAt: string | Date,
): LearningState {
  if (isCharacterMarked(state, sentenceUnitId, charIndex)) {
    return removeCharacterErrors(pack, state, sentenceUnitId, [charIndex]);
  }
  return recordCharacterErrors(pack, state, sentenceUnitId, [charIndex], markedAt);
}
