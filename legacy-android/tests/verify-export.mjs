// 用现代端（packages/core）解析器验证 legacy 端导出的内容包与学习状态。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  getUnitSchedule,
  importContentPack,
  mergeLearningStates,
  parseLearningState,
  reconcileLearningState,
  serializeLearningState,
} from "../../packages/core/src/index.ts";

function assert(condition, message) {
  if (!condition) {
    console.error("FAIL " + message);
    process.exit(1);
  }
  console.log("PASS " + message);
}

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node verify-export.mjs <export-dir>");
  process.exit(2);
}

const packText = readFileSync(join(dir, "pack-export.json"), "utf8");
const stateText = readFileSync(join(dir, "state-export.json"), "utf8");

const pack = importContentPack(packText);
assert(pack.id === "gaokao-2026" && pack.version === "2026.1", "现代端 importContentPack 接受 legacy 导出的内容包");

const parsed = parseLearningState(stateText);
assert(parsed.pack.id === pack.id && parsed.pack.version === pack.version, "现代端 parseLearningState 读出 pack 信息一致");
assert(parsed.state.reviews.length === 3, "现代端读出的复习记录数量一致");
assert(parsed.state.characterErrors && parsed.state.characterErrors.length === 1, "现代端读出错字记录");
assert(
  parsed.state.characterErrors[0].sentenceUnitId === "chinese/bx1/u1/shu-dao-nan/s1" &&
    parsed.state.characterErrors[0].charIndex === 1 &&
    parsed.state.characterErrors[0].char === "吁",
  "错字记录字段完整保留",
);
assert(
  parsed.settings && parsed.settings.examDate === "2026-06-07" && parsed.settings.dailyCap === 50 && parsed.settings.errorMarkingEnabled === true,
  "设置字段完整保留",
);

const reconciled = reconcileLearningState(pack, parsed.state);
assert(reconciled.migrated === false, "现代端 reconcileLearningState 能解析 legacy 导出的全部单元 id");

const againText = serializeLearningState(reconciled.state, pack, {
  exportedAt: parsed.exportedAt,
  settings: parsed.settings,
});
const again = parseLearningState(againText);
assert(isDeepStrictEqual(again.state, parsed.state), "导出状态经现代端序列化再解析保持一致");
assert(isDeepStrictEqual(again.settings, parsed.settings), "设置经现代端 round-trip 保持一致");

// legacy 复习闭环导出的学习状态（固定规则 + 真实时间戳）交给现代端导入与重放。
const legacyReviewText = readFileSync(join(dir, "legacy-review-state.json"), "utf8");
const legacyReview = parseLearningState(legacyReviewText);
const legacyS1 = "chinese/bx1/u1/shu-dao-nan/s1";
const legacyS1a1 = "chinese/bx1/u1/shu-dao-nan/s1.a1";
assert(
  legacyReview.pack.id === "gaokao-2026" && legacyReview.pack.version === "2026.1",
  "现代端接受旧手机复习闭环导出的学习状态文件",
);
assert(legacyReview.state.reviews.length === 3, "旧手机导出包含全部真实复习记录");
assert(
  legacyReview.state.reviews.some(
    (record) =>
      record.unitId === legacyS1 &&
      record.rating === "forgot" &&
      record.reviewedAt === "2026-12-20T04:00:05.000Z",
  ),
  "旧手机「不记得」记录保留真实时间戳与评分",
);
assert(
  legacyReview.state.reviews.some(
    (record) =>
      record.unitId === legacyS1a1 &&
      record.rating === "remember" &&
      record.reviewedAt === "2026-12-20T04:01:00.000Z",
  ),
  "旧手机「记得」记录保留真实时间戳与评分",
);
assert(
  legacyReview.state.characterErrors &&
    legacyReview.state.characterErrors.length === 1 &&
    legacyReview.state.characterErrors[0].char === "吁",
  "旧手机导出保留导入的错字记录",
);
assert(
  legacyReview.settings &&
    legacyReview.settings.examDate === "2026-06-07" &&
    legacyReview.settings.dailyCap === 50 &&
    legacyReview.settings.errorMarkingEnabled === false,
  "旧手机导出保留导入的学习者设置",
);
const reconciledLegacy = reconcileLearningState(pack, legacyReview.state);
assert(reconciledLegacy.migrated === false, "旧手机复习记录的单元 id 均可解析");

const mergedWithMain = mergeLearningStates(
  {
    schema: "study-app/state@1",
    reviews: [
      {
        unitId: legacyS1,
        reviewedAt: "2026-12-19T09:30:00.000Z",
        rating: "remember",
      },
    ],
  },
  reconciledLegacy.state,
);
const mergedSchedule = getUnitSchedule(pack, mergedWithMain, legacyS1, {
  now: "2026-12-20T06:00:00.000Z",
});
assert(
  mergedSchedule && mergedSchedule.reviewCount === 3 && mergedSchedule.isNew === false,
  "合并主设备记录后现代端重放 s1 的 3 条记录",
);
assert(
  mergedSchedule.dueAt !== "2026-12-21T04:00:05.000Z" &&
    Date.parse(mergedSchedule.dueAt) < Date.parse("2026-12-21T04:00:05.000Z"),
  "到期时间由现代端从复习记录重放 FSRS 决定，而不是旧手机的 +1 天固定规则",
);
