import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, type ReviewItem } from "@study-app/core";
import { ReviewStage } from "../src/ReviewStage";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "review-stage",
    name: "复习卡片",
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
  }),
);

const item: ReviewItem = {
  unitId: "chinese/bx1/u1/jing-ye-si/s1",
  anchor: "s1",
  cue: { kind: "title-author", title: "静夜思", author: "李白" },
  answer: "床前明月光，疑是地上霜。",
};

function render(rating: "remember" | "wrong" | null, errorMarkingEnabled: boolean, nextReviewText: string | null) {
  return renderToStaticMarkup(
    createElement(ReviewStage, {
      pack,
      state: createEmptyState(),
      item,
      rating,
      clozeLabel: "当前句 · 整句挖空",
      errorMarkingEnabled,
      nextReviewText,
      nextButtonLabel: "下一题",
      onChooseRating: () => {},
      onToggleCharacterError: () => {},
      onNext: () => {},
    }),
  );
}

describe("共用复习卡片", () => {
  it("评分后显示已记录与下次复习时间", () => {
    const html = render("remember", true, "下次复习：2026/01/01 00:10");
    expect(html).toContain("已记录：记得");
    expect(html).toContain("下次复习：2026/01/01 00:10");
  });

  it("答错且开启错字标记时渲染可点击字并带语义分组标签", () => {
    const html = render("wrong", true, null);
    expect(html).toContain('role="group"');
    expect(html).toContain("答案，可点击标记错字");
  });

  it("关闭错字标记时答错只显示纯文本答案", () => {
    const html = render("wrong", false, null);
    expect(html).not.toContain("答案，可点击标记错字");
    expect(html).toContain("床前明月光，疑是地上霜。");
  });
});
