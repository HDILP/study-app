import {
  findWork,
  isVocabularyWork,
  resolveUnit,
  resolveWalkPositionIndex,
  sequentialItemsForWork,
  type ContentPack,
  type LearningState,
  type VocabularyEntry,
  type WorkSummary,
} from "@study-app/core";

const PREVIEW_SENTENCES = 3;
const PREVIEW_ENTRIES = 5;
const LABEL_MAX = 12;

export interface WorkCard {
  readonly work: WorkSummary;
  readonly isVocabulary: boolean;
  /** 中文作品：前 3 句预览；英语词表为空 */
  readonly sentences: readonly string[];
  /** 英语词表：前 5 个词条预览；中文作品为空 */
  readonly entries: readonly VocabularyEntry[];
  /** 上次推进到哪（缩到 12 字）；没有有效位置时为 null */
  readonly positionLabel: string | null;
  /** 从哪个复习单元开始：位置失效时按回退规则解析 */
  readonly startIndex: number;
  readonly total: number;
}

function shorten(text: string): string {
  return text.length <= LABEL_MAX ? text : `${text.slice(0, LABEL_MAX)}…`;
}

/** 位置指向的单元仍然存在才算位置；单元消失时按回退规则解析下标。 */
function positionLabel(
  pack: ContentPack,
  state: LearningState,
  workId: string,
): string | null {
  const work = findWork(pack, workId);
  if (!work) return null;
  const hasValid = (state.walkPositions ?? []).some((position) => {
    if (position.workId !== workId) return false;
    const unit = resolveUnit(pack, position.unitId);
    return unit != null && unit.work.id === workId;
  });
  if (!hasValid) return null;
  const index = resolveWalkPositionIndex(pack, state, workId);
  const item = sequentialItemsForWork(pack, state, work)[index];
  return item ? shorten(item.answer) : null;
}

/** 作品列表的卡片数据：预览、上次推进到哪与起始下标。 */
export function buildWorkCards(
  pack: ContentPack,
  state: LearningState,
  works: readonly WorkSummary[],
): WorkCard[] {
  return works.map((work) => {
    const full = findWork(pack, work.id);
    const isVocabulary = isVocabularyWork(work);
    const entries = isVocabulary ? (work.vocabulary ?? []).slice(0, PREVIEW_ENTRIES) : [];
    const sentences = isVocabulary ? [] : work.sentences.slice(0, PREVIEW_SENTENCES);
    const total = full ? sequentialItemsForWork(pack, state, full).length : 0;
    return {
      work,
      isVocabulary,
      sentences,
      entries,
      positionLabel: positionLabel(pack, state, work.id),
      startIndex: resolveWalkPositionIndex(pack, state, work.id),
      total,
    };
  });
}
