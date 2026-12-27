package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 推进位置在旧手机上的落库格式与合并规则（纯 Java，可在 JVM 测试里直接验证）。
 *
 * 位置存在现有的 meta 键值表里，不改 schema、不升数据库版本：
 * 每篇作品一行，键为 {@code walk.position.<作品 id>}，值为
 * {@code {"unitId":"…","updatedAt":"…"}}。
 */
public final class WalkPositionStore {
    /** meta 表里推进位置键的前缀。 */
    public static final String META_KEY_PREFIX = "walk.position.";

    private WalkPositionStore() {}

    /** 作品 id 对应的 meta 键。 */
    public static String metaKey(String workId) {
        if (workId == null || workId.trim().isEmpty()) {
            throw new IllegalArgumentException("作品 id 不能为空");
        }
        return META_KEY_PREFIX + workId;
    }

    /** 该 meta 键是否存放推进位置。 */
    public static boolean isPositionKey(String key) {
        return key != null && key.startsWith(META_KEY_PREFIX);
    }

    /** 从 meta 键还原作品 id。 */
    public static String workIdOfKey(String key) {
        return key.substring(META_KEY_PREFIX.length());
    }

    /** 位置写成 meta 行的值。 */
    public static String encode(LearningStateFile.WalkPosition position) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        map.put("unitId", position.unitId);
        map.put("updatedAt", position.updatedAt);
        return Json.stringify(map);
    }

    /**
     * 读回 meta 行里的位置；值损坏时返回 null，调用方跳过这一行，
     * 不让一条坏数据挡住其余位置的导出。
     */
    public static LearningStateFile.WalkPosition decode(String workId, String value) {
        if (workId == null || workId.trim().isEmpty() || value == null) {
            return null;
        }
        Object parsed;
        try {
            parsed = Json.parse(value);
        } catch (Json.JsonException error) {
            return null;
        }
        if (!(parsed instanceof Map)) {
            return null;
        }
        Map<String, Object> map = LearningStateFile.asMap(parsed);
        Object unitId = map.get("unitId");
        Object updatedAt = map.get("updatedAt");
        if (!(unitId instanceof String) || ((String) unitId).trim().isEmpty()) {
            return null;
        }
        if (!(updatedAt instanceof String)) {
            return null;
        }
        String normalized;
        try {
            normalized = ISO8601.normalizeTimestamp((String) updatedAt, "walkPositions.updatedAt");
        } catch (RuntimeException error) {
            return null;
        }
        return new LearningStateFile.WalkPosition(workId, (String) unitId, normalized);
    }

    /**
     * 合并已存位置与导入位置：同一作品取 updatedAt 最新的一条，时间相同取导入方；
     * 不同作品各自保留一条；结果按作品 id 升序。不修改入参。
     */
    public static List<LearningStateFile.WalkPosition> merge(
            List<LearningStateFile.WalkPosition> stored,
            List<LearningStateFile.WalkPosition> incoming) {
        Map<String, LearningStateFile.WalkPosition> byWork =
                new LinkedHashMap<String, LearningStateFile.WalkPosition>();
        if (stored != null) {
            for (LearningStateFile.WalkPosition position : stored) {
                if (position != null && position.workId != null) {
                    byWork.put(position.workId, position);
                }
            }
        }
        if (incoming != null) {
            for (LearningStateFile.WalkPosition position : incoming) {
                if (position == null || position.workId == null) {
                    continue;
                }
                LearningStateFile.WalkPosition existing = byWork.get(position.workId);
                if (existing == null || isNotOlder(position, existing)) {
                    byWork.put(position.workId, position);
                }
            }
        }
        return sort(new ArrayList<LearningStateFile.WalkPosition>(byWork.values()));
    }

    /** 导入方不比已存位置旧时保留导入方（时间相同也算导入方更新）。 */
    private static boolean isNotOlder(
            LearningStateFile.WalkPosition candidate, LearningStateFile.WalkPosition existing) {
        long candidateTime = timeOf(candidate);
        long existingTime = timeOf(existing);
        return candidateTime >= existingTime;
    }

    private static long timeOf(LearningStateFile.WalkPosition position) {
        try {
            return ISO8601.parseTimestamp(position.updatedAt, "walkPositions.updatedAt");
        } catch (RuntimeException error) {
            return Long.MIN_VALUE;
        }
    }

    /** 按作品 id 升序排序，不修改入参。 */
    public static List<LearningStateFile.WalkPosition> sort(
            List<LearningStateFile.WalkPosition> positions) {
        List<LearningStateFile.WalkPosition> sorted =
                new ArrayList<LearningStateFile.WalkPosition>(positions);
        Collections.sort(sorted, new Comparator<LearningStateFile.WalkPosition>() {
            public int compare(LearningStateFile.WalkPosition left, LearningStateFile.WalkPosition right) {
                return left.workId.compareTo(right.workId);
            }
        });
        return sorted;
    }
}
