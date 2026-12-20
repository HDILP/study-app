package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 纯 Java 的精简 JSON 解析/序列化器，不依赖 org.json，可在 JVM 与 Android 4.4 上共用。 */
public final class Json {
    private Json() {}

    public static class JsonException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        public JsonException(String message) {
            super(message);
        }
    }

    public static Object parse(String text) {
        if (text == null) {
            throw new JsonException("JSON 文本为空");
        }
        Parser parser = new Parser(text);
        Object value = parser.parseValue();
        parser.skipWhitespace();
        if (parser.pos != text.length()) {
            throw new JsonException("JSON 末尾存在多余内容");
        }
        return value;
    }

    public static String stringify(Object value) {
        StringBuilder builder = new StringBuilder();
        writeValue(value, builder, 0);
        return builder.toString();
    }

    public static boolean deepEquals(Object left, Object right) {
        if (left == right) {
            return true;
        }
        if (left == null || right == null) {
            return false;
        }
        if (left instanceof Map && right instanceof Map) {
            Map<?, ?> a = (Map<?, ?>) left;
            Map<?, ?> b = (Map<?, ?>) right;
            if (a.size() != b.size()) {
                return false;
            }
            for (Map.Entry<?, ?> entry : a.entrySet()) {
                if (!b.containsKey(entry.getKey())) {
                    return false;
                }
                if (!deepEquals(entry.getValue(), b.get(entry.getKey()))) {
                    return false;
                }
            }
            return true;
        }
        if (left instanceof List && right instanceof List) {
            List<?> a = (List<?>) left;
            List<?> b = (List<?>) right;
            if (a.size() != b.size()) {
                return false;
            }
            for (int i = 0; i < a.size(); i++) {
                if (!deepEquals(a.get(i), b.get(i))) {
                    return false;
                }
            }
            return true;
        }
        if (left instanceof Number && right instanceof Number) {
            Number a = (Number) left;
            Number b = (Number) right;
            if ((left instanceof Long || left instanceof Integer) && (right instanceof Long || right instanceof Integer)) {
                return a.longValue() == b.longValue();
            }
            return a.doubleValue() == b.doubleValue();
        }
        return left.equals(right);
    }

    private static void writeValue(Object value, StringBuilder out, int indent) {
        if (value == null) {
            out.append("null");
        } else if (value instanceof String) {
            writeString((String) value, out);
        } else if (value instanceof Boolean) {
            out.append(value.toString());
        } else if (value instanceof Long || value instanceof Integer || value instanceof Short || value instanceof Byte) {
            out.append(value.toString());
        } else if (value instanceof Double || value instanceof Float) {
            double number = ((Number) value).doubleValue();
            if (Double.isNaN(number) || Double.isInfinite(number)) {
                throw new JsonException("无法序列化非有限数字");
            }
            if (number == Math.rint(number) && Math.abs(number) < 9.0e15) {
                out.append(Long.toString((long) number));
            } else {
                out.append(Double.toString(number));
            }
        } else if (value instanceof Map) {
            writeObject((Map<?, ?>) value, out, indent);
        } else if (value instanceof List) {
            writeArray((List<?>) value, out, indent);
        } else {
            throw new JsonException("无法序列化的值类型：" + value.getClass().getName());
        }
    }

    private static void writeObject(Map<?, ?> map, StringBuilder out, int indent) {
        if (map.isEmpty()) {
            out.append("{}");
            return;
        }
        out.append("{\n");
        int index = 0;
        int count = map.size();
        for (Map.Entry<?, ?> entry : map.entrySet()) {
            appendIndent(out, indent + 1);
            writeString(String.valueOf(entry.getKey()), out);
            out.append(": ");
            writeValue(entry.getValue(), out, indent + 1);
            index++;
            if (index < count) {
                out.append(',');
            }
            out.append('\n');
        }
        appendIndent(out, indent);
        out.append('}');
    }

    private static void writeArray(List<?> list, StringBuilder out, int indent) {
        if (list.isEmpty()) {
            out.append("[]");
            return;
        }
        out.append("[\n");
        for (int i = 0; i < list.size(); i++) {
            appendIndent(out, indent + 1);
            writeValue(list.get(i), out, indent + 1);
            if (i < list.size() - 1) {
                out.append(',');
            }
            out.append('\n');
        }
        appendIndent(out, indent);
        out.append(']');
    }

    private static void appendIndent(StringBuilder out, int indent) {
        for (int i = 0; i < indent; i++) {
            out.append("  ");
        }
    }

    private static void writeString(String value, StringBuilder out) {
        out.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"':
                    out.append("\\\"");
                    break;
                case '\\':
                    out.append("\\\\");
                    break;
                case '\b':
                    out.append("\\b");
                    break;
                case '\f':
                    out.append("\\f");
                    break;
                case '\n':
                    out.append("\\n");
                    break;
                case '\r':
                    out.append("\\r");
                    break;
                case '\t':
                    out.append("\\t");
                    break;
                default:
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
            }
        }
        out.append('"');
    }

    private static final class Parser {
        private final String text;
        private final int length;
        private int pos;
        private int depth;

        Parser(String text) {
            this.text = text;
            this.length = text.length();
        }

        void skipWhitespace() {
            while (pos < length) {
                char c = text.charAt(pos);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
                    pos++;
                } else {
                    break;
                }
            }
        }

        Object parseValue() {
            skipWhitespace();
            if (pos >= length) {
                throw new JsonException("JSON 意外结束");
            }
            char c = text.charAt(pos);
            switch (c) {
                case '{':
                    return parseObject();
                case '[':
                    return parseArray();
                case '"':
                    return parseString();
                case 't':
                    expectLiteral("true");
                    return Boolean.TRUE;
                case 'f':
                    expectLiteral("false");
                    return Boolean.FALSE;
                case 'n':
                    expectLiteral("null");
                    return null;
                default:
                    if (c == '-' || (c >= '0' && c <= '9')) {
                        return parseNumber();
                    }
                    throw new JsonException("JSON 非法字符：" + c);
            }
        }

        private void enter() {
            depth++;
            if (depth > 256) {
                throw new JsonException("JSON 嵌套过深");
            }
        }

        private void leave() {
            depth--;
        }

        private Map<String, Object> parseObject() {
            enter();
            pos++;
            Map<String, Object> map = new LinkedHashMap<String, Object>();
            skipWhitespace();
            if (pos < length && text.charAt(pos) == '}') {
                pos++;
                leave();
                return map;
            }
            while (true) {
                skipWhitespace();
                if (pos >= length || text.charAt(pos) != '"') {
                    throw new JsonException("JSON 对象的键必须是字符串");
                }
                String key = parseString();
                skipWhitespace();
                if (pos >= length || text.charAt(pos) != ':') {
                    throw new JsonException("JSON 对象缺少冒号");
                }
                pos++;
                Object value = parseValue();
                map.put(key, value);
                skipWhitespace();
                if (pos >= length) {
                    throw new JsonException("JSON 对象未结束");
                }
                char c = text.charAt(pos++);
                if (c == '}') {
                    leave();
                    return map;
                }
                if (c != ',') {
                    throw new JsonException("JSON 对象缺少逗号或右花括号");
                }
            }
        }

        private List<Object> parseArray() {
            enter();
            pos++;
            List<Object> list = new ArrayList<Object>();
            skipWhitespace();
            if (pos < length && text.charAt(pos) == ']') {
                pos++;
                leave();
                return list;
            }
            while (true) {
                list.add(parseValue());
                skipWhitespace();
                if (pos >= length) {
                    throw new JsonException("JSON 数组未结束");
                }
                char c = text.charAt(pos++);
                if (c == ']') {
                    leave();
                    return list;
                }
                if (c != ',') {
                    throw new JsonException("JSON 数组缺少逗号或右方括号");
                }
            }
        }

        private String parseString() {
            pos++;
            StringBuilder builder = new StringBuilder();
            while (pos < length) {
                char c = text.charAt(pos++);
                if (c == '"') {
                    return builder.toString();
                }
                if (c == '\\') {
                    if (pos >= length) {
                        throw new JsonException("JSON 字符串转义未结束");
                    }
                    char esc = text.charAt(pos++);
                    switch (esc) {
                        case '"':
                            builder.append('"');
                            break;
                        case '\\':
                            builder.append('\\');
                            break;
                        case '/':
                            builder.append('/');
                            break;
                        case 'b':
                            builder.append('\b');
                            break;
                        case 'f':
                            builder.append('\f');
                            break;
                        case 'n':
                            builder.append('\n');
                            break;
                        case 'r':
                            builder.append('\r');
                            break;
                        case 't':
                            builder.append('\t');
                            break;
                        case 'u':
                            if (pos + 4 > length) {
                                throw new JsonException("JSON unicode 转义不完整");
                            }
                            int code = parseHex4();
                            builder.append((char) code);
                            break;
                        default:
                            throw new JsonException("JSON 非法转义字符：" + esc);
                    }
                } else if (c < 0x20) {
                    throw new JsonException("JSON 字符串包含未转义控制字符");
                } else {
                    builder.append(c);
                }
            }
            throw new JsonException("JSON 字符串未结束");
        }

        private int parseHex4() {
            int value = 0;
            for (int i = 0; i < 4; i++) {
                char c = text.charAt(pos++);
                int digit;
                if (c >= '0' && c <= '9') {
                    digit = c - '0';
                } else if (c >= 'a' && c <= 'f') {
                    digit = c - 'a' + 10;
                } else if (c >= 'A' && c <= 'F') {
                    digit = c - 'A' + 10;
                } else {
                    throw new JsonException("JSON unicode 转义包含非法字符");
                }
                value = (value << 4) | digit;
            }
            return value;
        }

        private void expectLiteral(String literal) {
            if (!text.startsWith(literal, pos)) {
                throw new JsonException("JSON 非法字面量");
            }
            pos += literal.length();
        }

        private Object parseNumber() {
            int start = pos;
            if (text.charAt(pos) == '-') {
                pos++;
            }
            if (pos >= length) {
                throw new JsonException("JSON 数字不完整");
            }
            char c = text.charAt(pos);
            if (c == '0') {
                pos++;
            } else if (c >= '1' && c <= '9') {
                while (pos < length && isDigit(text.charAt(pos))) {
                    pos++;
                }
            } else {
                throw new JsonException("JSON 数字格式错误");
            }
            boolean floating = false;
            if (pos < length && text.charAt(pos) == '.') {
                floating = true;
                pos++;
                if (pos >= length || !isDigit(text.charAt(pos))) {
                    throw new JsonException("JSON 小数格式错误");
                }
                while (pos < length && isDigit(text.charAt(pos))) {
                    pos++;
                }
            }
            if (pos < length && (text.charAt(pos) == 'e' || text.charAt(pos) == 'E')) {
                floating = true;
                pos++;
                if (pos < length && (text.charAt(pos) == '+' || text.charAt(pos) == '-')) {
                    pos++;
                }
                if (pos >= length || !isDigit(text.charAt(pos))) {
                    throw new JsonException("JSON 指数格式错误");
                }
                while (pos < length && isDigit(text.charAt(pos))) {
                    pos++;
                }
            }
            String raw = text.substring(start, pos);
            if (!floating) {
                try {
                    return Long.valueOf(Long.parseLong(raw));
                } catch (NumberFormatException ignored) {
                    // 超出 long 范围时退回 Double，与 JS 数字行为接近。
                }
            }
            try {
                return Double.valueOf(Double.parseDouble(raw));
            } catch (NumberFormatException error) {
                throw new JsonException("JSON 数字无法解析：" + raw);
            }
        }

        private boolean isDigit(char c) {
            return c >= '0' && c <= '9';
        }
    }
}
