package com.studyapp.legacy.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 导出 round-trip、复习单元派生提示/答案、以及导出样例文件。 */
public final class ExportRoundTripTest {
    private ExportRoundTripTest() {}

    public static int run(String vectorsDir, final String outDir) throws Exception {
        int failures = 0;
        final Object root = Json.parse(TestSupport.readText(vectorsDir + "/content-pack.json"));
        final Map<String, Object> extended = TestSupport.findCase(root, "content-pack/valid/extended-chinese-english");
        final Map<String, Object> minimal = TestSupport.findCase(root, "content-pack/valid/legacy-minimal");

        failures += TestSupport.run("内容包导出 round-trip 同格式且可再解析", new TestSupport.Case() {
            public void run() throws Exception {
                for (Map<String, Object> vector : new Map[] { extended, minimal }) {
                    Map<String, Object> input = TestSupport.asMap(vector.get("input"));
                    ContentPack pack = ContentPack.parse(Json.stringify(input.get("pack")));
                    String exported = ContentPack.serialize(pack);
                    ContentPack again = ContentPack.parse(exported);
                    TestSupport.assertJsonEquals(
                        ConformancePackTest.project(pack),
                        ConformancePackTest.project(again),
                        "内容包 round-trip 前后结构一致");
                    TestSupport.assertEquals(exported, ContentPack.serialize(again), "导出文本稳定");
                }
            }
        });

        failures += TestSupport.run("复习单元派生提示与答案文本", new TestSupport.Case() {
            public void run() {
                Map<String, Object> input = TestSupport.asMap(extended.get("input"));
                ContentPack pack = ContentPack.parse(Json.stringify(input.get("pack")));
                java.util.List<ResolvedUnit> units = ContentPack.listUnits(pack);
                TestSupport.assertEquals(9, units.size(), "扩展包共 9 个单元");
                ResolvedUnit first = units.get(0);
                TestSupport.assertEquals("chinese/bx1/u1/shu-dao-nan/s1", first.unitId, "首单元 id");
                TestSupport.assertEquals("sentence", first.kind, "首单元类型");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", first.prompt, "句子提示");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", first.answer, "句子答案");
                TestSupport.assertEquals("蜀道难 李白", first.hint, "首句提示用标题加作者");
                ResolvedUnit second = units.get(4);
                TestSupport.assertEquals("s2", second.anchor, "第二句锚点");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", second.hint, "第二句提示用上一句原文");
                ResolvedUnit translation = units.get(3);
                TestSupport.assertEquals("translation", translation.kind, "翻译单元");
                TestSupport.assertEquals("s1.t", translation.anchor, "翻译锚点");
                TestSupport.assertEquals("啊呀呀，多么高峻！", translation.answer, "翻译答案");
                TestSupport.assertEquals("chinese/bx1/u1/shu-dao-nan/s1", translation.sentenceUnitId, "翻译所属句子");
                ResolvedUnit word = units.get(6);
                TestSupport.assertEquals("english/yybx1/u1/w001", word.unitId, "英语单词 id 无作品层");
                TestSupport.assertEquals("放弃；抛弃", word.prompt, "单词提示是中文释义");
                TestSupport.assertEquals("abandon", word.answer, "单词答案是英文词条");
                TestSupport.assertEquals("word", word.kind, "单词类型");
            }
        });

