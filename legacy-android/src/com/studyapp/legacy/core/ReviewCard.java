package com.studyapp.legacy.core;

/** 复习卡片的提示与挖空展示（纯 Java，便于 JVM 测试；不依赖 Android API）。 */
public final class ReviewCard {
    public final LegacySchedule.Unit unit;
    public final String cueLabel;
    public final String cueText;
    public final String answerLabel;
    public final String answer;
    public final String maskedAnswer;

    private ReviewCard(LegacySchedule.Unit unit, String cueLabel, String cueText,
                       String answerLabel, String answer, String maskedAnswer) {
        this.unit = unit;
        this.cueLabel = cueLabel;
        this.cueText = cueText;
        this.answerLabel = answerLabel;
        this.answer = answer == null ? "" : answer;
        this.maskedAnswer = maskedAnswer;
    }

    public static ReviewCard forUnit(LegacySchedule.Unit unit) {
        String kind = unit.kind == null ? "" : unit.kind;
        String prompt = unit.prompt == null ? "" : unit.prompt;
        String answer = unit.answer == null ? "" : unit.answer;
        String hint = unit.hint == null ? "" : unit.hint;
        String masked = Cloze.mask(answer);

        if ("sentence".equals(kind)) {
            // 句子单元的 prompt 就是答案本身；提示只能用上一句或标题作者（存在 hint）。
            return new ReviewCard(unit, "提示", hint, "原句", answer, masked);
        }
        if ("annotation".equals(kind)) {
            String cue = hint.length() == 0 ? prompt : prompt + "\n" + hint;
            return new ReviewCard(unit, "注释提示", cue, "释义", answer, masked);
        }
        if ("translation".equals(kind)) {
            String cue = hint.length() == 0 ? prompt : hint;
            return new ReviewCard(unit, "原句", cue, "白话译文", answer, masked);
        }
        if ("word".equals(kind) || "phrase".equals(kind)) {
            String label = "word".equals(kind) ? "单词" : "短语";
            String cue = hint.length() == 0 ? prompt : prompt + "\n" + hint;
            return new ReviewCard(unit, label, cue, "释义", answer, masked);
        }
        return new ReviewCard(unit, "提示", prompt, "答案", answer, masked);
    }
}
