import type { Rating, ReviewItem } from "@study-app/core";

export interface WalkAnswered {
  readonly item: ReviewItem;
  readonly index: number;
  readonly rating: Rating;
}

export interface WalkView {
  readonly shownIndex: number;
  readonly item: ReviewItem;
  readonly rating: Rating | null;
}

/**
 * 逐篇推进当前展示的条目：评分后固定使用评分时的条目快照，
 * 避免 state 更新导致队列重算把提示从当前条目翻转成别的条目（例如第 3 次复习的译文提示）。
 */
export function resolveWalkView(
  items: readonly ReviewItem[],
  index: number,
  answered: WalkAnswered | null,
): WalkView {
  if (answered) {
    return { shownIndex: answered.index, item: answered.item, rating: answered.rating };
  }
  const shownIndex = Math.min(index, items.length - 1);
  return { shownIndex, item: items[shownIndex]!, rating: null };
}
