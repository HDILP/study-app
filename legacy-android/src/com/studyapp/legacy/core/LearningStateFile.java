package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 学习状态导出文件（study-app/learning-state@1）的纯 Java 解析与序列化。 */
public final class LearningStateFile {
    public static final String SCHEMA = "study-app/learning-state@1";

    public String exportedAt;
    public String packId;
    public String packVersion;
    public List<Review> reviews = new ArrayList<Review>();
    public List<CharacterError> characterErrors;
    public List<WalkPosition> walkPositions;
    public Settings settings;

    public static final class Review {
        public String unitId;
        public String reviewedAt;
        public String rating;

        public Review() {}

        public Review(String unitId, String reviewedAt, String rating) {
            this.unitId = unitId;
            this.reviewedAt = reviewedAt;
            this.rating = rating;
        }
    }

    public static final class CharacterError {
        public String sentenceUnitId;
        public int charIndex;
        public String character;
        public String markedAt;

        public CharacterError() {}

        public CharacterError(String sentenceUnitId, int charIndex, String character, String markedAt) {
            this.sentenceUnitId = sentenceUnitId;
            this.charIndex = charIndex;
            this.character = character;
            this.markedAt = markedAt;
        }
    }

    /** 推进位置：某篇作品停在哪个复习单元；合并时同一作品取 updatedAt 最新的一条。 */
    public static final class WalkPosition {
        public String workId;
        public String unitId;
        public String updatedAt;

        public WalkPosition() {}

        public WalkPosition(String workId, String unitId, String updatedAt) {
            this.workId = workId;
            this.unitId = unitId;
            this.updatedAt = updatedAt;
        }
    }

    public static final class Settings {
        public String examDate;
        public int dailyCap = 100;
        public boolean errorMarkingEnabled = true;

        public Settings() {}

        public Settings(String examDate, int dailyCap, boolean errorMarkingEnabled) {
            this.examDate = examDate;
            this.dailyCap = dailyCap;
            this.errorMarkingEnabled = errorMarkingEnabled;
        }
    }

    /** 应用内部学习状态：characterErrors / walkPositions 为 null 表示文件中没有该字段。 */
    public static final class StudyState {
        public List<Review> reviews = new ArrayList<Review>();
        public List<CharacterError> characterErrors;
        public List<WalkPosition> walkPositions;
    }

    private LearningStateFile() {}

    public static LearningStateFile parse(String jsonText) {
        Object parsed;
        try {
            parsed = Json.parse(jsonText);
        } catch (Json.JsonException error) {
            throw new LegacyFormatException("学习状态文件不是有效的 JSON");
        }
        if (!(parsed instanceof Map)) {
            throw new LegacyFormatException("学习状态文件必须是 JSON 对象");
        }
        Map<String, Object> root = asMap(parsed);
        Object schema = root.get("schema");
        if (!(schema instanceof String) || !SCHEMA.equals(schema)) {
            throw new LegacyFormatException("不支持的学习状态文件 schema：" + (schema == null ? "undefined" : String.valueOf(schema)));
        }
        LearningStateFile file = new LearningStateFile();
        file.exportedAt = requireTimestamp(root, "exportedAt", "exportedAt");
        Object packRaw = root.get("pack");
        if (!(packRaw instanceof Map)) {
            throw new LegacyFormatException("学习状态文件缺少 pack 信息");
        }
        Map<String, Object> packMap = asMap(packRaw);
        file.packId = requireNonEmptyString(packMap, "id", "pack");
        file.packVersion = requireNonEmptyString(packMap, "version", "pack");
        Object reviewsRaw = root.get("reviews");
        if (!(reviewsRaw instanceof List)) {
            throw new LegacyFormatException("学习状态文件缺少 reviews 数组");
        }
        List<Object> reviewItems = asList(reviewsRaw);
        for (int i = 0; i < reviewItems.size(); i++) {
            file.reviews.add(parseReviewRecord(reviewItems.get(i), "reviews[" + i + "]"));
        }
        if (root.containsKey("characterErrors")) {
            Object errorsRaw = root.get("characterErrors");
            if (!(errorsRaw instanceof List)) {
                throw new LegacyFormatException("characterErrors 必须是数组");
            }
            file.characterErrors = new ArrayList<CharacterError>();
            List<Object> errorItems = asList(errorsRaw);
            for (int i = 0; i < errorItems.size(); i++) {
                file.characterErrors.add(parseCharacterError(errorItems.get(i), "characterErrors[" + i + "]"));
            }
        }
        if (root.containsKey("walkPositions")) {
            Object positionsRaw = root.get("walkPositions");
            if (!(positionsRaw instanceof List)) {
                throw new LegacyFormatException("walkPositions 必须是数组");
            }
            file.walkPositions = new ArrayList<WalkPosition>();
            List<Object> positionItems = asList(positionsRaw);
            for (int i = 0; i < positionItems.size(); i++) {
                file.walkPositions.add(parseWalkPosition(positionItems.get(i), "walkPositions[" + i + "]"));
            }
        }
        if (root.containsKey("settings")) {
            file.settings = normalizeSettings(root.get("settings"), "settings");
        }
        return file;
    }

