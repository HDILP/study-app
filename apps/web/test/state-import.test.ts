import { describe, expect, it } from "vitest";
import {
  createEmptyState,
  importContentPack,
  recordReview,
  serializeLearningState,
} from "@study-app/core";
import { importLearningStateText } from "../src/stateImport";

function packJson(options: { migrations?: Array<{ from: string; to: string }>; prefix?: string } = {}) {
  const prefix = options.prefix ?? "bx1";
  return JSON.stringify({
    schema: "study-app/pack@1",
    id: "state-import",
    name: "状态导入测试包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: { [prefix]: { subject: "chinese", name: "统编版必修上册" } },
    units: { [`${prefix}/u1`]: { name: "第一单元" } },
    migrations: options.migrations ?? [],
    works: [
      {
        id: "jing-ye-si",
        subject: "chinese",
        book: prefix,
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
  });
}

const pack = importContentPack(packJson());
const S1 = "chinese/bx1/u1/jing-ye-si/s1";
const S2 = "chinese/bx1/u1/jing-ye-si/s2";
const NOW = new Date("2026-01-10T12:00:00.000Z");

function fileFor(
  state = recordReview(pack, createEmptyState(), S1, "remember", "2026-01-10T10:00:00.000Z"),
  exportedAt = NOW,
): string {
  return serializeLearningState(state, pack, { exportedAt });
}

describe("导入学习状态：内容包对齐与双向时钟校验", () => {
  it("把导入记录与当前状态合并", () => {
    const current = recordReview(pack, createEmptyState(), S2, "remember", "2026-01-09T10:00:00.000Z");
    const result = importLearningStateText(pack, current, fileFor(), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.reviews.map((record) => record.unitId)).toEqual([S1, S2]);
    expect(result.warning).toBeUndefined();
  });

  it("reconcile 失败时中止导入并给出错误，不静默丢弃记录", () => {
    const current = createEmptyState();
    const unmapped = serializeLearningState(
      {
        schema: "study-app/state@1",
        reviews: [
          {
            unitId: "chinese/bx1/u1/jing-ye-si/s9",
            reviewedAt: "2026-01-10T10:00:00.000Z",
            rating: "remember",
          },
        ],
      },
      pack,
      { exportedAt: NOW },
    );
    const result = importLearningStateText(pack, current, unmapped, NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect("error" in result && result.error).toContain("s9");
  });

  it("有迁移映射时先迁移学习状态再合并", () => {
    const migratedPack = importContentPack(
      packJson({
        migrations: [{ from: "chinese/bx0/", to: "chinese/bx1/" }],
      }),
    );
    const oldUnit = "chinese/bx0/u1/jing-ye-si/s1";
    const oldFile = serializeLearningState(
      recordReview(migratedPack, createEmptyState(), S1, "remember", "2026-01-10T10:00:00.000Z"),
      migratedPack,
      { exportedAt: NOW },
    ).replaceAll(S1, oldUnit);
    const result = importLearningStateText(migratedPack, createEmptyState(), oldFile, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.reviews.map((record) => record.unitId)).toEqual([S1]);
  });

  it("exportedAt 与本机时间相差过大（慢时钟）时要求确认，确认后继续导入", () => {
    const lagging = serializeLearningState(
      recordReview(pack, createEmptyState(), S1, "remember", "2026-01-10T08:00:00.000Z"),
      pack,
      { exportedAt: "2026-01-10T09:00:00.000Z" },
    );
    const pending = importLearningStateText(pack, createEmptyState(), lagging, NOW);
    expect(pending.ok).toBe(false);
    if (pending.ok) return;
    expect("needsConfirmation" in pending && pending.needsConfirmation).toBe(true);
    if ("warning" in pending) expect(pending.warning).toContain("时钟");

    const confirmed = importLearningStateText(pack, createEmptyState(), lagging, NOW, {
      confirmSkew: true,
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    expect(confirmed.warning).toBeDefined();
    expect(confirmed.state.reviews).toHaveLength(1);
  });

  it("导出时间远在未来（快时钟/慢时钟）同样提示", () => {
    const future = serializeLearningState(createEmptyState(), pack, {
      exportedAt: "2026-01-10T15:00:00.000Z",
    });
    const pending = importLearningStateText(pack, createEmptyState(), future, NOW);
    expect(pending.ok).toBe(false);
    if (pending.ok) return;
    expect("needsConfirmation" in pending && pending.needsConfirmation).toBe(true);
  });

  it("格式错误的学习状态文件返回错误", () => {
    const result = importLearningStateText(pack, createEmptyState(), "{not json", NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect("error" in result && result.error.length > 0).toBe(true);
  });
});
