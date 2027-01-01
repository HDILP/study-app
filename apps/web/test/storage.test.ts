import { describe, expect, it } from "vitest";
import { createEmptyState, importContentPack, recordReview } from "@study-app/core";
import { DEFAULT_STUDY_SETTINGS } from "../src/settings";
import {
  SETTINGS_KEY,
  loadContentPack,
  loadLearningState,
  loadSettings,
  saveContentPack,
  saveImportedSettings,
  saveLearningState,
  saveSettings,
  type KeyValueStorage,
} from "../src/storage";

const EMPTY_PLAN = { units: [], unitKinds: [], deadline: null };

function createFakeStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function createPackJson(): string {
  return JSON.stringify({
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
        sentences: [
          { anchor: "s1", text: "床前明月光，疑是地上霜。" },
          { anchor: "s2", text: "举头望明月，低头思故乡。" },
        ],
      },
    ],
  });
}

describe("Web 本地持久化", () => {
  it("保存内容包 JSON 原文并在重新加载时读回可用内容包", () => {
    const storage = createFakeStorage();
    const raw = createPackJson();

    saveContentPack(raw, storage);

    expect(storage.data.get("study-app.pack")).toBe(raw);
    const loaded = loadContentPack(storage);
    expect(loaded).toEqual(importContentPack(raw));
  });

  it("没有内容包或内容包数据损坏时忽略坏数据", () => {
    expect(loadContentPack(createFakeStorage())).toBeNull();
    expect(loadContentPack(createFakeStorage({ "study-app.pack": "{not json" }))).toBeNull();
    expect(
      loadContentPack(createFakeStorage({ "study-app.pack": JSON.stringify({ schema: "other" }) })),
    ).toBeNull();
  });

  it("保存学习状态并在重新加载时保留已记录的评分", () => {
    const storage = createFakeStorage();
    const pack = importContentPack(createPackJson());
    const unitId = "chinese/bx1/u1/jing-ye-si/s1";
    const state = recordReview(pack, createEmptyState(), unitId, "remember", "2026-12-20T03:00:00.000Z");

    saveLearningState(state, storage);

    expect(JSON.parse(storage.data.get("study-app.state")!)).toEqual({
      schema: "study-app/state@1",
      reviews: [{ unitId, reviewedAt: "2026-12-20T03:00:00.000Z", rating: "remember" }],
    });
    expect(loadLearningState(storage)).toEqual(state);
  });

  it("保存并重新加载学习状态时保留推进位置字段", () => {
    const storage = createFakeStorage();
    const state = {
      ...createEmptyState(),
      walkPositions: [
        {
          workId: "chinese/bx1/u1/jing-ye-si",
          unitId: "chinese/bx1/u1/jing-ye-si/s2",
          updatedAt: "2026-12-20T03:00:00.000Z",
        },
      ],
    };

    saveLearningState(state, storage);

    expect(JSON.parse(storage.data.get("study-app.state")!).walkPositions).toEqual(
      state.walkPositions,
    );
    expect(loadLearningState(storage)).toEqual(state);
  });

  it("缓存里的位置数据损坏时宽容处理，仍加载其余学习状态", () => {
    const reviews = [
      {
        unitId: "chinese/bx1/u1/jing-ye-si/s1",
        reviewedAt: "2026-12-20T03:00:00.000Z",
        rating: "remember",
      },
    ];
    const storage = createFakeStorage({
      "study-app.state": JSON.stringify({
        schema: "study-app/state@1",
        reviews,
        walkPositions: [
          { workId: "", unitId: "x", updatedAt: "2026-12-20T03:00:00.000Z" },
          { workId: "chinese/bx1/u1/jing-ye-si", unitId: "chinese/bx1/u1/jing-ye-si/s2", updatedAt: "2026-12-20T03:00:00.000Z" },
        ],
      }),
    });

    expect(loadLearningState(storage)).toEqual({
      schema: "study-app/state@1",
      reviews,
      walkPositions: [
        {
          workId: "chinese/bx1/u1/jing-ye-si",
          unitId: "chinese/bx1/u1/jing-ye-si/s2",
          updatedAt: "2026-12-20T03:00:00.000Z",
        },
      ],
    });

    const notArray = createFakeStorage({
      "study-app.state": JSON.stringify({
        schema: "study-app/state@1",
        reviews,
        walkPositions: "broken",
      }),
    });
    expect(loadLearningState(notArray)).toEqual({ schema: "study-app/state@1", reviews });
  });

  it("没有学习状态或学习状态数据损坏时回退为空状态", () => {
    const storage = createFakeStorage({
      "study-app.state": JSON.stringify({
        schema: "study-app/state@1",
        reviews: [{ unitId: "x", reviewedAt: "not-a-date", rating: "remember" }],
      }),
    });

    expect(loadLearningState(createFakeStorage())).toEqual(createEmptyState());
    expect(loadLearningState(storage)).toEqual(createEmptyState());
    expect(loadLearningState(createFakeStorage({ "study-app.state": "{" }))).toEqual(createEmptyState());
    expect(
      loadLearningState(
        createFakeStorage({
          "study-app.state": JSON.stringify({ schema: "other", reviews: [] }),
        }),
      ),
    ).toEqual(createEmptyState());
  });

  it("导入的设置只在本地尚未保存设置时写入，不覆盖本地设置", () => {
    const localSettings = {
      examDate: "2026-06-07",
      dailyCap: 50,
      errorMarkingEnabled: true,
      plan: EMPTY_PLAN,
    };
    const existing = createFakeStorage({ [SETTINGS_KEY]: JSON.stringify(localSettings) });

    saveImportedSettings({ examDate: null, dailyCap: 100, errorMarkingEnabled: false }, existing);
    expect(JSON.parse(existing.data.get(SETTINGS_KEY)!)).toEqual(localSettings);

    const empty = createFakeStorage();
    saveImportedSettings({ examDate: null, dailyCap: 100, errorMarkingEnabled: false }, empty);
    expect(JSON.parse(empty.data.get(SETTINGS_KEY)!)).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: false,
      plan: EMPTY_PLAN,
    });

    const noImport = createFakeStorage();
    saveImportedSettings(undefined, noImport);
    expect(noImport.data.has(SETTINGS_KEY)).toBe(false);
  });

  it("设置默认开启错字标记，读取缺失、损坏或部分字段时回退默认值", () => {
    expect(SETTINGS_KEY).toBe("study-app.settings");
    expect(DEFAULT_STUDY_SETTINGS).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: true,
      plan: EMPTY_PLAN,
    });
    expect(loadSettings(createFakeStorage())).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(loadSettings(createFakeStorage({ [SETTINGS_KEY]: "{bad" }))).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(loadSettings(createFakeStorage({ [SETTINGS_KEY]: JSON.stringify({ errorMarkingEnabled: "no" }) }))).toEqual(
      DEFAULT_STUDY_SETTINGS,
    );
    expect(loadSettings(createFakeStorage({ [SETTINGS_KEY]: JSON.stringify({ errorMarkingEnabled: false }) }))).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: false,
      plan: EMPTY_PLAN,
    });
    expect(
      loadSettings(
        createFakeStorage({
          [SETTINGS_KEY]: JSON.stringify({ examDate: "2026-06-07", dailyCap: 50, errorMarkingEnabled: false }),
        }),
      ),
    ).toEqual({ examDate: "2026-06-07", dailyCap: 50, errorMarkingEnabled: false, plan: EMPTY_PLAN });
  });

  it("保存设置在 study-app.settings 并在重新加载时读回", () => {
    const storage = createFakeStorage();

    saveSettings({ examDate: "2026-06-07", dailyCap: 50, errorMarkingEnabled: false }, storage);

    expect(storage.data.get(SETTINGS_KEY)).toBe(
      JSON.stringify({
        examDate: "2026-06-07",
        dailyCap: 50,
        errorMarkingEnabled: false,
        plan: EMPTY_PLAN,
      }),
    );
    expect(loadSettings(storage)).toEqual({
      examDate: "2026-06-07",
      dailyCap: 50,
      errorMarkingEnabled: false,
      plan: EMPTY_PLAN,
    });
  });

  it("保存设置写入 study-app.settings，并补全默认值", () => {
    const storage = createFakeStorage();

    saveSettings({ errorMarkingEnabled: false }, storage);

    expect(JSON.parse(storage.data.get("study-app.settings")!)).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: false,
      plan: EMPTY_PLAN,
    });
    expect(loadSettings(storage)).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: false,
      plan: EMPTY_PLAN,
    });
  });

  it("没有设置或设置数据损坏时回退默认值", () => {
    const defaults = {
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: true,
      plan: EMPTY_PLAN,
    };
    expect(loadSettings(createFakeStorage())).toEqual(defaults);
    expect(loadSettings(createFakeStorage({ "study-app.settings": "{bad" }))).toEqual(defaults);
    expect(
      loadSettings(
        createFakeStorage({
          "study-app.settings": JSON.stringify({ examDate: "bad", dailyCap: -1 }),
        }),
      ),
    ).toEqual(defaults);
  });

  it("存储不可用或写入失败时不抛出错误", () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };

    expect(loadContentPack(broken)).toBeNull();
    expect(loadLearningState(broken)).toEqual(createEmptyState());
    expect(loadSettings(broken)).toEqual({
      examDate: null,
      dailyCap: 100,
      errorMarkingEnabled: true,
      plan: EMPTY_PLAN,
    });
    expect(loadSettings(broken)).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(() => saveContentPack(createPackJson(), broken)).not.toThrow();
    expect(() => saveLearningState(createEmptyState(), broken)).not.toThrow();
    expect(() => saveSettings({ dailyCap: 20 }, broken)).not.toThrow();
    expect(() => saveSettings({ errorMarkingEnabled: false }, broken)).not.toThrow();
  });
});
