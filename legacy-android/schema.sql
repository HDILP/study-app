-- 复习应用 legacy 端数据库结构
-- 仅使用 SQLite 3.7.11（Android 4.4）支持的语法子集：
-- CREATE TABLE/INDEX IF NOT EXISTS、标准 INSERT/SELECT/UPDATE/DELETE、主键与普通索引。
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS books (
  book_code TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pack_units (
  unit_key TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS works (
  work_id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  subject TEXT NOT NULL,
  book_code TEXT NOT NULL,
  unit_code TEXT NOT NULL,
  book_name TEXT NOT NULL,
  unit_name TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  kind TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS units (
  unit_id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  anchor TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  answer TEXT NOT NULL,
  hint TEXT,
  sentence_unit_id TEXT
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  unit_id TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  rating TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS character_errors (
  sentence_unit_id TEXT NOT NULL,
  char_index INTEGER NOT NULL,
  char TEXT NOT NULL,
  marked_at TEXT NOT NULL,
  PRIMARY KEY (sentence_unit_id, char_index)
);
CREATE INDEX IF NOT EXISTS idx_works_sort ON works(sort_order);
CREATE INDEX IF NOT EXISTS idx_units_work ON units(work_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_reviews_unit ON reviews(unit_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed_at ON reviews(reviewed_at);
