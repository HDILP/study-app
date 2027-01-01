import {
  planProgress,
  type ContentPack,
  type LearningState,
  type PlanProgress,
  type UnitKind,
} from "@study-app/core";
import { formatScopeSummary } from "./scopeSelection";
import type { ResolvedReviewPlan } from "./settings";

export type VocabKindSelection = "all" | "word" | "phrase";

/** 界面上的题型三选一换成计划里的题型子集：都选时不带任何题型。 */
export function unitKindsForVocabKind(value: VocabKindSelection): UnitKind[] | undefined {
  return value === "all" ? undefined : [value];
}

const KIND_LABELS: Readonly<Record<UnitKind, string>> = {
  sentence: "句子",
  annotation: "注释",
  translation: "译文",
  word: "单词",
  phrase: "短语",
  "character-error": "错字",
};

/** 范围的一句话：单元范围 + 题型，计划页与到期复习页共用。 */
export function planScopeText(pack: ContentPack, plan: ResolvedReviewPlan): string {
  const units = formatScopeSummary(pack, plan.units);
  if (plan.unitKinds.length === 0) return units;
  const kinds = plan.unitKinds.map((kind) => KIND_LABELS[kind]).join("、");
  return units === "全部" ? `只复习${kinds}` : `${units} · 只复习${kinds}`;
}

export interface PlanView {
  /** 范围的一句话摘要（含题型） */
  readonly summary: string;
  readonly progress: PlanProgress;
  readonly progressText: string;
  readonly deadlineText: string;
  /** 每天该过几个的文案；未设期限时为 null */
  readonly paceText: string | null;
}

/** 计划里的题型换成界面三选一：只认单词 / 短语，其余按「都选」显示。 */
export function planVocabSelection(unitKinds: readonly string[]): VocabKindSelection {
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
  if (progress.daysLeft !== null && progress.daysLeft < 0) {
    return progress.remaining === 0 ? "期限已过，范围里都过了一遍" : `期限已过，还剩 ${progress.remaining} 个`;
  }
  if (progress.daysLeft === 0) return `期限：${deadline}（今天）`;
  return `期限：${deadline}（还剩 ${progress.daysLeft} 天）`;
}

/** 计划页的视图模型：范围摘要、进度、期限与每天该过几个。 */
export function buildPlanView(
  pack: ContentPack,
  state: LearningState,
  plan: ResolvedReviewPlan,
  now: Date = new Date(),
): PlanView {
  const progress = planProgress(pack, state, plan, now);
  const paceText =
    progress.remaining === 0
      ? "范围里都过了一遍"
      : progress.perDay === null
        ? null
        : `每天该过 ${progress.perDay} 个`;
  return {
    summary: planScopeText(pack, plan),
    progress,
    progressText: `已过 ${progress.covered} / 共 ${progress.total} · 还剩 ${progress.remaining}`,
    deadlineText: deadlineTextFor(plan.deadline, progress),
    paceText,
  };
}
