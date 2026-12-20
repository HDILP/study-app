package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** 内容包（study-app/pack@1）模型、纯 Java 严格解析与同格式序列化。 */
public final class ContentPack {
    public static final String SCHEMA = "study-app/pack@1";

    private static final Pattern CODE_PATTERN = Pattern.compile("^[a-z0-9]+$");
    private static final Pattern SLUG_PATTERN = Pattern.compile("^[a-z0-9-]+$");
    private static final Pattern ANNOTATION_ANCHOR_PATTERN = Pattern.compile("^[a-z0-9]+\\.[a-z0-9]+$");

    public String schema = SCHEMA;
    public String id;
    public String name;
    public String version;
    public String license;
    public final Map<String, Book> books = new LinkedHashMap<String, Book>();
    public final Map<String, UnitInfo> units = new LinkedHashMap<String, UnitInfo>();
    public final List<Work> works = new ArrayList<Work>();
    public final List<Migration> migrations = new ArrayList<Migration>();

    public static final class Book {
        public String subject;
        public String name;
    }

    public static final class UnitInfo {
        public String name;
    }

    public static final class Annotation {
        public String anchor;
        public String term;
        public String text;
    }

    public static final class Sentence {
        public String anchor;
        public String text;
        public List<Annotation> annotations;
        public String translation;
        /** 情境提示保留字段：存在时只校验非空字符串，原样保留以便同格式导出。 */
        public String prompt;
    }

    public static final class VocabEntry {
        public String anchor;
        public String term;
        public String meaning;
        public String phonetic;
        public String pos;
    }

    public static final class Work {
        public String id;
        public String slug;
        public String subject;
        public String book;
        public String unit;
        public String title;
        public String author;
        public String kind;
        public List<Sentence> sentences = new ArrayList<Sentence>();
        public List<VocabEntry> vocabulary;
    }

    public static final class Migration {
        public String from;
        public String to;
    }

    private ContentPack() {}

    public static ContentPack parse(String jsonText) {
        Object parsed;
        try {
            parsed = Json.parse(jsonText);
        } catch (Json.JsonException error) {
            throw new LegacyFormatException("内容包不是有效的 JSON 文件");
        }
        return parseValue(parsed);
    }

    static ContentPack parseValue(Object value) {
        if (!(value instanceof Map)) {
            throw new LegacyFormatException("内容包必须是 JSON 对象");
        }
        Map<String, Object> root = asMap(value);
        ContentPack pack = new ContentPack();
        String schema = requireString(root, "schema", "内容包");
        if (!SCHEMA.equals(schema)) {
            throw new LegacyFormatException("不支持的内容包 schema：" + schema);
        }
        pack.id = requireString(root, "id", "内容包");
        pack.name = requireString(root, "name", "内容包");
        pack.version = requireString(root, "version", "内容包");
        pack.license = requireString(root, "license", "内容包");
        parseBooks(root.get("books"), pack.books);
        parseUnits(root.get("units"), pack.books, pack.units);
        parseWorks(root.get("works"), pack.books, pack.units, pack.works);
        parseMigrations(root.get("migrations"), root.containsKey("migrations"), pack.migrations);
        return pack;
    }

    private static void parseBooks(Object raw, Map<String, Book> out) {
        if (!(raw instanceof Map) || ((Map<?, ?>) raw).isEmpty()) {
            throw new LegacyFormatException("内容包缺少 books 代号表");
        }
        for (Map.Entry<String, Object> entry : asMap(raw).entrySet()) {
            String code = entry.getKey();
            String where = "books." + code;
            if (!(entry.getValue() instanceof Map)) {
                throw new LegacyFormatException(where + " 必须是对象");
            }
            Map<String, Object> value = asMap(entry.getValue());
            String subject = requireString(value, "subject", where);
            if (!"chinese".equals(subject) && !"english".equals(subject)) {
                throw new LegacyFormatException(where + " 的科目代号不支持：" + subject);
            }
            Book book = new Book();
            book.subject = subject;
            book.name = requireString(value, "name", where);
            out.put(code, book);
        }
    }

