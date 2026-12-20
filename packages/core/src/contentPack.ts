import type {
  Annotation,
  BookInfo,
  ContentPack,
  Migration,
  ResolvedUnit,
  Sentence,
  UnitInfo,
  VocabularyEntry,
  Work,
  WorkSummary,
} from "./types.ts";

export class ContentPackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentPackError";
  }
}

type Dict = Record<string, unknown>;

const CODE_PATTERN = /^[a-z0-9]+$/;
const SLUG_PATTERN = /^[a-z0-9-]+$/;
const ANNOTATION_ANCHOR_PATTERN = /^[a-z0-9]+\.[a-z0-9]+$/;

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(source: Dict, key: string, where: string): string {
  const value = source[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new ContentPackError(`${where} 缺少非空字符串字段 ${key}`);
  }
  return value;
}

function optionalString(source: Dict, key: string, where: string): string | undefined {
  const value = source[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new ContentPackError(`${where} 的字段 ${key} 必须是字符串`);
  }
  return value.trim() === "" ? undefined : value;
}

function parseCodeTable<T>(
  raw: unknown,
  field: "books" | "units",
  parseEntry: (value: Dict, where: string) => T,
): Record<string, T> {
  if (!isDict(raw) || Object.keys(raw).length === 0) {
    throw new ContentPackError(`内容包缺少 ${field} 代号表`);
  }
  const result: Record<string, T> = {};
  for (const [code, value] of Object.entries(raw)) {
    const where = `${field}.${code}`;
    if (!isDict(value)) {
      throw new ContentPackError(`${where} 必须是对象`);
    }
    result[code] = parseEntry(value, where);
  }
  return result;
}

function parseBooks(raw: unknown): Record<string, BookInfo> {
  return parseCodeTable(raw, "books", (value, where) => {
    const subject = requireString(value, "subject", where);
    if (subject !== "chinese" && subject !== "english") {
      throw new ContentPackError(`${where} 的科目代号不支持：${subject}`);
    }
    return {
      subject,
      name: requireString(value, "name", where),
    };
  });
}

function parseUnits(raw: unknown, books: Record<string, BookInfo>): Record<string, UnitInfo> {
  const units = parseCodeTable(raw, "units", (value, where) => ({
    name: requireString(value, "name", where),
  }));
  for (const key of Object.keys(units)) {
    const separator = key.indexOf("/");
    if (separator <= 0 || separator === key.length - 1 || key.indexOf("/", separator + 1) !== -1) {
      throw new ContentPackError(`单元代号格式应为 <教材代号>/<单元代号>：${key}`);
    }
    const book = key.slice(0, separator);
    if (!books[book]) {
      throw new ContentPackError(`单元代号 ${key} 引用了不存在的教材代号：${book}`);
    }
  }
  return units;
}

function parseAnnotations(
  raw: unknown,
  sentenceAnchor: string,
  where: string,
  seenAnchors: Set<string>,
): Annotation[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    throw new ContentPackError(`${where}.annotations 必须是数组`);
  }
  return raw.map((item, index) => {
    const annotationWhere = `${where}.annotations[${index}]`;
    if (!isDict(item)) {
      throw new ContentPackError(`${annotationWhere} 必须是对象`);
    }
    const anchor = requireString(item, "anchor", annotationWhere);
    if (!ANNOTATION_ANCHOR_PATTERN.test(anchor)) {
      throw new ContentPackError(`${annotationWhere} 的注释锚点格式无效：${anchor}`);
    }
    if (!anchor.startsWith(`${sentenceAnchor}.`)) {
      throw new ContentPackError(
        `${annotationWhere} 的注释锚点 ${anchor} 前缀与所在句子锚点 ${sentenceAnchor} 不一致`,
      );
    }
    if (anchor === `${sentenceAnchor}.t`) {
      throw new ContentPackError(
        `${annotationWhere} 的注释锚点 ${anchor} 与翻译单元 id 冲突：注释锚点后缀不能为保留的 t`,
      );
    }
    if (seenAnchors.has(anchor)) {
      throw new ContentPackError(`作品内注释锚点重复：${anchor}`);
    }
    seenAnchors.add(anchor);
    return {
      anchor,
      term: requireString(item, "term", annotationWhere),
      text: requireString(item, "text", annotationWhere),
    };
  });
}

