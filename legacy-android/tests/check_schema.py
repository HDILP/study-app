#!/usr/bin/env python3
"""校验 legacy-android/schema.sql：SQLite 3.7.11 语法子集检查 + 执行与 CRUD 冒烟。"""
import os
import re
import sqlite3
import sys

FORBIDDEN = [
    (r"\bWITHOUT\s+ROWID\b", "WITHOUT ROWID"),
    (r"\bON\s+CONFLICT\b", "ON CONFLICT / UPSERT"),
    (r"\bDO\s+UPDATE\b", "DO UPDATE"),
    (r"\bDO\s+NOTHING\b", "DO NOTHING"),
    (r"\bRETURNING\b", "RETURNING"),
    (r"\bWITH\b", "CTE / WITH"),
    (r"\bOVER\s*\(", "window function"),
    (r"\bPARTITION\s+BY\b", "window function"),
    (r"\bjson_\w+", "JSON1"),
    (r"\bJSON_EXTRACT\b", "JSON1"),
    (r"\bGENERATED\b", "GENERATED column"),
    (r"\bRENAME\s+COLUMN\b", "ALTER TABLE RENAME COLUMN"),
    (r"\bSTRICT\b", "STRICT table"),
    (r"\bLATERAL\b", "LATERAL"),
    (r"\bFILTER\s*\(", "FILTER clause"),
    (r"->>|->", "JSON operator"),
    (r"\bUPSERT\b", "UPSERT"),
    (r"\bTRUE\b|\bFALSE\b", "boolean literals (SQLite 3.23+)"),
]


def strip_comments(sql):
    return "\n".join(line for line in sql.splitlines() if not line.strip().startswith("--"))


