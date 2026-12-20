package com.studyapp.legacy.core;

public final class TimestampTest {
    private TimestampTest() {}

    public static int run() {
        int failures = 0;
        failures += TestSupport.run("时间偏移规范化为 UTC", new TestSupport.Case() {
            public void run() {
                TestSupport.assertEquals(
                    "2026-12-20T03:00:00.000Z",
                    ISO8601.normalizeTimestamp("2026-12-20T11:00:00+08:00", "reviewedAt"),
                    "东八区转 UTC");
                TestSupport.assertEquals(
                    "2026-12-20T03:00:00.000Z",
                    ISO8601.normalizeTimestamp("2026-12-20T03:00:00Z", "reviewedAt"),
                    "Z 保持 UTC");
                TestSupport.assertEquals(
                    "2026-12-20T03:00:00.500Z",
                    ISO8601.normalizeTimestamp("2026-12-20T03:00:00.5Z", "reviewedAt"),
                    "小数秒补齐毫秒");
            }
        });
        failures += TestSupport.run("非法时间拒绝", new TestSupport.Case() {
            public void run() {
                final String[] bad = {
                    "2026-12-20",
                    "2026-12-20T03:00:00",
                    "2026-02-30T00:00:00Z",
                    "2026-12-20T24:00:00Z",
                    "2026-12-20T03:00:00+25:00",
                };
                for (int i = 0; i < bad.length; i++) {
                    final String value = bad[i];
                    TestSupport.assertThrows(new TestSupport.Case() {
                        public void run() {
                            ISO8601.normalizeTimestamp(value, "exportedAt");
                        }
                    }, "拒绝非法时间 " + value);
                }
            }
        });
        failures += TestSupport.run("考试日期格式校验", new TestSupport.Case() {
            public void run() {
                TestSupport.assertTrue(ISO8601.isValidExamDate("2026-06-07"), "合法考试日期");
                TestSupport.assertFalse(ISO8601.isValidExamDate("2026-02-30"), "不存在的日期拒绝");
                TestSupport.assertFalse(ISO8601.isValidExamDate("2026-6-7"), "格式错误拒绝");
            }
        });
        return failures;
    }
}
