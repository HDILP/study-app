package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 推进位置在旧手机上的导入导出保真：读下、合并、落 meta 键值表、原样带回。
 */
public final class WalkPositionRoundTripTest {
    private static final String WORK = "chinese/bx1/u1/shu-dao-nan";
    private static final String S1 = "chinese/bx1/u1/shu-dao-nan/s1";
    private static final String S1A1 = "chinese/bx1/u1/shu-dao-nan/s1.a1";

    private WalkPositionRoundTripTest() {}

    public static int run() throws Exception {
        int failures = 0;

        failures += TestSupport.run("旧手机导入带位置的学习状态后，导出时位置原样带回", new TestSupport.Case() {
            public void run() {
                String stateText = "{"
                    + "\"schema\":\"study-app/learning-state@1\","
                    + "\"exportedAt\":\"2026-12-21T08:00:00+08:00\","
                    + "\"pack\":{\"id\":\"gaokao-2026\",\"version\":\"2026.1\"},"
                    + "\"reviews\":[],"
                    + "\"walkPositions\":["
                    + "{\"workId\":\"" + WORK + "\",\"unitId\":\"" + S1A1 + "\",\"updatedAt\":\"2026-12-20T11:00:00+08:00\"}"
                    + "]"
                    + "}";
                LearningStateFile file = LearningStateFile.parse(stateText);
                TestSupport.assertTrue(file.walkPositions != null, "读出推进位置字段");
                TestSupport.assertEquals(1, file.walkPositions.size(), "推进位置数量");
                LearningStateFile.WalkPosition position = file.walkPositions.get(0);
                TestSupport.assertEquals(WORK, position.workId, "位置作品 id");
                TestSupport.assertEquals(S1A1, position.unitId, "位置复习单元 id");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", position.updatedAt, "位置时间规范化为 UTC");

                // 落进现有 meta 键值表：每篇作品一行。
                Map<String, String> meta = new LinkedHashMap<String, String>();
                storePosition(meta, position);
                String key = WalkPositionStore.metaKey(WORK);
                TestSupport.assertEquals("walk.position." + WORK, key, "位置落在 meta 表的键前缀下");
                List<LearningStateFile.WalkPosition> stored = readPositions(meta);
                TestSupport.assertEquals(1, stored.size(), "从 meta 表读回位置");
                TestSupport.assertEquals(S1A1, stored.get(0).unitId, "meta 表读回的单元 id");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", stored.get(0).updatedAt, "meta 表读回的时间");

                // 导出：位置原样带回。
                LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                state.reviews = file.reviews;
                state.walkPositions = stored;
                String exported = LearningStateFile.serialize(
                    state, "gaokao-2026", "2026.1", "2026-12-21T00:00:00.000Z", null);
                Map<String, Object> exportedMap = TestSupport.asMap(Json.parse(exported));
                TestSupport.assertTrue(exportedMap.containsKey("walkPositions"), "导出文件带位置字段");
                LearningStateFile again = LearningStateFile.parse(exported);
                TestSupport.assertEquals(1, again.walkPositions.size(), "导出再解析位置数量");
                TestSupport.assertEquals(WORK, again.walkPositions.get(0).workId, "导出再解析作品 id");
                TestSupport.assertEquals(S1A1, again.walkPositions.get(0).unitId, "导出再解析单元 id");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", again.walkPositions.get(0).updatedAt, "导出再解析时间");
            }
        });

        failures += TestSupport.run("导入不带位置的旧文件照常工作", new TestSupport.Case() {
            public void run() {
                String stateText = "{"
                    + "\"schema\":\"study-app/learning-state@1\","
                    + "\"exportedAt\":\"2026-12-21T00:00:00.000Z\","
                    + "\"pack\":{\"id\":\"gaokao-2026\",\"version\":\"2026.1\"},"
                    + "\"reviews\":[{\"unitId\":\"" + S1 + "\",\"reviewedAt\":\"2026-12-20T03:00:00.000Z\",\"rating\":\"remember\"}]"
                    + "}";
                LearningStateFile file = LearningStateFile.parse(stateText);
                TestSupport.assertTrue(file.walkPositions == null, "旧文件没有位置字段");
                TestSupport.assertEquals(1, file.reviews.size(), "旧文件的复习记录照常读出");

                LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                state.reviews = file.reviews;
                String exported = LearningStateFile.serialize(
                    state, "gaokao-2026", "2026.1", "2026-12-21T00:00:00.000Z", null);
                Map<String, Object> exportedMap = TestSupport.asMap(Json.parse(exported));
                TestSupport.assertFalse(exportedMap.containsKey("walkPositions"), "没有位置时导出省略该字段");
                LearningStateFile again = LearningStateFile.parse(exported);
                TestSupport.assertTrue(again.walkPositions == null, "导出再解析仍无位置字段");
            }
        });

        failures += TestSupport.run("导入时同一作品的位置取时间戳最新的一条", new TestSupport.Case() {
            public void run() {
                LearningStateFile.WalkPosition stored =
                    new LearningStateFile.WalkPosition(WORK, S1, "2026-12-20T03:00:00.000Z");
                LearningStateFile.WalkPosition newer =
                    new LearningStateFile.WalkPosition(WORK, S1A1, "2026-12-21T03:00:00.000Z");
                LearningStateFile.WalkPosition older =
                    new LearningStateFile.WalkPosition(WORK, S1, "2026-12-19T03:00:00.000Z");
                LearningStateFile.WalkPosition sameTime =
                    new LearningStateFile.WalkPosition(WORK, S1A1, "2026-12-20T03:00:00.000Z");

                List<LearningStateFile.WalkPosition> mergedNewer = WalkPositionStore.merge(
                    list(stored), list(newer));
                TestSupport.assertEquals(1, mergedNewer.size(), "同一作品合并后只剩一条");
                TestSupport.assertEquals(S1A1, mergedNewer.get(0).unitId, "更新的一条胜出");

                List<LearningStateFile.WalkPosition> mergedOlder = WalkPositionStore.merge(
                    list(stored), list(older));
                TestSupport.assertEquals(S1, mergedOlder.get(0).unitId, "更旧的一条不覆盖已存位置");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", mergedOlder.get(0).updatedAt, "保留已存时间");

                List<LearningStateFile.WalkPosition> mergedTie = WalkPositionStore.merge(
                    list(stored), list(sameTime));
                TestSupport.assertEquals(S1A1, mergedTie.get(0).unitId, "时间相同取导入方");

                LearningStateFile.WalkPosition otherWork =
                    new LearningStateFile.WalkPosition("chinese/bx1/u1/other", S1, "2026-12-21T03:00:00.000Z");
                List<LearningStateFile.WalkPosition> mergedWorks = WalkPositionStore.merge(
                    list(stored), list(otherWork));
                TestSupport.assertEquals(2, mergedWorks.size(), "不同作品各保留一条");
                TestSupport.assertEquals("chinese/bx1/u1/other", mergedWorks.get(0).workId, "结果按作品 id 升序");
                TestSupport.assertEquals(WORK, mergedWorks.get(1).workId, "结果按作品 id 升序（后一条）");

                // 合并不修改入参。
                List<LearningStateFile.WalkPosition> original = list(stored);
                WalkPositionStore.merge(original, list(newer));
                TestSupport.assertEquals(1, original.size(), "合并不修改已存位置列表");
                TestSupport.assertEquals(S1, original.get(0).unitId, "合并不修改已存位置内容");
            }
        });

        failures += TestSupport.run("位置用现有 meta 键值表落库，不改 schema", new TestSupport.Case() {
            public void run() {
                LearningStateFile.WalkPosition position =
                    new LearningStateFile.WalkPosition(WORK, S1A1, "2026-12-20T03:00:00.000Z");
                String encoded = WalkPositionStore.encode(position);
                TestSupport.assertTrue(encoded.indexOf("\"unitId\"") >= 0, "meta 值含单元 id");
                TestSupport.assertTrue(encoded.indexOf("\"updatedAt\"") >= 0, "meta 值含时间");
                LearningStateFile.WalkPosition decoded = WalkPositionStore.decode(WORK, encoded);
                TestSupport.assertTrue(decoded != null, "meta 值可解码");
                TestSupport.assertEquals(WORK, decoded.workId, "解码后作品 id");
                TestSupport.assertEquals(S1A1, decoded.unitId, "解码后单元 id");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", decoded.updatedAt, "解码后时间");
                TestSupport.assertTrue(WalkPositionStore.decode(WORK, "not json") == null, "损坏的 meta 值被跳过");
                TestSupport.assertTrue(WalkPositionStore.decode(WORK, "{}") == null, "缺字段的 meta 值被跳过");
                TestSupport.assertFalse(WalkPositionStore.isPositionKey("pack.id"), "非位置键不误判");
                TestSupport.assertTrue(WalkPositionStore.isPositionKey(WalkPositionStore.metaKey(WORK)), "位置键可识别");

                for (String statement : Schema.statements()) {
                    TestSupport.assertFalse(
                        statement.toLowerCase().contains("walk"),
                        "schema 里没有为位置新增的表或列：" + statement);
                }
            }
        });

        return failures;
    }

    /** 模拟 legacy 端 meta 键值表里写入一条位置。 */
    private static void storePosition(Map<String, String> meta, LearningStateFile.WalkPosition position) {
        meta.put(WalkPositionStore.metaKey(position.workId), WalkPositionStore.encode(position));
    }

    /** 模拟 legacy 端从 meta 键值表读出全部位置。 */
    private static List<LearningStateFile.WalkPosition> readPositions(Map<String, String> meta) {
        List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
        for (Map.Entry<String, String> entry : meta.entrySet()) {
            if (!WalkPositionStore.isPositionKey(entry.getKey())) {
                continue;
            }
            LearningStateFile.WalkPosition position = WalkPositionStore.decode(
                WalkPositionStore.workIdOfKey(entry.getKey()), entry.getValue());
            if (position != null) {
                positions.add(position);
            }
        }
        return WalkPositionStore.sort(positions);
    }

    private static List<LearningStateFile.WalkPosition> list(LearningStateFile.WalkPosition... positions) {
        List<LearningStateFile.WalkPosition> result = new ArrayList<LearningStateFile.WalkPosition>();
        for (LearningStateFile.WalkPosition position : positions) {
            result.add(position);
        }
        return result;
    }
}
