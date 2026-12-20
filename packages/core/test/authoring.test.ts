import { describe, expect, it } from "vitest";
import {
  AuthoringPackError,
  convertAuthoringPack,
  importContentPack,
  listUnits,
  resolveUnit,
} from "../src/index";

const manifestObject = {
  schema: "study-app/pack@1",
  id: "gaokao-2026",
  name: "高考复习包",
  version: "2026.1",
  license: "CC0-1.0",
  books: {
    bx1: { subject: "chinese", name: "统编版必修上册" },
    yybx1: { subject: "english", name: "人教版必修一" },
  },
  units: {
    "bx1/u1": { name: "第一单元" },
    "yybx1/u1": { name: "Unit 1" },
    "yybx1/u2": { name: "Unit 2" },
  },
  migrations: [{ from: "chinese/bx0/", to: "chinese/bx1/" }],
};

const markdown = `---
id: shu-dao-nan
subject: chinese
book: bx1
unit: u1
title: 蜀道难
author: 李白
dynasty: 唐
kind: poem
tags: [必背]
source: 公有领域
---

## 原文

[s1] 噫吁嚱，危乎高哉！
[s2] 蜀道之难，难于上青天。

## 注释

[s1.a1] 噫吁嚱：惊叹声。
[s2.a1] 难于：比……还难。

## 翻译

[s1] 啊呀呀，多么高峻！
[s2] 蜀道难行，比登上青天还难。
`;

const wordsCsv =
  "id,word,phonetic,pos,meaning\r\n" +
  "english/yybx1/u1/w001,abandon,/əˈbændən/,v.,放弃；抛弃\r\n" +
  "english/yybx1/u1/w002,ability,,n.,能力；才能\r\n" +
  "english/yybx1/u2/w001,accent,,,口音\r\n";

const phrasesCsv =
  'id,phrase,meaning\n' +
  "english/yybx1/u1/p001,take off,起飞；脱下\n" +
  'english/yybx1/u1/p002,"look after, care for","照顾""某人"""\n';

function baseFiles(): Record<string, string> {
  return {
    "manifest.json": JSON.stringify(manifestObject, null, 2),
    "chinese/蜀道难.md": markdown,
    "english/yybx1-words.csv": wordsCsv,
    "english/yybx1-phrases.csv": phrasesCsv,
    "unresolved.md": "# 待定\n",
  };
}

function convert(files: Record<string, string>) {
  return convertAuthoringPack(files);
}

