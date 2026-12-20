import { describe, expect, it } from "vitest";
import {
  buildReviewQueue,
  checkClockSkew,
  createEmptyState,
  getUnitSchedule,
  importContentPack,
  listSchedules,
  mergeLearningStates,
  recordReview,
  type LearningState,
  type ReviewRecord,
} from "../src/index";
import { createPackJson } from "./fixtures";

const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";

function review(unitId: string, reviewedAt: string, rating: ReviewRecord["rating"]): ReviewRecord {
  return { unitId, reviewedAt, rating };
}

describe("多设备合并", () => {
  it("按复习单元和时间升序合并两边的复习记录", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        review(S2, "2026-01-02T10:00:00.000Z", "remember"),
        review(S1, "2026-01-02T10:00:00.000Z", "forgot"),
      ],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        review(S1, "2026-01-01T10:00:00.000Z", "remember"),
        review(S2, "2026-01-03T10:00:00.000Z", "wrong"),
      ],
    };

    const merged = mergeLearningStates(a, b);

    expect(merged.reviews).toEqual([
      review(S1, "2026-01-01T10:00:00.000Z", "remember"),
      review(S1, "2026-01-02T10:00:00.000Z", "forgot"),
      review(S2, "2026-01-02T10:00:00.000Z", "remember"),
      review(S2, "2026-01-03T10:00:00.000Z", "wrong"),
    ]);
  });

  it("同一复习单元同一天的多次评分只保留最后一次，不同天保留", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        review(S1, "2026-01-02T09:00:00.000Z", "remember"),
        review(S1, "2026-01-02T08:00:00.000Z", "forgot"),
        review(S1, "2026-01-04T11:00:00.000Z", "remember"),
      ],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        review(S1, "2026-01-02T10:00:00.000Z", "wrong"),
        review(S1, "2026-01-03T09:00:00.000Z", "remember"),
        review(S1, "2026-01-04T10:00:00.000Z", "forgot"),
      ],
    };

    const merged = mergeLearningStates(a, b);

    expect(merged.reviews).toEqual([
      review(S1, "2026-01-02T10:00:00.000Z", "wrong"),
      review(S1, "2026-01-03T09:00:00.000Z", "remember"),
      review(S1, "2026-01-04T11:00:00.000Z", "remember"),
    ]);
  });

  it("同一单元同一天同一时间的两条记录保留设备 b 的评分", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [review(S1, "2026-01-02T10:00:00.000Z", "remember")],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [review(S1, "2026-01-02T10:00:00.000Z", "forgot")],
    };

    expect(mergeLearningStates(a, b).reviews).toEqual([
      review(S1, "2026-01-02T10:00:00.000Z", "forgot"),
    ]);
    // 时间相同时保留第二个参数（当前本地状态视为 a，导入状态视为 b）。
    expect(mergeLearningStates(b, a).reviews).toEqual([
      review(S1, "2026-01-02T10:00:00.000Z", "remember"),
    ]);
  });

  it("错字按派生单元 id 去重并保留最早标记的一条", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      characterErrors: [
        { sentenceUnitId: S1, charIndex: 3, char: "月", markedAt: "2026-01-02T10:00:00.000Z" },
      ],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      characterErrors: [
        { sentenceUnitId: S1, charIndex: 3, char: "月", markedAt: "2026-01-02T09:00:00.000Z" },
        { sentenceUnitId: S2, charIndex: 0, char: "举", markedAt: "2026-01-03T09:00:00.000Z" },
      ],
    };

    const merged = mergeLearningStates(a, b);

    expect(merged.characterErrors).toEqual([
      { sentenceUnitId: S1, charIndex: 3, char: "月", markedAt: "2026-01-02T09:00:00.000Z" },
      { sentenceUnitId: S2, charIndex: 0, char: "举", markedAt: "2026-01-03T09:00:00.000Z" },
    ]);
  });

  it("不修改输入、重复合并结果不变，当前状态为空时等于导入状态", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        review(S2, "2026-01-02T10:00:00.000Z", "remember"),
        review(S1, "2026-01-02T10:00:00.000Z", "forgot"),
        review(S1, "2026-01-01T10:00:00.000Z", "remember"),
      ],
      characterErrors: [
        { sentenceUnitId: S1, charIndex: 3, char: "月", markedAt: "2026-01-02T10:00:00.000Z" },
      ],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [review(S1, "2026-01-03T10:00:00.000Z", "wrong")],
    };
    const aSnapshot = structuredClone(a);
    const bSnapshot = structuredClone(b);

    const merged = mergeLearningStates(a, b);

    expect(a).toEqual(aSnapshot);
    expect(b).toEqual(bSnapshot);
    expect(mergeLearningStates(merged, merged)).toEqual(merged);
    expect(mergeLearningStates(createEmptyState(), merged)).toEqual(merged);
  });
});

