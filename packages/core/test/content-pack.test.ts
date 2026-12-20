import { describe, expect, it } from "vitest";
import { ContentPackError, ReviewError, createEmptyState, importContentPack, recordReview } from "../src/index";

const basePack = {
  schema: "study-app/pack@1",
  id: "minimal",
  name: "最小内容包",
  version: "1.0.0",
  license: "CC0-1.0",
  books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
  units: { "bx1/u1": { name: "第一单元" } },
  works: [
    {
      id: "jing-ye-si",
      subject: "chinese",
      book: "bx1",
      unit: "u1",
      title: "静夜思",
      author: "李白",
      kind: "poem",
      sentences: [{ anchor: "s1", text: "床前明月光，疑是地上霜。" }],
    },
  ],
};

function clonePack(): typeof basePack {
  return JSON.parse(JSON.stringify(basePack)) as typeof basePack;
}

describe("内容包导入校验", () => {
  it("拒绝不是 JSON、schema 不对或引用不存在教材单元的内容包", () => {
    expect(() => importContentPack("{bad json")).toThrow(ContentPackError);

    const wrongSchema = clonePack() as Record<string, unknown>;
    wrongSchema.schema = "study-app/pack@999";
    expect(() => importContentPack(JSON.stringify(wrongSchema))).toThrow(ContentPackError);

    const unknownBook = clonePack();
    unknownBook.works[0]!.book = "missing";
    expect(() => importContentPack(JSON.stringify(unknownBook))).toThrow(ContentPackError);

    const unknownUnit = clonePack();
    unknownUnit.works[0]!.unit = "u9";
    expect(() => importContentPack(JSON.stringify(unknownUnit))).toThrow(ContentPackError);
  });

  it("拒绝同一作品内重复的句子锚点", () => {
    const duplicate = clonePack();
    duplicate.works[0]!.sentences = [
      { anchor: "s1", text: "床前明月光，疑是地上霜。" },
      { anchor: "s1", text: "举头望明月，低头思故乡。" },
    ];
    expect(() => importContentPack(JSON.stringify(duplicate))).toThrow(ContentPackError);
  });
});

describe("评分校验", () => {
  it("拒绝不存在的复习单元", () => {
    const pack = importContentPack(JSON.stringify(basePack));
    expect(() =>
      recordReview(pack, createEmptyState(), "chinese/bx1/u1/jing-ye-si/s9", "remember", "2026-12-20T03:00:00.000Z"),
    ).toThrow(ReviewError);
  });
});
