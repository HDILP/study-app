package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;

/** 主界面：三层结构、今日到期数、作品列表的上次推进到、卡片预览、空态文案。 */
public final class LegacyMainViewTest {
    private static final String WORK = "chinese/bx1/u1/shu-dao-nan";
    private static final String WORDS = "english/yybx1/u1/words";
    private static final String S1 = WORK + "/s1";
    private static final long NOW = ISO8601.parseTimestamp("2026-12-20T04:00:00.000Z", "now");

    private LegacyMainViewTest() {}

    public static int run() {
        int failures = 0;

        failures += TestSupport.run("主界面显示今日到期数", new TestSupport.Case() {
            public void run() {
                List<LegacySchedule.Unit> units = units();
                TestSupport.assertEquals(6,
                    LegacyMainView.dueCount(units, new ArrayList<LearningStateFile.Review>(), NOW),
                    "没有复习记录时全部到期");

                List<LearningStateFile.Review> remembered = new ArrayList<LearningStateFile.Review>();
                remembered.add(new LearningStateFile.Review(
                    S1, "2026-12-19T04:00:00.000Z", "remember"));
                TestSupport.assertEquals(5,
                    LegacyMainView.dueCount(units, remembered, NOW),
                    "记得 +4 天的单元还没到期");

                List<LearningStateFile.Review> forgot = new ArrayList<LearningStateFile.Review>();
                forgot.add(new LearningStateFile.Review(
                    S1, "2026-12-20T03:30:00.000Z", "forgot"));
                TestSupport.assertEquals(5,
                    LegacyMainView.dueCount(units, forgot, NOW),
                    "不记得 +1 天还没到的单元没到期");

                List<LearningStateFile.Review> forgotOnBoundary = new ArrayList<LearningStateFile.Review>();
                forgotOnBoundary.add(new LearningStateFile.Review(
                    S1, "2026-12-19T04:00:00.000Z", "forgot"));
                TestSupport.assertEquals(6,
                    LegacyMainView.dueCount(units, forgotOnBoundary, NOW),
                    "不记得 +1 天恰好到期的单元算到期（边界含）");

                TestSupport.assertEquals("今天到期 1 个。", LegacyMainView.todayState(1), "有到期时的一句话");
                TestSupport.assertEquals(LegacyMainView.noDueState(), LegacyMainView.todayState(0),
                    "没有到期时用空态那一句");
            }
        });

        failures += TestSupport.run("主界面分今天、逐篇推进、内容与数据三层", new TestSupport.Case() {
            public void run() {
                List<LegacyMainView.Section> sections = LegacyMainView.layout(true, 3);
                TestSupport.assertEquals(3, sections.size(), "三层");
                TestSupport.assertEquals("今天", sections.get(0).label, "第一层是今天");
                TestSupport.assertEquals("逐篇推进", sections.get(1).label, "第二层是逐篇推进");
                TestSupport.assertEquals("内容与数据", sections.get(2).label, "第三层是内容与数据");
                TestSupport.assertTrue(sections.get(1).worksList, "逐篇推进这层放作品列表");

                TestSupport.assertEquals(LegacyMainView.EntryKind.TEXT,
                    sections.get(0).entries.get(0).kind, "今天的实情是文字");
                TestSupport.assertEquals("今天到期 3 个。", sections.get(0).entries.get(0).text, "到期数");
                TestSupport.assertEquals(LegacyMainView.EntryKind.PRIMARY,
                    sections.get(0).entries.get(1).kind, "开始复习是主入口");
                TestSupport.assertEquals(LegacyMainView.Action.REVIEW,
                    sections.get(0).entries.get(1).action, "主入口的动作");

                TestSupport.assertEquals(4, sections.get(2).entries.size(), "内容与数据有四个低频操作");
                for (int i = 0; i < sections.get(2).entries.size(); i++) {
                    TestSupport.assertEquals(LegacyMainView.EntryKind.SECONDARY,
                        sections.get(2).entries.get(i).kind, "导入导出都是次级入口");
                }
            }
        });

        failures += TestSupport.run("没有内容包时只留导入入口", new TestSupport.Case() {
            public void run() {
                List<LegacyMainView.Section> sections = LegacyMainView.layout(false, 0);
                TestSupport.assertEquals(1, sections.size(), "只留一组");
                TestSupport.assertEquals("内容与数据", sections.get(0).label, "只剩导入这组");
                TestSupport.assertEquals(LegacyMainView.EntryKind.TEXT,
                    sections.get(0).entries.get(0).kind, "第一项是实情");
                TestSupport.assertEquals(LegacyMainView.noPackState(),
                    sections.get(0).entries.get(0).text, "空态在界面上能看到");
                TestSupport.assertEquals(3, sections.get(0).entries.size(), "一句实情加两个导入入口");
                for (int i = 0; i < sections.get(0).entries.size(); i++) {
                    TestSupport.assertFalse(
                        sections.get(0).entries.get(i).kind == LegacyMainView.EntryKind.PRIMARY,
                        "没有内容包时不出现主入口");
                }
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

        failures += TestSupport.run("作品卡片只预览前 3 句或前 5 个词条", new TestSupport.Case() {
            public void run() {
                TestSupport.assertEquals("噫吁嚱，危乎高哉！\n蜀道之难，难于上青天。\n安得广厦千万间",
                    LegacyMainView.preview(units()), "中文作品预览前 3 句");
                TestSupport.assertEquals("abandon · ability · abandon · ability · abandon",
                    LegacyMainView.preview(wordUnits()), "英语词表预览前 5 个词条");
                TestSupport.assertEquals("", LegacyMainView.preview(new ArrayList<LegacySchedule.Unit>()),
                    "没有单元时没有预览");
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
        String[] guidance = {"点击", "请", "可以", "主界面", "建议", "试试", "然后"};
        for (int i = 0; i < guidance.length; i++) {
            TestSupport.assertFalse(text.contains(guidance[i]),
                where + "：空态不加指路（出现「" + guidance[i] + "」）");
        }
    }

    private static List<LegacySchedule.Unit> units() {
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        units.add(new LegacySchedule.Unit(
            S1, WORK, "sentence", "s1", 0,
            "噫吁嚱，危乎高哉！", "噫吁嚱，危乎高哉！", "蜀道难 李白", null));
        units.add(new LegacySchedule.Unit(
            WORK + "/s1.a1", WORK, "annotation", "s1.a1", 1,
            "噫吁嚱", "惊叹声。", "噫吁嚱，危乎高哉！", S1));
        units.add(new LegacySchedule.Unit(
            WORK + "/s1.t", WORK, "translation", "s1.t", 2,
            "噫吁嚱，危乎高哉！", "啊呀呀，多么高峻！", "噫吁嚱，危乎高哉！", S1));
        units.add(new LegacySchedule.Unit(
            WORK + "/s2", WORK, "sentence", "s2", 3,
            "蜀道之难，难于上青天。", "蜀道之难，难于上青天。", "噫吁嚱，危乎高哉！", null));
        units.add(new LegacySchedule.Unit(
            WORK + "/s3", WORK, "sentence", "s3", 4,
            "安得广厦千万间", "安得广厦千万间", "蜀道之难，难于上青天。", null));
        units.add(new LegacySchedule.Unit(
            WORK + "/s4", WORK, "sentence", "s4", 5,
            "大庇天下寒士俱欢颜", "大庇天下寒士俱欢颜", "安得广厦千万间", null));
        return units;
    }

    private static List<LegacySchedule.Unit> wordUnits() {
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        String[] terms = {"abandon", "ability", "abandon", "ability", "abandon", "ability"};
        for (int i = 0; i < terms.length; i++) {
            units.add(new LegacySchedule.Unit(
                WORDS + "/w00" + i, WORDS, "word", "w00" + i, i,
                "释义" + i, terms[i], "", null));
        }
        return units;
    }
}