describe("合并后重放调度", () => {
  it("两台设备合并后的到期队列与调度和单设备完整历史一致", () => {
    const pack = importContentPack(createPackJson());
    let deviceA = createEmptyState();
    deviceA = recordReview(pack, deviceA, S1, "remember", "2026-01-01T09:00:00.000Z");
    deviceA = recordReview(pack, deviceA, S1, "forgot", "2026-01-01T20:00:00.000Z");
    deviceA = recordReview(pack, deviceA, S2, "remember", "2026-01-02T09:00:00.000Z");

    let deviceB = createEmptyState();
    deviceB = recordReview(pack, deviceB, S1, "remember", "2026-01-02T12:00:00.000Z");
    deviceB = recordReview(pack, deviceB, S2, "forgot", "2026-01-02T10:00:00.000Z");

    const merged = mergeLearningStates(deviceA, deviceB);

    // 单设备按合并后保留的记录顺序复习一遍，应得到等价的历史与调度。
    let singleDevice = createEmptyState();
    singleDevice = recordReview(pack, singleDevice, S1, "forgot", "2026-01-01T20:00:00.000Z");
    singleDevice = recordReview(pack, singleDevice, S2, "forgot", "2026-01-02T10:00:00.000Z");
    singleDevice = recordReview(pack, singleDevice, S1, "remember", "2026-01-02T12:00:00.000Z");

    const now = "2026-01-05T00:00:00.000Z";
    expect(merged.reviews).toEqual(
      [...singleDevice.reviews].sort((x, y) => (x.unitId < y.unitId ? -1 : x.unitId > y.unitId ? 1 : x.reviewedAt < y.reviewedAt ? -1 : 1)),
    );
    expect(getUnitSchedule(pack, merged, S1, { now })).toEqual(
      getUnitSchedule(pack, singleDevice, S1, { now }),
    );
    expect(getUnitSchedule(pack, merged, S2, { now })).toEqual(
      getUnitSchedule(pack, singleDevice, S2, { now }),
    );
    expect(listSchedules(pack, merged, { now })).toEqual(listSchedules(pack, singleDevice, { now }));
    expect(buildReviewQueue(pack, merged, { now })).toEqual(
      buildReviewQueue(pack, singleDevice, { now }),
    );
  });
});

describe("时钟校验", () => {
  const now = "2026-01-10T12:00:00.000Z";

  it("正常记录及容差内的超前记录不报偏离", () => {
    const reviews = [
      review(S1, "2026-01-10T11:00:00.000Z", "remember"),
      review(S1, "2026-01-10T12:05:00.000Z", "remember"),
    ];

    const result = checkClockSkew(reviews, now);

    expect(result).toEqual({
      skewed: false,
      maxFutureSkewMs: 0,
      futureRecordCount: 0,
      message: null,
    });
  });

  it("有记录明显超前于当前时间时报 skewed 并提示校正设备时钟", () => {
    const reviews = [
      review(S1, "2026-01-10T12:06:00.000Z", "remember"),
      review(S2, "2026-01-10T11:00:00.000Z", "forgot"),
      review(S1, "2026-01-11T00:00:00.000Z", "wrong"),
    ];

    const result = checkClockSkew(reviews, now);

    expect(result.skewed).toBe(true);
    expect(result.futureRecordCount).toBe(2);
    expect(result.maxFutureSkewMs).toBe(12 * 60 * 60 * 1000);
    expect(result.message).toContain("时钟");
    expect(result.message).toContain("校正");
  });

  it("支持自定义容差和 Date 类型的当前时间", () => {
    const reviews = [review(S1, "2026-01-10T12:02:00.000Z", "remember")];

    expect(checkClockSkew(reviews, new Date(now), { toleranceMs: 60_000 }).skewed).toBe(true);
    expect(checkClockSkew(reviews, now, { toleranceMs: 120_000 }).skewed).toBe(false);
  });

  it("提供 exportedAt 时，与本机时间相差超过容差（慢时钟与快时钟）都报偏离", () => {
    const reviews = [review(S1, "2026-01-10T11:00:00.000Z", "remember")];

    const slowClock = checkClockSkew(reviews, now, {
      exportedAt: "2026-01-10T09:00:00.000Z",
    });
    expect(slowClock.skewed).toBe(true);
    expect(slowClock.futureRecordCount).toBe(0);
    expect(slowClock.maxFutureSkewMs).toBe(0);
    expect(slowClock.message).toContain("时钟");
    expect(slowClock.message).toContain("校正");

    const fastClock = checkClockSkew(reviews, now, {
      exportedAt: "2026-01-10T12:30:00.000Z",
    });
    expect(fastClock.skewed).toBe(true);
    expect(fastClock.futureRecordCount).toBe(0);
    expect(fastClock.message).toContain("时钟");
    expect(fastClock.message).toContain("校正");

    const withinTolerance = checkClockSkew(reviews, now, {
      exportedAt: "2026-01-10T11:57:00.000Z",
    });
    expect(withinTolerance).toEqual({
      skewed: false,
      maxFutureSkewMs: 0,
      futureRecordCount: 0,
      message: null,
    });

    const dateExport = checkClockSkew(reviews, new Date(now), {
      exportedAt: new Date("2026-01-10T08:00:00.000Z"),
      toleranceMs: 60_000,
    });
    expect(dateExport.skewed).toBe(true);
  });
});