    private static void parseUnits(Object raw, Map<String, Book> books, Map<String, UnitInfo> out) {
        if (!(raw instanceof Map) || ((Map<?, ?>) raw).isEmpty()) {
            throw new LegacyFormatException("内容包缺少 units 代号表");
        }
        for (Map.Entry<String, Object> entry : asMap(raw).entrySet()) {
            String key = entry.getKey();
            String where = "units." + key;
            if (!(entry.getValue() instanceof Map)) {
                throw new LegacyFormatException(where + " 必须是对象");
            }
            Map<String, Object> value = asMap(entry.getValue());
            UnitInfo unit = new UnitInfo();
            unit.name = requireString(value, "name", where);
            out.put(key, unit);
        }
        for (String key : out.keySet()) {
            int separator = key.indexOf('/');
            if (separator <= 0 || separator == key.length() - 1 || key.indexOf('/', separator + 1) != -1) {
                throw new LegacyFormatException("单元代号格式应为 <教材代号>/<单元代号>：" + key);
            }
            String book = key.substring(0, separator);
            if (!books.containsKey(book)) {
                throw new LegacyFormatException("单元代号 " + key + " 引用了不存在的教材代号：" + book);
            }
        }
    }

    private static List<Annotation> parseAnnotations(Object raw, String sentenceAnchor, String where,
                                                     java.util.Set<String> seenAnchors) {
        if (!(raw instanceof List)) {
            throw new LegacyFormatException(where + ".annotations 必须是数组");
        }
        List<Object> items = asList(raw);
        List<Annotation> out = new ArrayList<Annotation>();
        for (int index = 0; index < items.size(); index++) {
            String annotationWhere = where + ".annotations[" + index + "]";
            if (!(items.get(index) instanceof Map)) {
                throw new LegacyFormatException(annotationWhere + " 必须是对象");
            }
            Map<String, Object> item = asMap(items.get(index));
            String anchor = requireString(item, "anchor", annotationWhere);
            if (!ANNOTATION_ANCHOR_PATTERN.matcher(anchor).matches()) {
                throw new LegacyFormatException(annotationWhere + " 的注释锚点格式无效：" + anchor);
            }
            if (!anchor.startsWith(sentenceAnchor + ".")) {
                throw new LegacyFormatException(
                    annotationWhere + " 的注释锚点 " + anchor + " 前缀与所在句子锚点 " + sentenceAnchor + " 不一致");
            }
            if ((sentenceAnchor + ".t").equals(anchor)) {
                throw new LegacyFormatException(
                    annotationWhere + " 的注释锚点 " + anchor + " 与翻译单元 id 冲突：不能使用保留后缀 .t");
            }
            if (seenAnchors.contains(anchor)) {
                throw new LegacyFormatException("作品内注释锚点重复：" + anchor);
            }
            seenAnchors.add(anchor);
            Annotation annotation = new Annotation();
            annotation.anchor = anchor;
            annotation.term = requireString(item, "term", annotationWhere);
            annotation.text = requireString(item, "text", annotationWhere);
            out.add(annotation);
        }
        return out;
    }

