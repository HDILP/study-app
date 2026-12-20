import { describe, expect, it } from "vitest";
import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating } from "ts-fsrs";
import {
  DEFAULT_DAILY_CAP,
  ReviewError,
  buildReviewQueue,
  createEmptyState,
  daysUntilExam,
  desiredRetentionFor,
  getUnitSchedule,
  importContentPack,
  listSchedules,
  recordReview,
} from "../src/index";
import { createPackJson } from "./fixtures";

const pack = importContentPack(createPackJson());
const WORK_ID = "chinese/bx1/u1/jing-ye-si";
const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";
const T0 = "2026-01-01T00:00:00.000Z";

/** 用 ts-fsrs 的默认参数独立计算一串评分的最终到期时间，作为契约 oracle。 */
function defaultFsrsDue(ratings: readonly ("remember" | "forgot" | "wrong")[], startIso: string) {
  const scheduler = fsrs();
  let card = createEmptyCard(new Date(startIso));
  let now = new Date(startIso);
  for (const rating of ratings) {
    const grade =
      rating === "remember"
        ? FsrsRating.Good
        : FsrsRating.Again;
    card = scheduler.next(card, now, grade).card;
    now = card.due;
  }
  return card.due.toISOString();
}

describe("调度：每个复习单元都有到期时间", () => {
  it("未复习的新单元视为现在到期，未知单元返回 undefined", () => {
    const state = createEmptyState();
    const now = T0;

    const schedules = listSchedules(pack, state, { now });

    expect(schedules).toEqual([
      {
        unitId: S1,
        dueAt: now,
        lastReviewedAt: null,
        reviewCount: 0,
        isNew: true,
      },
      {
        unitId: S2,
        dueAt: now,
        lastReviewedAt: null,
        reviewCount: 0,
        isNew: true,
      },
    ]);
    expect(getUnitSchedule(pack, state, S1, { now })).toEqual(schedules[0]);
    expect(getUnitSchedule(pack, state, "chinese/bx1/u1/jing-ye-si/s9", { now })).toBeUndefined();
  });

  it("复习后按 ts-fsrs 默认参数算出下次到期时间", () => {
    const ratings = ["remember", "remember", "remember", "remember"] as const;
    let state = createEmptyState();
    let now = new Date(T0);
    let lastReviewAt = T0;
    for (const rating of ratings) {
      lastReviewAt = now.toISOString();
      state = recordReview(pack, state, S1, rating, now);
      const schedule = getUnitSchedule(pack, state, S1, { now });
      expect(schedule?.dueAt).toBe(
        defaultFsrsDue(
          ratings.slice(0, state.reviews.length),
          T0,
        ),
      );
      now = new Date(schedule!.dueAt);
    }

    const schedule = getUnitSchedule(pack, state, S1, { now });
    expect(schedule).toMatchObject({
      unitId: S1,
      reviewCount: 4,
      isNew: false,
      lastReviewedAt: lastReviewAt,
    });
    expect(schedule?.dueAt).toBe(defaultFsrsDue(ratings, T0));
    // 默认参数第一张卡：Good 的默认学习步长是 10 分钟。
    expect(getUnitSchedule(pack, recordReview(pack, createEmptyState(), S1, "remember", T0), S1, { now: T0 })?.dueAt).toBe(
      "2026-01-01T00:10:00.000Z",
    );
  });

  it("评分映射固定：记得到 Good，不记得和答错到 Again", () => {
    const remembered = recordReview(pack, createEmptyState(), S1, "remember", T0);
    const forgot = recordReview(pack, createEmptyState(), S1, "forgot", T0);
    const wrong = recordReview(pack, createEmptyState(), S1, "wrong", T0);

    const rememberSchedule = getUnitSchedule(pack, remembered, S1, { now: T0 });
    const forgotSchedule = getUnitSchedule(pack, forgot, S1, { now: T0 });
    const wrongSchedule = getUnitSchedule(pack, wrong, S1, { now: T0 });

    expect(rememberSchedule?.dueAt).toBe(defaultFsrsDue(["remember"], T0));
    expect(forgotSchedule?.dueAt).toBe(defaultFsrsDue(["forgot"], T0));
    expect(wrongSchedule?.dueAt).toBe(forgotSchedule?.dueAt);
    expect(wrongSchedule?.dueAt).not.toBe(rememberSchedule?.dueAt);
    expect(wrong.reviews).toEqual([{ unitId: S1, reviewedAt: T0, rating: "wrong" }]);
    // 原始状态不被修改
    expect(createEmptyState().reviews).toEqual([]);
  });

  it("逐篇推进产生的评分同样进入调度器，该单元因此获得下次复习时间", () => {
    const state = createEmptyState();
    const queue = buildReviewQueue(pack, state, { workId: WORK_ID });
    const first = queue.items[0]!;

    const afterWalk = recordReview(pack, state, first.unitId, "remember", T0);
    const schedule = getUnitSchedule(pack, afterWalk, first.unitId, { now: T0 });

    expect(schedule).toMatchObject({
      unitId: S1,
      lastReviewedAt: T0,
      reviewCount: 1,
      isNew: false,
    });
    expect(schedule?.dueAt).toBe(defaultFsrsDue(["remember"], T0));
    expect(Date.parse(schedule!.dueAt)).toBeGreaterThan(Date.parse(T0));
  });
});