    public static String serialize(StudyState state, String packId, String packVersion,
                                   String exportedAt, Settings settings) {
        if (state == null || state.reviews == null) {
            throw new LegacyFormatException("学习状态缺少 reviews 数组");
        }
        Map<String, Object> stateMap = new LinkedHashMap<String, Object>();
        List<Object> reviews = new ArrayList<Object>();
        for (Review review : state.reviews) {
            reviews.add(reviewToMap(review));
        }
        stateMap.put("reviews", reviews);
        if (state.characterErrors != null) {
            List<Object> errors = new ArrayList<Object>();
            for (CharacterError error : state.characterErrors) {
                errors.add(characterErrorToMap(error));
            }
            stateMap.put("characterErrors", errors);
        }
        if (state.walkPositions != null) {
            List<Object> positions = new ArrayList<Object>();
            for (WalkPosition position : state.walkPositions) {
                positions.add(walkPositionToMap(position));
            }
            stateMap.put("walkPositions", positions);
        }
        Map<String, Object> packMap = new LinkedHashMap<String, Object>();
        packMap.put("id", packId);
        packMap.put("version", packVersion);
        Map<String, Object> options = new LinkedHashMap<String, Object>();
        options.put("exportedAt", exportedAt);
        if (settings != null) {
            options.put("settings", settingsToMap(settings));
        }
        return serializeFromValues(stateMap, packMap, options);
    }

    public static String serializeFromValues(Object stateValue, Object packValue, Object optionsValue) {
        if (!(stateValue instanceof Map)) {
            throw new LegacyFormatException("学习状态缺少 reviews 数组");
        }
        Map<String, Object> stateMap = asMap(stateValue);
        Object reviewsRaw = stateMap.get("reviews");
        if (!(reviewsRaw instanceof List)) {
            throw new LegacyFormatException("学习状态缺少 reviews 数组");
        }
        List<Object> reviewItems = asList(reviewsRaw);
        List<Review> normalizedReviews = new ArrayList<Review>();
        for (int i = 0; i < reviewItems.size(); i++) {
            normalizedReviews.add(parseReviewRecord(reviewItems.get(i), "reviews[" + i + "]"));
        }
        List<CharacterError> normalizedErrors = null;
        if (stateMap.containsKey("characterErrors")) {
            Object errorsRaw = stateMap.get("characterErrors");
            if (!(errorsRaw instanceof List)) {
                throw new LegacyFormatException("characterErrors 必须是数组");
            }
            normalizedErrors = new ArrayList<CharacterError>();
            List<Object> errorItems = asList(errorsRaw);
            for (int i = 0; i < errorItems.size(); i++) {
                normalizedErrors.add(parseCharacterError(errorItems.get(i), "characterErrors[" + i + "]"));
            }
        }
        List<WalkPosition> normalizedPositions = null;
        if (stateMap.containsKey("walkPositions")) {
            Object positionsRaw = stateMap.get("walkPositions");
            if (!(positionsRaw instanceof List)) {
                throw new LegacyFormatException("walkPositions 必须是数组");
            }
            normalizedPositions = new ArrayList<WalkPosition>();
            List<Object> positionItems = asList(positionsRaw);
            for (int i = 0; i < positionItems.size(); i++) {
                normalizedPositions.add(parseWalkPosition(positionItems.get(i), "walkPositions[" + i + "]"));
            }
        }

        if (!(packValue instanceof Map)) {
            throw new LegacyFormatException("学习状态文件缺少 pack 信息");
        }
        Map<String, Object> packMap = asMap(packValue);
        String packId = requireNonEmptyString(packMap, "id", "pack");
        String packVersion = requireNonEmptyString(packMap, "version", "pack");

        Map<String, Object> options = new LinkedHashMap<String, Object>();
        if (optionsValue != null) {
            if (!(optionsValue instanceof Map)) {
                throw new LegacyFormatException("序列化选项必须是对象");
            }
            options = asMap(optionsValue);
        }
        String exportedAt;
        if (options.containsKey("exportedAt")) {
            Object exportedRaw = options.get("exportedAt");
            if (!(exportedRaw instanceof String)) {
                throw new LegacyFormatException("exportedAt 必须是 ISO 8601 时间字符串");
            }
            exportedAt = ISO8601.normalizeTimestamp((String) exportedRaw, "exportedAt");
        } else {
            exportedAt = ISO8601.formatNow();
        }
        Settings settings = null;
        if (options.containsKey("settings")) {
            settings = normalizeSettings(options.get("settings"), "settings");
        }

        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("schema", SCHEMA);
        out.put("exportedAt", exportedAt);
        out.put("pack", mapOf("id", packId, "version", packVersion));
        List<Object> reviewsOut = new ArrayList<Object>();
        for (Review review : normalizedReviews) {
            reviewsOut.add(reviewToMap(review));
        }
        out.put("reviews", reviewsOut);
        if (normalizedErrors != null) {
            List<Object> errorsOut = new ArrayList<Object>();
            for (CharacterError error : normalizedErrors) {
                errorsOut.add(characterErrorToMap(error));
            }
            out.put("characterErrors", errorsOut);
        }
        if (normalizedPositions != null) {
            List<Object> positionsOut = new ArrayList<Object>();
            for (WalkPosition position : normalizedPositions) {
                positionsOut.add(walkPositionToMap(position));
            }
            out.put("walkPositions", positionsOut);
        }
        if (settings != null) {
            out.put("settings", settingsToMap(settings));
        }
        return Json.stringify(out);
    }

