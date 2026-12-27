package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;

/**
 * 主界面的信息：今日到期数、作品列表（每篇上次推进到哪）与空态文案（纯 Java，可直接测）。
 *
 * 空态只留一句必要的实情，不加指路。
 */
public final class LegacyMainView {
    /** 作品列表的一行。 */
    public static final class WorkEntry {
        public final String workId;
        public final String title;
        public final String author;
        public final String bookName;
        public final String unitName;
        /** 上次推进到的内容；没有可用位置时为 null。 */
        public final String positionLabel;

        WorkEntry(String workId, String title, String author,
                  String bookName, String unitName, String positionLabel) {
            this.workId = workId;
            this.title = title;
            this.author = author;
            this.bookName = bookName;
            this.unitName = unitName;
            this.positionLabel = positionLabel;
        }
    }

    private LegacyMainView() {}

    /** 今日到期数。 */
    public static int dueCount(
            List<LegacySchedule.Unit> units, List<LearningStateFile.Review> reviews, long nowMillis) {
        if (units == null || units.isEmpty()) {
            return 0;
        }
        return LegacySchedule.selectDue(units, reviews, nowMillis).size();
    }

    /** 今日到期的一句话实情。 */
    public static String todayState(int dueCount) {
        if (dueCount <= 0) {
            return noDueState();
        }
        return "今天到期 " + dueCount + " 个。";
    }

    /** 作品条目：每篇带上上次推进到哪。 */
    public static List<WorkEntry> works(
            List<LegacyWork> works,
            List<LegacySchedule.Unit> units,
            List<LearningStateFile.WalkPosition> positions) {
        List<WorkEntry> entries = new ArrayList<WorkEntry>();
        if (works == null) {
            return entries;
        }
        for (int i = 0; i < works.size(); i++) {
            LegacyWork work = works.get(i);
            entries.add(new WorkEntry(
                work.workId,
                work.title,
                work.author,
                work.bookName,
                work.unitName,
                LegacyWalk.startLabel(LegacyWalk.unitsOfWork(units, work.workId), positions)));
        }
        return entries;
    }

    /** 空态文案：一句必要的实情。 */
    public static String noPackState() {
        return "尚未导入内容包。";
    }

    public static String noWorksState() {
        return "内容包里没有作品。";
    }

    public static String noUnitsState() {
        return "内容包里没有可复习的单元。";
    }

    public static String noDueState() {
        return "今天没有到期的复习单元。";
    }

    public static String reviewDoneState(int reviewedCount) {
        return "今日复习完成，本次复习 " + reviewedCount + " 个单元。";
    }
}
