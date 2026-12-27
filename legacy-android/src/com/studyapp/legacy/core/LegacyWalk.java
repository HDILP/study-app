package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 逐篇推进的顺序队列、提示规则与位置解析（纯 Java，可在 JVM 测试里直接验证）。
 *
 * 顺序与核心库一致：中文按句子，每句依次是句子、注释、翻译；英语按词条。
 * 句子的复习记录数是 3 的倍数时，该句下一次出现改用译文作提示（与核心库一致）。
 * 位置记「当前展示的复习单元」：解析不到时退到该作品内仍存在且时间最新的一条，都没有则从头开始。
 */
public final class LegacyWalk {
    /** 推进队列里的一步：一个复习单元，加上可能改用的译文提示。 */
    public static final class Step {
        public final LegacySchedule.Unit unit;
        /** 该单元这次出现改用译文作提示时非空。 */
        public final String translationCue;

        Step(LegacySchedule.Unit unit, String translationCue) {
            this.unit = unit;
            this.translationCue = translationCue;
        }
    }

    private LegacyWalk() {}

    /** 某篇作品的推进队列：按 sort_order 排序，并算好每个单元这次的提示。 */
    public static List<Step> steps(List<LegacySchedule.Unit> workUnits, List<LearningStateFile.Review> reviews) {
        List<LegacySchedule.Unit> ordered = ordered(workUnits);
        Map<String, Integer> reviewCounts = reviewCounts(reviews);
        List<Step> steps = new ArrayList<Step>();
        for (int i = 0; i < ordered.size(); i++) {
            LegacySchedule.Unit unit = ordered.get(i);
            String cue = null;
            if (LegacySchedule.KIND_SENTENCE.equals(unit.kind)) {
                Integer count = reviewCounts.get(unit.unitId);
                int times = count == null ? 0 : count.intValue();
                if (times > 0 && times % 3 == 0) {
                    cue = translationOf(ordered, unit);
                }
            }
            steps.add(new Step(unit, cue));
        }
        return steps;
    }

    /**
     * 位置解析成队列下标：位置指向的单元在当前内容包里不存在时，
     * 退到该作品内仍存在且 updatedAt 最新的一条；都没有则从第一个单元开始。
     */
    public static int resolveStartIndex(
            List<LegacySchedule.Unit> workUnits, List<LearningStateFile.WalkPosition> positions) {
        List<LegacySchedule.Unit> ordered = ordered(workUnits);
        if (ordered.isEmpty()) {
            return 0;
        }
        LegacySchedule.Unit unit = positionedUnit(ordered, positions);
        if (unit == null) {
            return 0;
        }
        int index = indexOf(ordered, unit.unitId);
        return index < 0 ? 0 : index;
    }

    /**
     * 位置能解析到的单元：该作品最新一条仍存在的位置；没有可解析的位置时返回 null。
     * 位置指向的单元已经消失（重新导入内容包后）不算解析得到。
     */
    public static LegacySchedule.Unit positionedUnit(
            List<LegacySchedule.Unit> workUnits, List<LearningStateFile.WalkPosition> positions) {
        List<LegacySchedule.Unit> ordered = ordered(workUnits);
        if (ordered.isEmpty()) {
            return null;
        }
        List<LearningStateFile.WalkPosition> workPositions =
            positionsForWork(ordered.get(0).workId, positions);
        LegacySchedule.Unit best = null;
        long bestTime = Long.MIN_VALUE;
        for (int i = 0; i < workPositions.size(); i++) {
            LearningStateFile.WalkPosition position = workPositions.get(i);
            if (position.unitId == null) {
                continue;
            }
            int index = indexOf(ordered, position.unitId);
            if (index < 0) {
                continue;
            }
            long time = timeOf(position.updatedAt);
            if (best == null || time > bestTime) {
                best = ordered.get(index);
                bestTime = time;
            }
        }
        return best;
    }

    /**
     * 起点单元的一句话说明（作品列表里显示「上次推进到」）。
     * 位置指向的单元已经消失时返回 null：此时推进会从头开始，不该显示一个没停过的位置。
     */
    public static String startLabel(
            List<LegacySchedule.Unit> workUnits, List<LearningStateFile.WalkPosition> positions) {
        LegacySchedule.Unit unit = positionedUnit(workUnits, positions);
        if (unit == null) {
            return null;
        }
        return shorten(unit.answer, 12);
    }

    /** 一次逐篇推进：从上次位置开始，评分不推进，翻到下一个单元才前进。 */
    public static final class Session {
        private final String workId;
        private final List<Step> steps;
        private int index;

        private Session(String workId, List<Step> steps, int index) {
            this.workId = workId;
            this.steps = steps;
            this.index = index;
        }

        /** 按作品单元、复习记录与位置开一次推进。 */
        public static Session start(
                List<LegacySchedule.Unit> workUnits,
                List<LearningStateFile.Review> reviews,
                List<LearningStateFile.WalkPosition> positions) {
            List<Step> steps = steps(workUnits, reviews);
            int index = resolveStartIndex(workUnits, positions);
            if (index >= steps.size()) {
                index = 0;
            }
            String workId = steps.isEmpty() ? null : steps.get(0).unit.workId;
            return new Session(workId, steps, index);
        }

        /** 当前展示的单元；作品没有复习单元时返回 null。 */
        public Step current() {
            if (steps.isEmpty()) {
                return null;
            }
            return steps.get(index);
        }

        /** 队列长度。 */
        public int size() {
            return steps.size();
        }

        /** 当前下标。 */
        public int index() {
            return index;
        }

        /** 还有下一个单元吗。 */
        public boolean hasNext() {
            return index + 1 < steps.size();
        }

