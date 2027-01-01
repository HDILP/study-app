import {
  buildReviewQueue,
  planReviewScope,
  type ContentPack,
  type DueQueueRequest,
  type LearningState,
  type ReviewQueue,
} from "@study-app/core";
import type { ResolvedReviewPlan, ResolvedStudySettings } from "./settings";

/** 到期队列：范围与英语题型都从计划来，队列口径与计划页的进度同出一源。 */
export function buildDueQueue(
  pack: ContentPack,
  state: LearningState,
  settings: ResolvedStudySettings,
  plan: ResolvedReviewPlan,
  now: Date = new Date(),
): ReviewQueue & { mode: "due" } {
  const scope = planReviewScope(plan);
  const request: DueQueueRequest = {
    now,
    examDate: settings.examDate,
    dailyCap: settings.dailyCap,
    ...(scope !== undefined ? { scope } : {}),
  };
  return buildReviewQueue(pack, state, request) as ReviewQueue & { mode: "due" };
}
