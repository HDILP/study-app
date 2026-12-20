import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState, importContentPack, recordReview } from "@study-app/core";
import App from "../src/App";
import { preparePackImport } from "../src/packImport";

function packJson(prefix: string, migrations: Array<{ from: string; to: string }> = []) {
  return JSON.stringify({
    schema: "study-app/pack@1",
    id: "reimport",
    name: "重新导入测试包",
    version: prefix === "bx1" ? "2.0.0" : "1.0.0",
    license: "CC0-1.0",
    books: { [prefix]: { subject: "chinese", name: "统编版必修上册" } },
    units: { [`${prefix}/u1`]: { name: "第一单元" } },
    migrations,
    works: [
      {
        id: "jing-ye-si",
        subject: "chinese",
        book: prefix,
        unit: "u1",
        title: "静夜思",
        author: "李白",
        kind: "poem",
        sentences: [{ anchor: "s1", text: "床前明月光，疑是地上霜。" }],
      },
    ],
  });
}

describe("内容包重新导入", () => {
  const originalStorage = (globalThis as { localStorage?: unknown }).localStorage;

  afterEach(() => {
    if (originalStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as { localStorage?: unknown }).localStorage = originalStorage;
    }
  });

  it("已导入内容包时仍显示「导入 / 更新内容包」入口", () => {
    const data = new Map<string, string>([["study-app.pack", packJson("bx1")]]);
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain("导入 / 更新内容包");
    expect(html).toContain("重新导入测试包");
    expect(html).not.toContain("选择 JSON 文件");
  });

  it("重新导入时对已有学习状态执行 reconcile", () => {
    const oldPack = importContentPack(packJson("bx0"));
    const state = recordReview(
      oldPack,
      createEmptyState(),
      "chinese/bx0/u1/jing-ye-si/s1",
      "remember",
      "2026-01-01T00:00:00.000Z",
    );
    const prepared = preparePackImport(
      state,
      packJson("bx1", [{ from: "chinese/bx0/", to: "chinese/bx1/" }]),
    );
    expect(prepared.migrated).toBe(true);
    expect(prepared.state.reviews.map((record) => record.unitId)).toEqual([
      "chinese/bx1/u1/jing-ye-si/s1",
    ]);

    expect(() => preparePackImport(state, packJson("bx1"))).toThrow(/bx0/);
  });
});
