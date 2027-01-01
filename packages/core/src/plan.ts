import { listUnits } from "./contentPack.ts";
import { daysUntilDate, isValidExamDate } from "./examDate.ts";
import type {
  ContentPack,
  LearningState,
  ReviewPlan,
  ReviewScope,
  UnitKind,
} from "./types.ts";

/** 计划能筛的题型：内容包里的五类，错字单元由复习派生，不算进计划范围。 */
const PLAN_UNIT_KINDS: readonly UnitKind[] = [
  "sentence",
  "annotation",
  "translation",
  "word",
  "phrase",
];

/** 计划经过校验后的形状：字段齐全，缺省补成「全部 + 无期限」。 */
export interface NormalizedReviewPlan {
  readonly units: string[];
  readonly unitKinds: UnitKind[];
  readonly deadline: string | null;
}

/** 复习计划的进度：范围内单元总数、已过（有复习记录）的单元数、剩余、期限与每天该过几个。 */
export interface PlanProgress {
  readonly total: number;
  readonly covered: number;
  readonly remaining: number;
  /** 是否设了期限；界面据此决定显示「该推进」还是「还剩」 */
  readonly hasDeadline: boolean;
  /** 距期限的天数；未设期限为 null；已过为负 */
  readonly daysLeft: number | null;
  /** 每天该过几个；未设期限为 null；剩余为零时为 0 */
  readonly perDay: number | null;
  /** 期限已过但仍有剩余 */
  readonly overdue: boolean;
}

/**
 * 校验计划：形状不对时返回 undefined（调用方回落到「全部 + 无期限」），
 * 不因为一个坏字段拒绝整份学习状态。不在当前内容包里的单元键留给计算时忽略。
 */
export function normalizeReviewPlan(value: unknown): NormalizedReviewPlan | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const units: string[] = [];
  if (raw.units !== undefined) {
    if (!Array.isArray(raw.units)) return undefined;
    for (const unit of raw.units) {
      if (typeof unit !== "string" || unit.trim() === "") return undefined;
      units.push(unit);
    }
  }
  const unitKinds: UnitKind[] = [];
  if (raw.unitKinds !== undefined) {
    if (!Array.isArray(raw.unitKinds)) return undefined;
    for (const kind of raw.unitKinds) {
      if (typeof kind !== "string" || !PLAN_UNIT_KINDS.includes(kind as UnitKind)) {
        return undefined;
      }
      unitKinds.push(kind as UnitKind);
    }
  }
  let deadline: string | null = null;
  if (raw.deadline !== undefined && raw.deadline !== null) {
    if (typeof raw.deadline !== "string" || !isValidExamDate(raw.deadline.trim())) {
      return undefined;
    }
    deadline = raw.deadline.trim();
  }
  return { units, unitKinds, deadline };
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
 * 每天该过几个按剩余除以剩余天数向上取整，期限当天与期限已过都按剩余全量给。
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
    hasDeadline: daysLeft !== null,
    daysLeft,
    perDay,
    overdue: daysLeft !== null && daysLeft < 0 && remaining > 0,
  };
}