function parseChineseSentences(raw: unknown, where: string): Sentence[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ContentPackError(`${where}.sentences 必须是非空数组`);
  }
  const seenSentenceAnchors = new Set<string>();
  const seenAnnotationAnchors = new Set<string>();
  const sentences: Sentence[] = [];
  raw.forEach((item, index) => {
    const sentenceWhere = `${where}.sentences[${index}]`;
    if (!isDict(item)) {
      throw new ContentPackError(`${sentenceWhere} 必须是对象`);
    }
    const anchor = requireString(item, "anchor", sentenceWhere);
    if (!CODE_PATTERN.test(anchor)) {
      throw new ContentPackError(`${sentenceWhere} 的句子锚点格式无效：${anchor}`);
    }
    const text = requireString(item, "text", sentenceWhere);
    if (seenSentenceAnchors.has(anchor)) {
      throw new ContentPackError(`${where} 内句子锚点重复：${anchor}`);
    }
    seenSentenceAnchors.add(anchor);

    const annotations = parseAnnotations(item.annotations, anchor, sentenceWhere, seenAnnotationAnchors);
    let translation: string | undefined;
    if (item.translation !== undefined) {
      translation = requireString(item, "translation", sentenceWhere);
    }
    let prompt: string | undefined;
    if (item.prompt !== undefined) {
      prompt = requireString(item, "prompt", sentenceWhere);
    }

    const sentence: Sentence = {
      anchor,
      text,
      ...(annotations !== undefined ? { annotations } : {}),
      ...(translation !== undefined ? { translation } : {}),
      ...(prompt !== undefined ? { prompt } : {}),
    };
    sentences.push(sentence);
  });
  return sentences;
}

function parseEnglishVocabulary(
  raw: unknown,
  expectedPrefix: "w" | "p",
  where: string,
): VocabularyEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ContentPackError(`${where}.vocabulary 必须是非空数组`);
  }
  const seenAnchors = new Set<string>();
  const vocabulary: VocabularyEntry[] = [];
  raw.forEach((item, index) => {
    const entryWhere = `${where}.vocabulary[${index}]`;
    if (!isDict(item)) {
      throw new ContentPackError(`${entryWhere} 必须是对象`);
    }
    const anchor = requireString(item, "anchor", entryWhere);
    if (!CODE_PATTERN.test(anchor) || !anchor.startsWith(expectedPrefix)) {
      throw new ContentPackError(
        `${entryWhere} 的词条锚点必须以 ${expectedPrefix} 开头且只含小写字母和数字：${anchor}`,
      );
    }
    if (seenAnchors.has(anchor)) {
      throw new ContentPackError(`${where} 内词条锚点重复：${anchor}`);
    }
    seenAnchors.add(anchor);

    const phonetic = optionalString(item, "phonetic", entryWhere);
    const pos = optionalString(item, "pos", entryWhere);
    vocabulary.push({
      anchor,
      term: requireString(item, "term", entryWhere),
      meaning: requireString(item, "meaning", entryWhere),
      ...(phonetic !== undefined ? { phonetic } : {}),
      ...(pos !== undefined ? { pos } : {}),
    });
  });
  return vocabulary;
}

function parseEmptyEnglishSentences(raw: unknown, where: string): [] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new ContentPackError(`${where}.sentences 必须是数组`);
  }
  if (raw.length > 0) {
    throw new ContentPackError(`${where}.sentences 在英语词表作品中必须为空数组`);
  }
  return [];
}

function parseMigrations(raw: unknown): Migration[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new ContentPackError("内容包的 migrations 必须是数组");
  }
  const seenFrom = new Set<string>();
  return raw.map((item, index) => {
    const where = `migrations[${index}]`;
    if (!isDict(item)) {
      throw new ContentPackError(`${where} 必须是对象`);
    }
    const from = requireString(item, "from", where);
    const to = requireString(item, "to", where);
    if (seenFrom.has(from)) {
      throw new ContentPackError(`迁移表的 from 重复：${from}`);
    }
    seenFrom.add(from);
    return { from, to };
  });
}

