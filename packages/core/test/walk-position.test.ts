import { describe, expect, it } from "vitest";
import {
  LearningStateFileError,
  buildReviewQueue,
  createEmptyState,
  importContentPack,
  mergeLearningStates,
  parseLearningState,
  reconcileLearningState,
  recordReview,
  resolveWalkPositionIndex,
  serializeLearningState,
  type LearningState,
} from "../src/index";
import { createPackJson, createPackObject } from "./fixtures";

const WORK_ID = "chinese/bx1/u1/jing-ye-si";
const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";
const pack = importContentPack(createPackJson());

function stateWithPositions(): LearningState {
  return {
    ...createEmptyState(),
    walkPositions: [
      {
        workId: WORK_ID,
        unitId: S2,
        updatedAt: "2026-12-20T03:00:00.000Z",
      },
    ],
  };
}

describe("推进位置：学习状态文件", () => {
  it("带位置字段的学习状态导出后再导入，位置不丢", () => {
    const state = stateWithPositions();

    const text = serializeLearningState(state, pack, {
      exportedAt: "2026-12-21T00:00:00.000Z",
    });
    const file = JSON.parse(text) as Record<string, unknown>;

    expect(file.walkPositions).toEqual(state.walkPositions);

    const parsed = parseLearningState(text);
    expect(parsed.state.walkPositions).toEqual(state.walkPositions);
    expect(parsed.state).toEqual(state);
  });
});

describe("推进位置：多设备合并", () => {
  it("同一作品的位置取 updatedAt 最新的一条，其他作品的位置保留并按作品 id 排序", () => {
    const OTHER_WORK = "chinese/bx1/u2/other";
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [
        { workId: WORK_ID, unitId: S1, updatedAt: "2026-01-01T10:00:00.000Z" },
        { workId: OTHER_WORK, unitId: "chinese/bx1/u2/other/s1", updatedAt: "2026-01-01T09:00:00.000Z" },
      ],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [
        { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" },
      ],
    };
    const aSnapshot = structuredClone(a);
    const bSnapshot = structuredClone(b);

    const merged = mergeLearningStates(a, b);

    expect(merged.walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" },
      { workId: OTHER_WORK, unitId: "chinese/bx1/u2/other/s1", updatedAt: "2026-01-01T09:00:00.000Z" },
    ]);
    expect(a).toEqual(aSnapshot);
    expect(b).toEqual(bSnapshot);
  });

  it("同一作品位置时间相同时取导入方，且与参数顺序对应", () => {
    const a: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [{ workId: WORK_ID, unitId: S1, updatedAt: "2026-01-02T10:00:00.000Z" }],
    };
    const b: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [{ workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" }],
    };

    expect(mergeLearningStates(a, b).walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" },
    ]);
    expect(mergeLearningStates(b, a).walkPositions).toEqual([
      { workId: WORK_ID, unitId: S1, updatedAt: "2026-01-02T10:00:00.000Z" },
    ]);
  });

  it("两边都没有位置时不凭空写出该字段；只有一边有位置时照原样保留", () => {
    const empty = mergeLearningStates(createEmptyState(), createEmptyState());
    expect(empty).not.toHaveProperty("walkPositions");

    const withPosition: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [{ workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" }],
    };
    expect(mergeLearningStates(createEmptyState(), withPosition)).toEqual(withPosition);
    expect(mergeLearningStates(withPosition, createEmptyState())).toEqual(withPosition);
  });
});

