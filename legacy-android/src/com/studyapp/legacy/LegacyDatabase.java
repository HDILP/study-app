package com.studyapp.legacy;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import com.studyapp.legacy.core.ContentPack;
import com.studyapp.legacy.core.ISO8601;
import com.studyapp.legacy.core.LearningStateFile;
import com.studyapp.legacy.core.LearningStateFile.CharacterError;
import com.studyapp.legacy.core.LearningStateFile.WalkPosition;
import com.studyapp.legacy.core.LegacySchedule;
import com.studyapp.legacy.core.ResolvedUnit;
import com.studyapp.legacy.core.Schema;
import com.studyapp.legacy.core.WalkPositionStore;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** SQLite 存储；SQL 限定在 SQLite 3.7.11（Android 4.4）支持的语法子集内。 */
public class LegacyDatabase extends SQLiteOpenHelper {
    private static final String DB_NAME = "legacy-study.db";
    private static final int DB_VERSION = 1;

    private static final String KEY_PACK_ID = "pack.id";
    private static final String KEY_PACK_JSON = "pack.json";
    private static final String KEY_SETTINGS_PRESENT = "settings.present";

    public LegacyDatabase(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        String[] statements = Schema.statements();
        for (int i = 0; i < statements.length; i++) {
            db.execSQL(statements[i]);
        }
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        // 第一版数据库没有历史升级路径。
    }

    public void replacePack(ContentPack pack) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.delete("works", null, null);
            db.delete("units", null, null);
            db.delete("books", null, null);
            db.delete("pack_units", null, null);
            deleteMeta(db, KEY_PACK_ID);
            deleteMeta(db, "pack.name");
            deleteMeta(db, "pack.version");
            deleteMeta(db, "pack.license");
            deleteMeta(db, KEY_PACK_JSON);

            putMeta(db, KEY_PACK_ID, pack.id);
            putMeta(db, "pack.name", pack.name);
            putMeta(db, "pack.version", pack.version);
            putMeta(db, "pack.license", pack.license);
            putMeta(db, KEY_PACK_JSON, ContentPack.serialize(pack));

            for (Map.Entry<String, ContentPack.Book> entry : pack.books.entrySet()) {
                ContentValues values = new ContentValues();
                values.put("book_code", entry.getKey());
                values.put("subject", entry.getValue().subject);
                values.put("name", entry.getValue().name);
                db.insertOrThrow("books", null, values);
            }
            for (Map.Entry<String, ContentPack.UnitInfo> entry : pack.units.entrySet()) {
                ContentValues values = new ContentValues();
                values.put("unit_key", entry.getKey());
                values.put("name", entry.getValue().name);
                db.insertOrThrow("pack_units", null, values);
            }

            int workOrder = 0;
            for (ContentPack.Work work : pack.works) {
                ContentPack.Book bookInfo = pack.books.get(work.book);
                ContentPack.UnitInfo unitInfo = pack.units.get(work.book + "/" + work.unit);
                ContentValues values = new ContentValues();
                values.put("work_id", work.id);
                values.put("slug", work.slug);
                values.put("subject", work.subject);
                values.put("book_code", work.book);
                values.put("unit_code", work.unit);
                values.put("book_name", bookInfo == null || bookInfo.name == null ? work.book : bookInfo.name);
                values.put("unit_name", unitInfo == null || unitInfo.name == null ? work.unit : unitInfo.name);
                values.put("title", work.title);
                values.put("author", work.author);
                values.put("kind", work.kind);
                values.put("sort_order", workOrder);
                db.insertOrThrow("works", null, values);
                workOrder++;
            }

