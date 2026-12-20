import { describe, expect, it } from "vitest";
import { createEmptyCard, fsrs, Rating as FsrsRating } from "ts-fsrs";
import {
  buildReviewQueue,
  createEmptyState,
  getUnitSchedule,
  importContentPack,
  mergeLearningStates,
  parseLearningState,
  recordReview,
  type LearningState,
  type Rating,
  type ReviewRecord,
} from "../src/index";
import { createPackJson } from "./fixtures";

const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";
const NOW = "2026-12-20T08:00:00.000Z";
const pack = importContentPack(createPackJson());

function review(unitId: string, reviewedAt: string, rating: Rating): ReviewRecord {
  return { unitId, reviewedAt, rating };
}

/** 独立 oracle：按现代端评分映射（remember→Good，forgot/wrong→Again）重放 FSRS 默认参数。 */
function fsrsDue(records: readonly ReviewRecord[]): string {
  const scheduler = fsrs();
  let card = createEmptyCard(new Date(records[0]!.reviewedAt));
  for (const record of records) {
    card = scheduler.next(
      card,
      new Date(record.reviewedAt),
      record.rating === "remember" ? FsrsRating.Good : FsrsRating.Again,
    ).card;
  }
  return card.due.toISOString();
}

/** 旧手机固定规则（ADR-0005）：记得 +4 天，不记得/答错 +1 天，以最后一次复习记录为准。 */
function legacyFixedDue(records: readonly ReviewRecord[]): string {
  const last = records[records.length - 1]!;
  const intervalDays = last.rating === "remember" ? 4 : 1;
  return new Date(Date.parse(last.reviewedAt) + intervalDays * 24 * 60 * 60 * 1000).toISOString();
}

// 模拟旧手机导出的学习状态文件：带真实时间戳、remember/forgot/wrong 记录，以及导入后保留的错字和设置。
// 旧手机上的固定规则轨迹：
// - S1 12-15 答错（从主设备导入）→ 12-16 记得 → 12-20 不记得（固定规则下次到期 12-21T05:00Z）
// - S2 12-17 不记得 → 12-18 记得（固定规则下次到期 12-22T08:00Z）
const legacyExportedFile = JSON.stringify({
  schema: "study-app/learning-state@1",
  exportedAt: "2026-12-20T20:30:00+08:00",
  pack: { id: "minimal", version: "1.0.0" },
  reviews: [
    review(S1, "2026-12-16T03:00:00.000Z", "remember"),
    review(S1, "2026-12-15T02:00:00.000Z", "wrong"),
    review(S2, "2026-12-17T04:00:00.000Z", "forgot"),
    review(S2, "2026-12-18T08:00:00.000Z", "remember"),
    review(S1, "2026-12-20T05:00:00.000Z", "forgot"),
  ],
  characterErrors: [
    {
      sentenceUnitId: S1,
      charIndex: 1,
      char: "前",
      markedAt: "2026-12-20T05:00:00.000Z",
    },
  ],
  settings: { examDate: "2026-06-07", dailyCap: 50, errorMarkingEnabled: true },
});

function mainDeviceState(): LearningState {
  return recordReview(
    pack,
    recordReview(pack, createEmptyState(), S2, "forgot", "2026-12-19T09:00:00.000Z"),
    S1,
    "remember",
    "2026-12-19T09:30:00.000Z",
  );
}

