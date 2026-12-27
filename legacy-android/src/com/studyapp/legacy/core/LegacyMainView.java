package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 主界面的信息与结构：今日到期数、作品列表（每篇上次推进到哪）、空态文案与三层分组（纯 Java，可直接测）。
 *
 * 空态只留一句必要的实情，不加指路。
 */
public final class LegacyMainView {
    /** 一项在界面里的角色：主入口、次级入口或一段文字。 */
    public enum EntryKind {
        /** 主入口：开始复习。 */
        PRIMARY,
        /** 次级入口：导入导出等低频操作。 */
        SECONDARY,
        /** 一段文字：实情。 */
        TEXT
    }

    /** 一项对应的动作。 */
    public enum Action {
        REVIEW,
        IMPORT_PACK,
        IMPORT_STATE,
        EXPORT_STATE,
        EXPORT_PACK
    }

    /** 组里的一项。 */
    public static final class Entry {
        public final EntryKind kind;
        public final String text;
        /** 这一项触发的动作；文字项为 null。 */
        public final Action action;

        Entry(EntryKind kind, String text, Action action) {
            this.kind = kind;
            this.text = text;
            this.action = action;
        }
    }

    /** 一组：标题、内容（作品列表或若干项）。 */
    public static final class Section {
        public final String label;
        public final List<Entry> entries;
        /** 这一组的内容是作品列表。 */
        public final boolean worksList;

        Section(String label, List<Entry> entries, boolean worksList) {
            this.label = label;
            this.entries = entries;
            this.worksList = worksList;
        }
    }

    /** 作品列表的一行。 */
    public static final class WorkEntry {
        public final String workId;
        public final String title;
        public final String author;
        public final String bookName;
        public final String unitName;
        /** 上次推进到的内容；没有可用位置时为 null。 */
        public final String positionLabel;
        /** 卡片预览：中文前 3 句，英语前 5 个词条。 */
        public final String preview;

        WorkEntry(String workId, String title, String author,
                  String bookName, String unitName, String positionLabel, String preview) {
            this.workId = workId;
            this.title = title;
            this.author = author;
            this.bookName = bookName;
            this.unitName = unitName;
            this.positionLabel = positionLabel;
            this.preview = preview;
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

    /**
     * 主界面的三层结构：今天、逐篇推进、内容与数据。
     * 没有内容包时只留导入入口，其余不占位。
     */
    public static List<Section> layout(boolean hasPack, int dueCount) {
        List<Section> sections = new ArrayList<Section>();
        if (!hasPack) {
            List<Entry> data = new ArrayList<Entry>();
            data.add(new Entry(EntryKind.TEXT, noPackState(), null));
            data.add(new Entry(EntryKind.SECONDARY, "导入内容包", Action.IMPORT_PACK));
            data.add(new Entry(EntryKind.SECONDARY, "导入学习状态", Action.IMPORT_STATE));
            sections.add(new Section("内容与数据", data, false));
            return sections;
        }

        List<Entry> today = new ArrayList<Entry>();
        today.add(new Entry(EntryKind.TEXT, todayState(dueCount), null));
        if (dueCount > 0) {
            today.add(new Entry(EntryKind.PRIMARY, "开始复习", Action.REVIEW));
        }
        sections.add(new Section("今天", today, false));

        sections.add(new Section("逐篇推进", new ArrayList<Entry>(), true));

        List<Entry> data = new ArrayList<Entry>();
        data.add(new Entry(EntryKind.SECONDARY, "导入内容包", Action.IMPORT_PACK));
        data.add(new Entry(EntryKind.SECONDARY, "导入学习状态", Action.IMPORT_STATE));
        data.add(new Entry(EntryKind.SECONDARY, "导出学习状态", Action.EXPORT_STATE));
        data.add(new Entry(EntryKind.SECONDARY, "导出内容包", Action.EXPORT_PACK));
        sections.add(new Section("内容与数据", data, false));
        return sections;
    }

    /** 作品条目：每篇带上上次推进到哪与卡片预览。 */
    public static List<WorkEntry> works(
            List<LegacyWork> works,
            List<LegacySchedule.Unit> units,
            List<LearningStateFile.WalkPosition> positions) {
        List<WorkEntry> entries = new ArrayList<WorkEntry>();
        if (works == null) {
            return entries;
        }
        Map<String, List<LegacySchedule.Unit>> byWork = unitsByWork(units);
        for (int i = 0; i < works.size(); i++) {
            LegacyWork work = works.get(i);
            List<LegacySchedule.Unit> workUnits = byWork.get(work.workId);
            if (workUnits == null) {
                workUnits = new ArrayList<LegacySchedule.Unit>();
            }
            entries.add(new WorkEntry(
                work.workId,
                work.title,
                work.author,
                work.bookName,
                work.unitName,
                LegacyWalk.startLabel(workUnits, positions),
                preview(workUnits)));
        }
        return entries;
    }

    /** 卡片预览：中文作品给前 3 句，英语词表给前 5 个词条。 */
    public static String preview(List<LegacySchedule.Unit> workUnits) {
        if (workUnits == null || workUnits.isEmpty()) {
            return "";
        }
        boolean vocabulary = false;
        for (int i = 0; i < workUnits.size(); i++) {
            String kind = workUnits.get(i).kind;
            if (LegacySchedule.KIND_WORD.equals(kind) || LegacySchedule.KIND_PHRASE.equals(kind)) {
                vocabulary = true;
                break;
            }
        }
        int limit = vocabulary ? 5 : 3;
        List<String> texts = new ArrayList<String>();
        for (int i = 0; i < workUnits.size() && texts.size() < limit; i++) {
            LegacySchedule.Unit unit = workUnits.get(i);
            if (vocabulary) {
                if (LegacySchedule.KIND_WORD.equals(unit.kind) || LegacySchedule.KIND_PHRASE.equals(unit.kind)) {
                    texts.add(shorten(unit.answer, 12));
                }
            } else if (LegacySchedule.KIND_SENTENCE.equals(unit.kind)) {
                texts.add(shorten(unit.answer, 12));
            }
        }
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < texts.size(); i++) {
            if (builder.length() > 0) {
                builder.append(vocabulary ? " · " : "\n");
            }
            builder.append(texts.get(i));
        }
        return builder.toString();
    }

    /** 按作品分组的复习单元。 */
    private static Map<String, List<LegacySchedule.Unit>> unitsByWork(List<LegacySchedule.Unit> units) {
        Map<String, List<LegacySchedule.Unit>> byWork = new HashMap<String, List<LegacySchedule.Unit>>();
        if (units == null) {
            return byWork;
        }
        for (int i = 0; i < units.size(); i++) {
            LegacySchedule.Unit unit = units.get(i);
            List<LegacySchedule.Unit> list = byWork.get(unit.workId);
            if (list == null) {
                list = new ArrayList<LegacySchedule.Unit>();
                byWork.put(unit.workId, list);
            }
            list.add(unit);
        }
        return byWork;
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

    private static String shorten(String text, int max) {
        if (text == null) {
            return "";
        }
        if (text.length() <= max) {
            return text;
        }
        return text.substring(0, max) + "…";
    }
}
