import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const CONFORMANCE_SCHEMA = "study-app/conformance@1";
export const CONFORMANCE_VERSION = "1.2.0";

export const REQUIRED_ADAPTER_EXPORTS = Object.freeze([
  "importContentPack",
  "listUnits",
  "listWorks",
  "createEmptyState",
  "recordReview",
  "getUnitSchedule",
  "buildReviewQueue",
  "serializeLearningState",
  "parseLearningState",
  "mergeLearningStates",
  "checkClockSkew",
]);

const DEFAULT_VECTORS_DIR = fileURLToPath(new URL("./vectors/", import.meta.url));

function toJsonSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeState(state) {
  const normalized = {
    schema: state.schema,
    reviews: state.reviews.map((record) => ({
      unitId: record.unitId,
      reviewedAt: record.reviewedAt,
      rating: record.rating,
    })),
    characterErrors: (state.characterErrors ?? []).map((error) => ({
      sentenceUnitId: error.sentenceUnitId,
      charIndex: error.charIndex,
      char: error.char,
      markedAt: error.markedAt,
    })),
  };
  if (state.walkPositions !== undefined) {
    normalized.walkPositions = state.walkPositions.map((position) => ({
      workId: position.workId,
      unitId: position.unitId,
      updatedAt: position.updatedAt,
    }));
  }
  return normalized;
}

function packJsonText(input) {
  return typeof input.jsonText === "string" ? input.jsonText : JSON.stringify(input.pack);
}

function stateFileJsonText(input) {
  return typeof input.jsonText === "string" ? input.jsonText : JSON.stringify(input.file);
}

function compareTimes(leftMs, rightMs) {
  if (leftMs < rightMs) return "before";
  if (leftMs > rightMs) return "after";
  return "same";
}

function serializeWithOptions(adapter, input) {
  if (input.options === undefined) {
    return adapter.serializeLearningState(input.state, input.pack);
  }
  return adapter.serializeLearningState(input.state, input.pack, input.options);
}

const handlers = {
  "content-pack-valid": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    return {
      id: pack.id,
      name: pack.name,
      version: pack.version,
      license: pack.license,
      migrations: pack.migrations,
      works: adapter.listWorks(pack).map((work) => ({
        id: work.id,
        kind: work.kind,
        sentenceCount: work.sentences.length,
        vocabularyCount: (work.vocabulary ?? []).length,
      })),
      units: adapter.listUnits(pack).map((unit) => ({
        unitId: unit.unitId,
        kind: unit.kind,
      })),
    };
  },
  "content-pack-invalid": (adapter, input) => {
    adapter.importContentPack(packJsonText(input));
    return { error: false };
  },
  "learning-state-parse": (adapter, input) => {
    const parsed = adapter.parseLearningState(stateFileJsonText(input));
    return {
      pack: { id: parsed.pack.id, version: parsed.pack.version },
      exportedAt: parsed.exportedAt,
      state: normalizeState(parsed.state),
      settings: parsed.settings ?? null,
    };
  },
  "learning-state-invalid": (adapter, input) => {
    adapter.parseLearningState(stateFileJsonText(input));
    return { error: false };
  },
  "learning-state-serialize": (adapter, input) => {
    return toJsonSafe(JSON.parse(serializeWithOptions(adapter, input)));
  },
  "learning-state-serialize-invalid": (adapter, input) => {
    serializeWithOptions(adapter, input);
    return { error: false };
  },
  "record-review": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    const state = input.state === undefined ? adapter.createEmptyState() : input.state;
    const snapshot = JSON.stringify(state);
    const next = adapter.recordReview(
      pack,
      state,
      input.unitId,
      input.rating,
      input.reviewedAt,
    );
    return {
      state: normalizeState(next),
      inputUnchanged: JSON.stringify(state) === snapshot,
    };
  },
  "record-review-invalid": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    const state = input.state === undefined ? adapter.createEmptyState() : input.state;
    adapter.recordReview(pack, state, input.unitId, input.rating, input.reviewedAt);
    return { error: false };
  },
  "rating-due-relations": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    const scheduleFor = (rating) => {
      const state = adapter.recordReview(
        pack,
        adapter.createEmptyState(),
        input.unitId,
        rating,
        input.reviewedAt,
      );
      const options =
        input.examDate === undefined
          ? { now: input.now }
          : { now: input.now, examDate: input.examDate };
      const schedule = adapter.getUnitSchedule(pack, state, input.unitId, options);
      if (schedule === undefined) {
        throw new Error(`评分 ${rating} 没有返回调度结果`);
      }
      return Date.parse(schedule.dueAt);
    };
    const remember = scheduleFor("remember");
    const forgot = scheduleFor("forgot");
    const wrong = scheduleFor("wrong");
    const reviewedAt = Date.parse(input.reviewedAt);
    return {
      rememberLaterThanForgot: remember > forgot,
      rememberLaterThanWrong: remember > wrong,
      forgotEqualsWrong: forgot === wrong,
      rememberAfterReviewedAt: remember > reviewedAt,
      forgotAfterReviewedAt: forgot > reviewedAt,
    };
  },
  "unit-schedule": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    const state = input.state === undefined ? adapter.createEmptyState() : input.state;
    const options = input.options ?? {};
    const schedule = adapter.getUnitSchedule(pack, state, input.unitId, options);
    if (schedule === undefined) return { exists: false };
    const nowMs = Date.parse(String(options.now));
    if (Number.isNaN(nowMs)) {
      throw new Error("unit-schedule 向量缺少有效的 options.now");
    }
    return {
      exists: true,
      isNew: schedule.isNew,
      reviewCount: schedule.reviewCount,
      lastReviewedAt: schedule.lastReviewedAt,
      dueAtRelationToNow: compareTimes(Date.parse(schedule.dueAt), nowMs),
    };
  },
  "due-queue": (adapter, input) => {
    const pack = adapter.importContentPack(packJsonText(input));
    const state = input.state === undefined ? adapter.createEmptyState() : input.state;
    const queue = adapter.buildReviewQueue(pack, state, input.request ?? {});
    return {
      mode: queue.mode,
      itemUnitIds: queue.items.map((item) => item.unitId),
      backlog: queue.backlog,
      pausedNew: queue.pausedNew,
    };
  },
  "merge-states": (adapter, input) => {
    const snapshotA = JSON.stringify(input.a);
    const snapshotB = JSON.stringify(input.b);
    const merged = adapter.mergeLearningStates(input.a, input.b);
    return {
      state: normalizeState(merged),
      inputsUnchanged:
        JSON.stringify(input.a) === snapshotA && JSON.stringify(input.b) === snapshotB,
    };
  },
  "clock-skew": (adapter, input) => {
    const options = {};
    if (input.toleranceMs !== undefined) options.toleranceMs = input.toleranceMs;
    if (input.exportedAt !== undefined) options.exportedAt = input.exportedAt;
    const result =
      Object.keys(options).length === 0
        ? adapter.checkClockSkew(input.reviews, input.now)
        : adapter.checkClockSkew(input.reviews, input.now, options);
    let message = "invalid";
    if (result.message === null) {
      message = "null";
    } else if (typeof result.message === "string" && result.message.trim() !== "") {
      message = "text";
    }
    return {
      skewed: result.skewed,
      maxFutureSkewMs: result.maxFutureSkewMs,
      futureRecordCount: result.futureRecordCount,
      message,
    };
  },
};

