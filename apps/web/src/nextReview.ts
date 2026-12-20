import { getUnitSchedule, type ContentPack, type LearningState } from "@study-app/core";

const LOCAL_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
};

export function formatLocalDateTime(date: Date): string {
  return date.toLocaleString("zh-CN", LOCAL_DATE_TIME_OPTIONS);
}

/** 根据调度器结果格式化「下次复习：<本地日期时间>」；未知单元返回 null。 */
export function nextReviewLabel(
  pack: ContentPack,
  state: LearningState,
  unitId: string,
  examDate: string | null | undefined,
  now: Date = new Date(),
): string | null {
  const schedule = getUnitSchedule(pack, state, unitId, { now, examDate });
  if (!schedule) return null;
  const due = new Date(schedule.dueAt);
  if (Number.isNaN(due.getTime())) return null;
  return `下次复习：${formatLocalDateTime(due)}`;
}
