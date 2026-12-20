import {
  buildReviewQueue,
  type ContentPack,
  type DueQueueRequest,
  type LearningState,
  type ReviewQueue,
  type ReviewScope,
  type UnitKind,
} from "@study-app/core";
import type { ResolvedStudySettings } from "./settings";

export type VocabKindSelection = "all" | "word" | "phrase";

/** 英语筛选只保留所选类型：只复习单词时不带中文单元与短语，只复习短语时同理。 */
export function unitKindsForVocabKind(value: VocabKindSelection): UnitKind[] | undefined {
  if (value === "all") return undefined;
  return [value];
}

export function dueScopeFor(
  pack: ContentPack,
  selectedUnits: readonly string[],
  vocabKind: VocabKindSelection,
): ReviewScope | undefined {
  const units = selectedUnits.filter((unitKey) => unitKey in pack.units);
  const unitKinds = unitKindsForVocabKind(vocabKind);
  if (units.length === 0 && unitKinds === undefined) return undefined;
  const scope: { units?: readonly string[]; unitKinds?: readonly UnitKind[] } = {};
  if (units.length > 0) scope.units = units;
  if (unitKinds !== undefined) scope.unitKinds = unitKinds;
  return scope;
}

export function buildDueQueue(
  pack: ContentPack,
  state: LearningState,
  settings: ResolvedStudySettings,
  selectedUnits: readonly string[],
  vocabKind: VocabKindSelection,
  now: Date = new Date(),
): ReviewQueue & { mode: "due" } {
  const scope = dueScopeFor(pack, selectedUnits, vocabKind);
  const request: DueQueueRequest = {
    now,
    examDate: settings.examDate,
    dailyCap: settings.dailyCap,
    ...(scope !== undefined ? { scope } : {}),
  };
  return buildReviewQueue(pack, state, request) as ReviewQueue & { mode: "due" };
}
