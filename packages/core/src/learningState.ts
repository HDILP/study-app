import { resolveUnit } from "./contentPack.ts";
import { findCatalogUnit } from "./units.ts";
import type {
  CharacterError,
  ContentPack,
  LearningState,
  Rating,
  ReviewRecord,
  Sentence,
} from "./types.ts";

export class ReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewError";
  }
}

export function createEmptyState(): LearningState {
  return { schema: "study-app/state@1", reviews: [] };
}

export function recordReview(
  pack: ContentPack,
  state: LearningState,
  unitId: string,
  rating: Rating,
  reviewedAt: string | Date,
): LearningState {
  if (rating !== "remember" && rating !== "forgot" && rating !== "wrong") {
    throw new ReviewError(`未知的评分：${String(rating)}`);
  }
  if (!findCatalogUnit(pack, state, unitId)) {
    throw new ReviewError(`找不到复习单元：${unitId}`);
  }
  const date = reviewedAt instanceof Date ? reviewedAt : new Date(reviewedAt);
  if (Number.isNaN(date.getTime())) {
    throw new ReviewError(`无效的时间戳：${String(reviewedAt)}`);
  }
  const record: ReviewRecord = {
    unitId,
    reviewedAt: date.toISOString(),
    rating,
  };
  return {
    ...state,
    schema: state.schema,
    reviews: [...state.reviews, record],
    ...(state.characterErrors !== undefined ? { characterErrors: state.characterErrors } : {}),
  };
}

function toTimestamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ReviewError(`无效的时间戳：${String(value)}`);
  }
  return date.toISOString();
}

function sentenceFor(pack: ContentPack, sentenceUnitId: string): Sentence {
  const unit = resolveUnit(pack, sentenceUnitId);
  if (!unit || unit.kind !== "sentence") {
    throw new ReviewError(`找不到句子复习单元：${sentenceUnitId}`);
  }
  return unit.sentence;
}

function validateCharIndexes(sentence: Sentence, charIndexes: readonly number[]): readonly string[] {
  const characters = Array.from(sentence.text);
  for (const charIndex of charIndexes) {
    if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= characters.length) {
      throw new ReviewError(
        `错字下标越界：${String(charIndex)}（句子共 ${characters.length} 个字）`,
      );
    }
  }
  return characters;
}

function errorKey(sentenceUnitId: string, charIndex: number): string {
  return `${sentenceUnitId}\u0000${charIndex}`;
}

/** 在句子上标记若干字符（重复标记幂等，保留最早的标记时间）；返回新状态，不修改原状态。 */
export function recordCharacterErrors(
  pack: ContentPack,
  state: LearningState,
  sentenceUnitId: string,
  charIndexes: readonly number[],
  markedAt: string | Date,
): LearningState {
  const sentence = sentenceFor(pack, sentenceUnitId);
  const characters = validateCharIndexes(sentence, charIndexes);
  const timestamp = toTimestamp(markedAt);
  const existing = state.characterErrors ?? [];
  const seen = new Set(existing.map((error) => errorKey(error.sentenceUnitId, error.charIndex)));
  const additions: CharacterError[] = [];
  for (const charIndex of charIndexes) {
    const key = errorKey(sentenceUnitId, charIndex);
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push({
      sentenceUnitId,
      charIndex,
      char: characters[charIndex]!,
      markedAt: timestamp,
    });
  }
  if (additions.length === 0) {
    return state;
  }
  return {
    ...state,
    schema: state.schema,
    reviews: state.reviews,
    characterErrors: [...existing, ...additions],
  };
}

/** 取消句子上若干字符的错字标记（幂等）；返回新状态，不修改原状态。 */
export function removeCharacterErrors(
  pack: ContentPack,
  state: LearningState,
  sentenceUnitId: string,
  charIndexes: readonly number[],
): LearningState {
  const sentence = sentenceFor(pack, sentenceUnitId);
  validateCharIndexes(sentence, charIndexes);
  const existing = state.characterErrors;
  if (existing === undefined || existing.length === 0 || charIndexes.length === 0) {
    return state;
  }
  const removeKeys = new Set(charIndexes.map((charIndex) => errorKey(sentenceUnitId, charIndex)));
  const remaining = existing.filter(
    (error) => !removeKeys.has(errorKey(error.sentenceUnitId, error.charIndex)),
  );
  if (remaining.length === existing.length) {
    return state;
  }
  return {
    ...state,
    schema: state.schema,
    reviews: state.reviews,
    characterErrors: remaining,
  };
}