def main():
    if len(sys.argv) != 2:
        print("usage: check_schema.py <schema.sql>", file=sys.stderr)
        return 2
    path = sys.argv[1]
    with open(path, encoding="utf-8") as handle:
        sql = handle.read()
    body = strip_comments(sql)
    for pattern, name in FORBIDDEN:
        match = re.search(pattern, body, re.IGNORECASE)
        if match:
            print("FAIL schema.sql 使用了 SQLite 3.7.11 不支持的语法：" + name + " -> " + match.group(0))
            return 1
    if re.search(r"CREATE\s+(UNIQUE\s+)?INDEX[^;]*\bWHERE\b", body, re.IGNORECASE):
        print("FAIL schema.sql 使用了部分索引（partial index）")
        return 1
    if re.search(r"ALTER\s+TABLE", body, re.IGNORECASE):
        print("FAIL schema.sql 使用了 ALTER TABLE")
        return 1

    conn = sqlite3.connect(":memory:")
    conn.executescript(sql)
    tables = {
        row[0]
        for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
    }
    expected = {"meta", "books", "pack_units", "works", "units", "reviews", "character_errors"}
    missing = expected - tables
    if missing:
        print("FAIL schema.sql 缺少表：" + ", ".join(sorted(missing)))
        return 1
    print("PASS schema.sql 语法子集检查（禁止特性扫描）")
    print("PASS schema.sql 可在 SQLite 中执行并创建预期表")

    cur = conn.cursor()
    cur.execute("INSERT INTO meta(key, value) VALUES(?, ?)", ("pack.id", "gaokao-2026"))
    cur.execute("INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)", ("pack.id", "gaokao-2026"))
    cur.execute("UPDATE meta SET value = ? WHERE key = ?", ("2026.1", "pack.version"))
    cur.execute("INSERT INTO books(book_code, subject, name) VALUES(?, ?, ?)", ("bx1", "chinese", "统编版必修上册"))
    cur.execute("INSERT INTO pack_units(unit_key, name) VALUES(?, ?)", ("bx1/u1", "第一单元"))
    cur.execute(
        "INSERT INTO works(work_id, slug, subject, book_code, unit_code, book_name, unit_name, title, author, kind, sort_order) "
        "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan", "shu-dao-nan", "chinese", "bx1", "u1", "统编版必修上册", "第一单元", "蜀道难", "李白", "poem", 0),
    )
    cur.execute(
        "INSERT INTO units(unit_id, work_id, kind, anchor, sort_order, prompt, answer, hint, sentence_unit_id) "
        "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1", "chinese/bx1/u1/shu-dao-nan", "sentence", "s1", 0, "噫吁嚱，危乎高哉！", "噫吁嚱，危乎高哉！", "蜀道难 李白", None),
    )
    cur.execute(
        "INSERT INTO reviews(unit_id, reviewed_at, rating) VALUES(?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1", "2026-12-20T03:00:00.000Z", "remember"),
    )
    cur.execute(
        "INSERT INTO character_errors(sentence_unit_id, char_index, char, marked_at) VALUES(?, ?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1", 1, "吁", "2026-12-20T03:05:00.000Z"),
    )
    cur.execute("INSERT OR REPLACE INTO character_errors(sentence_unit_id, char_index, char, marked_at) VALUES(?, ?, ?, ?)",
                ("chinese/bx1/u1/shu-dao-nan/s1", 1, "吁", "2026-12-20T03:06:00.000Z"))
    row = cur.execute("SELECT value FROM meta WHERE key = ?", ("pack.id",)).fetchone()
    assert row[0] == "gaokao-2026", row
    row = cur.execute("SELECT COUNT(*) FROM reviews WHERE unit_id = ?", ("chinese/bx1/u1/shu-dao-nan/s1",)).fetchone()
    assert row[0] == 1, row
    rows = cur.execute("SELECT unit_id FROM units ORDER BY sort_order LIMIT 1").fetchall()
    assert rows[0][0] == "chinese/bx1/u1/shu-dao-nan/s1", rows
    # 复习闭环：LegacyDatabase.listReviewUnits 的查询与顺序
    cur.execute(
        "INSERT INTO units(unit_id, work_id, kind, anchor, sort_order, prompt, answer, hint, sentence_unit_id) "
        "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1.a1", "chinese/bx1/u1/shu-dao-nan", "annotation", "s1.a1", 1, "噫吁嚱", "惊叹声。", "噫吁嚱，危乎高哉！", "chinese/bx1/u1/shu-dao-nan/s1"),
    )
    unit_rows = cur.execute(
        "SELECT unit_id, work_id, kind, anchor, sort_order, prompt, answer, hint, sentence_unit_id "
        "FROM units ORDER BY sort_order, unit_id"
    ).fetchall()
    assert [row[0] for row in unit_rows] == [
        "chinese/bx1/u1/shu-dao-nan/s1",
        "chinese/bx1/u1/shu-dao-nan/s1.a1",
    ], unit_rows
    # 复习闭环：LegacyDatabase.recordReview 写入与 listReviews（ORDER BY id）读出顺序
    cur.execute(
        "INSERT INTO reviews(unit_id, reviewed_at, rating) VALUES(?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1", "2026-12-20T04:00:05.000Z", "forgot"),
    )
    cur.execute(
        "INSERT INTO reviews(unit_id, reviewed_at, rating) VALUES(?, ?, ?)",
        ("chinese/bx1/u1/shu-dao-nan/s1.a1", "2026-12-20T04:01:00.000Z", "remember"),
    )
    review_rows = cur.execute("SELECT unit_id, reviewed_at, rating FROM reviews ORDER BY id").fetchall()
    assert review_rows == [
        ("chinese/bx1/u1/shu-dao-nan/s1", "2026-12-20T03:00:00.000Z", "remember"),
        ("chinese/bx1/u1/shu-dao-nan/s1", "2026-12-20T04:00:05.000Z", "forgot"),
        ("chinese/bx1/u1/shu-dao-nan/s1.a1", "2026-12-20T04:01:00.000Z", "remember"),
    ], review_rows
    # 推进位置落在现有 meta 键值表：每篇作品一行，不新增表或列。
    position_key = "walk.position.chinese/bx1/u1/shu-dao-nan"
    position_value = '{"unitId":"chinese/bx1/u1/shu-dao-nan/s1.a1","updatedAt":"2026-12-20T03:05:00.000Z"}'
    cur.execute("INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)", (position_key, position_value))
    meta_rows = cur.execute("SELECT key, value FROM meta").fetchall()
    position_rows = [row for row in meta_rows if row[0].startswith("walk.position.")]
    assert len(position_rows) == 1, position_rows
    assert "s1.a1" in position_rows[0][1], position_rows
    cur.execute("UPDATE meta SET value = ? WHERE key = ?", (position_value, position_key))
    row = cur.execute("SELECT value FROM meta WHERE key = ?", (position_key,)).fetchone()
    assert row[0] == position_value, row
    # replacePack 只能清 pack.* 的 meta 键：推进位置留在 meta 里，位置回退规则才有依据。
    source_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "src", "com", "studyapp", "legacy", "LegacyDatabase.java",
    )
    with open(source_path, encoding="utf-8") as handle:
        source = handle.read()
    deleted_keys = re.findall(r'deleteMeta\(db, "([^"]+)"\)', source)
    assert deleted_keys, "LegacyDatabase 里找不到 deleteMeta 调用"
    for key in deleted_keys:
        assert key.startswith("pack."), "replacePack 删了非 pack.* 的 meta 键：" + key
    print("PASS replacePack 只清 pack.* 的 meta 键（推进位置留在 meta 里，位置回退才有依据）")
    conn.commit()
    cur.execute("DELETE FROM reviews WHERE unit_id = ?", ("chinese/bx1/u1/shu-dao-nan/s1",))
    conn.commit()
    row = cur.execute("SELECT COUNT(*) FROM reviews").fetchone()
    assert row[0] == 1, row
    cur.execute("DELETE FROM reviews WHERE unit_id = ?", ("chinese/bx1/u1/shu-dao-nan/s1.a1",))
    conn.commit()
    row = cur.execute("SELECT COUNT(*) FROM reviews").fetchone()
    assert row[0] == 0, row
    print("PASS schema.sql 基本 CRUD、INSERT OR REPLACE、ORDER BY/LIMIT 与事务冒烟通过")
    print("PASS 复习单元查询与复习记录写入/读出（listReviewUnits/recordReview/listReviews）冒烟通过")
    print("PASS 推进位置落在现有 meta 键值表（每篇作品一行）冒烟通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
