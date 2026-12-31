import type { LearningState, WalkPosition } from "@study-app/core";

/**
 * 写入某篇作品的推进位置：记「当前展示的复习单元」。
 * 停在同一单元时不重写（返回原状态），免得把时间戳刷新成现在；评分不调用这里。
 */
export function recordWalkPosition(
  state: LearningState,
  workId: string,
  unitId: string,
  now: Date = new Date(),
): LearningState {
  const positions = state.walkPositions ?? [];
  const stored = positions.find((position) => position.workId === workId);
  if (stored !== undefined && stored.unitId === unitId) {
    return state;
  }
  const next: WalkPosition = { workId, unitId, updatedAt: now.toISOString() };
  const rest = positions.filter((position) => position.workId !== workId);
  return { ...state, walkPositions: [...rest, next] };
}
