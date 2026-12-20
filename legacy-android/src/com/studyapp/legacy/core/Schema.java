package com.studyapp.legacy.core;

/** Android 端建表语句；与 legacy-android/schema.sql 保持一致（SchemaTest 校验）。 */
public final class Schema {
    private Schema() {}

    private static final String[] STATEMENTS = {
        "CREATE TABLE IF NOT EXISTS meta (\n"
            + "  key TEXT PRIMARY KEY,\n"
            + "  value TEXT NOT NULL\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS books (\n"
            + "  book_code TEXT PRIMARY KEY,\n"
            + "  subject TEXT NOT NULL,\n"
            + "  name TEXT NOT NULL\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS pack_units (\n"
            + "  unit_key TEXT PRIMARY KEY,\n"
            + "  name TEXT NOT NULL\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS works (\n"
            + "  work_id TEXT PRIMARY KEY,\n"
            + "  slug TEXT NOT NULL,\n"
            + "  subject TEXT NOT NULL,\n"
            + "  book_code TEXT NOT NULL,\n"
            + "  unit_code TEXT NOT NULL,\n"
            + "  book_name TEXT NOT NULL,\n"
            + "  unit_name TEXT NOT NULL,\n"
            + "  title TEXT NOT NULL,\n"
            + "  author TEXT NOT NULL,\n"
            + "  kind TEXT NOT NULL,\n"
            + "  sort_order INTEGER NOT NULL\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS units (\n"
            + "  unit_id TEXT PRIMARY KEY,\n"
            + "  work_id TEXT NOT NULL,\n"
            + "  kind TEXT NOT NULL,\n"
            + "  anchor TEXT NOT NULL,\n"
            + "  sort_order INTEGER NOT NULL,\n"
            + "  prompt TEXT NOT NULL,\n"
            + "  answer TEXT NOT NULL,\n"
            + "  hint TEXT,\n"
            + "  sentence_unit_id TEXT\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS reviews (\n"
            + "  id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            + "  unit_id TEXT NOT NULL,\n"
            + "  reviewed_at TEXT NOT NULL,\n"
            + "  rating TEXT NOT NULL\n"
            + ")",
        "CREATE TABLE IF NOT EXISTS character_errors (\n"
            + "  sentence_unit_id TEXT NOT NULL,\n"
            + "  char_index INTEGER NOT NULL,\n"
            + "  char TEXT NOT NULL,\n"
            + "  marked_at TEXT NOT NULL,\n"
            + "  PRIMARY KEY (sentence_unit_id, char_index)\n"
            + ")",
        "CREATE INDEX IF NOT EXISTS idx_works_sort ON works(sort_order)",
        "CREATE INDEX IF NOT EXISTS idx_units_work ON units(work_id, sort_order)",
        "CREATE INDEX IF NOT EXISTS idx_reviews_unit ON reviews(unit_id)",
        "CREATE INDEX IF NOT EXISTS idx_reviews_reviewed_at ON reviews(reviewed_at)",
    };

    public static String[] statements() {
        return STATEMENTS.clone();
    }
}
