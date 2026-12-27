package com.studyapp.legacy.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** legacy 复习闭环：固定规则驱动队列、真实时间戳写入、导出学习状态 round-trip 与交接样例。 */
public final class LegacyReviewExportTest {
    private LegacyReviewExportTest() {}

    public static int run(String vectorsDir, final String outDir) throws Exception {
        int failures = 0;
        final Object root = Json.parse(TestSupport.readText(vectorsDir + "/content-pack.json"));
        final Map<String, Object> extended = findCase(root, "content-pack/valid/extended-chinese-english");

        failures += TestSupport.run("legacy 复习闭环：固定规则流动、真实时间戳与导出 round-trip", new TestSupport.Case() {
            public void run() throws Exception {
                Map<String, Object> input = TestSupport.asMap(extended.get("input"));
                ContentPack pack = ContentPack.parse(Json.stringify(input.get("pack")));
                List<ResolvedUnit> resolved = ContentPack.listUnits(pack);
                List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
                for (int i = 0; i < resolved.size(); i++) {
                    ResolvedUnit unit = resolved.get(i);
                    units.add(new LegacySchedule.Unit(
                        unit.unitId, unit.workId, unit.kind, unit.anchor, i,
                        unit.prompt, unit.answer, unit.hint, unit.sentenceUnitId));
                }
                TestSupport.assertEquals(9, units.size(), "扩展包 9 个复习单元");

                String s1 = "chinese/bx1/u1/shu-dao-nan/s1";
                String s1a1 = "chinese/bx1/u1/shu-dao-nan/s1.a1";

                // 从主设备导入的学习状态（旧手机保留导入的复习记录、错字与设置）
                List<LearningStateFile.Review> stored = new ArrayList<LearningStateFile.Review>();
                stored.add(new LearningStateFile.Review(s1, "2026-12-16T03:00:00.000Z", "remember"));
                LearningStateFile.CharacterError characterError =
                    new LearningStateFile.CharacterError(s1, 1, "吁", "2026-12-16T03:05:00.000Z");
                LearningStateFile.Settings settings =
                    new LearningStateFile.Settings("2026-06-07", 50, false);

                long now1 = ISO8601.parseTimestamp("2026-12-20T04:00:00.000Z", "now");
                List<LegacySchedule.DueUnit> queue1 = LegacySchedule.selectDue(units, stored, now1);
                TestSupport.assertEquals(9, queue1.size(), "s1 到期 + 其余 8 个新单元");
                TestSupport.assertEquals(s1, queue1.get(0).unit.unitId, "已到期单元排在新单元前");
                TestSupport.assertFalse(queue1.get(0).isNew, "s1 已复习");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", queue1.get(0).dueAt, "记得 +4 天到期");
                TestSupport.assertTrue(queue1.get(1).isNew, "其后为新单元");
                TestSupport.assertEquals(s1a1, queue1.get(1).unit.unitId, "新单元按 sort_order 排序");

                ReviewCard card = ReviewCard.forUnit(queue1.get(0).unit);
                TestSupport.assertEquals("sentence", card.unit.kind, "s1 为句子单元");
                TestSupport.assertEquals("蜀道难 李白", card.cueText, "句子提示用标题作者");
                TestSupport.assertFalse(card.cueText.contains(card.answer), "提示不泄露答案");
                TestSupport.assertEquals("＿＿＿，＿＿＿＿！", card.maskedAnswer, "整句挖空保留标点");

                // 点「不记得」：以真实毫秒时间戳转 UTC ISO 8601 写入复习记录
                long click1 = ISO8601.parseTimestamp("2026-12-20T04:00:05.000Z", "click");
                String reviewedAt1 = ISO8601.toIso(click1);
                stored.add(new LearningStateFile.Review(s1, reviewedAt1, "forgot"));

                // 1 分钟后重新进入复习：s1 按不记得 +1 天，今天不再出现
                long now2 = click1 + 60000L;
                List<LegacySchedule.DueUnit> queue2 = LegacySchedule.selectDue(units, stored, now2);
                TestSupport.assertFalse(containsUnit(queue2, s1), "不记得后 s1 今天不再出现");
                TestSupport.assertEquals(s1a1, queue2.get(0).unit.unitId, "下一题是排在最前的新单元 s1.a1");

                // 点「记得」：写第二条复习记录
                long click2 = ISO8601.parseTimestamp("2026-12-20T04:01:00.000Z", "click");
                stored.add(new LearningStateFile.Review(s1a1, ISO8601.toIso(click2), "remember"));

                // 次日固定到期时刻：s1 再次到期；s1.a1 4 天后才到期
                long dueAgain = click1 + LegacySchedule.FORGOT_INTERVAL_MS;
                List<LegacySchedule.DueUnit> queue3 = LegacySchedule.selectDue(units, stored, dueAgain);
                TestSupport.assertEquals(s1, queue3.get(0).unit.unitId, "不记得 +1 天后 s1 重新到期");
                TestSupport.assertEquals(dueAgain, queue3.get(0).dueAtMillis, "到期时间精确到毫秒");
                TestSupport.assertFalse(containsUnit(queue3, s1a1), "记得 +4 天后 s1.a1 尚未到期");
                TestSupport.assertFalse(
                    containsUnit(LegacySchedule.selectDue(units, stored, click2 + LegacySchedule.REMEMBER_INTERVAL_MS - 1L), s1a1),
                    "到期前 1 毫秒 s1.a1 未到期");
                TestSupport.assertTrue(
                    containsUnit(LegacySchedule.selectDue(units, stored, click2 + LegacySchedule.REMEMBER_INTERVAL_MS), s1a1),
                    "到期时刻 s1.a1 到期");

                // 导出学习状态
                LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                state.reviews = stored;
                state.characterErrors = new ArrayList<LearningStateFile.CharacterError>();
                state.characterErrors.add(characterError);
                state.walkPositions = new ArrayList<LearningStateFile.WalkPosition>();
                state.walkPositions.add(new LearningStateFile.WalkPosition(
                    "chinese/bx1/u1/shu-dao-nan", s1a1, ISO8601.toIso(click2)));
                String exportedAt = ISO8601.toIso(click2 + 60000L);
                String exported = LearningStateFile.serialize(state, pack.id, pack.version, exportedAt, settings);
                Map<String, Object> exportedMap = TestSupport.asMap(Json.parse(exported));
                TestSupport.assertEquals("study-app/learning-state@1", exportedMap.get("schema"), "导出 schema");
                TestSupport.assertTrue(exported.indexOf(reviewedAt1) >= 0, "导出包含真实复习时间");
                TestSupport.assertTrue(exported.indexOf("\"forgot\"") >= 0, "导出 forgot 评分");
                TestSupport.assertTrue(exported.indexOf("\"remember\"") >= 0, "导出 remember 评分");

                LearningStateFile again = LearningStateFile.parse(exported);
                TestSupport.assertEquals(pack.id, again.packId, "导出 pack id");
                TestSupport.assertEquals(pack.version, again.packVersion, "导出 pack version");
                TestSupport.assertEquals(exportedAt, again.exportedAt, "导出 exportedAt");
                TestSupport.assertEquals(3, again.reviews.size(), "导出包含全部真实复习记录");
                TestSupport.assertEquals("2026-12-16T03:00:00.000Z", again.reviews.get(0).reviewedAt, "导入记录保留");
                TestSupport.assertEquals(reviewedAt1, again.reviews.get(1).reviewedAt, "不记得记录时间戳");
                TestSupport.assertEquals("forgot", again.reviews.get(1).rating, "不记得评分");
                TestSupport.assertEquals(ISO8601.toIso(click2), again.reviews.get(2).reviewedAt, "记得记录时间戳");
                TestSupport.assertEquals("remember", again.reviews.get(2).rating, "记得评分");
                TestSupport.assertEquals(1, again.characterErrors.size(), "错字记录保留");
                TestSupport.assertEquals(s1, again.characterErrors.get(0).sentenceUnitId, "错字所属句子");
                TestSupport.assertEquals("吁", again.characterErrors.get(0).character, "错字字符");
                TestSupport.assertEquals("2026-06-07", again.settings.examDate, "考试日期保留");
                TestSupport.assertEquals(50, again.settings.dailyCap, "每日上限保留");
                TestSupport.assertFalse(again.settings.errorMarkingEnabled, "错字开关保留 false");
                TestSupport.assertTrue(again.walkPositions != null, "旧手机导出带推进位置");
                TestSupport.assertEquals(1, again.walkPositions.size(), "推进位置数量");
                TestSupport.assertEquals(
                    "chinese/bx1/u1/shu-dao-nan", again.walkPositions.get(0).workId, "位置作品 id");
                TestSupport.assertEquals(s1a1, again.walkPositions.get(0).unitId, "位置复习单元 id");
                TestSupport.assertEquals(
                    ISO8601.toIso(click2), again.walkPositions.get(0).updatedAt, "位置时间戳");

                if (outDir != null && !outDir.isEmpty()) {
                    new File(outDir).mkdirs();
                    writeFile(new File(outDir, "legacy-review-state.json"), exported);
                }
            }
        });

        failures += TestSupport.run("真实时间戳：System.currentTimeMillis 转 UTC ISO 8601 可回读", new TestSupport.Case() {
            public void run() {
                long now = System.currentTimeMillis();
                String iso = ISO8601.toIso(now);
                TestSupport.assertTrue(
                    iso.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z"),
                    "UTC ISO 8601 毫秒格式：" + iso);
                TestSupport.assertEquals(now, ISO8601.parseTimestamp(iso, "reviewedAt"), "毫秒时间戳 round-trip");
                TestSupport.assertEquals("2026-12-20T04:00:05.000Z",
                    ISO8601.toIso(ISO8601.parseTimestamp("2026-12-20T04:00:05.000Z", "reviewedAt")),
                    "固定时间 round-trip");
            }
        });
        return failures;
    }

    private static boolean containsUnit(List<LegacySchedule.DueUnit> due, String unitId) {
        for (LegacySchedule.DueUnit item : due) {
            if (item.unit.unitId.equals(unitId)) {
                return true;
            }
        }
        return false;
    }

    private static Map<String, Object> findCase(Object root, String id) {
        List<Object> cases = TestSupport.asList(TestSupport.asMap(root).get("cases"));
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