describe("到期复习队列", () => {
  it("默认（无 workId）进入到期复习，按调度器选出今天到期的单元并给出完整字段", () => {
    const state = createEmptyState();
    const queue = buildReviewQueue(pack, state, { now: T0 });

    expect(queue.mode).toBe("due");
    expect(queue.work).toBeUndefined();
    expect(queue.items.map((item) => item.unitId)).toEqual([S1, S2]);
    expect(queue.items[0]).toEqual({
      unitId: S1,
      anchor: "s1",
      cue: { kind: "title-author", title: "静夜思", author: "李白" },
      answer: "床前明月光，疑是地上霜。",
    });
    expect(queue.backlog).toBe(0);
    expect(queue.pausedNew).toBe(false);
    expect(queue.desiredRetention).toBe(0.9);
    expect(queue.daysUntilExam).toBeNull();

    // 不传 request 也默认到期复习
    expect(buildReviewQueue(pack, state).mode).toBe("due");

    // 复习过的单元在到期前不再出现在队列里，新单元仍在
    const afterRemember = recordReview(pack, state, S1, "remember", T0);
    const notYetDue = buildReviewQueue(pack, afterRemember, { now: T0 });
    expect(notYetDue.items.map((item) => item.unitId)).toEqual([S2]);
    expect(notYetDue.backlog).toBe(0);

    const dueTime = getUnitSchedule(pack, afterRemember, S1, { now: T0 })!.dueAt;
    // 同一 UTC 日内已复习过的单元不再回到队列，避免同日学习步无限补位
    const sameDay = buildReviewQueue(pack, afterRemember, { now: dueTime });
    expect(sameDay.items.map((item) => item.unitId)).toEqual([S2]);
    expect(sameDay.backlog).toBe(1);
    const nextDay = buildReviewQueue(pack, afterRemember, {
      now: "2026-01-02T00:00:00.000Z",
    });
    expect(nextDay.items.map((item) => item.unitId)).toEqual([S1, S2]);
    expect(nextDay.backlog).toBe(1);
  });

  it("最久没复习的复习单元排在队列前面，并列按 unitId 升序", () => {
    const manyPack = importContentPack(
      createPackJson([
        { anchor: "s1", text: "一" },
        { anchor: "s2", text: "二" },
        { anchor: "s3", text: "三" },
        { anchor: "s4", text: "四" },
      ]),
    );
    const id = (anchor: string) => `chinese/bx1/u1/jing-ye-si/${anchor}`;
    let state = createEmptyState();
    state = recordReview(manyPack, state, id("s3"), "remember", "2020-01-01T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s1"), "remember", "2022-01-01T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s2"), "remember", "2022-01-01T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s4"), "remember", "2021-01-01T00:00:00.000Z");

    const queue = buildReviewQueue(manyPack, state, { now: "2026-01-01T00:00:00.000Z" });

    expect(queue.items.map((item) => item.unitId)).toEqual([
      id("s3"),
      id("s4"),
      id("s1"),
      id("s2"),
    ]);
    expect(queue.backlog).toBe(4);
  });

  it("每日上限限制条数；积压超过上限时暂停引入新单元", () => {
    const manyPack = importContentPack(
      createPackJson([
        { anchor: "s1", text: "一" },
        { anchor: "s2", text: "二" },
        { anchor: "s3", text: "三" },
        { anchor: "s4", text: "四" },
      ]),
    );
    const id = (anchor: string) => `chinese/bx1/u1/jing-ye-si/${anchor}`;
    let state = createEmptyState();
    state = recordReview(manyPack, state, id("s1"), "remember", "2020-01-01T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s2"), "remember", "2020-01-02T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s3"), "remember", "2020-01-03T00:00:00.000Z");
    const now = "2026-01-01T00:00:00.000Z";

    const paused = buildReviewQueue(manyPack, state, { now, dailyCap: 2 });
    expect(paused.backlog).toBe(3);
    expect(paused.pausedNew).toBe(true);
    expect(paused.items.map((item) => item.unitId)).toEqual([id("s1"), id("s2")]);

    const atCap = buildReviewQueue(manyPack, state, { now, dailyCap: 3 });
    expect(atCap.backlog).toBe(3);
    expect(atCap.pausedNew).toBe(false);
    expect(atCap.items.map((item) => item.unitId)).toEqual([id("s1"), id("s2"), id("s3")]);

    const withNew = buildReviewQueue(manyPack, state, { now, dailyCap: 4 });
    expect(withNew.pausedNew).toBe(false);
    expect(withNew.items.map((item) => item.unitId)).toEqual([
      id("s1"),
      id("s2"),
      id("s3"),
      id("s4"),
    ]);
  });

  it("默认每日上限是 100", () => {
    const sentences = Array.from({ length: 101 }, (_, index) => ({
      anchor: `s${index + 1}`,
      text: `句子${index + 1}`,
    }));
    const bigPack = importContentPack(createPackJson(sentences));

    expect(DEFAULT_DAILY_CAP).toBe(100);
    const queue = buildReviewQueue(bigPack, createEmptyState(), { now: T0 });
    expect(queue.items).toHaveLength(100);
    expect(queue.pausedNew).toBe(false);
    expect(queue.backlog).toBe(0);
  });

  it("每日上限按当前 UTC 日已复习的不同单元数计算，今日已复习单元不再入队", () => {
    const manyPack = importContentPack(
      createPackJson([
        { anchor: "s1", text: "一" },
        { anchor: "s2", text: "二" },
        { anchor: "s3", text: "三" },
        { anchor: "s4", text: "四" },
      ]),
    );
    const id = (anchor: string) => `chinese/bx1/u1/jing-ye-si/${anchor}`;
    const now = "2026-01-01T08:00:00.000Z";
    let state = createEmptyState();
    state = recordReview(manyPack, state, id("s1"), "remember", "2026-01-01T01:00:00.000Z");
    state = recordReview(manyPack, state, id("s2"), "remember", "2026-01-01T02:00:00.000Z");

    const exhausted = buildReviewQueue(manyPack, state, { now, dailyCap: 2 });
    expect(exhausted.items).toEqual([]);

    // 同一单元同日重复评分只算一个不同单元；剩余额度 1，今日已复习单元被排除
    const repeated = recordReview(manyPack, state, id("s1"), "forgot", "2026-01-01T03:00:00.000Z");
    const oneLeft = buildReviewQueue(manyPack, repeated, { now, dailyCap: 3 });
    expect(oneLeft.items.map((item) => item.unitId)).toEqual([id("s3")]);

    // cap 可配置：cap=1 时今日已复习 2 个单元，额度为 0
    expect(buildReviewQueue(manyPack, state, { now, dailyCap: 1 }).items).toEqual([]);
  });

  it("每日上限额度在 UTC 次日恢复", () => {
    const manyPack = importContentPack(
      createPackJson([
        { anchor: "s1", text: "一" },
        { anchor: "s2", text: "二" },
        { anchor: "s3", text: "三" },
        { anchor: "s4", text: "四" },
      ]),
    );
    const id = (anchor: string) => `chinese/bx1/u1/jing-ye-si/${anchor}`;
    let state = createEmptyState();
    state = recordReview(manyPack, state, id("s1"), "remember", "2026-01-01T01:00:00.000Z");
    state = recordReview(manyPack, state, id("s2"), "remember", "2026-01-01T02:00:00.000Z");

    expect(
      buildReviewQueue(manyPack, state, { now: "2026-01-01T23:59:59.000Z", dailyCap: 2 }).items,
    ).toEqual([]);

    const nextDay = buildReviewQueue(manyPack, state, {
      now: "2026-01-02T00:00:00.000Z",
      dailyCap: 2,
    });
    expect(nextDay.items.map((item) => item.unitId)).toEqual([id("s1"), id("s2")]);
  });

  it("积压回落到每日上限以内后恢复引入新单元", () => {
    const manyPack = importContentPack(
      createPackJson([
        { anchor: "s1", text: "一" },
        { anchor: "s2", text: "二" },
        { anchor: "s3", text: "三" },
        { anchor: "s4", text: "四" },
      ]),
    );
    const id = (anchor: string) => `chinese/bx1/u1/jing-ye-si/${anchor}`;
    let state = createEmptyState();
    state = recordReview(manyPack, state, id("s1"), "remember", "2020-01-01T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s2"), "remember", "2020-01-02T00:00:00.000Z");
    state = recordReview(manyPack, state, id("s3"), "remember", "2020-01-03T00:00:00.000Z");
    const now = "2026-01-01T00:00:00.000Z";

    const paused = buildReviewQueue(manyPack, state, { now, dailyCap: 2 });
    expect(paused.pausedNew).toBe(true);
    expect(paused.items.map((item) => item.unitId)).toEqual([id("s1"), id("s2")]);

    let caughtUp = recordReview(manyPack, state, id("s1"), "remember", now);
    caughtUp = recordReview(manyPack, caughtUp, id("s2"), "remember", now);
    const resumed = buildReviewQueue(manyPack, caughtUp, { now, dailyCap: 2 });

    expect(resumed.backlog).toBe(1);
    expect(resumed.pausedNew).toBe(false);
    // 今日已复习 2 个不同单元，达到 cap=2 后当日队列为空
    expect(resumed.items).toEqual([]);

    // 次日额度恢复，积压已回落，重新引入新单元
    const nextDay = buildReviewQueue(manyPack, caughtUp, {
      now: "2026-01-02T00:00:00.000Z",
      dailyCap: 2,
    });
    expect(nextDay.items).toHaveLength(2);
    expect(nextDay.items[0]!.unitId).toBe(id("s3"));
  });
});