    private static List<Sentence> parseChineseSentences(Object raw, String where) {
        if (!(raw instanceof List) || ((List<?>) raw).isEmpty()) {
            throw new LegacyFormatException(where + ".sentences 必须是非空数组");
        }
        List<Object> items = asList(raw);
        java.util.Set<String> seenSentenceAnchors = new java.util.HashSet<String>();
        java.util.Set<String> seenAnnotationAnchors = new java.util.HashSet<String>();
        List<Sentence> sentences = new ArrayList<Sentence>();
        for (int index = 0; index < items.size(); index++) {
            String sentenceWhere = where + ".sentences[" + index + "]";
            if (!(items.get(index) instanceof Map)) {
                throw new LegacyFormatException(sentenceWhere + " 必须是对象");
            }
            Map<String, Object> item = asMap(items.get(index));
            String anchor = requireString(item, "anchor", sentenceWhere);
            if (!CODE_PATTERN.matcher(anchor).matches()) {
                throw new LegacyFormatException(sentenceWhere + " 的句子锚点格式无效：" + anchor);
            }
            String text = requireString(item, "text", sentenceWhere);
            if (seenSentenceAnchors.contains(anchor)) {
                throw new LegacyFormatException(where + " 内句子锚点重复：" + anchor);
            }
            seenSentenceAnchors.add(anchor);
            Sentence sentence = new Sentence();
            sentence.anchor = anchor;
            sentence.text = text;
            if (item.containsKey("annotations")) {
                sentence.annotations = parseAnnotations(item.get("annotations"), anchor, sentenceWhere, seenAnnotationAnchors);
            }
            if (item.containsKey("translation")) {
                sentence.translation = requireString(item, "translation", sentenceWhere);
            }
            if (item.containsKey("prompt")) {
                sentence.prompt = requireString(item, "prompt", sentenceWhere);
            }
            sentences.add(sentence);
        }
        return sentences;
    }

    private static List<VocabEntry> parseEnglishVocabulary(Object raw, String expectedPrefix, String where) {
        if (!(raw instanceof List) || ((List<?>) raw).isEmpty()) {
            throw new LegacyFormatException(where + ".vocabulary 必须是非空数组");
        }
        List<Object> items = asList(raw);
        java.util.Set<String> seenAnchors = new java.util.HashSet<String>();
        List<VocabEntry> vocabulary = new ArrayList<VocabEntry>();
        for (int index = 0; index < items.size(); index++) {
            String entryWhere = where + ".vocabulary[" + index + "]";
            if (!(items.get(index) instanceof Map)) {
                throw new LegacyFormatException(entryWhere + " 必须是对象");
            }
            Map<String, Object> item = asMap(items.get(index));
            String anchor = requireString(item, "anchor", entryWhere);
            if (!CODE_PATTERN.matcher(anchor).matches() || !anchor.startsWith(expectedPrefix)) {
                throw new LegacyFormatException(
                    entryWhere + " 的词条锚点必须以 " + expectedPrefix + " 开头且只含小写字母和数字：" + anchor);
            }
            if (seenAnchors.contains(anchor)) {
                throw new LegacyFormatException(where + " 内词条锚点重复：" + anchor);
            }
            seenAnchors.add(anchor);
            VocabEntry entry = new VocabEntry();
            entry.anchor = anchor;
            entry.term = requireString(item, "term", entryWhere);
            entry.meaning = requireString(item, "meaning", entryWhere);
            entry.phonetic = optionalString(item, "phonetic", entryWhere);
            entry.pos = optionalString(item, "pos", entryWhere);
            vocabulary.add(entry);
        }
        return vocabulary;
    }

    private static List<Sentence> parseEmptyEnglishSentences(Map<String, Object> item, String where) {
        if (!item.containsKey("sentences")) {
            return new ArrayList<Sentence>();
        }
        Object raw = item.get("sentences");
        if (!(raw instanceof List)) {
            throw new LegacyFormatException(where + ".sentences 必须是数组");
        }
        if (!((List<?>) raw).isEmpty()) {
            throw new LegacyFormatException(where + ".sentences 在英语词表作品中必须为空数组");
        }
        return new ArrayList<Sentence>();
    }

