import {
  importContentPack,
  reconcileLearningState,
  type ContentPack,
  type LearningState,
} from "@study-app/core";

export interface PreparedPackImport {
  readonly pack: ContentPack;
  readonly state: LearningState;
  readonly migrated: boolean;
}

/** 解析新内容包并对已有学习状态执行 reconcile；失败时抛错，不产生半成品。 */
export function preparePackImport(
  currentState: LearningState,
  jsonText: string,
): PreparedPackImport {
  const pack = importContentPack(jsonText);
  const reconciled = reconcileLearningState(pack, currentState);
  return { pack, state: reconciled.state, migrated: reconciled.migrated };
}
