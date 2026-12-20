// 用现代端（packages/core）解析器验证 legacy 端导出的内容包与学习状态。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  importContentPack,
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
