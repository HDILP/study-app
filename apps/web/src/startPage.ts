import {
  enumerateErrorUnits,
  findWork,
  planProgress,
  resolveUnit,
  resolveWalkPositionIndex,
  sequentialItemsForWork,
  type ContentPack,
  type LearningState,
  type PlanProgress,
} from "@study-app/core";
import { buildDueQueue } from "./dueQueue";
import { vocabKindForPlan } from "./planView";
import type { ResolvedStudySettings } from "./settings";

/** 上次推进到的位置：哪篇作品、停在哪一句（缩到 12 字，与 legacy 一致）。 */
export interface StartWalkSummary {
  readonly workId: string;
  readonly workTitle: string;
  readonly unitLabel: string;
}

export interface StartPageData {
  readonly packName: string;
  readonly packVersion: string;
  readonly dueCount: number;
  readonly walk: StartWalkSummary | null;
  readonly errorCount: number;
  /** 复习计划的进度；今日卡用它算「该推进几个 / 还剩几个」 */
  readonly plan: PlanProgress;
}

const LABEL_MAX = 12;

function shorten(text: string): string {
  return text.length <= LABEL_MAX ? text : `${text.slice(0, LABEL_MAX)}…`;
}

function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * 上次推进到哪：所有作品里时间最新、且位置指向的复习单元仍然存在的那一条。
 * 位置指向的单元已经消失时不算位置（推进会从头开始，不该显示一个没停过的位置）。
 */
function latestWalk(pack: ContentPack, state: LearningState): StartWalkSummary | null {
  let best: { workId: string; time: number } | null = null;
  for (const position of state.walkPositions ?? []) {
    const work = findWork(pack, position.workId);
    if (!work) continue;
    const unit = resolveUnit(pack, position.unitId);
    if (!unit || unit.work.id !== work.id) continue;
    const time = timeOf(position.updatedAt);
    if (time === Number.NEGATIVE_INFINITY) continue;
    if (best === null || time > best.time) {
      best = { workId: work.id, time };
    }
  }
  if (best === null) return null;
  const work = findWork(pack, best.workId);
  if (!work) return null;
  const index = resolveWalkPositionIndex(pack, state, work.id);
  const item = sequentialItemsForWork(pack, state, work)[index];
  if (!item) return null;
  return { workId: work.id, workTitle: work.title, unitLabel: shorten(item.answer) };
}

/** 起始页数据：今日到期数、上次推进到哪、错字数量与内容包名称版本。 */
export function buildStartPageData(
  pack: ContentPack,
  state: LearningState,
  settings: ResolvedStudySettings,
  now: Date = new Date(),
): StartPageData {
  const dueQueue = buildDueQueue(
    pack,
    state,
    settings,
    settings.plan.units,
    vocabKindForPlan(settings.plan.unitKinds),
    now,
  );
  return {
    packName: pack.name,
    packVersion: pack.version,
    dueCount: dueQueue.items.length,
    walk: latestWalk(pack, state),
    errorCount: enumerateErrorUnits(pack, state).length,
    plan: planProgress(pack, state, settings.plan, now),
  };
}