export function validateAdapter(adapter) {
  if (adapter === null || (typeof adapter !== "object" && typeof adapter !== "function")) {
    throw new Error("适配器必须是一个模块对象");
  }
  const missing = REQUIRED_ADAPTER_EXPORTS.filter(
    (name) => typeof adapter[name] !== "function",
  );
  if (missing.length > 0) {
    throw new Error(`适配器缺少导出函数：${missing.join("、")}`);
  }
}

export function loadVectors(vectorsDir = DEFAULT_VECTORS_DIR) {
  const files = readdirSync(vectorsDir)
    .filter((file) => file.endsWith(".json"))
    .sort();
  const seenIds = new Set();
  const vectors = [];
  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(vectorsDir, file), "utf8"));
    if (raw.schema !== CONFORMANCE_SCHEMA) {
      throw new Error(`向量文件 ${file} 的 schema 不是 ${CONFORMANCE_SCHEMA}`);
    }
    if (raw.version !== CONFORMANCE_VERSION) {
      throw new Error(
        `向量文件 ${file} 的版本 ${String(raw.version)} 与套件版本 ${CONFORMANCE_VERSION} 不一致`,
      );
    }
    if (typeof raw.suite !== "string" || raw.suite.trim() === "") {
      throw new Error(`向量文件 ${file} 缺少 suite 字段`);
    }
    if (!Array.isArray(raw.cases)) {
      throw new Error(`向量文件 ${file} 缺少 cases 数组`);
    }
    for (const testCase of raw.cases) {
      if (
        testCase === null ||
        typeof testCase !== "object" ||
        typeof testCase.id !== "string" ||
        testCase.id.trim() === "" ||
        typeof testCase.kind !== "string" ||
        testCase.kind.trim() === "" ||
        !Object.hasOwn(testCase, "expect")
      ) {
        throw new Error(`向量文件 ${file} 中存在缺少 id / kind / expect 的用例`);
      }
      if (seenIds.has(testCase.id)) {
        throw new Error(`向量用例 id 重复：${testCase.id}`);
      }
      seenIds.add(testCase.id);
      vectors.push({ ...testCase, suite: raw.suite, file });
    }
  }
  return vectors;
}

export function runVector(adapter, testCase) {
  const handler = handlers[testCase.kind];
  const expected = testCase.expect;
  if (handler === undefined) {
    return {
      passed: false,
      expected,
      actual: null,
      message: `未知的向量类型：${testCase.kind}`,
    };
  }
  let actual;
  let thrown = null;
  try {
    actual = toJsonSafe(handler(adapter, testCase.input ?? {}));
  } catch (error) {
    thrown = error;
    actual = { error: true };
  }
  const passed = isDeepStrictEqual(actual, expected);
  let message = null;
  if (!passed) {
    if (thrown !== null) {
      message = `未预期的错误：${thrown instanceof Error ? thrown.message : String(thrown)}`;
    } else {
      message = "实际结果与期望不一致";
    }
  }
  return { passed, expected, actual, message };
}

export function runVectors(adapter, vectors = loadVectors()) {
  validateAdapter(adapter);
  return vectors.map((testCase) => ({
    id: testCase.id,
    kind: testCase.kind,
    suite: testCase.suite,
    description: testCase.description ?? "",
    ...runVector(adapter, testCase),
  }));
}
