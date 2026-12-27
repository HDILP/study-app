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
        return forUnit(unit, null);
    }

    /**
     * 逐篇推进用的复习卡片：句子的复习记录数是 3 的倍数时改用译文作提示（translationCue 非空）。
     */
    public static ReviewCard forUnit(LegacySchedule.Unit unit, String translationCue) {
        String kind = unit.kind == null ? "" : unit.kind;
        String prompt = unit.prompt == null ? "" : unit.prompt;
        String answer = unit.answer == null ? "" : unit.answer;
        String hint = unit.hint == null ? "" : unit.hint;

        if (LegacySchedule.KIND_SENTENCE.equals(kind)) {
            // 句子单元的 prompt 就是答案本身；提示只能用上一句或标题作者（存在 hint）。
            if (translationCue != null && translationCue.trim().length() > 0) {
                return new ReviewCard(unit, "译文提示", translationCue, "原句", answer, Cloze.mask(answer));
            }
            return new ReviewCard(unit, "提示", hint, "原句", answer, Cloze.mask(answer));
        }
        if (LegacySchedule.KIND_ANNOTATION.equals(kind)) {
            String cue = hint.length() == 0 ? prompt : prompt + "\n" + hint;
            return new ReviewCard(unit, "注释提示", cue, "释义", answer, Cloze.mask(answer));
        }
        if (LegacySchedule.KIND_TRANSLATION.equals(kind)) {
            String cue = hint.length() == 0 ? prompt : hint;
            return new ReviewCard(unit, "原句", cue, "白话译文", answer, Cloze.mask(answer));
        }
        if (LegacySchedule.KIND_WORD.equals(kind) || LegacySchedule.KIND_PHRASE.equals(kind)) {
            // 提示中文释义（可附音标/词性），回忆英文词条；英文答案用半角下划线整词挖空。
            String label = LegacySchedule.KIND_WORD.equals(kind) ? "单词" : "短语";
            String cue = hint.length() == 0 ? prompt : prompt + "\n" + hint;
            return new ReviewCard(unit, label, cue, label, answer, Cloze.maskEnglish(answer));
        }
        return new ReviewCard(unit, "提示", prompt, "答案", answer, Cloze.mask(answer));
    }
}
