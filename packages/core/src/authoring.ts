import { ContentPackError, importContentPack } from "./contentPack.ts";
import type {
  Annotation,
  BookInfo,
  ContentPack,
  Migration,
  Sentence,
  UnitInfo,
  VocabularyEntry,
  Work,
} from "./types.ts";

export class AuthoringPackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthoringPackError";
  }
}

type Dict = Record<string, unknown>;

const CODE_PATTERN = /^[a-z0-9]+$/;
const SLUG_PATTERN = /^[a-z0-9-]+$/;
const ENGLISH_FILE_PATTERN = /^english\/([a-z0-9]+)-(words|phrases)\.csv$/;
const ENGLISH_ID_PATTERN = /^english\/([a-z0-9]+)\/([a-z0-9]+)\/([a-z0-9]+)$/;

function fail(message: string): never {
  throw new AuthoringPackError(message);
}

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireField(source: Dict, key: string, where: string): string {
  const value = source[key];
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${where} 缺少非空字符串字段 ${key}`);
  }
  return value.trim();
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.\//, "");
}

interface Manifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly books: Record<string, BookInfo>;
  readonly units: Record<string, UnitInfo>;
  readonly migrations: Migration[];
}

function parseManifest(text: string): Manifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    fail("manifest.json 不是有效的 JSON 文件");
  }
  if (!isDict(parsed)) fail("manifest.json 必须是 JSON 对象");
  const schema = requireField(parsed, "schema", "manifest.json");
  if (schema !== "study-app/pack@1") {
    fail(`manifest.json 的 schema 不受支持：${schema}`);
  }
  const id = requireField(parsed, "id", "manifest.json");
  const name = requireField(parsed, "name", "manifest.json");
  const version = requireField(parsed, "version", "manifest.json");
  const license = requireField(parsed, "license", "manifest.json");

  if (!isDict(parsed.books) || Object.keys(parsed.books).length === 0) {
    fail("manifest.json 缺少 books 代号表");
  }
  const rawBooks = parsed.books;
  const books: Record<string, BookInfo> = {};
  for (const code of Object.keys(rawBooks).sort()) {
    if (!CODE_PATTERN.test(code)) {
      fail(`manifest.json 的教材代号只能包含小写字母和数字：${code}`);
    }
    const value = rawBooks[code];
    if (!isDict(value)) fail(`manifest.json 的 books.${code} 必须是对象`);
    const subject = requireField(value, "subject", `books.${code}`);
    if (subject !== "chinese" && subject !== "english") {
      fail(`books.${code} 的科目代号不支持：${subject}`);
    }
    books[code] = { subject, name: requireField(value, "name", `books.${code}`) };
  }

  if (!isDict(parsed.units) || Object.keys(parsed.units).length === 0) {
    fail("manifest.json 缺少 units 代号表");
  }
  const rawUnits = parsed.units;
  const units: Record<string, UnitInfo> = {};
  for (const key of Object.keys(rawUnits).sort()) {
    const separator = key.indexOf("/");
    if (
      separator <= 0 ||
      separator === key.length - 1 ||
      key.indexOf("/", separator + 1) !== -1
    ) {
      fail(`units 的键格式应为 <教材代号>/<单元代号>：${key}`);
    }
    const book = key.slice(0, separator);
    const unit = key.slice(separator + 1);
    if (!CODE_PATTERN.test(book) || !CODE_PATTERN.test(unit)) {
      fail(`units 的键只能包含小写字母和数字：${key}`);
    }
    if (!books[book]) {
      fail(`units.${key} 引用了不存在的教材代号：${book}`);
    }
    const value = rawUnits[key];
    if (!isDict(value)) fail(`units.${key} 必须是对象`);
    units[key] = { name: requireField(value, "name", `units.${key}`) };
  }

  const migrations: Migration[] = [];
  const rawMigrations = parsed.migrations;
  if (rawMigrations !== undefined) {
    if (!Array.isArray(rawMigrations)) fail("manifest.json 的 migrations 必须是数组");
    const seenFrom = new Set<string>();
    rawMigrations.forEach((item, index) => {
      const where = `migrations[${index}]`;
      if (!isDict(item)) fail(`${where} 必须是对象`);
      const from = requireField(item, "from", where);
      const to = requireField(item, "to", where);
      if (seenFrom.has(from)) fail(`迁移表的 from 重复：${from}`);
      seenFrom.add(from);
      migrations.push({ from, to });
    });
  }

  return { id, name, version, license, books, units, migrations };
}

interface ParsedFrontmatter {
  readonly values: Record<string, string>;
  readonly body: string;
}

function parseFrontmatter(text: string, path: string): ParsedFrontmatter {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  if (lines[0]?.trim() !== "---") {
    fail(`${path} 缺少 frontmatter`);
  }
  let closing = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]?.trim() === "---") {
      closing = index;
      break;
    }
  }
  if (closing === -1) fail(`${path} 的 frontmatter 未闭合`);

  const values: Record<string, string> = {};
  for (let index = 1; index < closing; index += 1) {
    const rawLine = lines[index] ?? "";
    if (rawLine.trim() === "" || rawLine.startsWith(" ") || rawLine.startsWith("\t")) {
      continue;
    }
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(rawLine);
    if (!match) fail(`${path} 的 frontmatter 行格式无效：${rawLine}`);
    const key = match[1]!;
    let value = (match[2] ?? "").trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return { values, body: lines.slice(closing + 1).join("\n") };
}

interface DraftSentence {
  readonly anchor: string;
  readonly text: string;
  readonly annotations: Annotation[];
  translation?: string;
}

function parseChineseMarkdown(
  path: string,
  text: string,
  manifest: Manifest,
  seenWorkIds: Set<string>,
): Work {
  const { values, body } = parseFrontmatter(text, path);
  const slug = values.id?.trim() ?? "";
  const subject = values.subject?.trim() ?? "";
  const book = values.book?.trim() ?? "";
  const unit = values.unit?.trim() ?? "";
  const title = values.title?.trim() ?? "";
  const author = values.author?.trim() ?? "";
  const kind = values.kind?.trim() ?? "";
  const source = values.source?.trim() ?? "";

  if (!slug) fail(`${path} 缺少必填字段 id`);
  if (!SLUG_PATTERN.test(slug)) {
    fail(`${path} 的作品代号只能包含小写字母、数字和连字符：${slug}`);
  }
  if (subject !== "chinese") fail(`${path} 的 subject 必须是 chinese`);
  if (!title) fail(`${path} 缺少必填字段 title`);
  if (!author) fail(`${path} 缺少必填字段 author`);
  if (!source) fail(`${path} 缺少必填字段 source（来源与许可）`);
  if (kind !== "poem" && kind !== "prose") {
    fail(`${path} 的 kind 必须是 poem 或 prose：${kind}`);
  }
  if (!book) fail(`${path} 缺少必填字段 book`);
  if (!unit) fail(`${path} 缺少必填字段 unit`);
  const bookInfo = manifest.books[book];
  if (!bookInfo) fail(`${path} 引用了清单中不存在的教材代号：${book}`);
  if (bookInfo.subject !== "chinese") {
    fail(`${path} 引用的教材 ${book} 科目不是 chinese`);
  }
  const unitKey = `${book}/${unit}`;
  if (!manifest.units[unitKey]) {
    fail(`${path} 引用了清单中不存在的单元代号：${unitKey}`);
  }

  const draftSentences: DraftSentence[] = [];
  const sentenceByAnchor = new Map<string, DraftSentence>();
  const annotationAnchors = new Set<string>();
  const rawAnnotations: Array<{ anchor: string; term: string; text: string; line: number }> = [];
  const translations = new Map<string, string>();
  const seenSections = new Set<string>();
  let section: "原文" | "注释" | "翻译" | null = null;

  const bodyLines = body.split("\n");
  bodyLines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line === "") return;
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const name = heading[1]!;
      if (name !== "原文" && name !== "注释" && name !== "翻译") {
        fail(`${path} 含有不支持的小节：## ${name}`);
      }
      if (seenSections.has(name)) fail(`${path} 的小节重复：## ${name}`);
      seenSections.add(name);
      section = name;
      return;
    }
    if (section === null) fail(`${path} 第 ${index + 1} 行不在任何小节内`);

    if (section === "原文") {
      const match = /^\[([a-z0-9]+)\]\s+(.+)$/.exec(line);
      if (!match) fail(`${path} 原文行格式无效（每行应为 [锚点] 一句）：${line}`);
      const anchor = match[1]!;
      const sentenceText = match[2]!.trim();
      if (!sentenceText) fail(`${path} 原文行缺少句子内容：${line}`);
      if (sentenceByAnchor.has(anchor)) {
        fail(`${path} 的句子锚点重复：${anchor}`);
      }
      const draft: DraftSentence = { anchor, text: sentenceText, annotations: [] };
      sentenceByAnchor.set(anchor, draft);
      draftSentences.push(draft);
    } else if (section === "注释") {
      const match = /^\[([a-z0-9]+\.[a-z0-9]+)\]\s+(.+)$/.exec(line);
      if (!match) fail(`${path} 注释行格式无效（应为 [句子锚点.注释锚点] 字词：释义）：${line}`);
      const anchor = match[1]!;
      if (annotationAnchors.has(anchor)) {
        fail(`${path} 的注释锚点重复：${anchor}`);
      }
      annotationAnchors.add(anchor);
      const content = match[2]!.trim();
      const colonIndex = content.search(/[：:]/);
      if (colonIndex === -1) fail(`${path} 注释行缺少冒号分隔的字词与释义：${line}`);
      const term = content.slice(0, colonIndex).trim();
      const explanation = content.slice(colonIndex + 1).trim();
      if (!term || !explanation) {
        fail(`${path} 注释行的被注释字词与释义都必须非空：${line}`);
      }
      rawAnnotations.push({ anchor, term, text: explanation, line: index + 1 });
    } else {
      const match = /^\[([a-z0-9]+)\]\s+(.+)$/.exec(line);
      if (!match) fail(`${path} 翻译行格式无效（应为 [锚点] 译文）：${line}`);
      const anchor = match[1]!;
      if (translations.has(anchor)) fail(`${path} 的句子翻译重复：${anchor}`);
      translations.set(anchor, match[2]!.trim());
    }
  });

  if (!seenSections.has("原文") || draftSentences.length === 0) {
    fail(`${path} 缺少 ## 原文 小节或原文为空`);
  }

  for (const raw of rawAnnotations) {
    const dotIndex = raw.anchor.indexOf(".");
    const sentenceAnchor = raw.anchor.slice(0, dotIndex);
    const sentence = sentenceByAnchor.get(sentenceAnchor);
    if (!sentence) {
      fail(`${path} 第 ${raw.line} 行的注释锚点 ${raw.anchor} 指向不存在的句子 ${sentenceAnchor}`);
    }
    sentence.annotations.push({ anchor: raw.anchor, term: raw.term, text: raw.text });
  }
  for (const [anchor, translation] of translations) {
    const sentence = sentenceByAnchor.get(anchor);
    if (!sentence) {
      fail(`${path} 的翻译锚点 ${anchor} 指向不存在的句子`);
    }
    sentence.translation = translation;
  }

  const id = `${subject}/${book}/${unit}/${slug}`;
  if (seenWorkIds.has(id)) fail(`作品 id 重复：${id}`);
  seenWorkIds.add(id);

  const sentences: Sentence[] = draftSentences.map((draft) => ({
    anchor: draft.anchor,
    text: draft.text,
    ...(draft.annotations.length > 0 ? { annotations: draft.annotations } : {}),
    ...(draft.translation !== undefined ? { translation: draft.translation } : {}),
  }));

  return { id, subject, book, unit, title, author, kind, sentences };
}