describe("legacy 端复习记录交接：现代端导入并从记录重放调度", () => {
  it("现代端 parseLearningState 接受旧手机导出的学习状态文件并规范化时间", () => {
    const parsed = parseLearningState(legacyExportedFile);

    expect(parsed.pack).toEqual({ id: "minimal", version: "1.0.0" });
    expect(parsed.exportedAt).toBe("2026-12-20T12:30:00.000Z");
    expect(parsed.state.reviews).toEqual([
      review(S1, "2026-12-16T03:00:00.000Z", "remember"),
      review(S1, "2026-12-15T02:00:00.000Z", "wrong"),
      review(S2, "2026-12-17T04:00:00.000Z", "forgot"),
      review(S2, "2026-12-18T08:00:00.000Z", "remember"),
      review(S1, "2026-12-20T05:00:00.000Z", "forgot"),
    ]);
    expect(parsed.state.characterErrors).toEqual([
      {
        sentenceUnitId: S1,
        charIndex: 1,
        char: "前",
        markedAt: "2026-12-20T05:00:00.000Z",
      },
    ]);
    expect(parsed.settings).toEqual({
      examDate: "2026-06-07",
      dailyCap: 50,
      errorMarkingEnabled: true,
    });
  });

  it("与主设备状态合并后保留两边全部真实复习记录", () => {
    const parsed = parseLearningState(legacyExportedFile);
    const merged = mergeLearningStates(mainDeviceState(), parsed.state);

    expect(merged.reviews).toEqual([
      review(S1, "2026-12-15T02:00:00.000Z", "wrong"),
      review(S1, "2026-12-16T03:00:00.000Z", "remember"),
      review(S1, "2026-12-19T09:30:00.000Z", "remember"),
      review(S1, "2026-12-20T05:00:00.000Z", "forgot"),
      review(S2, "2026-12-17T04:00:00.000Z", "forgot"),
      review(S2, "2026-12-18T08:00:00.000Z", "remember"),
      review(S2, "2026-12-19T09:00:00.000Z", "forgot"),
    ]);
    expect(merged.characterErrors).toHaveLength(1);
  });

  it("合并后到期时间由现代端从复习记录重放 FSRS 得到，而不是旧手机的 +4/+1 固定规则", () => {
    const parsed = parseLearningState(legacyExportedFile);
    const merged = mergeLearningStates(mainDeviceState(), parsed.state);
    const s1Records = merged.reviews.filter((r) => r.unitId === S1);
    const s2Records = merged.reviews.filter((r) => r.unitId === S2);

    const expectedS1Due = fsrsDue(s1Records);
    const expectedS2Due = fsrsDue(s2Records);

    expect(expectedS1Due).toBe("2026-12-20T05:10:00.000Z");
    expect(expectedS2Due).toBe("2026-12-19T09:01:00.000Z");
    expect(expectedS1Due).not.toBe(legacyFixedDue(s1Records));
    expect(expectedS2Due).not.toBe(legacyFixedDue(s2Records));

    const s1Schedule = getUnitSchedule(pack, merged, S1, { now: NOW });
    const s2Schedule = getUnitSchedule(pack, merged, S2, { now: NOW });

    expect(s1Schedule).toEqual({
      unitId: S1,
      dueAt: expectedS1Due,
      lastReviewedAt: "2026-12-20T05:00:00.000Z",
      reviewCount: 4,
      isNew: false,
    });
    expect(s2Schedule).toEqual({
      unitId: S2,
      dueAt: expectedS2Due,
      lastReviewedAt: "2026-12-19T09:00:00.000Z",
      reviewCount: 3,
      isNew: false,
    });

    // 旧手机对同一份记录按固定规则算出的到期时间是 S1 12-21T05:00Z、S2 12-19T09:00Z + 1 天。
    // 在 NOW 时刻，旧手机的固定规则认为两个单元都还没到期（队列为空）；
    // 现代端重放 FSRS 后两个单元都已到期，并按最久未复习排序。
    const legacyDueS1 = legacyFixedDue(s1Records);
    const legacyDueS2 = legacyFixedDue(s2Records);
    expect(Date.parse(legacyDueS1)).toBeGreaterThan(Date.parse(NOW));
    expect(Date.parse(legacyDueS2)).toBeGreaterThan(Date.parse(NOW));

    const queue = buildReviewQueue(pack, merged, { now: NOW });
    expect(queue.mode).toBe("due");
    // S1 的最后一条记录在 NOW 同一 UTC 日，不再补位；积压仍包含它
    expect(queue.items.map((item) => item.unitId)).toEqual([S2, S1 + ".e1"]);
    expect(queue.backlog).toBe(2);
    expect(queue.pausedNew).toBe(false);
    expect(queue.items[0]).toEqual({
      unitId: S2,
      anchor: "s2",
      cue: { kind: "title-author", title: "静夜思", author: "李白" },
      answer: "举头望明月，低头思故乡。",
    });
    expect(queue.items[1]).toEqual({
      unitId: S1 + ".e1",
      anchor: "s1.e1",
      cue: { kind: "character-error-context", sentence: "床前明月光，疑是地上霜。", charIndex: 1 },
      answer: "前",
      charIndex: 1,
    });

    // 次日额度恢复后，S1 回到队列并排在最久未复习的 S2 之后
    const nextDay = buildReviewQueue(pack, merged, {
      now: new Date(Date.parse(NOW) + 24 * 60 * 60 * 1000).toISOString(),
    });
    expect(nextDay.items.map((item) => item.unitId)).toEqual([S2, S1, S1 + ".e1"]);
    expect(nextDay.backlog).toBe(2);
  });
});