        /** 翻到下一个单元并返回它；已经是最后一个时返回 null。 */
        public Step next() {
            if (!hasNext()) {
                return null;
            }
            index++;
            return steps.get(index);
        }

        /** 当前展示的单元对应的、要写库的推进位置；作品没有单元时返回 null。 */
        public LearningStateFile.WalkPosition positionToWrite(String updatedAt) {
            Step step = current();
            if (step == null) {
                return null;
            }
            return new LearningStateFile.WalkPosition(workId, step.unit.unitId, updatedAt);
        }

        /** 评分：返回要写入的复习记录；位置不动（位置只在展示新单元时变）。 */
        public LearningStateFile.Review reviewToWrite(String rating, String reviewedAt) {
            Step step = current();
            if (step == null) {
                return null;
            }
            return new LearningStateFile.Review(step.unit.unitId, reviewedAt, rating);
        }

        /** 位置是否需要写库：与已存位置指向同一个单元时不用写，免得把时间戳刷新成现在。 */
        public boolean needsPositionWrite(LearningStateFile.WalkPosition stored) {
            Step step = current();
            if (step == null) {
                return false;
            }
            if (stored == null) {
                return true;
            }
            return !step.unit.unitId.equals(stored.unitId);
        }
    }

    /** 某个作品的复习单元（按 sort_order、unit_id）；不修改入参。 */
    public static List<LegacySchedule.Unit> unitsOfWork(
            List<LegacySchedule.Unit> units, String workId) {
        List<LegacySchedule.Unit> result = new ArrayList<LegacySchedule.Unit>();
        if (units == null || workId == null) {
            return result;
        }
        for (int i = 0; i < units.size(); i++) {
            if (workId.equals(units.get(i).workId)) {
                result.add(units.get(i));
            }
        }
        return ordered(result);
    }

    /** 按 sort_order、unit_id 排序（与 units 表的查询顺序一致），不修改入参。 */
    private static List<LegacySchedule.Unit> ordered(List<LegacySchedule.Unit> units) {
        List<LegacySchedule.Unit> result = new ArrayList<LegacySchedule.Unit>();
        if (units == null) {
            return result;
        }
        for (int i = 0; i < units.size(); i++) {
            result.add(units.get(i));
        }
        Collections.sort(result, new Comparator<LegacySchedule.Unit>() {
            public int compare(LegacySchedule.Unit left, LegacySchedule.Unit right) {
                if (left.sortOrder != right.sortOrder) {
                    return left.sortOrder < right.sortOrder ? -1 : 1;
                }
                return left.unitId.compareTo(right.unitId);
            }
        });
        return result;
    }

    /** 某个作品的全部位置。 */
    public static List<LearningStateFile.WalkPosition> positionsForWork(
            String workId, List<LearningStateFile.WalkPosition> positions) {
        List<LearningStateFile.WalkPosition> result = new ArrayList<LearningStateFile.WalkPosition>();
        if (positions == null || workId == null) {
            return result;
        }
        for (int i = 0; i < positions.size(); i++) {
            LearningStateFile.WalkPosition position = positions.get(i);
            if (position != null && workId.equals(position.workId)) {
                result.add(position);
            }
        }
        return result;
    }

    /** 位置里指向某个复习单元的那一条。 */
    public static LearningStateFile.WalkPosition positionForUnit(
            String unitId, List<LearningStateFile.WalkPosition> positions) {
        if (unitId == null || positions == null) {
            return null;
        }
        for (int i = 0; i < positions.size(); i++) {
            LearningStateFile.WalkPosition position = positions.get(i);
            if (position != null && unitId.equals(position.unitId)) {
                return position;
            }
        }
        return null;
    }

    /** 每个复习单元的复习记录条数（与核心库一致，数全部记录）。 */
    private static Map<String, Integer> reviewCounts(List<LearningStateFile.Review> reviews) {
        Map<String, Integer> counts = new HashMap<String, Integer>();
        if (reviews == null) {
            return counts;
        }
        for (int i = 0; i < reviews.size(); i++) {
            LearningStateFile.Review review = reviews.get(i);
            if (review == null || review.unitId == null) {
                continue;
            }
            Integer count = counts.get(review.unitId);
            counts.put(review.unitId, Integer.valueOf(count == null ? 1 : count.intValue() + 1));
        }
        return counts;
    }

    /** 该句对应的译文文本；没有译文单元时返回 null。 */
    private static String translationOf(List<LegacySchedule.Unit> ordered, LegacySchedule.Unit sentence) {
        if (sentence.anchor == null) {
            return null;
        }
        String translationAnchor = sentence.anchor + ".t";
        for (int i = 0; i < ordered.size(); i++) {
            LegacySchedule.Unit candidate = ordered.get(i);
            if (!LegacySchedule.KIND_TRANSLATION.equals(candidate.kind)) {
                continue;
            }
            if (!sentence.workId.equals(candidate.workId)) {
                continue;
            }
            if (translationAnchor.equals(candidate.anchor)) {
                return candidate.answer;
            }
        }
        return null;
    }

    private static int indexOf(List<LegacySchedule.Unit> ordered, String unitId) {
        for (int i = 0; i < ordered.size(); i++) {
            if (ordered.get(i).unitId.equals(unitId)) {
                return i;
            }
        }
        return -1;
    }

    private static long timeOf(String updatedAt) {
        if (updatedAt == null) {
            return Long.MIN_VALUE;
        }
        try {
            return ISO8601.parseTimestamp(updatedAt, "updatedAt");
        } catch (RuntimeException error) {
            return Long.MIN_VALUE;
        }
    }

    private static String shorten(String text, int max) {
        if (text == null) {
            return null;
        }
        if (text.length() <= max) {
            return text;
        }
        return text.substring(0, max) + "…";
    }
}
