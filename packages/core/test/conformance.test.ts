import { describe, expect, it } from "vitest";
import * as core from "../src/index";
import {
  CONFORMANCE_VERSION,
  loadVectors,
  runVector,
} from "../../../conformance/runner.mjs";

const vectors = loadVectors();

describe("一致性测试向量：参考实现", () => {
  it(`套件版本为 ${CONFORMANCE_VERSION}，覆盖格式、评分、到期、合并与时钟校验`, () => {
    const kinds = new Set(vectors.map((testCase) => testCase.kind));
    for (const requiredKind of [
      "content-pack-valid",
      "content-pack-invalid",
      "learning-state-parse",
      "learning-state-invalid",
      "learning-state-serialize",
      "learning-state-serialize-invalid",
      "record-review",
      "record-review-invalid",
      "rating-due-relations",
      "unit-schedule",
      "due-queue",
      "merge-states",
      "clock-skew",
    ]) {
      expect(kinds.has(requiredKind), `缺少向量类型：${requiredKind}`).toBe(true);
    }
  });

  for (const testCase of vectors) {
    it(`${testCase.suite} / ${testCase.id}`, () => {
      const result = runVector(core, testCase);
      expect(result.passed, result.message ?? undefined).toBe(true);
      expect(result.actual).toEqual(result.expected);
    });
  }
});