describe("考试日期与目标留存率", () => {
  it("距考试天数按 UTC 零点向上取整，未设置返回 null，考完为负", () => {
    expect(daysUntilExam("2026-06-01T00:00:00.000Z", null)).toBeNull();
    expect(daysUntilExam("2026-06-01T00:00:00.000Z", undefined)).toBeNull();
    expect(daysUntilExam("2026-06-01T00:00:00.000Z", "2026-06-02")).toBe(1);
    expect(daysUntilExam("2026-06-01T12:00:00.000Z", "2026-06-02")).toBe(1);
    expect(daysUntilExam("2026-06-01T00:00:00.000Z", "2026-06-01")).toBe(0);
    expect(daysUntilExam("2026-06-02T00:00:00.000Z", "2026-06-01")).toBe(-1);
    expect(daysUntilExam("2026-01-01T00:00:00.000Z", "2026-06-01")).toBe(31 + 28 + 31 + 30 + 31);
  });

  it("目标留存率默认 0.9，考前 30 天线性升到 0.97，考后回落，保留两位小数", () => {
    expect(desiredRetentionFor("2026-01-01T00:00:00.000Z")).toBe(0.9);
    expect(desiredRetentionFor("2026-06-01T00:00:00.000Z", "2026-06-01")).toBe(0.97);
    expect(desiredRetentionFor("2026-05-01T00:00:00.000Z", "2026-06-01")).toBe(0.9);
    expect(desiredRetentionFor("2026-05-02T00:00:00.000Z", "2026-06-01")).toBe(0.9);
    expect(desiredRetentionFor("2026-05-22T00:00:00.000Z", "2026-06-01")).toBe(0.95);
    expect(desiredRetentionFor("2026-06-02T00:00:00.000Z", "2026-06-01")).toBe(0.9);
    expect(desiredRetentionFor("2026-01-01T00:00:00.000Z", "2026-06-01")).toBe(0.9);
  });

  it("到期队列回传距考试天数与目标留存率，并按考试日期调整重放参数", () => {
    const queue = buildReviewQueue(pack, createEmptyState(), {
      now: "2026-06-01T00:00:00.000Z",
      examDate: "2026-06-01",
    });
    expect(queue.daysUntilExam).toBe(0);
    expect(queue.desiredRetention).toBe(0.97);

    const at = "2026-06-01T00:00:00.000Z";
    let state = createEmptyState();
    state = recordReview(pack, state, S1, "remember", at);
    state = recordReview(pack, state, S1, "remember", "2026-06-01T00:10:00.000Z");
    const normal = getUnitSchedule(pack, state, S1, { now: "2026-06-01T00:10:00.000Z" });
    const urgent = getUnitSchedule(pack, state, S1, {
      now: "2026-06-01T00:10:00.000Z",
      examDate: "2026-06-01",
    });
    expect(normal?.dueAt).toBe("2026-06-03T00:10:00.000Z");
    expect(urgent?.dueAt).not.toBe(normal?.dueAt);
    expect(Date.parse(urgent!.dueAt)).toBeLessThan(Date.parse(normal!.dueAt));

    const scheduler = fsrs(generatorParameters({ request_retention: 0.97 }));
    let card = createEmptyCard(new Date(at));
    card = scheduler.next(card, new Date(at), FsrsRating.Good).card;
    card = scheduler.next(card, new Date("2026-06-01T00:10:00.000Z"), FsrsRating.Good).card;
    expect(urgent?.dueAt).toBe(card.due.toISOString());
  });

  it("考试日期不强行提前复习：只通过目标留存率改变后续到期时间，未到期单元仍按 dueAt 判定", () => {
    const at = "2026-06-01T00:00:00.000Z";
    const prepared = recordReview(pack, createEmptyState(), S1, "remember", at);
    const state = recordReview(pack, prepared, S2, "remember", at);

    const queue = buildReviewQueue(pack, state, { now: at, examDate: "2026-06-01" });
    expect(queue.desiredRetention).toBe(0.97);
    expect(queue.backlog).toBe(0);
    expect(queue.items).toEqual([]);

    const urgent = getUnitSchedule(pack, prepared, S1, { now: at, examDate: "2026-06-01" });
    const dueAt = urgent!.dueAt;
    expect(Date.parse(dueAt)).toBeGreaterThan(Date.parse(at));

    const justBefore = buildReviewQueue(pack, prepared, {
      now: new Date(Date.parse(dueAt) - 1),
      examDate: "2026-06-01",
    });
    expect(justBefore.items.map((item) => item.unitId)).not.toContain(S1);
    expect(justBefore.backlog).toBe(0);

    const atDue = buildReviewQueue(pack, prepared, {
      now: dueAt,
      examDate: "2026-06-01",
    });
    expect(atDue.backlog).toBe(1);
    // 同一 UTC 日已复习过的单元不再补位；积压仍按 dueAt 计数
    expect(atDue.items.map((item) => item.unitId)).not.toContain(S1);

    const nextDay = buildReviewQueue(pack, prepared, {
      now: "2026-06-02T00:00:00.000Z",
      examDate: "2026-06-01",
    });
    expect(nextDay.backlog).toBe(1);
    expect(nextDay.items.map((item) => item.unitId)).toContain(S1);
  });
});

