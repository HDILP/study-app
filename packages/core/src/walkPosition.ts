import { findWork } from "./contentPack.ts";
import { sequentialItemsForWork } from "./units.ts";
import type { ContentPack, LearningState } from "./types.ts";

function timeOfTimestamp(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * 把某篇作品的推进位置解析成逐篇推进顺序队列里的下标。
 * 位置指向的复习单元在当前内容包里不存在时，退到该作品内仍存在且 updatedAt 最新的位置；
 * 都没有则返回 0（从第一个单元开始）。不修改输入，不抛错。
 */
export function resolveWalkPositionIndex(
  pack: ContentPack,
  state: LearningState,
  workId: string,
): number {
  const work = findWork(pack, workId);
  if (!work) return 0;
  const positions = (state.walkPositions ?? []).filter((position) => position.workId === workId);
  if (positions.length === 0) return 0;
  const indexByUnit = new Map<string, number>();
  sequentialItemsForWork(pack, state, work).forEach((item, index) => {
    indexByUnit.set(item.unitId, index);
  });
  let bestIndex: number | undefined;
  let bestTime = Number.NEGATIVE_INFINITY;
  for (const position of positions) {
    const index = indexByUnit.get(position.unitId);
    if (index === undefined) continue;
    const time = timeOfTimestamp(position.updatedAt);
    if (bestIndex === undefined || time > bestTime) {
      bestIndex = index;
      bestTime = time;
    }
  }
  return bestIndex ?? 0;
}