function parseWorks(
  raw: unknown,
  books: Record<string, BookInfo>,
  units: Record<string, UnitInfo>,
): Work[] {
  if (!Array.isArray(raw)) {
    throw new ContentPackError("内容包缺少 works 数组");
  }
  const seenWorkIds = new Set<string>();
  const works: Work[] = [];
  raw.forEach((item, index) => {
    const where = `works[${index}]`;
    if (!isDict(item)) {
      throw new ContentPackError(`${where} 必须是对象`);
    }
    const workSlug = requireString(item, "id", where);
    const subject = requireString(item, "subject", where);
    if (subject !== "chinese" && subject !== "english") {
      throw new ContentPackError(`${where} 的科目代号不支持：${subject}`);
    }
    const book = requireString(item, "book", where);
    const unit = requireString(item, "unit", where);
    const title = requireString(item, "title", where);
    const author = requireString(item, "author", where);
    const kind =
      typeof item.kind === "string" && item.kind.trim() !== "" ? item.kind : "poem";

    const bookInfo = books[book];
    if (!bookInfo) {
      throw new ContentPackError(`${where} 引用了不存在的教材代号：${book}`);
    }
    if (bookInfo.subject !== subject) {
      throw new ContentPackError(`${where} 的科目 ${subject} 与教材 ${book} 的科目 ${bookInfo.subject} 不一致`);
    }
    const unitKey = `${book}/${unit}`;
    if (!units[unitKey]) {
      throw new ContentPackError(`${where} 引用了不存在的单元代号：${unitKey}`);
    }

    const isEnglish = subject === "english";
    let sentences: Sentence[];
    let vocabulary: VocabularyEntry[] | undefined;

    if (isEnglish) {
      if (kind !== "word-list" && kind !== "phrase-list") {
        throw new ContentPackError(`${where} 的英语作品 kind 必须是 word-list 或 phrase-list：${kind}`);
      }
      const expectedSlug = kind === "word-list" ? "words" : "phrases";
      if (workSlug !== expectedSlug) {
        throw new ContentPackError(`${where} 的英语作品代号必须是 ${expectedSlug}：${workSlug}`);
      }
      sentences = parseEmptyEnglishSentences(item.sentences, where);
      vocabulary = parseEnglishVocabulary(
        item.vocabulary,
        kind === "word-list" ? "w" : "p",
        where,
      );
    } else {
      if (kind !== "poem" && kind !== "prose") {
        throw new ContentPackError(`${where} 的中文作品 kind 必须是 poem 或 prose：${kind}`);
      }
      if (!SLUG_PATTERN.test(workSlug)) {
        throw new ContentPackError(
          `${where} 的作品代号只能包含小写字母、数字和连字符：${workSlug}`,
        );
      }
      sentences = parseChineseSentences(item.sentences, where);
    }

    const id = `${subject}/${book}/${unit}/${workSlug}`;
    if (seenWorkIds.has(id)) {
      throw new ContentPackError(`作品 id 重复：${id}`);
    }
    seenWorkIds.add(id);

    works.push({
      id,
      subject,
      book,
      unit,
      title,
      author,
      kind,
      sentences,
      ...(vocabulary !== undefined ? { vocabulary } : {}),
    });
  });
  return works;
}

function parseContentPack(value: unknown): ContentPack {
  if (!isDict(value)) {
    throw new ContentPackError("内容包必须是 JSON 对象");
  }
  const schema = requireString(value, "schema", "内容包");
  if (schema !== "study-app/pack@1") {
    throw new ContentPackError(`不支持的内容包 schema：${schema}`);
  }
  const id = requireString(value, "id", "内容包");
  const name = requireString(value, "name", "内容包");
  const version = requireString(value, "version", "内容包");
  const license = requireString(value, "license", "内容包");
  const books = parseBooks(value.books);
  const units = parseUnits(value.units, books);
  const works = parseWorks(value.works, books, units);
  const migrations = parseMigrations(value.migrations);

  return {
    schema: "study-app/pack@1",
    id,
    name,
    version,
    license,
    books,
    units,
    works,
    migrations,
  };
}

