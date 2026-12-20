import { describe, expect, it } from "vitest";
import {
  LearningStateFileError,
  createEmptyState,
  importContentPack,
  parseLearningState,
  recordReview,
  serializeLearningState,
} from "../src/index";
import { createPackJson } from "./fixtures";

const UNIT_S1 = "chinese/bx1/u1/jing-ye-si/s1";
const UNIT_S2 = "chinese/bx1/u1/jing-ye-si/s2";

describe("学习状态导出与导入", () => {
  it("序列化后解析得到相同的复习记录、内容包版本与导出时间", () => {
    const pack = importContentPack(createPackJson());
    const state = recordReview(
      pack,
      recordReview(pack, createEmptyState(), UNIT_S1, "remember", "2026-12-20T03:00:00.000Z"),
      UNIT_S2,
      "forgot",
      "2026-12-20T03:05:00.000Z",
    );

    const text = serializeLearningState(state, pack, { exportedAt: "2026-12-21T00:00:00.000Z" });
    const file = JSON.parse(text) as Record<string, unknown>;

    expect(file.schema).toBe("study-app/learning-state@1");
    expect(file.pack).toEqual({ id: "minimal", version: "1.0.0" });
    expect(file.exportedAt).toBe("2026-12-21T00:00:00.000Z");
    expect(file.reviews).toEqual(state.reviews);
    expect(file).not.toHaveProperty("characterErrors");
    expect(file).not.toHaveProperty("settings");

    const parsed = parseLearningState(text);
    expect(parsed.pack).toEqual({ id: "minimal", version: "1.0.0" });
    expect(parsed.exportedAt).toBe("2026-12-21T00:00:00.000Z");
    expect(parsed.state).toEqual(state);
    expect(parsed.settings).toBeUndefined();
  });
});