describe("推进位置：迁移对齐", () => {
  function migrationPack(migrations: Array<{ from: string; to: string }>) {
    return importContentPack(JSON.stringify({ ...createPackObject(), migrations }));
  }

  it("迁移后位置里的复习单元 id 跟着映射，其余字段保留", () => {
    const pack = migrationPack([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx0/u1/jing-ye-si/s1",
          reviewedAt: "2026-01-01T10:00:00.000Z",
          rating: "remember",
        },
      ],
      walkPositions: [
        {
          workId: WORK_ID,
          unitId: "chinese/bx0/u1/jing-ye-si/s2",
          updatedAt: "2026-01-02T10:00:00.000Z",
        },
      ],
    };

    const result = reconcileLearningState(pack, state);

    expect(result.migrated).toBe(true);
    expect(result.state.walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" },
    ]);
    expect(result.state.reviews[0]!.unitId).toBe(S1);
    expect(state.walkPositions![0]!.unitId).toBe("chinese/bx0/u1/jing-ye-si/s2");
  });

  it("作品不存在时丢弃该条位置，其余位置保留", () => {
    const pack = migrationPack([]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [
        { workId: "chinese/bx1/u1/gone", unitId: "chinese/bx1/u1/gone/s1", updatedAt: "2026-01-02T10:00:00.000Z" },
        { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-01T10:00:00.000Z" },
      ],
    };

    const result = reconcileLearningState(pack, state);

    expect(result.migrated).toBe(true);
    expect(result.state.walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-01-01T10:00:00.000Z" },
    ]);
  });

  it("映射不到的复习单元或不属于该作品的单元时丢弃该条", () => {
    const pack = migrationPack([]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [
        { workId: WORK_ID, unitId: "chinese/bx1/u1/jing-ye-si/s9", updatedAt: "2026-01-02T10:00:00.000Z" },
        { workId: WORK_ID, unitId: "chinese/bx1/u1/jing-ye-si/s1", updatedAt: "2026-01-01T10:00:00.000Z" },
      ],
    };

    const result = reconcileLearningState(pack, state);

    expect(result.migrated).toBe(true);
    expect(result.state.walkPositions).toEqual([
      { workId: WORK_ID, unitId: S1, updatedAt: "2026-01-01T10:00:00.000Z" },
    ]);
  });

  it("位置有效时迁移对齐不改动状态且 migrated 为 false", () => {
    const pack = migrationPack([]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: [{ workId: WORK_ID, unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" }],
    };

    const result = reconcileLearningState(pack, state);

    expect(result.migrated).toBe(false);
    expect(result.state).toEqual(state);
  });

  it("没有位置字段的状态不会凭空多出位置字段", () => {
    const pack = migrationPack([]);
    const result = reconcileLearningState(pack, createEmptyState());
    expect(result.state).not.toHaveProperty("walkPositions");
  });
});