export function importContentPack(jsonText: string): ContentPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new ContentPackError("内容包不是有效的 JSON 文件");
  }
  return parseContentPack(parsed);
}

export function isVocabularyWork(work: { readonly kind: string }): boolean {
  return work.kind === "word-list" || work.kind === "phrase-list";
}

export function unitIdFor(work: Work, anchor: string): string {
  // 英语词表作品没有作品层：english/<book>/<unit>/<anchor>
  if (work.subject === "english" || isVocabularyWork(work)) {
    return `${work.subject}/${work.book}/${work.unit}/${anchor}`;
  }
  return `${work.id}/${anchor}`;
}

export function findWork(pack: ContentPack, workId: string): Work | undefined {
  return pack.works.find((work) => work.id === workId);
}

export function resolveUnit(pack: ContentPack, unitId: string): ResolvedUnit | undefined {
  for (const work of pack.works) {
    if (isVocabularyWork(work)) {
      const kind = work.kind === "word-list" ? ("word" as const) : ("phrase" as const);
      for (const entry of work.vocabulary ?? []) {
        if (unitIdFor(work, entry.anchor) === unitId) {
          return { kind, unitId, anchor: entry.anchor, work, entry };
        }
      }
      continue;
    }
    for (const sentence of work.sentences) {
      if (unitIdFor(work, sentence.anchor) === unitId) {
        return { kind: "sentence", unitId, anchor: sentence.anchor, work, sentence };
      }
      for (const annotation of sentence.annotations ?? []) {
        if (unitIdFor(work, annotation.anchor) === unitId) {
          return {
            kind: "annotation",
            unitId,
            anchor: annotation.anchor,
            work,
            sentence,
            annotation,
          };
        }
      }
      if (sentence.translation !== undefined) {
        const anchor = `${sentence.anchor}.t`;
        if (unitIdFor(work, anchor) === unitId) {
          return { kind: "translation", unitId, anchor, work, sentence };
        }
      }
    }
  }
  return undefined;
}

export function listUnits(pack: ContentPack): ResolvedUnit[] {
  const units: ResolvedUnit[] = [];
  for (const work of pack.works) {
    if (isVocabularyWork(work)) {
      const kind = work.kind === "word-list" ? ("word" as const) : ("phrase" as const);
      for (const entry of work.vocabulary ?? []) {
        units.push({
          kind,
          unitId: unitIdFor(work, entry.anchor),
          anchor: entry.anchor,
          work,
          entry,
        });
      }
      continue;
    }
    for (const sentence of work.sentences) {
      units.push({
        kind: "sentence",
        unitId: unitIdFor(work, sentence.anchor),
        anchor: sentence.anchor,
        work,
        sentence,
      });
      for (const annotation of sentence.annotations ?? []) {
        units.push({
          kind: "annotation",
          unitId: unitIdFor(work, annotation.anchor),
          anchor: annotation.anchor,
          work,
          sentence,
          annotation,
        });
      }
      if (sentence.translation !== undefined) {
        const anchor = `${sentence.anchor}.t`;
        units.push({
          kind: "translation",
          unitId: unitIdFor(work, anchor),
          anchor,
          work,
          sentence,
        });
      }
    }
  }
  return units;
}

export function summarizeWork(pack: ContentPack, work: Work): WorkSummary {
  let annotationCount = 0;
  let translationCount = 0;
  for (const sentence of work.sentences) {
    annotationCount += sentence.annotations?.length ?? 0;
    if (sentence.translation !== undefined) translationCount += 1;
  }
  return {
    id: work.id,
    title: work.title,
    author: work.author,
    subject: work.subject,
    book: work.book,
    unit: work.unit,
    bookName: pack.books[work.book]?.name ?? work.book,
    unitName: pack.units[`${work.book}/${work.unit}`]?.name ?? work.unit,
    kind: work.kind,
    sentences: work.sentences.map((sentence) => sentence.text),
    annotationCount,
    translationCount,
    ...(work.vocabulary !== undefined ? { vocabulary: work.vocabulary } : {}),
  };
}

export function listWorks(pack: ContentPack): WorkSummary[] {
  return pack.works.map((work) => summarizeWork(pack, work));
}
