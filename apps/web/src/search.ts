import {
  isVocabularyWork,
  resolveUnit,
  sequentialItemsForWork,
  unitIdFor,
  type ContentPack,
  type LearningState,
  type ReviewItem,
  type Work,
} from "@study-app/core";

/** 搜索结果的类型分组：标题、句子、注释、单词、短语；不含译文与错字。 */
export type SearchGroupKind = "title" | "sentence" | "annotation" | "word" | "phrase";

export const SEARCH_GROUP_LABELS: Readonly<Record<SearchGroupKind, string>> = {
  title: "标题",
  sentence: "句子",
  annotation: "注释",
  word: "单词",
  phrase: "短语",
};

const GROUP_ORDER: readonly SearchGroupKind[] = [
  "title",
  "sentence",
  "annotation",
  "word",
  "phrase",
];

export interface SearchHit {
  readonly group: SearchGroupKind;
  readonly workId: string;
  readonly workTitle: string;
  readonly book: string;
  readonly bookName: string;
  readonly unitName: string;
  /** 命中的复习单元；作品没有任何复习单元时为 null */
  readonly unitId: string | null;
  readonly text: string;
  /** 作为上下文展示的消歧义信息 */
  readonly context: string | null;
}

export interface SearchGroup {
  readonly kind: SearchGroupKind;
  readonly label: string;
  readonly hits: readonly SearchHit[];
}

export interface SearchBookOption {
  readonly book: string;
  readonly name: string;
}

function normalize(text: string): string {
  return text.toLocaleLowerCase();
}

function contains(text: string, needle: string): boolean {
  return normalize(text).includes(needle);
}

/** 作品里第一个复习单元：中文第一句，英语第一个词条；没有单元时返回 null。 */
function firstUnitId(work: Work): string | null {
  if (isVocabularyWork(work)) {
    const entry = work.vocabulary?.[0];
    return entry ? unitIdFor(work, entry.anchor) : null;
  }
  const sentence = work.sentences[0];
  return sentence ? unitIdFor(work, sentence.anchor) : null;
}

/**
 * 在内容包里按关键词检索：标题、句子、注释（被注释词与释义）、单词、短语。
 * 译文不在范围内，错字由学习状态派生也不在范围内。
 */
export function searchPack(pack: ContentPack, query: string): SearchHit[] {
  const needle = normalize(query.trim());
  if (needle.length === 0) return [];
  const hits: SearchHit[] = [];

  for (const work of pack.works) {
    const base = {
      workId: work.id,
      workTitle: work.title,
      book: work.book,
      bookName: pack.books[work.book]?.name ?? work.book,
      unitName: pack.units[`${work.book}/${work.unit}`]?.name ?? work.unit,
    };
    if (contains(work.title, needle)) {
      hits.push({
        ...base,
        group: "title",
        unitId: firstUnitId(work),
        text: work.title,
        context: work.author === "" ? null : work.author,
      });
    }
    if (isVocabularyWork(work)) {
      const group: SearchGroupKind = work.kind === "phrase-list" ? "phrase" : "word";
      for (const entry of work.vocabulary ?? []) {
        if (!contains(entry.term, needle) && !contains(entry.meaning, needle)) continue;
        hits.push({
          ...base,
          group,
          unitId: unitIdFor(work, entry.anchor),
          text: entry.term,
          context: entry.meaning,
        });
      }
      continue;
    }
    for (const sentence of work.sentences) {
      if (contains(sentence.text, needle)) {
        hits.push({
          ...base,
          group: "sentence",
          unitId: unitIdFor(work, sentence.anchor),
          text: sentence.text,
          context: null,
        });
      }
      for (const annotation of sentence.annotations ?? []) {
        if (!contains(annotation.text, needle) && !contains(annotation.term, needle)) continue;
        hits.push({
          ...base,
          group: "annotation",
          unitId: unitIdFor(work, annotation.anchor),
          text: annotation.text,
          context: `${annotation.term} · ${sentence.text}`,
        });
      }
    }
  }
  return hits;
}

/** 按类型分组，空组不出现，组顺序固定为标题、句子、注释、单词、短语。 */
export function groupSearchHits(hits: readonly SearchHit[]): SearchGroup[] {
  const byKind = new Map<SearchGroupKind, SearchHit[]>();
  for (const hit of hits) {
    const list = byKind.get(hit.group);
    if (list) list.push(hit);
    else byKind.set(hit.group, [hit]);
  }
  return GROUP_ORDER.flatMap((kind) => {
    const groupHits = byKind.get(kind);
    if (!groupHits || groupHits.length === 0) return [];
    return [{ kind, label: SEARCH_GROUP_LABELS[kind], hits: groupHits }];
  });
}

/** 按教材筛选；空字符串或 null 表示全部。 */
export function filterSearchHitsByBook(
  hits: readonly SearchHit[],
  book: string | null | undefined,
): SearchHit[] {
  if (!book) return [...hits];
  return hits.filter((hit) => hit.book === book);
}

export function searchBookOptions(pack: ContentPack): SearchBookOption[] {
  return Object.entries(pack.books).map(([book, info]) => ({ book, name: info.name }));
}

/** 结果下方的一行消歧义标签：标题结果不再重复作品名。 */
export function searchHitMeta(hit: SearchHit): string {
  const parts =
    hit.group === "title"
      ? [hit.bookName, hit.unitName]
      : [hit.bookName, hit.unitName, hit.workTitle];
  return parts.filter((part) => part.length > 0).join(" · ");
}

/** 无结果时只说一句必要的实情；还没输入关键词时不占位。 */
export function emptySearchMessage(query: string, bookFiltered: boolean): string | null {
  const trimmed = query.trim();
  if (trimmed.length === 0) return null;
  return bookFiltered ? `当前教材里没有找到「${trimmed}」。` : `没有找到「${trimmed}」。`;
}

/** 直接复习用：为单个复习单元取回顾卡所需的条目，提示口径与逐篇推进一致。 */
export function findReviewItem(
  pack: ContentPack,
  state: LearningState,
  unitId: string,
): ReviewItem | null {
  const unit = resolveUnit(pack, unitId);
  if (!unit) return null;
  return sequentialItemsForWork(pack, state, unit.work).find((item) => item.unitId === unitId) ?? null;
}
