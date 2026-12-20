package com.studyapp.legacy.core;

/** 内容包或学习状态文件校验失败时抛出，错误信息为面向学习者的中文提示。 */
public class LegacyFormatException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    public LegacyFormatException(String message) {
        super(message);
    }
}
