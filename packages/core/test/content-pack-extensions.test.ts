import { describe, expect, it } from "vitest";
import {
  ContentPackError,
  importContentPack,
  listUnits,
  listWorks,
  resolveUnit,
  summarizeWork,
  unitIdFor,
  type ContentPack,
} from "../src/index";

function extendedPackObject(): any {
  return {
    schema: "study-app/pack@1",
    id: "extended",
    name: "扩展内容包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "统编版必修上册" },
      yybx1: { subject: "english", name: "人教版必修一" },
    },
    units: {
      "bx1/u1": { name: "第一单元" },
      "yybx1/u1": { name: "Unit 1" },
    },
    migrations: [{ from: "chinese/bx0/", to: "chinese/bx1/" }],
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
      {
        id: "words",
        subject: "english",
        book: "yybx1",
        unit: "u1",
        title: "Unit 1 单词",
        author: "人教版必修一",
        kind: "word-list",
        sentences: [],
        vocabulary: [
          {
            anchor: "w001",
            term: "abandon",
            phonetic: "/əˈbændən/",
            pos: "v.",
            meaning: "放弃；抛弃",
          },
          { anchor: "w002", term: "ability", meaning: "能力；才能" },
        ],
      },
      {
        id: "phrases",
        subject: "english",
        book: "yybx1",
        unit: "u1",
        title: "Unit 1 短语",
        author: "人教版必修一",
        kind: "phrase-list",
        vocabulary: [{ anchor: "p001", term: "take off", meaning: "起飞；脱下" }],
      },
    ],
  };
}

function importJson(value: unknown): ContentPack {
  return importContentPack(JSON.stringify(value));
}