function createScopedPackJson() {
  return JSON.stringify({
    schema: "study-app/pack@1",
    id: "scoped",
    name: "多教材内容包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "必修上册" },
      bx2: { subject: "chinese", name: "必修下册" },
    },
    units: {
      "bx1/u1": { name: "第一单元" },
      "bx2/u1": { name: "第二单元" },
    },
    works: [
      {
        id: "jing-ye-si",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "静夜思",
        author: "李白",
        kind: "poem",
        sentences: [
          { anchor: "s1", text: "床前明月光，疑是地上霜。" },
          { anchor: "s2", text: "举头望明月，低头思故乡。" },
        ],
      },
      {
        id: "jiang-jin-jiu",
        subject: "chinese",
        book: "bx2",
        unit: "u1",
        title: "将进酒",
        author: "李白",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "君不见黄河之水天上来。" }],
      },
    ],
  });
}

describe("到期复习范围筛选与错字单元", () => {
  const scopedPack = importContentPack(createScopedPackJson());
  const BX1_S1 = "chinese/bx1/u1/jing-ye-si/s1";
  const BX1_S2 = "chinese/bx1/u1/jing-ye-si/s2";
  const BX2_S1 = "chinese/bx2/u1/jiang-jin-jiu/s1";

  it("按教材、单元与单元类型筛选候选单元", () => {
    const state = createEmptyState();
    const byBook = buildReviewQueue(scopedPack, state, { now: T0, scope: { books: ["bx1"] } });
    expect(byBook.items.map((item) => item.unitId)).toEqual([BX1_S1, BX1_S2]);

    const byUnit = buildReviewQueue(scopedPack, state, { now: T0, scope: { units: ["bx2/u1"] } });
    expect(byUnit.items.map((item) => item.unitId)).toEqual([BX2_S1]);

    const none = buildReviewQueue(scopedPack, state, { now: T0, scope: { books: [] } });
    expect(none.items).toEqual([]);

    const sentences = buildReviewQueue(scopedPack, state, {
      now: T0,
      scope: { unitKinds: ["sentence"] },
    });
    expect(sentences.items).toHaveLength(3);

    const words = buildReviewQueue(scopedPack, state, {
      now: T0,
      scope: { unitKinds: ["word"] },
    });
    expect(words.items).toEqual([]);
  });

  it("错字单元参与调度与队列，评分可写入并刷新到期时间", () => {
    const charIndex = 2;
    const errorUnitId = `${BX1_S1}.e${charIndex}`;
    const baseState = createEmptyState();
    const state = {
      ...baseState,
      characterErrors: [
        { sentenceUnitId: BX1_S1, charIndex, char: "明", markedAt: T0 },
        { sentenceUnitId: "chinese/bx1/u1/missing/s1", charIndex: 0, char: "缺", markedAt: T0 },
      ],
    };

    const schedules = listSchedules(scopedPack, state, { now: T0 });
    expect(schedules.map((schedule) => schedule.unitId)).toContain(errorUnitId);
    expect(schedules.map((schedule) => schedule.unitId)).not.toContain(
      "chinese/bx1/u1/missing/s1.e0",
    );
    expect(getUnitSchedule(scopedPack, state, errorUnitId, { now: T0 })).toEqual({
      unitId: errorUnitId,
      dueAt: T0,
      lastReviewedAt: null,
      reviewCount: 0,
      isNew: true,
    });

    const dueQueue = buildReviewQueue(scopedPack, state, {
      now: T0,
      scope: { unitKinds: ["character-error"] },
    });
    expect(dueQueue.items).toEqual([
      {
        unitId: errorUnitId,
        anchor: "s1.e2",
        cue: {
          kind: "character-error-context",
          sentence: "床前明月光，疑是地上霜。",
          charIndex,
        },
        answer: "明",
        charIndex,
      },
    ]);

    const after = recordReview(scopedPack, state, errorUnitId, "wrong", T0);
    expect(after.characterErrors).toEqual(state.characterErrors);
    expect(getUnitSchedule(scopedPack, after, errorUnitId, { now: T0 })).toMatchObject({
      unitId: errorUnitId,
      reviewCount: 1,
      isNew: false,
      lastReviewedAt: T0,
    });
    expect(() => recordReview(scopedPack, state, `${BX1_S1}.e9`, "wrong", T0)).toThrow(
      ReviewError,
    );
  });

  it("重放复习记录按 reviewedAt 升序且稳定，不受记录数组顺序影响", () => {
    const early = "2026-01-01T00:00:00.000Z";
    const late = "2026-01-01T02:00:00.000Z";
    const unsorted = {
      schema: "study-app/state@1" as const,
      reviews: [
        { unitId: S1, reviewedAt: late, rating: "remember" as const },
        { unitId: S1, reviewedAt: early, rating: "forgot" as const },
      ],
    };
    const sorted = {
      schema: "study-app/state@1" as const,
      reviews: [
        { unitId: S1, reviewedAt: early, rating: "forgot" as const },
        { unitId: S1, reviewedAt: late, rating: "remember" as const },
      ],
    };
    const now = "2026-01-02T00:00:00.000Z";
    const fromUnsorted = getUnitSchedule(pack, unsorted, S1, { now });
    const fromSorted = getUnitSchedule(pack, sorted, S1, { now });
    expect(fromUnsorted).toEqual(fromSorted);
    expect(fromUnsorted?.lastReviewedAt).toBe(late);
  });
});
