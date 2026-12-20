import { listUnits, resolveUnit, unitIdFor } from "./contentPack.ts";
import type {
  CharacterError,
  ContentPack,
  Cue,
  LearningState,
  ResolvedUnit,
  ReviewItem,
  UnitKind,
  Work,
} from "./types.ts";

/** 内容包单元的解析结果，与 ticket 04 的 ResolvedUnit 保持一致。 */
export type PackUnit = ResolvedUnit;

export interface ErrorUnit {
  readonly kind: "character-error";
  readonly unitId: string;
  readonly anchor: string;
  readonly work: Work;
  readonly sentence: Extract<PackUnit, { kind: "sentence" }>["sentence"];
  readonly error: CharacterError;
}

export type CatalogUnit = PackUnit | ErrorUnit;

export function characterErrorUnitId(sentenceUnitId: string, charIndex: number): string {
  return `${sentenceUnitId}.e${charIndex}`;
}

/** 确定性顺序：works 顺序；中文每句后依次 sentence、其 annotations（声明顺序）、translation；英语按 vocabulary 顺序。 */
export function enumeratePackUnits(pack: ContentPack): PackUnit[] {
  return listUnits(pack);
}

/** state.characterErrors 派生的错字单元；只保留句子仍在 pack 中的，按派生 unitId 去重。 */
export function enumerateErrorUnits(pack: ContentPack, state: LearningState): ErrorUnit[] {
  const sentenceUnits = new Map<string, Extract<PackUnit, { kind: "sentence" }>>();
  for (const unit of enumeratePackUnits(pack)) {
    if (unit.kind === "sentence") sentenceUnits.set(unit.unitId, unit);
  }
  const seen = new Set<string>();
  const errors: ErrorUnit[] = [];
  for (const error of state.characterErrors ?? []) {
    const sentenceUnit = sentenceUnits.get(error.sentenceUnitId);
    if (!sentenceUnit) continue;
    const unitId = characterErrorUnitId(error.sentenceUnitId, error.charIndex);
    if (seen.has(unitId)) continue;
    seen.add(unitId);
    errors.push({
      kind: "character-error",
      unitId,
      anchor: `${sentenceUnit.anchor}.e${error.charIndex}`,
      work: sentenceUnit.work,
      sentence: sentenceUnit.sentence,
      error,
    });
  }
  return errors;
}

export function enumerateCatalogUnits(pack: ContentPack, state: LearningState): CatalogUnit[] {
  return [...enumeratePackUnits(pack), ...enumerateErrorUnits(pack, state)];
}

export function findCatalogUnit(
  pack: ContentPack,
  state: LearningState,
  unitId: string,
): CatalogUnit | undefined {
  const packUnit = resolveUnit(pack, unitId);
  if (packUnit) return packUnit;
  return enumerateErrorUnits(pack, state).find((unit) => unit.unitId === unitId);
}

export function unitKind(unit: CatalogUnit): UnitKind {
  return unit.kind;
}

export function dueItemFor(unit: CatalogUnit): ReviewItem {
  switch (unit.kind) {
    case "sentence":
      return {
        unitId: unit.unitId,
        anchor: unit.anchor,
        cue: { kind: "title-author", title: unit.work.title, author: unit.work.author },
        answer: unit.sentence.text,
      };
    case "annotation":
      return {
        unitId: unit.unitId,
        anchor: unit.anchor,
        cue: {
          kind: "annotation-term",
          term: unit.annotation.term,
          sentence: unit.sentence.text,
        },
        answer: unit.annotation.text,
      };
    case "translation":
      return {
        unitId: unit.unitId,
        anchor: unit.anchor,
        cue: { kind: "sentence-text", text: unit.sentence.text },
        answer: unit.sentence.translation!,
      };
    case "word":
    case "phrase":
      return {
        unitId: unit.unitId,
        anchor: unit.anchor,
        cue: { kind: "meaning", meaning: unit.entry.meaning },
        answer: unit.entry.term,
      };
    case "character-error":
      return {
        unitId: unit.unitId,
        anchor: unit.anchor,
        cue: {
          kind: "character-error-context",
          sentence: unit.sentence.text,
          charIndex: unit.error.charIndex,
        },
        answer: unit.error.char,
        charIndex: unit.error.charIndex,
      };
  }
}

export function sequentialItemsForWork(
  pack: ContentPack,
  state: LearningState,
  work: Work,
): ReviewItem[] {
  const items: ReviewItem[] = [];
  const reviewCounts = new Map<string, number>();
  for (const record of state.reviews) {
    reviewCounts.set(record.unitId, (reviewCounts.get(record.unitId) ?? 0) + 1);
  }

  if (work.kind === "word-list" || work.kind === "phrase-list") {
    for (const entry of work.vocabulary ?? []) {
      const cue: Cue = { kind: "meaning", meaning: entry.meaning };
      items.push({
        unitId: unitIdFor(work, entry.anchor),
        anchor: entry.anchor,
        cue,
        answer: entry.term,
      });
    }
    return items;
  }

  work.sentences.forEach((sentence, index) => {
    const unitId = unitIdFor(work, sentence.anchor);
    const previous = index > 0 ? work.sentences[index - 1] : undefined;
    const count = reviewCounts.get(unitId) ?? 0;
    let cue: Cue;
    if (
      sentence.translation !== undefined &&
      sentence.translation !== "" &&
      count > 0 &&
      count % 3 === 0
    ) {
      cue = { kind: "translation", text: sentence.translation };
    } else if (previous) {
      cue = { kind: "previous-sentence", text: previous.text };
    } else {
      cue = { kind: "title-author", title: work.title, author: work.author };
    }
    items.push({ unitId, anchor: sentence.anchor, cue, answer: sentence.text });

    for (const annotation of sentence.annotations ?? []) {
      items.push({
        unitId: unitIdFor(work, annotation.anchor),
        anchor: annotation.anchor,
        cue: {
          kind: "annotation-term",
          term: annotation.term,
          sentence: sentence.text,
        },
        answer: annotation.text,
      });
    }

    if (sentence.translation !== undefined && sentence.translation !== "") {
      const anchor = `${sentence.anchor}.t`;
      items.push({
        unitId: unitIdFor(work, anchor),
        anchor,
        cue: { kind: "sentence-text", text: sentence.text },
        answer: sentence.translation,
      });
    }
  });

  return items;
}