    private static Map<String, Object> reviewToMap(Review review) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        map.put("unitId", review.unitId);
        map.put("reviewedAt", review.reviewedAt);
        map.put("rating", review.rating);
        return map;
    }

    private static Map<String, Object> characterErrorToMap(CharacterError error) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        map.put("sentenceUnitId", error.sentenceUnitId);
        map.put("charIndex", Long.valueOf(error.charIndex));
        map.put("char", error.character);
        map.put("markedAt", error.markedAt);
        return map;
    }

    private static Map<String, Object> settingsToMap(Settings settings) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        map.put("examDate", settings.examDate);
        map.put("dailyCap", Long.valueOf(settings.dailyCap));
        map.put("errorMarkingEnabled", Boolean.valueOf(settings.errorMarkingEnabled));
        return map;
    }

    private static Review parseReviewRecord(Object raw, String where) {
        if (!(raw instanceof Map)) {
            throw new LegacyFormatException(where + " 必须是对象");
        }
        Map<String, Object> map = asMap(raw);
        Review review = new Review();
        review.unitId = requireNonEmptyString(map, "unitId", where);
        review.reviewedAt = requireTimestamp(map, "reviewedAt", where + ".reviewedAt");
        Object rating = map.get("rating");
        if ("remember".equals(rating) || "forgot".equals(rating) || "wrong".equals(rating)) {
            review.rating = (String) rating;
        } else {
            throw new LegacyFormatException(where + " 的评分必须是 remember、forgot 或 wrong");
        }
        return review;
    }

    private static CharacterError parseCharacterError(Object raw, String where) {
        if (!(raw instanceof Map)) {
            throw new LegacyFormatException(where + " 必须是对象");
        }
        Map<String, Object> map = asMap(raw);
        CharacterError error = new CharacterError();
        error.sentenceUnitId = requireNonEmptyString(map, "sentenceUnitId", where);
        error.charIndex = parseCharIndex(map.get("charIndex"), where + ".charIndex");
        Object charValue = map.get("char");
        if (!(charValue instanceof String) || !isSingleCodePoint((String) charValue)) {
            throw new LegacyFormatException(where + ".char 必须是单个字符");
        }
        error.character = (String) charValue;
        error.markedAt = requireTimestamp(map, "markedAt", where + ".markedAt");
        return error;
    }

    private static int parseCharIndex(Object value, String where) {
        if (value instanceof Long || value instanceof Integer) {
            long number = ((Number) value).longValue();
            if (number >= 0 && number <= Integer.MAX_VALUE) {
                return (int) number;
            }
        } else if (value instanceof Double || value instanceof Float) {
            double number = ((Number) value).doubleValue();
            if (!Double.isNaN(number) && !Double.isInfinite(number)
                && number == Math.rint(number) && number >= 0 && number <= Integer.MAX_VALUE) {
                return (int) number;
            }
        }
        throw new LegacyFormatException(where + " 必须是非负整数");
    }

    private static boolean isSingleCodePoint(String value) {
        return value != null && !value.isEmpty() && value.codePointCount(0, value.length()) == 1;
    }

    private static WalkPosition parseWalkPosition(Object raw, String where) {
        if (!(raw instanceof Map)) {
            throw new LegacyFormatException(where + " 必须是对象");
        }
        Map<String, Object> map = asMap(raw);
        WalkPosition position = new WalkPosition();
        position.workId = requireNonEmptyString(map, "workId", where);
        position.unitId = requireNonEmptyString(map, "unitId", where);
        position.updatedAt = requireTimestamp(map, "updatedAt", where + ".updatedAt");
        return position;
    }

    private static Map<String, Object> walkPositionToMap(WalkPosition position) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        map.put("workId", position.workId);
        map.put("unitId", position.unitId);
        map.put("updatedAt", position.updatedAt);
        return map;
    }

    private static Settings normalizeSettings(Object raw, String where) {
        if (!(raw instanceof Map)) {
            throw new LegacyFormatException(where + " 必须是对象");
        }
        Map<String, Object> map = asMap(raw);
        Settings settings = new Settings();
        if (map.containsKey("examDate")) {
            settings.examDate = parseExamDate(map.get("examDate"), where + ".examDate");
        } else {
            settings.examDate = null;
        }
        if (map.containsKey("dailyCap")) {
            settings.dailyCap = parseDailyCap(map.get("dailyCap"), where + ".dailyCap");
        } else {
            settings.dailyCap = 100;
        }
        if (map.containsKey("errorMarkingEnabled")) {
            settings.errorMarkingEnabled = parseBoolean(map.get("errorMarkingEnabled"), where + ".errorMarkingEnabled");
        } else {
            settings.errorMarkingEnabled = true;
        }
        return settings;
    }

    private static String parseExamDate(Object value, String where) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof String)) {
            throw new LegacyFormatException(where + " 必须是 YYYY-MM-DD 字符串或 null");
        }
        String text = (String) value;
        if (!ISO8601.isValidExamDate(text)) {
            throw new LegacyFormatException(where + " 不是有效的日期：" + text);
        }
        return text;
    }

    private static int parseDailyCap(Object value, String where) {
        if (value instanceof Long || value instanceof Integer) {
            long number = ((Number) value).longValue();
            if (number >= 1 && number <= Integer.MAX_VALUE) {
                return (int) number;
            }
        } else if (value instanceof Double || value instanceof Float) {
            double number = ((Number) value).doubleValue();
            if (!Double.isNaN(number) && !Double.isInfinite(number) && number == Math.rint(number)
                && number >= 1 && number <= Integer.MAX_VALUE) {
                return (int) number;
            }
        }
        throw new LegacyFormatException(where + " 必须是正整数");
    }

    private static boolean parseBoolean(Object value, String where) {
        if (!(value instanceof Boolean)) {
            throw new LegacyFormatException(where + " 必须是布尔值");
        }
        return ((Boolean) value).booleanValue();
    }

    private static String requireTimestamp(Map<String, Object> source, String key, String where) {
        Object value = source.get(key);
        if (!(value instanceof String)) {
            throw new LegacyFormatException(where + " 必须是 ISO 8601 时间字符串");
        }
        return ISO8601.normalizeTimestamp((String) value, where);
    }

    private static String requireNonEmptyString(Map<String, Object> source, String key, String where) {
        Object value = source.get(key);
        if (!(value instanceof String) || ((String) value).trim().isEmpty()) {
            throw new LegacyFormatException(where + " 缺少非空字符串字段 " + key);
        }
        return (String) value;
    }

    private static Map<String, Object> mapOf(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < pairs.length; i += 2) {
            map.put((String) pairs[i], pairs[i + 1]);
        }
        return map;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    private static List<Object> asList(Object value) {
        return (List<Object>) value;
    }
}