        failures += TestSupport.run("内容包保留 prompt 字段并拒绝保留后缀 .t 注释或空 prompt", new TestSupport.Case() {
            public void run() {
                String valid = "{" +
                    "\"schema\":\"study-app/pack@1\",\"id\":\"p\",\"name\":\"P\",\"version\":\"1\",\"license\":\"CC0-1.0\"," +
                    "\"books\":{\"bx1\":{\"subject\":\"chinese\",\"name\":\"书\"}}," +
                    "\"units\":{\"bx1/u1\":{\"name\":\"一\"}}," +
                    "\"works\":[{\"id\":\"w\",\"subject\":\"chinese\",\"book\":\"bx1\",\"unit\":\"u1\"," +
                    "\"title\":\"题\",\"author\":\"李白\",\"kind\":\"poem\"," +
                    "\"sentences\":[{\"anchor\":\"s1\",\"text\":\"床前明月光\",\"prompt\":\"月下思乡\"}]}]}";
                ContentPack pack = ContentPack.parse(valid);
                String exported = ContentPack.serialize(pack);
                TestSupport.assertTrue(exported.indexOf("\"prompt\"") >= 0, "导出保留 prompt 字段");
                ContentPack again = ContentPack.parse(exported);
                TestSupport.assertEquals("月下思乡", again.works.get(0).sentences.get(0).prompt, "重新解析保留 prompt");

                String conflict = valid.replace(
                    "\"prompt\":\"月下思乡\"",
                    "\"annotations\":[{\"anchor\":\"s1.t\",\"term\":\"月\",\"text\":\"月亮\"}]");
                final RuntimeException[] caught = new RuntimeException[1];
                try {
                    ContentPack.parse(conflict);
                } catch (RuntimeException error) {
                    caught[0] = error;
                }
                TestSupport.assertTrue(caught[0] != null, "注释锚点 s1.t 与翻译单元冲突被拒绝");
                TestSupport.assertTrue(caught[0].getMessage().indexOf("翻译单元") >= 0, "给出中文冲突原因");

                String blankPrompt = valid.replace("\"prompt\":\"月下思乡\"", "\"prompt\":\"  \"");
                final RuntimeException[] caught2 = new RuntimeException[1];
                try {
                    ContentPack.parse(blankPrompt);
                } catch (RuntimeException error) {
                    caught2[0] = error;
                }
                TestSupport.assertTrue(caught2[0] != null, "空 prompt 被拒绝");
            }
        });

        failures += TestSupport.run("学习状态导出 round-trip（复习记录、错字、设置）", new TestSupport.Case() {
            public void run() throws Exception {
                String stateText = "{" +
                    "\"schema\":\"study-app/learning-state@1\"," +
                    "\"exportedAt\":\"2026-12-21T08:00:00+08:00\"," +
                    "\"pack\":{\"id\":\"gaokao-2026\",\"version\":\"2026.1\"}," +
                    "\"reviews\":[" +
                    "{\"unitId\":\"chinese/bx1/u1/shu-dao-nan/s1\",\"reviewedAt\":\"2026-12-20T11:00:00+08:00\",\"rating\":\"remember\"}," +
                    "{\"unitId\":\"chinese/bx1/u1/shu-dao-nan/s1\",\"reviewedAt\":\"2026-12-20T11:05:00+08:00\",\"rating\":\"wrong\"}," +
                    "{\"unitId\":\"english/yybx1/u1/w001\",\"reviewedAt\":\"2026-12-20T11:10:00+08:00\",\"rating\":\"forgot\"}" +
                    "]," +
                    "\"characterErrors\":[{\"sentenceUnitId\":\"chinese/bx1/u1/shu-dao-nan/s1\",\"charIndex\":1,\"char\":\"吁\",\"markedAt\":\"2026-12-20T11:05:00+08:00\"}]," +
                    "\"walkPositions\":[{\"workId\":\"chinese/bx1/u1/shu-dao-nan\",\"unitId\":\"chinese/bx1/u1/shu-dao-nan/s1.a1\",\"updatedAt\":\"2026-12-20T11:05:00+08:00\"}]," +
                    "\"settings\":{\"examDate\":\"2026-06-07\",\"dailyCap\":50}" +
                    "}";
                LearningStateFile file = LearningStateFile.parse(stateText);
                LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                state.reviews = file.reviews;
                state.characterErrors = file.characterErrors;
                state.walkPositions = file.walkPositions;
                String exported = LearningStateFile.serialize(
                    state, "gaokao-2026", "2026.1", "2026-12-21T08:00:00+08:00", file.settings);
                LearningStateFile again = LearningStateFile.parse(exported);
                TestSupport.assertEquals("2026-12-21T00:00:00.000Z", again.exportedAt, "导出时间规范化为 UTC");
                TestSupport.assertEquals(3, again.reviews.size(), "复习记录保留");
                TestSupport.assertEquals("2026-12-20T03:05:00.000Z", again.reviews.get(1).reviewedAt, "复习时间规范化");
                TestSupport.assertEquals("wrong", again.reviews.get(1).rating, "评分保留");
                TestSupport.assertEquals(1, again.characterErrors.size(), "错字保留");
                TestSupport.assertEquals("吁", again.characterErrors.get(0).character, "错字字符保留");
                TestSupport.assertEquals(1L, Long.valueOf(again.characterErrors.get(0).charIndex), "错字下标保留");
                TestSupport.assertEquals("2026-06-07", again.settings.examDate, "考试日期保留");
                TestSupport.assertEquals(50, again.settings.dailyCap, "每日上限保留");
                TestSupport.assertTrue(again.settings.errorMarkingEnabled, "错字功能默认开启");
                TestSupport.assertTrue(again.walkPositions != null, "推进位置保留");
                TestSupport.assertEquals(1, again.walkPositions.size(), "推进位置数量");
                TestSupport.assertEquals("chinese/bx1/u1/shu-dao-nan", again.walkPositions.get(0).workId, "位置作品 id");
                TestSupport.assertEquals(
                    "chinese/bx1/u1/shu-dao-nan/s1.a1", again.walkPositions.get(0).unitId, "位置复习单元 id");
                TestSupport.assertEquals(
                    "2026-12-20T03:05:00.000Z", again.walkPositions.get(0).updatedAt, "位置时间规范化");
                TestSupport.assertJsonEquals(
                    ConformanceStateTest.project(again),
                    ConformanceStateTest.project(LearningStateFile.parse(LearningStateFile.serialize(
                        stateSnapshot(again), "gaokao-2026", "2026.1", again.exportedAt, again.settings))),
                    "导出文本再次 round-trip 一致");
                if (outDir != null && !outDir.isEmpty()) {
                    new File(outDir).mkdirs();
                    Map<String, Object> input = TestSupport.asMap(extended.get("input"));
                    ContentPack pack = ContentPack.parse(Json.stringify(input.get("pack")));
                    writeFile(new File(outDir, "pack-export.json"), ContentPack.serialize(pack));
                    writeFile(new File(outDir, "state-export.json"), exported);
                }
            }
        });