function validFileObject(): Record<string, any> {
  return {
    schema: "study-app/learning-state@1",
    exportedAt: "2026-12-21T00:00:00.000Z",
    pack: { id: "minimal", version: "1.0.0" },
    reviews: [
      { unitId: UNIT_S1, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" },
    ],
  };
}

describe("学习状态文件格式校验", () => {
  it("解析第三方文件：接受三种评分、错字和部分设置，并规范化时间与设置默认值", () => {
    const raw = {
      schema: "study-app/learning-state@1",
      exportedAt: "2026-12-21T08:00:00+08:00",
      pack: { id: "gaokao-2026", version: "2026.1" },
      reviews: [
        { unitId: UNIT_S1, reviewedAt: "2026-12-20T11:00:00+08:00", rating: "remember" },
        { unitId: UNIT_S1, reviewedAt: "2026-12-20T11:05:00+08:00", rating: "wrong" },
        { unitId: UNIT_S2, reviewedAt: "2026-12-20T11:10:00+08:00", rating: "forgot" },
      ],
      characterErrors: [
        { sentenceUnitId: UNIT_S1, charIndex: 1, char: "前", markedAt: "2026-12-20T11:05:00+08:00" },
      ],
      settings: { examDate: "2026-06-07" },
    };

    const parsed = parseLearningState(JSON.stringify(raw));

    expect(parsed.pack).toEqual({ id: "gaokao-2026", version: "2026.1" });
    expect(parsed.exportedAt).toBe("2026-12-21T00:00:00.000Z");
    expect(parsed.state).toEqual({
      schema: "study-app/state@1",
      reviews: [
        { unitId: UNIT_S1, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" },
        { unitId: UNIT_S1, reviewedAt: "2026-12-20T03:05:00.000Z", rating: "wrong" },
        { unitId: UNIT_S2, reviewedAt: "2026-12-20T03:10:00.000Z", rating: "forgot" },
      ],
      characterErrors: [
        { sentenceUnitId: UNIT_S1, charIndex: 1, char: "前", markedAt: "2026-12-20T03:05:00.000Z" },
      ],
    });
    expect(parsed.settings).toEqual({ examDate: "2026-06-07", dailyCap: 100, errorMarkingEnabled: true });
  });

  it("序列化包含错字与设置，并补全设置默认值", () => {
    const pack = importContentPack(createPackJson());
    const state = {
      schema: "study-app/state@1" as const,
      reviews: [],
      characterErrors: [
        { sentenceUnitId: UNIT_S1, charIndex: 3, char: "月", markedAt: "2026-12-20T03:05:00+08:00" },
      ],
    };

    const text = serializeLearningState(state, pack, {
      exportedAt: new Date("2026-12-21T00:00:00.000Z"),
      settings: { dailyCap: 50 },
    });
    const file = JSON.parse(text) as Record<string, unknown>;

    expect(file.characterErrors).toEqual([
      { sentenceUnitId: UNIT_S1, charIndex: 3, char: "月", markedAt: "2026-12-19T19:05:00.000Z" },
    ]);
    expect(file.settings).toEqual({ examDate: null, dailyCap: 50, errorMarkingEnabled: true });

    const parsed = parseLearningState(text);
    expect(parsed.state).toEqual({
      schema: "study-app/state@1",
      reviews: [],
      characterErrors: [
        { sentenceUnitId: UNIT_S1, charIndex: 3, char: "月", markedAt: "2026-12-19T19:05:00.000Z" },
      ],
    });
    expect(parsed.settings).toEqual({ examDate: null, dailyCap: 50, errorMarkingEnabled: true });
  });

  it("未指定 exportedAt 时使用当前时间", () => {
    const pack = importContentPack(createPackJson());
    const text = serializeLearningState(createEmptyState(), pack);
    const parsed = parseLearningState(text);

    expect(Math.abs(Date.now() - Date.parse(parsed.exportedAt))).toBeLessThan(5000);
  });

  it("拒绝不是合法 JSON 或不是对象的文件，抛出 LearningStateFileError", () => {
    expect(() => parseLearningState("{bad json")).toThrow(LearningStateFileError);
    expect(() => parseLearningState("[]")).toThrow(LearningStateFileError);
    expect(() => parseLearningState("null")).toThrow(LearningStateFileError);
    expect(() => parseLearningState("\"text\"")).toThrow(LearningStateFileError);
  });

  const invalidCases: Array<{ name: string; mutate: (file: Record<string, any>) => void }> = [];
  const addCase = (name: string, mutate: (file: Record<string, any>) => void) => {
    invalidCases.push({ name, mutate });
  };

  addCase("schema 缺失", (f) => delete f.schema);
  addCase("schema 不受支持", (f) => (f.schema = "study-app/learning-state@2"));
  addCase("schema 不是字符串", (f) => (f.schema = 1));
  addCase("exportedAt 缺失", (f) => delete f.exportedAt);
  addCase("exportedAt 不是时间戳", (f) => (f.exportedAt = "2026-12-21"));
  addCase("exportedAt 不是 ISO 时间", (f) => (f.exportedAt = "2026/12/21 00:00:00"));
  addCase("exportedAt 日期不存在", (f) => (f.exportedAt = "2026-02-30T00:00:00.000Z"));
  addCase("exportedAt 缺时区", (f) => (f.exportedAt = "2026-12-21T00:00:00.000"));
  addCase("pack 缺失", (f) => delete f.pack);
  addCase("pack 不是对象", (f) => (f.pack = "minimal"));
  addCase("pack.id 缺失", (f) => delete f.pack.id);
  addCase("pack.id 为空", (f) => (f.pack.id = "  "));
  addCase("pack.id 不是字符串", (f) => (f.pack.id = 42));
  addCase("pack.version 缺失", (f) => delete f.pack.version);
  addCase("reviews 缺失", (f) => delete f.reviews);
  addCase("reviews 不是数组", (f) => (f.reviews = {}));
  addCase("review 不是对象", (f) => (f.reviews = ["bad"]));
  addCase("review.unitId 缺失", (f) => delete f.reviews[0].unitId);
  addCase("review.unitId 为空", (f) => (f.reviews[0].unitId = ""));
  addCase("review.reviewedAt 不是时间戳", (f) => (f.reviews[0].reviewedAt = "2026-12-20 03:00"));
  addCase("review.reviewedAt 日期不存在", (f) => (f.reviews[0].reviewedAt = "2026-13-01T00:00:00.000Z"));
  addCase("review.rating 不在评分枚举内", (f) => (f.reviews[0].rating = "good"));
  addCase("review.rating 不是字符串", (f) => (f.reviews[0].rating = 1));
  addCase("characterErrors 不是数组", (f) => (f.characterErrors = {}));
  addCase("characterError 不是对象", (f) => (f.characterErrors = ["bad"]));
  addCase("characterError.sentenceUnitId 缺失", (f) => (f.characterErrors = [{ charIndex: 0, char: "前", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.sentenceUnitId 为空", (f) => (f.characterErrors = [{ sentenceUnitId: "", charIndex: 0, char: "前", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.charIndex 为负数", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: -1, char: "前", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.charIndex 不是整数", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: 1.5, char: "前", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.charIndex 不是数字", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: "1", char: "前", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.char 为空", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: 0, char: "", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.char 多于一个字", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: 0, char: "前后", markedAt: "2026-12-20T03:00:00.000Z" }]));
  addCase("characterError.markedAt 不是时间戳", (f) => (f.characterErrors = [{ sentenceUnitId: UNIT_S1, charIndex: 0, char: "前", markedAt: "昨天" }]));
  addCase("settings 不是对象", (f) => (f.settings = "default"));
  addCase("settings 为 null", (f) => (f.settings = null));
  addCase("settings.examDate 格式不对", (f) => (f.settings = { examDate: "2026/06/07" }));
  addCase("settings.examDate 日期不存在", (f) => (f.settings = { examDate: "2026-02-30" }));
  addCase("settings.examDate 不是字符串", (f) => (f.settings = { examDate: 20260607 }));
  addCase("settings.dailyCap 为零", (f) => (f.settings = { dailyCap: 0 }));
  addCase("settings.dailyCap 为负数", (f) => (f.settings = { dailyCap: -5 }));
  addCase("settings.dailyCap 不是整数", (f) => (f.settings = { dailyCap: 10.5 }));
  addCase("settings.dailyCap 不是数字", (f) => (f.settings = { dailyCap: "100" }));
  addCase("settings.errorMarkingEnabled 不是布尔值", (f) => (f.settings = { errorMarkingEnabled: "yes" }));

  it.each(invalidCases)("拒绝非法学习状态文件：$name", ({ mutate }) => {
    const file = validFileObject();
    mutate(file);
    expect(() => parseLearningState(JSON.stringify(file))).toThrow(LearningStateFileError);
  });

  it("序列化时拒绝非法时间与设置", () => {
    const pack = importContentPack(createPackJson());
    const state = createEmptyState();
    expect(() =>
      serializeLearningState(state, pack, { exportedAt: "不是时间" }),
    ).toThrow(LearningStateFileError);
    expect(() =>
      serializeLearningState(state, pack, { exportedAt: new Date("invalid") }),
    ).toThrow(LearningStateFileError);
    expect(() =>
      serializeLearningState(state, pack, { settings: { dailyCap: 0 } }),
    ).toThrow(LearningStateFileError);
    expect(() =>
      serializeLearningState(state, pack, { settings: { examDate: "2026-02-30" } }),
    ).toThrow(LearningStateFileError);
  });
});

describe("导入后继续复习再导出", () => {
  it("保留已有错字记录，并允许答错评分写入新状态", () => {
    const pack = importContentPack(createPackJson());
    const imported = parseLearningState(
      JSON.stringify({
        schema: "study-app/learning-state@1",
        exportedAt: "2026-12-21T00:00:00.000Z",
        pack: { id: "minimal", version: "1.0.0" },
        reviews: [{ unitId: UNIT_S1, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" }],
        characterErrors: [
          { sentenceUnitId: UNIT_S1, charIndex: 1, char: "前", markedAt: "2026-12-20T03:00:00.000Z" },
        ],
      }),
    );

    const nextState = recordReview(pack, imported.state, UNIT_S2, "wrong", "2026-12-21T04:00:00.000Z");
    const reexported = parseLearningState(serializeLearningState(nextState, pack));

    expect(reexported.state.reviews).toHaveLength(2);
    expect(reexported.state.reviews[1]).toEqual({
      unitId: UNIT_S2,
      reviewedAt: "2026-12-21T04:00:00.000Z",
      rating: "wrong",
    });
    expect(reexported.state.characterErrors).toEqual([
      { sentenceUnitId: UNIT_S1, charIndex: 1, char: "前", markedAt: "2026-12-20T03:00:00.000Z" },
    ]);
  });
});
