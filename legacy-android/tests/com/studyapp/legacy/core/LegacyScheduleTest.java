package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;

/** legacy 端固定推进规则测试（ADR-0005）：记得 +4 天、不记得/答错 +1 天，新单元现在到期。 */
public final class LegacyScheduleTest {
    private static final long DAY = 86400000L;

    private LegacyScheduleTest() {}

    public static int run() {
        int failures = 0;
        failures += TestSupport.run("固定规则常量与评分映射", new TestSupport.Case() {
            public void run() {
                TestSupport.assertEquals(4L * DAY, LegacySchedule.REMEMBER_INTERVAL_MS, "记得间隔 4 天");
                TestSupport.assertEquals(DAY, LegacySchedule.FORGOT_INTERVAL_MS, "不记得间隔 1 天");
                TestSupport.assertEquals(4L * DAY, LegacySchedule.intervalForRating("remember"), "remember → +4 天");
                TestSupport.assertEquals(DAY, LegacySchedule.intervalForRating("forgot"), "forgot → +1 天");
                TestSupport.assertEquals(DAY, LegacySchedule.intervalForRating("wrong"), "wrong → +1 天");
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        LegacySchedule.intervalForRating("hard");
                    }
                }, "未知评分被拒绝");
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        LegacySchedule.intervalForRating(null);
                    }
                }, "null 评分被拒绝");
            }
        });

        failures += TestSupport.run("新单元（无复习记录）视为现在到期", new TestSupport.Case() {
            public void run() {
                long now = t("2026-12-20T12:00:00.000Z");
                List<LegacySchedule.Unit> units = list(unit("u-b", 1), unit("u-a", 0));
                List<LegacySchedule.DueUnit> due = LegacySchedule.selectDue(units, noReviews(), now);
                TestSupport.assertEquals(2, due.size(), "两个新单元都到期");
                TestSupport.assertEquals("u-a", due.get(0).unit.unitId, "并列按 sort_order 排序");
                TestSupport.assertEquals("u-b", due.get(1).unit.unitId, "并列按 sort_order 排序");
                LegacySchedule.DueUnit first = due.get(0);
                TestSupport.assertTrue(first.isNew, "新单元标记 isNew");
                TestSupport.assertEquals(now, first.dueAtMillis, "新单元到期时间等于 now");
                TestSupport.assertEquals("2026-12-20T12:00:00.000Z", first.dueAt, "到期时间 ISO");
                TestSupport.assertEquals(null, first.lastReviewedAt, "新单元没有上次复习时间");
                TestSupport.assertEquals(null, first.lastRating, "新单元没有上次评分");
            }
        });

        failures += TestSupport.run("记得 +4 天、不记得 +1 天、答错 +1 天", new TestSupport.Case() {
            public void run() {
                long reviewed = t("2026-12-20T03:00:00.000Z");
                List<LegacySchedule.Unit> units = list(unit("u1", 0));

                List<LearningStateFile.Review> remembered = list(review("u1", "2026-12-20T03:00:00.000Z", "remember"));
                TestSupport.assertEquals(0,
                    LegacySchedule.selectDue(units, remembered, reviewed + 4L * DAY - 1L).size(),
                    "记得：到期前 1 毫秒未到期");
                List<LegacySchedule.DueUnit> dueRemember = LegacySchedule.selectDue(units, remembered, reviewed + 4L * DAY);
                TestSupport.assertEquals(1, dueRemember.size(), "记得：到期时刻到期");
                TestSupport.assertEquals(reviewed + 4L * DAY, dueRemember.get(0).dueAtMillis, "记得：+4 天");
                TestSupport.assertEquals("2026-12-24T03:00:00.000Z", dueRemember.get(0).dueAt, "记得：到期 ISO");
                TestSupport.assertFalse(dueRemember.get(0).isNew, "已复习非新单元");
                TestSupport.assertEquals("2026-12-20T03:00:00.000Z", dueRemember.get(0).lastReviewedAt, "上次复习时间");
                TestSupport.assertEquals("remember", dueRemember.get(0).lastRating, "上次评分");

                List<LearningStateFile.Review> forgot = list(review("u1", "2026-12-20T03:00:00.000Z", "forgot"));
                TestSupport.assertEquals(0,
                    LegacySchedule.selectDue(units, forgot, reviewed + DAY - 1L).size(),
                    "不记得：到期前 1 毫秒未到期");
                List<LegacySchedule.DueUnit> dueForgot = LegacySchedule.selectDue(units, forgot, reviewed + DAY);
                TestSupport.assertEquals(1, dueForgot.size(), "不记得：到期时刻到期");
                TestSupport.assertEquals(reviewed + DAY, dueForgot.get(0).dueAtMillis, "不记得：+1 天");
                TestSupport.assertEquals("2026-12-21T03:00:00.000Z", dueForgot.get(0).dueAt, "不记得：到期 ISO");
                TestSupport.assertEquals("forgot", dueForgot.get(0).lastRating, "上次评分");

                List<LearningStateFile.Review> wrong = list(review("u1", "2026-12-20T03:00:00.000Z", "wrong"));
                List<LegacySchedule.DueUnit> dueWrong = LegacySchedule.selectDue(units, wrong, reviewed + DAY);
                TestSupport.assertEquals(1, dueWrong.size(), "答错：到期时刻到期");
                TestSupport.assertEquals(reviewed + DAY, dueWrong.get(0).dueAtMillis, "答错按 +1 天");
                TestSupport.assertEquals("2026-12-21T03:00:00.000Z", dueWrong.get(0).dueAt, "答错：到期 ISO");
                TestSupport.assertEquals("wrong", dueWrong.get(0).lastRating, "上次评分保留 wrong");
            }
        });

        failures += TestSupport.run("多次复习取最后一次记录（与记录顺序无关）", new TestSupport.Case() {
            public void run() {
                List<LegacySchedule.Unit> units = list(unit("u1", 0));
                List<LearningStateFile.Review> chronological = list(
                    review("u1", "2026-12-16T03:00:00.000Z", "remember"),
                    review("u1", "2026-12-20T05:00:00.000Z", "forgot"));
                List<LearningStateFile.Review> reversed = list(
                    review("u1", "2026-12-20T05:00:00.000Z", "forgot"),
                    review("u1", "2026-12-16T03:00:00.000Z", "remember"));
                long now = t("2026-12-20T12:00:00.000Z");
                TestSupport.assertEquals(0, LegacySchedule.selectDue(units, chronological, now).size(),
                    "最后一次是不记得：+1 天，尚未到期");
                TestSupport.assertEquals(0, LegacySchedule.selectDue(units, reversed, now).size(),
                    "乱序记录同样取最后一次");
                List<LegacySchedule.DueUnit> due = LegacySchedule.selectDue(units, chronological, t("2026-12-21T05:00:00.000Z"));
                TestSupport.assertEquals(1, due.size(), "不记得后次日到期");
                TestSupport.assertEquals("2026-12-21T05:00:00.000Z", due.get(0).dueAt, "到期时间");
                TestSupport.assertEquals("2026-12-20T05:00:00.000Z", due.get(0).lastReviewedAt, "取最后一次的复习时间");
                TestSupport.assertEquals("forgot", due.get(0).lastRating, "取最后一次的评分");

                List<LearningStateFile.Review> laterRemember = list(
                    review("u1", "2026-12-16T03:00:00.000Z", "remember"),
                    review("u1", "2026-12-20T05:00:00.000Z", "forgot"),
                    review("u1", "2026-12-20T06:00:00.000Z", "remember"));
                TestSupport.assertEquals(0,
                    LegacySchedule.selectDue(units, laterRemember, t("2026-12-23T00:00:00.000Z")).size(),
                    "最后一次是记得：+4 天");
                List<LegacySchedule.DueUnit> due2 = LegacySchedule.selectDue(units, laterRemember, t("2026-12-24T06:00:00.000Z"));
                TestSupport.assertEquals(1, due2.size(), "记得 +4 天后到期");
                TestSupport.assertEquals("2026-12-24T06:00:00.000Z", due2.get(0).dueAt, "到期时间");
                TestSupport.assertEquals("remember", due2.get(0).lastRating, "最后一次评分");
            }
        });

        failures += TestSupport.run("到期边界：dueAt <= now 才选出", new TestSupport.Case() {
            public void run() {
                long now = t("2026-12-20T12:00:00.000Z");
                List<LegacySchedule.Unit> units = list(
                    unit("u-new", 0),
                    unit("u-reviewed", 1));
                List<LearningStateFile.Review> reviews = list(
                    review("u-reviewed", "2026-12-16T12:00:00.000Z", "remember"));
                TestSupport.assertEquals(2, LegacySchedule.selectDue(units, reviews, now).size(),
                    "now 恰好等于新单元与已复习单元的到期时间");
                List<LegacySchedule.Unit> reviewedOnly = list(unit("u-reviewed", 1));
                TestSupport.assertEquals(0,
                    LegacySchedule.selectDue(reviewedOnly, list(review("u-reviewed", "2026-12-16T12:00:00.001Z", "remember")), now).size(),
                    "dueAt 比 now 晚 1 毫秒不选出");
                TestSupport.assertEquals(1,
                    LegacySchedule.selectDue(list(unit("u-new", 0)), noReviews(), now).size(),
                    "新单元 dueAt == now 选出");
                TestSupport.assertEquals(1,
                    LegacySchedule.selectDue(list(unit("u-new", 0)), noReviews(), now - 1L).size(),
                    "新单元在任何 now 都视为现在到期");
            }
        });

        failures += TestSupport.run("按到期时间升序，并列按 sort_order 与 unit_id 稳定排序", new TestSupport.Case() {
            public void run() {
                long now = t("2026-12-20T12:00:00.000Z");
                List<LegacySchedule.Unit> units = list(
                    unit("u-late", 0),
                    unit("u-tie-b", 1),
                    unit("u-tie-a", 0),
                    unit("u-new-b", 2),
                    unit("u-new-a", 1),
                    unit("u-id-b", 0),
                    unit("u-id-a", 0),
                    unit("u-future", 0));
                List<LearningStateFile.Review> reviews = list(
                    review("u-late", "2026-12-16T10:00:00.000Z", "remember"),
                    review("u-tie-b", "2026-12-19T08:00:00.000Z", "forgot"),
                    review("u-tie-a", "2026-12-19T08:00:00.000Z", "forgot"),
                    review("u-future", "2026-12-20T11:00:00.000Z", "forgot"));
                List<LegacySchedule.DueUnit> due = LegacySchedule.selectDue(units, reviews, now);
                String[] expected = {
                    "u-tie-a", "u-tie-b", "u-late",
                    "u-id-a", "u-id-b", "u-new-a", "u-new-b",
                };
                TestSupport.assertEquals(expected.length, due.size(), "选出所有到期单元（排除未到期）");
                for (int i = 0; i < expected.length; i++) {
                    TestSupport.assertEquals(expected[i], due.get(i).unit.unitId, "第 " + i + " 个到期单元");
                }
                TestSupport.assertFalse(contains(due, "u-future"), "未到期单元不选出");
                TestSupport.assertTrue(
                    contains(LegacySchedule.selectDue(units, reviews, t("2026-12-21T11:00:00.000Z")), "u-future"),
                    "u-future 到到期时刻才选出");
            }
        });

        failures += TestSupport.run("只读不修改输入，忽略未知单元记录", new TestSupport.Case() {
            public void run() {
                long now = t("2026-12-20T12:00:00.000Z");
                List<LegacySchedule.Unit> units = list(unit("u1", 0), unit("u2", 1));
                List<LearningStateFile.Review> reviews = new ArrayList<LearningStateFile.Review>();
                reviews.add(review("u1", "2026-12-20T11:00:00.000Z", "forgot"));
                reviews.add(review("ghost", "2026-12-19T00:00:00.000Z", "remember"));
                int before = reviews.size();
                List<LegacySchedule.DueUnit> due = LegacySchedule.selectDue(units, reviews, now);
                TestSupport.assertEquals(before, reviews.size(), "不增加或删除复习记录");
                TestSupport.assertEquals("ghost", reviews.get(1).unitId, "输入记录不重排");
                TestSupport.assertEquals(1, due.size(), "u1 未到期，只有 u2 新单元到期；ghost 被忽略");
                TestSupport.assertEquals("u2", due.get(0).unit.unitId, "只有 u2 到期");
                TestSupport.assertTrue(due.get(0).isNew, "u2 仍为新单元");
            }
        });

        failures += TestSupport.run("非法评分与非法时间报错", new TestSupport.Case() {
            public void run() {
                final List<LegacySchedule.Unit> units = list(unit("u1", 0));
                final List<LearningStateFile.Review> badTime = list(review("u1", "2026-12-20", "remember"));
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        LegacySchedule.selectDue(units, badTime, 0L);
                    }
                }, "非法 reviewedAt 被拒绝");
                final List<LearningStateFile.Review> badRating = list(review("u1", "2026-12-20T03:00:00Z", "hard"));
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        LegacySchedule.selectDue(units, badRating, 0L);
                    }
                }, "非法评分被拒绝");
            }
        });
        return failures;
    }

    private static long t(String iso) {
        return ISO8601.parseTimestamp(iso, "test");
    }

    private static LegacySchedule.Unit unit(String unitId, int sortOrder) {
        return unit(unitId, sortOrder, "sentence", unitId, unitId, null);
    }

    private static LegacySchedule.Unit unit(String unitId, int sortOrder, String kind,
                                            String prompt, String answer, String hint) {
        return new LegacySchedule.Unit(unitId, "work",
            kind, "a", sortOrder, prompt, answer, hint, null);
    }

    private static LearningStateFile.Review review(String unitId, String reviewedAt, String rating) {
        return new LearningStateFile.Review(unitId, reviewedAt, rating);
    }

    private static List<LegacySchedule.Unit> list(LegacySchedule.Unit... units) {
        List<LegacySchedule.Unit> result = new ArrayList<LegacySchedule.Unit>();
        for (int i = 0; i < units.length; i++) {
            result.add(units[i]);
        }
        return result;
    }

    private static List<LearningStateFile.Review> list(LearningStateFile.Review... reviews) {
        List<LearningStateFile.Review> result = new ArrayList<LearningStateFile.Review>();
        for (int i = 0; i < reviews.length; i++) {
            result.add(reviews[i]);
        }
        return result;
    }

    private static List<LearningStateFile.Review> noReviews() {
        return new ArrayList<LearningStateFile.Review>();
    }

    private static boolean contains(List<LegacySchedule.DueUnit> due, String unitId) {
        for (LegacySchedule.DueUnit item : due) {
            if (item.unit.unitId.equals(unitId)) {
                return true;
            }
        }
        return false;
    }
}
