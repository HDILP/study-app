import { listUnits } from "./contentPack.ts";
import { daysUntilDate } from "./examDate.ts";
import type {
  ContentPack,
  LearningState,
  ReviewPlan,
  ReviewScope,
  UnitKind,
} from "./types.ts";

/** 复习计划的进度：范围内的单元总数、已过（有复习记录）的单元数、剩余、剩余天数与每日配额。 */
export interface PlanProgress {
  readonly total: number;
  readonly covered: number;
  readonly remaining: number;
  /** 距期限的天数；未设期限为 null；已过为负 */
  readonly daysLeft: number | null;
  /** 每天该过几个；未设期限为 null；剩余为零时为 0 */
  readonly perDay: number | null;
  /** 期限已过但仍有剩余 */
  readonly overdue: boolean;
}

/** 把计划的范围映射成到期队列的筛选条件；范围为空时返回 undefined（表示全部）。 */
export function planReviewScope(plan?: ReviewPlan | null): ReviewScope | undefined {
  const units = plan?.units ?? [];
  const unitKinds = plan?.unitKinds ?? [];
  if (units.length === 0 && unitKinds.length === 0) return undefined;
  return {
    ...(units.length > 0 ? { units: [...units] } : {}),
    ...(unitKinds.length > 0 ? { unitKinds: [...unitKinds] } : {}),
  };
}

function inPlanScope(
  plan: ReviewPlan | undefined,
  book: string,
  unit: string,
  kind: UnitKind,
): boolean {
  const units = plan?.units ?? [];
  const unitKinds = plan?.unitKinds ?? [];
  if (units.length > 0 && !units.includes(`${book}/${unit}`)) return false;
  if (unitKinds.length > 0 && !unitKinds.includes(kind)) return false;
  return true;
}

/**
 * 复习计划的进度。「过一遍」以该单元至少有一条复习记录为准；
 * 每日配额按剩余除以剩余天数向上取整，期限当天与期限已过都按剩余全量给。
 */
export function planProgress(
  pack: ContentPack,
  state: LearningState,
  plan?: ReviewPlan | null,
  now: string | Date = new Date(),
): PlanProgress {
  const scoped = listUnits(pack).filter((unit) =>
    inPlanScope(plan ?? undefined, unit.work.book, unit.work.unit, unit.kind),
  );
  const reviewed = new Set(state.reviews.map((record) => record.unitId));
  const covered = scoped.filter((unit) => reviewed.has(unit.unitId)).length;
  const total = scoped.length;
  const remaining = total - covered;
  const daysLeft = daysUntilDate(now, plan?.deadline ?? null);
  const perDay =
    remaining === 0
      ? 0
      : daysLeft === null
        ? null
        : Math.ceil(remaining / Math.max(1, daysLeft));
  return {
    total,
    covered,
    remaining,
    daysLeft,
    perDay,
    overdue: daysLeft !== null && daysLeft < 0 && remaining > 0,
  };
}
