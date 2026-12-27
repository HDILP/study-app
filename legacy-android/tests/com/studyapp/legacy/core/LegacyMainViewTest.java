package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;

/** 主界面：今日到期数、作品列表的上次推进到、空态文案。 */
public final class LegacyMainViewTest {
    private static final String WORK = "chinese/bx1/u1/shu-dao-nan";
    private static final String S1 = WORK + "/s1";
    private static final long NOW = ISO8601.parseTimestamp("2026-12-20T04:00:00.000Z", "now");

    private LegacyMainViewTest() {}

    public static int run() {
        int failures = 0;

        failures += TestSupport.run("主界面显示今日到期数", new TestSupport.Case() {
            public void run() {
                List<LegacySchedule.Unit> units = units();
                TestSupport.assertEquals(2,
                    LegacyMainView.dueCount(units, new ArrayList<LearningStateFile.Review>(), NOW),
                    "没有复习记录时全部到期");

                List<LearningStateFile.Review> remembered = new ArrayList<LearningStateFile.Review>();
                remembered.add(new LearningStateFile.Review(
                    S1, "2026-12-19T04:00:00.000Z", "remember"));
                TestSupport.assertEquals(1,
                    LegacyMainView.dueCount(units, remembered, NOW),
                    "记得 +4 天的单元还没到期");

                List<LearningStateFile.Review> forgot = new ArrayList<LearningStateFile.Review>();
                forgot.add(new LearningStateFile.Review(
                    S1, "2026-12-20T03:30:00.000Z", "forgot"));
                TestSupport.assertEquals(1,
                    LegacyMainView.dueCount(units, forgot, NOW),
                    "不记得 +1 天还没到的单元没到期");

                List<LearningStateFile.Review> forgotOnBoundary = new ArrayList<LearningStateFile.Review>();
                forgotOnBoundary.add(new LearningStateFile.Review(
                    S1, "2026-12-19T04:00:00.000Z", "forgot"));
                TestSupport.assertEquals(2,
                    LegacyMainView.dueCount(units, forgotOnBoundary, NOW),
                    "不记得 +1 天恰好到期的单元算到期（边界含）");

                TestSupport.assertEquals("今天到期 1 个。", LegacyMainView.todayState(1), "有到期时的一句话");
                TestSupport.assertEquals(LegacyMainView.noDueState(), LegacyMainView.todayState(0),
                    "没有到期时用空态那一句");
            }
        });

        failures += TestSupport.run("主界面每篇作品显示上次推进到哪", new TestSupport.Case() {
            public void run() {
                List<LegacyWork> works = new ArrayList<LegacyWork>();
                works.add(new LegacyWork(
                    WORK, "蜀道难", "李白", "统编版必修上册", "第一单元", 0));

                List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
                positions.add(new LearningStateFile.WalkPosition(WORK, S1, "2026-12-20T03:00:00.000Z"));
                List<LegacyMainView.WorkEntry> withPosition =
                    LegacyMainView.works(works, units(), positions);
                TestSupport.assertEquals(1, withPosition.size(), "一篇作品一条");
                TestSupport.assertEquals(WORK, withPosition.get(0).workId, "作品 id");
                TestSupport.assertEquals("蜀道难", withPosition.get(0).title, "标题");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", withPosition.get(0).positionLabel, "上次推进到");

                List<LegacyMainView.WorkEntry> without =
                    LegacyMainView.works(works, units(), new ArrayList<LearningStateFile.WalkPosition>());
                TestSupport.assertEquals(null, without.get(0).positionLabel, "没有位置时不显示上次推进到");
            }
        });

        failures += TestSupport.run("空态各有一句必要的实情，不加指路", new TestSupport.Case() {
            public void run() {
                assertOneSentence(LegacyMainView.noPackState(), "没有内容包");
                assertOneSentence(LegacyMainView.noWorksState(), "没有作品");
                assertOneSentence(LegacyMainView.noUnitsState(), "没有可复习的单元");
                assertOneSentence(LegacyMainView.noDueState(), "没有到期");
                assertOneSentence(LegacyMainView.reviewDoneState(3), "今日复习完成");
                TestSupport.assertTrue(
                    LegacyMainView.reviewDoneState(3).indexOf("3") >= 0,
                    "完成语里有本次复习的数量");
            }
        });

        return failures;
    }

    /** 一句实情：一行、不带指路。 */
    private static void assertOneSentence(String text, String where) {
        TestSupport.assertTrue(text != null && text.length() > 0, where + "：空态不能是空字符串");
        TestSupport.assertFalse(text.contains("\n"), where + "：空态只有一句话");
        TestSupport.assertFalse(text.contains("点击"), where + "：空态不加指路");
        TestSupport.assertFalse(text.contains("请返回"), where + "：空态不加指路");
    }

    private static List<LegacySchedule.Unit> units() {
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        units.add(new LegacySchedule.Unit(
            S1, WORK, "sentence", "s1", 0,
            "噫吁嚱，危乎高哉！", "噫吁嚱，危乎高哉！", "蜀道难 李白", null));
        units.add(new LegacySchedule.Unit(
            WORK + "/s2", WORK, "sentence", "s2", 1,
            "蜀道之难，难于上青天。", "蜀道之难，难于上青天。", "噫吁嚱，危乎高哉！", null));
        return units;
    }
}
