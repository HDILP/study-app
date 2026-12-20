import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating } from "ts-fsrs";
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

function toDate(value: string | Date, field = "时间"): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`无效的${field}：${String(value)}`);
  }
  return date;
}

/** 距考试天数：examDate 按 UTC 零点解析，Math.ceil((exam - now)/天)；未设置返回 null；考完为负。 */
export function daysUntilExam(now: string | Date, examDate?: string | null): number | null {
  if (examDate === undefined || examDate === null || examDate.trim() === "") {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate);
  if (!match) {
    throw new Error(`无效的考试日期：${examDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const examUtc = Date.UTC(year, month - 1, day);
  const examDateObject = new Date(examUtc);
  if (
    examDateObject.getUTCFullYear() !== year ||
    examDateObject.getUTCMonth() !== month - 1 ||
    examDateObject.getUTCDate() !== day
  ) {
    throw new Error(`无效的考试日期：${examDate}`);
  }
  const nowDate = toDate(now);
  const days = Math.ceil((examUtc - nowDate.getTime()) / MS_PER_DAY);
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

/** 按 reviewedAt 升序（稳定）排列该单元的复习记录。 */
function sortedReviewsFor(state: LearningState, unitId: string): TimedReview[] {
  const reviews: TimedReview[] = [];
  state.reviews.forEach((record, index) => {
    if (record.unitId !== unitId) return;
    const time = toDate(record.reviewedAt, "复习时间").getTime();
    reviews.push({ record, time, index });
  });
  reviews.sort((a, b) => a.time - b.time || a.index - b.index);
  return reviews;
}

function desiredRetentionFromOptions(options: ScheduleOptions): number {
  const now = options.now ?? new Date();
  return desiredRetentionFor(now, options.examDate);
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
  const reviews = sortedReviewsFor(state, unitId);
  if (reviews.length === 0) {
    return {
      unitId,
      dueAt: now.toISOString(),
      lastReviewedAt: null,
      reviewCount: 0,
      isNew: true,
    };
  }

  const parameters = generatorParameters({
    request_retention: desiredRetentionFromOptions(options),
  });
  const scheduler = fsrs(parameters);
  const first = reviews[0]!;
  let card = createEmptyCard(new Date(first.time));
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

export function listSchedules(
  pack: ContentPack,
  state: LearningState,
  options: ScheduleOptions = {},
): UnitSchedule[] {
  const schedules: UnitSchedule[] = [];
  for (const unit of enumerateCatalogUnits(pack, state)) {
    const schedule = getUnitSchedule(pack, state, unit.unitId, options);
    if (schedule) schedules.push(schedule);
  }
  return schedules;
}
