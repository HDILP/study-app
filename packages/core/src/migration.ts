import { ContentPackError, resolveUnit } from "./contentPack.ts";
import { characterErrorUnitId } from "./units.ts";
import type {
  CharacterError,
  ContentPack,
  LearningState,
  Migration,
  ReviewRecord,
  WalkPosition,
} from "./types.ts";

export class PackMigrationError extends ContentPackError {
  constructor(message: string) {
    super(message);
    this.name = "PackMigrationError";
  }
}

function applyOnce(unitId: string, migrations: readonly Migration[]): string {
  for (const migration of migrations) {
    if (migration.from === unitId) {
      return migration.to;
    }
    if (migration.from.endsWith("/") && unitId.startsWith(migration.from)) {
      return migration.to + unitId.slice(migration.from.length);
    }
  }
  return unitId;
}

function migrateUnitId(unitId: string, migrations: readonly Migration[]): string {
  let current = unitId;
  for (let step = 0; step <= migrations.length; step += 1) {
    const next = applyOnce(current, migrations);
    if (next === current) return current;
    current = next;
  }
  throw new PackMigrationError(`迁移规则存在循环，无法迁移 id：${unitId}`);
}

export function reconcileLearningState(
  pack: ContentPack,
  state: LearningState,
): { readonly state: LearningState; readonly migrated: boolean } {
  let migrated = false;
  const problems: string[] = [];

  const nextCharacterErrors: CharacterError[] = [];
  const derivedErrorUnitIds = new Set<string>();
  for (const error of state.characterErrors ?? []) {
    const sentenceUnitId = migrateUnitId(error.sentenceUnitId, pack.migrations);
    if (sentenceUnitId !== error.sentenceUnitId) migrated = true;

    const resolved = resolveUnit(pack, sentenceUnitId);
    if (!resolved || resolved.kind !== "sentence") {
      problems.push(`错字记录指向的句子不存在：${sentenceUnitId}`);
      nextCharacterErrors.push({ ...error, sentenceUnitId });
      continue;
    }

    const characters = Array.from(resolved.sentence.text);
    const expected = characters[error.charIndex];
    if (!Number.isInteger(error.charIndex) || error.charIndex < 0 || expected === undefined) {
      problems.push(
        `错字记录下标越界：${sentenceUnitId} 第 ${error.charIndex} 个字不在句子中（共 ${characters.length} 字）`,
      );
    } else if (expected !== error.char) {
      problems.push(
        `错字记录与原文不符：${sentenceUnitId} 第 ${error.charIndex} 个字应为「${expected}」，记录为「${error.char}」`,
      );
    } else {
      derivedErrorUnitIds.add(characterErrorUnitId(sentenceUnitId, error.charIndex));
    }

    nextCharacterErrors.push({ ...error, sentenceUnitId });
  }

  const nextReviews: ReviewRecord[] = [];
  const unresolvedIds: string[] = [];
  for (const review of state.reviews) {
    const unitId = migrateUnitId(review.unitId, pack.migrations);
    if (unitId !== review.unitId) migrated = true;
    const valid =
      resolveUnit(pack, unitId) !== undefined || derivedErrorUnitIds.has(unitId);
    if (!valid) {
      if (!unresolvedIds.includes(unitId)) unresolvedIds.push(unitId);
    }
    nextReviews.push({ ...review, unitId });
  }
  if (unresolvedIds.length > 0) {
    problems.push(`以下复习单元 id 无法在新内容包中解析：${unresolvedIds.join("、")}`);
  }

  if (problems.length > 0) {
    throw new PackMigrationError(problems.join("；"));
  }

  const nextWalkPositions: WalkPosition[] = [];
  for (const position of state.walkPositions ?? []) {
    const unitId = migrateUnitId(position.unitId, pack.migrations);
    if (unitId !== position.unitId) migrated = true;
    const resolved = resolveUnit(pack, unitId);
    if (!resolved || resolved.work.id !== position.workId) {
      migrated = true;
      continue;
    }
    nextWalkPositions.push({ ...position, unitId });
  }

  if (!migrated) {
    return { state, migrated: false };
  }

  const nextState: LearningState = {
    schema: state.schema,
    reviews: nextReviews,
    ...(state.characterErrors !== undefined ? { characterErrors: nextCharacterErrors } : {}),
    ...(state.walkPositions !== undefined ? { walkPositions: nextWalkPositions } : {}),
  };
  return { state: nextState, migrated: true };
}
