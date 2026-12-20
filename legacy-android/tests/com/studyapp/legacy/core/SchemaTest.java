package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;

/** schema.sql 与 Android 端 Schema.java 保持一致，并扫描 SQLite 3.7.11 禁止特性。 */
public final class SchemaTest {
    private SchemaTest() {}

    public static int run(final String schemaPath) throws Exception {
        int failures = 0;
        failures += TestSupport.run("Schema.java 与 schema.sql 语句一致", new TestSupport.Case() {
            public void run() throws Exception {
                String sql = TestSupport.readText(schemaPath);
                StringBuilder body = new StringBuilder();
                for (String line : sql.split("\n")) {
                    if (!line.trim().startsWith("--")) {
                        body.append(line).append('\n');
                    }
                }
                List<String> fromFile = new ArrayList<String>();
                for (String part : body.toString().split(";")) {
                    String normalized = normalize(part);
                    if (!normalized.isEmpty()) {
                        fromFile.add(normalized);
                    }
                }
                List<String> fromJava = new ArrayList<String>();
                for (String statement : Schema.statements()) {
                    fromJava.add(normalize(statement));
                }
                TestSupport.assertEquals(fromFile, fromJava, "schema.sql 与 Schema.java 语句一致");
            }
        });
        failures += TestSupport.run("schema.sql 只含 SQLite 3.7.11 支持的特性", new TestSupport.Case() {
            public void run() throws Exception {
                String sql = TestSupport.readText(schemaPath).toLowerCase();
                String[] forbidden = {
                    "without rowid", "on conflict", "do update", "do nothing", "returning", " with ",
                    " over (", "partition by", "json_", "generated", "rename column", "strict", "lateral",
                    "filter (", "->", "upsert", "alter table",
                };
                for (String keyword : forbidden) {
                    TestSupport.assertFalse(sql.contains(keyword), "schema.sql 不应包含 " + keyword);
                }
                TestSupport.assertTrue(sql.contains("create table if not exists meta"), "meta 表存在");
                TestSupport.assertTrue(sql.contains("create table if not exists works"), "works 表存在");
                TestSupport.assertTrue(sql.contains("create table if not exists units"), "units 表存在");
                TestSupport.assertTrue(sql.contains("create table if not exists reviews"), "reviews 表存在");
                TestSupport.assertTrue(sql.contains("create table if not exists character_errors"), "character_errors 表存在");
            }
        });
        return failures;
    }

    private static String normalize(String text) {
        return text.replaceAll("\\s+", " ").trim();
    }
}