function parseCsvRows(text: string, path: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let index = 0;
  while (index < normalized.length) {
    const ch = normalized[index]!;
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      field += ch;
      index += 1;
      continue;
    }
    if (ch === '"' && field === "") {
      inQuotes = true;
      index += 1;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      index += 1;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && normalized[index + 1] === "\n") index += 1;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      index += 1;
      continue;
    }
    field += ch;
    index += 1;
  }
  if (inQuotes) fail(`${path} 的 CSV 引号未闭合`);
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((candidate) => !(candidate.length === 1 && candidate[0]!.trim() === ""));
}

function parseEnglishCsv(
  path: string,
  text: string,
  bookCode: string,
  listType: "words" | "phrases",
  manifest: Manifest,
  seenEntryIds: Set<string>,
  addWork: (work: Work) => void,
): void {
  const bookInfo = manifest.books[bookCode];
  if (!bookInfo) fail(`${path} 引用了清单中不存在的教材代号：${bookCode}`);
  if (bookInfo.subject !== "english") {
    fail(`${path} 的教材 ${bookCode} 科目不是 english`);
  }

  const rows = parseCsvRows(text, path);
  if (rows.length === 0) fail(`${path} 的 CSV 为空`);
  const header = rows[0]!.map((cell) => cell.trim());
  const requiredColumns = ["id", listType === "words" ? "word" : "phrase", "meaning"];
  const allowedColumns = new Set(["id", "word", "phrase", "phonetic", "pos", "meaning"]);
  const seenHeaders = new Set<string>();
  for (const column of header) {
    if (!column) fail(`${path} 的 CSV 表头包含空列名`);
    if (seenHeaders.has(column)) fail(`${path} 的 CSV 表头列名重复：${column}`);
    if (!allowedColumns.has(column)) fail(`${path} 的 CSV 表头包含不支持的列：${column}`);
    seenHeaders.add(column);
  }
  for (const required of requiredColumns) {
    if (!seenHeaders.has(required)) fail(`${path} 的 CSV 表头缺少列：${required}`);
  }
  if (rows.length === 1) fail(`${path} 的 CSV 没有词条`);

  const termColumn = listType === "words" ? "word" : "phrase";
  const expectedPrefix = listType === "words" ? "w" : "p";
  const groups = new Map<string, { book: string; unit: string; entries: VocabularyEntry[] }>();

  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const cells = rows[rowIndex]!;
    if (cells.length !== header.length) {
      fail(
        `${path} 第 ${rowIndex + 1} 行字段数为 ${cells.length}，应为 ${header.length}`,
      );
    }
    const record: Record<string, string> = {};
    header.forEach((column, columnIndex) => {
      record[column] = cells[columnIndex]!.trim();
    });
    const entryId = record.id ?? "";
    const term = record[termColumn] ?? "";
    const meaning = record.meaning ?? "";
    if (!entryId) fail(`${path} 第 ${rowIndex + 1} 行缺少 id`);
    if (!term) fail(`${path} 第 ${rowIndex + 1} 行的 ${termColumn} 不能为空`);
    if (!meaning) fail(`${path} 第 ${rowIndex + 1} 行的 meaning 不能为空`);

    const match = ENGLISH_ID_PATTERN.exec(entryId);
    if (!match) {
      fail(`${path} 第 ${rowIndex + 1} 行的 id 格式无效（应为 english/<教材>/<单元>/<锚点>）：${entryId}`);
    }
    const idBook = match[1]!;
    const idUnit = match[2]!;
    const anchor = match[3]!;
    if (idBook !== bookCode) {
      fail(`${path} 第 ${rowIndex + 1} 行 id 的教材代号 ${idBook} 与文件名 ${bookCode} 不一致`);
    }
    const unitKey = `${idBook}/${idUnit}`;
    if (!manifest.units[unitKey]) {
      fail(`${path} 第 ${rowIndex + 1} 行引用了清单中不存在的单元代号：${unitKey}`);
    }
    if (!anchor.startsWith(expectedPrefix)) {
      fail(`${path} 第 ${rowIndex + 1} 行的锚点必须以 ${expectedPrefix} 开头：${anchor}`);
    }
    if (seenEntryIds.has(entryId)) fail(`词条 id 重复：${entryId}`);
    seenEntryIds.add(entryId);

    const phonetic = record.phonetic ?? "";
    const pos = record.pos ?? "";
    const entry: VocabularyEntry = {
      anchor,
      term,
      meaning,
      ...(phonetic !== "" ? { phonetic } : {}),
      ...(pos !== "" ? { pos } : {}),
    };
    const groupKey = `${idBook}/${idUnit}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { book: idBook, unit: idUnit, entries: [] };
      groups.set(groupKey, group);
    }
    group.entries.push(entry);
  }

  for (const group of groups.values()) {
    const unitName = manifest.units[`${group.book}/${group.unit}`]!.name;
    const workId = `english/${group.book}/${group.unit}/${listType}`;
    const kind = listType === "words" ? "word-list" : "phrase-list";
    const suffix = listType === "words" ? "单词" : "短语";
    addWork({
      id: workId,
      subject: "english",
      book: group.book,
      unit: group.unit,
      title: `${unitName} ${suffix}`,
      author: bookInfo.name,
      kind,
      sentences: [],
      vocabulary: group.entries,
    });
  }
}

export function convertAuthoringPack(files: Readonly<Record<string, string>>): ContentPack {
  const normalizedFiles = new Map<string, string>();
  const paths: string[] = [];
  for (const originalPath of Object.keys(files)) {
    const path = normalizePath(originalPath);
    if (normalizedFiles.has(path)) {
      fail(`创作文件路径重复：${path}`);
    }
    normalizedFiles.set(path, files[originalPath]!);
    paths.push(path);
  }
  paths.sort();

  const manifestText = normalizedFiles.get("manifest.json");
  if (manifestText === undefined) fail("创作目录缺少 manifest.json");
  const manifest = parseManifest(manifestText);

  const seenWorkIds = new Set<string>();
  const seenEntryIds = new Set<string>();
  const works: Work[] = [];
  for (const path of paths) {
    if (path === "manifest.json") continue;
    if (path.startsWith("chinese/") && path.endsWith(".md")) {
      works.push(parseChineseMarkdown(path, normalizedFiles.get(path)!, manifest, seenWorkIds));
      continue;
    }
    if (path.startsWith("english/") && path.endsWith(".csv")) {
      const match = ENGLISH_FILE_PATTERN.exec(path);
      if (!match) {
        fail(`${path} 的文件名不符合 <教材代号>-words.csv 或 <教材代号>-phrases.csv`);
      }
      const bookCode = match[1]!;
      const listType = match[2] as "words" | "phrases";
      parseEnglishCsv(
        path,
        normalizedFiles.get(path)!,
        bookCode,
        listType,
        manifest,
        seenEntryIds,
        (work) => {
          if (seenWorkIds.has(work.id)) fail(`作品 id 重复：${work.id}`);
          seenWorkIds.add(work.id);
          works.push(work);
        },
      );
    }
  }

  const runtimePack = {
    schema: "study-app/pack@1",
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    license: manifest.license,
    books: manifest.books,
    units: manifest.units,
    works: works.map((work) => ({
      ...work,
      id: work.id.slice(work.id.lastIndexOf("/") + 1),
    })),
    migrations: manifest.migrations,
  };

  try {
    return importContentPack(JSON.stringify(runtimePack));
  } catch (error) {
    if (error instanceof ContentPackError) {
      fail(`转换内容包未通过运行时校验：${error.message}`);
    }
    throw error;
  }
}
