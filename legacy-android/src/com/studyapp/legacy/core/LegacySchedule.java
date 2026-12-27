package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * legacy 端固定推进规则（ADR-0005）：不实现 FSRS。
 * 记得 +4 天，不记得与答错 +1 天；新单元（无复习记录）视为现在到期。
 * 每个单元取最后一次复习记录计算下次到期日，选出 dueAt <= now 的单元，
 * 按到期时间升序、并列按 sort_order 与 unit_id 稳定排序。只读，不修改输入。
 */
public final class LegacySchedule {
    /** 复习单元的类型。 */
    public static final String KIND_SENTENCE = "sentence";
    public static final String KIND_ANNOTATION = "annotation";
    public static final String KIND_TRANSLATION = "translation";
    public static final String KIND_WORD = "word";
    public static final String KIND_PHRASE = "phrase";

    public static final String RATING_REMEMBER = "remember";
    public static final String RATING_FORGOT = "forgot";
    public static final String RATING_WRONG = "wrong";
    public static final long REMEMBER_INTERVAL_MS = 4L * 24L * 60L * 60L * 1000L;
    public static final long FORGOT_INTERVAL_MS = 24L * 60L * 60L * 1000L;

    /** 复习单元（来自 SQLite units 表，或内容包派生）。 */
    public static final class Unit {
        public final String unitId;
        public final String workId;
        public final String kind;
        public final String anchor;
        public final int sortOrder;
        public final String prompt;
        public final String answer;
        public final String hint;
        public final String sentenceUnitId;

        public Unit(String unitId, String workId, String kind, String anchor, int sortOrder,
                    String prompt, String answer, String hint, String sentenceUnitId) {
            this.unitId = unitId;
            this.workId = workId;
            this.kind = kind;
            this.anchor = anchor;
            this.sortOrder = sortOrder;
            this.prompt = prompt;
            this.answer = answer;
            this.hint = hint;
            this.sentenceUnitId = sentenceUnitId;
        }
    }

    /** 到期队列条目。 */
    public static final class DueUnit {
        public final Unit unit;
        public final long dueAtMillis;
        public final String dueAt;
        public final boolean isNew;
        public final String lastReviewedAt;
        public final String lastRating;

        DueUnit(Unit unit, long dueAtMillis, boolean isNew, String lastReviewedAt, String lastRating) {
            this.unit = unit;
            this.dueAtMillis = dueAtMillis;
            this.dueAt = ISO8601.toIso(dueAtMillis);
            this.isNew = isNew;
            this.lastReviewedAt = lastReviewedAt;
            this.lastRating = lastRating;
        }
    }

    private static final class LastReview {
        final long reviewedAtMillis;
        final String rating;

        LastReview(long reviewedAtMillis, String rating) {
            this.reviewedAtMillis = reviewedAtMillis;
            this.rating = rating;
        }
    }

    private LegacySchedule() {}

    /** 校验评分只允许 remember / forgot / wrong。 */
    public static void validateRating(String rating) {
        if (!RATING_REMEMBER.equals(rating) && !RATING_FORGOT.equals(rating) && !RATING_WRONG.equals(rating)) {
            throw new IllegalArgumentException("未知评分：" + rating);
        }
    }

    /** 固定规则间隔：记得 4 天，不记得/答错 1 天。 */
    public static long intervalForRating(String rating) {
        validateRating(rating);
        return RATING_REMEMBER.equals(rating) ? REMEMBER_INTERVAL_MS : FORGOT_INTERVAL_MS;
    }

    public static List<DueUnit> selectDue(List<Unit> units, List<LearningStateFile.Review> reviews) {
        return selectDue(units, reviews, System.currentTimeMillis());
    }

    public static List<DueUnit> selectDue(List<Unit> units, List<LearningStateFile.Review> reviews, long nowMillis) {
        Map<String, LastReview> latestByUnit = new HashMap<String, LastReview>();
        if (reviews != null) {
            for (LearningStateFile.Review review : reviews) {
                if (review == null || review.unitId == null) {
                    continue;
                }
                long at = ISO8601.parseTimestamp(review.reviewedAt, "reviewedAt");
                validateRating(review.rating);
                LastReview existing = latestByUnit.get(review.unitId);
                // 取最后一次复习记录；时间相同保留列表中后出现的一条。
                if (existing == null || at >= existing.reviewedAtMillis) {
                    latestByUnit.put(review.unitId, new LastReview(at, review.rating));
                }
            }
        }
        List<DueUnit> due = new ArrayList<DueUnit>();
        if (units == null) {
            return due;
        }
        for (Unit unit : units) {
            LastReview last = latestByUnit.get(unit.unitId);
            long dueAtMillis;
            boolean isNew;
            String lastReviewedAt;
            String lastRating;
            if (last == null) {
                dueAtMillis = nowMillis;
                isNew = true;
                lastReviewedAt = null;
                lastRating = null;
            } else {
                dueAtMillis = last.reviewedAtMillis + intervalForRating(last.rating);
                isNew = false;
                lastReviewedAt = ISO8601.toIso(last.reviewedAtMillis);
                lastRating = last.rating;
            }
            if (dueAtMillis <= nowMillis) {
                due.add(new DueUnit(unit, dueAtMillis, isNew, lastReviewedAt, lastRating));
            }
        }
        Collections.sort(due, new Comparator<DueUnit>() {
            public int compare(DueUnit a, DueUnit b) {
                if (a.dueAtMillis != b.dueAtMillis) {
                    return a.dueAtMillis < b.dueAtMillis ? -1 : 1;
                }
                if (a.unit.sortOrder != b.unit.sortOrder) {
                    return a.unit.sortOrder < b.unit.sortOrder ? -1 : 1;
                }
                return a.unit.unitId.compareTo(b.unit.unitId);
            }
        });
        return due;
    }
}
