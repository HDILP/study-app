package com.studyapp.legacy.core;

import java.util.regex.Pattern;

/** 复习答案挖空：非标点、非空白字符用等长全角下划线遮住，保留标点与空格（与 Web 端 maskSentence 一致）。 */
public final class Cloze {
    private static final String MASK = "＿";
    private static final Pattern PUNCTUATION = Pattern.compile(
        "[，。！？；：、,.!?;:\"“”‘’（）()《》〈〉…—\\-\\s]");

    private Cloze() {}

    public static String mask(String text) {
        if (text == null || text.isEmpty()) {
            return "";
        }
        StringBuilder out = new StringBuilder();
        int index = 0;
        while (index < text.length()) {
            int codePoint = text.codePointAt(index);
            String single = new String(Character.toChars(codePoint));
            if (PUNCTUATION.matcher(single).matches()) {
                out.append(single);
            } else {
                out.append(MASK);
            }
            index += Character.charCount(codePoint);
        }
        return out.toString();
    }
}