describe("推进位置：解析为顺序队列下标", () => {
  const ANNOTATION_WORK_ID = "chinese/bx1/u1/shu-dao-nan";
  const A_S1 = `${ANNOTATION_WORK_ID}/s1`;
  const A_S1_T = `${ANNOTATION_WORK_ID}/s1.t`;
  const A_S2_A1 = `${ANNOTATION_WORK_ID}/s2.a1`;
  const annotationPack = importContentPack(
    JSON.stringify({
      schema: "study-app/pack@1",
      id: "annotation-translation",
      name: "注释与翻译内容包",
      version: "1.0.0",
      license: "CC0-1.0",
      books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
      units: { "bx1/u1": { name: "第一单元" } },
      works: [
        {
          id: "shu-dao-nan",
          subject: "chinese",
          book: "bx1",
          unit: "u1",
          title: "蜀道难",
          author: "李白",
          kind: "poem",
          sentences: [
            {
              anchor: "s1",
              text: "噫吁嚱，危乎高哉！",
              annotations: [
                { anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" },
                { anchor: "s1.a2", term: "危", text: "高。" },
              ],
              translation: "啊呀呀，多么高峻！",
            },
            {
              anchor: "s2",
              text: "蜀道之难，难于上青天。",
              annotations: [{ anchor: "s2.a1", term: "难于", text: "比……还难。" }],
            },
          ],
        },
      ],
    }),
  );

  function stateWithPositionsFor(
    workId: string,
    positions: Array<{ unitId: string; updatedAt: string }>,
  ): LearningState {
    return {
      schema: "study-app/state@1",
      reviews: [],
      walkPositions: positions.map((position) => ({ workId, ...position })),
    };
  }

  it("位置解析成逐篇推进顺序队列里的下标", () => {
    const state = stateWithPositionsFor(ANNOTATION_WORK_ID, [
      { unitId: A_S1_T, updatedAt: "2026-01-02T10:00:00.000Z" },
    ]);
    const queue = buildReviewQueue(annotationPack, state, { workId: ANNOTATION_WORK_ID });

    const index = resolveWalkPositionIndex(annotationPack, state, ANNOTATION_WORK_ID);

    expect(index).toBe(3);
    expect(queue.items[index]!.unitId).toBe(A_S1_T);
  });

  it("没有位置时从第一个单元开始（下标 0）", () => {
    expect(resolveWalkPositionIndex(annotationPack, createEmptyState(), ANNOTATION_WORK_ID)).toBe(0);
  });

  it("位置指向的复习单元不存在时，退到该作品内仍存在且最新的有效位置", () => {
    const state = stateWithPositionsFor(ANNOTATION_WORK_ID, [
      { unitId: `${ANNOTATION_WORK_ID}/s9`, updatedAt: "2026-01-03T10:00:00.000Z" },
      { unitId: A_S2_A1, updatedAt: "2026-01-02T10:00:00.000Z" },
      { unitId: A_S1, updatedAt: "2026-01-01T10:00:00.000Z" },
    ]);

    expect(resolveWalkPositionIndex(annotationPack, state, ANNOTATION_WORK_ID)).toBe(5);
  });

  it("该作品内的位置全部失效或不存在该作品的位置时，从第一个单元开始", () => {
    const invalid = stateWithPositionsFor(ANNOTATION_WORK_ID, [
      { unitId: `${ANNOTATION_WORK_ID}/s9`, updatedAt: "2026-01-03T10:00:00.000Z" },
    ]);
    expect(resolveWalkPositionIndex(annotationPack, invalid, ANNOTATION_WORK_ID)).toBe(0);

    const otherWork = stateWithPositionsFor(WORK_ID, [
      { unitId: S2, updatedAt: "2026-01-02T10:00:00.000Z" },
    ]);
    expect(resolveWalkPositionIndex(annotationPack, otherWork, ANNOTATION_WORK_ID)).toBe(0);
  });
});

describe("推进位置：与其他状态变更正交", () => {
  it("记录复习不改动推进位置", () => {
    const state = stateWithPositions();

    const next = recordReview(pack, state, S1, "remember", "2026-12-20T03:00:00.000Z");

    expect(next.walkPositions).toEqual(state.walkPositions);
  });
});

describe("推进位置：学习状态文件校验", () => {
  it("解析时把位置时间规范化为 UTC，没有位置字段的旧文件照常解析", () => {
    const parsed = parseLearningState(
      JSON.stringify({
        schema: "study-app/learning-state@1",
        exportedAt: "2026-12-21T00:00:00.000Z",
        pack: { id: "minimal", version: "1.0.0" },
        reviews: [],
        walkPositions: [
          { workId: WORK_ID, unitId: S2, updatedAt: "2026-12-20T11:00:00+08:00" },
        ],
      }),
    );
    expect(parsed.state.walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-12-20T03:00:00.000Z" },
    ]);

    const legacy = parseLearningState(
      JSON.stringify({
        schema: "study-app/learning-state@1",
        exportedAt: "2026-12-21T00:00:00.000Z",
        pack: { id: "minimal", version: "1.0.0" },
        reviews: [],
      }),
    );
    expect(legacy.state).not.toHaveProperty("walkPositions");
  });

  const invalidPositions: Array<{ name: string; walkPositions: unknown }> = [
    { name: "不是数组", walkPositions: {} },
    { name: "项不是对象", walkPositions: ["bad"] },
    { name: "workId 缺失", walkPositions: [{ unitId: S1, updatedAt: "2026-12-20T03:00:00.000Z" }] },
    { name: "workId 为空", walkPositions: [{ workId: " ", unitId: S1, updatedAt: "2026-12-20T03:00:00.000Z" }] },
    { name: "unitId 缺失", walkPositions: [{ workId: WORK_ID, updatedAt: "2026-12-20T03:00:00.000Z" }] },
    { name: "unitId 为空", walkPositions: [{ workId: WORK_ID, unitId: "", updatedAt: "2026-12-20T03:00:00.000Z" }] },
    { name: "updatedAt 缺失", walkPositions: [{ workId: WORK_ID, unitId: S1 }] },
    { name: "updatedAt 不是时间", walkPositions: [{ workId: WORK_ID, unitId: S1, updatedAt: "昨天" }] },
    { name: "updatedAt 缺时区", walkPositions: [{ workId: WORK_ID, unitId: S1, updatedAt: "2026-12-20T03:00:00" }] },
  ];

  it.each(invalidPositions)("拒绝非法位置字段：$name", ({ walkPositions }) => {
    const file = {
      schema: "study-app/learning-state@1",
      exportedAt: "2026-12-21T00:00:00.000Z",
      pack: { id: "minimal", version: "1.0.0" },
      reviews: [],
      walkPositions,
    };
    expect(() => parseLearningState(JSON.stringify(file))).toThrow(LearningStateFileError);
  });

  it("序列化时拒绝非法位置并规范化合法时间", () => {
    const pack = importContentPack(createPackJson());
    expect(() =>
      serializeLearningState(
        {
          schema: "study-app/state@1",
          reviews: [],
          walkPositions: [{ workId: "", unitId: S1, updatedAt: "2026-12-20T03:00:00.000Z" }],
        },
        pack,
      ),
    ).toThrow(LearningStateFileError);
    expect(() =>
      serializeLearningState(
        {
          schema: "study-app/state@1",
          reviews: [],
          walkPositions: [{ workId: WORK_ID, unitId: S1, updatedAt: "not-a-time" }],
        },
        pack,
      ),
    ).toThrow(LearningStateFileError);

    const text = serializeLearningState(
      {
        schema: "study-app/state@1",
        reviews: [],
        walkPositions: [
          { workId: WORK_ID, unitId: S2, updatedAt: "2026-12-20T11:00:00+08:00" },
        ],
      },
      pack,
      { exportedAt: "2026-12-21T00:00:00.000Z" },
    );
    expect((JSON.parse(text) as Record<string, unknown>).walkPositions).toEqual([
      { workId: WORK_ID, unitId: S2, updatedAt: "2026-12-20T03:00:00.000Z" },
    ]);
  });
});
