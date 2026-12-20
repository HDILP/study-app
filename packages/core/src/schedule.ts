import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating } from "ts-fsrs";
import { normalizeExamDate, parseExamDateParts } from "./examDate.ts";
import { findCatalogUnit, enumerateCatalogUnits } from "./units.ts";
import type {
  ContentPack,
  LearningState,
  Rating,
  ReviewRecord,
  ScheduleOptions,
  UnitSchedule,
} from "./types.ts";

export const DEFAULT_DAILY_CAP = 100;
export const DEFAULT_DESIRED_RETENTION = 0.9;
const EXAM_DESIRED_RETENTION = 0.97;
const EXAM_INTENSITY_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

type Scheduler = ReturnType<typeof fsrs>;

function toDate(value: string | Date, field = "时间"): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`无效的${field}：${String(value)}`);
  }
  return date;
}

/** 距考试天数：examDate 按 UTC 零点解析，Math.ceil((exam - now)/天)；未设置返回 null；考完为负。 */
export function daysUntilExam(now: string | Date, examDate?: string | null): number | null {
  const normalized = normalizeExamDate(examDate);
  if (normalized === null) return null;
  const parts = parseExamDateParts(normalized)!;
  const examUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  const nowDate = toDate(now);
  const days = Math.ceil((examUtc - nowDate.getTime()) / MS_PER_DAY);
  // 归一化 -0，保证返回 +0
  return days === 0 ? 0 : days;
}

/** 目标留存率：默认 0.9；设了 examDate 且距考试 0..30 天时线性上调到考试日 0.97；考试结束后回落到 0.9。保留 2 位小数。 */
export function desiredRetentionFor(now: string | Date, examDate?: string | null): number {
  const days = daysUntilExam(now, examDate);
  if (days === null || days < 0 || days > EXAM_INTENSITY_DAYS) {
    return DEFAULT_DESIRED_RETENTION;
  }
  const raw =
    DEFAULT_DESIRED_RETENTION +
    (EXAM_DESIRED_RETENTION - DEFAULT_DESIRED_RETENTION) *
      ((EXAM_INTENSITY_DAYS - days) / EXAM_INTENSITY_DAYS);
  return Math.round(raw * 100) / 100;
}

function gradeForRating(rating: Rating): FsrsRating.Good | FsrsRating.Again {
  switch (rating) {
    case "remember":
      return FsrsRating.Good;
    case "forgot":
    case "wrong":
      return FsrsRating.Again;
    default:
      throw new Error(`未知的评分：${String(rating)}`);
  }
}

interface TimedReview {
  readonly record: ReviewRecord;
  readonly time: number;
  readonly index: number;
}

function compareTimedReviews(a: TimedReview, b: TimedReview): number {
  return a.time - b.time || a.index - b.index;
}

/** 按 reviewedAt 升序（稳定）排列该单元的复习记录。 */
function sortedReviewsFor(state: LearningState, unitId: string): TimedReview[] {
  const reviews: TimedReview[] = [];
  state.reviews.forEach((record, index) => {
    if (record.unitId !== unitId) return;
    const time = toDate(record.reviewedAt, "复习时间").getTime();
    reviews.push({ record, time, index });
  });
  reviews.sort(compareTimedReviews);
  return reviews;
}

/** 一次性按 unitId 预分组全部复习记录，避免每个单元都扫描全量记录。 */
function groupReviewsByUnit(state: LearningState): Map<string, TimedReview[]> {
  const grouped = new Map<string, TimedReview[]>();
  state.reviews.forEach((record, index) => {
    const time = toDate(record.reviewedAt, "复习时间").getTime();
    const item: TimedReview = { record, time, index };
    const list = grouped.get(record.unitId);
    if (list) {
      list.push(item);
    } else {
      grouped.set(record.unitId, [item]);
    }
  });
  for (const list of grouped.values()) {
    list.sort(compareTimedReviews);
  }
  return grouped;
}

function createScheduler(now: Date, examDate?: string | null): Scheduler {
  return fsrs(generatorParameters({ request_retention: desiredRetentionFor(now, examDate) }));
}

function scheduleFromReviews(
  unitId: string,
  reviews: readonly TimedReview[] | undefined,
  now: Date,
  scheduler: Scheduler,
): UnitSchedule {
  if (reviews === undefined || reviews.length === 0) {
    return {
      unitId,
      dueAt: now.toISOString(),
      lastReviewedAt: null,
      reviewCount: 0,
      isNew: true,
    };
  }
  let card = createEmptyCard(new Date(reviews[0]!.time));
  for (const review of reviews) {
    card = scheduler.next(card, new Date(review.time), gradeForRating(review.record.rating)).card;
  }
  const last = reviews[reviews.length - 1]!;
  return {
    unitId,
    dueAt: card.due.toISOString(),
    lastReviewedAt: new Date(last.time).toISOString(),
    reviewCount: reviews.length,
    isNew: false,
  };
}

export function getUnitSchedule(
  pack: ContentPack,
  state: LearningState,
  unitId: string,
  options: ScheduleOptions = {},
): UnitSchedule | undefined {
  if (!findCatalogUnit(pack, state, unitId)) {
    return undefined;
  }
  const now = toDate(options.now ?? new Date());
  return scheduleFromReviews(
    unitId,
    sortedReviewsFor(state, unitId),
    now,
    createScheduler(now, options.examDate),
  );
}

/** 为给定单元一次性重放调度：共享 FSRS 实例、预分组复习记录；按 unitId 返回映射。 */
export function scheduleCatalogUnits(
  units: readonly { readonly unitId: string }[],
  state: LearningState,
  options: ScheduleOptions = {},
): Map<string, UnitSchedule> {
  const now = toDate(options.now ?? new Date());
  const scheduler = createScheduler(now, options.examDate);
  const reviewsByUnit = groupReviewsByUnit(state);
  const schedules = new Map<string, UnitSchedule>();
  for (const unit of units) {
    if (schedules.has(unit.unitId)) continue;
    schedules.set(
      unit.unitId,
      scheduleFromReviews(unit.unitId, reviewsByUnit.get(unit.unitId), now, scheduler),
    );
  }
  return schedules;
}

export function listSchedules(
  pack: ContentPack,
  state: LearningState,
  options: ScheduleOptions = {},
): UnitSchedule[] {
  const units = enumerateCatalogUnits(pack, state);
  const schedules = scheduleCatalogUnits(units, state, options);
  return units.map((unit) => schedules.get(unit.unitId)!);
}
