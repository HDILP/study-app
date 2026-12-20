import { findWork, summarizeWork } from "./contentPack.ts";
import { dueItemFor, enumerateCatalogUnits, sequentialItemsForWork, unitKind } from "./units.ts";
import { DEFAULT_DAILY_CAP, daysUntilExam, desiredRetentionFor, getUnitSchedule } from "./schedule.ts";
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
    if (scope?.unitKinds !== undefined && !scope.unitKinds.includes(unitKind(unit))) {
      return false;
    }
    return true;
  });

  const scheduled = candidates.map((unit) => ({
    unit,
    schedule: getUnitSchedule(pack, state, unit.unitId, {
      now,
      examDate: request.examDate,
    })!,
  }));

  const reviewedDue = scheduled.filter(
    ({ schedule }) => !schedule.isNew && Date.parse(schedule.dueAt) <= nowMs,
  );
  const newUnits = scheduled.filter(({ schedule }) => schedule.isNew);
  const backlog = reviewedDue.length;
  const pausedNew = backlog > dailyCap;

  reviewedDue.sort((a, b) => {
    const aLast = a.schedule.lastReviewedAt ? Date.parse(a.schedule.lastReviewedAt) : 0;
    const bLast = b.schedule.lastReviewedAt ? Date.parse(b.schedule.lastReviewedAt) : 0;
    return aLast - bLast || compareUnitIds(a.unit.unitId, b.unit.unitId);
  });

  const ordered = pausedNew ? reviewedDue : [...reviewedDue, ...newUnits];
  const items = ordered.slice(0, dailyCap).map(({ unit }) => dueItemFor(unit));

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
