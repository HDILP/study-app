import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, listWorks, recordReview } from "@study-app/core";
import { CueBody, answerLabel, cueLabel } from "../src/CueView";
import { DueReview } from "../src/DueReview";
import { SequentialWalk } from "../src/SequentialWalk";
import { buildDueQueue } from "../src/dueQueue";
import { DEFAULT_STUDY_SETTINGS } from "../src/settings";
import { WorksPage } from "../src/WorksPage";

function createPack() {
  return importContentPack(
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
}

const WORK_ID = "chinese/bx1/u1/shu-dao-nan";
const S1 = `${WORK_ID}/s1`;
const S1_A1 = `${WORK_ID}/s1.a1`;
const S1_A2 = `${WORK_ID}/s1.a2`;

describe("注释与翻译在 Web 视图中的展示", () => {
  it("CueView 为注释、译文提示和翻译单元原句显示正确标签与内容", () => {
    const annotationCue = {
      kind: "annotation-term" as const,
      term: "噫吁嚱",
      sentence: "噫吁嚱，危乎高哉！",
    };
    expect(cueLabel(annotationCue)).toBe("注释提示");
    const annotationHtml = renderToStaticMarkup(createElement(CueBody, { cue: annotationCue }));
    expect(annotationHtml).toContain("噫吁嚱");
    expect(annotationHtml).toContain("危乎高哉");

    const translationHint = { kind: "translation" as const, text: "啊呀呀，多么高峻！" };
    expect(cueLabel(translationHint)).toBe("译文提示");
    expect(renderToStaticMarkup(createElement(CueBody, { cue: translationHint }))).toContain(
      "啊呀呀，多么高峻！",
    );

    const sentencePrompt = { kind: "sentence-text" as const, text: "噫吁嚱，危乎高哉！" };
    expect(cueLabel(sentencePrompt)).toBe("原句");
    expect(renderToStaticMarkup(createElement(CueBody, { cue: sentencePrompt }))).toContain(
      "噫吁嚱，危乎高哉！",
    );
  });

  it("SequentialWalk 为注释和翻译单元使用对应的答案挖空标签", () => {
    expect(answerLabel({ kind: "annotation-term", term: "危", sentence: "危乎高哉" })).toBe(
      "注释释义 · 挖空",
    );
    expect(answerLabel({ kind: "sentence-text", text: "噫吁嚱，危乎高哉！" })).toBe(
      "白话译文 · 挖空",
    );
    expect(answerLabel({ kind: "translation", text: "啊呀呀，多么高峻！" })).toBe(
      "当前句 · 整句挖空",
    );
    expect(answerLabel({ kind: "meaning", meaning: "放弃；抛弃" })).toBe("当前单词 · 挖空");
    expect(
      answerLabel({
        kind: "character-error-context",
        sentence: "床前明月光，疑是地上霜。",
        charIndex: 1,
      }),
    ).toBe("错字 · 挖空");
    expect(answerLabel({ kind: "title-author", title: "静夜思", author: "李白" })).toBe(
      "当前句 · 整句挖空",
    );
    expect(answerLabel({ kind: "previous-sentence", text: "上一句" })).toBe("当前句 · 整句挖空");

    const pack = createPack();
    const html = renderToStaticMarkup(
      createElement(SequentialWalk, {
        pack,
        state: createEmptyState(),
        workId: WORK_ID,
        errorMarkingEnabled: true,
        onRate: () => {},
        onToggleCharacterError: () => {},
        onExit: () => {},
      }),
    );
    expect(html).toContain("作品提示");
    expect(html).toContain("当前句 · 整句挖空");
    expect(html).toContain("＿＿＿，＿＿＿＿！");
  });

  it("DueReview 能以注释为提示展示释义挖空", () => {
    const pack = createPack();
    const now = new Date();
    const state = recordReview(pack, createEmptyState(), S1, "remember", now);

    const queue = buildDueQueue(pack, state, DEFAULT_STUDY_SETTINGS, [], "all", now);
    const html = renderToStaticMarkup(
      createElement(DueReview, {
        pack,
        state,
        settings: DEFAULT_STUDY_SETTINGS,
        queue,
        selectedUnits: [],
        onSelectedUnitsChange: () => {},
        vocabKind: "all",
        onVocabKindChange: () => {},
        onRate: () => {},
        onToggleCharacterError: () => {},
        onOpenWorks: () => {},
      }),
    );
    expect(html).toContain("注释提示");
    expect(html).toContain("噫吁嚱");
    expect(html).toContain("＿＿＿。");
    expect(html).not.toContain("惊叹声");
  });

  it("DueReview 能以原句为提示展示译文答案挖空", () => {
    const pack = createPack();
    const now = new Date();
    let state = createEmptyState();
    state = recordReview(pack, state, S1, "remember", now);
    state = recordReview(pack, state, S1_A1, "remember", now);
    state = recordReview(pack, state, S1_A2, "remember", now);

    const queue = buildDueQueue(pack, state, DEFAULT_STUDY_SETTINGS, [], "all", now);
    const html = renderToStaticMarkup(
      createElement(DueReview, {
        pack,
        state,
        settings: DEFAULT_STUDY_SETTINGS,
        queue,
        selectedUnits: [],
        onSelectedUnitsChange: () => {},
        vocabKind: "all",
        onVocabKindChange: () => {},
        onRate: () => {},
        onToggleCharacterError: () => {},
        onOpenWorks: () => {},
      }),
    );
    expect(html).toContain("原句");
    expect(html).toContain("噫吁嚱，危乎高哉！");
    expect(html).toContain("＿＿＿，＿＿＿＿！");
    expect(html).not.toContain("啊呀呀，多么高峻！");
  });

  it("作品卡片展示教材单元与前 3 句预览，不再堆数量说明", () => {
    const pack = createPack();
    const html = renderToStaticMarkup(
      createElement(WorksPage, {
        pack,
        state: createEmptyState(),
        works: listWorks(pack),
        onOpenWork: () => {},
      }),
    );
    expect(html).toContain("统编版必修上册 · 第一单元");
    expect(html).toContain("噫吁嚱，危乎高哉！");
    expect(html).toContain("蜀道之难，难于上青天。");
    expect(html).toContain("开始");
    expect(html).not.toContain("条注释");
    expect(html).not.toContain("句译文");
  });
});
