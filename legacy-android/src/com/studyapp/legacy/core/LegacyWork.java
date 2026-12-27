package com.studyapp.legacy.core;

/** 作品列表的一行：内容包导入后落在 works 表里。 */
public final class LegacyWork {
    public final String workId;
    public final String title;
    public final String author;
    public final String bookName;
    public final String unitName;
    public final int sortOrder;

    public LegacyWork(
            String workId, String title, String author,
            String bookName, String unitName, int sortOrder) {
        this.workId = workId;
        this.title = title;
        this.author = author;
        this.bookName = bookName;
        this.unitName = unitName;
        this.sortOrder = sortOrder;
    }
}
