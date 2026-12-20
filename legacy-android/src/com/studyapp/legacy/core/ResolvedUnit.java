package com.studyapp.legacy.core;

/** 由内容包派生的复习单元，包含复习界面所需的提示、答案与上下文。 */
public final class ResolvedUnit {
    public final String kind;
    public final String unitId;
    public final String anchor;
    public final String workId;
    public final String prompt;
    public final String answer;
    public final String hint;
    public final String sentenceUnitId;

    public ResolvedUnit(String kind, String unitId, String anchor, String workId,
                        String prompt, String answer, String hint, String sentenceUnitId) {
        this.kind = kind;
        this.unitId = unitId;
        this.anchor = anchor;
        this.workId = workId;
        this.prompt = prompt;
        this.answer = answer;
        this.hint = hint;
        this.sentenceUnitId = sentenceUnitId;
    }
}
