import {
  planProgress,
  type ContentPack,
  type LearningState,
  type PlanProgress,
} from "@study-app/core";
import { unitKindsForVocabKind, type VocabKindSelection } from "./dueQueue";
import { scopeSummaryText } from "./dueReviewView";
import type { ResolvedReviewPlan } from "./settings";

export interface PlanView {
  /** 范围的一句话摘要（含英语题型） */
  readonly summary: string;
  readonly progress: PlanProgress;
  readonly progressText: string;
  readonly deadlineText: string;
  /** 每日配额文案；未设期限或已过完时为 null */
  readonly paceText: string | null;
}

/** 计划里的题型选择映射回界面三选一：只认单词 / 短语，其余按「都选」处理。 */
export function vocabKindForPlan(unitKinds: readonly string[]): VocabKindSelection {
  const [only] = unitKinds;
  return unitKinds.length === 1 && (only === "word" || only === "phrase") ? only : "all";
}

export function planWithUnits(
  plan: ResolvedReviewPlan,
  units: readonly string[],
): ResolvedReviewPlan {
  return { ...plan, units: [...units] };
}

export function planWithVocabKind(
  plan: ResolvedReviewPlan,
  value: VocabKindSelection,
): ResolvedReviewPlan {
  return { ...plan, unitKinds: unitKindsForVocabKind(value) ?? [] };
}

export function planWithDeadline(
  plan: ResolvedReviewPlan,
  deadline: string | null,
): ResolvedReviewPlan {
  return { ...plan, deadline };
}

function deadlineTextFor(deadline: string | null, progress: PlanProgress): string {
  if (deadline === null) return "未设期限";
  if (progress.overdue) {
    return `期限已过（${deadline}），还剩 ${progress.remaining} 个`;
  }
  if (progress.daysLeft === 0) return `期限：${deadline}（今天）`;
  return `期限：${deadline}（还剩 ${progress.daysLeft} 天）`;
}

/** 计划页与起始页今日卡共用的视图模型：范围摘要、进度、期限与每日配额。 */
export function buildPlanView(
  pack: ContentPack,
  state: LearningState,
  plan: ResolvedReviewPlan,
  now: Date = new Date(),
): PlanView {
  const progress = planProgress(pack, state, plan, now);
  const summary = scopeSummaryText(pack, plan.units, vocabKindForPlan(plan.unitKinds));
  const paceText =
    progress.remaining === 0
      ? "范围里都过了一遍"
      : progress.perDay === null
        ? null
        : `每天该过 ${progress.perDay} 个`;
  return {
    summary,
    progress,
    progressText: `已过 ${progress.covered} / 共 ${progress.total} · 还剩 ${progress.remaining}`,
    deadlineText: deadlineTextFor(plan.deadline, progress),
    paceText,
  };
}