describe("扩展内容包解析", () => {
  it("解析句子注释、翻译、英语词表与迁移表", () => {
    const pack = importJson(extendedPackObject());
    expect(pack.migrations).toEqual([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);

    const first = pack.works[0]!.sentences[0]!;
    expect(first.annotations).toEqual([
      { anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" },
      { anchor: "s1.a2", term: "危", text: "高。" },
    ]);
    expect(first.translation).toBe("啊呀呀，多么高峻！");
    expect(pack.works[0]!.sentences[1]!.translation).toBeUndefined();

    const words = pack.works[1]!;
    expect(words.id).toBe("english/yybx1/u1/words");
    expect(words.sentences).toEqual([]);
    expect(words.vocabulary).toHaveLength(2);
    expect(words.vocabulary![1]).toEqual({ anchor: "w002", term: "ability", meaning: "能力；才能" });

    const phrases = pack.works[2]!;
    expect(phrases.id).toBe("english/yybx1/u1/phrases");
    expect(phrases.sentences).toEqual([]);
    expect(phrases.vocabulary).toEqual([{ anchor: "p001", term: "take off", meaning: "起飞；脱下" }]);
  });

  it("接受可选保留字段 prompt（情境默写式提示，预留不实现）", () => {
    const raw = extendedPackObject();
    raw.works[0]!.sentences[0]!.prompt = "提示：蜀道之艰险";
    const pack = importJson(raw);
    expect(pack.works[0]!.sentences[0]!.prompt).toBe("提示：蜀道之艰险");
    expect(pack.works[0]!.sentences[1]!.prompt).toBeUndefined();
  });

  it("migrations 缺省为空数组，英语 sentences 可以省略", () => {
    const raw = extendedPackObject() as Record<string, unknown>;
    delete raw.migrations;
    const works = raw.works as Array<Record<string, unknown>>;
    delete works[2]!.sentences;
    const pack = importJson(raw);
    expect(pack.migrations).toEqual([]);
    expect(pack.works[2]!.sentences).toEqual([]);
  });

  it("unitIdFor 对英语自动省略作品层", () => {
    const pack = importJson(extendedPackObject());
    const chinese = pack.works[0]!;
    const words = pack.works[1]!;
    expect(unitIdFor(chinese, "s1")).toBe("chinese/bx1/u1/shu-dao-nan/s1");
    expect(unitIdFor(chinese, "s1.a1")).toBe("chinese/bx1/u1/shu-dao-nan/s1.a1");
    expect(unitIdFor(chinese, "s1.t")).toBe("chinese/bx1/u1/shu-dao-nan/s1.t");
    expect(unitIdFor(words, "w001")).toBe("english/yybx1/u1/w001");
  });

  it("resolveUnit 解析句子、注释、翻译、单词、短语", () => {
    const pack = importJson(extendedPackObject());

    const sentence = resolveUnit(pack, "chinese/bx1/u1/shu-dao-nan/s1");
    expect(sentence).toMatchObject({
      kind: "sentence",
      unitId: "chinese/bx1/u1/shu-dao-nan/s1",
      anchor: "s1",
      work: { id: "chinese/bx1/u1/shu-dao-nan" },
      sentence: { anchor: "s1" },
    });

    const annotation = resolveUnit(pack, "chinese/bx1/u1/shu-dao-nan/s1.a2");
    expect(annotation).toMatchObject({
      kind: "annotation",
      unitId: "chinese/bx1/u1/shu-dao-nan/s1.a2",
      anchor: "s1.a2",
      sentence: { anchor: "s1" },
      annotation: { term: "危", text: "高。" },
    });

    const translation = resolveUnit(pack, "chinese/bx1/u1/shu-dao-nan/s1.t");
    expect(translation).toMatchObject({
      kind: "translation",
      unitId: "chinese/bx1/u1/shu-dao-nan/s1.t",
      anchor: "s1.t",
      sentence: { anchor: "s1" },
    });

    expect(resolveUnit(pack, "chinese/bx1/u1/shu-dao-nan/s2.t")).toBeUndefined();
    expect(resolveUnit(pack, "english/yybx1/u1/w001")).toMatchObject({
      kind: "word",
      unitId: "english/yybx1/u1/w001",
      anchor: "w001",
      entry: { term: "abandon", meaning: "放弃；抛弃" },
    });
    expect(resolveUnit(pack, "english/yybx1/u1/p001")).toMatchObject({
      kind: "phrase",
      unitId: "english/yybx1/u1/p001",
      anchor: "p001",
      entry: { term: "take off", meaning: "起飞；脱下" },
    });
    expect(resolveUnit(pack, "english/yybx1/u1/w999")).toBeUndefined();
  });

  it("listUnits 按确定性顺序列出句子、注释、翻译与英语词条", () => {
    const pack = importJson(extendedPackObject());
    expect(listUnits(pack).map((unit) => [unit.kind, unit.unitId])).toEqual([
      ["sentence", "chinese/bx1/u1/shu-dao-nan/s1"],
      ["annotation", "chinese/bx1/u1/shu-dao-nan/s1.a1"],
      ["annotation", "chinese/bx1/u1/shu-dao-nan/s1.a2"],
      ["translation", "chinese/bx1/u1/shu-dao-nan/s1.t"],
      ["sentence", "chinese/bx1/u1/shu-dao-nan/s2"],
      ["annotation", "chinese/bx1/u1/shu-dao-nan/s2.a1"],
      ["word", "english/yybx1/u1/w001"],
      ["word", "english/yybx1/u1/w002"],
      ["phrase", "english/yybx1/u1/p001"],
    ]);
  });

  it("listWorks 与 summarizeWork 补充 kind 和 vocabulary", () => {
    const pack = importJson(extendedPackObject());
    const works = listWorks(pack);
    expect(works[0]).toMatchObject({
      id: "chinese/bx1/u1/shu-dao-nan",
      kind: "poem",
      sentences: ["噫吁嚱，危乎高哉！", "蜀道之难，难于上青天。"],
      annotationCount: 3,
      translationCount: 1,
    });
    expect(works[0]!.vocabulary).toBeUndefined();
    expect(works[1]).toMatchObject({
      id: "english/yybx1/u1/words",
      kind: "word-list",
      title: "Unit 1 单词",
      author: "人教版必修一",
      sentences: [],
    });
    expect(works[1]!.vocabulary).toHaveLength(2);
    expect(summarizeWork(pack, pack.works[2]!)).toMatchObject({
      kind: "phrase-list",
      vocabulary: [{ anchor: "p001", term: "take off", meaning: "起飞；脱下" }],
    });
  });
});

describe("扩展内容包校验", () => {
  it("拒绝注释锚点前缀不指向句子、格式错误或作品内重复", () => {
    const mismatch = extendedPackObject();
    mismatch.works[0]!.sentences[0]!.annotations[0]!.anchor = "s2.a1";
    expect(() => importJson(mismatch)).toThrow(ContentPackError);

    const missingPrefix = extendedPackObject();
    missingPrefix.works[0]!.sentences[0]!.annotations[0]!.anchor = "a1";
    expect(() => importJson(missingPrefix)).toThrow(ContentPackError);

    const duplicate = extendedPackObject();
    duplicate.works[0]!.sentences[1]!.annotations[0]!.anchor = "s1.a1";
    expect(() => importJson(duplicate)).toThrow(ContentPackError);

    const emptyTranslation = extendedPackObject();
    emptyTranslation.works[0]!.sentences[0]!.translation = "   ";
    expect(() => importJson(emptyTranslation)).toThrow(ContentPackError);

    const conflictingAnchor = extendedPackObject();
    conflictingAnchor.works[0]!.sentences[0]!.annotations[0]!.anchor = "s1.t";
    expect(() => importJson(conflictingAnchor)).toThrow(/冲突/);
    expect(() => importJson(conflictingAnchor)).toThrow(ContentPackError);
  });

  it("拒绝空的或非字符串的 prompt 字段", () => {
    const emptyPrompt = extendedPackObject();
    emptyPrompt.works[0]!.sentences[0]!.prompt = "   ";
    expect(() => importJson(emptyPrompt)).toThrow(ContentPackError);

    const nonStringPrompt = extendedPackObject() as any;
    nonStringPrompt.works[0]!.sentences[0]!.prompt = 42;
    expect(() => importJson(nonStringPrompt)).toThrow(ContentPackError);

    const nullPrompt = extendedPackObject() as any;
    nullPrompt.works[0]!.sentences[0]!.prompt = null;
    expect(() => importJson(nullPrompt)).toThrow(ContentPackError);
  });

  it("拒绝英语词表作品的非法 kind、空词表、错误锚点前缀、重复锚点或非空句子", () => {
    const badKind = extendedPackObject();
    badKind.works[1]!.kind = "poem";
    expect(() => importJson(badKind)).toThrow(ContentPackError);

    const emptyVocab = extendedPackObject();
    emptyVocab.works[1]!.vocabulary = [];
    expect(() => importJson(emptyVocab)).toThrow(ContentPackError);

    const wrongPrefix = extendedPackObject();
    wrongPrefix.works[1]!.vocabulary[0]!.anchor = "p001";
    expect(() => importJson(wrongPrefix)).toThrow(ContentPackError);

    const duplicate = extendedPackObject();
    duplicate.works[1]!.vocabulary[1]!.anchor = "w001";
    expect(() => importJson(duplicate)).toThrow(ContentPackError);

    const withSentence = extendedPackObject();
    withSentence.works[1]!.sentences = [{ anchor: "s1", text: "x" }];
    expect(() => importJson(withSentence)).toThrow(ContentPackError);

    const missingMeaning = extendedPackObject() as any;
    delete missingMeaning.works[1]!.vocabulary[0]!.meaning;
    expect(() => importJson(missingMeaning)).toThrow(ContentPackError);

    const wrongSlug = extendedPackObject();
    wrongSlug.works[1]!.id = "word-list";
    expect(() => importJson(wrongSlug)).toThrow(ContentPackError);
  });

  it("拒绝中文作品空句子与非法迁移表", () => {
    const emptySentences = extendedPackObject();
    emptySentences.works[0]!.sentences = [];
    expect(() => importJson(emptySentences)).toThrow(ContentPackError);

    const badMigrations = extendedPackObject() as any;
    badMigrations.migrations = [{ from: "", to: "x" }];
    expect(() => importJson(badMigrations)).toThrow(ContentPackError);

    const nonArray = extendedPackObject() as any;
    nonArray.migrations = {};
    expect(() => importJson(nonArray)).toThrow(ContentPackError);

    const duplicateFrom = extendedPackObject();
    duplicateFrom.migrations = [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
    ];
    expect(() => importJson(duplicateFrom)).toThrow(ContentPackError);
  });
});
