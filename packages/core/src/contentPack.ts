import type {
  BookInfo,
  ContentPack,
  Sentence,
  UnitInfo,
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
  return parseCodeTable(raw, "books", (value, where) => ({
    subject: requireString(value, "subject", where),
    name: requireString(value, "name", where),
  }));
}

function parseUnits(raw: unknown): Record<string, UnitInfo> {
  return parseCodeTable(raw, "units", (value, where) => ({
    name: requireString(value, "name", where),
  }));
}

function parseSentences(raw: unknown, where: string): Sentence[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ContentPackError(`${where}.sentences 必须是非空数组`);
  }
  const seen = new Set<string>();
  const sentences: Sentence[] = [];
  raw.forEach((item, index) => {
    if (!isDict(item)) {
      throw new ContentPackError(`${where}.sentences[${index}] 必须是对象`);
    }
    const anchor = requireString(item, "anchor", `${where}.sentences[${index}]`);
    const text = requireString(item, "text", `${where}.sentences[${index}]`);
    if (seen.has(anchor)) {
      throw new ContentPackError(`${where} 内句子锚点重复：${anchor}`);
    }
    seen.add(anchor);
    sentences.push({ anchor, text });
  });
  return sentences;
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
    const book = requireString(item, "book", where);
    const unit = requireString(item, "unit", where);
    const title = requireString(item, "title", where);
    const author = requireString(item, "author", where);
    const kind = typeof item.kind === "string" && item.kind.trim() !== "" ? item.kind : "poem";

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
      sentences: parseSentences(item.sentences, where),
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
  const units = parseUnits(value.units);
  const works = parseWorks(value.works, books, units);

  return { schema: "study-app/pack@1", id, name, version, license, books, units, works };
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

export function unitIdFor(work: Work, anchor: string): string {
  // 英语词表作品没有作品层：english/<book>/<unit>/<anchor>
  if (work.kind === "word-list" || work.kind === "phrase-list") {
    return `${work.subject}/${work.book}/${work.unit}/${anchor}`;
  }
  return `${work.id}/${anchor}`;
}

export function findWork(pack: ContentPack, workId: string): Work | undefined {
  return pack.works.find((work) => work.id === workId);
}

export function findUnit(
  pack: ContentPack,
  unitId: string,
): { work: Work; sentence: Sentence } | undefined {
  for (const work of pack.works) {
    for (const sentence of work.sentences) {
      if (unitIdFor(work, sentence.anchor) === unitId) {
        return { work, sentence };
      }
    }
  }
  return undefined;
}

export function summarizeWork(pack: ContentPack, work: Work): WorkSummary {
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
    ...(work.vocabulary ? { vocabulary: work.vocabulary } : {}),
  };
}

export function listWorks(pack: ContentPack): WorkSummary[] {
  return pack.works.map((work) => summarizeWork(pack, work));
}