            int unitOrder = 0;
            for (ResolvedUnit unit : ContentPack.listUnits(pack)) {
                ContentValues values = new ContentValues();
                values.put("unit_id", unit.unitId);
                values.put("work_id", unit.workId);
                values.put("kind", unit.kind);
                values.put("anchor", unit.anchor);
                values.put("sort_order", unitOrder);
                values.put("prompt", unit.prompt);
                values.put("answer", unit.answer);
                if (unit.hint != null) {
                    values.put("hint", unit.hint);
                } else {
                    values.putNull("hint");
                }
                if (unit.sentenceUnitId != null) {
                    values.put("sentence_unit_id", unit.sentenceUnitId);
                } else {
                    values.putNull("sentence_unit_id");
                }
                db.insertOrThrow("units", null, values);
                unitOrder++;
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public void importState(LearningStateFile file) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (LearningStateFile.Review review : file.reviews) {
                if (!reviewExists(db, review.unitId, review.reviewedAt)) {
                    ContentValues values = new ContentValues();
                    values.put("unit_id", review.unitId);
                    values.put("reviewed_at", review.reviewedAt);
                    values.put("rating", review.rating);
                    db.insertOrThrow("reviews", null, values);
                }
            }
            if (file.characterErrors != null) {
                for (LearningStateFile.CharacterError error : file.characterErrors) {
                    String existing = existingMarkedAt(db, error.sentenceUnitId, error.charIndex);
                    if (existing == null || error.markedAt.compareTo(existing) < 0) {
                        db.execSQL(
                            "INSERT OR REPLACE INTO character_errors(sentence_unit_id, char_index, char, marked_at) VALUES(?, ?, ?, ?)",
                            new Object[] {
                                error.sentenceUnitId,
                                Integer.valueOf(error.charIndex),
                                error.character,
                                error.markedAt,
                            });
                    }
                }
            }
            if (file.settings != null) {
                putMeta(db, KEY_SETTINGS_PRESENT, "1");
                putMeta(db, "settings.examDate", file.settings.examDate == null ? "" : file.settings.examDate);
                putMeta(db, "settings.dailyCap", String.valueOf(file.settings.dailyCap));
                putMeta(db, "settings.errorMarkingEnabled", file.settings.errorMarkingEnabled ? "1" : "0");
            }
            if (file.walkPositions != null && !file.walkPositions.isEmpty()) {
                // 同一作品的位置取时间戳最新的一条，时间相同取导入方；已存位置更新则保留。
                List<WalkPosition> merged = WalkPositionStore.merge(listWalkPositions(), file.walkPositions);
                for (WalkPosition position : merged) {
                    saveWalkPosition(position.workId, position.unitId, position.updatedAt);
                }
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    private boolean reviewExists(SQLiteDatabase db, String unitId, String reviewedAt) {
        Cursor cursor = db.rawQuery(
            "SELECT COUNT(*) FROM reviews WHERE unit_id = ? AND reviewed_at = ?",
            new String[] { unitId, reviewedAt });
        try {
            return cursor.moveToFirst() && cursor.getLong(0) > 0L;
        } finally {
            cursor.close();
        }
    }

    private String existingMarkedAt(SQLiteDatabase db, String sentenceUnitId, int charIndex) {
        Cursor cursor = db.rawQuery(
            "SELECT marked_at FROM character_errors WHERE sentence_unit_id = ? AND char_index = ?",
            new String[] { sentenceUnitId, String.valueOf(charIndex) });
        try {
            return cursor.moveToFirst() ? cursor.getString(0) : null;
        } finally {
            cursor.close();
        }
    }

    public String getMetaValue(String key) {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery("SELECT value FROM meta WHERE key = ?", new String[] { key });
        try {
            return cursor.moveToFirst() ? cursor.getString(0) : null;
        } finally {
            cursor.close();
        }
    }

    private void putMeta(SQLiteDatabase db, String key, String value) {
        db.execSQL("INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)", new Object[] { key, value });
    }

    private void deleteMeta(SQLiteDatabase db, String key) {
        db.execSQL("DELETE FROM meta WHERE key = ?", new Object[] { key });
    }

    private static final String[] COUNTABLE_TABLES = {
        "books", "pack_units", "works", "units", "reviews", "character_errors", "meta",
    };

    public int countRows(String table) {
        boolean allowed = false;
        for (String candidate : COUNTABLE_TABLES) {
            if (candidate.equals(table)) {
                allowed = true;
                break;
            }
        }
        if (!allowed) {
            throw new IllegalArgumentException("未知数据表：" + table);
        }
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery("SELECT COUNT(*) FROM " + table, null);
        try {
            return cursor.moveToFirst() ? cursor.getInt(0) : 0;
        } finally {
            cursor.close();
        }
    }

    public String getWorksSummaryText() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT title, author, kind, book_name, unit_name FROM works ORDER BY sort_order",
            null);
        StringBuilder builder = new StringBuilder();
        try {
            while (cursor.moveToNext()) {
                if (builder.length() > 0) {
                    builder.append('\n');
                }
                builder.append("• ").append(cursor.getString(0))
                    .append(" — ").append(cursor.getString(1))
                    .append("（").append(cursor.getString(2)).append("）\n  ")
                    .append(cursor.getString(3)).append(" / ").append(cursor.getString(4));
            }
        } finally {
            cursor.close();
        }
        return builder.toString();
    }

