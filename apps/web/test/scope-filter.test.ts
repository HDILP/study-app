import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { importContentPack } from "@study-app/core";
import { ScopeFilter } from "../src/ScopeFilter";

const pack = importContentPack(
  JSON.stringify({
    schema: "study-app/pack@1",
    id: "scope-filter",
    name: "范围筛选",
    version: "1.0.0",
    license: "CC0-1.0",
    books: {
      bx1: { subject: "chinese", name: "统编版必修上册" },
      bx2: { subject: "chinese", name: "统编版必修下册" },
    },
    units: {
      "bx1/u1": { name: "第一单元" },
      "bx1/u2": { name: "第二单元" },
      "bx2/u1": { name: "第一单元" },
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
        sentences: [{ anchor: "s1", text: "床前明月光。" }],
      },
    ],
  }),
);

function render(selectedUnits: string[]) {
  return renderToStaticMarkup(
    createElement(ScopeFilter, { pack, selectedUnits, onChange: () => {} }),
  );
}

describe("复习范围：教材级多选", () => {
  it("教材全选时复选框勾选，部分选中时为半选，未选时不勾选", () => {
    const all = render(["bx1/u1", "bx1/u2"]);
    expect(all).toContain('aria-label="整本教材：统编版必修上册"');
    expect(all).toMatch(/aria-checked="true"[^>]*aria-label="整本教材：统编版必修上册"/);

    const partial = render(["bx1/u1"]);
    expect(partial).toMatch(/aria-checked="mixed"[^>]*aria-label="整本教材：统编版必修上册"/);

    const none = render([]);
    expect(none).toMatch(/aria-checked="false"[^>]*aria-label="整本教材：统编版必修上册"/);
  });
});