        failures += TestSupport.run("缺省 characterErrors 与 settings 导出时省略", new TestSupport.Case() {
            public void run() {
                LearningStateFile.StudyState empty = new LearningStateFile.StudyState();
                String exported = LearningStateFile.serialize(empty, "minimal", "1.0.0", "2026-12-21T00:00:00.000Z", null);
                Map<String, Object> parsed = TestSupport.asMap(Json.parse(exported));
                TestSupport.assertFalse(parsed.containsKey("characterErrors"), "无错字时省略字段");
                TestSupport.assertFalse(parsed.containsKey("walkPositions"), "无位置时省略字段");
                TestSupport.assertFalse(parsed.containsKey("settings"), "无设置时省略字段");
                TestSupport.assertJsonEquals(
                    TestSupport.map(
                        "schema", "study-app/learning-state@1",
                        "exportedAt", "2026-12-21T00:00:00.000Z",
                        "pack", TestSupport.map("id", "minimal", "version", "1.0.0"),
                        "reviews", TestSupport.list()),
                    parsed,
                    "最小导出文件形状");
            }
        });

        failures += TestSupport.run("非法内容包与学习状态导入被拒绝并给出中文提示", new TestSupport.Case() {
            public void run() {
                final RuntimeException[] caught = new RuntimeException[1];
                try {
                    ContentPack.parse("{\"schema\":\"study-app/pack@2\"}");
                } catch (RuntimeException error) {
                    caught[0] = error;
                }
                TestSupport.assertTrue(caught[0] != null, "错误 schema 拒绝");
                TestSupport.assertTrue(caught[0].getMessage().contains("schema"), "包含 schema 提示");
                final RuntimeException[] caught2 = new RuntimeException[1];
                try {
                    LearningStateFile.parse("{\"schema\":\"study-app/learning-state@1\",\"reviews\":[]}");
                } catch (RuntimeException error) {
                    caught2[0] = error;
                }
                TestSupport.assertTrue(caught2[0] != null, "缺 exportedAt 拒绝");
            }
        });
        return failures;
    }

    private static LearningStateFile.StudyState stateSnapshot(LearningStateFile file) {
        LearningStateFile.StudyState state = new LearningStateFile.StudyState();
        state.reviews = file.reviews;
        state.characterErrors = file.characterErrors;
        state.walkPositions = file.walkPositions;
        return state;
    }

    private static Map<String, Object> findCase(Object root, String id) {
        java.util.List<Object> cases = TestSupport.asList(TestSupport.asMap(root).get("cases"));
        for (Object raw : cases) {
            Map<String, Object> item = TestSupport.asMap(raw);
            if (id.equals(item.get("id"))) {
                return item;
            }
        }
        throw new AssertionError("找不到向量：" + id);
    }

    private static void writeFile(File file, String text) throws Exception {
        try (Writer writer = new OutputStreamWriter(new FileOutputStream(file), StandardCharsets.UTF_8)) {
            writer.write(text);
        }
    }
}