    private static void parseMigrations(Object raw, boolean present, List<Migration> out) {
        if (!present) {
            return;
        }
        if (!(raw instanceof List)) {
            throw new LegacyFormatException("内容包的 migrations 必须是数组");
        }
        java.util.Set<String> seenFrom = new java.util.HashSet<String>();
        List<Object> items = asList(raw);
        for (int index = 0; index < items.size(); index++) {
            String where = "migrations[" + index + "]";
            if (!(items.get(index) instanceof Map)) {
                throw new LegacyFormatException(where + " 必须是对象");
            }
            Map<String, Object> item = asMap(items.get(index));
            Migration migration = new Migration();
            migration.from = requireString(item, "from", where);
            migration.to = requireString(item, "to", where);
            if (seenFrom.contains(migration.from)) {
                throw new LegacyFormatException("迁移表的 from 重复：" + migration.from);
            }
            seenFrom.add(migration.from);
            out.add(migration);
        }
    }

    private static void parseWorks(Object raw, Map<String, Book> books, Map<String, UnitInfo> units,
                                   List<Work> out) {
        if (!(raw instanceof List)) {
            throw new LegacyFormatException("内容包缺少 works 数组");
        }
        java.util.Set<String> seenWorkIds = new java.util.HashSet<String>();
        List<Object> items = asList(raw);
        for (int index = 0; index < items.size(); index++) {
            String where = "works[" + index + "]";
            if (!(items.get(index) instanceof Map)) {
                throw new LegacyFormatException(where + " 必须是对象");
            }
            Map<String, Object> item = asMap(items.get(index));
            String slug = requireString(item, "id", where);
            String subject = requireString(item, "subject", where);
            if (!"chinese".equals(subject) && !"english".equals(subject)) {
                throw new LegacyFormatException(where + " 的科目代号不支持：" + subject);
            }
            String book = requireString(item, "book", where);
            String unit = requireString(item, "unit", where);
            String title = requireString(item, "title", where);
            String author = requireString(item, "author", where);
            Object kindValue = item.get("kind");
            String kind = (kindValue instanceof String && !isBlank((String) kindValue))
                ? (String) kindValue : "poem";

            Book bookInfo = books.get(book);
            if (bookInfo == null) {
                throw new LegacyFormatException(where + " 引用了不存在的教材代号：" + book);
            }
            if (!bookInfo.subject.equals(subject)) {
                throw new LegacyFormatException(
                    where + " 的科目 " + subject + " 与教材 " + book + " 的科目 " + bookInfo.subject + " 不一致");
            }
            String unitKey = book + "/" + unit;
            if (!units.containsKey(unitKey)) {
                throw new LegacyFormatException(where + " 引用了不存在的单元代号：" + unitKey);
            }

            Work work = new Work();
            work.slug = slug;
            work.subject = subject;
            work.book = book;
            work.unit = unit;
            work.title = title;
            work.author = author;
            work.kind = kind;

            boolean english = "english".equals(subject);
            if (english) {
                if (!"word-list".equals(kind) && !"phrase-list".equals(kind)) {
                    throw new LegacyFormatException(
                        where + " 的英语作品 kind 必须是 word-list 或 phrase-list：" + kind);
                }
                String expectedSlug = "word-list".equals(kind) ? "words" : "phrases";
                if (!expectedSlug.equals(slug)) {
                    throw new LegacyFormatException(where + " 的英语作品代号必须是 " + expectedSlug + "：" + slug);
                }
                work.sentences = parseEmptyEnglishSentences(item, where);
                work.vocabulary = parseEnglishVocabulary(
                    item.get("vocabulary"), "word-list".equals(kind) ? "w" : "p", where);
            } else {
                if (!"poem".equals(kind) && !"prose".equals(kind)) {
                    throw new LegacyFormatException(where + " 的中文作品 kind 必须是 poem 或 prose：" + kind);
                }
                if (!SLUG_PATTERN.matcher(slug).matches()) {
                    throw new LegacyFormatException(
                        where + " 的作品代号只能包含小写字母、数字和连字符：" + slug);
                }
                work.sentences = parseChineseSentences(item.get("sentences"), where);
            }

            work.id = subject + "/" + book + "/" + unit + "/" + slug;
            if (seenWorkIds.contains(work.id)) {
                throw new LegacyFormatException("作品 id 重复：" + work.id);
            }
            seenWorkIds.add(work.id);
            out.add(work);
        }
    }

