import { findCatalogUnit } from "./units.ts";
import type { ContentPack, LearningState, Rating, ReviewRecord } from "./types.ts";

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
