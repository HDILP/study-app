import {
  checkClockSkew,
  mergeLearningStates,
  parseLearningState,
  reconcileLearningState,
  type ContentPack,
  type LearningState,
  type StudySettings,
} from "@study-app/core";

export type StateImportOutcome =
  | { ok: true; state: LearningState; settings?: StudySettings; warning?: string }
  | { ok: false; error: string }
  | { ok: false; needsConfirmation: true; warning: string };

/**
 * 导入学习状态文本：解析 → 若已有内容包先 reconcile（失败中止，不静默合并）→
 * 时钟校验（含 exportedAt 双向偏离）→ 与当前状态合并。
 */
export function importLearningStateText(
  pack: ContentPack | null,
  currentState: LearningState,
  jsonText: string,
  now: Date = new Date(),
  options: { confirmSkew?: boolean } = {},
): StateImportOutcome {
  try {
    const parsed = parseLearningState(jsonText);
    const importedState = pack
      ? reconcileLearningState(pack, parsed.state).state
      : parsed.state;
    const skew = checkClockSkew(importedState.reviews, now, {
      exportedAt: parsed.exportedAt,
    });
    if (skew.skewed && !options.confirmSkew) {
      return {
        ok: false,
        needsConfirmation: true,
        warning:
          skew.message ??
          "导入文件的时间与本机时间相差较大，设备时钟可能不准确，请先校正设备时钟。",
      };
    }
    const merged = mergeLearningStates(currentState, importedState);
    const settingsField = parsed.settings !== undefined ? { settings: parsed.settings } : {};
    return skew.skewed
      ? {
          ok: true,
          state: merged,
          ...settingsField,
          warning: "已按你的确认导入，请检查设备时钟是否准确。",
        }
      : { ok: true, state: merged, ...settingsField };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "导入学习状态失败",
    };
  }
}