    public static boolean isVocabularyWork(Work work) {
        return "word-list".equals(work.kind) || "phrase-list".equals(work.kind);
    }

    public static String unitIdFor(Work work, String anchor) {
        if ("english".equals(work.subject) || isVocabularyWork(work)) {
            return work.subject + "/" + work.book + "/" + work.unit + "/" + anchor;
        }
        return work.id + "/" + anchor;
    }

    public static List<ResolvedUnit> listUnits(ContentPack pack) {
        List<ResolvedUnit> units = new ArrayList<ResolvedUnit>();
        for (Work work : pack.works) {
            if (isVocabularyWork(work)) {
                String kind = "word-list".equals(work.kind) ? "word" : "phrase";
                List<VocabEntry> entries = work.vocabulary == null ? new ArrayList<VocabEntry>() : work.vocabulary;
                for (VocabEntry entry : entries) {
                    units.add(new ResolvedUnit(
                        kind,
                        unitIdFor(work, entry.anchor),
                        entry.anchor,
                        work.id,
                        // 英语提示中文释义，回忆英文词条（与 core units.ts / Web 端一致）
                        entry.meaning,
                        entry.term,
                        vocabHint(entry),
                        null));
                }
                continue;
            }
            for (int i = 0; i < work.sentences.size(); i++) {
                Sentence sentence = work.sentences.get(i);
                String sentenceUnitId = unitIdFor(work, sentence.anchor);
                String hint = i > 0
                    ? work.sentences.get(i - 1).text
                    : work.title + " " + work.author;
                units.add(new ResolvedUnit(
                    "sentence",
                    sentenceUnitId,
                    sentence.anchor,
                    work.id,
                    sentence.text,
                    sentence.text,
                    hint,
                    null));
                if (sentence.annotations != null) {
                    for (Annotation annotation : sentence.annotations) {
                        units.add(new ResolvedUnit(
                            "annotation",
                            unitIdFor(work, annotation.anchor),
                            annotation.anchor,
                            work.id,
                            annotation.term,
                            annotation.text,
                            sentence.text,
                            sentenceUnitId));
                    }
                }
                if (sentence.translation != null) {
                    String anchor = sentence.anchor + ".t";
                    units.add(new ResolvedUnit(
                        "translation",
                        unitIdFor(work, anchor),
                        anchor,
                        work.id,
                        sentence.text,
                        sentence.translation,
                        sentence.text,
                        sentenceUnitId));
                }
            }
        }
        return units;
    }

    public static ResolvedUnit resolveUnit(ContentPack pack, String unitId) {
        if (unitId == null) {
            return null;
        }
        for (ResolvedUnit unit : listUnits(pack)) {
            if (unit.unitId.equals(unitId)) {
                return unit;
            }
        }
        return null;
    }

    private static String vocabHint(VocabEntry entry) {
        StringBuilder builder = new StringBuilder();
        if (entry.phonetic != null && !entry.phonetic.isEmpty()) {
            builder.append(entry.phonetic);
        }
        if (entry.pos != null && !entry.pos.isEmpty()) {
            if (builder.length() > 0) {
                builder.append(' ');
            }
            builder.append(entry.pos);
        }
        return builder.length() == 0 ? null : builder.toString();
    }

