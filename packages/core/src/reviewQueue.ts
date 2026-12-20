import { findWork, summarizeWork } from "./contentPack.ts";
import { dueItemFor, enumerateCatalogUnits, sequentialItemsForWork } from "./units.ts";
import {
  DEFAULT_DAILY_CAP,
  daysUntilExam,
  desiredRetentionFor,
  scheduleCatalogUnits,
} from "./schedule.ts";
import type {
  ContentPack,
  DueQueueRequest,
  LearningState,
  ReviewQueue,
  ReviewQueueRequest,
  SequentialQueueRequest,
  WorkSummary,
} from "./types.ts";

export class ReviewQueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewQueueError";
  }
}

function isSequentialRequest(
  request: ReviewQueueRequest | undefined,
): request is SequentialQueueRequest {
  return request !== undefined && "workId" in request && typeof request.workId === "string";
}

function toNowDate(value: string | Date | undefined): Date {
  const date = value === undefined ? new Date() : value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ReviewQueueError(`无效的时间：${String(value)}`);
  }
  return date;
}

function compareUnitIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function buildDueQueue(
  pack: ContentPack,
  state: LearningState,
  request: DueQueueRequest,
): ReviewQueue {
  const now = toNowDate(request.now);
  const nowMs = now.getTime();
  const desiredRetention = desiredRetentionFor(now, request.examDate);
  const days = daysUntilExam(now, request.examDate);
  const requestedCap = request.dailyCap ?? DEFAULT_DAILY_CAP;
  if (!Number.isFinite(requestedCap)) {
    throw new ReviewQueueError(`无效的每日上限：${String(request.dailyCap)}`);
  }
  const dailyCap = Math.max(0, Math.floor(requestedCap));
  const scope = request.scope;

  const candidates = enumerateCatalogUnits(pack, state).filter((unit) => {
    if (scope?.books !== undefined && !scope.books.includes(unit.work.book)) return false;
    if (
      scope?.units !== undefined &&
      !scope.units.includes(`${unit.work.book}/${unit.work.unit}`)
    ) {
      return false;
    }
    if (scope?.unitKinds !== undefined && !scope.unitKinds.includes(unit.kind)) {
      return false;
    }
    return true;
  });

  // 每日上限按 UTC 日计算：先统计当前范围内今日已复习过的不同单元数，
  // 剩余额度 = max(0, dailyCap - 今日已复习不同单元数)；今日已复习过的单元不再入队，
  // 避免同日学习步协议让同一单元无限补位。
  const todayUtc = now.toISOString().slice(0, 10);
  const candidateIds = new Set(candidates.map((unit) => unit.unitId));
  const reviewedToday = new Set<string>();
  for (const record of state.reviews) {
    if (!candidateIds.has(record.unitId) || reviewedToday.has(record.unitId)) continue;
    const reviewedTime = Date.parse(record.reviewedAt);
    if (Number.isNaN(reviewedTime)) continue;
    if (new Date(reviewedTime).toISOString().slice(0, 10) === todayUtc) {
      reviewedToday.add(record.unitId);
    }
  }
  const remainingQuota = Math.max(0, dailyCap - reviewedToday.size);

  const schedules = scheduleCatalogUnits(candidates, state, {
    now,
    examDate: request.examDate,
  });
  const scheduled = candidates.map((unit) => ({
    unit,
    schedule: schedules.get(unit.unitId)!,
  }));

  const reviewedDue = scheduled.filter(
    ({ schedule, unit }) =>
      !reviewedToday.has(unit.unitId) && !schedule.isNew && Date.parse(schedule.dueAt) <= nowMs,
  );
  const newUnits = scheduled.filter(
    ({ schedule, unit }) => !reviewedToday.has(unit.unitId) && schedule.isNew,
  );
  const backlog = scheduled.filter(
    ({ schedule }) => !schedule.isNew && Date.parse(schedule.dueAt) <= nowMs,
  ).length;
  const pausedNew = backlog > dailyCap;

  reviewedDue.sort((a, b) => {
    const aLast = a.schedule.lastReviewedAt ? Date.parse(a.schedule.lastReviewedAt) : 0;
    const bLast = b.schedule.lastReviewedAt ? Date.parse(b.schedule.lastReviewedAt) : 0;
    return aLast - bLast || compareUnitIds(a.unit.unitId, b.unit.unitId);
  });

  const ordered = pausedNew ? reviewedDue : [...reviewedDue, ...newUnits];
  const items = ordered.slice(0, remainingQuota).map(({ unit }) => dueItemFor(unit));

  return {
    mode: "due",
    items,
    backlog,
    desiredRetention,
    daysUntilExam: days,
    pausedNew,
  };
}

export function buildReviewQueue(
  pack: ContentPack,
  state: LearningState,
  request: SequentialQueueRequest,
): ReviewQueue & { mode: "sequential"; work: WorkSummary };
export function buildReviewQueue(
  pack: ContentPack,
  state: LearningState,
  request?: DueQueueRequest,
): ReviewQueue & { mode: "due" };
export function buildReviewQueue(
  pack: ContentPack,
  state: LearningState,
  request?: ReviewQueueRequest,
): ReviewQueue;
export function buildReviewQueue(
  pack: ContentPack,
  state: LearningState,
  request: ReviewQueueRequest = {},
): ReviewQueue {
  if (isSequentialRequest(request)) {
    const work = findWork(pack, request.workId);
    if (!work) {
      throw new ReviewQueueError(`找不到作品：${request.workId}`);
    }
    return {
      mode: "sequential",
      work: summarizeWork(pack, work),
      items: sequentialItemsForWork(pack, state, work),
    };
  }

  return buildDueQueue(pack, state, request as DueQueueRequest);
}