    public List<LearningStateFile.Review> listReviews() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery("SELECT unit_id, reviewed_at, rating FROM reviews ORDER BY id", null);
        List<LearningStateFile.Review> reviews = new ArrayList<LearningStateFile.Review>();
        try {
            while (cursor.moveToNext()) {
                reviews.add(new LearningStateFile.Review(
                    cursor.getString(0), cursor.getString(1), cursor.getString(2)));
            }
        } finally {
            cursor.close();
        }
        return reviews;
    }

    public List<CharacterError> listCharacterErrors() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT sentence_unit_id, char_index, char, marked_at FROM character_errors ORDER BY sentence_unit_id, char_index",
            null);
        List<CharacterError> errors = new ArrayList<CharacterError>();
        try {
            while (cursor.moveToNext()) {
                errors.add(new CharacterError(
                    cursor.getString(0), cursor.getInt(1), cursor.getString(2), cursor.getString(3)));
            }
        } finally {
            cursor.close();
        }
        return errors;
    }

    public LearningStateFile.Settings getSettings() {
        if (!"1".equals(getMetaValue(KEY_SETTINGS_PRESENT))) {
            return null;
        }
        LearningStateFile.Settings settings = new LearningStateFile.Settings();
        String examDate = getMetaValue("settings.examDate");
        settings.examDate = examDate == null || examDate.length() == 0 ? null : examDate;
        String dailyCap = getMetaValue("settings.dailyCap");
        if (dailyCap != null) {
            try {
                settings.dailyCap = Integer.parseInt(dailyCap);
            } catch (NumberFormatException ignored) {
                settings.dailyCap = 100;
            }
        }
        String errorMarking = getMetaValue("settings.errorMarkingEnabled");
        settings.errorMarkingEnabled = !"0".equals(errorMarking);
        return settings;
    }

    public String getPackJson() {
        return getMetaValue(KEY_PACK_JSON);
    }

    /** 读出全部推进位置（存在 meta 键值表里），按作品 id 升序。 */
    public List<WalkPosition> listWalkPositions() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery("SELECT key, value FROM meta", null);
        List<WalkPosition> positions = new ArrayList<WalkPosition>();
        try {
            while (cursor.moveToNext()) {
                String key = cursor.getString(0);
                if (!WalkPositionStore.isPositionKey(key)) {
                    continue;
                }
                WalkPosition position =
                    WalkPositionStore.decode(WalkPositionStore.workIdOfKey(key), cursor.getString(1));
                if (position != null) {
                    positions.add(position);
                }
            }
        } finally {
            cursor.close();
        }
        return WalkPositionStore.sort(positions);
    }

    /** 写入一条推进位置：同一作品只保留一条（调用方负责先合并）。 */
    public void saveWalkPosition(String workId, String unitId, String updatedAt) {
        SQLiteDatabase db = getWritableDatabase();
        WalkPosition position = new WalkPosition(
            workId, unitId, ISO8601.normalizeTimestamp(updatedAt, "walkPositions.updatedAt"));
        putMeta(db, WalkPositionStore.metaKey(position.workId), WalkPositionStore.encode(position));
    }

    /** 按 sort_order、unit_id 读出全部复习单元供复习队列使用。 */
    public List<LegacySchedule.Unit> listReviewUnits() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT unit_id, work_id, kind, anchor, sort_order, prompt, answer, hint, sentence_unit_id "
                + "FROM units ORDER BY sort_order, unit_id",
            null);
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        try {
            while (cursor.moveToNext()) {
                units.add(new LegacySchedule.Unit(
                    cursor.getString(0),
                    cursor.getString(1),
                    cursor.getString(2),
                    cursor.getString(3),
                    cursor.getInt(4),
                    cursor.getString(5),
                    cursor.getString(6),
                    cursor.getString(7),
                    cursor.getString(8)));
            }
        } finally {
            cursor.close();
        }
        return units;
    }

    /** 作品列表（按 sort_order）。 */
    public List<WorkRow> listWorks() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT work_id, title, author, book_name, unit_name, sort_order FROM works ORDER BY sort_order",
            null);
        List<WorkRow> works = new ArrayList<WorkRow>();
        try {
            while (cursor.moveToNext()) {
                works.add(new WorkRow(
                    cursor.getString(0),
                    cursor.getString(1),
                    cursor.getString(2),
                    cursor.getString(3),
                    cursor.getString(4),
                    cursor.getInt(5)));
            }
        } finally {
            cursor.close();
        }
        return works;
    }

    /** 某篇作品的复习单元（按 sort_order、unit_id）。 */
    public List<LegacySchedule.Unit> listUnitsForWork(String workId) {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT unit_id, work_id, kind, anchor, sort_order, prompt, answer, hint, sentence_unit_id "
                + "FROM units WHERE work_id = ? ORDER BY sort_order, unit_id",
            new String[] { workId });
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        try {
            while (cursor.moveToNext()) {
                units.add(new LegacySchedule.Unit(
                    cursor.getString(0),
                    cursor.getString(1),
                    cursor.getString(2),
                    cursor.getString(3),
                    cursor.getInt(4),
                    cursor.getString(5),
                    cursor.getString(6),
                    cursor.getString(7),
                    cursor.getString(8)));
            }
        } finally {
            cursor.close();
        }
        return units;
    }

    /** 作品列表的一行。 */
    public static final class WorkRow {
        public final String workId;
        public final String title;
        public final String author;
        public final String bookName;
        public final String unitName;
        public final int sortOrder;

        WorkRow(String workId, String title, String author, String bookName, String unitName, int sortOrder) {
            this.workId = workId;
            this.title = title;
            this.author = author;
            this.bookName = bookName;
            this.unitName = unitName;
            this.sortOrder = sortOrder;
        }
    }

    /** 写入一条真实复习记录（rating 为 remember 或 forgot）。 */
    public void recordReview(String unitId, String reviewedAt, String rating) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues values = new ContentValues();
        values.put("unit_id", unitId);
        values.put("reviewed_at", reviewedAt);
        values.put("rating", rating);
        db.insertOrThrow("reviews", null, values);
    }

    public String getFirstUnitPreview() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor cursor = db.rawQuery(
            "SELECT unit_id, prompt, answer, hint FROM units ORDER BY sort_order LIMIT 1", null);
        try {
            if (!cursor.moveToFirst()) {
                return null;
            }
            StringBuilder builder = new StringBuilder();
            builder.append("首个复习单元：").append(cursor.getString(0)).append("\n");
            builder.append("提示：").append(cursor.getString(1)).append("\n");
            builder.append("答案：").append(cursor.getString(2));
            String hint = cursor.getString(3);
            if (hint != null) {
                builder.append("\n上下文：").append(hint);
            }
            return builder.toString();
        } finally {
            cursor.close();
        }
    }
}