describe("convertAuthoringPack", () => {
  it("把 manifest、Markdown 与 CSV 转成可导入的运行时内容包", () => {
    const pack = convert(baseFiles());
    expect(pack.schema).toBe("study-app/pack@1");
    expect(pack.id).toBe("gaokao-2026");
    expect(pack.name).toBe("高考复习包");
    expect(pack.version).toBe("2026.1");
    expect(pack.license).toBe("CC0-1.0");
    expect(pack.migrations).toEqual([{ from: "chinese/bx0/", to: "chinese/bx1/" }]);
    expect(pack.books).toEqual(manifestObject.books);
    expect(pack.units).toEqual(manifestObject.units);

    const chinese = pack.works.find((work) => work.id === "chinese/bx1/u1/shu-dao-nan")!;
    expect(chinese).toMatchObject({
      subject: "chinese",
      book: "bx1",
      unit: "u1",
      title: "蜀道难",
      author: "李白",
      kind: "poem",
    });
    expect(chinese.sentences).toEqual([
      {
        anchor: "s1",
        text: "噫吁嚱，危乎高哉！",
        annotations: [{ anchor: "s1.a1", term: "噫吁嚱", text: "惊叹声。" }],
        translation: "啊呀呀，多么高峻！",
      },
      {
        anchor: "s2",
        text: "蜀道之难，难于上青天。",
        annotations: [{ anchor: "s2.a1", term: "难于", text: "比……还难。" }],
        translation: "蜀道难行，比登上青天还难。",
      },
    ]);

    const words1 = pack.works.find((work) => work.id === "english/yybx1/u1/words")!;
    expect(words1).toMatchObject({
      subject: "english",
      book: "yybx1",
      unit: "u1",
      title: "Unit 1 单词",
      author: "人教版必修一",
      kind: "word-list",
      sentences: [],
    });
    expect(words1.vocabulary).toEqual([
      {
        anchor: "w001",
        term: "abandon",
        phonetic: "/əˈbændən/",
        pos: "v.",
        meaning: "放弃；抛弃",
      },
      { anchor: "w002", term: "ability", pos: "n.", meaning: "能力；才能" },
    ]);

    const words2 = pack.works.find((work) => work.id === "english/yybx1/u2/words")!;
    expect(words2).toMatchObject({
      title: "Unit 2 单词",
      author: "人教版必修一",
      vocabulary: [{ anchor: "w001", term: "accent", meaning: "口音" }],
    });

    const phrases = pack.works.find((work) => work.id === "english/yybx1/u1/phrases")!;
    expect(phrases).toMatchObject({
      title: "Unit 1 短语",
      author: "人教版必修一",
      kind: "phrase-list",
      sentences: [],
    });
    expect(phrases.vocabulary).toEqual([
      { anchor: "p001", term: "take off", meaning: "起飞；脱下" },
      { anchor: "p002", term: "look after, care for", meaning: '照顾"某人"' },
    ]);

    expect(listUnits(pack)).toHaveLength(11);
    expect(resolveUnit(pack, "chinese/bx1/u1/shu-dao-nan/s1.t")?.kind).toBe("translation");
    expect(resolveUnit(pack, "english/yybx1/u1/p002")?.kind).toBe("phrase");
  });

  it("同样输入必得同样输出，与文件传入顺序和清单键顺序无关", () => {
    const files = baseFiles();
    const reversed: Record<string, string> = {};
    for (const key of Object.keys(files).reverse()) reversed[key] = files[key]!;
    const reversedManifest = {
      ...manifestObject,
      books: { yybx1: manifestObject.books.yybx1, bx1: manifestObject.books.bx1 },
      units: {
        "yybx1/u2": manifestObject.units["yybx1/u2"],
        "yybx1/u1": manifestObject.units["yybx1/u1"],
        "bx1/u1": manifestObject.units["bx1/u1"],
      },
    };
    reversed["manifest.json"] = JSON.stringify(reversedManifest);

    const first = convert(files);
    const second = convert(reversed);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(JSON.stringify(convert(baseFiles()))).toBe(JSON.stringify(first));
  });

  it("支持 BOM、CRLF、带换行的 CSV 引号字段与缺少注释翻译的作品", () => {
    const files = baseFiles();
    files["chinese/蜀道难.md"] = "\uFEFF" + markdown.replace(/\n/g, "\r\n");
    delete files["english/yybx1-phrases.csv"];
    files["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/yybx1/u1/w001,abandon,\"放弃；\n抛弃\"\n";
    files["chinese/赤壁赋.md"] = `---
id: chi-bi-fu
subject: chinese
book: bx1
unit: u1
title: 赤壁赋
author: 苏轼
kind: prose
source: 公版
---

## 原文

[s1] 壬戌之秋，七月既望。
`;
    const pack = convert(files);
    const chibi = pack.works.find((work) => work.id === "chinese/bx1/u1/chi-bi-fu")!;
    expect(chibi.kind).toBe("prose");
    expect(chibi.sentences).toEqual([{ anchor: "s1", text: "壬戌之秋，七月既望。" }]);
    const words = pack.works.find((work) => work.id === "english/yybx1/u1/words")!;
    expect(words.vocabulary![0]!.meaning).toBe("放弃；\n抛弃");
  });

  it("拒绝缺少清单、非法清单、缺失教材单元或非法代号", () => {
    const noManifest = baseFiles();
    delete noManifest["manifest.json"];
    expect(() => convert(noManifest)).toThrow(AuthoringPackError);

    const badJson = baseFiles();
    badJson["manifest.json"] = "{bad";
    expect(() => convert(badJson)).toThrow(AuthoringPackError);

    const badSchema = baseFiles();
    badSchema["manifest.json"] = JSON.stringify({ ...manifestObject, schema: "study-app/pack@9" });
    expect(() => convert(badSchema)).toThrow(AuthoringPackError);

    const missingBook = baseFiles();
    missingBook["manifest.json"] = JSON.stringify({
      ...manifestObject,
      books: { bx1: manifestObject.books.bx1 },
    });
    expect(() => convert(missingBook)).toThrow(AuthoringPackError);

    const missingUnit = baseFiles();
    missingUnit["chinese/蜀道难.md"] = markdown.replace("unit: u1", "unit: u9");
    expect(() => convert(missingUnit)).toThrow(AuthoringPackError);

    const badCode = baseFiles();
    badCode["manifest.json"] = JSON.stringify({
      ...manifestObject,
      books: { ...manifestObject.books, BX1: { subject: "chinese", name: "大写" } },
    });
    expect(() => convert(badCode)).toThrow(AuthoringPackError);
  });

  it("拒绝不符合 Markdown 规范的创作文件", () => {
    const noSource = baseFiles();
    noSource["chinese/蜀道难.md"] = markdown.replace("source: 公有领域\n", "");
    expect(() => convert(noSource)).toThrow(AuthoringPackError);

    const badSlug = baseFiles();
    badSlug["chinese/蜀道难.md"] = markdown.replace("id: shu-dao-nan", "id: Shu_Dao_Nan");
    expect(() => convert(badSlug)).toThrow(AuthoringPackError);

    const badKind = baseFiles();
    badKind["chinese/蜀道难.md"] = markdown.replace("kind: poem", "kind: ci");
    expect(() => convert(badKind)).toThrow(AuthoringPackError);

    const noSection = baseFiles();
    noSection["chinese/蜀道难.md"] = markdown.replace("## 原文", "## 正文");
    expect(() => convert(noSection)).toThrow(AuthoringPackError);

    const badLine = baseFiles();
    badLine["chinese/蜀道难.md"] = markdown.replace("[s2] 蜀道之难，难于上青天。", "蜀道之难，难于上青天。");
    expect(() => convert(badLine)).toThrow(AuthoringPackError);

    const duplicateSentence = baseFiles();
    duplicateSentence["chinese/蜀道难.md"] = markdown.replace("[s2]", "[s1]");
    expect(() => convert(duplicateSentence)).toThrow(AuthoringPackError);

    const annotationMissingSentence = baseFiles();
    annotationMissingSentence["chinese/蜀道难.md"] = markdown.replace("[s2.a1]", "[s9.a1]");
    expect(() => convert(annotationMissingSentence)).toThrow(AuthoringPackError);

    const annotationMismatch = baseFiles();
    annotationMismatch["chinese/蜀道难.md"] = markdown.replace("[s2.a1]", "[s1.a1]");
    expect(() => convert(annotationMismatch)).toThrow(AuthoringPackError);

    const annotationNoColon = baseFiles();
    annotationNoColon["chinese/蜀道难.md"] = markdown.replace("[s1.a1] 噫吁嚱：惊叹声。", "[s1.a1] 噫吁嚱 惊叹声。");
    expect(() => convert(annotationNoColon)).toThrow(AuthoringPackError);

    const translationMissingSentence = baseFiles();
    translationMissingSentence["chinese/蜀道难.md"] = markdown.replace("[s2] 蜀道难行", "[s9] 蜀道难行");
    expect(() => convert(translationMissingSentence)).toThrow(AuthoringPackError);

    const duplicateTranslation = baseFiles();
    duplicateTranslation["chinese/蜀道难.md"] = markdown.replace(
      "[s2] 蜀道难行，比登上青天还难。",
      "[s1] 重复译文。",
    );
    expect(() => convert(duplicateTranslation)).toThrow(AuthoringPackError);

    const reservedTranslationAnchor = baseFiles();
    reservedTranslationAnchor["chinese/蜀道难.md"] = markdown.replace(
      "[s1.a1] 噫吁嚱：惊叹声。",
      "[s1.t] 噫吁嚱：惊叹声。",
    );
    expect(() => convert(reservedTranslationAnchor)).toThrow(AuthoringPackError);
    expect(() => convert(reservedTranslationAnchor)).toThrow(/冲突/);
  });

  it("拒绝不符合 CSV 规范的创作文件与重复 id", () => {
    const wrongColumns = baseFiles();
    wrongColumns["english/yybx1-phrases.csv"] =
      "id,phrase,meaning\nenglish/yybx1/u1/p001,take off\n";
    expect(() => convert(wrongColumns)).toThrow(AuthoringPackError);

    const wrongPrefix = baseFiles();
    wrongPrefix["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/yybx1/u1/p001,abandon,放弃\n";
    expect(() => convert(wrongPrefix)).toThrow(AuthoringPackError);

    const badId = baseFiles();
    badId["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/yybx1/w001,abandon,放弃\n";
    expect(() => convert(badId)).toThrow(AuthoringPackError);

    const bookMismatch = baseFiles();
    bookMismatch["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/bx1/u1/w001,abandon,放弃\n";
    expect(() => convert(bookMismatch)).toThrow(AuthoringPackError);

    const unknownUnit = baseFiles();
    unknownUnit["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/yybx1/u9/w001,abandon,放弃\n";
    expect(() => convert(unknownUnit)).toThrow(AuthoringPackError);

    const emptyMeaning = baseFiles();
    emptyMeaning["english/yybx1-words.csv"] =
      "id,word,phonetic,pos,meaning\nenglish/yybx1/u1/w001,abandon,,,\n";
    expect(() => convert(emptyMeaning)).toThrow(AuthoringPackError);

    const missingHeader = baseFiles();
    missingHeader["english/yybx1-words.csv"] =
      "id,word\nenglish/yybx1/u1/w001,abandon\n";
    expect(() => convert(missingHeader)).toThrow(AuthoringPackError);

    const duplicateId = baseFiles();
    duplicateId["english/yybx1-words.csv"] =
      "id,word,meaning\nenglish/yybx1/u1/w001,abandon,放弃\nenglish/yybx1/u1/w001,ability,能力\n";
    expect(() => convert(duplicateId)).toThrow(AuthoringPackError);

    const emptyCsv = baseFiles();
    emptyCsv["english/yybx1-words.csv"] = "id,word,phonetic,pos,meaning\n";
    expect(() => convert(emptyCsv)).toThrow(AuthoringPackError);

    const duplicateWorkFile = baseFiles();
    duplicateWorkFile["chinese/蜀道难-副本.md"] = markdown;
    expect(() => convert(duplicateWorkFile)).toThrow(AuthoringPackError);
  });

  it("拒绝题名或作者缺失、清单迁移表非法", () => {
    const noAuthor = baseFiles();
    noAuthor["chinese/蜀道难.md"] = markdown.replace("author: 李白\n", "");
    expect(() => convert(noAuthor)).toThrow(AuthoringPackError);

    const badMigrations = baseFiles();
    badMigrations["manifest.json"] = JSON.stringify({
      ...manifestObject,
      migrations: [{ from: "", to: "x" }],
    });
    expect(() => convert(badMigrations)).toThrow(AuthoringPackError);

    const badEnglishBookSubject = baseFiles();
    badEnglishBookSubject["manifest.json"] = JSON.stringify({
      ...manifestObject,
      books: { ...manifestObject.books, yybx1: { subject: "chinese", name: "错科目" } },
    });
    expect(() => convert(badEnglishBookSubject)).toThrow(AuthoringPackError);
  });
});
