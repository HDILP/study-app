package com.studyapp.legacy.core;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** ISO 8601 时间解析与规范化，纯 Java 实现（Android 4.4 没有 java.time）。 */
public final class ISO8601 {
    private ISO8601() {}

    private static final Pattern TIMESTAMP = Pattern.compile(
        "^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d+))?(Z|[+-]\\d{2}:\\d{2})$");
    private static final Pattern EXAM_DATE = Pattern.compile("^(\\d{4})-(\\d{2})-(\\d{2})$");
    private static final long MILLIS_PER_DAY = 86400000L;

    public static String normalizeTimestamp(String value, String where) {
        return toIso(parseTimestamp(value, where));
    }

    /** 解析带时区的 ISO 8601 时间为 UTC 毫秒时间戳，并校验日期与时区是否有效。 */
    public static long parseTimestamp(String value, String where) {
        if (value == null) {
            throw new LegacyFormatException(where + " 必须是 ISO 8601 时间字符串");
        }
        Matcher matcher = TIMESTAMP.matcher(value);
        if (!matcher.matches()) {
            throw new LegacyFormatException(where + " 必须是带时区的 ISO 8601 时间：" + value);
        }
        int year = Integer.parseInt(matcher.group(1));
        int month = Integer.parseInt(matcher.group(2));
        int day = Integer.parseInt(matcher.group(3));
        int hour = Integer.parseInt(matcher.group(4));
        int minute = Integer.parseInt(matcher.group(5));
        int second = Integer.parseInt(matcher.group(6));
        String fraction = matcher.group(7);
        String offset = matcher.group(8);
        if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)
            || hour > 23 || minute > 59 || second > 59) {
            throw new LegacyFormatException(where + " 不是有效的日期时间：" + value);
        }
        int offsetMinutes = 0;
        if (!"Z".equals(offset)) {
            int offsetHour = Integer.parseInt(offset.substring(1, 3));
            int offsetMinute = Integer.parseInt(offset.substring(4, 6));
            if (offsetHour > 23 || offsetMinute > 59) {
                throw new LegacyFormatException(where + " 的时区偏移无效：" + value);
            }
            offsetMinutes = offsetHour * 60 + offsetMinute;
            if (offset.charAt(0) == '-') {
                offsetMinutes = -offsetMinutes;
            }
        }
        int millis = 0;
        if (fraction != null && !fraction.isEmpty()) {
            String padded = (fraction + "000").substring(0, 3);
            millis = Integer.parseInt(padded);
        }
        long days = daysFromCivil(year, month, day);
        return days * MILLIS_PER_DAY
            + hour * 3600000L
            + minute * 60000L
            + second * 1000L
            + millis
            - offsetMinutes * 60000L;
    }

    public static String formatNow() {
        return toIso(System.currentTimeMillis());
    }

    public static String toIso(long epochMillis) {
        long days = floorDiv(epochMillis, MILLIS_PER_DAY);
        long remainder = epochMillis - days * MILLIS_PER_DAY;
        int[] ymd = civilFromDays(days);
        int hour = (int) (remainder / 3600000L);
        remainder -= hour * 3600000L;
        int minute = (int) (remainder / 60000L);
        remainder -= minute * 60000L;
        int second = (int) (remainder / 1000L);
        int millis = (int) (remainder - second * 1000L);
        return String.format(Locale.US, "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ",
            ymd[0], ymd[1], ymd[2], hour, minute, second, millis);
    }

    public static boolean isValidExamDate(String value) {
        if (value == null) {
            return false;
        }
        Matcher matcher = EXAM_DATE.matcher(value);
        if (!matcher.matches()) {
            return false;
        }
        int year = Integer.parseInt(matcher.group(1));
        int month = Integer.parseInt(matcher.group(2));
        int day = Integer.parseInt(matcher.group(3));
        return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
    }

    private static boolean isLeapYear(int year) {
        return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    }

    private static int daysInMonth(int year, int month) {
        int[] days = {31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
        if (month < 1 || month > 12) {
            return 0;
        }
        return days[month - 1];
    }

    private static long floorDiv(long value, long divisor) {
        long quotient = value / divisor;
        if ((value % divisor != 0) && ((value < 0) != (divisor < 0))) {
            quotient--;
        }
        return quotient;
    }

    /** 公历日期到 1970-01-01 的天数（Howard Hinnant 算法）。 */
    private static long daysFromCivil(int year, int month, int day) {
        int y = year - (month <= 2 ? 1 : 0);
        long era = (y >= 0 ? y : y - 399) / 400;
        long yoe = y - era * 400;
        long doy = (153L * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        long doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return era * 146097 + doe - 719468;
    }

    private static int[] civilFromDays(long z) {
        long shifted = z + 719468;
        long era = (shifted >= 0 ? shifted : shifted - 146096) / 146097;
        long doe = shifted - era * 146097;
        long yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        long y = yoe + era * 400;
        long doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        long mp = (5 * doy + 2) / 153;
        int d = (int) (doy - (153 * mp + 2) / 5 + 1);
        int m = (int) (mp + (mp < 10 ? 3 : -9));
        int year = (int) (y + (m <= 2 ? 1 : 0));
        return new int[] {year, m, d};
    }
}