    public static String serialize(ContentPack pack) {
        Map<String, Object> root = new LinkedHashMap<String, Object>();
        root.put("schema", SCHEMA);
        root.put("id", pack.id);
        root.put("name", pack.name);
        root.put("version", pack.version);
        root.put("license", pack.license);

        Map<String, Object> booksOut = new LinkedHashMap<String, Object>();
        for (Map.Entry<String, Book> entry : pack.books.entrySet()) {
            Map<String, Object> bookOut = new LinkedHashMap<String, Object>();
            bookOut.put("subject", entry.getValue().subject);
            bookOut.put("name", entry.getValue().name);
            booksOut.put(entry.getKey(), bookOut);
        }
        root.put("books", booksOut);

        Map<String, Object> unitsOut = new LinkedHashMap<String, Object>();
        for (Map.Entry<String, UnitInfo> entry : pack.units.entrySet()) {
            Map<String, Object> unitOut = new LinkedHashMap<String, Object>();
            unitOut.put("name", entry.getValue().name);
            unitsOut.put(entry.getKey(), unitOut);
        }
        root.put("units", unitsOut);

        List<Object> migrationsOut = new ArrayList<Object>();
        for (Migration migration : pack.migrations) {
            Map<String, Object> migrationOut = new LinkedHashMap<String, Object>();
            migrationOut.put("from", migration.from);
            migrationOut.put("to", migration.to);
            migrationsOut.add(migrationOut);
        }
        root.put("migrations", migrationsOut);

        List<Object> worksOut = new ArrayList<Object>();
        for (Work work : pack.works) {
            Map<String, Object> workOut = new LinkedHashMap<String, Object>();
            workOut.put("id", work.slug);
            workOut.put("subject", work.subject);
            workOut.put("book", work.book);
            workOut.put("unit", work.unit);
            workOut.put("title", work.title);
            workOut.put("author", work.author);
            workOut.put("kind", work.kind);
            List<Object> sentencesOut = new ArrayList<Object>();
            for (Sentence sentence : work.sentences) {
                Map<String, Object> sentenceOut = new LinkedHashMap<String, Object>();
                sentenceOut.put("anchor", sentence.anchor);
                sentenceOut.put("text", sentence.text);
                if (sentence.annotations != null) {
                    List<Object> annotationsOut = new ArrayList<Object>();
                    for (Annotation annotation : sentence.annotations) {
                        Map<String, Object> annotationOut = new LinkedHashMap<String, Object>();
                        annotationOut.put("anchor", annotation.anchor);
                        annotationOut.put("term", annotation.term);
                        annotationOut.put("text", annotation.text);
                        annotationsOut.add(annotationOut);
                    }
                    sentenceOut.put("annotations", annotationsOut);
                }
                if (sentence.translation != null) {
                    sentenceOut.put("translation", sentence.translation);
                }
                if (sentence.prompt != null) {
                    sentenceOut.put("prompt", sentence.prompt);
                }
                sentencesOut.add(sentenceOut);
            }
            workOut.put("sentences", sentencesOut);
            if (work.vocabulary != null) {
                List<Object> vocabularyOut = new ArrayList<Object>();
                for (VocabEntry entry : work.vocabulary) {
                    Map<String, Object> entryOut = new LinkedHashMap<String, Object>();
                    entryOut.put("anchor", entry.anchor);
                    entryOut.put("term", entry.term);
                    entryOut.put("meaning", entry.meaning);
                    if (entry.phonetic != null) {
                        entryOut.put("phonetic", entry.phonetic);
                    }
                    if (entry.pos != null) {
                        entryOut.put("pos", entry.pos);
                    }
                    vocabularyOut.add(entryOut);
                }
                workOut.put("vocabulary", vocabularyOut);
            }
            worksOut.add(workOut);
        }
        root.put("works", worksOut);
        return Json.stringify(root);
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private static String requireString(Map<String, Object> source, String key, String where) {
        Object value = source.get(key);
        if (!(value instanceof String) || isBlank((String) value)) {
            throw new LegacyFormatException(where + " 缺少非空字符串字段 " + key);
        }
        return (String) value;
    }

    private static String optionalString(Map<String, Object> source, String key, String where) {
        if (!source.containsKey(key) || source.get(key) == null) {
            return null;
        }
        Object value = source.get(key);
        if (!(value instanceof String)) {
            throw new LegacyFormatException(where + " 的字段 " + key + " 必须是字符串");
        }
        String text = (String) value;
        return isBlank(text) ? null : text;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    private static List<Object> asList(Object value) {
        return (List<Object>) value;
    }
}
