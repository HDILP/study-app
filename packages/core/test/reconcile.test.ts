import { describe, expect, it } from "vitest";
import {
  PackMigrationError,
  importContentPack,
  reconcileLearningState,
  type ContentPack,
  type LearningState,
} from "../src/index";

function makePack(migrations: Array<{ from: string; to: string }> = []): ContentPack {
  return importContentPack(
    JSON.stringify({
      schema: "study-app/pack@1",
      id: "migration-pack",
      name: "迁移测试包",
      version: "1.0.0",
      license: "CC0-1.0",
      books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
      units: { "bx1/u1": { name: "第一单元" } },
      migrations,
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
      ],
    }),
  );
}

const NEW_SENTENCE = "chinese/bx1/u1/jing-ye-si/s1";

describe("reconcileLearningState", () => {
  it("按前缀迁移复习记录和错字的句子 id，并保留其余字段", () => {
    const pack = makePack([{ from: "chinese/bx0/u0/", to: "chinese/bx1/u1/" }]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx0/u0/jing-ye-si/s1",
          reviewedAt: "2026-12-19T03:00:00.000Z",
          rating: "remember",
        },
        {
          unitId: "chinese/bx0/u0/jing-ye-si/s1.e2",
          reviewedAt: "2026-12-19T04:00:00.000Z",
          rating: "forgot",
        },
      ],
      characterErrors: [
        {
          sentenceUnitId: "chinese/bx0/u0/jing-ye-si/s1",
          charIndex: 2,
          char: "明",
          markedAt: "2026-12-19T03:30:00.000Z",
        },
      ],
    };

    const result = reconcileLearningState(pack, state);
    expect(result.migrated).toBe(true);
    expect(result.state.reviews).toEqual([
      {
        unitId: "chinese/bx1/u1/jing-ye-si/s1",
        reviewedAt: "2026-12-19T03:00:00.000Z",
        rating: "remember",
      },
      {
        unitId: "chinese/bx1/u1/jing-ye-si/s1.e2",
        reviewedAt: "2026-12-19T04:00:00.000Z",
        rating: "forgot",
      },
    ]);
    expect(result.state.characterErrors).toEqual([
      {
        sentenceUnitId: "chinese/bx1/u1/jing-ye-si/s1",
        charIndex: 2,
        char: "明",
        markedAt: "2026-12-19T03:30:00.000Z",
      },
    ]);
    expect(state.reviews[0]!.unitId).toBe("chinese/bx0/u0/jing-ye-si/s1");
  });

  it("精确匹配迁移，且不以 / 结尾的 from 不按前缀匹配", () => {
    const pack = makePack([
      { from: "chinese/bx1/u1/jing-ye-si/s1", to: "chinese/bx1/u1/jing-ye-si/s2" },
      { from: "chinese/bx1/u10", to: "chinese/bx1/u1" },
    ]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx1/u10/jing-ye-si/s1",
          reviewedAt: "2026-12-19T03:00:00.000Z",
          rating: "remember",
        },
      ],
    };
    expect(() => reconcileLearningState(pack, state)).toThrow(PackMigrationError);
  });

  it("幂等：对已迁移状态再次调用不再改变且 migrated 为 false", () => {
    const pack = makePack([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx0/u1/jing-ye-si/s1",
          reviewedAt: "2026-12-19T03:00:00.000Z",
          rating: "remember",
        },
      ],
    };
    const first = reconcileLearningState(pack, state);
    expect(first.migrated).toBe(true);
    const second = reconcileLearningState(pack, first.state);
    expect(second.migrated).toBe(false);
    expect(second.state).toEqual(first.state);
  });

  it("迁移后仍有无法解析的 id 时抛错并列出 id", () => {
    const pack = makePack([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx0/u1/jing-ye-si/s1",
          reviewedAt: "2026-12-19T03:00:00.000Z",
          rating: "remember",
        },
        {
          unitId: "chinese/bx1/u1/jing-ye-si/s9",
          reviewedAt: "2026-12-19T03:05:00.000Z",
          rating: "forgot",
        },
        {
          unitId: "english/yybx1/u1/w404",
          reviewedAt: "2026-12-19T03:06:00.000Z",
          rating: "forgot",
        },
      ],
    };
    let caught: unknown;
    try {
      reconcileLearningState(pack, state);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PackMigrationError);
    const message = (caught as Error).message;
    expect(message).toContain("chinese/bx1/u1/jing-ye-si/s9");
    expect(message).toContain("english/yybx1/u1/w404");
  });

  it("错字字符下标越界或字符与原句不符时拒绝导入", () => {
    const pack = makePack();
    const base: LearningState = {
      schema: "study-app/state@1",
      reviews: [],
      characterErrors: [
        {
          sentenceUnitId: NEW_SENTENCE,
          charIndex: 1,
          char: "前",
          markedAt: "2026-12-19T03:30:00.000Z",
        },
      ],
    };
    expect(reconcileLearningState(pack, base).migrated).toBe(false);

    const wrongChar: LearningState = {
      ...base,
      characterErrors: [{ ...base.characterErrors![0]!, char: "后" }],
    };
    expect(() => reconcileLearningState(pack, wrongChar)).toThrow(PackMigrationError);

    const outOfRange: LearningState = {
      ...base,
      characterErrors: [{ ...base.characterErrors![0]!, charIndex: 99, char: "" }],
    };
    expect(() => reconcileLearningState(pack, outOfRange)).toThrow(PackMigrationError);

    const notSentence: LearningState = {
      ...base,
      characterErrors: [{ ...base.characterErrors![0]!, sentenceUnitId: "chinese/bx1/u1/jing-ye-si/s1.a1" }],
    };
    expect(() => reconcileLearningState(pack, notSentence)).toThrow(PackMigrationError);
  });

  it("已迁移的错字单元复习记录可被识别（由 characterErrors 派生）", () => {
    const pack = makePack([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/bx0/u1/jing-ye-si/s1.e2",
          reviewedAt: "2026-12-19T04:00:00.000Z",
          rating: "remember",
        },
      ],
      characterErrors: [
        {
          sentenceUnitId: "chinese/bx0/u1/jing-ye-si/s1",
          charIndex: 2,
          char: "明",
          markedAt: "2026-12-19T03:30:00.000Z",
        },
      ],
    };
    const result = reconcileLearningState(pack, state);
    expect(result.state.reviews[0]!.unitId).toBe("chinese/bx1/u1/jing-ye-si/s1.e2");

    const orphan: LearningState = { ...state, characterErrors: [] };
    expect(() => reconcileLearningState(pack, orphan)).toThrow(PackMigrationError);
  });

  it("支持连续迁移规则", () => {
    const pack = makePack([
      { from: "chinese/old/", to: "chinese/mid/" },
      { from: "chinese/mid/", to: "chinese/bx1/" },
    ]);
    const state: LearningState = {
      schema: "study-app/state@1",
      reviews: [
        {
          unitId: "chinese/old/u1/jing-ye-si/s1",
          reviewedAt: "2026-12-19T03:00:00.000Z",
          rating: "remember",
        },
      ],
    };
    const result = reconcileLearningState(pack, state);
    expect(result.state.reviews[0]!.unitId).toBe("chinese/bx1/u1/jing-ye-si/s1");
  });
});
